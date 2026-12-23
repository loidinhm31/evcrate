import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { main } from '../../dist/index.js';
import {
  editText, fixtureTemplate, listFiles, makeBotHome, makeTempHome, readText, snapshot
} from '../bots/bots-test-helpers.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');

async function run(env, argv, { tty = false, extra = [] } = {}) {
  const values = [];
  const exitCode = await main([...argv, '--home', env.homeRoot, '--state-home', env.stateRoot, ...extra], {
    packageRoot, cwd: packageRoot, env: {}, now: env.now, requestId: () => 'bots-1',
    output: { isTTY: tty, write: (value) => values.push(value) }
  });
  const text = values.join('');
  return { exitCode, text, result: tty ? undefined : JSON.parse(text) };
}

const installArgs = (env, name, mode = '--apply', { template = 'orca-project-bot' } = {}) => [
  'bots', 'install', '--template', template, '--name', name, '--project-id', 'acme', '--project-name', 'Acme',
  '--project-root', env.projectRoot, '--template-dir', fixtureTemplate, mode
];
const updateArgs = (name, mode = '--apply') => ['bots', 'update', '--name', name, '--template-dir', fixtureTemplate, mode];

function setup(t) {
  const env = makeTempHome(t);
  return { env, botHome: makeBotHome(env, 'worker', { orcaName: 'Worker Bot' }) };
}

test('dry run previews without writing and apply installs with the F7 envelope', async (t) => {
  const { env, botHome } = setup(t);
  const before = snapshot(botHome);
  const preview = await run(env, installArgs(env, 'worker', '--dry-run'));
  assert.equal(preview.exitCode, 0);
  assert.equal(preview.result.status, 'preview');
  assert.deepEqual(snapshot(botHome), before);
  assert.equal(existsSync(env.stateRoot), false);

  const applied = await run(env, installArgs(env, 'worker'));
  assert.equal(applied.exitCode, 0);
  assert.deepEqual(
    [applied.result.protocol, applied.result.protocolVersion, applied.result.requestId, applied.result.command, applied.result.status],
    ['evcrate-cli', 1, 'bots-1', 'bots install', 'applied']
  );
  assert.equal(applied.result.payload.bots[0].orcaBotName, 'Worker Bot');
  assert.ok(existsSync(join(botHome, '.evcrate', 'bot-manifest.json')));

  const status = await run(env, ['bots', 'status', '--all']);
  assert.equal(status.exitCode, 0);
  const [bot] = status.result.payload.bots;
  assert.deepEqual(
    [bot.state, bot.orcaBotName, bot.orcaBotId, bot.botHome, bot.project.id, bot.project.root],
    // `status` takes no --template-dir: it compares the fixture install with the bundled kit.
    ['outdated', 'Worker Bot', 'id-worker', botHome, 'acme', env.projectRoot]
  );
});

test('text rendering shows status, one line per bot and drift lines', async (t) => {
  const { env, botHome } = setup(t);
  const preview = await run(env, installArgs(env, 'worker', '--dry-run'), { tty: true });
  assert.match(preview.text, /^preview\nworker \(Worker Bot\) orca-project-bot none->1\.0\.0 [1-9]\d* change\(s\)\n$/u);
  await run(env, installArgs(env, 'worker'));
  assert.equal((await run(env, ['bots', 'status', '--all'], { tty: true })).text, 'ok\nworker (Worker Bot) outdated acme\n');
  assert.equal((await run(env, ['bots', 'list'], { tty: true })).text, 'ok\nworker (Worker Bot) ok acme\n');

  writeFileSync(join(botHome, 'skills/evc-project-implementor/SKILL.md'), 'edited\n');
  const conflict = await run(env, updateArgs('worker'), { tty: true });
  assert.equal(conflict.exitCode, 4);
  assert.match(conflict.text, /^conflict DRIFT_DETECTED\n/u);
  assert.match(conflict.text, /\nworker skills\/evc-project-implementor\/SKILL\.md modified\n$/u);
  const drifted = await run(env, ['bots', 'status', '--name', 'worker'], { tty: true });
  assert.match(drifted.text, /worker \(Worker Bot\) drifted acme\nworker skills\/evc-project-implementor\/SKILL\.md modified\n/u);
});

test('drift blocks update until --force', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, installArgs(env, 'worker'));
  const skill = join(botHome, 'skills/evc-project-implementor/SKILL.md');
  writeFileSync(skill, 'edited\n');
  const before = snapshot(botHome);
  const blocked = await run(env, updateArgs('worker'));
  assert.equal(blocked.exitCode, 4);
  assert.equal(blocked.result.status, 'conflict');
  assert.equal(blocked.result.payload.code, 'DRIFT_DETECTED');
  assert.deepEqual(snapshot(botHome), before);

  const forced = await run(env, [...updateArgs('worker'), '--force']);
  assert.equal(forced.exitCode, 0);
  assert.notEqual(readText(skill), 'edited\n');
  const [bot] = forced.result.payload.bots;
  assert.ok(listFiles(bot.backup).includes('skills/evc-project-implementor/SKILL.md'));
});

test('install conflicts: already installed and customised SOUL.md', async (t) => {
  const { env } = setup(t);
  await run(env, installArgs(env, 'worker'));
  const again = await run(env, installArgs(env, 'worker'));
  assert.equal(again.exitCode, 4);
  assert.equal(again.result.payload.code, 'ALREADY_INSTALLED');

  const custom = makeBotHome(env, 'custom', { soul: '# custom\n\nHand written.\n' });
  const blocked = await run(env, installArgs(env, 'custom'));
  assert.equal(blocked.exitCode, 4);
  assert.equal(blocked.result.payload.code, 'DRIFT_DETECTED');
  assert.equal(readText(join(custom, 'SOUL.md')), '# custom\n\nHand written.\n');
  const forced = await run(env, [...installArgs(env, 'custom'), '--force']);
  assert.equal(forced.exitCode, 0);
  assert.equal(readText(join(forced.result.payload.bots[0].backup, 'SOUL.md')), '# custom\n\nHand written.\n');
});

test('a changed bot.json id is an identity mismatch', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, installArgs(env, 'worker'));
  editText(join(botHome, 'bot.json'), 'id-worker', 'id-other');
  const update = await run(env, updateArgs('worker'));
  assert.equal(update.exitCode, 4);
  assert.equal(update.result.payload.code, 'IDENTITY_MISMATCH');
  const status = await run(env, ['bots', 'status', '--name', 'worker']);
  assert.equal(status.exitCode, 0);
  assert.equal(status.result.payload.bots[0].state, 'identity-mismatch');
});

test('unknown templates, bad bot.json and missing options use the error envelope', async (t) => {
  const { env, botHome } = setup(t);
  for (const argv of [
    installArgs(env, 'worker', '--apply', { template: 'nope' }),
    ['bots', 'update', '--all', '--template', 'nope', '--apply'],
    ['bots', 'list', '--template', 'nope']
  ]) {
    const unsupported = await run(env, argv);
    assert.equal(unsupported.exitCode, 3, argv.join(' '));
    assert.equal(unsupported.result.error.code, 'CAPABILITY_UNSUPPORTED');
  }

  const args = installArgs(env, 'worker');
  const index = args.indexOf('--project-root');
  const noRoot = await run(env, [...args.slice(0, index), ...args.slice(index + 2)]);
  assert.equal(noRoot.exitCode, 2);
  assert.equal(noRoot.result.command, 'cli');

  writeFileSync(join(botHome, 'bot.json'), JSON.stringify({ id: 'id-worker' }));
  const noName = await run(env, args);
  assert.equal(noName.exitCode, 3);
  assert.equal(noName.result.error.code, 'VALIDATION_INVALID');
  assert.equal(noName.result.command, 'bots install');

  rmSync(join(botHome, 'bot.json'));
  const missing = await run(env, args);
  assert.equal(missing.exitCode, 3);
  assert.equal(missing.result.error.code, 'VALIDATION_INVALID');
});

test('a Coordinator install takes no project and reports project null', async (t) => {
  const { env, botHome } = setup(t);
  const args = ['bots', 'install', '--template', 'orca-coordinator', '--name', 'worker'];
  const before = snapshot(botHome);
  for (const [option, value] of [
    ['--project-id', 'acme'], ['--project-name', 'Acme'], ['--project-root', env.projectRoot], ['--branch', 'main'], ['--stack', 'node']
  ]) {
    const refused = await run(env, [...args, '--apply', option, value]);
    assert.equal(refused.exitCode, 2, option);
    assert.equal(refused.result.error.code, 'USAGE_INVALID');
  }
  assert.deepEqual(snapshot(botHome), before);

  const applied = await run(env, [...args, '--apply'], { tty: true });
  assert.equal(applied.exitCode, 0);
  assert.match(applied.text, /^applied\nworker \(Worker Bot\) orca-coordinator none->\d+\.\d+\.\d+ [1-9]\d* change\(s\)\n/u);
  for (const [argv, state] of [
    [['bots', 'list', '--template', 'orca-coordinator'], 'ok'], [['bots', 'status', '--name', 'worker'], 'current']
  ]) {
    const [bot] = (await run(env, argv)).result.payload.bots;
    assert.deepEqual([bot.name, bot.state, bot.project], ['worker', state, null]);
    assert.equal((await run(env, argv, { tty: true })).text, `ok\nworker (Worker Bot) ${state} -\n`);
  }
  assert.deepEqual((await run(env, ['bots', 'list', '--template', 'orca-project-bot'])).result.payload.bots, []);
});

test('a relative --project-root is refused', async (t) => {
  const { env } = setup(t);
  const args = installArgs(env, 'worker');
  args[args.indexOf('--project-root') + 1] = 'bots';
  const refused = await run(env, args);
  assert.equal(refused.exitCode, 3);
  assert.equal(refused.result.error.code, 'VALIDATION_INVALID');
});

test('a relative --template-dir resolves against the runtime cwd', async (t) => {
  const { env } = setup(t);
  const args = installArgs(env, 'worker', '--dry-run');
  args[args.indexOf('--template-dir') + 1] = 'project-bot-template';
  const values = [];
  const exitCode = await main([...args, '--home', env.homeRoot, '--state-home', env.stateRoot, '--json'], {
    packageRoot, cwd: join(packageRoot, 'tests', 'fixtures', 'bots'), env: {}, now: env.now,
    output: { isTTY: false, write: (value) => values.push(value) }
  });
  assert.equal(exitCode, 0, values.join(''));
});

test('text rendering names the backup written by a forced update', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, installArgs(env, 'worker'));
  const skill = join(botHome, 'skills', 'evc-project-implementor', 'SKILL.md');
  writeFileSync(skill, `${readText(skill)}local edit\n`);
  const forced = await run(env, [...updateArgs('worker'), '--force'], { tty: true });
  assert.equal(forced.exitCode, 0);
  const backup = /^worker backup (.+)$/mu.exec(forced.text)?.[1];
  assert.ok(backup?.startsWith(env.stateRoot), forced.text);
  assert.ok(existsSync(backup));
});

test('text list and status show why a bot could not be read', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, installArgs(env, 'worker'));
  writeFileSync(join(botHome, '.evcrate', 'bot-manifest.json'), '{broken');
  for (const action of [['status', '--all'], ['list']]) {
    const { exitCode, text } = await run(env, ['bots', ...action], { tty: true });
    assert.equal(exitCode, 0);
    assert.match(text, /^worker error \S.*$/mu);
  }
});
