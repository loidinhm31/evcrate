/** Runs the canonical UserPromptSubmit reminder: what it injects, and that it injects once per transcript window. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const hook = fileURLToPath(new URL('../../.evcrate/source/.claude/hooks/dev-rules-reminder.cjs', import.meta.url));

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-reminder-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function remind(root, payload = {}) {
  const result = spawnSync(process.execPath, [hook], {
    cwd: root, encoding: 'utf8', input: JSON.stringify({ prompt: 'x', ...payload }),
    env: { ...process.env, HOME: root, USERPROFILE: root }
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  return result.stdout;
}

test('the reminder keeps session, paths, plan context and naming, without dead or repeated lines', (t) => {
  const output = remind(workspace(t));
  for (const heading of ['## Session', '## Rules', '## Paths', '## Plan Context', '## Naming']) assert.ok(output.includes(heading), heading);
  assert.match(output, /After two failed attempts, stop and report\./u);
  assert.doesNotMatch(output, /repeat until success|generate_catalogs|Memory usage|CPU usage|Working directory|^- User:/mu);
});

test('the reminder gives subagent advice only for when delegation is allowed', (t) => {
  const lines = remind(workspace(t)).split('\n');
  const start = lines.indexOf('- When delegation is allowed:');
  assert.notEqual(start, -1);
  const advice = lines.flatMap((line, index) => (/subagent/iu.test(line) ? [index] : []));
  assert.deepEqual(advice, [start + 1, start + 2, start + 3]);
  for (const index of advice) assert.match(lines[index], /^ {2}- /u);
  assert.ok(!lines.some((line) => line.includes('available system resources')));
});

test('the reminder is not injected again while an earlier one is in the recent transcript', (t) => {
  const root = workspace(t);
  const transcript = join(root, 'transcript.jsonl');
  const entry = (content) => `${JSON.stringify({ content })}\n`;
  writeFileSync(transcript, entry('hello'));
  const first = remind(root, { transcript_path: transcript });
  assert.notEqual(first, '');
  writeFileSync(transcript, entry(first));
  assert.equal(remind(root, { transcript_path: transcript }), '');
  writeFileSync(transcript, entry(first) + entry('later').repeat(150));
  assert.notEqual(remind(root, { transcript_path: transcript }), '');
});
