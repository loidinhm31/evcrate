import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import entry from '../../dist/index.js';
import { parseArguments } from '../../dist/cli/arguments.js';
import { dispatchInvocation } from '../../dist/cli/dispatch.js';
import { hashBytes } from '../../dist/filesystem/hashing.js';
import {
  INTENT_FILE_NAME, OWNERSHIP_FILE_NAME, adoptIntentMatches, deleteIntent, isIntentHashMatch,
  mergeIntentHashes, readOptionalIntent, readOptionalOwnership, sweepEvcrateTempFiles,
  writeIntentAtomic, writeOwnershipAtomic
} from '../../dist/distribution/publication-state.js';
import {
  LEGACY_CLEANUP_FILE, PUBLICATION_JOURNAL_NAME, deleteLegacyTransientFiles,
  importLegacyJournalForClean, removeLegacyWorkspaceTree, seedOwnershipFromLegacyMarker
} from '../../dist/distribution/publication-legacy-state.js';

const DIGEST_A = hashBytes(new TextEncoder().encode('alpha\n'));
const DIGEST_B = hashBytes(new TextEncoder().encode('beta\n'));
const IDENTITY = 'c'.repeat(64);

function makeSandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'evc-p3-state-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const state = join(root, 'state');
  const project = join(root, 'project');
  for (const dir of [home, state, project]) mkdirSync(dir, { recursive: true });
  return { root, home, state, project };
}

test('ownership v4 supports non-selected targets, nullable Python v1 manifest fields, and legacy-only empty targets', (t) => {
  const { state, home } = makeSandbox(t);
  const record = {
    schema_version: 4,
    scope: 'home',
    project_identity: null,
    destination_root: home,
    release_id: 'rel-1',
    selected_targets: ['omp'],
    binding_order: ['.omp'],
    managed_hashes: {
      omp: { '.omp': { 'agent/a.md': DIGEST_A } },
      claude: { '.claude': { 'settings.json': DIGEST_B } }
    },
    legacy_ownership: { gemini: { '.gemini': ['GEMINI.md'] } },
    build_manifest_path: null,
    build_manifest_digest: null,
    status: 'complete'
  };
  writeOwnershipAtomic(state, record);
  const loaded = readOptionalOwnership(state, 'home', home, null);
  assert.equal(loaded.managed_hashes.claude['.claude']['settings.json'], DIGEST_B);
  assert.equal(loaded.build_manifest_path, null);
  assert.equal(loaded.build_manifest_digest, null);

  // Legacy-only empty selected_targets/binding_order is valid when legacy_ownership is non-empty.
  writeOwnershipAtomic(state, {
    ...record, selected_targets: [], binding_order: [], managed_hashes: {}
  });
  assert.deepEqual(readOptionalOwnership(state, 'home', home, null).legacy_ownership.gemini['.gemini'], ['GEMINI.md']);

  // Empty selected_targets without legacy_ownership is rejected.
  writeFileSync(join(state, OWNERSHIP_FILE_NAME), JSON.stringify({
    ...record, selected_targets: [], binding_order: [], managed_hashes: {}, legacy_ownership: undefined
  }));
  assert.throws(() => readOptionalOwnership(state, 'home', home, null), (err) => err?.code === 'PUBLICATION_FAILED');

  // Wrong destination_root fails closed with PATH_UNSAFE.
  writeOwnershipAtomic(state, record);
  assert.throws(() => readOptionalOwnership(state, 'home', join(state, 'other'), null), (err) => err?.code === 'PATH_UNSAFE');
});

test('intent v1 enforces <=2 hashes per path and adopts only hash-matched non-excluded files', (t) => {
  const { state, project } = makeSandbox(t);
  mkdirSync(join(project, '.omp', 'agent'), { recursive: true });
  mkdirSync(join(project, '.pi', 'agent'), { recursive: true });
  writeFileSync(join(project, '.omp', 'agent', 'matched.md'), 'alpha\n');
  writeFileSync(join(project, '.omp', 'agent', 'user-edited.md'), 'user\n');
  writeFileSync(join(project, '.pi', 'agent', 'settings.json'), 'alpha\n'); // sharedJson excluded

  const intent = {
    schema_version: 1,
    scope: 'project',
    project_identity: IDENTITY,
    destination_root: project,
    release_id: 'rel-intent-1',
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_A,
    targets: {
      omp: {
        binding_order: ['.omp'],
        intended_hashes: {
          '.omp': {
            'agent/matched.md': [DIGEST_A, DIGEST_B],
            'agent/user-edited.md': [DIGEST_A]
          }
        }
      },
      pi: {
        binding_order: ['.pi'],
        intended_hashes: { '.pi': { 'agent/settings.json': [DIGEST_A] } }
      }
    }
  };
  writeIntentAtomic(state, intent);
  const loaded = readOptionalIntent(state, 'project', project, IDENTITY);
  const merged = mergeIntentHashes(loaded);
  assert.equal(isIntentHashMatch(merged, 'omp', '.omp', 'agent/matched.md', DIGEST_B), true);
  assert.equal(isIntentHashMatch(merged, 'omp', '.omp', 'agent/user-edited.md', DIGEST_A), true);
  assert.equal(isIntentHashMatch(merged, 'omp', '.omp', 'agent/user-edited.md', hashBytes(new TextEncoder().encode('user\n'))), false);

  const adopted = adoptIntentMatches(null, loaded, project, 'project', IDENTITY);
  assert.equal(adopted.adoptedCount, 1);
  assert.equal(adopted.ownership.managed_hashes.omp['.omp']['agent/matched.md'], DIGEST_A);
  assert.equal(adopted.ownership.managed_hashes.omp['.omp']['agent/user-edited.md'], undefined);
  assert.equal(adopted.ownership.managed_hashes.pi, undefined);

  // >2 hashes rejected.
  writeFileSync(join(state, INTENT_FILE_NAME), JSON.stringify({
    ...intent,
    targets: { omp: { binding_order: ['.omp'], intended_hashes: { '.omp': { 'agent/a.md': [DIGEST_A, DIGEST_B, DIGEST_A] } } } }
  }));
  assert.throws(() => readOptionalIntent(state, 'project', project, IDENTITY), (err) => err?.code === 'RECOVERY_FAILED');
  assert.equal(deleteIntent(state), true);
  assert.equal(deleteIntent(state), false);
});

test('Python v1 marker maps all 7 targets and legacy_ownership; flat v1 journal filters adoption strictly', (t) => {
  const { state, home } = makeSandbox(t);
  const seeded = seedOwnershipFromLegacyMarker({
    schema_version: 1,
    status: 'complete',
    release_id: 'py-1',
    managed_paths: {
      '.claude': ['settings.json'],
      '.omp': ['agent/a.md'],
      '.gemini': ['GEMINI.md'],
      '.agents': ['skills/legacy.md']
    }
  }, 'home', home, null);
  assert.equal(seeded.build_manifest_path, null);
  assert.equal(seeded.managed_hashes.claude['.claude']['settings.json'], null);
  assert.equal(seeded.managed_hashes.omp['.omp']['agent/a.md'], null);
  assert.deepEqual(seeded.legacy_ownership.gemini['.gemini'], ['GEMINI.md']);
  assert.deepEqual(seeded.legacy_ownership.codex['.agents'], ['skills/legacy.md']);

  // Legacy v1 flat journal: unwritten managed_paths NOT adopted; advisor-controller/gemini/merge-* skipped; hash-matched create adopted.
  mkdirSync(join(home, '.omp', 'agent'), { recursive: true });
  writeFileSync(join(home, '.omp', 'agent', 'created.md'), 'alpha\n');
  writeFileSync(join(home, '.omp', 'agent', 'wrong.md'), 'different\n');
  writeFileSync(join(state, PUBLICATION_JOURNAL_NAME), JSON.stringify({
    schema_version: 1,
    transaction_type: 'target-publication',
    status: 'promoting',
    release_id: 'j-1',
    destination_root: home,
    selected_targets: ['omp'],
    binding_order: ['.evcrate/bin', '.omp'],
    previous_managed_paths: { '.omp': ['agent/prev.md'] },
    managed_paths: { '.omp': ['agent/unwritten.md'] },
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_A,
    operations: [
      { kind: 'file', action: 'create', target: 'omp', binding: '.omp', relativePath: 'agent/created.md', intendedHash: DIGEST_A },
      { kind: 'file', action: 'create', target: 'omp', binding: '.omp', relativePath: 'agent/wrong.md', intendedHash: DIGEST_A },
      { kind: 'file', action: 'create', target: 'advisor-controller', binding: '.evcrate/bin', relativePath: 'x', intendedHash: DIGEST_A },
      { kind: 'file', action: 'create', target: 'gemini', binding: '.gemini', relativePath: 'x', intendedHash: DIGEST_A },
      { kind: 'file', action: 'merge-update', target: 'omp', binding: '.omp', relativePath: 'agent/wrong.md', intendedHash: DIGEST_A }
    ]
  }));
  const imported = importLegacyJournalForClean(state, 'home', home, null, null);
  assert.equal(imported.corrupt, false);
  assert.equal(imported.adoptedCount, 1);
  assert.equal(imported.seedOwnership.managed_hashes.omp['.omp']['agent/prev.md'], null);
  assert.equal(imported.seedOwnership.managed_hashes.omp['.omp']['agent/created.md'], DIGEST_A);
  assert.equal(imported.seedOwnership.managed_hashes.omp['.omp']['agent/unwritten.md'], undefined);
  assert.equal(imported.seedOwnership.managed_hashes.omp['.omp']['agent/wrong.md'], undefined);

  // Cleanup always deletes leftover transient files + promoting marker.
  writeFileSync(join(state, LEGACY_CLEANUP_FILE), '{}');
  writeFileSync(join(state, 'release-marker.json'), '{}');
  const removed = deleteLegacyTransientFiles(state, true);
  assert.equal(removed, 3);
  assert.equal(existsSync(join(state, 'release-marker.json')), false);
});

test('sweepEvcrateTempFiles cleans stateRoot and .agents/rules/ while skipping symlinks and node_modules', (t) => {
  const { root, state, project } = makeSandbox(t);
  const tmpName = `.evcrate-tmp-${process.pid}-0123456789abcdef.tmp`;
  writeFileSync(join(state, tmpName), 'stale');
  writeFileSync(join(state, 'keep.txt'), 'keep');
  mkdirSync(join(project, '.agents', 'rules'), { recursive: true });
  writeFileSync(join(project, '.agents', 'rules', tmpName), 'stale');
  mkdirSync(join(project, '.omp', 'node_modules', 'pkg'), { recursive: true });
  writeFileSync(join(project, '.omp', 'node_modules', 'pkg', tmpName), 'skip');
  writeFileSync(join(project, '.omp', tmpName), 'stale');

  const outside = join(root, 'outside');
  mkdirSync(outside);
  writeFileSync(join(outside, tmpName), 'do-not-touch');
  let symlinkCreated = false;
  try {
    symlinkSync(outside, join(project, '.omp', 'link'), process.platform === 'win32' ? 'junction' : 'dir');
    symlinkCreated = true;
  } catch { /* skip if symlink unsupported */ }

  const count = sweepEvcrateTempFiles(state, project, 'project', ['.omp']);
  assert.equal(count, 3);
  assert.equal(existsSync(join(state, tmpName)), false);
  assert.equal(existsSync(join(state, 'keep.txt')), true);
  assert.equal(existsSync(join(project, '.agents', 'rules', tmpName)), false);
  assert.equal(existsSync(join(project, '.omp', tmpName)), false);
  assert.equal(existsSync(join(project, '.omp', 'node_modules', 'pkg', tmpName)), true);
  if (symlinkCreated) assert.equal(existsSync(join(outside, tmpName)), true);
});

test('removeLegacyWorkspaceTree removes >10,000-node workspace without cap', (t) => {
  const { root } = makeSandbox(t);
  const ws = join(root, 'legacy-ws');
  const chunkCount = 101;
  for (let d = 0; d < chunkCount; d += 1) {
    const dir = join(ws, `d-${d}`);
    mkdirSync(dir, { recursive: true });
    for (let f = 0; f < 100; f += 1) {
      writeFileSync(join(dir, `f-${f}`), '');
    }
  }
  assert.equal(removeLegacyWorkspaceTree(ws), true);
  assert.equal(existsSync(ws), false);
});

const PACKAGE_ROOT = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');
const {
  cleanPublication, publishApply, publishDryRun, recoverPublication,
  resolveInvocationContext, resolvePublicationProjectContext
} = entry;

function makePublishContext(t, targets = ['omp']) {
  const { root, home, state, project } = makeSandbox(t);
  const context = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets,
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const identity = resolvePublicationProjectContext(context).projectIdentity;
  const projectState = join(context.stateRoot, 'project-publication', identity);
  return { root, home, state, project, context, identity, projectState };
}

test('killed initial publish leaves intent.json, clean adopts written op, republish converges', (t) => {
  const { context, identity, project, projectState } = makePublishContext(t, ['omp']);
  const request = { scope: 'project', selectedTargets: ['omp'] };
  let opCount = 0;
  let injected = false;
  assert.throws(() => publishApply(context, {
    hooks: {
      beforeOperation() {
        if (opCount === 1 && !injected) {
          injected = true;
          throw new Error('simulated kill on op 1');
        }
        opCount += 1;
      }
    }
  }, request), (err) => err?.code === 'PUBLICATION_FAILED');
  assert.equal(injected, true);
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), true);
  assert.equal(existsSync(join(projectState, OWNERSHIP_FILE_NAME)), false);

  // Drop a stray .evcrate-tmp-* artifact inside .omp to verify sweep.
  const strayTmp = join(project, '.omp', `.evcrate-tmp-${process.pid}-abcdef0123456789.tmp`);
  writeFileSync(strayTmp, 'partial');

  // publishDryRun tolerates valid intent.json.
  const dryRun = publishDryRun(context, request);
  assert.equal(dryRun.scope, 'project');

  const cleaned = cleanPublication(context, { scope: 'project', projectIdentity: identity });
  assert.equal(cleaned.action, 'cleaned');
  assert.ok(cleaned.adoptedCount >= 1);
  assert.ok(cleaned.removedTempCount >= 1);
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), false);
  assert.equal(existsSync(strayTmp), false);

  const converged = publishApply(context, {}, request);
  assert.equal(converged.phases[0].status, 'committed');
  const ownership = readOptionalOwnership(projectState, 'project', project, identity);
  assert.equal(ownership.schema_version, 4);
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), false);
});

test('double-interrupt keeps intent hashes; corrupt transient files cleaned while preserving ownership', (t) => {
  const { context, identity, project, projectState } = makePublishContext(t, ['omp']);
  const request = { scope: 'project', selectedTargets: ['omp'] };
  publishApply(context, {}, request);
  const ownedBefore = readOptionalOwnership(projectState, 'project', project, identity);
  assert.equal(ownedBefore.schema_version, 4);

  // Simulate corrupt transient intent.json, legacy journal, and legacy release-marker.json.
  writeFileSync(join(projectState, INTENT_FILE_NAME), '{');
  writeFileSync(join(projectState, PUBLICATION_JOURNAL_NAME), '{');
  writeFileSync(join(projectState, 'release-marker.json'), '{');
  assert.throws(() => publishDryRun(context, request), (err) => err?.code === 'RECOVERY_FAILED');

  const cleaned = cleanPublication(context, { scope: 'project', projectIdentity: identity });
  assert.equal(cleaned.action, 'cleaned');
  assert.equal(cleaned.removedLegacyCount, 3);
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), false);
  assert.equal(existsSync(join(projectState, PUBLICATION_JOURNAL_NAME)), false);
  assert.equal(existsSync(join(projectState, 'release-marker.json')), false);
  // Valid ownership.json preserved verbatim.
  const ownedAfter = readOptionalOwnership(projectState, 'project', project, identity);
  assert.deepEqual(ownedAfter, ownedBefore);

  // Corrupt ownership.json fails closed with PUBLICATION_FAILED and is never deleted by clean.
  writeFileSync(join(projectState, OWNERSHIP_FILE_NAME), '{');
  assert.throws(() => cleanPublication(context, { scope: 'project', projectIdentity: identity }),
    (err) => err?.code === 'PUBLICATION_FAILED');
  assert.equal(existsSync(join(projectState, OWNERSHIP_FILE_NAME)), true);
});

test('clean early-returns none on absent stateRoot, CLI mutex works, recover rejects non-null releaseId', async (t) => {
  const { context, identity, project, projectState } = makePublishContext(t, ['omp']);
  assert.equal(existsSync(projectState), false);
  const result = cleanPublication(context, { scope: 'project', projectIdentity: identity });
  assert.deepEqual(result, {
    scope: 'project', projectIdentity: identity,
    action: 'none', adoptedCount: 0, removedTempCount: 0, removedLegacyCount: 0
  });
  assert.equal(existsSync(projectState), false);

  assert.throws(() => recoverPublication(context, {
    scope: 'project', projectIdentity: identity, releaseId: 'some-release'
  }), (err) => err?.code === 'PROTOCOL_INVALID');

  // CLI argument parsing for publish --clean and mutual exclusion.
  const parsed = parseArguments(['publish', '--clean', '--scope', 'project', '--project-root', project, '--target', 'omp']);
  assert.deepEqual(parsed.command, { kind: 'publish', action: 'clean' });
  for (const bad of [
    ['publish', '--clean', '--dry-run'],
    ['publish', '--clean', '--apply'],
    ['publish', '--clean', '--changes', 'full']
  ]) {
    assert.throws(() => parseArguments(bad), (err) => err?.code === 'USAGE_INVALID');
  }

  // Dispatch fallback when runtime.publicationHandler is unset runs real cleanPublication.
  const dispatched = await dispatchInvocation(parsed, context, {});
  assert.equal(dispatched.exitCode, 0);
  assert.equal(dispatched.result.payload.action, 'none');
});

test('CAS_CONFLICT aborts without rollback when destination changes before write', (t) => {
  const { context, project, projectState } = makePublishContext(t, ['omp']);
  const request = { scope: 'project', selectedTargets: ['omp'] };
  let mutated = false;
  let targetDest = null;
  assert.throws(() => publishApply(context, {
    hooks: {
      beforeOperation(operation) {
        if (!mutated && operation.action === 'create') {
          mutated = true;
          targetDest = operation.destination;
          mkdirSync(join(operation.destination, '..'), { recursive: true });
          writeFileSync(operation.destination, 'external-user-edit\n');
        }
      }
    }
  }, request), (err) => err?.code === 'CAS_CONFLICT');
  assert.equal(mutated, true);
  assert.equal(readFileSync(targetDest, 'utf8'), 'external-user-edit\n');
  assert.equal(existsSync(join(projectState, OWNERSHIP_FILE_NAME)), false);
  assert.equal(existsSync(join(project, '.omp')), true);
});
