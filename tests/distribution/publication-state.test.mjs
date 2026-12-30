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

import { createSyntheticPackage } from './synthetic-package-fixture.mjs';

let PACKAGE_ROOT;
let synth;
test.before(() => {
  synth = createSyntheticPackage({ activeTargets: ['claude', 'omp', 'vscode'], filesPerTarget: 6 });
  PACKAGE_ROOT = synth.packageRoot;
});
test.after(() => synth?.cleanup());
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

  // Simulate corrupt transient intent.json and legacy journal (cleaned) while preserving valid ownership.json.
  writeFileSync(join(projectState, INTENT_FILE_NAME), '{');
  writeFileSync(join(projectState, PUBLICATION_JOURNAL_NAME), '{');
  assert.throws(() => publishDryRun(context, request), (err) => err?.code === 'RECOVERY_FAILED');

  const cleaned = cleanPublication(context, { scope: 'project', projectIdentity: identity });
  assert.equal(cleaned.action, 'cleaned');
  assert.equal(cleaned.removedLegacyCount, 2);
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), false);
  assert.equal(existsSync(join(projectState, PUBLICATION_JOURNAL_NAME)), false);
  // Valid ownership.json preserved verbatim.
  const ownedAfter = readOptionalOwnership(projectState, 'project', project, identity);
  assert.deepEqual(ownedAfter, ownedBefore);

  // H1: corrupt release-marker.json fails closed with PUBLICATION_FAILED and is NOT deleted by clean.
  writeFileSync(join(projectState, 'release-marker.json'), '{');
  assert.throws(() => cleanPublication(context, { scope: 'project', projectIdentity: identity }),
    (err) => err?.code === 'PUBLICATION_FAILED');
  assert.equal(existsSync(join(projectState, 'release-marker.json')), true);
  rmSync(join(projectState, 'release-marker.json'));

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

test('C1: legacy journal workspace escape and relativePath traversal fail safely without deleting victim data', (t) => {
  const { root, context, identity, project, projectState } = makePublishContext(t, ['omp']);
  mkdirSync(projectState, { recursive: true });
  const victim = join(root, 'victim-user-data');
  mkdirSync(victim, { recursive: true });
  writeFileSync(join(victim, 'important.txt'), 'keep');
  writeFileSync(join(projectState, PUBLICATION_JOURNAL_NAME), JSON.stringify({
    schema_version: 4,
    transaction_type: 'target-publication',
    scope: 'project',
    status: 'promoting',
    release_id: 'evil-ws',
    destination_root: project,
    project_identity: identity,
    workspace_root: victim,
    selected_targets: ['omp'],
    binding_order: ['.omp'],
    previous_managed_paths: {},
    operations: []
  }));
  assert.throws(() => cleanPublication(context, { scope: 'project', projectIdentity: identity }),
    (err) => err?.code === 'PATH_UNSAFE');
  assert.equal(existsSync(join(victim, 'important.txt')), true);

  // relativePath traversal in operations[] must not escape destinationRoot or poison ownership.
  const outsideFile = join(root, 'outside.txt');
  const outsideDigest = hashBytes(new TextEncoder().encode('secret\n'));
  writeFileSync(outsideFile, 'secret\n');
  writeFileSync(join(projectState, PUBLICATION_JOURNAL_NAME), JSON.stringify({
    schema_version: 4,
    transaction_type: 'target-publication',
    scope: 'project',
    status: 'promoting',
    release_id: 'evil-op',
    destination_root: project,
    project_identity: identity,
    selected_targets: ['omp'],
    binding_order: ['.omp'],
    previous_managed_paths: {},
    operations: [
      { kind: 'file', action: 'create', target: 'omp', binding: '.omp', relativePath: '../../outside.txt', intendedHash: outsideDigest },
      { kind: 'file', action: 'create', target: 'omp', binding: '.bad-binding', relativePath: 'a.md', intendedHash: outsideDigest }
    ]
  }));
  const imported = importLegacyJournalForClean(projectState, 'project', project, identity, null);
  assert.equal(imported.adoptedCount, 0);
  assert.equal(imported.seedOwnership, null);
  // Corrupt journal must return empty workspaces list.
  writeFileSync(join(projectState, PUBLICATION_JOURNAL_NAME), JSON.stringify({
    schema_version: 4,
    transaction_type: 'target-publication',
    scope: 'project',
    status: 'promoting',
    release_id: 'bad-targets',
    destination_root: project,
    project_identity: identity,
    workspace_root: join(project, '.evcrate-publish-bad-targets'),
    selected_targets: ['nonexistent-target'],
    binding_order: ['.omp']
  }));
  const corruptImported = importLegacyJournalForClean(projectState, 'project', project, identity, null);
  assert.equal(corruptImported.corrupt, true);
  assert.deepEqual(corruptImported.workspaces, []);
});

test('C2: committing foreign target preserves pending intent.json for killed reject-binding target', (t) => {
  const { root, home, state, project } = makeSandbox(t);
  const vscodeCtx = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets: ['vscode'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const claudeCtx = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets: ['claude'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const identity = resolvePublicationProjectContext(vscodeCtx).projectIdentity;
  const projectState = join(vscodeCtx.stateRoot, 'project-publication', identity);

  let opCount = 0;
  assert.throws(() => publishApply(vscodeCtx, {
    hooks: {
      beforeOperation() {
        if (opCount === 1) throw new Error('kill vscode at op 1');
        opCount += 1;
      }
    }
  }, { scope: 'project', selectedTargets: ['vscode'] }), (err) => err?.code === 'PUBLICATION_FAILED');
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), true);

  // Committing unrelated claude target must keep vscode pending intent intact.
  const claudeRes = publishApply(claudeCtx, {}, { scope: 'project', selectedTargets: ['claude'] });
  assert.equal(claudeRes.phases[0].status, 'committed');
  const retainedIntent = readOptionalIntent(projectState, 'project', project, identity);
  assert.ok(retainedIntent !== null);
  assert.ok(Object.hasOwn(retainedIntent.targets, 'vscode'));
  assert.equal(Object.hasOwn(retainedIntent.targets, 'claude'), false);

  // Retrying vscode converges without collision deadlock and removes intent.json.
  const vscodeRes = publishApply(vscodeCtx, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(vscodeRes.phases[0].status, 'committed');
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), false);
  assert.ok(root);
});

test('H2: killed publish before first write does not adopt unmanaged user file on non-reject target', (t) => {
  const { context, identity, project, projectState } = makePublishContext(t, ['claude']);
  mkdirSync(join(project, '.claude'), { recursive: true });
  const userSettings = join(project, '.claude', 'settings.json');
  writeFileSync(userSettings, '{"user":true}\n');

  assert.throws(() => publishApply(context, {
    hooks: {
      beforeOperation() {
        throw new Error('kill before op 0 writes');
      }
    }
  }, { scope: 'project', selectedTargets: ['claude'] }), (err) => err?.code === 'PUBLICATION_FAILED');
  assert.equal(readFileSync(userSettings, 'utf8'), '{"user":true}\n');

  const cleaned = cleanPublication(context, { scope: 'project', projectIdentity: identity });
  assert.equal(cleaned.adoptedCount, 0);
  assert.equal(existsSync(join(projectState, OWNERSHIP_FILE_NAME)), false);
});

test('H3/M1/M2/M3/L2/L3: symlinked intermediate sweep skipped, corrupt intent sweeps target roots, vscode preserved, hashUpdated persisted, manifest pair validated, Python v1 none allowed', (t) => {
  const { root, home, state, project } = makeSandbox(t);
  const tmpName = `.evcrate-tmp-${process.pid}-fedcba9876543210.tmp`;

  // H3: symlink/junction intermediate dir (.agents -> outsideAgents) must never be swept.
  const outsideAgents = join(root, 'outside-agents');
  mkdirSync(join(outsideAgents, 'rules'), { recursive: true });
  writeFileSync(join(outsideAgents, 'rules', tmpName), 'external');
  let linkedAgents = false;
  try {
    symlinkSync(outsideAgents, join(project, '.agents'), process.platform === 'win32' ? 'junction' : 'dir');
    linkedAgents = true;
  } catch { /* skip if unsupported */ }
  const swept = sweepEvcrateTempFiles(state, project, 'project', ['.agents/skills']);
  if (linkedAgents) {
    assert.equal(swept, 0);
    assert.equal(existsSync(join(outsideAgents, 'rules', tmpName)), true);
  }

  // M1: corrupt intent.json sweeps existing non-symlink target roots even without ownership.json.
  const ctx = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets: ['omp'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const identity = resolvePublicationProjectContext(ctx).projectIdentity;
  const projectState = join(ctx.stateRoot, 'project-publication', identity);
  mkdirSync(projectState, { recursive: true });
  mkdirSync(join(project, '.omp'), { recursive: true });
  writeFileSync(join(project, '.omp', tmpName), 'orphan');
  writeFileSync(join(projectState, INTENT_FILE_NAME), '{');
  const m1Clean = cleanPublication(ctx, { scope: 'project', projectIdentity: identity });
  assert.equal(m1Clean.action, 'cleaned');
  assert.ok(m1Clean.removedTempCount >= 1);
  assert.equal(existsSync(join(project, '.omp', tmpName)), false);

  // M2: HOME vscode .evcrate-vscode/.evcrate.json is excluded from adoption.
  mkdirSync(join(home, '.evcrate-vscode'), { recursive: true });
  writeFileSync(join(home, '.evcrate-vscode', '.evcrate.json'), 'alpha\n');
  const homeIntent = {
    schema_version: 1,
    scope: 'home',
    project_identity: null,
    destination_root: home,
    release_id: 'rel-vscode-preserve',
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_A,
    targets: {
      vscode: {
        binding_order: ['.evcrate-vscode'],
        intended_hashes: { '.evcrate-vscode': { '.evcrate.json': [DIGEST_A] } }
      }
    }
  };
  const m2Adopted = adoptIntentMatches(null, homeIntent, home, 'home', null);
  assert.equal(m2Adopted.adoptedCount, 0);
  assert.equal(m2Adopted.ownership, null);

  // M3: interrupted update of already-owned path persists refreshed hash via hashUpdated.
  mkdirSync(join(project, '.omp', 'agent'), { recursive: true });
  writeFileSync(join(project, '.omp', 'agent', 'u.md'), 'beta\n');
  const existingOwned = {
    schema_version: 4,
    scope: 'project',
    project_identity: identity,
    destination_root: project,
    release_id: 'rel-u0',
    selected_targets: ['omp'],
    binding_order: ['.omp'],
    managed_hashes: { omp: { '.omp': { 'agent/u.md': DIGEST_A } } },
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_A,
    status: 'complete'
  };
  writeOwnershipAtomic(projectState, existingOwned);
  writeIntentAtomic(projectState, {
    schema_version: 1,
    scope: 'project',
    project_identity: identity,
    destination_root: project,
    release_id: 'rel-u1',
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_B,
    targets: {
      omp: {
        binding_order: ['.omp'],
        intended_hashes: { '.omp': { 'agent/u.md': [DIGEST_B, DIGEST_A] } }
      }
    }
  });
  const m3Clean = cleanPublication(ctx, { scope: 'project', projectIdentity: identity });
  assert.equal(m3Clean.action, 'cleaned');
  assert.equal(m3Clean.adoptedCount, 0);
  const refreshed = readOptionalOwnership(projectState, 'project', project, identity);
  assert.equal(refreshed.managed_hashes.omp['.omp']['agent/u.md'], DIGEST_B);

  // L2: Python v1 marker with status 'none' returns null seed (not RECOVERY_FAILED).
  assert.equal(seedOwnershipFromLegacyMarker({ schema_version: 1, status: 'none' }, 'home', home, null), null);

  // L3: half-null build_manifest_path / build_manifest_digest is rejected.
  writeFileSync(join(projectState, OWNERSHIP_FILE_NAME), JSON.stringify({
    ...existingOwned,
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: null
  }));
  assert.throws(() => readOptionalOwnership(projectState, 'project', project, identity),
    (err) => err?.code === 'PUBLICATION_FAILED');
});

test('re-review H1: legacy marker migration preserves pending cross-target intent.json', (t) => {
  const { home, state, project } = makeSandbox(t);
  const vscodeCtx = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets: ['vscode'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const claudeCtx = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets: ['claude'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const identity = resolvePublicationProjectContext(vscodeCtx).projectIdentity;
  const projectState = join(vscodeCtx.stateRoot, 'project-publication', identity);
  mkdirSync(projectState, { recursive: true });
  writeFileSync(join(projectState, 'release-marker.json'), JSON.stringify({
    schema_version: 3,
    transaction_type: 'target-publication',
    scope: 'project',
    records: {
      harness: {
        phase: 'harness',
        scope: 'project',
        status: 'complete',
        release_id: 'legacy-v3',
        selected_targets: ['claude'],
        binding_order: ['.claude'],
        managed_paths: { claude: { '.claude': [] } },
        previous_managed_paths: {},
        build_manifest_path: '.evcrate/build-manifest.json',
        build_manifest_digest: DIGEST_A,
        transaction_dir: 'release-legacy-v3',
        retained_release_id: null,
        destination_root: project,
        durable_state_root: projectState,
        workspace_root: join(project, '.evcrate-publish-legacy-v3'),
        workspace_name: '.evcrate-publish-legacy-v3',
        project_identity: identity,
        retention: 'none'
      }
    }
  }));

  let opCount = 0;
  assert.throws(() => publishApply(vscodeCtx, {
    hooks: {
      beforeOperation() {
        if (opCount === 1) throw new Error('kill vscode at op 1');
        opCount += 1;
      }
    }
  }, { scope: 'project', selectedTargets: ['vscode'] }), (err) => err?.code === 'PUBLICATION_FAILED');
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), true);

  // Committing claude migrates and deletes release-marker.json, but MUST preserve vscode intent.json.
  const claudeRes = publishApply(claudeCtx, {}, { scope: 'project', selectedTargets: ['claude'] });
  assert.equal(claudeRes.phases[0].status, 'committed');
  assert.equal(existsSync(join(projectState, 'release-marker.json')), false);
  const retainedIntent = readOptionalIntent(projectState, 'project', project, identity);
  assert.ok(retainedIntent !== null);
  assert.ok(Object.hasOwn(retainedIntent.targets, 'vscode'));
  assert.equal(Object.hasOwn(retainedIntent.targets, 'claude'), false);

  // Retrying vscode converges cleanly with zero collision deadlock and clears intent.json.
  const vscodeRes = publishApply(vscodeCtx, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(vscodeRes.phases[0].status, 'committed');
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), false);
});

test('re-review M1/M2/L1: malformed journal manifest pair & empty binding_order intent clean safely; HOME v2 shared-only wrong destination fails closed', (t) => {
  const { root, home, state, project } = makeSandbox(t);
  const ctx = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets: ['omp'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const identity = resolvePublicationProjectContext(ctx).projectIdentity;
  const projectState = join(ctx.stateRoot, 'project-publication', identity);
  mkdirSync(projectState, { recursive: true });
  mkdirSync(join(project, '.omp', 'agent'), { recursive: true });
  writeFileSync(join(project, '.omp', 'agent', 'm1.md'), 'alpha\n');

  // M1: malformed manifest digest and invalid release_id in legacy journal must not crash cleanPublication.
  writeFileSync(join(projectState, PUBLICATION_JOURNAL_NAME), JSON.stringify({
    schema_version: 4,
    transaction_type: 'target-publication',
    scope: 'project',
    status: 'promoting',
    release_id: 'bad/release id!',
    destination_root: project,
    project_identity: identity,
    selected_targets: ['omp'],
    binding_order: ['.omp'],
    previous_managed_paths: {},
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: 'corrupt-not-sha256',
    operations: [
      { kind: 'file', action: 'create', target: 'omp', binding: '.omp', relativePath: 'agent/m1.md', intendedHash: DIGEST_A }
    ]
  }));
  const m1Clean = cleanPublication(ctx, { scope: 'project', projectIdentity: identity });
  assert.equal(m1Clean.action, 'cleaned');
  assert.equal(m1Clean.adoptedCount, 1);
  assert.equal(existsSync(join(projectState, PUBLICATION_JOURNAL_NAME)), false);
  const m1Ownership = readOptionalOwnership(projectState, 'project', project, identity);
  assert.equal(m1Ownership.release_id, 'legacy-journal');
  assert.equal(m1Ownership.build_manifest_path, null);
  assert.equal(m1Ownership.build_manifest_digest, null);

  // M2: intent.json with empty binding_order or duplicate binding_order fails validateIntentRecord and cleans as corrupt transient.
  rmSync(join(projectState, OWNERSHIP_FILE_NAME));
  writeFileSync(join(projectState, INTENT_FILE_NAME), JSON.stringify({
    schema_version: 1,
    scope: 'project',
    project_identity: identity,
    destination_root: project,
    release_id: 'rel-m2',
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_A,
    targets: {
      omp: {
        binding_order: [],
        intended_hashes: { '.omp': { 'agent/m1.md': [DIGEST_A] } }
      }
    }
  }));
  assert.throws(() => readOptionalIntent(projectState, 'project', project, identity),
    (err) => err?.code === 'RECOVERY_FAILED');
  const m2Clean = cleanPublication(ctx, { scope: 'project', projectIdentity: identity });
  assert.equal(m2Clean.action, 'cleaned');
  assert.equal(existsSync(join(projectState, INTENT_FILE_NAME)), false);

  // Duplicate binding_order also rejected.
  writeFileSync(join(projectState, INTENT_FILE_NAME), JSON.stringify({
    schema_version: 1,
    scope: 'project',
    project_identity: identity,
    destination_root: project,
    release_id: 'rel-m2-dup',
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_A,
    targets: {
      omp: {
        binding_order: ['.omp', '.omp'],
        intended_hashes: { '.omp': { 'agent/m1.md': [DIGEST_A] } }
      }
    }
  }));
  assert.throws(() => readOptionalIntent(projectState, 'project', project, identity),
    (err) => err?.code === 'RECOVERY_FAILED');

  // L1: HOME v2 shared-only marker with wrong destination_root fails closed with PATH_UNSAFE without deletion.
  const homeState = entry.publicationStateRoot(home);
  mkdirSync(homeState, { recursive: true });
  writeFileSync(join(homeState, 'release-marker.json'), JSON.stringify({
    schema_version: 2,
    transaction_type: 'target-publication',
    scope: 'home',
    records: {
      shared: {
        phase: 'shared',
        scope: 'home',
        status: 'complete',
        release_id: 'shared-only',
        selected_targets: [],
        binding_order: ['.evcrate/bin'],
        managed_paths: {},
        previous_managed_paths: {},
        build_manifest_path: '.evcrate/build-manifest.json',
        build_manifest_digest: DIGEST_A,
        transaction_dir: 'release-shared-only',
        retained_release_id: null,
        destination_root: join(root, 'other-home'),
        durable_state_root: homeState,
        workspace_root: join(homeState, 'release-shared-only'),
        workspace_name: 'release-shared-only',
        project_identity: null,
        retention: 'bounded-one-home-release'
      },
      harness: null
    }
  }));
  assert.throws(() => cleanPublication(ctx, { scope: 'home', projectIdentity: null }),
    (err) => err?.code === 'PATH_UNSAFE');
  assert.equal(existsSync(join(homeState, 'release-marker.json')), true);
});

test('H2: project_identity mismatch rejected on legacy journal and intent.json; malformed predecessor layouts & Codex .agents residual preserved', (t) => {
  const { home, state, project } = makeSandbox(t);
  const ctx = resolveInvocationContext({
    packageRoot: PACKAGE_ROOT, cwd: project, projectRoot: project, targets: ['codex'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const identity = resolvePublicationProjectContext(ctx).projectIdentity;
  const projectState = join(ctx.stateRoot, 'project-publication', identity);
  mkdirSync(projectState, { recursive: true });

  // Legacy journal with wrong project_identity fails closed with PATH_UNSAFE.
  writeFileSync(join(projectState, PUBLICATION_JOURNAL_NAME), JSON.stringify({
    schema_version: 4,
    transaction_type: 'target-publication',
    scope: 'project',
    status: 'promoting',
    release_id: 'bad-id',
    destination_root: project,
    project_identity: '0'.repeat(64),
    selected_targets: ['codex'],
    binding_order: ['.codex'],
    previous_managed_paths: {},
    operations: []
  }));
  assert.throws(() => cleanPublication(ctx, { scope: 'project', projectIdentity: identity }),
    (err) => err?.code === 'PATH_UNSAFE');
  rmSync(join(projectState, PUBLICATION_JOURNAL_NAME));

  // intent.json with wrong project_identity fails closed with PATH_UNSAFE.
  writeFileSync(join(projectState, INTENT_FILE_NAME), JSON.stringify({
    schema_version: 1,
    scope: 'project',
    project_identity: '0'.repeat(64),
    destination_root: project,
    release_id: 'bad-intent',
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: DIGEST_A,
    targets: { codex: { binding_order: ['.codex'], intended_hashes: {} } }
  }));
  assert.throws(() => readOptionalIntent(projectState, 'project', project, identity),
    (err) => err?.code === 'PATH_UNSAFE');
  assert.throws(() => cleanPublication(ctx, { scope: 'project', projectIdentity: identity }),
    (err) => err?.code === 'PATH_UNSAFE');
  rmSync(join(projectState, INTENT_FILE_NAME));

  // Malformed predecessor marker with traversal path in legacy_ownership rejected.
  assert.throws(() => seedOwnershipFromLegacyMarker({
    schema_version: 1,
    status: 'complete',
    release_id: 'py-trav',
    managed_paths: { '.gemini': ['../escape'] }
  }, 'home', home, null), (err) => err?.code === 'PATH_UNSAFE');

  // Codex .agents residual preservation leaves unrelated sibling bytes untouched.
  const homeState = entry.publicationStateRoot(home);
  mkdirSync(homeState, { recursive: true });
  const sibling = join(home, '.agents', 'user-note.md');
  mkdirSync(join(home, '.agents'), { recursive: true });
  writeFileSync(sibling, 'keep-my-bytes\n');
  writeOwnershipAtomic(homeState, {
    schema_version: 4,
    scope: 'home',
    project_identity: null,
    destination_root: home,
    release_id: 'codex-res',
    selected_targets: [],
    binding_order: [],
    managed_hashes: {},
    legacy_ownership: { codex: { '.agents': ['skills/legacy.md'] } },
    build_manifest_path: null,
    build_manifest_digest: null,
    status: 'complete'
  });
  publishApply(ctx, {}, { scope: 'home', selectedTargets: ['codex'] });
  assert.equal(readFileSync(sibling, 'utf8'), 'keep-my-bytes\n');
});
