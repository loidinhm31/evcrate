import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PUBLICATION_BINDING_ORDER, hashFile, resolveCurrentPublicationBuild,
  resolveInvocationContext, verifyBuild
} from '../../dist/index.js';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]$/u, '');
function realRepoBuild(targets = []) {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-parity-session-'));
  const home = join(root, 'home');
  mkdirSync(home);
  const context = resolveInvocationContext({
    packageRoot, cwd: packageRoot, home, targets
  });
  return { root, context, build: resolveCurrentPublicationBuild(context) };
}

test('all-target schema-3 build resolves with explicit publication policy parity', () => {
  const fixture = realRepoBuild();
  try {
    const { build } = fixture;
    assert.deepEqual(build.selectedManifests.map(({ name }) => name), [
      'antigravity', 'claude', 'codex', 'copilot', 'omp', 'pi', 'vscode'
    ]);
    assert.equal(build.manifest.validation.complete, true);
    assert.equal(build.manifest.source_hashes['AGENTS.md'],
      hashFile(join(fixture.context.packageRoot, '.evcrate', 'source', '.claude', 'AGENTS.md')));
    assert.deepEqual(build.manifest.home_policy.omp.publication_rules, ['omp-agent-prefix']);
    assert.deepEqual(build.manifest.home_policy.codex.publication_rules, ['codex-home-path-rewrite']);
    assert.deepEqual(build.manifest.home_policy.claude.publication_rules, ['claude-home-path-rewrite', 'claude-skill-root-exclusion']);
    assert.deepEqual([...PUBLICATION_BINDING_ORDER], [
      '.agents/skills', '.codex', '.pi', '.gemini/config', '.omp', '.claude', '.copilot', '.evcrate-vscode'
    ]);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('build verification rejects a stale source hash before publication planning', () => {
  const fixture = realRepoBuild(['claude']);
  try {
    const { build } = fixture;
    const stale = { ...build.manifest.source_hashes, 'AGENTS.md': '0'.repeat(64) };
    assert.throws(() => verifyBuild({
      manifestPath: build.manifestPath,
      manifest: build.manifest,
      outputRoots: build.outputPaths,
      sourceHashes: stale,
      adapterHashes: build.manifest.adapter_hashes
    }));
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});
