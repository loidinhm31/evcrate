import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  const project = join(root, 'project');
  mkdirSync(home, { recursive: true });
  mkdirSync(project, { recursive: true });
  try {
    prepareFixtureWorkspace(fixturePackage);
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
    // Direct atomic temp path format (.evcrate-tmp-<pid>-<16hex>.tmp) avoids deep nested stage/ dirs.
    const worstCaseDirectTempPath = join(
      project,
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

    const syntheticWorkflowRoot = join(sourceRoot, '.claude', 'workflows', 'helpers');
    mkdirSync(syntheticWorkflowRoot, { recursive: true });
    for (let index = 0; index < syntheticCount; index += 1) {
      writeFileSync(
        join(syntheticWorkflowRoot, `budget-${String(index).padStart(5, '0')}-${suffix}.md`),
        '# budget\n',
        { mode: 0o644 }
      );
    }

    const build = await runLocalBuild(fixturePackage, PERSISTED_TARGETS);
    const manifestBytes = lstatSync(join(fixturePackage, '.evcrate', 'build-manifest.json')).size;
    assert.ok(manifestBytes < MAX_BUILD_MANIFEST_BYTES);
    assert.ok(Object.keys(build.outputPaths).length > 0);

    const context = resolveInvocationContext({
      packageRoot: fixturePackage, cwd: fixturePackage, home, projectRoot: project, targets: ['omp']
    });
    const identity = resolvePublicationProjectContext(context).projectIdentity;

    // Default summary mode stays compact (< 4 KiB) even with thousands of files.
    const summaryResult = publishApply(context, {}, { scope: 'project', selectedTargets: ['omp'], changesMode: 'summary' });
    assert.ok(canonicalBytes(summaryResult).byteLength < 4096);
    assert.equal(summaryResult.phases[0].changesMode, 'summary');

    // Full mode over 2 MiB rejects cleanly.
    assert.throws(
      () => publishApply(context, {}, { scope: 'project', selectedTargets: ['omp'], changesMode: 'full' }),
      (error) => error?.code === 'PUBLICATION_FAILED'
    );
    assert.equal(existsSync(join(context.stateRoot, 'project-publication', identity)), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
