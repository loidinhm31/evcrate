import assert from 'node:assert/strict';
import { appendFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { writeAtomicFile } from '../../dist/filesystem/atomic.js';
import { installBot, updateBots } from '../../dist/bots/bot-operations.js';
import { MEMORY_HEADER } from '../../dist/bots/bot-memory-seed.js';
import {
  SKILL_DIR, bumpTemplate, editText, installOptions, installedBot, makeBotHome, makeTempHome, readText, snapshot,
  throwsCode, writeText
} from './bots-test-helpers.mjs';

const update = (env, hooks, extra = { name: 'worker' }) => updateBots({ ...env, hooks }, { apply: true, ...extra });
const install = (env, hooks) => installBot({ ...env, hooks }, installOptions(env, 'worker'));
const failAt = (matches, before) => (path, bytes) => {
  if (!matches(path)) return writeAtomicFile(path, bytes);
  before?.();
  throw new Error('injected');
};
const isManifest = (path) => path.endsWith('bot-manifest.json');
const backups = (env) => readdirSync(join(env.stateRoot, 'bot-backups')).sort();
const freshBot = (t) => {
  const env = makeTempHome(t);
  return { env, botHome: makeBotHome(env, 'worker') };
};

test('install records backed-up, absent and created paths', (t) => {
  const { env, botHome } = freshBot(t);
  const result = install(env);
  const directory = result.payload.bots[0].backup;
  assert.deepEqual(backups(env), ['worker-20261214T053000Z']);
  const record = JSON.parse(readText(join(directory, 'backup.json')));
  assert.equal(record.botHome, botHome);
  assert.deepEqual(record.files.map((file) => file.path), ['SOUL.md']);
  assert.ok(record.absent.includes('MEMORY.md') && record.absent.includes('.evcrate/bot-manifest.json'));
  assert.ok(record.createdDirs.includes('.evcrate') && record.createdDirs.includes(`${SKILL_DIR}/references`));
  assert.match(readText(join(directory, 'SOUL.md')), /Describe worker here/u);
});

test('a failed install rolls back files and directories, then succeeds (A5)', (t) => {
  const { env, botHome } = freshBot(t);
  const before = snapshot(botHome);
  assert.throws(() => install(env, { write: failAt(isManifest) }), /injected/u);
  assert.deepEqual(snapshot(botHome), before);
  assert.ok(!existsSync(join(botHome, 'skills')) && !existsSync(join(botHome, '.evcrate')));
  assert.ok(!existsSync(join(env.stateRoot, 'orca-bots.json')));
  assert.equal(install(env).status, 'applied');
});

test('a failed update restores every path, including pruned files (A11)', async (t) => {
  const { env, botHome } = await installedBot(t);
  bumpTemplate(env);
  const before = snapshot(botHome);
  assert.throws(() => update(env, { write: failAt(isManifest) }), /injected/u);
  assert.deepEqual(snapshot(botHome), before);
});

test('two applies in the same second get distinct backup directories (A11)', async (t) => {
  const { env } = await installedBot(t);
  bumpTemplate(env);
  update(env);
  assert.deepEqual(backups(env), ['worker-20261214T053000Z', 'worker-20261214T053000Z-2']);
});

test('an append to MEMORY.md before the write is kept (A3)', (t) => {
  for (const hook of ['afterBackup', 'beforeWrite']) {
    const { env, botHome } = freshBot(t);
    const memory = writeText(join(botHome, 'MEMORY.md'), `${MEMORY_HEADER}- 2026-01-01 old\n`);
    let appended = false;
    install(env, { [hook]: () => { if (!appended) appendFileSync(memory, '- 2026-12-14 concurrent\n'); appended = true; } });
    const text = readText(memory);
    assert.match(text, /concurrent/u, hook);
    assert.match(text, /assigned worktree/u, hook);
    assert.match(text, /old/u, hook);
  }
});

test('a changed block region or seed anchor is a CAS conflict with nothing written (A3)', async (t) => {
  const { env, botHome } = await installedBot(t);
  bumpTemplate(env);
  const before = snapshot(botHome);
  const soul = join(botHome, 'SOUL.md');
  const breakMarker = () => editText(soul, '<!-- evcrate:managed:end id="never" -->', '');
  assert.throws(() => update(env, { afterBackup: breakMarker }), throwsCode('CAS_CONFLICT'));
  assert.deepEqual({ ...snapshot(botHome), 'SOUL.md': before['SOUL.md'] }, before);
  assert.ok(!readText(soul).includes('end id="never"'));

  const fresh = freshBot(t);
  const memory = writeText(join(fresh.botHome, 'MEMORY.md'), `${MEMORY_HEADER}- 2026-01-01 old\n`);
  const untouched = snapshot(fresh.botHome);
  assert.throws(() => install(fresh.env, { afterBackup: () => editText(memory, '# Memory', '# Other') }),
    throwsCode('CAS_CONFLICT'));
  assert.deepEqual({ ...snapshot(fresh.botHome), 'MEMORY.md': untouched['MEMORY.md'] }, untouched);
});

test('project edits outside the blocks just before the SOUL write survive (A3)', async (t) => {
  const { env, botHome } = await installedBot(t);
  bumpTemplate(env);
  const soul = join(botHome, 'SOUL.md');
  update(env, { afterBackup: () => editText(soul, '(owner adds project-specific practices here)', 'late project note') });
  assert.match(readText(soul), /late project note/u);
  assert.match(readText(soul), /push or merge/u);
});

test('rollback leaves foreign writes and reports the backup (A3)', (t) => {
  const { env, botHome } = freshBot(t);
  const memory = join(botHome, 'MEMORY.md');
  const hooks = { write: failAt(isManifest, () => appendFileSync(memory, '- 2026-12-14 agent wrote this\n')) };
  const unrestored = throwsCode('ROLLBACK_FAILED', /MEMORY\.md \(backup: .*bot-backups/u);
  assert.throws(() => install(env, hooks), (error) => unrestored(error) && error.cause?.message === 'injected');
  assert.match(readText(memory), /agent wrote this/u);
  assert.ok(!existsSync(join(botHome, 'skills')));
});

test('a failure on the second bot restores both', async (t) => {
  const { env, botHome, operations } = await installedBot(t);
  const second = makeBotHome(env, 'zed');
  operations.installBot(env, installOptions(env, 'zed'));
  bumpTemplate(env);
  const before = [snapshot(botHome), snapshot(second)];
  const registry = readText(join(env.stateRoot, 'orca-bots.json'));
  const hooks = { write: failAt((path) => isManifest(path) && path.startsWith(second)) };
  assert.throws(() => update(env, hooks, { all: true }), /injected/u);
  assert.deepEqual([snapshot(botHome), snapshot(second)], before);
  assert.equal(readText(join(env.stateRoot, 'orca-bots.json')), registry);
});
