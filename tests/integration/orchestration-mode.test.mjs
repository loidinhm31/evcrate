import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const helperPath = join(packageRoot, '.evcrate', 'source', '.claude', 'scripts', 'orchestration-mode.cjs');
const ERROR_CODES = new Set(['ROOT_INVALID', 'CONFIG_UNSAFE', 'CONFIG_INVALID', 'CONFIG_UNREADABLE']);

function createFixture(t, prefix = 'evcrate-orch-mode-') {
  const base = mkdtempSync(join(tmpdir(), prefix));
  const trackedPermissions = [];
  t.after(() => {
    const ordered = [...trackedPermissions].sort((a, b) => a.length - b.length);
    for (const target of ordered) {
      try { chmodSync(target, 0o700); } catch {}
    }
    rmSync(base, { recursive: true, force: true });
  });
  const foreignCwd = join(base, 'foreign cwd');
  const fakeHome = join(base, 'fake home');
  mkdirSync(foreignCwd, { recursive: true, mode: 0o700 });
  mkdirSync(fakeHome, { recursive: true, mode: 0o700 });
  return {
    base,
    foreignCwd,
    fakeHome,
    trackPermission(target) {
      trackedPermissions.push(target);
    }
  };
}

function writeWorkspaceConfig(workspaceRoot, content) {
  const dir = join(workspaceRoot, '.evcrate');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, 'orchestration.json');
  writeFileSync(file, content, { mode: 0o600 });
  return file;
}

function snapshotTree(root) {
  const records = [];
  function walk(dir) {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const full = join(dir, entry.name);
      const stat = lstatSync(full);
      records.push({
        path: full,
        isSymbolicLink: stat.isSymbolicLink(),
        isDirectory: stat.isDirectory(),
        isFile: stat.isFile(),
        ino: stat.ino,
        dev: stat.dev,
        mode: stat.mode,
        size: stat.size,
        bytes: stat.isFile() && !stat.isSymbolicLink() ? readFileSync(full) : null
      });
      if (stat.isDirectory() && !stat.isSymbolicLink()) walk(full);
    }
  }
  walk(root);
  return records;
}

function runSelector(args, options = {}) {
  const {
    cwd,
    env = {},
    scriptPath = helperPath,
    uid,
    gid
  } = options;
  const spawnOptions = {
    cwd,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 10000
  };
  if (uid !== undefined) spawnOptions.uid = uid;
  if (gid !== undefined) spawnOptions.gid = gid;
  return spawnSync(process.execPath, [scriptPath, ...args], spawnOptions);
}

function assertSuccess(res, expectedMode) {
  assert.equal(res.error, undefined);
  assert.equal(res.status, 0, `expected exit 0, got ${res.status}: stdout=${res.stdout} stderr=${res.stderr}`);
  assert.equal(res.stderr, '');
  assert.ok(res.stdout.endsWith('\n'));
  assert.equal(res.stdout.trimEnd().includes('\n'), false);
  const parsed = JSON.parse(res.stdout);
  assert.deepEqual(parsed, { ok: true, mode: expectedMode });
}

function assertFailure(res, expectedCode, forbiddenSubstrings = []) {
  assert.equal(res.error, undefined);
  assert.notEqual(res.status, 0, `expected nonzero exit, got 0: stdout=${res.stdout}`);
  assert.equal(res.stderr, '');
  assert.ok(res.stdout.endsWith('\n'));
  assert.equal(res.stdout.trimEnd().includes('\n'), false);
  const parsed = JSON.parse(res.stdout);
  assert.equal(parsed.ok, false);
  assert.equal(parsed.mode, undefined);
  assert.deepEqual(Object.keys(parsed), ['ok', 'error']);
  assert.deepEqual(Object.keys(parsed.error), ['code']);
  assert.ok(ERROR_CODES.has(parsed.error.code));
  if (expectedCode) assert.equal(parsed.error.code, expectedCode);
  assert.ok(Buffer.byteLength(res.stdout, 'utf8') <= 128);
  for (const forbidden of forbiddenSubstrings) {
    assert.equal(res.stdout.includes(forbidden), false, `diagnostic leaked forbidden text: ${forbidden}`);
    assert.equal(res.stderr.includes(forbidden), false, `stderr leaked forbidden text: ${forbidden}`);
  }
  return parsed;
}

test('resolves checked absence, explicit native, explicit orca, escapes, whitespace, and 1 KiB bound from foreign CWD', (t) => {
  const f = createFixture(t);
  const noConfigDir = join(f.base, 'workspace no config Việt 日本');
  const emptyDotDir = join(f.base, 'workspace empty evcrate');
  const nativeWs = join(f.base, 'workspace native');
  const orcaWs = join(f.base, 'workspace orca');
  const escapedWs = join(f.base, 'workspace escaped');
  const exactBoundWs = join(f.base, 'workspace exact 1024');
  const readOnlyWs = join(f.base, 'workspace readonly');

  mkdirSync(noConfigDir, { mode: 0o700 });
  mkdirSync(join(emptyDotDir, '.evcrate'), { recursive: true, mode: 0o700 });
  writeWorkspaceConfig(nativeWs, '{"mode":"native"}\n');
  writeWorkspaceConfig(orcaWs, ' \t\r\n{\n  "mode"\t:\r\n  "orca"\n}\n');
  writeWorkspaceConfig(escapedWs, '{"\\u006d\\u006f\\u0064\\u0065":"\\u006f\\u0072\\u0063\\u0061"}');

  const payload = '{"mode":"orca"}';
  const padded = payload + ' '.repeat(1024 - Buffer.byteLength(payload, 'utf8'));
  assert.equal(Buffer.byteLength(padded, 'utf8'), 1024);
  writeWorkspaceConfig(exactBoundWs, padded);

  const readOnlyFile = writeWorkspaceConfig(readOnlyWs, '{"mode":"orca"}');
  f.trackPermission(readOnlyWs);
  f.trackPermission(join(readOnlyWs, '.evcrate'));
  f.trackPermission(readOnlyFile);
  chmodSync(readOnlyFile, 0o444);
  chmodSync(join(readOnlyWs, '.evcrate'), 0o555);
  chmodSync(readOnlyWs, 0o555);

  const options = { cwd: f.foreignCwd, env: { HOME: f.fakeHome, USERPROFILE: f.fakeHome } };
  const before = snapshotTree(f.base);

  assertSuccess(runSelector(['--root', noConfigDir], options), 'native');
  assertSuccess(runSelector(['--root', emptyDotDir], options), 'native');
  assertSuccess(runSelector(['--root', nativeWs], options), 'native');
  assertSuccess(runSelector(['--root', orcaWs], options), 'orca');
  assertSuccess(runSelector(['--root', escapedWs], options), 'orca');
  assertSuccess(runSelector(['--root', exactBoundWs], options), 'orca');
  assertSuccess(runSelector(['--root', readOnlyWs], options), 'orca');

  assert.deepEqual(snapshotTree(f.base), before);
});

test('workspace overrides HOME; only checked absence advances to the next default', (t) => {
  const f = createFixture(t);
  const workspace = join(f.base, 'workspace');
  const noWorkspaceDir = join(f.base, 'workspace without .evcrate');
  mkdirSync(join(workspace, '.evcrate'), { recursive: true });
  mkdirSync(noWorkspaceDir);
  const options = { cwd: f.foreignCwd, env: { HOME: f.fakeHome, USERPROFILE: f.fakeHome } };
  const run = (root = workspace) => runSelector(['--root', root], options);

  const homeConfig = writeWorkspaceConfig(f.fakeHome, '{"mode":"orca"}');
  assertSuccess(run(), 'orca');
  assertSuccess(run(noWorkspaceDir), 'orca');
  writeWorkspaceConfig(workspace, '{"mode":"native"}');
  assertSuccess(run(), 'native');
  writeWorkspaceConfig(workspace, '{"mode":"typo"}');
  assertFailure(run(), 'CONFIG_INVALID', [workspace, f.fakeHome]);

  writeFileSync(homeConfig, '{"mode":"native"}');
  assertSuccess(run(noWorkspaceDir), 'native');
  writeWorkspaceConfig(workspace, '{"mode":"orca"}');
  assertSuccess(run(), 'orca');
  writeFileSync(homeConfig, '{"mode":"typo"}');
  assertFailure(run(noWorkspaceDir), 'CONFIG_INVALID', [workspace, f.fakeHome]);
  assertSuccess(run(), 'orca');
});

test('ignores unrelated environment settings, foreign CWD, ancestor, and nested configs', (t) => {
  const f = createFixture(t);
  writeWorkspaceConfig(f.foreignCwd, '{"mode":"orca"}');
  mkdirSync(join(f.fakeHome, '.claude'), { recursive: true, mode: 0o700 });
  writeFileSync(join(f.fakeHome, '.claude', 'orchestration.json'), '{"mode":"orca"}');

  const parentWs = join(f.base, 'parent');
  const childWs = join(parentWs, 'child');
  writeWorkspaceConfig(parentWs, '{"mode":"orca"}');
  mkdirSync(childWs, { mode: 0o700 });
  writeWorkspaceConfig(join(childWs, 'nested'), '{"mode":"orca"}');

  const explicitNativeWs = join(f.base, 'explicit-native');
  writeWorkspaceConfig(explicitNativeWs, '{"mode":"native"}');
  writeWorkspaceConfig(join(explicitNativeWs, 'sub'), '{"mode":"orca"}');

  const env = {
    HOME: f.fakeHome,
    USERPROFILE: f.fakeHome,
    EVCRATE_HOME: f.foreignCwd,
    EVCRATE_ORCHESTRATION_MODE: 'orca',
    ORCA_MODE: 'orca'
  };
  const before = snapshotTree(f.base);

  assertSuccess(runSelector(['--root', childWs], { cwd: f.foreignCwd, env }), 'native');
  assertSuccess(runSelector(['--root', explicitNativeWs], { cwd: f.foreignCwd, env }), 'native');
  assertSuccess(runSelector(['--root', parentWs], { cwd: f.foreignCwd, env }), 'orca');

  assert.deepEqual(snapshotTree(f.base), before);
});

test('rejects invalid CLI arguments and invalid roots with ROOT_INVALID', (t) => {
  const f = createFixture(t);
  const regularFile = join(f.base, 'not-a-dir');
  writeFileSync(regularFile, 'hello');
  const validWs = join(f.base, 'valid-ws');
  mkdirSync(validWs, { mode: 0o700 });

  const invalidArgSets = [
    [],
    ['--root'],
    ['--root', ''],
    ['--root', '   '],
    ['--root', 'relative/path'],
    ['--root', '.'],
    [`--root=${validWs}`],
    ['--root', validWs, '--extra'],
    ['--root', validWs, '--root', validWs],
    ['--other', validWs],
    ['--root', `${validWs}/`],
    ['--root', `${validWs}//sub`],
    ['--root', `${validWs}/./sub`],
    ['--root', `${validWs}/../valid-ws`],
    ['--root', `${validWs}\n`],
    ['--root', `/${'a'.repeat(4100)}`],
    ['--root', join(f.base, 'missing-dir')],
    ['--root', regularFile]
  ];

  const before = snapshotTree(f.base);
  for (const args of invalidArgSets) {
    assertFailure(runSelector(args, { cwd: f.foreignCwd }), 'ROOT_INVALID', [f.base, regularFile]);
  }
  assert.deepEqual(snapshotTree(f.base), before);
});

test('rejects malformed, duplicate, escaped-duplicate, bad UTF-8, overlong, empty, trailing, extra, and wrong-type configs', (t) => {
  const f = createFixture(t);
  const cases = [
    ['empty', Buffer.alloc(0)],
    ['whitespace-only', Buffer.from('  \t\r\n ', 'utf8')],
    ['overlong-1025', Buffer.from('{"mode":"orca"}' + ' '.repeat(1025 - 15), 'utf8')],
    ['bad-utf8-invalid-byte', Buffer.from([0xff, 0xfe, 0x7b, 0x7d])],
    ['bad-utf8-truncated', Buffer.concat([Buffer.from('{"mode":"', 'utf8'), Buffer.from([0xc3])])],
    ['utf8-bom', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('{"mode":"orca"}', 'utf8')])],
    ['duplicate-key', Buffer.from('{"mode":"native","mode":"orca"}', 'utf8')],
    ['duplicate-key-escaped-second', Buffer.from('{"mode":"native","\\u006dode":"orca"}', 'utf8')],
    ['duplicate-key-escaped-first', Buffer.from('{"\\u006dode":"orca","mode":"native"}', 'utf8')],
    ['empty-object', Buffer.from('{}', 'utf8')],
    ['unknown-key', Buffer.from('{"other":"orca"}', 'utf8')],
    ['extra-key', Buffer.from('{"mode":"orca","extra":true}', 'utf8')],
    ['trailing-comma', Buffer.from('{"mode":"orca",}', 'utf8')],
    ['wrong-root-array', Buffer.from('["orca"]', 'utf8')],
    ['wrong-root-string', Buffer.from('"orca"', 'utf8')],
    ['wrong-root-null', Buffer.from('null', 'utf8')],
    ['wrong-root-bool', Buffer.from('true', 'utf8')],
    ['wrong-root-number', Buffer.from('42', 'utf8')],
    ['wrong-value-null', Buffer.from('{"mode":null}', 'utf8')],
    ['wrong-value-bool', Buffer.from('{"mode":true}', 'utf8')],
    ['wrong-value-number', Buffer.from('{"mode":1}', 'utf8')],
    ['wrong-value-array', Buffer.from('{"mode":["orca"]}', 'utf8')],
    ['wrong-value-object', Buffer.from('{"mode":{"name":"orca"}}', 'utf8')],
    ['wrong-value-empty-string', Buffer.from('{"mode":""}', 'utf8')],
    ['wrong-value-uppercase', Buffer.from('{"mode":"ORCA"}', 'utf8')],
    ['wrong-value-padded', Buffer.from('{"mode":"orca "}', 'utf8')],
    ['wrong-value-other', Buffer.from('{"mode":"local"}', 'utf8')],
    ['unquoted-key', Buffer.from('{mode:"orca"}', 'utf8')],
    ['single-quotes', Buffer.from("{'mode':'orca'}", 'utf8')],
    ['invalid-escape', Buffer.from('{"mode":"\\x6frca"}', 'utf8')],
    ['unescaped-newline', Buffer.from('{"mode":"orca\n"}', 'utf8')],
    ['unterminated-string', Buffer.from('{"mode":"orca', 'utf8')],
    ['trailing-object', Buffer.from('{"mode":"orca"}{}', 'utf8')],
    ['trailing-text', Buffer.from('{"mode":"orca"} trailing', 'utf8')],
    ['trailing-comment', Buffer.from('{"mode":"orca"} // comment', 'utf8')],
    ['leading-comment', Buffer.from('// comment\n{"mode":"orca"}', 'utf8')],
    ['non-json-whitespace', Buffer.from('\u00a0{"mode":"orca"}', 'utf8')]
  ];

  for (const [name, content] of cases) {
    const ws = join(f.base, `invalid-${name}`);
    writeWorkspaceConfig(ws, content);
    const before = snapshotTree(ws);
    const res = runSelector(['--root', ws], { cwd: f.foreignCwd });
    assertFailure(res, 'CONFIG_INVALID', [ws, 'trailing', 'other', 'extra']);
    assert.deepEqual(snapshotTree(ws), before);
  }
});

test('rejects symlink ancestors, symlink root, symlink config dir/leaf, and wrong-kind leaves before accepting native', (t) => {
  const f = createFixture(t);

  // Symlink ancestor
  const realParent = join(f.base, 'real-parent');
  const linkParent = join(f.base, 'link-parent');
  const childUnderReal = join(realParent, 'workspace');
  mkdirSync(childUnderReal, { recursive: true, mode: 0o700 });
  symlinkSync(realParent, linkParent, 'dir');
  assertFailure(runSelector(['--root', join(linkParent, 'workspace')], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  // Symlink root pointing to valid native workspace
  const realWs = join(f.base, 'real-ws');
  const linkWs = join(f.base, 'link-ws');
  writeWorkspaceConfig(realWs, '{"mode":"native"}');
  symlinkSync(realWs, linkWs, 'dir');
  assertFailure(runSelector(['--root', linkWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  // Symlink .evcrate pointing to valid dir and broken symlink .evcrate
  const realConfigDir = join(f.base, 'shared-evcrate');
  mkdirSync(realConfigDir, { mode: 0o700 });
  writeFileSync(join(realConfigDir, 'orchestration.json'), '{"mode":"native"}');

  const symlinkDirWs = join(f.base, 'symlink-evcrate-ws');
  mkdirSync(symlinkDirWs, { mode: 0o700 });
  symlinkSync(realConfigDir, join(symlinkDirWs, '.evcrate'), 'dir');
  assertFailure(runSelector(['--root', symlinkDirWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  const brokenDirWs = join(f.base, 'broken-symlink-evcrate-ws');
  mkdirSync(brokenDirWs, { mode: 0o700 });
  symlinkSync(join(f.base, 'does-not-exist-dir'), join(brokenDirWs, '.evcrate'), 'dir');
  assertFailure(runSelector(['--root', brokenDirWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  // .evcrate is a regular file instead of directory
  const fileDirWs = join(f.base, 'file-evcrate-ws');
  mkdirSync(fileDirWs, { mode: 0o700 });
  writeFileSync(join(fileDirWs, '.evcrate'), '{"mode":"native"}');
  assertFailure(runSelector(['--root', fileDirWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  // Symlink orchestration.json pointing to valid file and broken symlink leaf
  const targetFile = join(f.base, 'outside-mode.json');
  writeFileSync(targetFile, '{"mode":"native"}');

  const symlinkLeafWs = join(f.base, 'symlink-leaf-ws');
  mkdirSync(join(symlinkLeafWs, '.evcrate'), { recursive: true, mode: 0o700 });
  symlinkSync(targetFile, join(symlinkLeafWs, '.evcrate', 'orchestration.json'), 'file');
  assertFailure(runSelector(['--root', symlinkLeafWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  const brokenLeafWs = join(f.base, 'broken-symlink-leaf-ws');
  mkdirSync(join(brokenLeafWs, '.evcrate'), { recursive: true, mode: 0o700 });
  symlinkSync(join(f.base, 'does-not-exist.json'), join(brokenLeafWs, '.evcrate', 'orchestration.json'), 'file');
  assertFailure(runSelector(['--root', brokenLeafWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  // Directory leaf orchestration.json
  const dirLeafWs = join(f.base, 'dir-leaf-ws');
  mkdirSync(join(dirLeafWs, '.evcrate', 'orchestration.json'), { recursive: true, mode: 0o700 });
  assertFailure(runSelector(['--root', dirLeafWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);

  // Special file (FIFO) leaf orchestration.json
  if (process.platform !== 'win32') {
    const fifoLeafWs = join(f.base, 'fifo-leaf-ws');
    const fifoPath = join(fifoLeafWs, '.evcrate', 'orchestration.json');
    mkdirSync(dirname(fifoPath), { recursive: true, mode: 0o700 });
    const mkfifoRes = spawnSync('mkfifo', [fifoPath], { encoding: 'utf8', timeout: 5000 });
    assert.equal(mkfifoRes.error, undefined);
    assert.equal(mkfifoRes.status, 0, mkfifoRes.stderr);
    assertFailure(runSelector(['--root', fifoLeafWs], { cwd: f.foreignCwd }), 'CONFIG_UNSAFE', [f.base]);
  }
});

test('rejects observed file churn during bounded descriptor read without mutating files', (t) => {
  const f = createFixture(t);
  const ws = join(f.base, 'churn-ws');
  const configFile = writeWorkspaceConfig(ws, '{"mode":"orca"}');
  const script = `
    const fs = require('node:fs');
    const file = ${JSON.stringify(configFile)};
    const stat = fs.statSync(file);
    const originalReadSync = fs.readSync;
    let swapped = false;
    fs.readSync = (...args) => {
      const count = originalReadSync(...args);
      if (!swapped) {
        try {
          if (fs.fstatSync(args[0]).ino === stat.ino) {
            swapped = true;
            fs.renameSync(file, file + '.original');
            fs.writeFileSync(file, '{"mode":"native"}');
          }
        } catch {}
      }
      return count;
    };
    const { main } = require(${JSON.stringify(helperPath)});
    process.exitCode = main(['--root', ${JSON.stringify(ws)}]);
  `;
  const res = spawnSync(process.execPath, ['-e', script], {
    cwd: f.foreignCwd,
    encoding: 'utf8',
    timeout: 10000
  });
  assertFailure(res, 'CONFIG_UNSAFE', [ws]);
  assert.equal(readFileSync(configFile, 'utf8'), '{"mode":"native"}');
  assert.equal(readFileSync(`${configFile}.original`, 'utf8'), '{"mode":"orca"}');
});

test('rejects unreadable root, config directory, and config file as unprivileged user (never silently green as root)', (t) => {
  if (process.platform === 'win32') return t.skip('POSIX permission bits required');

  const f = createFixture(t);
  const isRoot = typeof process.geteuid === 'function' && process.geteuid() === 0;
  let effectiveScript = helperPath;
  let childIdentity = {};

  if (isRoot) {
    // Stage a readable copy in a world-traversable temp directory and drop to nobody (65534:65534)
    // so DAC_OVERRIDE cannot bypass chmod denial.
    const stagedHelperDir = join(f.base, 'staged-helper');
    mkdirSync(stagedHelperDir, { mode: 0o755 });
    effectiveScript = join(stagedHelperDir, 'orchestration-mode.cjs');
    copyFileSync(helperPath, effectiveScript);
    chmodSync(effectiveScript, 0o644);
    chmodSync(f.base, 0o755);
    chmodSync(f.foreignCwd, 0o755);
    childIdentity = { uid: 65534, gid: 65534 };
  }

  // Positive control under the exact unprivileged identity before testing denials.
  const controlWs = join(f.base, 'unprivileged-control-orca');
  const controlFile = writeWorkspaceConfig(controlWs, '{"mode":"orca"}');
  chmodSync(controlWs, 0o755);
  chmodSync(join(controlWs, '.evcrate'), 0o755);
  chmodSync(controlFile, 0o644);
  assertSuccess(
    runSelector(['--root', controlWs], { cwd: f.foreignCwd, scriptPath: effectiveScript, ...childIdentity }),
    'orca'
  );

  // Unreadable root modes: 0o000 (no r/x), 0o111 (execute only), 0o444 (read only, no x)
  for (const mode of [0o000, 0o111, 0o444]) {
    const ws = join(f.base, `unreadable-root-${mode.toString(8)}`);
    mkdirSync(ws, { mode: 0o755 });
    f.trackPermission(ws);
    chmodSync(ws, mode);
    const res = runSelector(['--root', ws], {
      cwd: f.foreignCwd,
      scriptPath: effectiveScript,
      ...childIdentity
    });
    assertFailure(res, 'CONFIG_UNREADABLE', [ws]);
  }

  // Unreadable .evcrate directory modes
  for (const mode of [0o000, 0o111, 0o444]) {
    const ws = join(f.base, `unreadable-dotdir-${mode.toString(8)}`);
    const dotDir = join(ws, '.evcrate');
    const configFile = join(dotDir, 'orchestration.json');
    mkdirSync(dotDir, { recursive: true, mode: 0o755 });
    writeFileSync(configFile, '{"mode":"native"}', { mode: 0o644 });
    chmodSync(ws, 0o755);
    f.trackPermission(dotDir);
    chmodSync(dotDir, mode);
    const res = runSelector(['--root', ws], {
      cwd: f.foreignCwd,
      scriptPath: effectiveScript,
      ...childIdentity
    });
    assertFailure(res, 'CONFIG_UNREADABLE', [ws]);
    chmodSync(dotDir, 0o755);
    assert.equal(readFileSync(configFile, 'utf8'), '{"mode":"native"}');
  }

  // Unreadable orchestration.json file (valid, invalid, and empty payloads all fail with CONFIG_UNREADABLE)
  for (const [label, payload] of [['valid', '{"mode":"native"}'], ['invalid', 'not json'], ['empty', '']]) {
    const ws = join(f.base, `unreadable-file-${label}`);
    const file = writeWorkspaceConfig(ws, payload);
    chmodSync(ws, 0o755);
    chmodSync(join(ws, '.evcrate'), 0o755);
    f.trackPermission(file);
    chmodSync(file, 0o000);
    const res = runSelector(['--root', ws], {
      cwd: f.foreignCwd,
      scriptPath: effectiveScript,
      ...childIdentity
    });
    assertFailure(res, 'CONFIG_UNREADABLE', [ws, payload].filter(Boolean));
    chmodSync(file, 0o644);
    assert.equal(readFileSync(file, 'utf8'), payload);
  }

  const unsetWs = join(f.base, 'workspace without mode');
  mkdirSync(unsetWs, { mode: 0o755 });
  const homeConfig = writeWorkspaceConfig(f.fakeHome, '{"mode":"orca"}');
  chmodSync(f.fakeHome, 0o755);
  chmodSync(dirname(homeConfig), 0o755);
  f.trackPermission(homeConfig);
  chmodSync(homeConfig, 0o000);
  const withDeniedHome = {
    cwd: f.foreignCwd,
    env: { HOME: f.fakeHome, USERPROFILE: f.fakeHome },
    scriptPath: effectiveScript,
    ...childIdentity
  };
  assertFailure(runSelector(['--root', unsetWs], withDeniedHome), 'CONFIG_UNREADABLE', [f.fakeHome]);
  assertSuccess(runSelector(['--root', controlWs], withDeniedHome), 'orca');
});

test('missing helper or nonzero failure is distinguishable from checked native absence at caller boundary', (t) => {
  const f = createFixture(t);
  const missingHelper = join(f.base, 'missing-orchestration-mode.cjs');
  const ws = join(f.base, 'caller-ws');
  mkdirSync(ws, { mode: 0o700 });
  assert.equal(existsSync(missingHelper), false);

  const missingRes = runSelector(['--root', ws], { cwd: f.foreignCwd, scriptPath: missingHelper });
  assert.notEqual(missingRes.status, 0);
  assert.equal(missingRes.stdout, '');

  const okRes = runSelector(['--root', ws], {
    cwd: f.foreignCwd, env: { HOME: f.fakeHome, USERPROFILE: f.fakeHome }
  });
  assertSuccess(okRes, 'native');

  writeWorkspaceConfig(ws, '{invalid');
  const badRes = runSelector(['--root', ws], { cwd: f.foreignCwd });
  assertFailure(badRes, 'CONFIG_INVALID', [ws]);
});
