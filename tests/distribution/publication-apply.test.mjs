import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import {
  ControlPlaneError, PERSISTED_TARGETS, publishApply, publishDryRun,
  publicationStateRoot, recoverPublication, resolveInvocationContext,
  resolvePublicationProjectContext, writeAtomicFile, canonicalJsonBytes
} from '../../dist/index.js';
import { createSyntheticPackage } from './synthetic-package-fixture.mjs';

let packageRoot;
let synth;
test.before(() => {
  synth = createSyntheticPackage({ activeTargets: ['omp', 'codex'], filesPerTarget: 6 });
  packageRoot = synth.packageRoot;
});
test.after(() => synth?.cleanup());

const policyBytes = Buffer.from('{"version":1,"advisor":{"backend":"codex","model":"m","effort":"low","timeout_ms":60000}}\n');

function directory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  chmodSync(path, 0o700);
}

test('OMP publication is real, isolated, idempotent, and writes ownership.json v4 without release backups', () => {
  const home = mkdtempSync(join(tmpdir(), 'evcrate-publication-'));
  try {
    const context = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, targets: ['omp'] });
    directory(join(home, '.evcrate'));
    const policy = join(home, '.evcrate', 'advisor-routing.json');
    writeFileSync(policy, policyBytes, { mode: 0o600 });
    chmodSync(policy, 0o600);
    const oldPath = join(home, '.omp', 'agent', '.evcrate.json');
    directory(join(home, '.omp', 'agent'));
    writeFileSync(oldPath, 'user-version\n', { mode: 0o600 });
    chmodSync(oldPath, 0o600);
    const beforePolicyMode = Number(lstatSync(policy).mode) & 0o777;
    const state = publicationStateRoot(home);
    const preview = publishDryRun(context);
    assert.deepEqual(preview.phases[0].selectedTargets, ['omp']);
    assert.deepEqual(preview.phases[0].bindingOrder, ['.omp']);
    assert.equal(existsSync(state), false);
    assert.deepEqual(readFileSync(policy), policyBytes);

    const first = publishApply(context);
    const firstRelease = first.phases[0].releaseId;
    assert.equal(first.phases[0].selectedTargets[0], 'omp');
    assert.equal(first.phases[0].retainedReleaseId, null);
    assert.equal(readFileSync(policy).equals(policyBytes), true);
    assert.equal(Number(lstatSync(policy).mode) & 0o777, beforePolicyMode);
    assert.notEqual(readFileSync(oldPath, 'utf8'), 'user-version\n');
    assert.equal(existsSync(join(state, `release-${firstRelease}`)), false);
    assert.equal(existsSync(join(state, 'intent.json')), false);
    const ownership = JSON.parse(readFileSync(join(state, 'ownership.json'), 'utf8'));
    assert.equal(ownership.schema_version, 4);
    assert.equal(ownership.scope, 'home');
    assert.equal(ownership.status, 'complete');
    assert.deepEqual(ownership.selected_targets, ['omp']);
    assert.equal(recoverPublication(context).action, 'none');

    const second = publishApply(context);
    assert.equal(second.phases[0].retainedReleaseId, null);
    assert.equal(second.phases[0].summaries[0].counts.create, 0);
    assert.equal(second.phases[0].summaries[0].counts.update, 0);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('project publication commits only scoped harness without retaining workspace', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-project-publication-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home);
  directory(project);
  try {
    const context = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['omp'] });
    const request = { scope: 'project', selectedTargets: ['omp'] };
    const identity = resolvePublicationProjectContext(context).projectIdentity;
    const preview = publishDryRun(context, request);
    assert.equal(preview.scope, 'project');
    assert.equal(preview.phases[0].scope, 'project');
    const projectState = join(context.stateRoot, 'project-publication', identity);
    assert.equal(existsSync(projectState), false);

    const result = publishApply(context, {}, request);
    assert.equal(result.scope, 'project');
    assert.equal(result.phases[0].scope, 'project');
    assert.equal(existsSync(join(home, '.evcrate', 'bin')), false);
    assert.equal(existsSync(join(home, '.omp')), false);
    assert.equal(existsSync(join(project, '.omp')), true);
    assert.equal(existsSync(join(project, `.evcrate-publish-${result.phases[0].releaseId}`)), false);
    assert.equal(existsSync(join(projectState, 'publication-journal.json')), false);
    assert.equal(existsSync(join(projectState, 'intent.json')), false);
    const ownership = JSON.parse(readFileSync(join(projectState, 'ownership.json'), 'utf8'));
    assert.equal(ownership.schema_version, 4);
    assert.equal(ownership.scope, 'project');
    assert.equal(ownership.status, 'complete');
    assert.equal(ownership.destination_root, project);
    assert.equal(recoverPublication(context, {
      scope: 'project', projectIdentity: identity, releaseId: null
    }).action, 'none');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('project apply rejects ownership.json substituted to another destination root before HOME mutation', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-project-root-binding-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  const other = join(root, 'other');
  directory(home);
  directory(project);
  directory(other);
  try {
    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['omp']
    });
    const request = { scope: 'project', selectedTargets: ['omp'] };
    publishApply(context, {}, request);
    const identity = resolvePublicationProjectContext(context).projectIdentity;
    const projectState = join(context.stateRoot, 'project-publication', identity);
    const controllerPath = join(home, '.evcrate', 'bin', 'custom');
    directory(dirname(controllerPath));
    writeFileSync(controllerPath, 'unrelated custom bytes');
    const controllerBefore = readFileSync(controllerPath);
    const ownershipPath = join(projectState, 'ownership.json');
    const ownership = JSON.parse(readFileSync(ownershipPath, 'utf8'));
    ownership.destination_root = resolve(other);
    writeFileSync(ownershipPath, JSON.stringify(ownership), { mode: 0o600 });

    assert.throws(
      () => publishApply(context, {}, request),
      (error) => error?.code === 'PATH_UNSAFE'
    );
    assert.deepEqual(readFileSync(controllerPath), controllerBefore);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('project apply never consults or recovers HOME publication state', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-project-home-isolation-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home); directory(project);
  try {
    const context = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['omp'] });
    const homeState = publicationStateRoot(home);
    directory(homeState);
    const journalPath = join(homeState, 'publication-journal.json');
    const lockPath = join(homeState, 'publish.lock');
    writeFileSync(journalPath, 'unreadable unrelated HOME journal');
    writeFileSync(lockPath, 'unrelated HOME lock');
    const before = [journalPath, lockPath].map((path) => ({ path, bytes: readFileSync(path), inode: lstatSync(path).ino }));
    const result = publishApply(context, {}, { scope: 'project', selectedTargets: ['omp'] });
    assert.equal(result.phases.length, 1);
    assert.equal(result.phases[0].scope, 'project');
    assert.equal(existsSync(join(project, '.omp')), true);
    for (const entry of before) {
      assert.deepEqual(readFileSync(entry.path), entry.bytes);
      assert.equal(lstatSync(entry.path).ino, entry.inode);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('project clean migrates only project-owned schema-1 marker to ownership.json v4', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-project-migration-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home);
  directory(project);
  try {
    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['omp']
    });
    const identity = resolvePublicationProjectContext(context).projectIdentity;
    const state = join(context.stateRoot, 'project-publication', identity);
    directory(state);
    const homeState = publicationStateRoot(home);
    directory(homeState);
    const homeMarkerPath = join(homeState, 'release-marker.json');
    writeFileSync(homeMarkerPath, 'home-sentinel\n', { mode: 0o600 });
    writeFileSync(join(state, 'release-marker.json'), JSON.stringify({
      schema_version: 1, status: 'complete', transaction_type: 'target-publication',
      release_id: 'legacy-project', selected_targets: ['omp'], binding_order: ['.omp'],
      managed_paths: { '.omp': ['agent/owned.md'] }, previous_managed_paths: {},
      build_manifest_path: '.evcrate/build-manifest-omp.json', build_manifest_digest: 'a'.repeat(64),
      transaction_dir: 'release-legacy-project', retained_release_id: null, scope: 'project',
      destination_root: project, durable_state_root: state,
      workspace_root: join(project, '.evcrate-publish-legacy-project'),
      workspace_name: '.evcrate-publish-legacy-project', project_identity: identity, retention: 'none'
    }), { mode: 0o600 });

    const result = recoverPublication(context, {
      scope: 'project', projectIdentity: identity, releaseId: null
    });
    assert.equal(result.action, 'cleaned');
    assert.equal(existsSync(join(state, 'release-marker.json')), false);
    const ownership = JSON.parse(readFileSync(join(state, 'ownership.json'), 'utf8'));
    assert.equal(ownership.schema_version, 4);
    assert.equal(ownership.scope, 'project');
    assert.deepEqual(ownership.managed_hashes, {
      omp: { '.omp': { 'agent/owned.md': null } }
    });
    assert.equal(readFileSync(homeMarkerPath, 'utf8'), 'home-sentinel\n');
    assert.equal(existsSync(join(home, '.evcrate', 'bin')), false);
    assert.equal(existsSync(join(project, '.evcrate-publish-legacy-project')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('project publication preserves HOME harness ownership and custom runtime data', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-project-home-state-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home);
  directory(project);
  try {
    directory(join(home, '.evcrate', 'bin'));
    const controllerSentinel = join(home, '.evcrate', 'bin', 'old-controller');
    writeFileSync(controllerSentinel, 'old\n', { mode: 0o600 });
    chmodSync(controllerSentinel, 0o600);
    const homeContext = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, targets: ['omp'] });
    const homeResult = publishApply(homeContext);
    assert.equal(homeResult.phases.length, 1);
    const homeState = publicationStateRoot(home);
    const beforeOwnership = JSON.parse(readFileSync(join(homeState, 'ownership.json'), 'utf8'));

    const projectContext = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['omp']
    });
    const identity = resolvePublicationProjectContext(projectContext).projectIdentity;
    publishApply(projectContext, {}, { scope: 'project', selectedTargets: ['omp'] });

    const afterOwnership = JSON.parse(readFileSync(join(homeState, 'ownership.json'), 'utf8'));
    assert.deepEqual(afterOwnership.managed_hashes, beforeOwnership.managed_hashes);
    assert.equal(readFileSync(controllerSentinel, 'utf8'), 'old\n');
    assert.equal(recoverPublication(projectContext, {
      scope: 'project', projectIdentity: identity, releaseId: null
    }).action, 'none');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('project preflight rejects an unusable destination without creating publication state', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-project-preflight-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home);
  directory(project);
  try {
    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['omp']
    });
    writeFileSync(join(project, '.omp'), 'occupied\n', { mode: 0o600 });
    assert.throws(
      () => publishApply(context, {}, { scope: 'project', selectedTargets: ['omp'] }),
      (error) => error?.code === 'PATH_UNSAFE'
    );
    const identity = resolvePublicationProjectContext(context).projectIdentity;
    assert.equal(existsSync(publicationStateRoot(home)), false);
    assert.equal(existsSync(join(context.stateRoot, 'project-publication', identity)), false);
    assert.equal(existsSync(join(home, '.evcrate', 'bin')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('publication returns CAS conflict without masking or deleting an external path', () => {
  const home = mkdtempSync(join(tmpdir(), 'evcrate-publication-cas-'));
  try {
    const context = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, targets: ['omp'] });
    let injected = false;
    assert.throws(
      () => publishApply(context, {
        hooks: {
          beforeOperation: (operation) => {
            if (injected) return;
            injected = true;
            directory(dirname(operation.destination));
            writeFileSync(operation.destination, 'external-conflict\n', { mode: 0o600 });
            directory(join(home, '.evcrate', 'bin'));
            writeFileSync(join(home, '.evcrate', 'bin', 'external'), 'keep\n', { mode: 0o600 });
          }
        }
      }),
      (error) => error?.code === 'CAS_CONFLICT'
    );
    assert.equal(readFileSync(join(home, '.evcrate', 'bin', 'external'), 'utf8'), 'keep\n');
    assert.equal(existsSync(join(publicationStateRoot(home), 'publication-journal.json')), false);
    assert.equal(existsSync(join(publicationStateRoot(home), 'release-marker.json')), false);
    assert.equal(existsSync(join(publicationStateRoot(home), 'ownership.json')), false);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('post-first-write CAS conflict leaves intent.json without rollback and preserves user files', () => {
  const home = mkdtempSync(join(tmpdir(), 'evcrate-pub-post-cas-'));
  try {
    const context = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, targets: ['omp'] });
    directory(join(home, '.evcrate'));
    const policy = join(home, '.evcrate', 'advisor-routing.json');
    writeFileSync(policy, policyBytes, { mode: 0o600 });
    const unrelatedSentinel = join(home, 'unrelated.txt');
    writeFileSync(unrelatedSentinel, 'user-data\n', { mode: 0o600 });

    const state = publicationStateRoot(home);
    const plan = publishDryRun(context, { scope: 'home', selectedTargets: ['omp'], changesMode: 'full' });
    const changes = plan.phases.flatMap(({ changes: phaseChanges }) => phaseChanges);
    assert.ok(changes.length > 2);
    const op1 = changes[1];
    const targetConflictPath = join(home, op1.path);
    let injected = false;

    assert.throws(
      () => publishApply(context, {
        hooks: {
          afterOperation: (_op, index) => {
            if (index === 0 && !injected) {
              injected = true;
              directory(join(targetConflictPath, '..'));
              writeFileSync(targetConflictPath, 'external-collision\n', { mode: 0o600 });
            }
          }
        }
      }),
      (error) => error?.code === 'CAS_CONFLICT'
    );

    assert.equal(existsSync(join(state, 'intent.json')), true);
    assert.equal(existsSync(join(state, 'ownership.json')), false);
    assert.equal(readFileSync(targetConflictPath, 'utf8'), 'external-collision\n');
    assert.equal(readFileSync(policy).equals(policyBytes), true);
    assert.equal(readFileSync(unrelatedSentinel, 'utf8'), 'user-data\n');

    const cleaned = recoverPublication(context);
    assert.equal(cleaned.action, 'cleaned');
    assert.equal(existsSync(join(state, 'intent.json')), false);
    assert.equal(readFileSync(targetConflictPath, 'utf8'), 'external-collision\n');
    assert.equal(readFileSync(policy).equals(policyBytes), true);
    assert.equal(readFileSync(unrelatedSentinel, 'utf8'), 'user-data\n');
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test('publishApply auto-creates homeRoot when missing on disk', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-missing-home-'));
  const home = join(root, 'non-existent-home');
  try {
    const context = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, targets: ['omp'] });
    assert.equal(existsSync(home), false);
    const dryRunResult = publishDryRun(context);
    assert.equal(existsSync(home), false);
    assert.equal(dryRunResult.phases.length, 1);

    const applyResult = publishApply(context);
    assert.equal(existsSync(home), true);
    assert.equal(lstatSync(home).isDirectory(), true);
    assert.equal(typeof applyResult.phases[0].releaseId, 'string');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

for (const scope of ['home', 'project']) {
  test(`${scope} selected harness updates preserve unselected ownership and bytes`, () => {
    const root = mkdtempSync(join(tmpdir(), 'evcrate-selected-ownership-'));
    const home = join(root, 'home');
    const project = join(root, 'project');
    directory(home); directory(project);
    try {
      const initial = resolveInvocationContext({ packageRoot, home, projectRoot: project, targets: ['codex', 'omp'] });
      publishApply(initial, {}, { scope, selectedTargets: ['codex', 'omp'] });
      const state = scope === 'home' ? publicationStateRoot(home)
        : join(initial.stateRoot, 'project-publication', resolvePublicationProjectContext(initial).projectIdentity);
      const before = JSON.parse(readFileSync(join(state, 'ownership.json'), 'utf8'));
      const destination = scope === 'home' ? home : project;
      const entries = Object.entries(before.managed_hashes.codex).flatMap(([binding, files]) =>
        Object.keys(files).map((path) => {
          const absolute = path === binding ? join(destination, binding) : join(destination, binding, path);
          return { absolute, bytes: readFileSync(absolute), inode: lstatSync(absolute).ino };
        }));
      const selected = resolveInvocationContext({ packageRoot, home, projectRoot: project, targets: ['omp'] });
      publishApply(selected, {}, { scope, selectedTargets: ['omp'] });
      const after = JSON.parse(readFileSync(join(state, 'ownership.json'), 'utf8'));
      assert.equal(after.schema_version, 4);
      assert.deepEqual(after.managed_hashes.codex, before.managed_hashes.codex);
      for (const entry of entries) {
        assert.deepEqual(readFileSync(entry.absolute), entry.bytes);
        assert.equal(lstatSync(entry.absolute).ino, entry.inode);
      }
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}

test('publishApply converts v2 HOME marker with distinct shared and harness retained release IDs to ownership.json v4', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-pub-v2-retained-'));
  const home = join(root, 'home');
  directory(home);
  try {
    const state = publicationStateRoot(home);
    directory(join(state, 'release-rel-shared', 'backups'));
    writeFileSync(join(state, 'release-rel-shared', 'backups', '0'), 'backup-shared');
    directory(join(state, 'release-rel-harness', 'backups'));
    writeFileSync(join(state, 'release-rel-harness', 'backups', '0'), 'backup-harness');

    const v2Marker = {
      schema_version: 2,
      transaction_type: 'target-publication',
      scope: 'home',
      records: {
        shared: {
          phase: 'shared', scope: 'home', status: 'complete', release_id: 'rel-shared',
          selected_targets: [], binding_order: ['.evcrate/bin'],
          managed_paths: {}, previous_managed_paths: {},
          build_manifest_path: '.evcrate/build-manifest.json', build_manifest_digest: 'a'.repeat(64),
          transaction_dir: 'release-rel-shared', retained_release_id: 'rel-shared',
          destination_root: resolve(home), durable_state_root: resolve(state),
          workspace_root: resolve(state, 'release-rel-shared'), workspace_name: 'release-rel-shared',
          project_identity: null, retention: 'bounded-one-home-release'
        },
        harness: {
          phase: 'harness', scope: 'home', status: 'complete', release_id: 'rel-harness',
          selected_targets: ['omp'], binding_order: ['.omp'],
          managed_paths: { omp: { '.omp': ['AGENTS.md'] } }, previous_managed_paths: {},
          build_manifest_path: '.evcrate/build-manifest.json', build_manifest_digest: 'a'.repeat(64),
          transaction_dir: 'release-rel-harness', retained_release_id: 'rel-harness',
          destination_root: resolve(home), durable_state_root: resolve(state),
          workspace_root: resolve(state, 'release-rel-harness'), workspace_name: 'release-rel-harness',
          project_identity: null, retention: 'bounded-one-home-release'
        }
      }
    };
    writeAtomicFile(join(state, 'release-marker.json'), canonicalJsonBytes(v2Marker));

    const context = resolveInvocationContext({ packageRoot, home, targets: ['omp'] });
    const result1 = publishApply(context);
    assert.equal(typeof result1.phases[0].releaseId, 'string');
    assert.equal(existsSync(join(state, 'release-marker.json')), false);
    assert.equal(existsSync(join(state, 'release-rel-shared')), false);
    assert.equal(existsSync(join(state, 'release-rel-harness')), false);
    const ownership = JSON.parse(readFileSync(join(state, 'ownership.json'), 'utf8'));
    assert.equal(ownership.schema_version, 4);

    // Subsequent publish succeeds idempotently.
    const result2 = publishApply(context);
    assert.equal(typeof result2.phases[0].releaseId, 'string');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
