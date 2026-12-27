import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '../../dist/index.js';
import { parseArguments } from '../../dist/cli/arguments.js';
import { updateRows } from '../../dist/cli/interactive/bot-rows.js';
import { updateBotsFlow } from '../../dist/cli/interactive/bots-update-flow.js';
import { createCommandBridge } from '../../dist/cli/interactive/command-bridge.js';
import { commandLines } from '../../dist/cli/interactive/command-line.js';
import { runMainMenu } from '../../dist/cli/interactive/main-menu.js';
import { canOpenMenu } from '../../dist/cli/interactive/menu-gate.js';
import { createMenuTerminal } from '../../dist/cli/interactive/menu-terminal.js';
import {
  editText, fixtureTemplate, makeBotHome, makeTempHome, readText, writeText
} from '../bots/bots-test-helpers.mjs';
import { createFakeTerminal, createFakeTty, KEY, opened, type } from './interactive-test-helpers.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');
const { version } = JSON.parse(readText(join(packageRoot, 'package.json')));
const [ENTER, DOWN, ESC, CTRL_C] = [KEY.enter, KEY.down, KEY.escape, KEY.ctrlC];

/** A runtime for a temp home, as the entry point would pass it. `printed` collects normal command output. */
function setup(t) {
  const env = makeTempHome(t);
  const printed = [];
  const runtime = {
    packageRoot, cwd: env.root, now: env.now, platformHome: join(env.root, 'platform-home'),
    env: { EVCRATE_HOME: env.homeRoot, EVCRATE_STATE_HOME: env.stateRoot },
    output: { isTTY: true, write: (value) => printed.push(value) }
  };
  return { env, runtime, printed };
}

/** Adds a signal as the entry point does: `signalCode` stays undefined until `stop(code)`. */
function withSignal(runtime) {
  const controller = new AbortController();
  let current;
  const signalled = Object.defineProperty(
    { ...runtime, abortSignal: controller.signal }, 'signalCode', { enumerable: true, get: () => current }
  );
  return { signalled, stop(code) { current = code; controller.abort(); } };
}

const installArgs = (env, name) => [
  'bots', 'install', '--template', 'orca-project-bot', `--name=${name}`, '--project-id', 'acme',
  '--project-name=Acme', `--project-root=${env.projectRoot}`, '--template-dir', fixtureTemplate, '--apply'
];

async function installBot({ env, runtime }, name, orcaName = name) {
  const botHome = makeBotHome(env, name, { orcaName });
  assert.equal(await main(installArgs(env, name), { ...runtime, output: { isTTY: true, write() {} } }), 0);
  return botHome;
}

/** Runs the menu on a fake terminal and returns its exit code with everything it wrote. */
async function runMenu(runtime, keys) {
  const terminal = createFakeTerminal(keys, { columns: 200, rows: 60 });
  const exitCode = await runMainMenu(runtime, terminal);
  return { exitCode, terminal, text: terminal.output.join('') };
}

// --- gate ---

test('the menu opens only with three terminals, outside CI and with a capable TERM', () => {
  const tty = { isTTY: true };
  const open = { stdin: tty, stdout: tty, stderr: tty, env: { TERM: 'xterm-256color' } };
  assert.equal(canOpenMenu(open), true);
  assert.equal(canOpenMenu({ ...open, env: {} }), true);
  for (const stream of ['stdin', 'stdout', 'stderr']) {
    assert.equal(canOpenMenu({ ...open, [stream]: {} }), false, stream);
    assert.equal(canOpenMenu({ ...open, [stream]: { isTTY: false } }), false, stream);
  }
  for (const CI of ['1', 'true', 'yes', ' TRUE ']) assert.equal(canOpenMenu({ ...open, env: { CI } }), false, CI);
  for (const CI of ['', ' ', '0', 'false', ' False ']) assert.equal(canOpenMenu({ ...open, env: { CI } }), true, CI);
  for (const TERM of ['dumb', 'DUMB', ' Dumb ']) assert.equal(canOpenMenu({ ...open, env: { TERM } }), false, TERM);
});

// --- bridge ---

test('query returns the exit code and parsed JSON for success, conflict and errors', async (t) => {
  const context = setup(t);
  const botHome = await installBot(context, 'worker');
  const terminal = createFakeTerminal();
  const bridge = createCommandBridge(context.runtime, terminal);

  const success = await bridge.query(['bots', 'status', '--all']);
  assert.equal(success.exitCode, 0);
  assert.deepEqual(success.result.payload.bots.map((bot) => bot.botHome), [botHome]);

  editText(join(botHome, 'skills/evc-project-implementor/SKILL.md'), 'Implementor', 'Edited');
  const conflict = await bridge.query(['bots', 'update', '--name=worker', '--template-dir', fixtureTemplate, '--dry-run']);
  assert.deepEqual([conflict.exitCode, conflict.result.status, conflict.result.payload.code], [4, 'conflict', 'DRIFT_DETECTED']);

  const failed = await bridge.query(['bots', 'status', '--name=nobody']);
  assert.equal(failed.exitCode, await main(['bots', 'status', '--name=nobody'], context.runtime));
  assert.equal(failed.result.status, 'error');
  assert.notEqual(failed.exitCode, 0);

  const usage = await bridge.query(['bots', 'status']);
  assert.deepEqual([usage.exitCode, usage.result.error.code], [2, 'USAGE_INVALID']);
  assert.deepEqual(terminal.output, []);
});

test('query accepts a command that already asks for JSON', async (t) => {
  const bridge = createCommandBridge(setup(t).runtime, createFakeTerminal());
  const { exitCode, result } = await bridge.query(['version', '--json']);
  assert.deepEqual([exitCode, result.payload], [0, { version }]);
});

test('a query sees a signal that comes while it runs', async (t) => {
  const seen = [];
  const { signalled, stop } = withSignal({
    ...setup(t).runtime,
    // `main` calls this as a method, so `this` is the runtime the bridge handed over.
    requestId() {
      seen.push(this.signalCode);
      stop(143);
      seen.push(this.signalCode);
      return 'request';
    }
  });
  const answer = await createCommandBridge(signalled, createFakeTerminal()).query(['version']);
  assert.deepEqual(seen, [undefined, 143]);
  assert.deepEqual(answer, { exitCode: 143 });
});

test('without EVCRATE_HOME a command uses the platform home of the runtime', async (t) => {
  const context = setup(t);
  // If the platform home got lost, the command would look here instead of in the real home.
  const fallback = join(context.env.root, 'fallback-home');
  for (const name of ['HOME', 'USERPROFILE']) {
    const before = process.env[name];
    process.env[name] = fallback;
    t.after(() => { if (before === undefined) delete process.env[name]; else process.env[name] = before; });
  }
  const runtime = { ...context.runtime, env: {}, platformHome: context.env.homeRoot };
  const botHome = await installBot({ env: context.env, runtime }, 'worker');
  const bridge = createCommandBridge(runtime, createFakeTerminal());
  const { result } = await bridge.query(['bots', 'status', '--all']);
  assert.deepEqual(result.payload.bots.map((bot) => bot.botHome), [botHome]);
  assert.equal(await bridge.run(['bots', 'status', '--all']), 0);
  assert.match(context.printed.join(''), /^ok\nworker /u);
});

test('run prints the command, keeps its normal output and uses the injected home', async (t) => {
  const { env, runtime, printed } = setup(t);
  const botHome = makeBotHome(env, 'worker');
  const terminal = createFakeTerminal([], { columns: 2000 });
  const bridge = createCommandBridge({
    ...runtime,
    output: { isTTY: true, write(value) { printed.push([terminal.output.length, value]); } }
  }, terminal);
  const argv = installArgs(env, 'worker');
  assert.equal(await bridge.run(argv), 0);
  // This runtime names no platform, so the command is written for the one the test runs on. The paths in it come from
  // the machine, and on Windows a character such as `&` in them gives a line for each shell, without the prompt sign.
  const { kind, lines } = commandLines(argv, process.platform);
  assert.deepEqual(terminal.output, [lines.map((line) => `${kind === 'one' ? '$ ' : ''}${line}\r\n`).join('')]);
  assert.equal(printed.length, 1);
  assert.equal(printed[0][0], 1, 'the command line comes before the output');
  assert.match(printed[0][1], /^applied\nworker /u);
  assert.match(readText(join(botHome, '.evcrate', 'bot-manifest.json')), /"acme"/u);
});

test('run suggests --debug after a failure', async (t) => {
  const { runtime, printed } = setup(t);
  const terminal = createFakeTerminal([], { columns: 200 });
  assert.equal(await createCommandBridge(runtime, terminal).run(['bots', 'status']), 2);
  assert.match(printed.join(''), /^error USAGE_INVALID: /u);
  assert.match(terminal.output.at(-1), /exit code 2\. .*--debug/u);
});

test('after a signal a run returns 130 or 143 and no further command starts', async (t) => {
  for (const [signalCode, expected] of [[130, 130], [143, 143], [undefined, 130]]) {
    const printed = [];
    const output = {
      isTTY: true,
      write(value) {
        printed.push(value);
        // A signal can be delivered up to two turns of the event loop after the command.
        setImmediate(() => setImmediate(() => stop(signalCode)));
      }
    };
    const { signalled, stop } = withSignal({ ...setup(t).runtime, output });
    const terminal = createFakeTerminal();
    const bridge = createCommandBridge(signalled, terminal);
    assert.equal(bridge.stopCode(), undefined);
    assert.equal(await bridge.run(['version']), expected);
    assert.equal(await bridge.run(['version']), expected);
    assert.deepEqual(await bridge.query(['version']), { exitCode: expected });
    assert.equal(printed.length, 1);
    assert.deepEqual(terminal.output, ['$ evcrate version\r\n']);
  }
});

test('a printed command parses back to the same arguments in a shell', { skip: process.platform === 'win32' }, () => {
  const values = ['plain', 'two words', "it's", '"double"', '--worker', '-w', '$HOME `id` $(id)', 'a\\b', '*', '~', 'é 日本'];
  for (const value of values) {
    const argv = [
      'bots', 'install', '--template', 'orca-project-bot', `--name=${value}`, '--project-id', 'acme',
      `--project-name=${value}`, `--project-root=/tmp/${value}`, '--apply'
    ];
    const command = commandLines(argv, 'linux').lines[0];
    const script = `evcrate() { for argument; do printf '%s\\0' "$argument"; done; }\n${command}`;
    const { stdout } = spawnSync('/bin/sh', ['-c', script], { encoding: 'utf8' });
    const parsed = stdout.split('\0').slice(0, -1);
    assert.deepEqual(parsed, argv);
    assert.deepEqual(parseArguments(parsed), parseArguments(argv));
    assert.equal(parseArguments(parsed).options.name, value);
  }
});

test('a printed command cannot send escape sequences to the terminal', (t) => {
  const { runtime } = setup(t);
  for (const [platform, expected] of [
    ['linux', "$ evcrate bots status '--name=a?[2Jb'"],
    ['win32', 'This command cannot be written for PowerShell or cmd.exe because a value contains a control character.']
  ]) {
    const terminal = createFakeTerminal([], { columns: 200 });
    createCommandBridge({ ...runtime, platform }, terminal).show(['bots', 'status', '--name=a\u001b[2Jb']);
    assert.deepEqual(terminal.output, [`${expected}\r\n`]);
  }
});

// --- commands on Windows ---

test('on Windows a project folder with R&D is printed as one labelled line for each shell', (t) => {
  const terminal = createFakeTerminal([], { columns: 200 });
  // A fixed path, because other characters in the temp folder of the machine could change the quoting.
  createCommandBridge({ ...setup(t).runtime, platform: 'win32' }, terminal)
    .show(['bots', 'install', '--project-root=C:\\work\\R&D', '--dry-run']);
  assert.deepEqual(terminal.output, [
    `PowerShell: evcrate bots install '"--project-root=C:\\work\\R&D"' --dry-run\r\n`
      + 'cmd.exe: evcrate bots install "--project-root=C:\\work\\R&D" --dry-run\r\n'
  ]);
});

test('on Windows the install menu prints a command that needs more than one line, also after a conflict', async (t) => {
  const { env, runtime } = setup(t);
  const projectRoot = join(env.root, 'R&D');
  writeText(join(projectRoot, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  makeBotHome(env, 'worker', { soul: '# Mine\n' });
  const answer = (text) => [...type(text), ENTER];
  const { text } = await runMenu({ ...runtime, platform: 'win32' }, [
    ENTER, DOWN, DOWN, ENTER, ENTER, ENTER,
    ...answer(projectRoot), ...answer('acme'), ...answer('R&D'), ENTER, ENTER, ESC, ESC
  ]);
  // The project name rules out one line for both shells, whatever the temp folder is called.
  const { lines } = commandLines([
    'bots', 'install', '--template=orca-project-bot', '--name=worker',
    `--project-root=${projectRoot}`, '--project-id=acme', '--project-name=R&D', '--dry-run'
  ], 'win32');
  assert.ok(text.includes(lines.map((line) => `${line}\r\n`).join('')), text);
  assert.ok(text.includes(['To look at it again:', ...lines.map((line) => `  ${line}`), ''].join('\r\n')), text);
  assert.ok(!text.includes('$ evcrate'), text);
});

const outdated = (name, fields = {}) => ({
  name, state: 'outdated', botHome: `/bots/${name}`, orcaBotName: name, orcaBotId: 'id', templateId: 'orca-project-bot',
  project: { id: 'acme', name: 'Acme', root: '/acme' }, installedVersion: '1.0.0', availableVersion: '1.1.0', drift: [],
  ...fields
});

test('a bot row holds a command only when one line serves both shells of Windows', () => {
  const reasonFor = (name, platform) => (
    updateRows([outdated(name, { error: 'no access' })], platform)[0].disabledReason
  );
  for (const name of ['R&D', '$a', '%A%', 'a"b', 'a\nb']) {
    assert.equal(reasonFor(name, 'win32'), "no access; run bots update --dry-run with the bot's name", name);
  }
  assert.equal(reasonFor('my bot', 'win32'), 'no access; see evcrate bots update "--name=my bot" --dry-run');
  assert.equal(reasonFor('R&D', 'linux'), "no access; see evcrate bots update '--name=R&D' --dry-run");
});

test('an interrupted update names its command beside the bot, or on lines of its own', async (t) => {
  const { runtime } = setup(t);
  for (const [platform, name, expected] of [
    ['linux', 'R&D', ["R&D: interrupted, check it with evcrate bots status '--name=R&D'"]],
    ['win32', 'worker', ['worker: interrupted, check it with evcrate bots status --name=worker']],
    ['win32', 'R&D', [
      'R&D: interrupted, check it with:', `  PowerShell: evcrate bots status '"--name=R&D"'`,
      '  cmd.exe: evcrate bots status "--name=R&D"'
    ]],
    ['win32', '%A%', [
      '%A%: interrupted, check it with:',
      '  This command cannot be written for PowerShell or cmd.exe because '
        + 'its values contain more than one percent sign.'
    ]]
  ]) {
    // A bridge without evcrate behind it, because no bot folder may have such a name yet.
    let stopped;
    const answer = (bots) => ({ exitCode: 0, result: { status: 'ok', payload: { bots } } });
    const bridge = {
      show() {}, stopCode: () => stopped,
      async query(argv) {
        if (argv.includes('--all')) return answer([outdated(name)]);
        if (argv.includes('--dry-run')) return answer([{ actions: [] }]);
        stopped = 143;
        return { exitCode: 143 };
      }
    };
    const terminal = createFakeTerminal([ENTER, ...type('y'), ENTER], { columns: 200 });
    assert.equal(await updateBotsFlow({ terminal, bridge, runtime: { ...runtime, platform } }), 'interrupt');
    assert.equal(terminal.output.at(-1), ['Result:', ...expected.map((text) => `  ${text}`), ''].join('\r\n'));
  }
});

// --- menu ---

test('bot status shows every bot of bots status --all with its versions, project, drift and error', async (t) => {
  const context = setup(t);
  const { env, runtime } = context;
  await installBot(context, 'alpha', 'Alpha Bot');
  editText(join(await installBot(context, 'bravo'), 'skills/evc-project-implementor/SKILL.md'), 'Implementor', 'Edited');
  editText(join(await installBot(context, 'charlie'), 'bot.json'), 'id-charlie', 'id-other');
  writeText(join(await installBot(context, 'delta'), '.evcrate', 'bot-manifest.json'), '{ broken');

  const { result } = await createCommandBridge(runtime, createFakeTerminal()).query(['bots', 'status', '--all']);
  const { bots } = result.payload;
  assert.deepEqual(bots.map((bot) => bot.name), ['alpha', 'bravo', 'charlie', 'delta']);

  const { exitCode, text } = await runMenu(runtime, [ENTER, ENTER, ESC, DOWN, DOWN, ENTER]);
  assert.equal(exitCode, 0);
  assert.ok(text.includes('$ evcrate bots status --all\r\n'));
  for (const bot of bots) {
    assert.ok(text.includes(`${bot.name} (${bot.orcaBotName ?? '-'}): ${bot.state}\r\n`), bot.name);
  }
  const [alpha, bravo, , delta] = bots;
  assert.ok(text.includes(`Alpha Bot): ${alpha.state}\r\n  version: 1.0.0 installed, ${alpha.availableVersion} available\r\n`
    + `  project: Acme (acme) ${env.projectRoot}\r\n`));
  assert.deepEqual([bravo.state, bravo.drift.length], ['drifted', 1]);
  assert.ok(text.includes(`  drift: ${bravo.drift[0].path} ${bravo.drift[0].kind}\r\n`));
  assert.ok(delta.error);
  assert.ok(text.includes(`  project: -\r\n  error: ${delta.error}\r\n`));
});

test('bot status says so when there are no bots', async (t) => {
  const { text } = await runMenu(setup(t).runtime, [ENTER, ENTER, ESC, ESC]);
  assert.match(text, /\r\nNo bots found\.\r\n/u);
});

test('a failed status shows the error and the menu goes on', async (t) => {
  const { env, runtime } = setup(t);
  writeText(join(env.stateRoot, 'evcrate', 'orca-bots.json'), '{ broken');
  const { exitCode, text } = await runMenu(runtime, [ENTER, ENTER, ESC, DOWN, DOWN, ENTER]);
  assert.equal(exitCode, 0);
  assert.match(text, /\r\nerror [A-Z_]+: .+\r\n.*--debug\.\r\n/u);
});

test('the menu returns after an action, Esc goes one level up and Quit returns 0', async (t) => {
  const last = (screen, count) => screen.lines.slice(-count);
  const seen = [];
  const look = (count) => (screen) => seen.push(last(screen, count));
  const { exitCode } = await runMenu(setup(t).runtime, [
    look(5), ENTER, look(5), ENTER, look(6), ESC, look(5), DOWN, DOWN, ENTER
  ]);
  const mainMenu = [`EVCrate ${version}`, '> Bots', '  Targets', '  Quit', 'Enter: choose  Esc: back'];
  const botsMenu = ['Bots', '> Status', '  Update', '  Install', 'Enter: choose  Esc: back'];
  assert.deepEqual(seen, [mainMenu, botsMenu, ['No bots found.', ...botsMenu], mainMenu]);
  assert.equal(exitCode, 0);
  assert.equal((await runMenu(setup(t).runtime, [ESC])).exitCode, 0, 'Esc on the main menu leaves it');
});

test('Ctrl-C returns 130 on every level', async (t) => {
  const { runtime } = setup(t);
  assert.equal((await runMenu(runtime, [CTRL_C])).exitCode, 130);
  assert.equal((await runMenu(runtime, [ENTER, CTRL_C])).exitCode, 130);
  assert.equal((await runMenu(runtime, [ENTER, ENTER, CTRL_C])).exitCode, 130);
});

test('a signal while the menu waits ends it with the code of that signal', async (t) => {
  const { signalled, stop } = withSignal(setup(t).runtime);
  const tty = createFakeTty();
  const menu = runMainMenu(signalled, createMenuTerminal({ ...tty, signal: signalled.abortSignal }));
  await opened(tty);
  stop(143);
  assert.equal(await menu, 143);
});

test('a signal during an action ends the menu without another question', async (t) => {
  let commands = 0;
  const { signalled, stop } = withSignal({
    ...setup(t).runtime,
    requestId() {
      commands += 1;
      // The first command is the version check of the main menu, the second one the bot status.
      if (commands === 2) stop(143);
      return 'request';
    }
  });
  // This terminal does not know the signal, and a prompt without a key fails the test.
  const { exitCode, text } = await runMenu(signalled, [ENTER, ENTER]);
  assert.equal(exitCode, 143);
  assert.ok(text.endsWith('$ evcrate bots status --all\r\n'), text);
});

test('the menu reports why it cannot open and returns that exit code', async (t) => {
  const { env, runtime } = setup(t);
  const broken = { ...runtime, packageRoot: join(env.root, 'missing') };
  const expected = await main(['version'], broken);
  assert.notEqual(expected, 0);
  const { exitCode, text } = await runMenu(broken, []);
  assert.equal(exitCode, expected);
  assert.match(text, /^error [A-Z_]+: .+\r\n$/u);
});
