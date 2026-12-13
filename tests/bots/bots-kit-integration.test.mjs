/** End to end through the CLI against the real `bots/orca/project-bot` kit. Temp dirs only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { main } from '../../dist/index.js';
import {
  SKILL_DIR, editText, listFiles, makeBotHome, makeTempHome, readText, snapshot, snapshotProtected, writeText
} from './bots-test-helpers.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');
const kitRoot = join(packageRoot, 'bots', 'orca', 'project-bot');
const BOT = 'projector-a';
const ORCA_NAME = 'Projector A';

async function run(env, argv) {
  const values = [];
  const exitCode = await main([...argv, '--home', env.homeRoot, '--state-home', env.stateRoot, '--json'], {
    packageRoot, cwd: packageRoot, env: {}, now: env.now,
    output: { isTTY: false, write: (value) => values.push(value) }
  });
  return { exitCode, result: JSON.parse(values.join('')) };
}

const install = (env, mode, projectName = 'Acme') => [
  'bots', 'install', '--template', 'orca-project-bot', '--name', BOT, '--project-id', 'acme',
  '--project-name', projectName, '--project-root', env.projectRoot, mode
];
const skillPath = (botHome) => join(botHome, SKILL_DIR, 'SKILL.md');
const manifestOf = (botHome) => JSON.parse(readText(join(botHome, '.evcrate', 'bot-manifest.json')));
/** SOUL.md with every managed block removed: what the project owns. */
const ownedSoul = (botHome) => readText(join(botHome, 'SOUL.md'))
  .replace(/<!-- evcrate:managed:start id="[^"]+" -->[\s\S]*?<!-- evcrate:managed:end id="[^"]+" -->/gu, '<block>');
const purposeSentence = (text) => text.split(/\n{2,}/u).map((part) => part.trim())
  .find((part) => part !== '' && !part.startsWith('#'));

function setup(t) {
  const env = makeTempHome(t);
  const botHome = makeBotHome(env, BOT, { orcaName: ORCA_NAME });
  writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), '# Acme deploy\n');
  return { env, botHome };
}

test('install, status, no-op update, drift and forced repair', async (t) => {
  const { env, botHome } = setup(t);
  const before = snapshot(botHome);
  const preview = await run(env, install(env, '--dry-run'));
  assert.equal(preview.result.status, 'preview');
  assert.deepEqual(snapshot(botHome), before);

  assert.equal((await run(env, install(env, '--apply'))).exitCode, 0);
  assert.equal(manifestOf(botHome).bot.orcaBotName, ORCA_NAME);
  const [status] = (await run(env, ['bots', 'status', '--name', BOT])).result.payload.bots;
  assert.deepEqual([status.state, status.orcaBotName], ['current', ORCA_NAME]);
  const listed = (await run(env, ['bots', 'list'])).result.payload.bots;
  assert.deepEqual(listed.map((bot) => bot.name), [BOT]);

  const noop = await run(env, ['bots', 'update', '--name', BOT, '--apply']);
  assert.equal(noop.exitCode, 0);
  assert.ok(noop.result.payload.bots[0].actions.every((action) => action.op === 'unchanged'));
  assert.equal(noop.result.payload.bots[0].backup, null);

  writeFileSync(skillPath(botHome), 'local edit\n');
  const edited = snapshot(botHome);
  const blocked = await run(env, ['bots', 'update', '--name', BOT, '--apply']);
  assert.equal(blocked.exitCode, 4);
  assert.equal(blocked.result.payload.code, 'DRIFT_DETECTED');
  assert.deepEqual(snapshot(botHome), edited);

  const forced = await run(env, ['bots', 'update', '--name', BOT, '--apply', '--force']);
  assert.equal(forced.exitCode, 0);
  assert.equal(readText(skillPath(botHome)), readText(join(kitRoot, SKILL_DIR, 'SKILL.md')));
  assert.equal(readText(join(forced.result.payload.bots[0].backup, SKILL_DIR, 'SKILL.md')), 'local edit\n');
});

test('a new template version updates managed content only', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, install(env, '--apply'));
  writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), '# Acme deploy, project edited\n');
  editText(join(botHome, 'SOUL.md'), '- (owner adds project-specific practices here)', '- Run the smoke suite first.');
  const owned = ownedSoul(botHome);
  const untouched = snapshotProtected(botHome);

  const copy = join(env.root, 'kit-1.1.0');
  cpSync(kitRoot, copy, { recursive: true });
  editText(join(copy, 'template.json'), '"1.0.0"', '"1.1.0"');
  editText(join(copy, 'SOUL.template.md'), '- I never approve an owner gate.', '- I never approve any owner gate.');
  writeText(join(copy, SKILL_DIR, 'references', 'memory-protocol.md'), '# Memory protocol, version two\n');

  const updated = await run(env, ['bots', 'update', '--all', '--apply', '--template-dir', copy]);
  assert.equal(updated.exitCode, 0);
  assert.equal(updated.result.status, 'applied');
  assert.match(readText(join(botHome, 'SOUL.md')), /- I never approve any owner gate\./u);
  assert.equal(readText(join(botHome, SKILL_DIR, 'references', 'memory-protocol.md')), '# Memory protocol, version two\n');
  assert.equal(ownedSoul(botHome), owned);
  assert.equal(readText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md')), '# Acme deploy, project edited\n');
  assert.deepEqual(snapshotProtected(botHome), untouched);
  assert.equal(manifestOf(botHome).templateVersion, '1.1.0');
});

test('the real kit renders a bounded purpose sentence for the longest project name', async (t) => {
  const { env, botHome } = setup(t);
  assert.equal((await run(env, install(env, '--apply', 'N'.repeat(60)))).exitCode, 0);
  const purpose = purposeSentence(readText(join(botHome, 'SOUL.md')));
  assert.ok(purpose.includes('N'.repeat(60)));
  assert.ok(purpose.length <= 200, `${purpose.length} chars`);
  assert.ok(!purpose.includes('<!--'));
});

test('a .bak copy is listed as orphan and left alone by update --all', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, install(env, '--apply'));
  const copy = `${botHome}.bak-20261214`;
  cpSync(botHome, copy, { recursive: true });
  writeFileSync(skillPath(copy), 'old copy\n');
  const before = snapshot(copy);
  const listed = (await run(env, ['bots', 'list'])).result.payload.bots;
  assert.equal(listed.find((bot) => bot.botHome === copy).state, 'orphan');
  const updated = await run(env, ['bots', 'update', '--all', '--apply']);
  assert.equal(updated.exitCode, 0);
  assert.deepEqual(updated.result.payload.bots.map((bot) => bot.botHome), [botHome]);
  assert.deepEqual(snapshot(copy), before);
  assert.ok(listFiles(copy).length > 0);
});

test('the built CLI lists bots in a fresh process', (t) => {
  const env = makeTempHome(t);
  const child = spawnSync(process.execPath, [
    join(packageRoot, 'dist', 'cli', 'evcrate.js'), 'bots', 'list', '--json', '--home', env.homeRoot, '--state-home', env.stateRoot
  ], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout).payload.bots, []);
});
