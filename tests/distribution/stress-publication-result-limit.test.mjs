import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  MAX_BUILD_MANIFEST_BYTES,
  MAX_PUBLICATION_CHANGES,
  MAX_PUBLICATION_RESULT_BYTES,
  PERSISTED_TARGETS,
  canonicalBytes,
  publishApply,
  resolveInvocationContext,
  resolvePublicationProjectContext,
  runLocalBuild
} from '../../dist/index.js';
import { prepareFixtureWorkspace } from './parity-verification-helpers.mjs';

function recordTiming(phase, startMs) {
  const logPath = process.env.EVCRATE_STRESS_TIMING_LOG;
  if (!logPath) return;
  const entry = { phase, durationMs: Math.round((performance.now() - startMs) * 100) / 100, ts: new Date().toISOString() };
  appendFileSync(logPath, `${JSON.stringify(entry)}\n`, 'utf8');
}

function listFilesRelative(root, prefix = '') {
  if (!existsSync(root)) return [];
  const results = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = join(root, entry.name);
    if (entry.isDirectory()) results.push(...listFilesRelative(full, rel));
    else if (entry.isFile()) results.push(rel);
  }
  return results;
}

test('project apply rejects --changes=full exceeding 2 MiB and validates direct temp path length', async () => {
  const root = mkdtempSync(join(tmpdir(), 'evc-str-'));
  const fixturePackage = join(root, 'package');
  const home = join(root, 'home');
  const projectSummary = join(root, 'project-summary');
  const projectFull = join(root, 'project-full');
  mkdirSync(home, { recursive: true });
  mkdirSync(projectSummary, { recursive: true });
  mkdirSync(projectFull, { recursive: true });
  try {
    let t0 = performance.now();
    prepareFixtureWorkspace(fixturePackage);
    recordTiming('setup_copy', t0);

    const sourceRoot = join(fixturePackage, '.evcrate', 'source');
    const existingOmpFiles = listFilesRelative(join(sourceRoot, '.omp'));
    const existingCount = existingOmpFiles.length;
    const targetBytes = MAX_PUBLICATION_RESULT_BYTES + 4096;
    const perEntryApprox = 145 + 46 + 40;
    const syntheticCount = Math.min(
      MAX_PUBLICATION_CHANGES - existingCount - 10,
      Math.ceil(targetBytes / perEntryApprox) + 100
    );
    const suffix = 'x'.repeat(40);
    const longestFileName = `budget-${String(syntheticCount - 1).padStart(5, '0')}-${suffix}.md`;
    // Target Phase 3 direct atomic temp path format (.evcrate-tmp-<pid>-<16hex>.tmp) stays under Windows MAX_PATH.
    const worstCaseDirectTempPath = join(
      projectFull,
      '.evcrate-vscode',
      'evcrate',
      'workflows',
      'helpers',
      `.evcrate-tmp-${process.pid}-${'f'.repeat(16)}.tmp`
    );
    assert.ok(
      worstCaseDirectTempPath.length < 260,
      `direct temp path exceeded Windows MAX_PATH (260): ${worstCaseDirectTempPath.length} (${worstCaseDirectTempPath})`
    );
    assert.ok(longestFileName.length < 120);

    t0 = performance.now();
    const syntheticWorkflowRoot = join(sourceRoot, '.claude', 'workflows', 'helpers');
    mkdirSync(syntheticWorkflowRoot, { recursive: true });
    for (let index = 0; index < syntheticCount; index += 1) {
      writeFileSync(
        join(syntheticWorkflowRoot, `budget-${String(index).padStart(5, '0')}-${suffix}.md`),
        '# budget\n',
        { mode: 0o644 }
      );
    }
    recordTiming('synthetic_create', t0);

    t0 = performance.now();
    const build = await runLocalBuild(fixturePackage, PERSISTED_TARGETS);
    recordTiming('local_build', t0);
    const manifestBytes = lstatSync(join(fixturePackage, '.evcrate', 'build-manifest.json')).size;
    assert.ok(manifestBytes < MAX_BUILD_MANIFEST_BYTES);
    assert.ok(Object.keys(build.outputPaths).length > 0);

    // 1. Default summary mode stays compact (< 4 KiB) even with thousands of files.
    const summaryCtx = resolveInvocationContext({
      packageRoot: fixturePackage, cwd: fixturePackage, home, projectRoot: projectSummary, targets: ['omp']
    });
    t0 = performance.now();
    const summaryResult = publishApply(summaryCtx, {}, { scope: 'project', selectedTargets: ['omp'], changesMode: 'summary' });
    recordTiming('publish_summary', t0);
    assert.ok(canonicalBytes(summaryResult).byteLength < 4096);
    assert.equal(summaryResult.phases[0].changesMode, 'summary');

    // 2. Full mode over 2 MiB rejects cleanly pre-mutation on an independent clean project dir.
    const fullCtx = resolveInvocationContext({
      packageRoot: fixturePackage, cwd: fixturePackage, home, projectRoot: projectFull, targets: ['omp']
    });
    const fullIdentity = resolvePublicationProjectContext(fullCtx).projectIdentity;
    const fullStateDir = join(fullCtx.stateRoot, 'project-publication', fullIdentity);
    t0 = performance.now();
    assert.throws(
      () => publishApply(fullCtx, {}, { scope: 'project', selectedTargets: ['omp'], changesMode: 'full' }),
      (error) => error?.code === 'PUBLICATION_FAILED'
    );
    recordTiming('publish_full_rejected', t0);
    assert.equal(existsSync(join(projectFull, '.omp')), false);
    assert.equal(existsSync(join(fullStateDir, 'publication-journal.json')), false);
    assert.equal(existsSync(fullStateDir), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
