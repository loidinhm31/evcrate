/** The Update and Install actions of the Bots menu, run through the real commands in temp homes. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, cpSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '../../dist/index.js';
import { updateRows } from '../../dist/cli/interactive/bot-rows.js';
import { commandLines } from '../../dist/cli/interactive/command-line.js';
import { runMainMenu } from '../../dist/cli/interactive/main-menu.js';
import {
  SKILL_DIR, editText, fixtureTemplate, makeBotHome, makeTempHome, readText, snapshot, writeText
} from '../bots/bots-test-helpers.mjs';
import { createFakeTerminal, KEY, type } from './interactive-test-helpers.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');
const coordinatorKit = join(packageRoot, 'bots', 'orca', 'coordinator');
const COORDINATOR_SKILL = 'skills/evc-orca-coordinator';
const [ENTER, DOWN, SPACE, ESC, CTRL_C] = [KEY.enter, KEY.down, KEY.space, KEY.escape, KEY.ctrlC];
const YES = [...type('y'), ENTER];
const NO = [ENTER];
const QUIT = [ESC, ESC];
const UPDATE = [ENTER, DOWN, ENTER];
const INSTALL = [ENTER, DOWN, DOWN, ENTER];
const line = (text) => [...type(text), ENTER];

/** The real platform, because the paths are real. The menu supports no other one, so macOS runs the Linux tests. */
const PLATFORM = process.platform === 'win32' ? 'win32' : 'linux';

/** What the menu prints for a command: one line, or one for each shell. A value with spaces goes into `rest`. */
function shown(words, ...rest) {
  const { kind, lines } = commandLines([...words.split(' '), ...rest], PLATFORM);
  return (kind === 'one' ? [`$ ${lines[0]}`] : lines).map((line) => `${line}\r\n`).join('');
}
/** The menu writes each command on its own, with a prompt sign, a shell label or the reason why it shows none. */
const isCommand = (text) => /^(?:\$ |PowerShell: |This command cannot be written)/u.test(text);

function setup(t) {
  const env = makeTempHome(t);
  const printed = [];
  const runtime = {
    packageRoot, cwd: env.root, now: env.now, platformHome: join(env.root, 'platform-home'), platform: PLATFORM,
    env: { EVCRATE_HOME: env.homeRoot, EVCRATE_STATE_HOME: env.stateRoot },
    output: { isTTY: true, write: (value) => printed.push(value) }
  };
  return { env, runtime, printed };
}

async function command({ runtime }, argv) {
  let text = '';
  const exitCode = await main([...argv, '--json'], {
    ...runtime, output: { isTTY: false, write: (value) => { text += value; } }
  });
  return { exitCode, payload: JSON.parse(text).payload };
}

/** Installs a project bot: from the 1.0.0 fixture kit, which makes it outdated, or from the shipped kit. */
async function projectBot(context, name, { current = false } = {}) {
  const botHome = makeBotHome(context.env, name);
  const { exitCode } = await command(context, [
    'bots', 'install', '--template=orca-project-bot', `--name=${name}`, '--project-id=acme', '--project-name=Acme',
    `--project-root=${context.env.projectRoot}`, ...(current ? [] : [`--template-dir=${fixtureTemplate}`]), '--apply'
  ]);
  assert.equal(exitCode, 0);
  return botHome;
}

async function outdatedCoordinator(context, name) {
  const kit = join(context.env.root, 'older-coordinator-kit');
  cpSync(coordinatorKit, kit, { recursive: true });
  const { templateVersion } = JSON.parse(readText(join(kit, 'template.json')));
  editText(join(kit, 'template.json'), `"${templateVersion}"`, '"0.9.0"');
  writeFileSync(join(kit, COORDINATOR_SKILL, 'SKILL.md'), '# Older ability\n');
  const botHome = makeBotHome(context.env, name);
  const argv = ['bots', 'install', '--template=orca-coordinator', `--name=${name}`, `--template-dir=${kit}`, '--apply'];
  assert.equal((await command(context, argv)).exitCode, 0);
  return botHome;
}

const damageMarkers = (botHome) => editText(join(botHome, 'SOUL.md'), 'evcrate:managed:end', 'evcrate:managed:gone');
const editSkill = (botHome) => writeFileSync(join(botHome, SKILL_DIR, 'SKILL.md'), 'local edit\n');
const states = async (context) => Object.fromEntries(
  (await command(context, ['bots', 'status', '--all'])).payload.bots.map((bot) => [bot.name, bot.state])
);

/** Runs the menu and returns its exit code, everything it wrote, and the commands it printed. */
async function runMenu(runtime, keys) {
  const terminal = createFakeTerminal(keys, { columns: 400, rows: 60 });
  const exitCode = await runMainMenu(runtime, terminal);
  const text = terminal.output.join('');
  assert.deepEqual(terminal.queue, [], 'every key was used');
  return { exitCode, terminal, text, commands: terminal.output.filter(isCommand) };
}
const applied = (commands) => commands.filter((command) => command.includes('--apply'));

/** Keeps the screen at one point, to check what a person sees there. */
function look() {
  const seen = { lines: [] };
  return Object.assign(seen, { key: () => { seen.lines = [...seen.terminal.screen.lines]; } });
}

/** Like `runMenu`, for keys that hold `look()` results. */
function runLooking(runtime, keys) {
  const looks = keys.filter((key) => key.lines);
  const terminal = createFakeTerminal(keys.map((key) => (key.lines ? key.key : key)), { columns: 400, rows: 60 });
  for (const seen of looks) seen.terminal = terminal;
  return runMainMenu(runtime, terminal);
}

// --- rows ---

const status = (name, state, fields = {}) => ({
  name, state, botHome: `/bots/${name}`, orcaBotName: name, orcaBotId: 'id', templateId: 'orca-project-bot',
  project: { id: 'acme', name: 'Acme', root: '/acme' }, installedVersion: '1.0.0', availableVersion: '1.1.0', drift: [], ...fields
});
const modified = { bot: 'x', path: 'SOUL.md#never', kind: 'modified' };
const damaged = { bot: 'x', path: 'SOUL.md', kind: 'markers-corrupted' };

test('each state gives its own row, and only an outdated bot starts ticked', () => {
  const rows = updateRows([
    status('old', 'outdated'), status('new', 'current'), status('edited', 'drifted', { drift: [modified] }),
    status('damaged', 'drifted', { drift: [modified, damaged] }), status('unreadable', 'drifted', { error: 'no access' }),
    status('stranger', 'identity-mismatch'), status('gone', 'missing'), status('copy', 'orphan'),
    status('bad-manifest', 'missing', { error: 'bad manifest' }), status('boss', 'outdated', { project: null })
  ]);
  assert.deepEqual(rows.filter((row) => row.preselected).map((row) => row.value.name), ['old', 'boss']);
  assert.deepEqual(rows.filter((row) => !row.disabledReason).map((row) => row.value.name), ['old', 'edited', 'boss']);
  const byName = Object.fromEntries(rows.map((row) => [row.value.name, row]));
  assert.equal(byName.old.label, 'old  outdated  1.0.0 -> 1.1.0  Acme');
  assert.equal(byName.boss.label, 'boss  outdated  1.0.0 -> 1.1.0  -');
  assert.match(byName.edited.label, /local edits: overwrite SOUL\.md#never modified$/u);
  assert.equal(byName.new.disabledReason, 'up to date');
  assert.match(byName.damaged.disabledReason, /damaged markers.*evcrate bots update --name=damaged --dry-run$/u);
  assert.match(byName.unreadable.disabledReason, /^no access; see evcrate bots update --name=unreadable --dry-run$/u);
  assert.match(byName['bad-manifest'].disabledReason, /^bad manifest; see evcrate/u);
  assert.match(byName.stranger.disabledReason, /^identity mismatch/u);
  assert.match(byName.gone.disabledReason, /^missing/u);
  assert.match(byName.copy.disabledReason, /^orphan/u);
});

test('a copy or a missing entry does not block the live bot of that name, but two live bots block each other', () => {
  const reasons = (...bots) => updateRows(bots).map((row) => row.disabledReason);
  const [live, copy] = reasons(status('a', 'outdated'), status('a', 'orphan', { botHome: '/bots/a.bak' }));
  assert.equal(live, undefined);
  assert.match(copy, /^orphan/u);
  const [beside, gone] = reasons(status('a', 'outdated'), status('a', 'missing', { botHome: '/old/a' }));
  assert.equal(beside, undefined);
  assert.match(gone, /^missing/u);
  assert.deepEqual(
    reasons(status('a', 'outdated'), status('a', 'drifted', { botHome: '/other/a', drift: [modified] }), status('b', 'outdated')),
    ['name used twice', 'name used twice', undefined]
  );
});

// --- update ---

test('Enter and one Yes update exactly the outdated bots; the edited one waits for its own Yes', async (t) => {
  const context = setup(t);
  await outdatedCoordinator(context, 'boss');
  await projectBot(context, 'fresh', { current: true });
  const helper = await projectBot(context, 'helper', { current: true });
  await projectBot(context, 'worker');
  editSkill(helper);
  assert.deepEqual(await states(context), { boss: 'outdated', fresh: 'current', helper: 'drifted', worker: 'outdated' });
  const list = look();
  const before = snapshot(helper);
  assert.equal(await runLooking(context.runtime, [...UPDATE, list, ENTER, ...YES, ...QUIT]), 0);
  const rows = list.lines.filter((text) => /\[.\]/u.test(text)).map((text) => /\[.\] \S+/u.exec(text)[0]);
  assert.deepEqual(rows, ['[x] boss', '[-] fresh', '[ ] helper', '[x] worker']);
  assert.ok(list.lines.some((text) => /boss {2}outdated {2}0\.9\.0 -> \d/u.test(text)));
  assert.ok(list.lines.some((text) => text.includes(`local edits: overwrite ${SKILL_DIR}/SKILL.md modified`)));
  assert.deepEqual(await states(context), { boss: 'current', fresh: 'current', helper: 'drifted', worker: 'current' });
  assert.deepEqual(snapshot(helper), before);

  // Nothing is outdated now, so the edited bot is the first row that can be ticked.
  const { exitCode, text, commands } = await runMenu(context.runtime, [...UPDATE, SPACE, ENTER, ...YES, ...QUIT]);
  assert.equal(exitCode, 0);
  assert.match(text, /No bot is outdated\./u);
  assert.match(text, new RegExp(`If you say yes:\\r\\n  update ${SKILL_DIR}/SKILL\\.md\\r\\n`, 'u'));
  assert.deepEqual(applied(commands), [shown('bots update --name=helper --apply --force')]);
  const backup = /helper: overwritten, backup in (\S+)/u.exec(text)[1];
  assert.equal(readText(join(backup, SKILL_DIR, 'SKILL.md')), 'local edit\n');
  assert.equal((await states(context)).helper, 'current');
});

test('the confirmation defaults to No, and Esc or No changes nothing', async (t) => {
  const context = setup(t);
  const botHome = await projectBot(context, 'worker');
  const before = snapshot(botHome);
  for (const [answer, message] of [[NO, /worker: declined/u], [[ESC], /Nothing was changed\./u]]) {
    const { exitCode, text, commands } = await runMenu(context.runtime, [...UPDATE, ENTER, ...answer, ...QUIT]);
    assert.equal(exitCode, 0);
    assert.match(text, message);
    assert.match(text, /These bots must be idle: worker/u);
    assert.deepEqual(applied(commands), []);
  }
  assert.equal((await runMenu(context.runtime, [...UPDATE, ENTER, CTRL_C])).exitCode, 130);
  assert.deepEqual(snapshot(botHome), before);
});

test('Update lists exactly the files that the outdated bot would get before it asks', async (t) => {
  const context = setup(t);
  await projectBot(context, 'worker');
  const { payload } = await command(context, ['bots', 'update', '--name=worker', '--dry-run']);
  const verbs = { create: 'create', update: 'update', delete: 'delete', 'append-seed': 'add lines to' };
  const files = payload.bots[0].actions.filter(({ op }) => op !== 'unchanged').map(({ op, path }) => `  ${verbs[op]} ${path}`);
  assert.ok(files.length > 0);
  const { text } = await runMenu(context.runtime, [...UPDATE, ENTER, ...NO, ...QUIT]);
  const list = ['worker:', ...files, 'These bots must be idle: worker', ''].join('\r\n');
  const shown = text.indexOf(list);
  assert.notEqual(shown, -1, `expected this list:\n${list}\nin:\n${text}`);
  assert.ok(shown < text.indexOf('Update 1 bot(s)?'), 'the list comes before the question');
});

test('a conflict in one of three bots leaves the other two updated, and the result names all three', async (t) => {
  const context = setup(t);
  await projectBot(context, 'a');
  const edited = await projectBot(context, 'b');
  await projectBot(context, 'c');
  // The edit comes after the list is shown.
  const preview = await runMenu(context.runtime, [...UPDATE, () => editSkill(edited), ENTER, ...YES, ...QUIT]);
  assert.equal(preview.exitCode, 0);
  assert.match(preview.text, /b is left out: DRIFT_DETECTED/u);
  assert.match(preview.text, /a: updated[^\r]*\r\n {2}b: failed, DRIFT_DETECTED[^\r]*\r\n {2}c: updated/u);
  assert.ok(preview.commands.every((command) => !command.includes('--force') && !command.includes('--all')));
  assert.deepEqual(await states(context), { a: 'current', b: 'drifted', c: 'current' });
});

test('a conflict that appears after the Yes question fails only that bot', async (t) => {
  const context = setup(t);
  const edited = await projectBot(context, 'a');
  await projectBot(context, 'b');
  const { text } = await runMenu(context.runtime, [...UPDATE, ENTER, () => editSkill(edited), ...YES, ...QUIT]);
  assert.match(text, /a: failed, DRIFT_DETECTED[^\r]*\r\n {2}b: updated/u);
  assert.deepEqual(await states(context), { a: 'drifted', b: 'current' });
});

test('a signal during the second of three updates leaves the third as not run', async (t) => {
  for (const code of [130, 143]) {
    const context = setup(t);
    for (const name of ['a', 'b', 'c']) await projectBot(context, name);
    const controller = new AbortController();
    let started = 0;
    let signalCode;
    const runtime = Object.defineProperty({
      ...context.runtime, abortSignal: controller.signal,
      // Called once per command: version, status, three dry runs, then the updates.
      requestId() {
        started += 1;
        if (started === 7) { signalCode = code; controller.abort(); }
        return `request-${started}`;
      }
    }, 'signalCode', { enumerable: true, get: () => signalCode });
    const { exitCode, text } = await runMenu(runtime, [...UPDATE, ENTER, ...YES]);
    assert.equal(exitCode, code);
    assert.equal(started, 7);
    assert.match(text, /a: updated[^\r]*\r\n {2}b: interrupted[^\r]*\r\n {2}c: not run\r\n/u);
    const after = await states(context);
    assert.deepEqual([after.a, after.c], ['current', 'outdated']);
  }
});

test('a backup copy of a bot home does not disable the live bot', async (t) => {
  const context = setup(t);
  const botHome = await projectBot(context, 'worker');
  cpSync(botHome, `${botHome}.bak`, { recursive: true });
  const copy = snapshot(`${botHome}.bak`);
  const { text } = await runMenu(context.runtime, [...UPDATE, ENTER, ...YES, ...QUIT]);
  assert.match(text, /worker: updated/u);
  assert.deepEqual(snapshot(`${botHome}.bak`), copy);
});

test('without its own Yes an edited bot stays as it is while the others update', async (t) => {
  const context = setup(t);
  const edited = await projectBot(context, 'a');
  await projectBot(context, 'b');
  editSkill(edited);
  const before = snapshot(edited);
  // The cursor starts on the edited bot; `b` is ticked already.
  const { text, commands } = await runMenu(context.runtime, [...UPDATE, SPACE, ENTER, ...YES, ...NO, ...QUIT]);
  assert.match(text, /a has files that differ from what EVCrate wrote:\r\n {2}skills\/\S+ modified/u);
  assert.match(text, /If you say yes:\r\n(?: {2}(?:create|update|delete|add lines to) \S+\r\n)+The local edits are replaced\./u);
  assert.match(text, /a: declined\r\n {2}b: updated/u);
  assert.deepEqual(applied(commands), [shown('bots update --name=b --apply')]);
  assert.deepEqual(snapshot(edited), before);
});

test('Esc on an overwrite question also cancels the normal updates that got a Yes', async (t) => {
  const context = setup(t);
  const edited = await projectBot(context, 'a');
  const outdated = await projectBot(context, 'b');
  editSkill(edited);
  const before = [snapshot(edited), snapshot(outdated)];
  const { exitCode, text, commands } = await runMenu(context.runtime, [...UPDATE, SPACE, ENTER, ...YES, ESC, ...QUIT]);
  assert.equal(exitCode, 0);
  assert.match(text, /Update 1 bot\(s\)\?[^]*Overwrite the local edits of a\?[^]*Nothing was changed\./u);
  assert.deepEqual(applied(commands), []);
  assert.deepEqual([snapshot(edited), snapshot(outdated)], before);
});

test('an edited bot whose SOUL.md markers are damaged after the list was shown is dropped without --force', async (t) => {
  const context = setup(t);
  const edited = await projectBot(context, 'a');
  editSkill(edited);
  let before;
  const damage = () => { damageMarkers(edited); before = snapshot(edited); };
  const { text, commands } = await runMenu(context.runtime, [...UPDATE, SPACE, damage, ENTER, ...QUIT]);
  assert.match(text, /a: failed, DRIFT_DETECTED: [^\r]*SOUL\.md markers-corrupted/u);
  assert.deepEqual(commands, [shown('bots update --name=a --dry-run')]);
  assert.deepEqual(snapshot(edited), before);
});

test('an edited bot whose identity changes after the list was shown is dropped without --force', async (t) => {
  const context = setup(t);
  const edited = await projectBot(context, 'a');
  editSkill(edited);
  const takeOver = () => editText(join(edited, 'bot.json'), '"id-a"', '"someone-else"');
  const { text, commands } = await runMenu(context.runtime, [...UPDATE, SPACE, takeOver, ENTER, ...QUIT]);
  assert.match(text, /a: failed, IDENTITY_MISMATCH/u);
  assert.deepEqual(commands, [shown('bots update --name=a --dry-run')]);
  assert.equal(readText(join(edited, SKILL_DIR, 'SKILL.md')), 'local edit\n');
});

test('a change while the overwrite question is open stops that overwrite', async (t) => {
  const changes = {
    IDENTITY_MISMATCH: (botHome) => editText(join(botHome, 'bot.json'), '"id-a"', '"someone-else"'),
    DRIFT_DETECTED: damageMarkers,
    'its files changed': (botHome) => editText(join(botHome, 'SOUL.md'), '- I never push.', '- I may push.')
  };
  for (const [reason, change] of Object.entries(changes)) {
    const context = setup(t);
    const edited = await projectBot(context, 'a');
    editSkill(edited);
    const { text, commands } = await runMenu(context.runtime, [
      ...UPDATE, SPACE, ENTER, () => change(edited), ...YES, ...QUIT
    ]);
    assert.match(text, new RegExp(`a: failed, ${reason}`, 'u'));
    assert.deepEqual(applied(commands), []);
    assert.equal(readText(join(edited, SKILL_DIR, 'SKILL.md')), 'local edit\n');
  }
});

test('a second edit to an edited file while the overwrite question is open stops that overwrite', async (t) => {
  // Each file is listed as modified before and after, so a second dry run would answer the same.
  const again = {
    'an ability file': (botHome) => writeFileSync(join(botHome, SKILL_DIR, 'SKILL.md'), 'second edit\n'),
    'a block of SOUL.md': (botHome) => editText(join(botHome, 'SOUL.md'), '- I may push.', '- I may push and merge.')
  };
  for (const [name, change] of Object.entries(again)) {
    const context = setup(t);
    const edited = await projectBot(context, 'a');
    const outdated = await projectBot(context, 'b');
    editSkill(edited);
    editText(join(edited, 'SOUL.md'), '- I never push.', '- I may push.');
    let before;
    const changeNow = () => { change(edited); before = snapshot(edited); };
    const { exitCode, text, commands } = await runMenu(context.runtime, [
      ...UPDATE, SPACE, ENTER, ...YES, changeNow, ...YES, ...QUIT
    ]);
    assert.equal(exitCode, 0);
    assert.match(text, /a: failed, its files changed after the question; try again\r\n {2}b: updated/u, name);
    assert.deepEqual(applied(commands), [shown('bots update --name=b --apply')], name);
    assert.deepEqual(snapshot(edited), before, name);
    assert.notEqual(readText(join(outdated, SKILL_DIR, 'SKILL.md')), readText(join(fixtureTemplate, SKILL_DIR, 'SKILL.md')));
  }
});

test('a memory line written while the overwrite question is open is kept and does not stop the overwrite', async (t) => {
  const context = setup(t);
  const edited = await projectBot(context, 'a');
  editSkill(edited);
  const remember = () => appendFileSync(join(edited, 'MEMORY.md'), '- 2026-10-02 a newer fact\n');
  const { text } = await runMenu(context.runtime, [...UPDATE, SPACE, ENTER, remember, ...YES, ...QUIT]);
  assert.match(text, /a: overwritten, backup in /u);
  assert.match(readText(join(edited, 'MEMORY.md')), /- 2026-10-02 a newer fact/u);
});

test('an edit that is gone again is handled as a normal update', async (t) => {
  const context = setup(t);
  const botHome = await projectBot(context, 'a');
  const skill = join(botHome, SKILL_DIR, 'SKILL.md');
  const original = readText(skill);
  editSkill(botHome);
  const { text, commands } = await runMenu(context.runtime, [
    ...UPDATE, SPACE, () => writeFileSync(skill, original), ENTER, ...YES, ...QUIT
  ]);
  assert.match(text, /a: updated/u);
  assert.deepEqual(applied(commands), [shown('bots update --name=a --apply')]);
});

test('Update says so when there is no bot', async (t) => {
  const { runtime } = setup(t);
  assert.match((await runMenu(runtime, [...UPDATE, ...QUIT])).text, /No bots found\./u);
});

// --- install a project bot ---

const acme = (env) => [...line(env.projectRoot), ...line('acme'), ...line('Acme')];

test('Install offers only free bot homes and installs the project bot after a Yes', async (t) => {
  const context = setup(t);
  const { env, runtime, printed } = context;
  await projectBot(context, 'taken');
  const botHome = makeBotHome(env, 'worker', { orcaName: 'Worker Bot' });
  const before = snapshot(botHome);
  const homes = look();
  assert.equal(await runLooking(runtime, [...INSTALL, homes, ESC, ...QUIT]), 0);
  assert.deepEqual(homes.lines.filter((text) => text.includes('(')), ['> worker (Worker Bot)']);

  const form = [ENTER, ENTER, ...acme(env), ENTER, ENTER];
  await runMenu(runtime, [...INSTALL, ...form, ...NO, ...QUIT]);
  assert.deepEqual(snapshot(botHome), before);
  const { exitCode, text, commands } = await runMenu(runtime, [...INSTALL, ...form, ...YES, ...QUIT]);
  assert.equal(exitCode, 0);
  const project = [`--project-root=${env.projectRoot}`, '--project-id=acme', '--project-name=Acme'];
  assert.deepEqual(commands, ['--dry-run', '--apply'].map((mode) => (
    shown('bots install --template=orca-project-bot --name=worker', ...project, mode)
  )));
  assert.match(text, /worker:\r\n(?: {2}\w[^\r]*\r\n)* {2}update SOUL\.md\r\n/u);
  assert.match(printed.join(''), /^applied\nworker \(Worker Bot\)/u);
  assert.equal((await states(context)).worker, 'current');
});

test('the form checks each answer and asks again', async (t) => {
  const { env, runtime } = setup(t);
  const botHome = makeBotHome(env, 'worker');
  // Windows creates a junction without extra rights; other systems ignore the type.
  symlinkSync(env.root, join(env.root, 'link'), 'junction');
  // A linked worktree: `.git` is a file, so no branch can be read.
  const worktree = join(env.root, 'worktree');
  writeText(join(worktree, '.git'), 'gitdir: /somewhere\n');
  const clear = (text) => [...text].map(() => KEY.backspace);
  const linked = join(env.root, 'link', 'acme');
  const looks = Array.from({ length: 5 }, look);
  const long = 'x'.repeat(129);
  const exitCode = await runLooking(runtime, [
    ...INSTALL, ENTER, ENTER,
    ENTER, looks[0], ...line(linked), looks[1], ...clear(linked), ...line(`${worktree}/`),
    ...line('-bad id'), looks[2], ...clear('-bad id'), ...line(long), looks[3], ...clear(long), ...line('acme.web_1'),
    ...line('--force'), ENTER, looks[4], ...line('trunk'), ...line("it's $(date)"), ...YES, ...QUIT
  ]);
  assert.equal(exitCode, 0);
  const shows = (index, pattern) => assert.match(looks[index].lines.join('\n'), pattern);
  shows(0, /Type the path of a Git checkout\./u);
  shows(1, /symlink/u);
  shows(2, /Use letters, digits, "\.", "_" and "-", start with a letter or digit, at most 128/u);
  shows(3, /at most 128/u);
  shows(4, /The branch cannot be read from this folder/u);
  const { project } = JSON.parse(readText(join(botHome, '.evcrate', 'bot-manifest.json')));
  assert.deepEqual(
    [project.root, project.id, project.name, project.defaultBranch, project.stack],
    [worktree, 'acme.web_1', '--force', 'trunk', "it's $(date)"]
  );
});

test('the current folder is the default when it is a Git checkout, and Esc leaves the form', async (t) => {
  const { env, runtime } = setup(t);
  makeBotHome(env, 'worker');
  const seen = look();
  const inProject = { ...runtime, cwd: env.projectRoot };
  assert.equal(await runLooking(inProject, [...INSTALL, ENTER, ENTER, seen, ENTER, ESC, ...QUIT]), 0);
  assert.ok(seen.lines.includes(`Enter for: ${env.projectRoot}`));
  assert.equal((await runMenu(inProject, [...INSTALL, ENTER, ENTER, CTRL_C])).exitCode, 130);
});

test('a project bot with its own SOUL.md is a conflict and stays unchanged', async (t) => {
  const { env, runtime } = setup(t);
  const botHome = makeBotHome(env, 'worker', { soul: '# Mine\n\nMy own rules.\n' });
  const before = snapshot(botHome);
  const { text, commands } = await runMenu(runtime, [...INSTALL, ENTER, ENTER, ...acme(env), ENTER, ENTER, ...QUIT]);
  const { kind, lines } = commandLines([
    'bots', 'install', '--template=orca-project-bot', '--name=worker',
    `--project-root=${env.projectRoot}`, '--project-id=acme', '--project-name=Acme', '--dry-run'
  ], PLATFORM);
  const again = kind === 'one'
    ? [`To look at it again: ${lines[0]}`] : ['To look at it again:', ...lines.map((shell) => `  ${shell}`)];
  const refusal = ['Nothing was changed: DRIFT_DETECTED', '  SOUL.md modified', ...again, ''].join('\r\n');
  assert.ok(text.includes(refusal), text);
  assert.equal(commands.length, 1);
  assert.doesNotMatch(text, /My own rules|--force/u);
  assert.deepEqual(snapshot(botHome), before);
});

test('Install says so when no bot home is free', async (t) => {
  const context = setup(t);
  await projectBot(context, 'taken');
  assert.match((await runMenu(context.runtime, [...INSTALL, ...QUIT])).text, /Create the bot in Orca first\./u);
});

// --- install the Coordinator ---

const PICK_COORDINATOR = [...INSTALL, ENTER, DOWN, ENTER];

const nextSteps = (text) => /Left to do for the Coordinator:\r\n((?: {2}\d\. [^\r]*\r\n)+)/u.exec(text)[1].trimEnd().split('\r\n');

test('the Coordinator is installed by selecting and confirming only, and then appears in Update', async (t) => {
  const context = setup(t);
  const botHome = makeBotHome(context.env, 'boss');
  const { text, commands } = await runMenu(context.runtime, [...PICK_COORDINATOR, ...YES, ...QUIT]);
  const argv = 'bots install --template=orca-coordinator --name=boss';
  assert.deepEqual(commands, [shown(`${argv} --dry-run`), shown(`${argv} --apply`)]);
  assert.equal(readText(join(botHome, 'SOUL.md')), readText(join(coordinatorKit, 'SOUL.md')));
  // The home comes from EVCRATE_HOME here, so the steps must not name `~`.
  assert.deepEqual(nextSteps(text), [
    '  1. Publish EVCrate to a harness (main menu, Targets).', '  2. Turn on Orca mode (main menu, Targets).',
    `  3. Set workers.roles in ${join(context.env.homeRoot, '.evcrate', 'orchestration.json')}.`,
    '  4. Restart the bot in Orca.'
  ]);
  const list = look();
  assert.equal(await runLooking(context.runtime, [...UPDATE, list, ESC, ...QUIT]), 0);
  assert.ok(list.lines.some((row) => /\[-\] boss {2}current .*\(up to date\)/u.test(row)));
});

test('on macOS the steps after a Coordinator install leave out what the menu cannot do there', async (t) => {
  const context = setup(t);
  makeBotHome(context.env, 'boss');
  const { text } = await runMenu({ ...context.runtime, platform: 'darwin' }, [...PICK_COORDINATOR, ...YES, ...QUIT]);
  assert.deepEqual(nextSteps(text), ['  1. Restart the bot in Orca.']);
  assert.match(text, /needs Publish and Orca mode, which this menu supports on Linux and Windows only\./u);
  assert.doesNotMatch(text, /main menu, Targets|orchestration\.json/u);
});

/** A bot home with the ability copied in and an own SOUL.md, as before the install command existed. */
function installedByHand(env) {
  const botHome = makeBotHome(env, 'boss', { soul: '# Coordinator\n\n- Ask before Fridays.\n' });
  mkdirSync(join(botHome, 'skills'));
  cpSync(join(coordinatorKit, COORDINATOR_SKILL), join(botHome, COORDINATOR_SKILL), { recursive: true });
  writeText(join(botHome, 'MEMORY.md'), '# Memory\n\n- 2026-10-01 a fact of the owner\n');
  return botHome;
}

test('a Coordinator installed by hand is adopted only after the extra Yes', async (t) => {
  const { env, runtime, printed } = setup(t);
  const botHome = installedByHand(env);
  const before = snapshot(botHome);
  const declined = await runMenu(runtime, [...PICK_COORDINATOR, ...NO, ...QUIT]);
  assert.match(declined.text, /The whole SOUL\.md and the ability files are replaced\. Memory is kept\./u);
  assert.match(declined.text, /If you say yes:\r\n(?: {2}\w[^\r]*\r\n)* {2}update SOUL\.md\r\n/u);
  assert.doesNotMatch(declined.text, /Fridays|a fact of the owner/u);
  assert.deepEqual(applied(declined.commands), []);
  assert.deepEqual(snapshot(botHome), before);

  const adopted = await runMenu(runtime, [...PICK_COORDINATOR, ...YES, ...QUIT]);
  assert.deepEqual(applied(adopted.commands), [shown('bots install --template=orca-coordinator --name=boss --apply --force')]);
  assert.match(adopted.text, /Left to do for the Coordinator/u);
  assert.equal(readText(join(botHome, 'SOUL.md')), readText(join(coordinatorKit, 'SOUL.md')));
  assert.match(readText(join(botHome, 'MEMORY.md')), /- 2026-10-01 a fact of the owner/u);
  const backup = /^boss backup (.+)$/mu.exec(printed.join(''))[1];
  assert.equal(readText(join(backup, 'SOUL.md')), before['SOUL.md']);
});

const takeOver = (botHome) => editText(join(botHome, 'bot.json'), '"id-boss"', '"someone-else"');

test('a hand-made Coordinator that another bot replaced after the list was shown is not offered for adoption', async (t) => {
  const changes = {
    'another bot with the same ability': takeOver,
    'the ability is gone': (botHome) => rmSync(join(botHome, COORDINATOR_SKILL), { recursive: true })
  };
  for (const [name, change] of Object.entries(changes)) {
    const { env, runtime } = setup(t);
    const botHome = installedByHand(env);
    let before;
    const changeNow = () => { change(botHome); before = snapshot(botHome); };
    const { text, commands } = await runMenu(runtime, [...INSTALL, ENTER, DOWN, changeNow, ENTER, ...QUIT]);
    assert.match(text, /Nothing was changed: boss is no longer the Coordinator that was listed/u, name);
    assert.deepEqual(commands, [shown('bots install --template=orca-coordinator --name=boss --dry-run')], name);
    assert.deepEqual(snapshot(botHome), before, name);
  }
});

test('a change while the adoption question is open stops the adoption', async (t) => {
  const soul = (botHome) => join(botHome, 'SOUL.md');
  const ability = (botHome) => join(botHome, COORDINATOR_SKILL, 'SKILL.md');
  const taken = /Nothing was changed: boss is no longer the Coordinator that was listed/u;
  const changed = /Nothing was changed: the files of boss changed after the question/u;
  const changes = [
    [taken, takeOver],
    [taken, (botHome) => rmSync(join(botHome, COORDINATOR_SKILL), { recursive: true })],
    // Listed as modified before and after, so a second dry run would answer the same.
    [changed, (botHome) => appendFileSync(soul(botHome), '- Ask before Mondays.\n')],
    [changed, (botHome) => rmSync(soul(botHome))],
    [changed, (botHome) => writeFileSync(ability(botHome), '# My ability\n')],
    [taken, (botHome) => {
      renameSync(soul(botHome), join(botHome, 'memory', 'soul.md'));
      symlinkSync(join(botHome, 'memory', 'soul.md'), soul(botHome));
    }]
  ];
  for (const [index, [message, change]] of changes.entries()) {
    const { env, runtime } = setup(t);
    const botHome = installedByHand(env);
    let before;
    const changeNow = () => { change(botHome); before = snapshot(botHome); };
    const { exitCode, text, commands } = await runMenu(runtime, [...PICK_COORDINATOR, changeNow, ...YES, ...QUIT]);
    assert.equal(exitCode, 0);
    assert.match(text, message, `change ${index}`);
    assert.deepEqual(applied(commands), [], `change ${index}`);
    assert.deepEqual(snapshot(botHome), before, `change ${index}`);
  }
});

test('a memory line written while the adoption question is open is kept and does not stop the adoption', async (t) => {
  const { env, runtime } = setup(t);
  const botHome = installedByHand(env);
  const remember = () => appendFileSync(join(botHome, 'MEMORY.md'), '- 2026-10-02 a newer fact\n');
  const { commands } = await runMenu(runtime, [...PICK_COORDINATOR, remember, ...YES, ...QUIT]);
  assert.equal(applied(commands).length, 1);
  assert.equal(readText(join(botHome, 'SOUL.md')), readText(join(coordinatorKit, 'SOUL.md')));
  assert.match(readText(join(botHome, 'MEMORY.md')), /a fact of the owner\n- 2026-10-02 a newer fact/u);
});

test('no other Coordinator conflict offers to overwrite', async (t) => {
  // An own SOUL.md without the ability folder: this bot was made for something else.
  const other = setup(t);
  const otherHome = makeBotHome(other.env, 'boss', { soul: '# Something else\n' });
  const otherBefore = snapshot(otherHome);
  const drifted = await runMenu(other.runtime, [...PICK_COORDINATOR, ...QUIT]);
  assert.match(drifted.text, /Nothing was changed: DRIFT_DETECTED/u);
  assert.doesNotMatch(drifted.text, /--force/u);
  assert.deepEqual(snapshot(otherHome), otherBefore);

  // Installed by someone else while the menu was open.
  const context = setup(t);
  const botHome = installedByHand(context.env);
  const donor = setup(t);
  const donorHome = makeBotHome(donor.env, 'boss');
  assert.equal((await command(donor, ['bots', 'install', '--template=orca-coordinator', '--name=boss', '--apply'])).exitCode, 0);
  const manifest = join('.evcrate', 'bot-manifest.json');
  const finishElsewhere = () => writeText(join(botHome, manifest), readText(join(donorHome, manifest)));
  const { text, commands } = await runMenu(context.runtime, [...INSTALL, ENTER, DOWN, finishElsewhere, ENTER, ...QUIT]);
  assert.match(text, /Nothing was changed: ALREADY_INSTALLED/u);
  assert.deepEqual(commands, [shown('bots install --template=orca-coordinator --name=boss --dry-run')]);
});
