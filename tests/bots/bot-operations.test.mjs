import assert from 'node:assert/strict';
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { botsStatus, installBot, listBots, updateBots } from '../../dist/bots/bot-operations.js';
import { readRegistry } from '../../dist/bots/bot-registry.js';
import {
  SKILL_DIR, bumpTemplate, editText, installOptions, installedBot, makeBotHome, makeTempHome, readText, snapshot,
  snapshotProtected, throwsCode, writeText
} from './bots-test-helpers.mjs';

const coordinatorKit = join(import.meta.dirname, '..', '..', 'bots', 'orca', 'coordinator');

test('install preview writes nothing', (t) => {
  const env = makeTempHome(t);
  const botHome = makeBotHome(env, 'worker');
  const before = snapshot(botHome);
  const result = installBot(env, installOptions(env, 'worker', { apply: false }));
  assert.equal(result.status, 'preview');
  assert.ok(result.payload.bots[0].actions.every((action) => action.op !== 'unchanged'));
  assert.ok(!('backup' in result.payload.bots[0]));
  assert.deepEqual(snapshot(botHome), before);
  assert.ok(!existsSync(env.stateRoot));
});

test('install refuses a missing and an unexpected project, after the template id', (t) => {
  const env = makeTempHome(t);
  const botHome = makeBotHome(env, 'worker');
  const before = snapshot(botHome);
  const install = (overrides) => () => installBot(env, installOptions(env, 'worker', overrides));
  assert.throws(install({ project: null }), throwsCode('VALIDATION_INVALID', /"orca-project-bot" needs a project/u));
  assert.throws(install({ templateId: 'nope', project: null }), throwsCode('CAPABILITY_UNSUPPORTED'));
  cpSync(coordinatorKit, join(env.packageRoot, 'bots', 'orca', 'coordinator'), { recursive: true });
  assert.throws(install({ templateId: 'orca-coordinator' }), throwsCode('VALIDATION_INVALID', /"orca-coordinator" takes no project/u));
  assert.deepEqual(snapshot(botHome), before);
});

test('install writes files, manifest and registry; list and status carry identity (A4)', async (t) => {
  const { env, botHome } = await installedBot(t);
  assert.match(readText(join(botHome, 'SOUL.md')), /## Project Identity\n- Project: Acme \(`acme`\)/u);
  assert.match(readText(join(botHome, 'MEMORY.md')), /Canonical docs live in .*acme\/docs/u);
  assert.equal(readText(join(botHome, SKILL_DIR, 'references', 'a.md')), '# Reference A\n');
  assert.deepEqual(readRegistry(env.stateRoot), [{ name: 'worker', botHome, templateId: 'orca-project-bot' }]);
  const listed = listBots(env).payload.bots[0];
  const status = botsStatus(env, {}).payload.bots[0];
  for (const bot of [listed, status]) {
    assert.equal(bot.orcaBotName, 'worker');
    assert.equal(bot.orcaBotId, 'id-worker');
    assert.equal(bot.botHome, botHome);
    assert.deepEqual(bot.project, { id: 'acme', name: 'Acme', root: env.projectRoot });
  }
  assert.deepEqual([listed.source, listed.state, listed.templateVersion], ['both', 'ok', '1.0.0']);
  assert.deepEqual([status.state, status.installedVersion, status.availableVersion, status.drift], ['current', '1.0.0', '1.0.0', []]);
  assert.deepEqual(listBots(env, { templateId: 'other' }).payload.bots, []);
});

test('status reports outdated, drifted, missing and orphan', async (t) => {
  const { env, botHome } = await installedBot(t);
  const state = () => botsStatus(env, {}).payload.bots.map((bot) => bot.state);
  bumpTemplate(env);
  assert.deepEqual(state(), ['outdated']);
  writeText(join(botHome, SKILL_DIR, 'SKILL.md'), 'edited\n');
  assert.deepEqual(state(), ['drifted']);
  cpSync(botHome, `${botHome}.old`, { recursive: true });
  assert.deepEqual(state().sort(), ['drifted', 'orphan']);
  rmSync(`${botHome}.old`, { recursive: true });
  rmSync(join(botHome, '.evcrate'), { recursive: true });
  assert.deepEqual(state(), ['missing']);
  assert.throws(() => updateBots(env, { name: 'worker', apply: false }), throwsCode('VALIDATION_INVALID', /no manifest/u));
  assert.deepEqual(updateBots(env, { all: true, apply: false }).payload.bots, []);
});

test('update propagates the new version and keeps everything the project owns', async (t) => {
  const { env, botHome } = await installedBot(t);
  const soul = join(botHome, 'SOUL.md');
  editText(soul, '(owner adds project-specific practices here)', 'Run the acme linter.');
  writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), 'project skill\n');
  const expectedSoul = readText(soul).replace('- I never push.', '- I never push or merge.');
  const protectedBefore = snapshotProtected(botHome);
  bumpTemplate(env);
  const result = updateBots(env, { name: 'worker', apply: true });
  assert.equal(result.status, 'applied');
  assert.deepEqual([result.payload.bots[0].fromVersion, result.payload.bots[0].toVersion], ['1.0.0', '1.1.0']);
  assert.equal(readText(soul), expectedSoul);
  assert.match(readText(join(botHome, SKILL_DIR, 'SKILL.md')), /version two/u);
  assert.ok(existsSync(join(botHome, SKILL_DIR, 'references', 'b.md')));
  assert.ok(!existsSync(join(botHome, SKILL_DIR, 'references', 'a.md')));
  assert.equal(readText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md')), 'project skill\n');
  assert.deepEqual(snapshotProtected(botHome), protectedBefore);
  assert.equal(botsStatus(env, {}).payload.bots[0].state, 'current');
});

test('protected files are never touched by install or forced update', (t) => {
  const env = makeTempHome(t);
  const botHome = makeBotHome(env, 'worker');
  const before = snapshotProtected(botHome);
  installBot(env, installOptions(env, 'worker'));
  writeText(join(botHome, SKILL_DIR, 'SKILL.md'), 'edited\n');
  updateBots(env, { name: 'worker', apply: true, force: true });
  assert.deepEqual(snapshotProtected(botHome), before);
});

test('an up-to-date bot is a no-op: nothing written, no backup', async (t) => {
  const { env, botHome } = await installedBot(t);
  const before = snapshot(botHome);
  const backupCount = readdirSync(join(env.stateRoot, 'bot-backups')).length;
  const result = updateBots(env, { name: 'worker', apply: true });
  assert.equal(result.status, 'applied');
  assert.equal(result.payload.bots[0].backup, null);
  assert.ok(result.payload.bots[0].actions.every((action) => action.op === 'unchanged'));
  assert.deepEqual(snapshot(botHome), before);
  assert.equal(readdirSync(join(env.stateRoot, 'bot-backups')).length, backupCount);
});

test('a conflict in one bot writes nothing for any', async (t) => {
  const { env, botHome, operations } = await installedBot(t);
  const second = makeBotHome(env, 'zed');
  operations.installBot(env, installOptions(env, 'zed'));
  writeText(join(second, SKILL_DIR, 'SKILL.md'), 'edited\n');
  bumpTemplate(env);
  const before = snapshot(botHome);
  const result = updateBots(env, { all: true, apply: true });
  assert.equal(result.status, 'conflict');
  assert.equal(result.payload.drift[0].bot, 'zed');
  assert.deepEqual(snapshot(botHome), before);
});
