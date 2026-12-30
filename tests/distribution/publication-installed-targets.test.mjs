import test from 'node:test';
import assert from 'node:assert/strict';
import {
  lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import entry from '../../dist/index.js';
import publication from '../../dist/distribution/publication.js';
import { installedPublicationTargets } from '../../dist/distribution/publication-installed-targets.js';
import { createSyntheticPackage } from './synthetic-package-fixture.mjs';

const { publicationStateRoot, publishDryRun, resolveInvocationContext, resolvePublicationProjectContext } = entry;
let packageRoot;
let synth;
test.before(() => {
  synth = createSyntheticPackage({ activeTargets: ['claude'], filesPerTarget: 3 });
  packageRoot = synth.packageRoot;
});
test.after(() => synth?.cleanup());
const RELEASE = 'earlier';

/** A context with a temp home, state folder and project, and the state root of each scope. */
function setup(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'evcrate-installed-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [home, state, project] = ['home', 'state', 'project'].map((name) => join(root, name));
  for (const path of [home, state, project]) mkdirSync(path, { mode: 0o700 });
  const context = resolveInvocationContext({
    packageRoot, cwd: project, projectRoot: project, targets: ['claude'],
    env: { EVCRATE_HOME: home, EVCRATE_STATE_HOME: state }
  });
  const identity = resolvePublicationProjectContext(context).projectIdentity;
  return {
    root, home, project, context, identity,
    states: { home: publicationStateRoot(home), project: join(context.stateRoot, 'project-publication', identity) }
  };
}

function writeState(stateRoot, name, content) {
  mkdirSync(stateRoot, { recursive: true, mode: 0o700 });
  writeFileSync(join(stateRoot, name), typeof content === 'string' ? content : JSON.stringify(content), { mode: 0o600 });
}

/** The fields that every marker version records about where and what it published. */
function location(env, scope) {
  const workspace = scope === 'home' ? `release-${RELEASE}` : `.evcrate-publish-${RELEASE}`;
  const destination = scope === 'home' ? env.home : env.project;
  return {
    destination_root: destination, durable_state_root: env.states[scope],
    workspace_root: join(scope === 'home' ? env.states.home : destination, workspace), workspace_name: workspace,
    project_identity: scope === 'home' ? null : env.identity,
    retention: scope === 'home' ? 'bounded-one-home-release' : 'none'
  };
}

const release = (selected, bindings, managed) => ({
  status: 'complete', release_id: RELEASE, selected_targets: selected, binding_order: bindings,
  managed_paths: managed, previous_managed_paths: {},
  build_manifest_path: '.evcrate/build-manifest.json', build_manifest_digest: 'a'.repeat(64),
  transaction_dir: `release-${RELEASE}`, retained_release_id: null
});

const flatMarker = (env, scope, ...content) => ({
  schema_version: 1, transaction_type: 'target-publication', ...release(...content),
  ...(scope === 'project' ? { scope, ...location(env, scope) } : {})
});

function phasedMarker(env, version, scope, ...content) {
  const record = { phase: 'harness', scope, ...release(...content), ...location(env, scope) };
  const shared = { ...record, phase: 'shared', selected_targets: [], binding_order: ['.evcrate/bin'], managed_paths: {} };
  return {
    schema_version: version, transaction_type: 'target-publication', scope,
    records: version === 2 && scope === 'home' ? { shared, harness: record } : { harness: record }
  };
}

/** Every path below a folder with its content, so that a write of any kind shows. */
function snapshot(root) {
  return Object.fromEntries(readdirSync(root, { recursive: true }).sort().map((path) => {
    const stat = lstatSync(join(root, path));
    return [path, stat.isFile() ? `${stat.mtimeMs} ${readFileSync(join(root, path), 'utf8')}` : 'folder'];
  }));
}

/** Both the reader and the dry run must refuse with this code, and the reader must leave everything as it was. */
function assertRefused(env, scope, code) {
  const before = snapshot(env.root);
  const request = {
    scope, selectedTargets: env.context.selectedTargetIds, ...(scope === 'project' ? { projectIdentity: env.identity } : {})
  };
  assert.throws(() => publishDryRun(env.context, request), { code });
  assert.throws(() => installedPublicationTargets(env.context, scope), { code });
  assert.deepEqual(snapshot(env.root), before);
}

test('no harness is installed without a marker, even when its settings file exists', (t) => {
  const env = setup(t);
  for (const root of [env.home, env.project]) {
    mkdirSync(join(root, '.claude'));
    writeFileSync(join(root, '.claude', 'settings.json'), '{}');
  }
  const before = snapshot(env.root);
  assert.deepEqual(installedPublicationTargets(env.context, 'home'), []);
  assert.deepEqual(installedPublicationTargets(env.context, 'project'), []);
  assert.deepEqual(snapshot(env.root), before);
});

const RETIRED = ['antigravity', 'gemini', 'claude'];
const CASES = [
  ['a version 1 home marker', 'home', (env) => flatMarker(env, 'home',
    RETIRED, ['.evcrate/bin', '.gemini', '.gemini/config', '.claude'],
    { '.antigravity': ['AGENTS.md'], '.claude': ['settings.json'] }), ['claude', 'antigravity']],
  ['a version 1 project marker', 'project', (env) => flatMarker(env, 'project',
    ['omp', 'claude'], ['.omp', '.claude'], { '.omp': ['agent/owned.md'], '.claude': [] }), ['omp']],
  ['a version 2 home marker', 'home', (env) => phasedMarker(env, 2, 'home',
    RETIRED, ['.gemini', '.gemini/config', '.claude'], {
      gemini: { '.gemini': ['commands/worktree.toml'] }, claude: { '.claude': [] },
      antigravity: { '.gemini/config': ['AGENTS.md'] }
    }), ['antigravity']],
  ['a version 2 project marker', 'project', (env) => phasedMarker(env, 2, 'project',
    ['gemini', 'claude'], ['.gemini', 'GEMINI.md', '.claude'], {
      gemini: { 'GEMINI.md': ['GEMINI.md'] }, claude: { '.claude': ['settings.json'] }
    }), ['claude']],
  ['a version 3 home marker', 'home', (env) => phasedMarker(env, 3, 'home',
    ['vscode', 'claude'], ['.claude', '.evcrate-vscode'], {
      vscode: { '.evcrate-vscode': ['plugin.json'] }, claude: { '.claude': ['settings.json'] }
    }), ['claude', 'vscode']],
  ['a version 3 project marker', 'project', (env) => phasedMarker(env, 3, 'project',
    ['codex', 'pi'], ['.codex', '.agents/skills', 'AGENTS.md', '.pi'], {
      codex: { 'AGENTS.md': ['AGENTS.md'] }, pi: { '.pi': [] }
    }), ['codex']]
];

for (const [name, scope, marker, expected] of CASES) {
  test(`${name} gives the harnesses that own at least one path, and nothing is written`, (t) => {
    const env = setup(t);
    writeState(env.states[scope], 'release-marker.json', marker(env));
    const before = snapshot(env.root);
    assert.deepEqual(installedPublicationTargets(env.context, scope), expected);
    assert.deepEqual(installedPublicationTargets(env.context, scope === 'home' ? 'project' : 'home'), []);
    assert.deepEqual(snapshot(env.root), before);
  });
}

const CLAUDE = [['claude'], ['.claude'], { claude: { '.claude': ['settings.json'] } }];
const inRecord = (marker, change) => {
  Object.assign(marker.records.harness, change);
  return marker;
};

for (const [name, scope, code, marker] of [
  ['is not JSON', 'home', 'PUBLICATION_FAILED', () => '{'],
  ['is not JSON', 'project', 'PUBLICATION_FAILED', () => '{'],
  ['has an unknown version', 'home', 'PUBLICATION_FAILED', (env) => ({
    ...phasedMarker(env, 3, 'home', ...CLAUDE), schema_version: 9
  })],
  ['belongs to a project', 'home', 'PATH_UNSAFE', (env) => phasedMarker(env, 3, 'project', ...CLAUDE)],
  ['belongs to the home', 'project', 'PATH_UNSAFE', (env) => phasedMarker(env, 3, 'home', ...CLAUDE)],
  ['is of version 1 and belongs to a project', 'home', 'RECOVERY_FAILED', (env) => flatMarker(env, 'project',
    ['claude'], ['.claude'], { '.claude': ['settings.json'] })],
  ['is of version 1 and belongs to the home', 'project', 'PATH_UNSAFE', (env) => flatMarker(env, 'home',
    ['claude'], ['.evcrate/bin', '.claude'], { '.claude': ['settings.json'] })],
  ['is for another folder', 'project', 'PATH_UNSAFE', (env) => inRecord(phasedMarker(env, 3, 'project', ...CLAUDE), {
    destination_root: env.home, workspace_root: join(env.home, `.evcrate-publish-${RELEASE}`)
  })],
  ['records an unfinished publish', 'home', 'RECOVERY_FAILED',
    (env) => inRecord(phasedMarker(env, 3, 'home', ...CLAUDE), { status: 'promoting' })],
  ['records an unfinished publish', 'project', 'RECOVERY_FAILED',
    (env) => inRecord(phasedMarker(env, 2, 'project', ...CLAUDE), { status: 'promoting' })]
]) {
  test(`a ${scope} marker that ${name} fails with the error of the dry run`, (t) => {
    const env = setup(t);
    writeState(env.states[scope], 'release-marker.json', marker(env));
    assertRefused(env, scope, code);
  });
}

for (const scope of ['home', 'project']) {
  test(`a ${scope} publish journal fails with the error of the dry run`, (t) => {
    const env = setup(t);
    writeState(env.states[scope], 'publication-journal.json', '{');
    assertRefused(env, scope, 'RECOVERY_FAILED');
  });
}

test('the package entry point exports the same publication names as before the reader was added', () => {
  const names = Object.keys(publication);
  assert.deepEqual(names.filter((name) => Object.hasOwn(entry, name)).sort(), [
    'MAX_RETAINED_RELEASE_AGE_MS', 'MAX_RETAINED_RELEASE_BYTES', 'PUBLICATION_STATE_DIRECTORY',
    'cleanPublication', 'defaultPublicationHandler', 'publicationStateRoot', 'publishApply', 'publishDryRun', 'recoverPublication'
  ]);
  assert.deepEqual(names.filter((name) => !Object.hasOwn(entry, name)).sort(), [
    'assertProjectMarkerBinding', 'homePriorOwnership', 'markerPath', 'projectPriorOwnership', 'projectStateRoot'
  ]);
  assert.equal(Object.hasOwn(entry, 'installedPublicationTargets'), false);
});
