import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const hook = fileURLToPath(new URL('../../.evcrate/source/.claude/hooks/dev-rules-reminder.cjs', import.meta.url));

test('delegation preflight remains visible when the general reminder is throttled', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-orchestration-reminder-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const transcript = join(root, 'transcript.jsonl');
  const throttleMarker = '[IMPORTANT] Consider Modularization';
  writeFileSync(transcript, JSON.stringify({ text: throttleMarker }) + '\n');
  for (const [input, throttled] of [[{}, false], [{ transcript_path: transcript }, true]]) {
    const result = spawnSync(process.execPath, [hook], {
      cwd: root,
      env: { ...process.env, HOME: root, USERPROFILE: root },
      input: JSON.stringify(input), encoding: 'utf8', timeout: 5_000,
    });
    assert.equal(result.status, 0, String(result.error ?? result.stderr));
    assert.match(result.stdout, /Before delegating, read the active installed orchestration protocol/u);
    assert.match(result.stdout, /do not delegate through any backend/u);
    assert.match(result.stdout, /Ordinary inline work can continue/u);
    assert.equal(result.stdout.includes(throttleMarker), !throttled);
  }
});
