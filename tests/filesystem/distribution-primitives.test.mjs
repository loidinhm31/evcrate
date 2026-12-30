import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { chmodSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { existsSync, lstatSync, rmSync, unlinkSync, utimesSync } from 'node:fs';
import * as publicApi from '../../dist/index.js';
import {
  MAX_PUBLICATION_FILE_BYTES, canonicalJsonBytes, completeTreeHash, containedPath, createStagedRoot, hashBytes, hashFile,
  isIgnoredArtifact, listPublicationFiles, normalizeRelativePath, promoteTransaction, publicationNode, readReleaseMarker,
  PROMOTION_JOURNAL_NAME, recoverInterruptedPromotion, sourceTreeHash, treeHash,
  withPublishLock, writeAtomicFile, writeAtomicProjectionFile, writeReleaseMarker,
} from '../../dist/index.js';
import { wasKilled } from '../distribution/publication-kill-mark.cjs';

const markUrl = new URL('../distribution/publication-kill-mark.cjs', import.meta.url).href;
const roots = [];
const stagedRoots = [];
function stagedDirectory(root) {
  const stage = createStagedRoot(root);
  stagedRoots.push(stage);
  return stage;
}
function temporaryDirectory() {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-phase4-'));
  roots.push(root);
  return root;
}
function code(errorCode) {
  return (error) => error?.code === errorCode;
}
afterEach(() => {
  for (const stage of stagedRoots.splice(0)) stage.cleanup();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test('canonical hashes are deterministic and ignore compiler artifacts', () => {
  const root = temporaryDirectory();
  mkdirSync(join(root, 'empty'));
  mkdirSync(join(root, 'node_modules'));
  writeFileSync(join(root, 'node_modules', 'ignored.js'), 'ignored');
  writeFileSync(join(root, 'main.js'), 'one');
  writeFileSync(join(root, 'ignored.pyc'), 'ignored');
  const before = treeHash(root);
  writeFileSync(join(root, 'node_modules', 'ignored.js'), 'changed');
  writeFileSync(join(root, 'ignored.pyc'), 'changed');
  assert.equal(treeHash(root), before);
  writeFileSync(join(root, 'main.js'), 'two');
  assert.notEqual(treeHash(root), before);
  assert.equal(sourceTreeHash(root), treeHash(root));
  assert.equal(isIgnoredArtifact('node_modules/pkg/index.js'), true);
  assert.equal(Buffer.from(canonicalJsonBytes({ b: 2, a: 1 })).toString(), '{"a":1,"b":2}\n');
  assert.equal(hashBytes(new TextEncoder().encode('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(hashFile(join(root, 'main.js')).length, 64);
});

test('file hashing rejects pathname replacement while reading the original descriptor', () => {
  const root = temporaryDirectory();
  const file = join(root, 'source.txt');
  writeFileSync(file, 'old');
  const moduleUrl = new URL('../../dist/filesystem/hashing.js', import.meta.url).href;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import fs from 'node:fs';
    import assert from 'node:assert/strict';
    import { syncBuiltinESMExports } from 'node:module';
    const file = ${JSON.stringify(file)};
    const stat = fs.statSync(file);
    const originalRead = fs.readSync;
    let swapped = false;
    fs.readSync = (...args) => {
      const count = originalRead(...args);
      if (!swapped) {
        try {
          if (fs.fstatSync(args[0]).ino === stat.ino) {
            swapped = true;
            fs.renameSync(file, file + '.original');
            fs.writeFileSync(file, 'new');
          }
        } catch {}
      }
      return count;
    };
    syncBuiltinESMExports();
    const { hashFile } = await import(${JSON.stringify(moduleUrl)});
    assert.throws(() => hashFile(file), { code: 'PATH_UNSAFE' });
    assert.equal(fs.readFileSync(file, 'utf8'), 'new');
    assert.equal(fs.readFileSync(file + '.original', 'utf8'), 'old');
  `], { encoding: 'utf8', timeout: 10000 });
  assert.equal(result.status, 0, result.stderr);
});

test('tree hashes use the authority global lexical path order', () => {
  const root = temporaryDirectory();
  mkdirSync(join(root, 'a'));
  writeFileSync(join(root, 'a', 'z'), 'nested');
  writeFileSync(join(root, 'a.txt'), 'sibling');
  const nestedDigest = hashFile(join(root, 'a', 'z'));
  const expected = hashBytes(new TextEncoder().encode(
    `d\0a\nf\0a.txt\0${hashFile(join(root, 'a.txt'))}\nf\0a/z\0${nestedDigest}\n`
  ));
  assert.equal(treeHash(root), expected);
});

test('contained paths reject traversal and symlink escapes', () => {
  const root = temporaryDirectory();
  const outside = temporaryDirectory();
  mkdirSync(join(root, 'safe'));
  symlinkSync(outside, join(root, 'escape'), 'dir');
  assert.equal(normalizeRelativePath('safe/file.txt'), 'safe/file.txt');
  for (const value of ['../outside', './file', 'safe//file', 'safe\\file', '/absolute']) {
    assert.throws(() => normalizeRelativePath(value), code('PATH_UNSAFE'));
  }
  assert.throws(() => containedPath(root, 'escape/file'), code('PATH_UNSAFE'));
  assert.throws(() => createStagedRoot(root, '../escape-'), code('PATH_UNSAFE'));
});

test('atomic files, staged roots, locks, and release markers are durable boundaries', () => {
  const root = temporaryDirectory();
  const destination = join(root, 'nested', 'policy.json');
  writeAtomicFile(destination, new TextEncoder().encode('first'));
  assert.equal(readFileSync(destination, 'utf8'), 'first');
  writeAtomicFile(destination, new TextEncoder().encode('second'));
  assert.equal(readFileSync(destination, 'utf8'), 'second');
  const staged = createStagedRoot(root);
  staged.cleanup();
  const state = join(root, 'state');
  withPublishLock(state, () => assert.equal(statSync(join(state, 'publish.lock')).isFile(), true));
  assert.equal(false, (() => { try { statSync(join(state, 'publish.lock')); return true; } catch { return false; } })());
  writeReleaseMarker(state, { schema_version: 1, status: 'complete', roots: {}, managed_paths: {} });
  assert.equal(readReleaseMarker(state).status, 'complete');
  for (const schema_version of [2, 3]) {
    const marker = {
      schema_version, transaction_type: 'target-publication', scope: 'project',
      records: { harness: { status: 'complete' } }
    };
    writeReleaseMarker(state, marker);
    assert.deepEqual(readReleaseMarker(state), marker);
  }
  for (const schema_version of [0, 4, '3']) {
    const marker = { schema_version };
    assert.throws(() => writeReleaseMarker(state, marker), code('PUBLICATION_FAILED'));
    writeFileSync(join(state, 'release-marker.json'), JSON.stringify(marker));
    assert.throws(() => readReleaseMarker(state), code('PUBLICATION_FAILED'));
  }
});
test('completeTreeHash and filesystem operations operate mode-free and allow broad permissions', () => {
  const root = temporaryDirectory();
  const file1 = join(root, 'a.txt');
  writeFileSync(file1, 'hello');
  const sub = join(root, 'sub');
  mkdirSync(sub);
  const file2 = join(sub, 'b.txt');
  writeFileSync(file2, 'world');

  const initialHash = completeTreeHash(root);

  if (process.platform !== 'win32') {
    chmodSync(file1, 0o777);
    chmodSync(sub, 0o777);
    chmodSync(file2, 0o600);
    assert.equal(completeTreeHash(root), initialHash, 'completeTreeHash must be invariant under mode changes');
  }

  const state = join(root, 'state');
  mkdirSync(state);
  if (process.platform !== 'win32') {
    chmodSync(state, 0o777);
  }
  const policy = join(state, 'policy.json');
  writeAtomicFile(policy, new TextEncoder().encode('content'));
  assert.equal(readFileSync(policy, 'utf8'), 'content');

  withPublishLock(state, () => {
    assert.equal(statSync(join(state, 'publish.lock')).isFile(), true);
  });
});
test('staged-root cleanup refuses an inode-replaced directory', () => {
  const root = temporaryDirectory();
  const stage = createStagedRoot(root);
  const backup = `${stage.path}.bak`;
  renameSync(stage.path, backup);
  mkdirSync(stage.path);
  rmSync(backup, { recursive: true, force: true });
  writeFileSync(join(stage.path, 'sentinel'), 'keep');
  assert.throws(() => stage.cleanup(), code('PATH_UNSAFE'));
  assert.equal(readFileSync(join(stage.path, 'sentinel'), 'utf8'), 'keep');
  rmSync(stage.path, { recursive: true, force: true });
});
test('publishers enforce mutual exclusion on the lock protocol', async () => {
  const root = temporaryDirectory();
  const state = join(root, 'state');
  const childScript = `
    const { withPublishLock } = require('./dist/index.js');
    withPublishLock(process.argv[1], () => {
      process.stdout.write('ready\\n');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30000);
    });
  `;
  const child = spawn(process.execPath, ['-e', childScript, state], {
    cwd: process.cwd(),
    stdio: ['ignore', 'pipe', 'pipe']
  });
  await new Promise((resolve, reject) => {
    child.stdout.once('data', resolve);
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`lock holder exited: ${code}`)));
  });
  assert.throws(() => withPublishLock(state, () => {}), code('PUBLICATION_FAILED'));
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  await exited;
});
test('lock readers reject malformed metadata and preserve uncertain locks', () => {
  const root = temporaryDirectory();
  const state = join(root, 'state');
  mkdirSync(state, { mode: 0o700 });
  const lock = join(state, 'publish.lock');
  const token = 'a'.repeat(32);
  const payloads = [
    `{"pid":1,"startedAt":1,"token":"${token}","processStart":null,"pid":2}`,
    `{"pid":1,"token":"${token}","processStart":null}`,
    `{"pid":NaN,"startedAt":1,"token":"${token}","processStart":null}`,
    'x'.repeat(4097)
  ];
  for (const payload of payloads) {
    writeFileSync(lock, payload); chmodSync(lock, 0o600);
    assert.throws(() => withPublishLock(state, () => {}), code('PUBLICATION_FAILED'));
    assert.equal(readFileSync(lock, 'utf8'), payload);
    rmSync(lock);
  }
  symlinkSync(join(root, 'missing-marker'), join(state, 'release-marker.json'));
  assert.throws(() => readReleaseMarker(state), code('PATH_UNSAFE'));
});
test('stale locks are quarantined before replacement', () => {
  const root = temporaryDirectory();
  const state = join(root, 'state');
  mkdirSync(state, { mode: 0o700 });
  writeFileSync(join(state, 'publish.lock'), JSON.stringify({
    pid: 999999999, startedAt: 1, token: 'b'.repeat(32), processStart: null
  }));
  chmodSync(join(state, 'publish.lock'), 0o600);
  withPublishLock(state, () => assert.equal(statSync(join(state, 'publish.lock')).isFile(), true));
  assert.equal(readdirSync(state).some((name) => name.includes('.stale-')), false);
});

const lockModuleUrl = new URL('../../dist/filesystem/locking.js', import.meta.url).href;
function lockState() {
  const state = join(temporaryDirectory(), 'state');
  mkdirSync(state);
  return { state, lock: join(state, 'publish.lock') };
}
function fileError(errorCode) {
  return Object.assign(new Error(errorCode), { code: errorCode });
}
function linksUnsupported(errorCode = 'ENOTSUP') {
  return { linkSync: () => { throw fileError(errorCode); } };
}
/** Runs `callback` with the given `node:fs` functions; imported names change too, so call saved originals inside them. */
function withFileSystem(overrides, callback) {
  const originals = Object.fromEntries(Object.keys(overrides).map((name) => [name, fs[name]]));
  Object.assign(fs, overrides);
  syncBuiltinESMExports();
  try { return callback(); } finally {
    Object.assign(fs, originals);
    syncBuiltinESMExports();
  }
}
function writeEmptyLock(lock, ageSeconds) {
  writeFileSync(lock, '');
  const time = Date.now() / 1000 - ageSeconds;
  utimesSync(lock, time, time);
}
function waitForFile(path) {
  const deadline = Date.now() + 10_000;
  while (!existsSync(path)) {
    assert.ok(Date.now() < deadline, `timed out waiting for ${path}`);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
  }
}

for (const [mode, overrides] of [['hard links', {}], ['no hard links', linksUnsupported()]]) {
  test(`an old empty lock is cleared and a fresh one is busy, with ${mode}`, () => withFileSystem(overrides, () => {
    const { state, lock } = lockState();
    writeEmptyLock(lock, 61);
    withPublishLock(state, () => assert.equal(JSON.parse(readFileSync(lock, 'utf8')).pid, process.pid));
    assert.deepEqual(readdirSync(state), []);
    for (const ageSeconds of [0, 50, -3600]) {
      writeEmptyLock(lock, ageSeconds);
      assert.throws(() => withPublishLock(state, () => {}), code('PUBLICATION_FAILED'));
      assert.deepEqual(readdirSync(state), ['publish.lock']);
      assert.equal(statSync(lock).size, 0);
    }
  }));

  test(`taking the lock leaves no temporary file, with ${mode}`, () => withFileSystem(overrides, () => {
    const { state, lock } = lockState();
    withPublishLock(state, () => {
      assert.deepEqual(readdirSync(state), ['publish.lock']);
      const held = readFileSync(lock, 'utf8');
      assert.deepEqual(Object.keys(JSON.parse(held)), ['pid', 'processStart', 'startedAt', 'token']);
      assert.throws(() => withPublishLock(state, () => {}), code('PUBLICATION_FAILED'));
      assert.deepEqual(readdirSync(state), ['publish.lock']);
      assert.equal(readFileSync(lock, 'utf8'), held);
    });
    assert.deepEqual(readdirSync(state), []);
  }));

  test(`concurrent processes never hold the lock together, with ${mode}`, async () => {
    const { state } = lockState();
    const guard = join(state, '..', 'guard');
    const script = `
      import fs from 'node:fs';
      import { syncBuiltinESMExports } from 'node:module';
      if (${mode === 'no hard links'}) {
        fs.linkSync = () => { throw Object.assign(new Error('ENOTSUP'), { code: 'ENOTSUP' }); };
        syncBuiltinESMExports();
      }
      const { withPublishLock } = await import(${JSON.stringify(lockModuleUrl)});
      let held = 0;
      const deadline = Date.now() + 15000;
      while (held < 25 && Date.now() < deadline) {
        let entered = false;
        try {
          withPublishLock(${JSON.stringify(state)}, () => {
            entered = true;
            fs.closeSync(fs.openSync(${JSON.stringify(guard)}, 'wx'));
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1);
            fs.unlinkSync(${JSON.stringify(guard)});
            held += 1;
          });
        } catch (error) {
          if (entered || error.code !== 'PUBLICATION_FAILED') throw error;
        }
      }
      if (held < 25) throw new Error('held the lock only ' + held + ' times');
    `;
    const results = await Promise.all(Array.from({ length: 4 }, async () => {
      const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'ignore', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', (chunk) => { stderr += chunk; });
      const [status] = await once(child, 'close');
      return { status, stderr };
    }));
    for (const { status, stderr } of results) assert.equal(status, 0, stderr);
    assert.deepEqual(readdirSync(state), []);
  });

  test(`an owner paused between creating and writing its lock fails once it was cleared, with ${mode}`, async () => {
    for (const released of [false, true]) {
      const { state, lock } = lockState();
      const signal = (name) => join(state, '..', name);
      // The owner creates the lock directly, as without hard links and as an older evcrate does.
      const owner = spawn(process.execPath, ['--input-type=module', '-e', `
        import fs from 'node:fs';
        import { syncBuiltinESMExports } from 'node:module';
        const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5);
        const open = fs.openSync;
        fs.linkSync = () => { throw Object.assign(new Error('ENOTSUP'), { code: 'ENOTSUP' }); };
        fs.openSync = (path, ...rest) => {
          const descriptor = open(path, ...rest);
          if (path === ${JSON.stringify(lock)} && !fs.existsSync(${JSON.stringify(signal('paused'))})) {
            fs.writeFileSync(${JSON.stringify(signal('paused'))}, '');
            const deadline = Date.now() + 10000;
            while (!fs.existsSync(${JSON.stringify(signal('resume'))}) && Date.now() < deadline) pause();
          }
          return descriptor;
        };
        syncBuiltinESMExports();
        const { withPublishLock } = await import(${JSON.stringify(lockModuleUrl)});
        let result = 'ran';
        try { withPublishLock(${JSON.stringify(state)}, () => {}); } catch (error) { result = error.code; }
        fs.writeFileSync(${JSON.stringify(signal('writing'))}, result);
        fs.renameSync(${JSON.stringify(signal('writing'))}, ${JSON.stringify(signal('result'))});
      `], { stdio: 'inherit' });
      const exited = once(owner, 'exit');
      try {
        waitForFile(signal('paused'));
        assert.equal(statSync(lock).size, 0);
        const old = Date.now() / 1000 - 61;
        utimesSync(lock, old, old);
        const resumeOwner = () => {
          writeFileSync(signal('resume'), '');
          waitForFile(signal('result'));
          assert.equal(readFileSync(signal('result'), 'utf8'), 'PUBLICATION_FAILED');
        };
        withFileSystem(overrides, () => withPublishLock(state, () => {
          if (released) return;
          const held = readFileSync(lock, 'utf8');
          resumeOwner();
          assert.equal(readFileSync(lock, 'utf8'), held);
        }));
        if (released) resumeOwner();
      } finally {
        owner.kill('SIGKILL');
        await exited;
      }
      assert.deepEqual(readdirSync(state), []);
    }
  });
}

test('the lock is created directly only where hard links are unsupported', () => {
  for (const errorCode of ['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS']) {
    const { state, lock } = lockState();
    withFileSystem(linksUnsupported(errorCode), () => {
      withPublishLock(state, () => assert.equal(JSON.parse(readFileSync(lock, 'utf8')).pid, process.pid));
    });
    assert.deepEqual(readdirSync(state), []);
  }
  const { state } = lockState();
  withFileSystem(linksUnsupported('EIO'), () => {
    assert.throws(() => withPublishLock(state, () => assert.fail('ran without a lock')), code('PUBLICATION_FAILED'));
  });
  assert.deepEqual(readdirSync(state), []);
});

const deadOwnerLock = JSON.stringify({ pid: 999999999, startedAt: 1, token: 'c'.repeat(32), processStart: null });
for (const [start, prepare] of [
  ['no lock', () => {}],
  ['an old empty lock', (lock) => writeEmptyLock(lock, 3600)],
  ['the lock of a dead owner', (lock) => writeFileSync(lock, deadOwnerLock)]
]) {
  test(`a process killed at any step of taking the lock never blocks the next one, starting from ${start}`, () => {
    const steps = ['openSync', 'writeFileSync', 'writeSync', 'fsyncSync', 'closeSync', 'linkSync', 'renameSync', 'unlinkSync'];
    const run = (state, killAt) => spawnSync(process.execPath, ['--input-type=module', '-e', `
      import fs from 'node:fs';
      import { syncBuiltinESMExports } from 'node:module';
      import mark from ${JSON.stringify(markUrl)};
      const { withPublishLock } = await import(${JSON.stringify(lockModuleUrl)});
      let step = 0;
      const write = fs.writeSync;
      for (const name of ${JSON.stringify(steps)}) {
        const original = fs[name];
        fs[name] = (...args) => {
          step += 1;
          if (step === ${killAt}) {
            write(1, name + ' ' + args[0]);
            mark.killSelf();
          }
          return original(...args);
        };
      }
      syncBuiltinESMExports();
      withPublishLock(${JSON.stringify(state)}, () => {});
    `], { encoding: 'utf8', timeout: 10_000 });
    const killed = [];
    for (let killAt = 1; ; killAt += 1) {
      assert.ok(killAt < 100, 'the lock steps never ended');
      const { state, lock } = lockState();
      prepare(lock);
      const before = existsSync(lock) ? readFileSync(lock, 'utf8') : null;
      const result = run(state, killAt);
      if (!wasKilled(result)) {
        assert.equal(result.status, 0, result.stderr);
        break;
      }
      killed.push(result.stdout);
      const left = existsSync(lock) ? readFileSync(lock, 'utf8') : null;
      if (left !== null && left !== before) assert.match(JSON.parse(left).token, /^[a-f0-9]{32}$/u, `step ${killAt}`);
      withPublishLock(state, () => assert.equal(JSON.parse(readFileSync(lock, 'utf8')).pid, process.pid));
      assert.equal(existsSync(lock), false);
    }
    assert.ok(killed.length >= 5, `only ${killed.length} steps were killed`);
    if (start !== 'no lock') {
      assert.ok(killed.some((step) => step.startsWith('renameSync ')), 'no kill before the stale lock was moved');
      assert.ok(killed.some((step) => /^unlinkSync .*\.stale-/u.test(step)), 'no kill before the moved lock was deleted');
    }
  });
}

test('an old lock with unreadable content is refused and kept', () => {
  const { state, lock } = lockState();
  for (const payload of ['{', '\n', '{}', '{"pid":1,"startedAt":1}', 'x'.repeat(4097)]) {
    writeFileSync(lock, payload);
    const old = Date.now() / 1000 - 3600;
    utimesSync(lock, old, old);
    assert.throws(() => withPublishLock(state, () => assert.fail('ran without a lock')), code('PUBLICATION_FAILED'));
    assert.deepEqual(readdirSync(state), ['publish.lock']);
    assert.equal(readFileSync(lock, 'utf8'), payload);
  }
});

test('a write or sync error while taking the lock leaves nothing behind', () => {
  const write = fs.writeFileSync;
  const failures = {
    'before writing': { writeFileSync: (file, ...rest) => { if (typeof file === 'number') throw fileError('ENOSPC'); return write(file, ...rest); } },
    'after a partial write': {
      writeFileSync: (file, data, ...rest) => {
        if (typeof file !== 'number') return write(file, data, ...rest);
        write(file, data.subarray(0, 10));
        throw fileError('ENOSPC');
      }
    },
    'on sync': { fsyncSync: () => { throw fileError('EIO'); } }
  };
  for (const [when, overrides] of Object.entries(failures)) {
    const { state } = lockState();
    withFileSystem(overrides, () => {
      assert.throws(() => withPublishLock(state, () => assert.fail('ran without a lock')), code('PUBLICATION_FAILED'), when);
    });
    assert.deepEqual(readdirSync(state), [], when);
    withPublishLock(state, () => {});
  }
});

test('an entry already at the temporary name is refused and kept, and is not taken for a lock', (t) => {
  const open = fs.openSync;
  const link = fs.symlinkSync;
  const write = fs.writeFileSync;
  const entries = {
    'a link to a file': (path, target) => link(target, path),
    'a link to nothing': (path, target) => link(`${target}-missing`, path),
    'a file': (path) => write(path, 'someone else')
  };
  for (const [entry, plant] of Object.entries(entries)) {
    if (entry === 'a link to nothing' && process.platform === 'win32') {
      t.diagnostic('skipped on Windows: a link to nothing; Node has no no-follow exclusive create there');
      continue;
    }
    for (const locked of [false, true]) {
      const label = `${entry}, ${locked ? 'old empty lock' : 'no lock'}`;
      const { state, lock } = lockState();
      const target = join(state, '..', 'target');
      write(target, 'target');
      if (locked) writeEmptyLock(lock, 3600);
      const planted = [];
      withFileSystem({
        openSync: (path, ...rest) => {
          if (/\.publish\.lock\.\d+\.[a-f0-9]{16}\.tmp$/u.test(path)) {
            plant(path, target);
            planted.push(path);
          }
          return open(path, ...rest);
        }
      }, () => {
        assert.throws(() => withPublishLock(state, () => assert.fail('ran without a lock')), code('PUBLICATION_FAILED'), label);
      });
      assert.equal(planted.length, 1, label);
      assert.equal(lstatSync(planted[0]).isSymbolicLink(), entry !== 'a file', label);
      if (entry === 'a file') assert.equal(readFileSync(planted[0], 'utf8'), 'someone else', label);
      assert.equal(readFileSync(target, 'utf8'), 'target', label);
      assert.equal(existsSync(`${target}-missing`), false, label);
      assert.equal(existsSync(lock), locked, label);
      assert.equal(readdirSync(state).length, locked ? 2 : 1, label);
      if (locked) assert.equal(statSync(lock).size, 0, label);
    }
  }
});

test('a moved live lock is kept aside when a newer lock took its place', () => {
  const { state, lock } = lockState();
  const liveLock = (letter) => JSON.stringify({ pid: process.pid, startedAt: 1, token: letter.repeat(32), processStart: null });
  const rename = fs.renameSync;
  writeEmptyLock(lock, 3600);
  withFileSystem({
    renameSync: (from, to) => {
      unlinkSync(from);
      writeFileSync(from, liveLock('d'));
      rename(from, to);
      writeFileSync(from, liveLock('e'));
    }
  }, () => {
    assert.throws(() => withPublishLock(state, () => assert.fail('ran without a lock')), code('PUBLICATION_FAILED'));
  });
  assert.equal(readFileSync(lock, 'utf8'), liveLock('e'));
  const others = readdirSync(state).filter((name) => name !== 'publish.lock');
  assert.equal(others.length, 1);
  assert.match(others[0], /^\.publish\.lock\.stale-[a-f0-9]{32}$/u);
  assert.equal(readFileSync(join(state, others[0]), 'utf8'), liveLock('d'));
});

test('a link in place of the lock is refused and kept', () => {
  const { state, lock } = lockState();
  const target = join(state, '..', 'target');
  writeEmptyLock(target, 3600);
  for (const destination of [target, join(state, '..', 'missing')]) {
    symlinkSync(destination, lock);
    assert.throws(() => withPublishLock(state, () => {}), code('PATH_UNSAFE'));
    assert.equal(lstatSync(lock).isSymbolicLink(), true);
    assert.deepEqual(readdirSync(state), ['publish.lock']);
    rmSync(lock);
  }
  assert.equal(statSync(target).size, 0);
  // The link appears only after the path was checked.
  const link = fs.linkSync;
  withFileSystem({
    linkSync: (from, to) => { symlinkSync(target, to); return link(from, to); }
  }, () => assert.throws(() => withPublishLock(state, () => {}), code('PUBLICATION_FAILED')));
  assert.equal(lstatSync(lock).isSymbolicLink(), true);
  assert.deepEqual(readdirSync(state), ['publish.lock']);
});

test('a live lock that replaced an old empty one while it was being cleared is put back', () => {
  const { state, lock } = lockState();
  writeEmptyLock(lock, 61);
  const live = JSON.stringify({ pid: process.pid, startedAt: 1, token: 'c'.repeat(32), processStart: null });
  const rename = fs.renameSync;
  let inode;
  withFileSystem({
    renameSync: (from, to) => {
      unlinkSync(lock);
      writeFileSync(lock, live);
      inode = statSync(lock).ino;
      return rename(from, to);
    }
  }, () => assert.throws(() => withPublishLock(state, () => {}), code('PUBLICATION_FAILED')));
  assert.equal(readFileSync(lock, 'utf8'), live);
  assert.equal(statSync(lock).ino, inode);
  assert.deepEqual(readdirSync(state), ['publish.lock']);
});

test('promotion commits a staged set or restores the previous complete set', () => {
  const root = temporaryDirectory();
  const stage = stagedDirectory(root);
  const oldA = join(root, 'a');
  const oldB = join(root, 'b');
  mkdirSync(oldA); mkdirSync(oldB);
  writeFileSync(join(oldA, 'value'), 'old-a');
  writeFileSync(join(oldB, 'value'), 'old-b');
  const newA = join(stage.path, 'stage-a');
  const newB = join(stage.path, 'stage-b');
  mkdirSync(newA); mkdirSync(newB);
  writeFileSync(join(newA, 'value'), 'new-a');
  writeFileSync(join(newB, 'value'), 'new-b');
  promoteTransaction([
    { source: newA, destination: oldA },
    { source: newB, destination: oldB }
  ], { stageRoot: stage });
  assert.equal(readFileSync(join(oldA, 'value'), 'utf8'), 'new-a');
  assert.equal(readFileSync(join(oldB, 'value'), 'utf8'), 'new-b');

  const outside = join(root, 'outside');
  mkdirSync(outside); writeFileSync(join(outside, 'value'), 'outside');
  assert.throws(() => promoteTransaction([{ source: outside, destination: oldA }], { stageRoot: stage }), code('PATH_UNSAFE'));
  const next = join(stage.path, 'stage-next');
  mkdirSync(next); writeFileSync(join(next, 'value'), 'next');
  assert.throws(() => promoteTransaction([{ source: next, destination: oldA }], {
    stageRoot: stage, hooks: { beforePromote: () => { throw new Error('injected boundary'); } }
  }), code('PUBLICATION_FAILED'));
  assert.equal(readFileSync(join(oldA, 'value'), 'utf8'), 'new-a');
  assert.equal(readFileSync(join(next, 'value'), 'utf8'), 'next');
});
test('promotion defaults to publication failures when CAS code is omitted', () => {
  const root = temporaryDirectory();
  const stage = stagedDirectory(root);
  const destination = join(root, 'destination');
  const source = join(stage.path, 'source');
  mkdirSync(destination); writeFileSync(join(destination, 'value'), 'old');
  mkdirSync(source); writeFileSync(join(source, 'value'), 'new');
  assert.throws(() => promoteTransaction([{ source, destination }], {
    stageRoot: stage, hooks: { beforePromote: () => { throw new Error('default failure'); } }
  }), code('PUBLICATION_FAILED'));
  assert.equal(readFileSync(join(destination, 'value'), 'utf8'), 'old');
  assert.equal(readFileSync(join(source, 'value'), 'utf8'), 'new');
});
test('promotion rejects destination and source changes at rename boundaries', () => {
  const root = temporaryDirectory();
  const stage = stagedDirectory(root);
  const destination = join(root, 'destination');
  mkdirSync(destination); writeFileSync(join(destination, 'value'), 'old');
  const source = join(stage.path, 'source');
  mkdirSync(source); writeFileSync(join(source, 'value'), 'new');
  assert.throws(() => promoteTransaction([{ source, destination }], {
    stageRoot: stage,
    hooks: { beforeBackup: () => writeFileSync(join(destination, 'value'), 'tampered') }
  }), code('ROLLBACK_FAILED'));
  assert.equal(readFileSync(join(destination, 'value'), 'utf8'), 'tampered');

  const secondRoot = temporaryDirectory();
  const secondStage = stagedDirectory(secondRoot);
  const secondDestination = join(secondRoot, 'destination');
  mkdirSync(secondDestination); writeFileSync(join(secondDestination, 'value'), 'old');
  const secondSource = join(secondStage.path, 'source');
  mkdirSync(secondSource); writeFileSync(join(secondSource, 'value'), 'new');
  assert.throws(() => promoteTransaction([{ source: secondSource, destination: secondDestination }], {
    stageRoot: secondStage,
    hooks: { beforePromote: () => writeFileSync(join(secondSource, 'value'), 'tampered') }
  }), code('PUBLICATION_FAILED'));
  assert.equal(readFileSync(join(secondDestination, 'value'), 'utf8'), 'old');
});
test('promotion recovery accepts the Python authority journal shape', () => {
  const root = temporaryDirectory();
  const destination = join(root, 'artifact');
  const backupDir = join(root, '.evcrate-promotion-python');
  mkdirSync(destination);
  writeFileSync(join(destination, 'value'), 'old');
  mkdirSync(backupDir);
  renameSync(destination, join(backupDir, 'artifact'));
  writeFileSync(join(root, PROMOTION_JOURNAL_NAME), JSON.stringify({
    backup_dir: '.evcrate-promotion-python', destinations: ['artifact'], originally_present: [true]
  }));
  recoverInterruptedPromotion(root);
  assert.equal(readFileSync(join(destination, 'value'), 'utf8'), 'old');
});
test('committed promotion recovery completes a deletion without a destination', () => {
  const root = temporaryDirectory();
  const backupDir = join(root, '.evcrate-promotion-delete');
  mkdirSync(backupDir);
  writeFileSync(join(backupDir, 'artifact'), 'old');
  writeFileSync(join(root, PROMOTION_JOURNAL_NAME), JSON.stringify({
    backup_dir: '.evcrate-promotion-delete', destinations: ['artifact'], originally_present: [true],
    intended_hashes: [null], committed: true
  }));
  recoverInterruptedPromotion(root);
  assert.equal(false, (() => { try { statSync(join(root, 'artifact')); return true; } catch { return false; } })());
  assert.equal(false, (() => { try { statSync(join(root, PROMOTION_JOURNAL_NAME)); return true; } catch { return false; } })());
});

test('promotion recovery refuses to delete an unexpected destination', () => {
  const root = temporaryDirectory();
  const destination = join(root, 'artifact');
  const backupDir = join(root, '.evcrate-promotion-attacker');
  mkdirSync(backupDir);
  writeFileSync(destination, 'keep');
  writeFileSync(join(root, PROMOTION_JOURNAL_NAME), JSON.stringify({
    backup_dir: '.evcrate-promotion-attacker', destinations: ['artifact'], originally_present: [false]
  }));
  assert.throws(() => recoverInterruptedPromotion(root), code('ROLLBACK_FAILED'));
  assert.equal(readFileSync(destination, 'utf8'), 'keep');
});

test('hashFile, completeTreeHash, and listPublicationFiles enforce byte bounds before reading', () => {
  const read = fs.readSync;
  const countReads = (fn) => {
    let calls = 0;
    withFileSystem({ readSync: (...args) => { calls += 1; return read(...args); } }, fn);
    return calls;
  };

  // Positive control: prove the readSync spy fires for within-limit files.
  const okRoot = temporaryDirectory();
  const small = join(okRoot, 'small.bin');
  writeFileSync(small, Buffer.alloc(16, 0x61));
  assert.ok(countReads(() => hashFile(small, 32)) > 0);
  assert.ok(countReads(() => completeTreeHash(okRoot, {
    maxFiles: 10, maxDirectories: 10, maxBytes: 1024, maxFileBytes: 32, maxDepth: 4, maxPathBytes: 256
  })) > 0);
  assert.ok(countReads(() => listPublicationFiles(okRoot)) > 0);

  // Per-file limit breach must reject before any readSync call.
  const root = temporaryDirectory();
  const oversized = join(root, 'big.bin');
  writeFileSync(oversized, Buffer.alloc(64, 0x61));
  assert.equal(countReads(() => assert.throws(() => hashFile(oversized, 32), RangeError)), 0);
  assert.equal(countReads(() => assert.throws(
    () => completeTreeHash(root, {
      maxFiles: 10, maxDirectories: 10, maxBytes: 1024, maxFileBytes: 32, maxDepth: 4, maxPathBytes: 256
    }),
    code('PATH_UNSAFE')
  )), 0);

  // Cumulative maxBytes and maxFiles limits must reject the offending file before reading it.
  const budgetRoot = temporaryDirectory();
  writeFileSync(join(budgetRoot, 'a.bin'), Buffer.alloc(20, 0x61));
  writeFileSync(join(budgetRoot, 'b.bin'), Buffer.alloc(20, 0x62));
  // First file (a.bin) is within maxFiles=1 (1 read); second (b.bin) is rejected before reading.
  assert.equal(countReads(() => assert.throws(
    () => completeTreeHash(budgetRoot, {
      maxFiles: 1, maxDirectories: 10, maxBytes: 1024, maxFileBytes: 32, maxDepth: 4, maxPathBytes: 256
    }),
    code('PATH_UNSAFE')
  )), 1);
  // First file (20 B) fits in 30 B cumulative limit; second (20 B) exceeds remaining 10 B and is rejected pre-read.
  const readFds = [];
  withFileSystem({ readSync: (...args) => { readFds.push(args[0]); return read(...args); } }, () => {
    assert.throws(
      () => completeTreeHash(budgetRoot, {
        maxFiles: 10, maxDirectories: 10, maxBytes: 30, maxFileBytes: 32, maxDepth: 4, maxPathBytes: 256
      }),
      code('PATH_UNSAFE')
    );
  });
  assert.equal(readFds.length, 1);

  const pubRoot = temporaryDirectory();
  const pubBig = join(pubRoot, 'too-big.bin');
  writeFileSync(pubBig, '');
  truncateSync(pubBig, MAX_PUBLICATION_FILE_BYTES + 1);
  assert.equal(countReads(() => assert.throws(() => listPublicationFiles(pubRoot), code('PUBLICATION_FAILED'))), 0);

  // Direct publicationNode coverage for private hashNodeFile oversized guard & positive read control.
  assert.ok(countReads(() => assert.equal(publicationNode(small).present, true)) > 0);
  assert.equal(countReads(() => assert.throws(() => publicationNode(pubBig), RangeError)), 0);

  assert.equal('hashFileOpened' in publicApi, false);
  assert.equal('readBoundedFileOpened' in publicApi, false);
});

test('writeAtomicProjectionFile accepts WriteAtomicOptions object and boolean overloads', () => {
  const root = temporaryDirectory();
  const target = join(root, 'projected.txt');
  writeAtomicProjectionFile(target, new TextEncoder().encode('hello\n'), { executable: false, syncDir: false });
  assert.equal(readFileSync(target, 'utf8'), 'hello\n');
  writeAtomicProjectionFile(target, new TextEncoder().encode('world\n'), false);
  assert.equal(readFileSync(target, 'utf8'), 'world\n');
  writeAtomicProjectionFile(target, new TextEncoder().encode('exec\n'), true);
  assert.equal(readFileSync(target, 'utf8'), 'exec\n');
  if (process.platform !== 'win32') {
    assert.notEqual(statSync(target).mode & 0o111, 0);
  }
});
