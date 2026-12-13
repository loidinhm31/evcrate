import assert from 'node:assert/strict';
import { existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { assertWritablePath } from '../../dist/bots/bot-change-plan.js';
import { installBot, updateBots, botsStatus } from '../../dist/bots/bot-operations.js';
import { readBotManifest } from '../../dist/bots/bot-manifest.js';
import {
  SKILL_DIR, bumpTemplate, editText, installOptions, installedBot, makeBotHome, makeTempHome, orcaPlaceholder,
  readText, snapshot, throwsCode, writeText
} from './bots-test-helpers.mjs';

const dryUpdate = (env, extra = {}) => updateBots(env, { name: 'worker', apply: false, ...extra });
const ops = (result) => Object.fromEntries(result.payload.bots[0].actions.map((action) => [action.path, action.op]));

test('the write set refuses protected paths', () => {
  for (const path of ['AGENTS.md', 'CLAUDE.md', 'bot.json', 'memory/x.md', 'skills/x', 'skills/.x/a']) {
    assert.throws(() => assertWritablePath(path), throwsCode('VALIDATION_INVALID'), path);
  }
});

test('bot.json problems fail closed with nothing written (V4)', (t) => {
  const cases = [null, 'not json', '{"name":"w"}', '{"id":7,"name":"w"}', '{"id":"i"}', '{"id":"i","name":7}',
    '{"id":"i","name":""}', 'null'];
  for (const content of cases) {
    const env = makeTempHome(t);
    const botHome = makeBotHome(env, 'worker');
    if (content === null) rmSync(join(botHome, 'bot.json'));
    else writeText(join(botHome, 'bot.json'), content);
    const before = snapshot(botHome);
    assert.throws(() => installBot(env, installOptions(env, 'worker')), throwsCode('VALIDATION_INVALID'), String(content));
    assert.deepEqual(snapshot(botHome), before);
    assert.ok(!existsSync(join(env.stateRoot, 'orca-bots.json')));
  }
});

test('validates names, project inputs and the branch', (t) => {
  const env = makeTempHome(t);
  makeBotHome(env, 'worker');
  const install = (extra, name = 'worker') => () => installBot(env, installOptions(env, name, { apply: false, ...extra }));
  for (const [label, extra] of Object.entries({
    'name too long': { projectName: 'x'.repeat(61) }, 'name with newline': { projectName: 'a\nb' },
    'stack too long': { stack: 'x'.repeat(121) }, 'relative root': { projectRoot: 'acme' },
    'no .git': { projectRoot: env.homeRoot }, 'relative bot home': { botHome: 'x' }
  })) assert.throws(install(extra), throwsCode('VALIDATION_INVALID'), label);
  assert.throws(install({}, 'Bad_Name'), throwsCode('VALIDATION_INVALID'));
  writeText(join(env.projectRoot, '.git', 'HEAD'), 'a'.repeat(40));
  assert.throws(install({}), throwsCode('VALIDATION_INVALID', /--branch/u));
  assert.equal(install({ branch: 'dev' })().status, 'preview');
});

test('a symlinked bot-home ancestor is unsafe', (t) => {
  const env = makeTempHome(t);
  makeBotHome(env, 'worker');
  const alias = join(env.root, 'alias');
  symlinkSync(join(env.homeRoot, '.orca'), alias);
  assert.throws(() => installBot(env, installOptions(env, 'worker', { botHome: join(alias, 'bots', 'worker') })),
    throwsCode('PATH_UNSAFE'));
});

test('install accepts the Orca placeholder and refuses customised content unless forced (A2)', (t) => {
  const env = makeTempHome(t);
  makeBotHome(env, 'worker', { soul: `${orcaPlaceholder('worker')}\n  \n` });
  assert.equal(installBot(env, installOptions(env, 'worker', { apply: false })).status, 'preview');
  const custom = makeBotHome(env, 'custom', { soul: '# custom\n\nMy own words.\n' });
  const refused = installBot(env, installOptions(env, 'custom'));
  assert.equal(refused.status, 'conflict');
  assert.equal(refused.payload.code, 'DRIFT_DETECTED');
  assert.deepEqual(refused.payload.drift, [{ bot: 'custom', path: 'SOUL.md', kind: 'modified' }]);
  assert.equal(readText(join(custom, 'SOUL.md')), '# custom\n\nMy own words.\n');
  assert.equal(installBot(env, installOptions(env, 'custom', { force: true })).status, 'applied');
});

test('install checks tracked files, never directories (A2/A5)', (t) => {
  const env = makeTempHome(t);
  const botHome = makeBotHome(env, 'worker');
  mkdirSync(join(botHome, SKILL_DIR, 'references'), { recursive: true });
  assert.equal(installBot(env, installOptions(env, 'worker', { apply: false })).status, 'preview');
  writeText(join(botHome, SKILL_DIR, 'SKILL.md'), 'mine\n');
  const result = installBot(env, installOptions(env, 'worker'));
  assert.equal(result.payload.code, 'DRIFT_DETECTED');
  assert.equal(result.payload.drift[0].path, `${SKILL_DIR}/SKILL.md`);
});

test('a second install is refused even with force', async (t) => {
  const { env } = await installedBot(t);
  const result = installBot(env, installOptions(env, 'worker', { force: true }));
  assert.equal(result.status, 'conflict');
  assert.equal(result.payload.code, 'ALREADY_INSTALLED');
});

test('reports modified, missing, broken markers and edited blocks; force plans through', async (t) => {
  const { env, botHome } = await installedBot(t);
  writeText(join(botHome, SKILL_DIR, 'SKILL.md'), 'edited\n');
  rmSync(join(botHome, SKILL_DIR, 'references', 'a.md'));
  editText(join(botHome, 'SOUL.md'), '- I never push.', '- I push whenever.');
  const result = dryUpdate(env);
  assert.equal(result.payload.code, 'DRIFT_DETECTED');
  assert.deepEqual(result.payload.drift.map((item) => [item.path, item.kind]).sort(), [
    ['SOUL.md#never', 'modified'], [`${SKILL_DIR}/SKILL.md`, 'modified'], [`${SKILL_DIR}/references/a.md`, 'missing']
  ]);
  const forced = dryUpdate(env, { force: true });
  assert.equal(forced.status, 'preview');
  assert.deepEqual(ops(forced), {
    [`${SKILL_DIR}/SKILL.md`]: 'update', [`${SKILL_DIR}/references/a.md`]: 'create', 'SOUL.md': 'update', 'MEMORY.md': 'unchanged'
  });
  editText(join(botHome, 'SOUL.md'), '<!-- evcrate:managed:end id="never" -->', '');
  assert.ok(dryUpdate(env).payload.drift.some((item) => item.path === 'SOUL.md' && item.kind === 'markers-corrupted'));
});

test('prunes only tracked paths', async (t) => {
  const { env, botHome, operations } = await installedBot(t);
  writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), 'project skill\n');
  writeText(join(botHome, SKILL_DIR, 'notes.md'), 'untracked\n');
  bumpTemplate(env);
  const preview = dryUpdate(env);
  assert.equal(ops(preview)[`${SKILL_DIR}/references/a.md`], 'delete');
  assert.ok(!Object.keys(ops(preview)).some((path) => path.includes('acme-deploy') || path.endsWith('notes.md')));
  operations.updateBots(env, { name: 'worker', apply: true });
  assert.equal(readText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md')), 'project skill\n');
  assert.equal(readText(join(botHome, SKILL_DIR, 'notes.md')), 'untracked\n');
});

test('an untracked file in the way of a new template file is drift', async (t) => {
  const { env, botHome } = await installedBot(t);
  writeText(join(botHome, SKILL_DIR, 'references', 'b.md'), 'mine\n');
  bumpTemplate(env);
  assert.deepEqual(dryUpdate(env).payload.drift, [
    { bot: 'worker', path: `${SKILL_DIR}/references/b.md`, kind: 'modified' }
  ]);
});

test('a changed bot id is an identity mismatch until forced (A9)', async (t) => {
  const { env, botHome, operations } = await installedBot(t);
  writeText(join(botHome, 'bot.json'), '{"id":"other","name":"Renamed"}');
  assert.equal(botsStatus(env, {}).payload.bots[0].state, 'identity-mismatch');
  const result = dryUpdate(env);
  assert.equal(result.payload.code, 'IDENTITY_MISMATCH');
  operations.updateBots(env, { name: 'worker', apply: true, force: true });
  assert.deepEqual(readBotManifest(botHome).bot, { name: 'worker', orcaBotId: 'other', orcaBotName: 'Renamed' });
  assert.equal(botsStatus(env, { name: 'worker' }).payload.bots[0].state, 'current');
});

test('update all skips orphan copies and filters by template id', async (t) => {
  const { env, botHome } = await installedBot(t);
  const { cpSync } = await import('node:fs');
  cpSync(botHome, `${botHome}.bak-1`, { recursive: true });
  const all = updateBots(env, { all: true, apply: false });
  assert.deepEqual(all.payload.bots.map((bot) => bot.botHome), [botHome]);
  assert.deepEqual(updateBots(env, { all: true, templateId: 'other', apply: false }).payload.bots, []);
  assert.throws(() => updateBots(env, { apply: false }), throwsCode('VALIDATION_INVALID'));
});
