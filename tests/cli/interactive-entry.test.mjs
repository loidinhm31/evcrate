import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { main } from '../../dist/index.js';
import { commandLines } from '../../dist/cli/interactive/command-line.js';
import {
  HANG_GUARD_MS, inRealTerminal, isWindows, runInTerminal, runInWindowsTerminal, shellQuote, shownText,
  windowsSandboxEnv, writeTerminalCheck
} from './interactive-test-helpers.mjs';

const entry = fileURLToPath(new URL('../../dist/cli/evcrate.js', import.meta.url));
const evcrate = `${shellQuote(process.execPath)} ${shellQuote(entry)}`;
const HELP = 'Esc: back';
const [ENTER, DOWN, ESC, CTRL_C] = ['\r', '\u001b[B', '\u001b', '\u0003'];

/** A process environment with temp homes only, and without the CI marker of the machine that runs the tests. */
function setup(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'evcrate-entry-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  mkdirSync(home);
  const { CI: _ci, EVCRATE_DEBUG: _debug, ...inherited } = process.env;
  const env = {
    ...windowsSandboxEnv(root, inherited),
    TERM: 'xterm', HOME: home, EVCRATE_HOME: home, EVCRATE_STATE_HOME: join(root, 'state')
  };
  return { root, home, env };
}

/** The error of a JSON result, without the request ID that differs on every run. */
const errorOf = (text) => JSON.parse(text).error;

async function usageError() {
  let text = '';
  assert.equal(await main([], { env: {}, output: { isTTY: false, write: (value) => { text += value; } } }), 2);
  return errorOf(text);
}

/**
 * On Linux `stty` runs after evcrate, so it reports the mode the terminal was left in. On Windows the child reports
 * `process.stdin.isRaw === false` and autowrap restoration (`?7h` after `?7l`, stripped by ConPTY), while raw
 * pseudo console output verifies cursor restoration (`?25h` after `?25l`).
 */
async function runMenu(context, steps, options = {}) {
  if (isWindows) {
    const preloads = [...(options.preloads ?? []), writeTerminalCheck(context.root)];
    const args = [...preloads.flatMap((file) => ['--require', file]), entry];
    const result = await runInWindowsTerminal(process.execPath, args, { env: context.env, cwd: context.root, steps });
    const output = shownText(result.output);
    assert.equal(result.stepsLeft, 0, output);
    assert.match(output, /terminal-state raw=false wrapRestored=true\r?\n/u, output);
    assert.ok(result.output.lastIndexOf('\u001b[?25h') > result.output.lastIndexOf('\u001b[?25l'), 'cursor is shown');
    assert.ok(result.elapsed < 5_000, `took ${result.elapsed} ms`);
    return { output, code: result.code };
  }
  const command = options.command ?? evcrate;
  const result = await runInTerminal(`${command}; echo code=$?; stty -a`, { env: context.env, cwd: context.root, steps });
  assert.equal(result.stepsLeft, 0, result.output);
  assert.match(result.output, /(?<!-)\bicanon\b/u);
  assert.match(result.output, /(?<!-)\becho\b/u);
  assert.ok(result.output.lastIndexOf('\u001b[?25h') > result.output.lastIndexOf('\u001b[?25l'), 'cursor is shown');
  assert.ok(result.output.lastIndexOf('\u001b[?7h') > result.output.lastIndexOf('\u001b[?7l'), 'lines wrap');
  assert.ok(result.elapsed < 5_000, `took ${result.elapsed} ms`);
  return { output: result.output, code: Number(/code=(\d+)/u.exec(result.output)?.[1]) };
}

for (const [name, steps, code] of [
  ['Quit', [[HELP, DOWN], [HELP, DOWN], [HELP, ENTER]], 0],
  ['Esc', [[HELP, ESC]], 0],
  ['Ctrl-C', [[HELP, CTRL_C]], 130],
  ['Ctrl-C in the bots menu', [[HELP, ENTER], [HELP, CTRL_C]], 130]
]) {
  test(`bare evcrate opens the menu in a terminal and ends by itself after ${name}`, inRealTerminal, async (t) => {
    const result = await runMenu(setup(t), steps);
    assert.match(result.output, /EVCrate \d+\.\d+\.\d+/u);
    if (isWindows) assert.equal(result.code, code);
    else assert.match(result.output, new RegExp(`code=${code}\\r?\\n`, 'u'));
  });
}

test('bare evcrate shows bot status from the given home and goes back to the menu', inRealTerminal, async (t) => {
  const context = setup(t);
  const result = await runMenu(context, [
    [HELP, ENTER], [HELP, ENTER], ['No bots found.', ''], [HELP, ESC], [HELP, CTRL_C]
  ]);
  const expectedLine = `$ ${commandLines(['bots', 'status', '--all'], isWindows ? 'win32' : 'linux').lines[0]}`;
  assert.ok(result.output.includes(expectedLine), result.output);
  if (isWindows) assert.equal(result.code, 130);
  else assert.match(result.output, /code=130/u);
  assert.deepEqual(readdirSync(context.home), []);
});

const inPosixTerminal = {
  skip: isWindows ? 'Windows cannot deliver SIGTERM to a child process' : inRealTerminal.skip
};

test('SIGTERM ends the open menu with 143 and restores the terminal', inPosixTerminal, async (t) => {
  const terminate = (output) => process.kill(Number(/pid=(\d+)/u.exec(output)[1]), 'SIGTERM');
  const { output } = await runMenu(setup(t), [[HELP, terminate]], {
    command: `sh -c 'echo pid=$$; exec "$0" "$@"' ${evcrate}`
  });
  assert.match(output, /code=143/u);
});

/**
 * A module for `node --require` that stops `bots status` while it looks for bots, until the file `release` exists.
 * It also reports the exit code, but only when evcrate ends by itself: a process killed by a signal has no `exit` event.
 */
const holdStatus = (home, release) => `
const fs = require('node:fs');
const { readdirSync } = fs;
fs.readdirSync = (path, ...rest) => {
  if (path === ${JSON.stringify(join(home, '.orca', 'bots'))}) {
    fs.writeSync(2, 'status is running\\n');
    const idle = new Int32Array(new SharedArrayBuffer(4));
    while (!fs.existsSync(${JSON.stringify(release)})) Atomics.wait(idle, 0, 0, 10);
  }
  return readdirSync(path, ...rest);
};
process.on('exit', (code) => fs.writeSync(2, 'evcrate ended by itself with ' + code + '\\n'));
`;

test('Ctrl-C while a command runs ends the menu with 130 and restores the terminal', inRealTerminal, async (t) => {
  const context = setup(t);
  const hold = join(context.root, 'hold-status.cjs');
  const release = join(context.root, 'release');
  writeFileSync(hold, holdStatus(context.home, release));
  if (isWindows) {
    // Windows ConPTY does not echo ^C while the child blocks in Atomics.wait, so wait 1 s before releasing.
    const { output, code } = await runMenu(context, [
      [HELP, ENTER], [HELP, ENTER],
      ['status is running', async (_output, write) => {
        write(CTRL_C);
        await delay(1_000);
        writeFileSync(release, '');
      }]
    ], { preloads: [hold] });
    assert.equal(code, 130, output);
    assert.match(output, /evcrate ended by itself with 130\r?\n/u, output);
    const afterSignal = output.slice(output.indexOf('status is running'));
    assert.ok(!afterSignal.includes(HELP), 'the menu does not come back');
    assert.ok(!afterSignal.includes('No bots found.'), 'the stopped action shows no result');
    return;
  }
  // Ctrl-C reaches the shell as well; with a trap it goes on to report the exit code.
  const command = `trap : INT; ${shellQuote(process.execPath)} --require ${shellQuote(hold)} ${shellQuote(entry)}`;
  const { output } = await runMenu(context, [
    [HELP, ENTER], [HELP, ENTER], ['status is running', CTRL_C],
    // The terminal echoes ^C once it has sent SIGINT, so the command always ends after the signal.
    ['^C', () => writeFileSync(release, '')]
  ], { command });
  assert.match(output, /code=130\r?\n/u);
  // The shell reports 130 for a killed process too, so only this shows that evcrate handled the signal.
  assert.match(output, /evcrate ended by itself with 130\r?\n/u);
  const afterSignal = output.slice(output.indexOf('^C'), output.indexOf('code='));
  assert.ok(!afterSignal.includes(HELP), 'the menu does not come back');
  assert.ok(!afterSignal.includes('No bots found.'), 'the stopped action shows no result');
});

test('bare evcrate in a terminal stays a usage error in CI and with TERM=dumb', inRealTerminal, async (t) => {
  const { root, env } = setup(t);
  const { code, message } = await usageError();
  for (const extra of [{ CI: '1' }, { TERM: ' Dumb ' }]) {
    if (isWindows) {
      const result = await runInWindowsTerminal(process.execPath, [entry], { env: { ...env, ...extra }, cwd: root });
      assert.equal(result.code, 2, JSON.stringify(extra));
      assert.equal(shownText(result.output).replaceAll('\r', ''), `error ${code}: ${message}\n`);
    } else {
      const { output } = await runInTerminal(`${evcrate}; echo code=$?`, { env: { ...env, ...extra }, cwd: root });
      assert.equal(output.replaceAll('\r', ''), `error ${code}: ${message}\ncode=2\n`);
    }
  }
});

test('bare evcrate with one stream redirected stays a usage error', inRealTerminal, async (t) => {
  const { root, env } = setup(t);
  if (isWindows) {
    const cases = [
      ['stdin ignored', ['ignore', 'inherit', 'inherit']],
      ['stdout ignored', ['inherit', 'ignore', 'inherit']],
      ['stderr ignored', ['inherit', 'inherit', 'ignore']],
      ['stdout piped', ['inherit', 'pipe', 'inherit']]
    ];
    for (const [label, stdio] of cases) {
      const runner = `
        const { spawn } = require('node:child_process');
        const child = spawn(process.execPath, [${JSON.stringify(entry)}], { stdio: ${JSON.stringify(stdio)} });
        if (child.stdout) child.stdout.resume();
        child.on('close', (code) => process.exit(code ?? 1));
      `;
      const result = await runInWindowsTerminal(process.execPath, ['-e', runner], { env, cwd: root });
      assert.equal(result.code, 2, `${label}: ${shownText(result.output)}`);
      assert.ok(!shownText(result.output).includes(HELP), label);
    }
    return;
  }
  for (const redirect of ['</dev/null', '>/dev/null', '2>/dev/null', '| cat; exit ${PIPESTATUS[0]}']) {
    const command = `bash -c ${shellQuote(`${evcrate} ${redirect}`)}; echo code=$?`;
    const { output } = await runInTerminal(command, { env, cwd: root });
    assert.match(output, /code=2\r?\n$/u, redirect);
    assert.ok(!output.includes(HELP), redirect);
  }
});

test('incomplete commands in a terminal stay usage errors', inRealTerminal, async (t) => {
  const { root, home, env } = setup(t);
  const { code, message } = await usageError();
  if (isWindows) {
    const argvList = [
      ['--home', home], ['--debug'], ['bots'], ['bots', 'status'],
      ['bots', 'install'], ['bots', 'update', '--all'], ['publish'], ['distribute']
    ];
    for (const argv of argvList) {
      const runner = `
        const { spawn } = require('node:child_process');
        const child = spawn(process.execPath, [${JSON.stringify(entry)}, ...${JSON.stringify(argv)}], { stdio: ['inherit', 'inherit', 'ignore'] });
        child.on('close', (status) => process.exit(status ?? 1));
      `;
      const result = await runInWindowsTerminal(process.execPath, ['-e', runner], { env, cwd: root });
      assert.equal(result.code, 2, JSON.stringify(argv));
      assert.equal(shownText(result.output).replaceAll('\r', ''), `error ${code}: ${message}\n`, JSON.stringify(argv));
    }
    return;
  }
  const commands = [
    `--home ${shellQuote(home)}`, '--debug', 'bots', 'bots status', 'bots install', 'bots update --all', 'publish', 'distribute'
  ];
  const script = commands.map((command) => `${evcrate} ${command} 2>/dev/null; echo code=$?`).join('; ');
  const { output } = await runInTerminal(script, { env, cwd: root });
  const plain = output.replaceAll('\r', '');
  assert.equal(plain, `error ${code}: ${message}\ncode=2\n`.repeat(commands.length));
});

test('without a terminal bare evcrate and incomplete commands exit 2 with the error of main([])', async (t) => {
  const { root, env } = setup(t);
  const expected = await usageError();
  assert.equal(expected.code, 'USAGE_INVALID');
  for (const argv of [[], ['bots'], ['bots', 'status'], ['bots', 'install', '--dry-run'], ['publish']]) {
    for (const extra of [{}, { CI: '1' }]) {
      const result = spawnSync(process.execPath, [entry, ...argv], {
        cwd: root, env: { ...env, ...extra }, encoding: 'utf8', timeout: HANG_GUARD_MS
      });
      const label = JSON.stringify({ argv, ...extra });
      // First: a command stopped by the guard has a status of its own, null or 1, that says nothing about evcrate.
      assert.equal(result.error, undefined, `${label}: ${result.error?.message}`);
      assert.equal(result.stderr, '', label);
      assert.equal(result.status, 2, label);
      assert.deepEqual(errorOf(result.stdout), expected, label);
    }
  }
});
