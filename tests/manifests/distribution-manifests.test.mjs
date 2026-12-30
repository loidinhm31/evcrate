import assert from 'node:assert/strict';
import { chmodSync, cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import {
  buildManifestBytes, loadSelectedManifests,
  loadTargetManifest, loadTargetManifestRegistry, manifestAdapterHashes, manifestSourceHashes,
  publishApply, readBuildManifest, resolveCurrentPublicationBuild, resolveInvocationContext,
  validateBuildManifest, validateManifestSet, verifyBuild, verifyOutputHashes
} from '../../dist/index.js';

const packageRoot = process.cwd();
const registryPath = join(packageRoot, '.evcrate', 'targets', 'manifest.json');
const temporaryRoots = [];
function temporaryDirectory() {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-manifest-'));
  temporaryRoots.push(root);
  return root;
}
function code(errorCode) {
  return (error) => error?.code === errorCode;
}
afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test('schema-2 registry selection and input hashes follow persisted target declarations', () => {
  const registry = loadTargetManifestRegistry(registryPath);
  assert.equal(loadSelectedManifests(registry, ['agy'])[0].name, 'antigravity');
  assert.deepEqual(
    loadSelectedManifests(registry, ['copilot', 'pi', 'claude', 'codex']).map(({ id }) => id),
    ['claude', 'codex', 'copilot', 'pi']
  );
  assert.throws(() => loadSelectedManifests(registry, ['not-a-target']), code('CAPABILITY_UNSUPPORTED'));
  assert.throws(() => loadSelectedManifests(registry, ['gemini']), code('CAPABILITY_UNSUPPORTED'));
  const manifests = [...registry.targets.values()];
  assert.ok(Object.keys(manifestSourceHashes(manifests)).length > 0);
  assert.ok(Object.keys(manifestAdapterHashes(manifests, packageRoot)).length > 0);
});

test('verified build checks complete metadata and independent harness roots', () => {
  const root = temporaryDirectory();
  const manifestPath = join(root, '.evcrate', 'build-manifest.json');
  mkdirSync(join(root, '.evcrate'), { recursive: true });
  const outputRoots = Object.fromEntries([
    '.agents/skills', '.antigravity', '.claude', '.codex', '.copilot',
    '.omp', '.pi', 'AGENTS.md'
  ].map((name) => [name, join(packageRoot, '.evcrate', 'source', name)]));
  writeFileSync(manifestPath, buildManifestBytes({
    sourceHashes: {}, adapterHashes: {},
    owners: {}, outputRoots, validation: { complete: true, symlinks: 'rejected', target_registry: 'validated' }, homePolicy: {}
  }));
  assert.equal(verifyBuild({ manifestPath, outputRoots, sourceHashes: {}, adapterHashes: {} }).schema_version, 3);
  assert.throws(() => verifyBuild({ manifestPath, outputRoots: { ...outputRoots, '.wrong': outputRoots['.claude'] } }), code('PUBLICATION_FAILED'));
});



test('manifest adapters must be regular files', () => {
  const root = temporaryDirectory();
  const manifestDirectory = join(root, '.evcrate', 'targets', 'claude');
  mkdirSync(manifestDirectory, { recursive: true });
  mkdirSync(join(root, 'adapter'));
  writeFileSync(join(manifestDirectory, 'manifest.json'), JSON.stringify({
    schema_version: 2, name: 'claude', adapter: 'adapter', adapter_sources: [],
    output_root: '.claude', additional_roots: [], project_docs: [], patches: [],
    home_policy: { bindings: { '.claude': '.claude' }, preserve_paths: {}, promotion_order: 40 }
  }));
  assert.throws(() => loadTargetManifest(join(manifestDirectory, 'manifest.json'), 'claude'), code('PATH_UNSAFE'));
});
test('manifest patches stay inside the declared source and output boundaries', () => {
  const root = temporaryDirectory();
  const directory = join(root, '.evcrate', 'targets', 'claude');
  mkdirSync(join(directory, 'patches'), { recursive: true });
  writeFileSync(join(directory, 'patches', 'update.json'), '{}');
  writeFileSync(join(directory, 'outside.json'), '{}');
  const base = {
    schema_version: 2, name: 'claude', adapter: null, adapter_sources: [],
    output_roots: ['.claude'], project_docs: [], owned_paths: [],
    home_policy: { bindings: { '.claude': '.claude' }, preserve_paths: {}, promotion_order: 40 }
  };
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify({
    ...base, patches: [{ source: 'outside.json', destination: '.claude/settings.json', keys: ['hooks'] }]
  }));
  assert.throws(() => loadTargetManifest(join(directory, 'manifest.json'), 'claude'), code('PROTOCOL_INVALID'));
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify({
    ...base, patches: [{ source: 'patches/update.json', destination: '.other/settings.json', keys: ['hooks'] }]
  }));
  assert.throws(() => loadTargetManifest(join(directory, 'manifest.json'), 'claude'), code('PROTOCOL_INVALID'));
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify({
    ...base, patches: [
      { source: 'patches/update.json', destination: '.claude/settings.json', keys: ['hooks'] },
      { source: 'patches/update.json', destination: '.claude/settings.json', keys: ['hooks'] }
    ]
  }));
  assert.throws(() => loadTargetManifest(join(directory, 'manifest.json'), 'claude'), code('PROTOCOL_INVALID'));
  writeFileSync(join(directory, 'manifest.json'), JSON.stringify({
    ...base, patches: [{ source: 'patches/update.json', destination: '.claude/settings.json', keys: ['\ud800'] }]
  }));
  assert.throws(() => loadTargetManifest(join(directory, 'manifest.json'), 'claude'), code('PROTOCOL_INVALID'));
});

test('manifest-set validation rejects nested output ownership', () => {
  const root = temporaryDirectory();
  const first = join(root, '.evcrate', 'targets', 'claude');
  const second = join(root, '.evcrate', 'targets', 'codex');
  mkdirSync(first, { recursive: true }); mkdirSync(second, { recursive: true });
  const manifest = (name, output) => ({
    schema_version: 2, name, adapter: null, adapter_sources: [], output_roots: [output],
    project_docs: [], owned_paths: [], patches: [],
    home_policy: { bindings: { [output]: `${output}-home` }, preserve_paths: {}, promotion_order: 40 }
  });
  writeFileSync(join(first, 'manifest.json'), JSON.stringify(manifest('claude', 'owned')));
  writeFileSync(join(second, 'manifest.json'), JSON.stringify(manifest('codex', 'owned/nested')));
  const loaded = [
    loadTargetManifest(join(first, 'manifest.json')),
    loadTargetManifest(join(second, 'manifest.json'))
  ];
  assert.throws(() => validateManifestSet(loaded), code('PROTOCOL_INVALID'));
});

test('build manifest reader accepts documents up to its declared bound', () => {
  const root = temporaryDirectory();
  const directory = join(root, '.evcrate');
  mkdirSync(directory);
  writeFileSync(join(directory, 'build-manifest.json'), JSON.stringify({
    schema_version: 3, source_hashes: {}, adapter_hashes: {},
    owners: Object.fromEntries(Array.from({ length: 3000 }, (_, index) => [`files/${index}.md`, 'baseline'])),
    output_hashes: {}, validation: { complete: true, symlinks: 'rejected', target_registry: 'validated' }, home_policy: {}
  }));
  assert.equal(readBuildManifest(join(directory, 'build-manifest.json')).validation.complete, true);
});
test('build manifest validator rejects unsafe keys and incomplete shape', () => {
  const digest = 'a'.repeat(64);
  const value = {
    schema_version: 3, source_hashes: { '../escape': digest }, adapter_hashes: {},
    owners: {}, output_hashes: {}, validation: { complete: true, symlinks: 'rejected', target_registry: 'validated' }, home_policy: {}
  };
  assert.throws(() => validateBuildManifest(value), code('PROTOCOL_INVALID'));
  const valid = { ...value, source_hashes: { 'source/file': digest } };
  assert.equal(validateBuildManifest(valid).schema_version, 3);
  for (const schema_version of [1, 2]) {
    assert.throws(() => validateBuildManifest({ ...valid, schema_version }),
      (error) => error.code === 'PROTOCOL_INVALID' && /regenerate/u.test(error.detail));
  }
  assert.throws(() => validateBuildManifest({ ...valid, controller_hashes: {} }), code('PROTOCOL_INVALID'));
  assert.throws(() => validateBuildManifest({ ...valid, validation: { ...valid.validation, advisor_controller: 'validated' } }), code('PROTOCOL_INVALID'));
});
test('resource roots reject sensitive metadata declarations', () => {
  const root = temporaryDirectory();
  const canonical = join(root, '.evcrate', 'source', '.claude');
  const targetDirectory = join(root, '.evcrate', 'targets', 'claude');
  mkdirSync(canonical, { recursive: true });
  for (const name of ['agents', 'commands', 'hooks', 'skills', 'workflows']) mkdirSync(join(canonical, name));
  mkdirSync(targetDirectory, { recursive: true });
  writeFileSync(join(targetDirectory, 'manifest.json'), JSON.stringify({
    schema_version: 2, name: 'claude', adapter: null, adapter_sources: [], output_root: '.claude',
    additional_roots: [], project_docs: [], patches: [],
    home_policy: { bindings: { '.claude': '.claude' }, preserve_paths: {}, promotion_order: 1 }
  }));
  const registryPath = join(root, '.evcrate', 'targets', 'manifest.json');
  writeFileSync(registryPath, JSON.stringify({
    schema_version: 2,
    resource_roots: { skill: '.git', agent: 'agents', command: 'commands', hook: 'hooks', workflow: 'workflows' },
    targets: { claude: 'claude/manifest.json' }
  }));
  assert.throws(() => loadTargetManifestRegistry(registryPath), code('PROTOCOL_INVALID'));
});

test('verifyBuild subsetKeys verifies only selected outputs while full verify catches all', () => {
  const root = temporaryDirectory();
  const manifestPath = join(root, '.evcrate', 'build-manifest.json');
  const dirA = join(root, 'a');
  const dirB = join(root, 'b');
  mkdirSync(join(root, '.evcrate'), { recursive: true });
  mkdirSync(dirA, { recursive: true });
  mkdirSync(dirB, { recursive: true });
  writeFileSync(join(dirA, 'a.txt'), 'alpha\n');
  writeFileSync(join(dirB, 'b.txt'), 'beta\n');
  const outputRoots = { '.a': dirA, '.b': dirB };
  writeFileSync(manifestPath, buildManifestBytes({
    sourceHashes: {}, adapterHashes: {},
    owners: {}, outputRoots, validation: { complete: true, symlinks: 'rejected', target_registry: 'validated' }, homePolicy: {}
  }));
  // Tamper only .b (unselected).
  writeFileSync(join(dirB, 'b.txt'), 'tampered\n');
  assert.equal(verifyBuild({ manifestPath, outputRoots, subsetKeys: new Set(['.a']) }).schema_version, 3);
  assert.throws(() => verifyBuild({ manifestPath, outputRoots }), code('PUBLICATION_FAILED'));
  assert.throws(() => verifyBuild({ manifestPath, outputRoots, subsetKeys: new Set(['.b']) }), code('PUBLICATION_FAILED'));
  assert.throws(() => verifyBuild({ manifestPath, outputRoots, subsetKeys: new Set(['.missing']) }), code('PUBLICATION_FAILED'));
  // Empty subsetKeys must fail closed rather than silently skipping verification.
  assert.throws(() => verifyOutputHashes(readBuildManifest(manifestPath), outputRoots, new Set()), code('PUBLICATION_FAILED'));
  assert.throws(() => verifyBuild({ manifestPath, outputRoots, subsetKeys: new Set() }), code('PUBLICATION_FAILED'));
});

test('resolveCurrentPublicationBuild and publishApply enforce selected-target subset hashing and full key equality', () => {
  const pkg = temporaryDirectory();
  const evcrateDir = join(pkg, '.evcrate');
  const targetsDir = join(evcrateDir, 'targets');
  const sourceDir = join(evcrateDir, 'source');
  const canonicalSourceRoot = join(sourceDir, '.claude');
  cpSync(join(packageRoot, '.evcrate', 'targets'), targetsDir, { recursive: true });
  for (const resourceRoot of ['skills', 'agents', 'commands', 'hooks', 'workflows']) {
    mkdirSync(join(canonicalSourceRoot, resourceRoot), { recursive: true });
  }

  const targetRegistryPath = join(targetsDir, 'manifest.json');
  const registry = loadTargetManifestRegistry(targetRegistryPath);
  const manifests = [...registry.targets.values()];
  const outputRoots = {};
  const homePolicy = {};
  for (const manifest of manifests) {
    homePolicy[manifest.name] = {
      bindings: { ...manifest.homePolicy.bindings },
      preserve_paths: Object.fromEntries(
        Object.entries(manifest.homePolicy.preservePaths).map(([root, paths]) => [root, [...paths]])
      ),
      promotion_order: manifest.homePolicy.promotionOrder,
      ...(manifest.homePolicy.rejectUnmanagedCollisions ? { reject_unmanaged_collisions: true } : {}),
      ...(manifest.homePolicy.publicationRules.length ? { publication_rules: [...manifest.homePolicy.publicationRules] } : {})
    };
    for (const root of manifest.outputRoots) {
      const diskPath = join(sourceDir, root === '.claude' ? '.claude-projection' : root);
      mkdirSync(diskPath, { recursive: true });
      outputRoots[root] = diskPath;
    }
    for (const doc of manifest.projectDocs) {
      const diskPath = join(sourceDir, doc);
      mkdirSync(join(diskPath, '..'), { recursive: true });
      writeFileSync(diskPath, `${doc}\n`);
      outputRoots[doc] = diskPath;
    }
  }
  const claudeOut = outputRoots['.claude'];
  const ompOut = outputRoots['.omp'];
  writeFileSync(join(claudeOut, 'claude.md'), 'claude clean\n');
  writeFileSync(join(ompOut, 'omp.md'), 'omp clean\n');

  const manifestPath = join(evcrateDir, 'build-manifest.json');
  writeFileSync(manifestPath, buildManifestBytes({
    sourceHashes: {}, adapterHashes: {},
    owners: { '.claude/claude.md': 'claude', '.omp/omp.md': 'omp' },
    outputRoots,
    validation: { complete: true, symlinks: 'rejected', target_registry: 'validated' },
    homePolicy
  }));

  const baseOptions = {
    packageRoot: pkg,
    canonicalSourceRoot,
    targetRegistryPath,
    mode: 'consumer'
  };
  const project = temporaryDirectory();
  const home = temporaryDirectory();
  const state = temporaryDirectory();

  // Baseline passes.
  assert.equal(resolveCurrentPublicationBuild({ ...baseOptions, selectedTargets: ['omp'] }).selectedManifests.length, 1);

  // Tamper unselected target (.claude): single-target omp verify + publishApply succeed,
  // while full verifyBuild and all-target resolveCurrentPublicationBuild fail.
  writeFileSync(join(claudeOut, 'claude.md'), 'claude tampered\n');
  assert.equal(resolveCurrentPublicationBuild({ ...baseOptions, selectedTargets: ['omp'] }).selectedManifests[0].id, 'omp');
  const ompCtx = resolveInvocationContext({ packageRoot: pkg, cwd: project, home, stateHome: state, projectRoot: project, targets: ['omp'] });
  const applied = publishApply(ompCtx, {}, { scope: 'project', selectedTargets: ['omp'] });
  assert.equal(applied.phases[0].status, 'committed');
  assert.equal(readFileSync(join(project, '.omp', 'omp.md'), 'utf8'), 'omp clean\n');
  const allTargetIds = manifests.map(({ id }) => id);
  assert.throws(() => resolveCurrentPublicationBuild({ ...baseOptions, selectedTargets: allTargetIds }), code('PUBLICATION_FAILED'));
  assert.throws(() => verifyBuild({ manifestPath, outputRoots }), code('PUBLICATION_FAILED'));

  // Tamper selected target (.omp): single-target verify and publishApply both fail.
  writeFileSync(join(ompOut, 'omp.md'), 'omp tampered\n');
  assert.throws(() => resolveCurrentPublicationBuild({ ...baseOptions, selectedTargets: ['omp'] }), code('PUBLICATION_FAILED'));
  assert.throws(() => publishApply(ompCtx, {}, { scope: 'project', selectedTargets: ['omp'] }), code('PUBLICATION_FAILED'));

  // Restore .omp and tamper copilot's projectDoc (.github/copilot-instructions.md):
  // omp ignores it, while selecting copilot fails subset verification.
  writeFileSync(join(ompOut, 'omp.md'), 'omp clean\n');
  const copilotDoc = outputRoots['.github/copilot-instructions.md'];
  assert.ok(copilotDoc);
  const originalCopilotDoc = readFileSync(copilotDoc, 'utf8');
  writeFileSync(copilotDoc, 'copilot doc tampered\n');
  assert.equal(resolveCurrentPublicationBuild({ ...baseOptions, selectedTargets: ['omp'] }).selectedManifests[0].id, 'omp');
  assert.throws(() => resolveCurrentPublicationBuild({ ...baseOptions, selectedTargets: ['copilot'] }), code('PUBLICATION_FAILED'));
  writeFileSync(copilotDoc, originalCopilotDoc);

  // Remove unselected .claude root: key equality must reject missing root.
  rmSync(claudeOut, { recursive: true, force: true });
  assert.throws(() => resolveCurrentPublicationBuild({ ...baseOptions, selectedTargets: ['omp'] }), code('PUBLICATION_FAILED'));
});

test('project preflight failure cleans empty project-publication parent and preserves siblings', () => {
  const root = temporaryDirectory();
  const home = join(root, 'home');
  const stateClean = join(root, 'state-clean');
  const stateSibling = join(root, 'state-sibling');
  const project = join(root, 'project');
  mkdirSync(home, { recursive: true });
  mkdirSync(stateClean, { recursive: true });
  mkdirSync(join(stateSibling, 'project-publication', 'other-project'), { recursive: true });
  mkdirSync(project, { recursive: true });
  writeFileSync(join(project, '.omp'), 'not-a-directory');

  const cleanCtx = resolveInvocationContext({ packageRoot, cwd: project, home, stateHome: stateClean, projectRoot: project, targets: ['omp'] });
  assert.throws(() => publishApply(cleanCtx, {}, { scope: 'project', selectedTargets: ['omp'] }), code('PATH_UNSAFE'));
  assert.equal(existsSync(join(stateClean, 'project-publication')), false);

  const siblingCtx = resolveInvocationContext({ packageRoot, cwd: project, home, stateHome: stateSibling, projectRoot: project, targets: ['omp'] });
  assert.throws(() => publishApply(siblingCtx, {}, { scope: 'project', selectedTargets: ['omp'] }), code('PATH_UNSAFE'));
  assert.equal(existsSync(join(stateSibling, 'project-publication', 'other-project')), true);
});
