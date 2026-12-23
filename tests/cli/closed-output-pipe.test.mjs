import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { HANG_GUARD_MS, inTerminal, shellQuote } from './interactive-test-helpers.mjs';

const entry = fileURLToPath(new URL('../../dist/cli/evcrate.js', import.meta.url));
const onPosix = { skip: process.platform === 'win32' ? 'closed pipes are not measured on Windows' : false };
const onFullDisk = { skip: existsSync('/dev/full') ? false : 'needs /dev/full' };

/** Clears the variables that make evcrate refuse to install the VS Code companion. */
const LOCAL_MACHINE = {
  SSH_CONNECTION: '', SSH_CLIENT: '', REMOTE_CONTAINERS: '', CODESPACES: '', WSL_DISTRO_NAME: ''
};

/** A process environment with temp homes only, and without the markers that change what evcrate prints. */
function setup(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'evcrate-pipe-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  mkdirSync(home);
  const { CI: _ci, EVCRATE_DEBUG: _debug, ...inherited } = process.env;
  const env = {
    ...inherited, TERM: 'xterm', HOME: home, EVCRATE_HOME: home, EVCRATE_STATE_HOME: join(root, 'state')
  };
  return { root, env };
}

/**
 * Runs evcrate and returns its exit code and what its open streams received. The readers named in `closed` go away
 * at once, long before evcrate has started and writes, so their text is always empty. `stdout` can be a file
 * descriptor instead of a pipe.
 */
async function runEvcrate({ root, env }, argv, {
  closed = [], stdout = 'pipe', nodeOptions = [], timeout = HANG_GUARD_MS
} = {}) {
  const child = spawn(process.execPath, [...nodeOptions, entry, ...argv], {
    cwd: root, env, stdio: ['ignore', stdout, 'pipe'], timeout, killSignal: 'SIGKILL'
  });
  const received = { stdout: '', stderr: '' };
  for (const name of ['stdout', 'stderr']) {
    if (closed.includes(name)) child[name].destroy();
    else child[name]?.setEncoding('utf8').on('data', (text) => { received[name] += text; });
  }
  const [code, signal] = await new Promise((resolve, reject) => {
    child.on('error', reject).on('close', (...ended) => resolve(ended));
  });
  assert.equal(signal, null, `evcrate was stopped by ${signal}`);
  return { code, ...received };
}

for (const [argv, code] of [[['version'], 0], [['version', '--json'], 0], [['publish'], 2]]) {
  test(`${argv.join(' ')} exits ${code} and stays quiet when the reader of stdout is gone`, onPosix, async (t) => {
    const result = await runEvcrate(setup(t), argv, { closed: ['stdout'] });
    assert.equal(result.code, code);
    assert.equal(result.stderr, '');
  });
}

test('publish --debug exits 2 when the readers of stdout and stderr are gone', onPosix, async (t) => {
  const { code } = await runEvcrate(setup(t), ['publish', '--debug'], { closed: ['stdout', 'stderr'] });
  assert.equal(code, 2);
});

test('publish --debug exits 2 and still reports on stdout when the reader of stderr is gone', onPosix, async (t) => {
  const { code, stdout } = await runEvcrate(setup(t), ['publish', '--debug'], { closed: ['stderr'] });
  assert.equal(code, 2);
  assert.equal(JSON.parse(stdout).error.code, 'USAGE_INVALID');
});

test('a write to the closed pipe after the command has ended keeps the exit code', onPosix, async (t) => {
  const context = setup(t);
  const lateWrite = "process.once('beforeExit', () => process.stdout.write('late write'));";
  const nodeOptions = ['--import', `data:text/javascript,${encodeURIComponent(lateWrite)}`];
  // With an open reader the late write shows up, so the closed pipe below really gets a second write.
  assert.match((await runEvcrate(context, ['version'], { nodeOptions })).stdout, /late write$/u);
  const result = await runEvcrate(context, ['version'], { nodeOptions, closed: ['stdout'] });
  assert.equal(result.code, 0);
  assert.equal(result.stderr, '');
});

test('publish runs to its end when the reader of stderr is gone before the work is done', onPosix, async (t) => {
  const { root, env } = setup(t);
  const [editor, calls, installed] = ['code', 'calls', 'installed'].map((name) => join(root, name));
  // Stands in for VS Code. It reads its input to the end, because evcrate treats an early close as a failed start.
  writeFileSync(editor, `#!/bin/sh
cat >/dev/null
echo "$1" >>${shellQuote(calls)}
case "$1" in
  --install-extension)
    version=\${2##*evcrate-model-bindings-}
    echo "eigencrate.evcrate-model-bindings@\${version%.vsix}" >${shellQuote(installed)};;
  --list-extensions) if [ -e ${shellQuote(installed)} ]; then cat ${shellQuote(installed)}; fi;;
esac
`, { mode: 0o755 });
  // The notice about the Orca mode file fails on the closed pipe. Only after that evcrate starts the editor.
  const { code, stdout } = await runEvcrate({ root, env: { ...env, ...LOCAL_MACHINE } }, [
    'publish', '--apply', '--target', 'vscode', '--orchestration-mode', 'orca',
    '--install-vscode-companion', '--vscode-editor', editor, '--json'
  ], { closed: ['stderr'], timeout: 5 * HANG_GUARD_MS });
  assert.equal(code, 0);
  assert.equal(JSON.parse(stdout).status, 'published');
  assert.equal(readFileSync(join(env.HOME, '.evcrate', 'orchestration.json'), 'utf8'), '{"mode":"orca"}\n');
  assert.deepEqual(readFileSync(calls, 'utf8').trim().split('\n'), [
    '--version', '--list-extensions', '--install-extension', '--list-extensions'
  ]);
});

test('a full disk still fails with exit 1 and names the error', onFullDisk, async (t) => {
  const stdout = openSync('/dev/full', 'w');
  t.after(() => closeSync(stdout));
  const { code, stderr } = await runEvcrate(setup(t), ['version'], { stdout });
  assert.equal(code, 1);
  assert.match(stderr, /ENOSPC/u);
});

test('the open menu still ends with 130 when its terminal is gone', inTerminal, async (t) => {
  const { root, env } = setup(t);
  const codeFile = join(root, 'code');
  // evcrate outlives the terminal, so `timeout` has to end it if it hangs. The code is then 137.
  const report = 'timeout --foreground -s KILL "$1" "$2" "$3"; echo "code=$?" >"$4"';
  const limit = String(HANG_GUARD_MS / 1000);
  const args = [report, 'sh', limit, process.execPath, entry, codeFile].map(shellQuote).join(' ');
  // In a session of its own evcrate gets no SIGHUP, which would end it before it can notice the lost terminal.
  const terminal = spawn('/usr/bin/script', ['-qc', `setsid -w sh -c ${args}`, '/dev/null'], {
    cwd: root, env, stdio: 'pipe', timeout: HANG_GUARD_MS, killSignal: 'SIGKILL'
  });
  const readCode = () => (existsSync(codeFile) ? readFileSync(codeFile, 'utf8') : '');
  let output = '';
  terminal.stdout.setEncoding('utf8').on('data', (text) => {
    output += text;
    if (output.includes('Esc: back')) terminal.kill('SIGKILL');
  });
  await new Promise((resolve, reject) => { terminal.on('error', reject).on('close', resolve); });
  assert.match(output, /Esc: back/u);
  // Longer than the limit of `timeout`, so a hang shows up as its code.
  const deadline = performance.now() + 2 * HANG_GUARD_MS;
  while (!readCode().endsWith('\n') && performance.now() < deadline) await delay(20);
  assert.equal(readCode(), 'code=130\n');
});
