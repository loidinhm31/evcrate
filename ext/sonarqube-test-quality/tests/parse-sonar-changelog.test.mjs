import { afterEach, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSonarChangelog } from '../scripts/parse-sonar-changelog.mjs';

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(packageRoot, 'scripts', 'parse-sonar-changelog.mjs');

describe('Sonar issue changelog parsing', () => {
  let tempRoot;

  beforeEach(() => { tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sonar-changelog-')); });
  afterEach(() => { fs.rmSync(tempRoot, { recursive: true, force: true }); });

  test('accepts either optional value independently and preserves all supplied fields', () => {
    const payload = { changelog: [{ creationDate: '2026-10-15T00:00:00+0000', user: 'owner', diffs: [
      { key: 'resolution', newValue: 'FIXED', extension: 'retained' },
      { key: 'status', oldValue: 'OPEN' },
      { key: 'issueStatus' },
    ] }] };
    const result = parseSonarChangelog(JSON.stringify(payload));
    const [newOnly, oldOnly, neither] = result.changelog[0].diffs;

    assert.equal(result.entryCount, 1);
    assert.equal(result.diffCount, 3);
    assert.deepEqual(result.changelog[0].metadata, { creationDate: payload.changelog[0].creationDate, user: 'owner' });
    assert.deepEqual(newOnly.fields, payload.changelog[0].diffs[0]);
    assert.deepEqual(newOnly.fieldPresence, { oldValue: false, newValue: true });
    assert.deepEqual(oldOnly.fieldPresence, { oldValue: true, newValue: false });
    assert.deepEqual(neither.fieldPresence, { oldValue: false, newValue: false });
  });

  test('distinguishes explicit null and empty values from omitted fields', () => {
    const result = parseSonarChangelog(JSON.stringify({ changelog: [{ diffs: [
      { key: 'status', oldValue: null, newValue: '' },
    ] }] }));
    const [diff] = result.changelog[0].diffs;

    assert.deepEqual(diff.fieldPresence, { oldValue: true, newValue: true });
    assert.equal(diff.fields.oldValue, null);
    assert.equal(diff.fields.newValue, '');
  });

  test('accepts a successful empty changelog without claiming more than the response states', () => {
    assert.deepEqual(parseSonarChangelog('{"changelog":[]}'), { entryCount: 0, diffCount: 0, changelog: [] });
  });

  test('rejects malformed JSON, API errors, and unsupported changelog structures', () => {
    for (const input of [
      'not-json', '[]', '{}', '{"errors":[{"msg":"unavailable"}]}', '{"errors":{}}',
      '{"changelog":[null]}', '{"changelog":[{}]}', '{"changelog":[{"diffs":[null]}]}',
      '{"changelog":[{"diffs":[{}]}]}',
    ]) assert.throws(() => parseSonarChangelog(input));
  });

  test('CLI reads stdin and writes JSON only to stdout without creating files', () => {
    const input = JSON.stringify({ changelog: [{ diffs: [{ key: 'resolution', newValue: 'FIXED' }] }] });
    const result = spawnSync(process.execPath, [script], { cwd: tempRoot, input, encoding: 'utf8' });

    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    assert.equal(JSON.parse(result.stdout).changelog[0].diffs[0].fields.newValue, 'FIXED');
    assert.deepEqual(fs.readdirSync(tempRoot), []);
  });

  test('CLI rejects malformed input without writing output', () => {
    const result = spawnSync(process.execPath, [script], { cwd: tempRoot, input: '{', encoding: 'utf8' });

    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Invalid JSON input/);
    assert.deepEqual(fs.readdirSync(tempRoot), []);
  });
});