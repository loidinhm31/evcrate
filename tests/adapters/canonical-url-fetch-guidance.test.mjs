// Regression guard for canonical URL-fetch guidance.
// Hosts without a direct fetch tool (e.g. fetching exposed only as a subagent) made models
// call a guessed tool name ("No such tool available: web-fetch"). Canonical sources must use
// the adapter-transformed name `WebFetch` and always carry a host-neutral fallback.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const CANONICAL_ROOT = '.evcrate/source/.claude';
const HOST_FETCH_TOOL_PATTERN = /\bweb_fetch\b|\bweb-fetch\b/i;
const WEBFETCH_PATTERN = /\bwebfetch\b/i;
const HOST_NEUTRAL_FALLBACK_PHRASE = 'subagent that can read web pages';
// Canonical instruction locations projected to every target.
const SCANNED_DIRS = ['commands', 'skills', 'workflows', 'agents', 'output-styles'].map((dir) => `${CANONICAL_ROOT}/${dir}`);
const SCANNED_FILES = [`${CANONICAL_ROOT}/AGENTS.md`];
// Reference-only files that mention WebFetch without instructing a fetch.
const WEBFETCH_ALLOWLIST = [
  `${CANONICAL_ROOT}/skills/claude-code/references/hooks-comprehensive.md`,
  `${CANONICAL_ROOT}/skills/docs-seeker/references/errors.md`,
];

function collectCanonicalMarkdownFiles() {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) walk(fullPath);
      else if (entry.isFile() && entry.name.endsWith('.md')) files.push(fullPath);
    }
  };
  for (const dir of SCANNED_DIRS) {
    const fullDir = join(repositoryRoot, dir);
    if (existsSync(fullDir)) walk(fullDir);
  }
  for (const file of SCANNED_FILES) {
    const fullPath = join(repositoryRoot, file);
    if (existsSync(fullPath)) files.push(fullPath);
  }
  return files.sort();
}

function toRepoRelative(filePath) {
  return relative(repositoryRoot, filePath).split(sep).join('/');
}

// Agent frontmatter `tools:` lists declare capabilities, not instructions; check bodies only.
function instructionText(relPath, content) {
  if (!relPath.startsWith(`${CANONICAL_ROOT}/agents/`)) return content;
  const match = /^---\r?\n[\s\S]*?\r?\n---\r?\n/u.exec(content);
  return match ? content.slice(match[0].length) : content;
}

test('canonical sources never name a host-specific fetch tool', () => {
  const files = collectCanonicalMarkdownFiles();
  assert.ok(files.length > 0, 'Expected canonical markdown files to scan');

  const offenders = [];
  for (const filePath of files) {
    const relPath = toRepoRelative(filePath);
    const lines = readFileSync(filePath, 'utf8').split(/\r?\n/u);
    lines.forEach((line, index) => {
      if (HOST_FETCH_TOOL_PATTERN.test(line)) offenders.push(`${relPath}:${index + 1}`);
    });
  }

  assert.deepEqual(offenders, [], `Host-specific fetch tool references found:\n${offenders.join('\n')}`);
});

test('WebFetch instructions carry a host-neutral fallback', () => {
  for (const allowlisted of WEBFETCH_ALLOWLIST) {
    const fullPath = join(repositoryRoot, allowlisted);
    assert.ok(existsSync(fullPath), `Allowlisted reference file missing (stale allowlist): ${allowlisted}`);
    assert.match(readFileSync(fullPath, 'utf8'), WEBFETCH_PATTERN, `Allowlisted file no longer mentions WebFetch (stale allowlist): ${allowlisted}`);
  }

  const allowlistSet = new Set(WEBFETCH_ALLOWLIST);
  const checkedFiles = [];
  const missingFallback = [];
  for (const filePath of collectCanonicalMarkdownFiles()) {
    const relPath = toRepoRelative(filePath);
    if (allowlistSet.has(relPath)) continue;
    const content = instructionText(relPath, readFileSync(filePath, 'utf8'));
    if (!WEBFETCH_PATTERN.test(content)) continue;
    checkedFiles.push(relPath);
    if (!content.includes(HOST_NEUTRAL_FALLBACK_PHRASE)) missingFallback.push(relPath);
  }

  assert.ok(checkedFiles.length > 0, 'Expected at least one non-allowlisted canonical file mentioning WebFetch');
  assert.deepEqual(
    missingFallback,
    [],
    `Files mentioning WebFetch without host-neutral fallback (${HOST_NEUTRAL_FALLBACK_PHRASE}):\n${missingFallback.join('\n')}`,
  );
});
