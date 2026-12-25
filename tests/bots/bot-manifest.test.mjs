import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOT_MANIFEST_PATH, parseBotManifest, readBotManifest, serializeBotManifest
} from '../../dist/bots/bot-manifest.js';
import { join } from 'node:path';
import { installedBot, makeTempHome, readText, throwsCode, writeText } from './bots-test-helpers.mjs';

test('round-trips an installed manifest including the Orca bot name', async (t) => {
  const { botHome } = await installedBot(t);
  const manifest = readBotManifest(botHome);
  assert.equal(manifest.bot.orcaBotName, 'worker');
  assert.match(manifest.templateHash, /^sha256:[a-f0-9]{64}$/u);
  assert.deepEqual(parseBotManifest(serializeBotManifest(manifest)), manifest);
});

test('a project-bot manifest keeps its exact bytes', async (t) => {
  const { env, botHome } = await installedBot(t);
  // The root is replaced as JSON writes it, which escapes the separators of Windows.
  const text = readText(join(botHome, BOT_MANIFEST_PATH))
    .replaceAll(JSON.stringify(env.projectRoot).slice(1, -1), '/srv/acme');
  assert.equal(
    text,
    '{"appliedMemorySeedIds":["handoff-worktree-only","canonical-docs-pointer"],'
    + '"bot":{"name":"worker","orcaBotId":"id-worker","orcaBotName":"worker"},'
    + '"installedAt":"2026-12-14T05:30:00.000Z",'
    + '"managedFiles":{"SOUL.md":{"blocks":{"how-i-work":"9dbc53db5b891442175fbad2ebaedf8b33459a325e3625f4e77adc6af5de5d67","never":"8770c2216491d848febbc8e9a469187d30e7b171c80872bf673dad4f2c0b1336"},"mode":"managed-blocks"},'
    + '"skills/evc-project-implementor/SKILL.md":{"mode":"replace","sha256":"77a7b185c76a03ec16ecf0178c7b826806db77b63bb33bf6b2668a09cf2624c3"},'
    + '"skills/evc-project-implementor/references/a.md":{"mode":"replace","sha256":"4f375647849991f6dccfa6c7d556861120ae873c1a253702ac810aa232b72c9b"}},'
    + '"project":{"defaultBranch":"main","docsPointers":["docs/","AGENTS.md"],"id":"acme","name":"Acme","root":"/srv/acme","stack":"not specified"},'
    + '"schemaVersion":1,"templateHash":"sha256:598310eb264d8bb93a8f992c7841a0c09a44bfb16d7d6ebe9fd6016e4b1addb8","templateId":"orca-project-bot","templateVersion":"1.0.0","updatedAt":"2026-12-14T05:30:00.000Z"}\n'
  );
});

test('a manifest without a project round-trips, a partial project is still rejected', async (t) => {
  const { botHome } = await installedBot(t);
  const valid = readBotManifest(botHome);
  const bytes = serializeBotManifest({ ...valid, project: null });
  assert.match(Buffer.from(bytes).toString('utf8'), /"project":null/u);
  assert.equal(parseBotManifest(bytes).project, null);
  assert.deepEqual(serializeBotManifest(parseBotManifest(bytes)), bytes);

  const reject = (project, label) => assert.throws(
    () => parseBotManifest(Buffer.from(JSON.stringify({ ...valid, project }))), throwsCode('VALIDATION_INVALID'), label
  );
  for (const key of Object.keys(valid.project)) reject({ ...valid.project, [key]: undefined }, `no project.${key}`);
  for (const value of [undefined, {}, { id: 'acme' }, [], '', false, 0]) reject(value, `project ${JSON.stringify(value)}`);
  reject({ ...valid.project, extra: 1 }, 'unknown project key');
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
