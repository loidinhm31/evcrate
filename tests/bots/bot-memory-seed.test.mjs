import assert from 'node:assert/strict';
import test from 'node:test';
import { MEMORY_HEADER, memoryHeader, parseMemorySeed, planSeedAppend } from '../../dist/bots/bot-memory-seed.js';
import { throwsCode } from './bots-test-helpers.mjs';

const seeds = parseMemorySeed('# prose\n- ordinary line\n- [seed:a] First fact.\n- [seed:b] Docs in {{project.root}}/docs/.\n');
const values = { 'project.root': '/srv/acme', 'bot.name': 'b', 'project.id': 'p', 'project.name': 'n', 'project.defaultBranch': 'm', 'project.stack': 's' };
const plan = (memoryText, applied = []) => planSeedAppend({ memoryText, seeds, applied, values, localDate: '2026-12-14' });

test('parses only seed lines and rejects malformed or duplicate ones', () => {
  assert.deepEqual(seeds.map((seed) => seed.id), ['a', 'b']);
  assert.throws(() => parseMemorySeed('- [seed:A] x'), throwsCode('VALIDATION_INVALID'));
  assert.throws(() => parseMemorySeed('- [seed:a] x\n- [seed:a] y'), throwsCode('VALIDATION_INVALID'));
});

test('creates the Orca header when MEMORY.md is missing', () => {
  const result = plan(null);
  assert.equal(result.nextText,
    `${MEMORY_HEADER}- 2026-12-14 First fact.\n- 2026-12-14 Docs in /srv/acme/docs/.\n`);
  assert.deepEqual(result.newlyApplied, ['a', 'b']);
});

test('inserts newest first after the header and never rewrites lines', () => {
  const existing = `${MEMORY_HEADER}- 2026-01-01 older\n- 2025-01-01 oldest\n`;
  const { nextText } = plan(existing);
  assert.equal(nextText, existing.replace('- 2026-01-01 older', '- 2026-12-14 First fact.\n- 2026-12-14 Docs in /srv/acme/docs/.\n- 2026-01-01 older'));
  assert.equal(memoryHeader(nextText), memoryHeader(existing));
});

test('appends when there is no bullet and no final newline', () => {
  assert.ok(plan('# Memory\nno newline').nextText.startsWith('# Memory\nno newline\n- 2026-12-14 First fact.\n'));
});

test('is idempotent and never re-adds a retired line', () => {
  const first = plan(null);
  assert.equal(plan(first.nextText, ['a', 'b']).nextText, null);
  const retired = plan(MEMORY_HEADER, ['a', 'b']);
  assert.equal(retired.nextText, null);
  assert.deepEqual(retired.newlyApplied, []);
});

test('records already-present text as applied without writing it', () => {
  const result = plan(`${MEMORY_HEADER}- 2020-01-01 First fact.\n`);
  assert.deepEqual(result.skipped, ['a']);
  assert.deepEqual(result.newlyApplied, ['b']);
  assert.equal(result.nextText.match(/First fact/gu).length, 1);
});

test('enforces the 200-line cap', () => {
  const lines = (count) => `${'- 2020-01-01 x\n'.repeat(count)}`;
  assert.equal(plan(lines(198)).nextText.trimEnd().split('\n').length, 200);
  assert.throws(() => plan(lines(199)), throwsCode('VALIDATION_INVALID', /200-line cap/u));
});
