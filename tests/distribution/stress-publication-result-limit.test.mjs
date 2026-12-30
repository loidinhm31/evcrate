import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, win32 } from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  MAX_BUILD_MANIFEST_BYTES,
  PERSISTED_TARGETS,
  canonicalBytes,
  publishApply,
  resolveInvocationContext,
  resolvePublicationProjectContext
} from '../../dist/index.js';
import { createSyntheticPackage } from './synthetic-package-fixture.mjs';

function recordTiming(phase, startMs, extra = {}) {
  const logPath = process.env.EVCRATE_STRESS_TIMING_LOG;
  if (!logPath) return;
  const entry = { phase, durationMs: Math.round((performance.now() - startMs) * 100) / 100, ...extra, ts: new Date().toISOString() };
  appendFileSync(logPath, `${JSON.stringify(entry)}\n`, 'utf8');
}

test('15,050-file 7-target publish stays compact in summary mode, rejects >2 MiB full mode, and checks MAX_PATH', () => {
  const root = mkdtempSync(join(tmpdir(), 'evc-str-'));
  const fixturePackage = join(root, 'pkg');
  const home = join(root, 'home');
  const projectSummary = join(root, 'proj-sum');
  const projectFull = join(root, 'proj-full');
  mkdirSync(home, { recursive: true });
  mkdirSync(projectSummary, { recursive: true });
  mkdirSync(projectFull, { recursive: true });
  try {
    let t0 = performance.now();
    const synth = createSyntheticPackage({
      root: fixturePackage,
      activeTargets: PERSISTED_TARGETS,
      filesPerTarget: 2150, // 7 * 2,150 = 15,050 active files (+ small placeholders)
      filePrefix: 'stress'
    });
    recordTiming('synthetic_create_15k', t0, { totalFiles: synth.totalFiles });
    assert.ok(synth.totalFiles >= 15050, `expected >= 15,050 files, got ${synth.totalFiles}`);

    // Compute Windows MAX_PATH (260) guard against the actual longest parent directory
    // generated under the synthetic source tree, using a representative Windows project root,
    // a fixed max-width PID placeholder, and win32 path joining so Linux CI checks true
    // Windows path lengths without host tmpdir() or PID-width flakiness.
    const sourceRoot = join(fixturePackage, '.evcrate', 'source');
    let longestParent = '';
    const stack = [sourceRoot];
    while (stack.length > 0) {
      const dir = stack.pop();
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else {
          const rel = relative(sourceRoot, full).replace(/\\/gu, '/');
          const parent = win32.dirname(rel);
          if (parent !== '.' && parent.length > longestParent.length) longestParent = parent;
        }
      }
    }
    assert.ok(longestParent.length > 0, 'expected generated synthetic files under .evcrate/source');
    const representativeRoot = 'C:\\Users\\developer\\workspaces\\evcrate-project';
    const worstCaseDirectTempPath = win32.join(
      representativeRoot,
      ...longestParent.split(/[\\/]/u),
      `.evcrate-tmp-${'9'.repeat(10)}-${'f'.repeat(16)}.tmp`
    );
    assert.ok(
      worstCaseDirectTempPath.length < 260,
      `direct temp path exceeded Windows MAX_PATH (260): ${worstCaseDirectTempPath.length} (${worstCaseDirectTempPath})`
    );

    const manifestBytes = lstatSync(join(fixturePackage, '.evcrate', 'build-manifest.json')).size;
    assert.ok(manifestBytes < MAX_BUILD_MANIFEST_BYTES);

    // 1. Default summary mode across all 7 targets stays compact (< 64 KiB) with no 10k/16-binding ceiling failure.
    const summaryCtx = resolveInvocationContext({
      packageRoot: fixturePackage, cwd: fixturePackage, home, projectRoot: projectSummary, targets: PERSISTED_TARGETS
    });
    t0 = performance.now();
    const summaryResult = publishApply(summaryCtx, {}, {
      scope: 'project', selectedTargets: PERSISTED_TARGETS, changesMode: 'summary'
    });
    const summaryBytes = canonicalBytes(summaryResult).byteLength;
    recordTiming('publish_summary_15k', t0, { summaryBytes, totalFiles: synth.totalFiles });
    assert.equal(summaryResult.phases[0].status, 'committed');
    assert.equal(summaryResult.phases[0].changesMode, 'summary');
    assert.ok(summaryBytes < 64 * 1024, `summary receipt exceeded 64 KiB: ${summaryBytes}`);

    // 2. Full mode over 2 MiB rejects cleanly pre-mutation on an independent clean project dir.
    const fullCtx = resolveInvocationContext({
      packageRoot: fixturePackage, cwd: fixturePackage, home, projectRoot: projectFull, targets: PERSISTED_TARGETS
    });
    const fullIdentity = resolvePublicationProjectContext(fullCtx).projectIdentity;
    const fullStateDir = join(fullCtx.stateRoot, 'project-publication', fullIdentity);
    t0 = performance.now();
    assert.throws(
      () => publishApply(fullCtx, {}, { scope: 'project', selectedTargets: PERSISTED_TARGETS, changesMode: 'full' }),
      (error) => error?.code === 'PUBLICATION_FAILED'
    );
    recordTiming('publish_full_rejected_15k', t0);
    assert.equal(existsSync(join(projectFull, '.omp')), false);
    assert.equal(existsSync(join(fullStateDir, 'intent.json')), false);
    assert.equal(existsSync(join(fullStateDir, 'ownership.json')), false);
    assert.equal(existsSync(fullStateDir), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
