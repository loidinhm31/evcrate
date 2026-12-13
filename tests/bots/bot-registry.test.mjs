import assert from 'node:assert/strict';
import { cpSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  discoverBots, readRegistry, resolveBotByName, upsertRegistryEntries
} from '../../dist/bots/bot-registry.js';
import { installedBot, makeBotHome, throwsCode, writeText } from './bots-test-helpers.mjs';

const entry = (name, botHome) => ({ name, botHome, templateId: 'orca-project-bot' });

test('upsert keeps entries sorted and replaces by bot home', async (t) => {
  const { env, botHome } = await installedBot(t);
  upsertRegistryEntries(env.stateRoot, [entry('alpha', '/srv/alpha')]);
  upsertRegistryEntries(env.stateRoot, [entry('worker', botHome)]);
  assert.deepEqual(readRegistry(env.stateRoot).map((item) => item.name), ['alpha', 'worker']);
});

test('rejects a malformed registry', async (t) => {
  const { env } = await installedBot(t);
  for (const content of ['nope', '{"schemaVersion":2,"bots":[]}', '{"schemaVersion":1,"bots":[{"name":"a","botHome":"rel","templateId":"x"}]}']) {
    writeText(join(env.stateRoot, 'orca-bots.json'), content);
    assert.throws(() => discoverBots(env), throwsCode('VALIDATION_INVALID'), content);
  }
});

test('unions registry and scan with sources, states and realpath dedupe', async (t) => {
  const { env, botHome } = await installedBot(t);
  const scanned = join(env.homeRoot, '.orca', 'bots', 'scanned');
  const gone = makeBotHome(env, 'gone');
  const copy = `${botHome}.bak-1`;
  cpSync(botHome, copy, { recursive: true });
  cpSync(botHome, scanned, { recursive: true });
  symlinkSync(botHome, join(env.homeRoot, '.orca', 'bots', 'linked'));
  upsertRegistryEntries(env.stateRoot, [entry('gone', gone)]);
  writeText(join(env.stateRoot, 'orca-bots.json'), JSON.stringify({
    schemaVersion: 1, bots: [entry('gone', gone), entry('worker', `${env.homeRoot}/.orca/bots/./worker`)]
  }));
  const bots = discoverBots(env);
  const view = bots.map((bot) => [bot.botHome.split('/').at(-1), bot.source, bot.state]).sort();
  assert.deepEqual(view, [
    ['gone', 'registry', 'missing'], ['scanned', 'scan', 'orphan'],
    ['worker', 'both', 'ok'], ['worker.bak-1', 'scan', 'orphan']
  ]);
  assert.equal(resolveBotByName(bots, 'worker').botHome.split('/').at(-1), 'worker');
});

test('never resolves an orphan copy by name (A9)', async (t) => {
  const { env, botHome } = await installedBot(t);
  cpSync(botHome, `${botHome}.bak-x`, { recursive: true });
  rmSync(botHome, { recursive: true });
  rmSync(join(env.stateRoot, 'orca-bots.json'));
  const bots = discoverBots(env);
  assert.throws(() => resolveBotByName(bots, 'worker'), throwsCode('VALIDATION_INVALID', /orphan/u));
  assert.throws(() => resolveBotByName(bots, 'nobody'), throwsCode('VALIDATION_INVALID', /unknown/u));
});

test('refuses an ambiguous name', () => {
  const bot = (botHome) => ({ name: 'a', botHome, state: 'ok' });
  assert.throws(() => resolveBotByName([bot('/x/a'), bot('/y/a')], 'a'), throwsCode('VALIDATION_INVALID', /more than one/u));
});
