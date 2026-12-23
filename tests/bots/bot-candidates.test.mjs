import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, renameSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { listInstallableBotHomes } from '../../dist/bots/bot-candidates.js';
import { installedBot, makeBotHome, makeTempHome, snapshot, writeText } from './bots-test-helpers.mjs';

const names = (env) => listInstallableBotHomes(env.homeRoot).map((bot) => bot.name);

test('free Orca bot homes are listed by name, and an installed bot is not', async (t) => {
  const { env, botHome } = await installedBot(t, 'worker');
  makeBotHome(env, 'zed', { orcaName: 'Zed Bot' });
  const boss = makeBotHome(env, 'boss', { orcaName: 'The Boss' });
  writeText(join(boss, 'skills', 'evc-orca-coordinator', 'SKILL.md'), '# Ability\n');
  const before = [snapshot(env.homeRoot), snapshot(botHome)];
  assert.deepEqual(listInstallableBotHomes(env.homeRoot), [
    { name: 'boss', orcaBotId: 'id-boss', orcaBotName: 'The Boss', hasCoordinatorAbility: true },
    { name: 'zed', orcaBotId: 'id-zed', orcaBotName: 'Zed Bot', hasCoordinatorAbility: false }
  ]);
  assert.deepEqual([snapshot(env.homeRoot), snapshot(botHome)], before);
});

test('a manifest that cannot be read still means the bot is not free', (t) => {
  const env = makeTempHome(t);
  writeText(join(makeBotHome(env, 'broken'), '.evcrate', 'bot-manifest.json'), 'not json');
  assert.deepEqual(names(env), []);
});

test('folders that are not Orca bot homes are left out', (t) => {
  const env = makeTempHome(t);
  const bots = join(env.homeRoot, '.orca', 'bots');
  makeBotHome(env, 'good');
  makeBotHome(env, 'Bad_Name');
  makeBotHome(env, 'good.bak');
  writeText(join(makeBotHome(env, 'bad-json'), 'bot.json'), '{');
  writeText(join(makeBotHome(env, 'no-id'), 'bot.json'), '{"name":"No id"}');
  mkdirSync(join(bots, 'empty'));
  writeText(join(bots, 'a-file'), '');
  assert.deepEqual(names(env), ['good']);
});

test('symlinks are not followed', (t) => {
  const env = makeTempHome(t);
  const bots = join(env.homeRoot, '.orca', 'bots');
  const outside = join(env.root, 'outside');
  renameSync(makeBotHome(env, 'moved'), outside);
  symlinkSync(outside, join(bots, 'linked'));
  const linkedInside = makeBotHome(env, 'linked-inside');
  mkdirSync(join(env.root, 'elsewhere'));
  symlinkSync(join(env.root, 'elsewhere'), join(linkedInside, '.evcrate'));
  assert.deepEqual(names(env), []);

  const other = makeTempHome(t);
  makeBotHome(other, 'good');
  renameSync(join(other.homeRoot, '.orca'), join(other.root, 'real-orca'));
  symlinkSync(join(other.root, 'real-orca'), join(other.homeRoot, '.orca'));
  assert.deepEqual(names(other), []);
});

test('a home without Orca bots gives an empty list', (t) => {
  assert.deepEqual(names(makeTempHome(t)), []);
});
