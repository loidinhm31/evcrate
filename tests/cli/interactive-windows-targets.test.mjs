/** Real-terminal Windows menu tests for Publish, Recover and Orca mode in an isolated temp profile. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import entry from '../../dist/index.js';
import { commandLines } from '../../dist/cli/interactive/command-line.js';
import {
  inRealTerminal, isWindows, runInWindowsTerminal, shownText, windowsSandboxEnv, writeTerminalCheck
} from './interactive-test-helpers.mjs';

const { publicationStateRoot } = entry;
const cliEntry = fileURLToPath(new URL('../../dist/cli/evcrate.js', import.meta.url));
const [ENTER, DOWN, SPACE, ESC] = ['\r', '\u001b[B', ' ', '\u001b'];
const MENU_HELP = 'Enter: choose  Esc: back';

const onWindowsTerminal = {
  skip: isWindows ? inRealTerminal.skip : 'runs only on a Windows pseudo console'
};

const shownCommand = (argv) => `$ ${commandLines(argv, 'win32').lines[0]}`;

function setup(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'evcrate-win-targets-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { CI: _ci, EVCRATE_DEBUG: _debug, ...inherited } = process.env;
  const sandbox = windowsSandboxEnv(root, inherited);
  const home = sandbox.HOME;
  const state = join(root, 'state');
  const project = join(root, 'project');
  mkdirSync(state, { recursive: true });
  mkdirSync(join(project, '.git'), { recursive: true });
  writeFileSync(join(project, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  const env = {
    ...sandbox,
    TERM: 'xterm',
    EVCRATE_HOME: home,
    EVCRATE_STATE_HOME: state
  };
  return { root, home, state, project, env, modeFile: join(home, '.evcrate', 'orchestration.json') };
}

test('a real Windows terminal publishes codex, runs recover and turns on Orca mode', onWindowsTerminal, async (t) => {
  const { root, home, project, env, modeFile } = setup(t);
  const preload = writeTerminalCheck(root);
  // Anchor every MENU_HELP step on screen-unique text so a ConPTY redraw (such as Main menu highlighting
  // `> Targets` before exiting) cannot consume the next screen's step.
  const steps = [
    // Main menu -> Targets
    ['> Bots', ''],
    [MENU_HELP, `${DOWN}${ENTER}`],
    // Targets -> Publish -> Home
    [': Targets', ''],
    ['- Orca mode (publish a harness first)', ''],
    [MENU_HELP, ENTER],
    ['Targets: Publish', ''],
    ['Publish to', ''],
    [MENU_HELP, ENTER],
    // Select codex (second row after claude) and confirm
    ['Harnesses to publish', ''],
    ['Space: tick', `${DOWN}${SPACE}${ENTER}`],
    ['Publish 1 harness(es)?', `y${ENTER}`],
    // Back on Targets -> Recover -> Home -> confirm
    ['published', ''],
    ['Recover', ''],
    [MENU_HELP, `${DOWN}${ENTER}`],
    ['Targets: Recover', ''],
    ['Recover an interrupted publish', ''],
    [MENU_HELP, ENTER],
    ['Recover now?', `y${ENTER}`],
    // Back on Targets -> Orca mode -> confirm
    ['recovered', ''],
    ['Orca mode', ''],
    [MENU_HELP, `${DOWN}${DOWN}${ENTER}`],
    ['Turn on Orca mode?', `y${ENTER}`],
    // Wait for Targets menu, go back to Main menu, then quit with a second Esc
    ['Orca mode still needs workers.roles', ''],
    ['already set', ''],
    [MENU_HELP, ESC],
    ['Quit', ''],
    [MENU_HELP, ESC]
  ];
  const result = await runInWindowsTerminal(
    process.execPath, ['--require', preload, cliEntry], { env, cwd: project, steps, timeout: 300_000 }
  );
  const output = shownText(result.output);
  assert.equal(result.stepsLeft, 0, output);
  assert.equal(result.code, 0, output);
  assert.doesNotMatch(output, /The command failed/u);
  assert.match(output, /terminal-state raw=false wrapRestored=true\r?\n/u, output);
  assert.ok(result.output.lastIndexOf('\u001b[?25h') > result.output.lastIndexOf('\u001b[?25l'), 'cursor is shown');
  assert.ok(result.elapsed < 5_000, `took ${result.elapsed} ms`);

  assert.ok(output.includes(shownCommand(['publish', '--apply', '--scope', 'home', '--target', 'codex'])), output);
  assert.ok(output.includes(shownCommand(['recover', '--scope', 'home'])), output);
  assert.ok(output.includes(shownCommand(['orchestration', 'set', '--orchestration-mode', 'orca'])), output);
  // ConPTY wraps long lines at 80 columns and can emit a duplicate boundary character in stripped output.
  assert.match(output, /Orca mode still needs workers\.roles: set it in/u, output);

  const ownershipPath = join(publicationStateRoot(home), 'ownership.json');
  assert.equal(existsSync(join(home, '.codex')), true, 'codex folder published into temp home');
  assert.equal(existsSync(ownershipPath), true, 'ownership record written into temp home');
  const ownership = JSON.parse(readFileSync(ownershipPath, 'utf8'));
  assert.equal(ownership.schema_version, 4);
  assert.deepEqual(ownership.selected_targets, ['codex']);

  assert.equal(existsSync(modeFile), true, 'orchestration mode file written into temp home');
  assert.equal(JSON.parse(readFileSync(modeFile, 'utf8')).mode, 'orca');
});
