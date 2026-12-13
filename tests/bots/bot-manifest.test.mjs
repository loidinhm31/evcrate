import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOT_MANIFEST_PATH, parseBotManifest, readBotManifest, serializeBotManifest
} from '../../dist/bots/bot-manifest.js';
import { join } from 'node:path';
import { installedBot, makeTempHome, throwsCode, writeText } from './bots-test-helpers.mjs';

test('round-trips an installed manifest including the Orca bot name', async (t) => {
  const { botHome } = await installedBot(t);
  const manifest = readBotManifest(botHome);
  assert.equal(manifest.bot.orcaBotName, 'worker');
  assert.match(manifest.templateHash, /^sha256:[a-f0-9]{64}$/u);
  assert.deepEqual(parseBotManifest(serializeBotManifest(manifest)), manifest);
});

test('returns null without a manifest and rejects unreadable ones', (t) => {
  const env = makeTempHome(t);
  assert.equal(readBotManifest(env.homeRoot), null);
  for (const content of ['not json', 'x'.repeat(64 * 1024 + 1), '[]']) {
    writeText(join(env.homeRoot, BOT_MANIFEST_PATH), content);
    assert.throws(() => readBotManifest(env.homeRoot), throwsCode('VALIDATION_INVALID'), content.slice(0, 8));
  }
});

test('rejects missing, unknown, unsafe and oversize fields', async (t) => {
  const { botHome } = await installedBot(t);
  const valid = readBotManifest(botHome);
  const reject = (change, label) => {
    const value = structuredClone(valid);
    change(value);
    assert.throws(() => parseBotManifest(Buffer.from(JSON.stringify(value))), (error) =>
      ['VALIDATION_INVALID', 'PATH_UNSAFE'].includes(error.code), label);
  };
  reject((value) => { delete value.bot.orcaBotName; }, 'no orcaBotName');
  reject((value) => { value.extra = 1; }, 'unknown key');
  reject((value) => { value.bot.extra = 1; }, 'unknown bot key');
  reject((value) => { value.templateHash = 'abc'; }, 'hash');
  reject((value) => { value.updatedAt = 'yesterday'; }, 'timestamp');
  for (const path of ['AGENTS.md', 'bot.json', 'memory/x.md', 'skills/x', 'skills/.x/y', 'skills/a/../../bot.json', '../x']) {
    reject((value) => { value.managedFiles[path] = { mode: 'replace', sha256: 'a'.repeat(64) }; }, path);
  }
  const big = { ...valid, project: { ...valid.project, stack: 'x'.repeat(64 * 1024) } };
  assert.throws(() => serializeBotManifest(big), throwsCode('VALIDATION_INVALID', /size/u));
});
