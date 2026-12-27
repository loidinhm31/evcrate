/** Update and status must not lose owner text or project files, and one bad bot must not hide the others. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { botsStatus, installBot, listBots, updateBots } from '../../dist/bots/bot-operations.js';
import {
  SKILL_DIR, bumpTemplate, editText, installOptions, installedBot, makeBotHome, readText, throwsCode, writeText
} from './bots-test-helpers.mjs';

const OWNER = 'Run the acme linter.';
const marker = (edge, id) => `<!-- evcrate:managed:${edge} id="${id}" -->`;
const block = (id, body) => `${marker('start', id)}\n${body}\n${marker('end', id)}\n`;
const HOW = block('how-i-work', '## How I work\n- I write only in the assigned worktree.');
const NEVER = block('never', '## Never\n- I never push.');
const ESCALATE = block('escalate', '## Escalate\n- I ask the coordinator.');

async function ownedBot(t) {
  const bot = await installedBot(t);
  const soul = join(bot.botHome, 'SOUL.md');
  editText(soul, '(owner adds project-specific practices here)', OWNER);
  return { ...bot, soul };
}

/** Version 1.1.0 of the kit with a different list of managed blocks. */
function setBlocks(env, ids, blocks) {
  const definition = join(env.templateRoot, 'template.json');
  editText(definition, '"1.0.0"', '"1.1.0"');
  editText(definition, '["how-i-work", "never"]', JSON.stringify(ids));
  const soul = join(env.templateRoot, 'SOUL.template.md');
  const head = readText(soul).split(marker('start', 'how-i-work'))[0];
  writeText(soul, head + blocks.join('\n'));
}

function assertSettled(env) {
  const status = botsStatus(env, {}).payload.bots[0];
  assert.deepEqual([status.state, status.drift], ['current', []]);
  const again = updateBots(env, { name: 'worker', apply: true }).payload.bots[0];
  assert.ok(again.actions.every((action) => action.op === 'unchanged'));
}

test('adding, removing and moving blocks keeps the owner text', async (t) => {
  const { env, soul } = await ownedBot(t);
  const before = readText(soul);
  setBlocks(env, ['escalate', 'how-i-work'], [ESCALATE, HOW]);
  assert.deepEqual(botsStatus(env, {}).payload.bots[0].drift, []);
  assert.equal(updateBots(env, { name: 'worker', apply: true }).status, 'applied');
  assert.equal(readText(soul), `${before.replace(NEVER, '')}\n${ESCALATE}`);
  assertSettled(env);
});

test('reordering blocks in the template is not corruption and leaves SOUL.md alone', async (t) => {
  const { env, soul } = await ownedBot(t);
  const before = readText(soul);
  setBlocks(env, ['never', 'how-i-work'], [NEVER, HOW]);
  assert.equal(updateBots(env, { name: 'worker', apply: true }).status, 'applied');
  assert.equal(readText(soul), before);
  assertSettled(env);
});

const damage = {
  'a deleted end marker': (text) => text.replace(`${marker('end', 'never')}\n`, ''),
  'CRLF line endings': (text) => text.replaceAll('\n', '\r\n')
};
for (const [label, apply] of Object.entries(damage)) {
  test(`--force does not rewrite a SOUL.md with ${label}`, async (t) => {
    const { env, soul } = await ownedBot(t);
    writeText(soul, apply(readText(soul)));
    const before = readText(soul);
    for (const selection of [{ name: 'worker' }, { all: true }]) {
      const result = updateBots(env, { ...selection, apply: true, force: true });
      assert.equal(result.status, 'conflict');
      assert.equal(result.payload.code, 'DRIFT_DETECTED');
      assert.deepEqual(result.payload.drift.map((item) => [item.path, item.kind]), [['SOUL.md', 'markers-corrupted']]);
      assert.equal(readText(soul), before);
    }
    rmSync(soul);
    assert.equal(updateBots(env, { name: 'worker', apply: true, force: true }).status, 'applied');
    assert.match(readText(soul), /## Project Identity/u);
  });
}

test('a manifest entry cannot make update delete a project skill', async (t) => {
  const { env, botHome } = await installedBot(t);
  const skill = writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), 'project skill\n');
  const path = join(botHome, '.evcrate', 'bot-manifest.json');
  const manifest = JSON.parse(readText(path));
  manifest.managedFiles['skills/acme-deploy/SKILL.md'] = manifest.managedFiles[`${SKILL_DIR}/SKILL.md`];
  writeText(path, JSON.stringify(manifest));
  const result = updateBots(env, { name: 'worker', apply: true, force: true });
  assert.equal(result.status, 'applied');
  assert.ok(result.payload.bots[0].actions.every((action) => action.op !== 'delete'));
  assert.ok(existsSync(skill));
});

test('one unreadable bot does not fail status for the others', async (t) => {
  const { env, operations } = await installedBot(t);
  const broken = makeBotHome(env, 'zed');
  operations.installBot(env, installOptions(env, 'zed'));
  rmSync(join(broken, 'SOUL.md'));
  symlinkSync(join(env.root, 'elsewhere.md'), join(broken, 'SOUL.md'));
  const [worker, zed] = botsStatus(env, {}).payload.bots;
  assert.deepEqual([worker.state, 'error' in worker], ['current', false]);
  assert.equal(zed.state, 'drifted');
  assert.match(zed.error, /SOUL\.md/u);
});

test('a bot with an unreadable manifest is reported with the reason', async (t) => {
  const { env, botHome } = await installedBot(t);
  writeText(join(botHome, '.evcrate', 'bot-manifest.json'), '{ not json');
  for (const bot of [listBots(env).payload.bots[0], botsStatus(env, {}).payload.bots[0]]) {
    assert.equal(bot.state, 'missing');
    assert.match(bot.error, /manifest|JSON/iu);
  }
});

test('a manifest error without a detail still has a reason and names the bot', async (t) => {
  const { env, botHome } = await installedBot(t);
  const path = join(botHome, '.evcrate', 'bot-manifest.json');
  writeText(path, JSON.stringify({ ...JSON.parse(readText(path)), extra: true }));
  for (const bot of [listBots(env).payload.bots[0], botsStatus(env, {}).payload.bots[0]]) {
    assert.equal(bot.state, 'missing');
    assert.match(bot.error, /VALIDATION_INVALID/u);
  }
  assert.throws(() => updateBots(env, { all: true, apply: false }), throwsCode('VALIDATION_INVALID', /bot "worker"/u));
});

test('a failed file inspection is never reported as current', {
  skip: process.platform === 'win32'
    && 'skipped on Windows: no mkfifo there, and what the mkfifo of Git makes does not fail the inspection'
}, async (t) => {
  const { env, botHome } = await installedBot(t);
  const skill = join(botHome, SKILL_DIR, 'SKILL.md');
  rmSync(skill);
  execFileSync('mkfifo', [skill]);
  const bot = botsStatus(env, {}).payload.bots[0];
  assert.equal(bot.state, 'drifted');
  assert.equal(typeof bot.error, 'string');
});

test('a marker quoted in the owner notes is not corruption', async (t) => {
  const { env, soul } = await ownedBot(t);
  const note = `Keep the \`${marker('start', 'never')}\` line intact.`;
  editText(soul, OWNER, note);
  assert.deepEqual(botsStatus(env, {}).payload.bots[0].drift, []);
  bumpTemplate(env);
  assert.equal(updateBots(env, { name: 'worker', apply: true }).status, 'applied');
  assert.ok(readText(soul).includes(note));
  assert.match(readText(soul), /I never push or merge/u);
});
