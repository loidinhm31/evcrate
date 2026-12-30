import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PERSISTED_TARGETS, canonicalBytes, publishApply, publicationStateRoot,
  resolveInvocationContext, resolvePublicationProjectContext
} from '../../dist/index.js';

const repoRoot = resolve(fileURLToPath(new URL('../..', import.meta.url)));

test('real-repo 7-target read-only smoke publish converges to temp HOME and project roots', () => {
  const root = mkdtempSync(join(tmpdir(), 'evc-smoke-'));
  try {
    const home = join(root, 'home');
    const state = join(root, 'state');
    const project = join(root, 'project');
    for (const dir of [home, state, project]) mkdirSync(dir, { recursive: true, mode: 0o700 });

    const ctx = resolveInvocationContext({
      packageRoot: repoRoot, cwd: project, home, stateHome: state, projectRoot: project, targets: PERSISTED_TARGETS
    });

    const homeResult = publishApply(ctx, {}, { scope: 'home', selectedTargets: PERSISTED_TARGETS });
    assert.equal(homeResult.phases[0].status, 'committed');
    assert.equal(homeResult.phases[0].changesMode, 'summary');
    assert.ok(canonicalBytes(homeResult).byteLength < 64 * 1024);
    const homeState = publicationStateRoot(home);
    const homeOwn = JSON.parse(readFileSync(join(homeState, 'ownership.json'), 'utf8'));
    assert.equal(homeOwn.schema_version, 4);
    assert.equal(existsSync(join(homeState, 'intent.json')), false);

    const projectResult = publishApply(ctx, {}, { scope: 'project', selectedTargets: PERSISTED_TARGETS });
    assert.equal(projectResult.phases[0].status, 'committed');
    assert.equal(projectResult.phases[0].changesMode, 'summary');
    assert.ok(canonicalBytes(projectResult).byteLength < 64 * 1024);
    const identity = resolvePublicationProjectContext(ctx).projectIdentity;
    const projectState = join(ctx.stateRoot, 'project-publication', identity);
    const projectOwn = JSON.parse(readFileSync(join(projectState, 'ownership.json'), 'utf8'));
    assert.equal(projectOwn.schema_version, 4);
    assert.equal(existsSync(join(projectState, 'intent.json')), false);

    // Repeat apply converges cleanly with zero creates/updates.
    const repeat = publishApply(ctx, {}, { scope: 'project', selectedTargets: PERSISTED_TARGETS });
    for (const summary of repeat.phases[0].summaries) {
      assert.equal(summary.counts.create, 0);
      assert.equal(summary.counts.update, 0);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
