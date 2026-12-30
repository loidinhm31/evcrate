import assert from 'node:assert/strict';
import childProcess, { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { withPublishLock } from '../../dist/index.js';
import { ownerAlive } from '../../dist/filesystem/process-identity.js';
import { makeTempDir } from './parity-verification-helpers.mjs';
import {
  assertNoLeftovers, assertPersonFiles, assertSucceeded, childEnv, createCase, publish,
  recover, stateDirOf
} from './publication-kill-helpers.mjs';
import { createSyntheticPackage } from './synthetic-package-fixture.mjs';

const windows = process.platform === 'win32';
const linux = process.platform === 'linux';
const HOUR_MS = 3_600_000;
const COMPARES_STARTS = windows || linux ? false : 'evcrate compares process start times only on Windows and Linux';
const WINDOWS_ONLY = windows ? false : 'the rule under test applies only on Windows';
const moduleUrl = (path) => JSON.stringify(new URL(`../../dist/${path}`, import.meta.url).href);

/** A folder for one test, removed after it. */
function temporaryRoot(t) {
  const root = makeTempDir('evcrate-lock-owner-');
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

/** A live process that has nothing to do with a lock. `start` is what it would record as its own start. */
async function idleChild(t, root) {
  const child = spawn(process.execPath, ['--input-type=module', '--eval', `
    import { ownProcessStart } from ${moduleUrl('filesystem/process-identity.js')};
    process.stdout.write(JSON.stringify(ownProcessStart()));
    setInterval(() => {}, 1000);
  `], { env: childEnv(join(root, 'idle')), stdio: ['ignore', 'pipe', 'inherit'] });
  const exited = once(child, 'exit');
  t.after(async () => { child.kill('SIGKILL'); await exited; });
  const [output] = await Promise.race([
    once(child.stdout, 'data'),
    exited.then(([code]) => { throw new Error(`the idle child exited: ${code}`); })
  ]);
  return { pid: child.pid, start: JSON.parse(output) };
}

/** A start an hour before the child: the lock was written by an earlier process with the same ID. */
const earlierStart = (child) => windows ? String(Number(child.start) - HOUR_MS) : '1';

const lockText = (pid, processStart) => JSON.stringify({ pid, startedAt: 1, token: 'a'.repeat(32), processStart });
function lockState(root, content) {
  const state = join(root, 'state');
  mkdirSync(state, { recursive: true });
  const lock = join(state, 'publish.lock');
  if (content !== undefined) writeFileSync(lock, content);
  return { state, lock };
}
function assertTakenOver({ state, lock }) {
  let owner;
  withPublishLock(state, () => { owner = JSON.parse(readFileSync(lock, 'utf8')); });
  assert.equal(owner.pid, process.pid);
  assert.deepEqual(readdirSync(state), []);
}
function assertRefused({ state, lock }) {
  const before = readFileSync(lock, 'utf8');
  assert.throws(
    () => withPublishLock(state, () => assert.fail('ran without the lock')),
    (error) => error?.code === 'PUBLICATION_FAILED'
  );
  assert.equal(readFileSync(lock, 'utf8'), before);
  assert.deepEqual(readdirSync(state), ['publish.lock']);
}

test('a lock whose ID now belongs to a later process is taken over', { skip: COMPARES_STARTS }, async (t) => {
  const root = temporaryRoot(t);
  const child = await idleChild(t, root);
  assertTakenOver(lockState(root, lockText(child.pid, earlierStart(child))));
});

test('a live owner keeps its lock', async (t) => {
  const root = temporaryRoot(t);
  const child = await idleChild(t, root);
  assertRefused(lockState(root, lockText(child.pid, child.start)));
});

test('a lock without a recorded start is kept while its ID is live', async (t) => {
  const root = temporaryRoot(t);
  const child = await idleChild(t, root);
  assertRefused(lockState(root, lockText(child.pid, null)));
});

test('a lock whose ID now belongs to a protected process is taken over', { skip: WINDOWS_ONLY }, (t) => {
  const root = temporaryRoot(t);
  // The probes get their own profile, and no modules of the PowerShell that may have started this test.
  const env = Object.fromEntries(
    Object.entries(childEnv(join(root, 'probe'))).filter(([name]) => !/^PSModulePath$/iu.test(name))
  );
  const probe = (program, args) => {
    const file = join(process.env.SystemRoot, 'System32', program);
    const result = spawnSync(file, args, { encoding: 'utf8', env, windowsHide: true });
    assert.equal(result.status, 0, `${program} failed: ${result.error ?? result.stderr}`);
    return result.stdout.trim();
  };
  let pid = 4;
  const created = probe('WindowsPowerShell\\v1.0\\powershell.exe', [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
    "(Get-WmiObject Win32_Process -Filter 'ProcessId=4').CreationDate"
  ]);
  if (created === '') {
    const listed = probe('tasklist.exe', ['/FI', 'IMAGENAME eq lsass.exe', '/FO', 'CSV', '/NH']);
    pid = Number(/^"lsass\.exe","(\d+)"/iu.exec(listed)?.[1]);
  }
  assert.ok(Number.isSafeInteger(pid), 'no protected process found');
  assert.throws(() => process.kill(pid, 0), { code: 'EPERM' }, `process ${pid} is not protected from this test`);
  assertTakenOver(lockState(root, lockText(pid, '1')));
});

test('a new lock records the start of its process and starts no process', (t) => {
  const { state, lock } = lockState(temporaryRoot(t));
  const started = t.mock.method(childProcess, 'spawnSync');
  let recorded;
  withPublishLock(state, () => { recorded = JSON.parse(readFileSync(lock, 'utf8')).processStart; });
  assert.equal(started.mock.callCount(), 0);
  if (windows) {
    assert.match(recorded, /^\d+$/u);
    const start = Date.now() - process.uptime() * 1000;
    assert.ok(Math.abs(Number(recorded) - start) < 2000, `recorded ${recorded}, started near ${start}`);
  } else if (linux) {
    const stat = readFileSync(`/proc/${process.pid}/stat`, 'utf8');
    assert.equal(recorded, stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19]);
  } else {
    assert.equal(recorded, null);
  }
});

test('a process without SystemRoot and WINDIR still takes over the lock', { skip: WINDOWS_ONLY }, async (t) => {
  const root = temporaryRoot(t);
  const child = await idleChild(t, root);
  const { state } = lockState(root, lockText(child.pid, earlierStart(child)));
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', `
    import { withPublishLock } from ${moduleUrl('index.js')};
    for (const name of Object.keys(process.env)) if (/^(?:SystemRoot|WINDIR)$/iu.test(name)) delete process.env[name];
    withPublishLock(${JSON.stringify(state)}, () => process.stdout.write('taken over'));
  `], { encoding: 'utf8', env: childEnv(join(root, 'taker')) });
  assert.equal(result.stdout, 'taken over', result.stderr);
});

test('publish and recover pass a lock left for an unrelated live process', { skip: COMPARES_STARTS }, async (t) => {
  const pkgV1 = createSyntheticPackage({ activeTargets: ['claude'], filesPerTarget: 4, variant: 'v1' });
  const pkgV2 = createSyntheticPackage({ activeTargets: ['claude'], filesPerTarget: 4, variant: 'v2' });
  t.after(() => { pkgV1.cleanup(); pkgV2.cleanup(); });
  const root = temporaryRoot(t);
  const child = await idleChild(t, root);
  const item = createCase(root, 'claude', { scope: 'home' });
  assertSucceeded(await publish(item, pkgV1.packageRoot), 'first publish');
  const lock = join(stateDirOf(item), 'publish.lock');
  for (const [what, run] of Object.entries({
    recover: () => recover(item, pkgV1.packageRoot), publish: () => publish(item, pkgV2.packageRoot)
  })) {
    writeFileSync(lock, lockText(child.pid, earlierStart(child)));
    assertSucceeded(await run(), what);
    assert.equal(existsSync(lock), false, `${what} left the lock`);
  }
  assertPersonFiles(item);
  assertNoLeftovers(item);
});

/**
 * The Windows rules with the answers of Windows replaced, so each one is checked on every system: `answer` is what
 * the query returns and `denied` is the error of the process check. The tests above ask the real Windows.
 */
function windowsRules(t, { answer = {}, denied, environment = {} } = {}) {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  const saved = process.env;
  t.after(() => { Object.defineProperty(process, 'platform', platform); process.env = saved; });
  Object.defineProperty(process, 'platform', { ...platform, value: 'win32' });
  process.env = environment;
  t.mock.method(process, 'kill', () => {
    if (denied !== undefined) throw Object.assign(new Error(denied), { code: denied });
    return true;
  });
  return t.mock.method(childProcess, 'spawnSync', () => ({ status: 0, stdout: '', ...answer }));
}
// 12:00:00.500 at UTC+7 is 05:00:00.500 UTC.
const CREATED = '20261225120000.500999+420\r\n';
const CREATED_MS = Date.UTC(2026, 11, 25, 5, 0, 0, 500);

test('on Windows only a clearly later creation time makes a live ID stale', async (t) => {
  const cases = {
    'created more than a second later': [{ stdout: CREATED }, CREATED_MS - 1001, false],
    'created a second later': [{ stdout: CREATED }, CREATED_MS - 1000, true],
    'created before the recorded start': [{ stdout: CREATED }, CREATED_MS + 15, true],
    'an offset west of UTC': [{ stdout: '20261225000000.500999-300' }, CREATED_MS - 1001, false],
    'no creation time': [{ stdout: '\r\n' }, 1, true],
    'another date form': [{ stdout: '12/25/2026 12:00:00' }, 1, true],
    'an impossible date': [{ stdout: '20261325120000.500999+420' }, 1, true],
    'a failed query': [{ status: 1, stdout: CREATED }, 1, true],
    'a query that timed out': [{ status: null, stdout: CREATED, error: new Error('ETIMEDOUT') }, 1, true],
    'a query that did not start': [{ status: null, stdout: null, error: new Error('ENOENT') }, 1, true]
  };
  for (const [name, [answer, recorded, alive]] of Object.entries(cases)) {
    for (const denied of [undefined, 'EPERM']) {
      await t.test(`${name}${denied ? ', access denied' : ''}`, (t) => {
        const query = windowsRules(t, { answer, denied });
        assert.equal(ownerAlive({ pid: 1234, processStart: String(recorded) }), alive);
        assert.equal(query.mock.callCount(), 1);
      });
    }
  }
});

test('on Windows nothing is queried when the answer cannot matter', async (t) => {
  const cases = {
    'no recorded start': [{ pid: 1234, processStart: null }, undefined, true],
    'an empty recorded start': [{ pid: 1234, processStart: '' }, undefined, true],
    'a recorded start that is not a number': [{ pid: 1234, processStart: '12a' }, undefined, true],
    'an invalid ID': [{ pid: 0, processStart: '1' }, undefined, true],
    'an ID that is gone': [{ pid: 1234, processStart: '1' }, 'ESRCH', false],
    'an unknown error': [{ pid: 1234, processStart: '1' }, 'EINVAL', true]
  };
  for (const [name, [owner, denied, alive]] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const query = windowsRules(t, { answer: { stdout: CREATED }, denied });
      assert.equal(ownerAlive(owner), alive);
      assert.equal(query.mock.callCount(), 0);
    });
  }
});

test('the Windows query uses the system PowerShell and a clean environment', async (t) => {
  const cases = {
    'SystemRoot first': [{ SystemRoot: 'D:\\Win', WINDIR: 'E:\\Other' }, 'D:\\Win'],
    'then WINDIR': [{ WINDIR: 'E:\\Other' }, 'E:\\Other'],
    'then the default': [{}, 'C:\\Windows'],
    'an empty SystemRoot is passed over': [{ SystemRoot: '', WINDIR: 'E:\\Other' }, 'E:\\Other'],
    'a blank SystemRoot is passed over': [{ SystemRoot: '  ', WINDIR: 'E:\\Other' }, 'E:\\Other'],
    'a relative SystemRoot is passed over': [{ SystemRoot: 'Win', WINDIR: 'E:\\Other' }, 'E:\\Other'],
    'an empty SystemRoot alone': [{ SystemRoot: '' }, 'C:\\Windows'],
    'no usable folder': [{ SystemRoot: '', WINDIR: 'Win' }, 'C:\\Windows'],
    'spaces around a folder': [{ SystemRoot: ' D:\\Win ' }, 'D:\\Win'],
    'no usable folder on a named drive': [{ SystemRoot: '\\Windows', WINDIR: '\\\\server\\share' }, 'C:\\Windows']
  };
  for (const folder of [
    'C:Windows', '\\Windows', '/Windows', '\\\\server\\share', '//server/share', '\\\\?\\C:\\Windows', 'C:\\Windows\\..\\evil'
  ]) {
    cases[`${folder} is passed over`] = [{ SystemRoot: folder, WINDIR: 'E:\\Other' }, 'E:\\Other'];
  }
  for (const [name, [folders, root]] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const query = windowsRules(t, {
        environment: { ...folders, systemroot: 'X:\\spelling', windir: 'X:\\spelling', PSMODULEPATH: 'X:\\modules', KEPT: 'yes' }
      });
      // Names in the environment of Windows have no case; this plain object keeps the other spellings apart.
      ownerAlive({ pid: 1234, processStart: '1' });
      const [file, args, options] = query.mock.calls[0].arguments;
      assert.equal(file, `${root}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`);
      assert.deepEqual(args.slice(0, 4), ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command']);
      assert.match(args[4], /ProcessId=1234\b/u);
      assert.deepEqual(options.env, { KEPT: 'yes', SystemRoot: root, WINDIR: root });
      assert.equal(options.timeout, 15_000);
      assert.equal(options.windowsHide, true);
    });
  }
});
