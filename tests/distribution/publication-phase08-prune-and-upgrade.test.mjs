import test from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync,
  rmSync, symlinkSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import {
  PERSISTED_TARGETS, createPublicationPlanSet, publishApply, publishDryRun,
  publicationStateRoot, resolveInvocationContext, resolvePublicationProjectContext
} from '../../dist/index.js';
import { createSyntheticPackage } from './synthetic-package-fixture.mjs';
import { renderResult } from '../../dist/cli/output.js';
import {
  validatePublishApplyResultPayload, validatePublishDryRunResultPayload
} from '../../dist/protocol/publication-payloads.js';
import { readOptionalOwnership } from '../../dist/distribution/publication-state.js';

let packageRoot;
let synth;
test.before(() => {
  synth = createSyntheticPackage({ activeTargets: PERSISTED_TARGETS, filesPerTarget: 4 });
  packageRoot = synth.packageRoot;
});
test.after(() => synth?.cleanup());

function directory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
}

function userFile(root, relativePath, content) {
  const full = join(root, relativePath);
  directory(dirname(full));
  writeFileSync(full, content);
  return full;
}

function recordedMarker(destination, state, scope, selected, bindings, ownership, projectIdentity = null, status = 'complete') {
  const release = 'predecessor';
  const workspaceName = scope === 'home' ? `release-${release}` : `.evcrate-publish-${release}`;
  const harness = {
    phase: 'harness', scope, status, release_id: release,
    selected_targets: selected, binding_order: bindings,
    managed_paths: ownership, previous_managed_paths: structuredClone(ownership),
    build_manifest_path: '.evcrate/build-manifest.json', build_manifest_digest: 'a'.repeat(64),
    transaction_dir: `release-${release}`, retained_release_id: null,
    destination_root: resolve(destination), durable_state_root: resolve(state),
    workspace_root: join(scope === 'home' ? state : destination, workspaceName),
    workspace_name: workspaceName, project_identity: projectIdentity,
    retention: scope === 'home' ? 'bounded-one-home-release' : 'none'
  };
  return {
    schema_version: 2, transaction_type: 'target-publication', scope,
    records: scope === 'home' ? {
      shared: { ...harness, phase: 'shared', selected_targets: [], binding_order: ['.evcrate/bin'],
        managed_paths: {}, previous_managed_paths: {} },
      harness
    } : { harness }
  };
}

function retiredCleanupFixture(scope) {
  const root = mkdtempSync(join(tmpdir(), `evcrate-retired-${scope}-`));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home);
  directory(project);
  const stateHome = join(home, '.local', 'state', 'evcrate');
  const context = resolveInvocationContext({
    packageRoot, cwd: packageRoot, home, projectRoot: project, stateHome, targets: ['antigravity']
  });
  const destination = scope === 'home' ? home : project;
  const identity = scope === 'home' ? null : resolvePublicationProjectContext(context).projectIdentity;
  const state = scope === 'home' ? publicationStateRoot(home)
    : join(context.stateRoot, 'project-publication', identity);
  directory(state);
  const activeBinding = scope === 'home' ? '.gemini/config' : '.antigravity';
  const ownership = {
    antigravity: { [activeBinding]: ['AGENTS.md'] },
    gemini: { '.gemini': ['commands/worktree.toml'],
      ...(scope === 'project' ? { 'GEMINI.md': ['GEMINI.md'] } : {}) }
  };
  const marker = recordedMarker(
    destination, state, scope, ['antigravity', 'gemini'],
    scope === 'home' ? ['.gemini', activeBinding] : [activeBinding, '.gemini', 'GEMINI.md'],
    ownership, identity
  );
  writeFileSync(join(state, 'release-marker.json'), JSON.stringify(marker));
  const owned = [
    ['.gemini/commands/worktree.toml', '# Locally edited owned Gemini command\n'],
    ...(scope === 'project' ? [['GEMINI.md', '# Locally edited owned Gemini document\n']] : [])
  ].map(([path, content]) => [userFile(destination, path, content), content]);
  const active = userFile(destination, `${activeBinding}/AGENTS.md`, '# Previous active instructions\n');
  const untracked = userFile(destination, '.gemini/vendor-user.txt', 'Untracked vendor content\n');
  return { root, scope, home, project, context, destination, identity, state, owned, active, untracked };
}

for (const scope of ['home', 'project']) {
  test(`retired Gemini ${scope} cleanup refuses a symlink instead of deleting its referent`, {
    skip: process.platform === 'win32'
      && 'skipped on Windows: a symlink needs Developer Mode or an elevated shell there'
  }, () => {
    const value = retiredCleanupFixture(scope);
    try {
      const [ownedPath] = value.owned[0];
      const outside = userFile(value.root, 'outside-target.txt', 'keep me');
      rmSync(ownedPath);
      symlinkSync(outside, ownedPath);
      assert.throws(
        () => publishApply(value.context, {}, { scope, selectedTargets: ['antigravity'] }),
        (error) => error?.code === 'PATH_UNSAFE'
      );
      assert.equal(readFileSync(outside, 'utf8'), 'keep me');
    } finally {
      rmSync(value.root, { recursive: true, force: true });
    }
  });
}

test('Phase 08: Universal collision refusal protects unmanaged files at migrated destinations', () => {
  for (const target of ['claude', 'codex', 'omp']) {
    const root = mkdtempSync(join(tmpdir(), `evcrate-collision-${target}-`));
    try {
      const home = join(root, 'home');
      const project = join(root, 'project');
      directory(home);
      directory(project);

      const context = resolveInvocationContext({
        packageRoot, cwd: packageRoot, home, projectRoot: project, targets: [target]
      });

      let collidingRelPath;
      if (target === 'claude') {
        collidingRelPath = join(home, '.claude', 'commands', 'evc-cmd-code.md');
      } else if (target === 'omp') {
        collidingRelPath = join(home, '.omp', 'agent', 'evcrate', 'commands', 'evc-cmd-code.md');
      } else {
        collidingRelPath = join(home, '.agents', 'skills', 'evc-cmd-code', 'SKILL.md');
      }

      directory(dirname(collidingRelPath));
      writeFileSync(collidingRelPath, '# User Custom Unmanaged Code\n');

      const plan = createPublicationPlanSet(context, { scope: 'home' });
      const change = plan.harness.changes.find(({ path }) => path.endsWith('/evc-cmd-code.md') || path.endsWith('evc-cmd-code/SKILL.md'));
      assert.ok(change, `Plan must include evc-cmd-code for target ${target}`);
      assert.equal(change.action, 'conflict', `Unmanaged collision must be planned as conflict for ${target}`);

      assert.throws(
        () => publishApply(context, {}, { scope: 'home', selectedTargets: [target] }),
        (err) => err?.code === 'PUBLICATION_FAILED'
      );
      assert.equal(readFileSync(collidingRelPath, 'utf8'), '# User Custom Unmanaged Code\n');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
});

test('Phase 08: Obsolete owned files are deleted even if edited locally by the user', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-edited-owned-'));
  try {
    const home = join(root, 'home');
    const project = join(root, 'project');
    directory(home);
    directory(project);

    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['claude']
    });

    const legacyPath = join(home, '.claude', 'commands', 'code.md');
    directory(dirname(legacyPath));
    writeFileSync(legacyPath, '# User Modified Stale Command\n');

    const state = publicationStateRoot(home);
    directory(state);
    const marker = recordedMarker(
      home, state, 'home', ['claude'], ['.claude'],
      { claude: { '.claude': ['commands/code.md'] } }
    );
    writeFileSync(join(state, 'release-marker.json'), JSON.stringify(marker));

    const plan = createPublicationPlanSet(context, {
      scope: 'home',
      priorManagedOwnership: {
        claude: { '.claude': ['commands/code.md'] }
      }
    });
    const deleteOp = plan.harness.changes.find(({ path }) => path === '.claude/commands/code.md');
    assert.ok(deleteOp, 'Plan must include deletion of obsolete owned commands/code.md');
    assert.equal(deleteOp.action, 'delete', 'Action must be delete');

    publishApply(context, {}, { scope: 'home', selectedTargets: ['claude'] });
    assert.equal(existsSync(legacyPath), false, 'Edited obsolete owned file must be deleted on apply');
    assert.ok(existsSync(join(home, '.claude', 'commands', 'evc-cmd-code.md')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Phase 08: Obsolete owned instruction documents (e.g. .claude/CLAUDE.md) are deleted when owned', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-removed-doc-'));
  try {
    const home = join(root, 'home');
    const project = join(root, 'project');
    directory(home);
    directory(project);

    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['claude']
    });

    const claudeMd = join(project, '.claude', 'CLAUDE.md');
    directory(dirname(claudeMd));
    writeFileSync(claudeMd, '# Obsolete Managed .claude/CLAUDE.md\n');

    const identity = resolvePublicationProjectContext(context).projectIdentity;
    const projectState = join(context.stateRoot, 'project-publication', identity);
    directory(projectState);
    const marker = recordedMarker(
      project, projectState, 'project', ['claude'], ['.claude'],
      { claude: { '.claude': ['CLAUDE.md'] } },
      identity
    );
    writeFileSync(join(projectState, 'release-marker.json'), JSON.stringify(marker));

    const plan = createPublicationPlanSet(context, {
      scope: 'project',
      priorManagedOwnership: {
        claude: { '.claude': ['CLAUDE.md'] }
      }
    });
    const docDelete = plan.harness.changes.find(({ path }) => path === '.claude/CLAUDE.md');
    assert.ok(docDelete, 'Plan must delete obsolete owned .claude/CLAUDE.md');
    assert.equal(docDelete.action, 'delete');

    publishApply(context, {}, { scope: 'project', selectedTargets: ['claude'] });
    assert.equal(existsSync(claudeMd), false, 'Owned .claude/CLAUDE.md must be deleted');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Phase 08: Untracked legacy files are preserved and reported in legacyLeftovers', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-untracked-leftovers-'));
  try {
    const home = join(root, 'home');
    const project = join(root, 'project');
    directory(home);
    directory(project);

    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['claude']
    });

    const untrackedCmd = userFile(home, '.claude/commands/code.md', '# Untracked legacy code\n');
    const untrackedAgent = userFile(home, '.claude/agents/planner.md', '# Untracked legacy planner\n');
    const unrelatedFile = userFile(home, '.claude/commands/my-custom-script.md', '# Custom\n');

    const dryRunResult = publishDryRun(context, { scope: 'home', selectedTargets: ['claude'] });
    assert.equal(existsSync(join(home, '.claude/commands/evc-cmd-code.md')), false);
    assert.deepEqual(dryRunResult.legacyLeftovers.map((l) => l.path), ['agents/planner.md', 'commands/code.md']);
    const dryRunTty = renderResult({
      protocol: 'evcrate-resource-control',
      protocolVersion: 1,
      requestId: 'test-dry-req',
      operation: 'publish.dry-run',
      status: 'preview',
      payload: dryRunResult
    }, { isTTY: true });
    assert.match(dryRunTty, /^preview\nWarning: Preserved untracked legacy artifacts detected:/);

    const result = publishApply(context, {}, { scope: 'home', selectedTargets: ['claude'] });
    assert.equal(existsSync(untrackedCmd), true);
    assert.equal(readFileSync(untrackedCmd, 'utf8'), '# Untracked legacy code\n');
    assert.equal(existsSync(untrackedAgent), true);
    assert.equal(existsSync(unrelatedFile), true);
    assert.deepEqual(result.legacyLeftovers.map((l) => l.path), ['agents/planner.md', 'commands/code.md']);

    const jsonOutput = renderResult({
      protocol: 'evcrate-resource-control',
      protocolVersion: 1,
      requestId: 'test-req',
      operation: 'publish.apply',
      status: 'published',
      payload: result
    }, { json: true });
    assert.doesNotThrow(() => JSON.parse(jsonOutput));
    assert.equal(jsonOutput.endsWith('\n'), true);

    const ttyOutput = renderResult({
      protocol: 'evcrate-resource-control',
      protocolVersion: 1,
      requestId: 'test-req',
      operation: 'publish.apply',
      status: 'published',
      payload: result
    }, { isTTY: true });
    assert.match(ttyOutput, /Warning: Preserved untracked legacy artifacts detected:/);
    assert.match(ttyOutput, /Manual review recommended/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Phase 08: validatePublishApplyResultPayload and validatePublishDryRunResultPayload enforce strict leftover validation and absent-field compatibility', () => {
  const validBase = {
    scope: 'home',
    projectIdentity: null,
    buildManifestPath: '.evcrate/build-manifest-omp.json',
    buildManifestDigest: 'a'.repeat(64),
    phases: [
      { phase: 'harness', scope: 'home', status: 'committed', releaseId: 'rel-1', retainedReleaseId: null, selectedTargets: ['omp'], bindingOrder: ['.omp'], changes: [] }
    ]
  };
  const validDryRunBase = {
    scope: 'home',
    projectIdentity: null,
    buildManifestPath: '.evcrate/build-manifest-omp.json',
    buildManifestDigest: 'a'.repeat(64),
    phases: [
      { phase: 'harness', scope: 'home', selectedTargets: ['omp'], bindingOrder: ['.omp'], changes: [] }
    ]
  };
  const applyNoLeftovers = validatePublishApplyResultPayload(validBase);
  assert.equal(applyNoLeftovers.legacyLeftovers, undefined);
  const dryRunNoLeftovers = validatePublishDryRunResultPayload(validDryRunBase);
  assert.equal(dryRunNoLeftovers.legacyLeftovers, undefined);
  const validLeftovers = [{ target: 'omp', path: 'commands/code.md', kind: 'command' }];
  assert.deepEqual(validatePublishApplyResultPayload({ ...validBase, legacyLeftovers: validLeftovers }).legacyLeftovers, validLeftovers);
  assert.deepEqual(validatePublishDryRunResultPayload({ ...validDryRunBase, legacyLeftovers: validLeftovers }).legacyLeftovers, validLeftovers);
  for (const bad of [
    [{ target: 'omp', path: '../escape', kind: 'command' }],
    [{ target: 'claude', path: 'commands/code.md', kind: 'command' }], // unselected target
    [{ target: 'omp', path: 'commands/code.md', kind: 'unknown' }],
    [{ target: 'omp', path: 'z.md', kind: 'command' }, { target: 'omp', path: 'a.md', kind: 'command' }] // unsorted
  ]) {
    assert.throws(() => validatePublishApplyResultPayload({ ...validBase, legacyLeftovers: bad }));
    assert.throws(() => validatePublishDryRunResultPayload({ ...validDryRunBase, legacyLeftovers: bad }));
  }
});

test('Phase 08 / PR #24: Predecessor Gemini cleanup in project scope preserves layout validity and allows re-publication', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-gemini-proj-'));
  try {
    const home = join(root, 'user-home');
    const project = join(root, 'user-project');
    directory(home);
    directory(project);

    const projectContext = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['antigravity']
    });
    const projectIdentity = resolvePublicationProjectContext(projectContext).projectIdentity;
    const projectState = join(projectContext.stateRoot, 'project-publication', projectIdentity);
    directory(projectState);

    const predecessorMarker = recordedMarker(
      project, projectState, 'project',
      ['antigravity', 'gemini'],
      ['.antigravity', '.gemini', 'GEMINI.md'],
      {
        antigravity: { '.antigravity': ['AGENTS.md'] },
        gemini: { '.gemini': ['commands/worktree.toml'], 'GEMINI.md': ['GEMINI.md'] }
      },
      projectIdentity
    );
    writeFileSync(join(projectState, 'release-marker.json'), JSON.stringify(predecessorMarker));

    const ownedGeminiCmd = userFile(project, '.gemini/commands/worktree.toml', '# User Modified Owned Gemini Cmd\n');
    const ownedGeminiMd = userFile(project, 'GEMINI.md', '# User Modified Owned GEMINI.md\n');
    const untrackedCmdSkill = userFile(project, '.gemini/skills/cmd_advise/SKILL.md', '# Untracked Project Advise Skill\n');
    const untrackedVendor = userFile(project, '.gemini/vendor-user.txt', 'Untracked vendor content\n');

    const dryRunResult = publishDryRun(projectContext, { scope: 'project', selectedTargets: ['antigravity'] });
    assert.equal(existsSync(ownedGeminiCmd), true);
    assert.equal(existsSync(ownedGeminiMd), true);
    assert.deepEqual(dryRunResult.legacyLeftovers, [
      { target: 'antigravity', path: 'skills/cmd_advise/SKILL.md', kind: 'command' }
    ]);

    const firstResult = publishApply(projectContext, {}, { scope: 'project', selectedTargets: ['antigravity'], changesMode: 'full' });
    assert.equal(existsSync(ownedGeminiCmd), false);
    assert.equal(existsSync(ownedGeminiMd), false);
    assert.equal(existsSync(untrackedCmdSkill), true);
    assert.equal(existsSync(untrackedVendor), true);
    assert.deepEqual(firstResult.legacyLeftovers, [
      { target: 'antigravity', path: 'skills/cmd_advise/SKILL.md', kind: 'command' }
    ]);
    assert.equal(existsSync(join(projectState, 'release-marker.json')), false);
    const ownership = readOptionalOwnership(projectState, 'project', project, projectIdentity);
    assert.equal(ownership.schema_version, 4);
    assert.equal(ownership.legacy_ownership, undefined);

    const secondResult = publishApply(projectContext, {}, { scope: 'project', selectedTargets: ['antigravity'] });
    assert.equal(secondResult.scope, 'project');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Phase 08 / PR #24: Predecessor Gemini cleanup in HOME scope prunes owned files and reports untracked leftovers', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-gemini-home-'));
  try {
    const home = join(root, 'user-home');
    const project = join(root, 'user-project');
    directory(home);
    directory(project);

    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['antigravity']
    });
    const homeState = publicationStateRoot(home);
    directory(homeState);

    const predecessorMarker = recordedMarker(
      home, homeState, 'home',
      ['antigravity', 'gemini'],
      ['.gemini', '.gemini/config'],
      {
        antigravity: { '.gemini/config': ['AGENTS.md'] },
        gemini: { '.gemini': ['skills/cmd_worktree/SKILL.md'] }
      }
    );
    writeFileSync(join(homeState, 'release-marker.json'), JSON.stringify(predecessorMarker));

    const ownedGeminiSkill = userFile(home, '.gemini/skills/cmd_worktree/SKILL.md', '# Owned Worktree Skill\n');
    const untrackedCmdSkill = userFile(home, '.gemini/skills/cmd_advise/SKILL.md', '# Untracked Advise Skill\n');
    const untrackedVendor = userFile(home, '.gemini/vendor-user.txt', 'Untracked vendor content\n');

    const firstResult = publishApply(context, {}, { scope: 'home', selectedTargets: ['antigravity'] });
    assert.equal(existsSync(ownedGeminiSkill), false);
    assert.equal(existsSync(untrackedCmdSkill), true);
    assert.equal(existsSync(untrackedVendor), true);
    assert.ok(firstResult.legacyLeftovers.some((l) => l.target === 'antigravity' && l.path === 'skills/cmd_advise/SKILL.md'));
    assert.equal(firstResult.legacyLeftovers.some((l) => l.path.includes('vendor-user.txt')), false);
    assert.equal(existsSync(join(homeState, 'release-marker.json')), false);
    const ownership = readOptionalOwnership(homeState, 'home', home, null);
    assert.equal(ownership.schema_version, 4);
    assert.equal(ownership.legacy_ownership, undefined);

    const secondResult = publishApply(context, {}, { scope: 'home', selectedTargets: ['antigravity'] });
    assert.equal(secondResult.scope, 'home');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
