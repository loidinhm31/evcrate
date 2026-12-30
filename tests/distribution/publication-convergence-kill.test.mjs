import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cleanPublication, hashBytes, publishApply, publicationStateRoot,
  recoverPublication, resolveInvocationContext, resolvePublicationProjectContext
} from '../../dist/index.js';
import { readOptionalIntent, readOptionalOwnership } from '../../dist/distribution/publication-state.js';
import { createSyntheticPackage, createSyntheticSandbox } from './synthetic-package-fixture.mjs';
import { childEnv } from './publication-kill-helpers.mjs';
import { wasKilled } from './publication-kill-mark.cjs';

const distUrl = new URL('../../dist/index.js', import.meta.url).href;
const markUrl = new URL('./publication-kill-mark.cjs', import.meta.url).href;
const preloadPath = join(dirname(fileURLToPath(import.meta.url)), 'publication-kill-preload.cjs');

let pkgsRoot;
let pkgV1;
let pkgV2;
test.before(() => {
  pkgsRoot = mkdtempSync(join(tmpdir(), 'evc-conv-kill-pkgs-'));
  pkgV1 = createSyntheticPackage({
    root: join(pkgsRoot, 'v1'),
    activeTargets: ['claude', 'codex', 'omp', 'pi', 'vscode'],
    filesPerTarget: 6,
    variant: 'v1'
  });
  pkgV2 = createSyntheticPackage({
    root: join(pkgsRoot, 'v2'),
    activeTargets: ['claude', 'codex', 'omp', 'pi', 'vscode'],
    filesPerTarget: 6,
    variant: 'v2'
  });
});
test.after(() => {
  if (pkgsRoot !== undefined) rmSync(pkgsRoot, { recursive: true, force: true });
});

function spawnKilledPublish(sandbox, pkgRoot, scope, targets, { killAfterOp, killBeforeOwnership = false }) {
  const roots = {
    packageRoot: pkgRoot,
    cwd: pkgRoot,
    home: sandbox.home,
    stateHome: sandbox.state,
    projectRoot: sandbox.project,
    targets
  };
  const script = `
    import { publishApply, resolveInvocationContext } from ${JSON.stringify(distUrl)};
    import mark from ${JSON.stringify(markUrl)};
    const context = resolveInvocationContext(${JSON.stringify(roots)});
    let done = 0;
    const targetKill = ${JSON.stringify(killAfterOp ?? null)};
    publishApply(context, {
      hooks: {
        afterOperation() {
          done += 1;
          if (targetKill !== null && done === targetKill) mark.killSelf();
        }
      }
    }, { scope: ${JSON.stringify(scope)}, selectedTargets: ${JSON.stringify(targets)} });
  `;
  const env = {
    ...childEnv(sandbox.root, sandbox.home),
    ...(killBeforeOwnership ? { EVCRATE_TEST_KILL_BEFORE_OWNERSHIP: '1' } : {})
  };
  const args = killBeforeOwnership
    ? ['--require', preloadPath, '--input-type=module', '--eval', script]
    : ['--input-type=module', '--eval', script];
  return spawnSync(process.execPath, args, { encoding: 'utf8', env });
}

function makeCtx(sandbox, pkgRoot, targets) {
  return resolveInvocationContext({
    packageRoot: pkgRoot,
    cwd: pkgRoot,
    home: sandbox.home,
    stateHome: sandbox.state,
    projectRoot: sandbox.project,
    targets
  });
}

function stateDir(ctx, sandbox, scope) {
  if (scope === 'home') return publicationStateRoot(sandbox.home);
  return join(ctx.stateRoot, 'project-publication', resolvePublicationProjectContext(ctx).projectIdentity);
}

test('1. SIGKILL mid-write -> publish --apply converges cleanly', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-1-');
  const killed = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['vscode'], { killAfterOp: 1 });
  assert.ok(wasKilled(killed), killed.stderr);

  const ctx = makeCtx(sb, pkgV1.packageRoot, ['vscode']);
  const state = stateDir(ctx, sb, 'project');
  assert.equal(existsSync(join(state, 'intent.json')), true);
  assert.equal(existsSync(join(state, 'ownership.json')), false);

  const converged = publishApply(ctx, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(converged.phases[0].status, 'committed');
  assert.equal(existsSync(join(state, 'intent.json')), false);
  const own = readOptionalOwnership(state, 'project', sb.project, resolvePublicationProjectContext(ctx).projectIdentity);
  assert.equal(own.schema_version, 4);
});

test('2. SIGKILL right before ownership.json rename (all files written) -> publish --apply converges', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-2-');
  const killed = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['vscode'], { killBeforeOwnership: true });
  assert.ok(wasKilled(killed), killed.stderr);

  const ctx = makeCtx(sb, pkgV1.packageRoot, ['vscode']);
  const state = stateDir(ctx, sb, 'project');
  // All destination files were already written on disk before ownership.json rename was killed.
  assert.equal(existsSync(join(sb.project, '.evcrate-vscode', 'plugin.json')), true);
  assert.equal(existsSync(join(sb.project, '.evcrate-vscode', 'skills', 'research', 'kill-removed.md')), true);
  assert.equal(existsSync(join(state, 'intent.json')), true);
  assert.equal(existsSync(join(state, 'ownership.json')), false);

  const retry = publishApply(ctx, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(retry.phases[0].status, 'committed');
  assert.equal(existsSync(join(state, 'intent.json')), false);
});

test('3. SIGKILL initial publish -> clean -> publish --apply synthesizes valid ownership.json v4', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-3-');
  const killed = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['vscode'], { killAfterOp: 2 });
  assert.ok(wasKilled(killed), killed.stderr);
  const ctx = makeCtx(sb, pkgV1.packageRoot, ['vscode']);
  const id = resolvePublicationProjectContext(ctx).projectIdentity;
  const state = stateDir(ctx, sb, 'project');

  const cleaned = cleanPublication(ctx, { scope: 'project', projectIdentity: id });
  assert.equal(cleaned.action, 'cleaned');
  assert.ok(cleaned.adoptedCount >= 1);
  assert.equal(existsSync(join(state, 'intent.json')), false);
  const own = readOptionalOwnership(state, 'project', sb.project, id);
  assert.equal(own.schema_version, 4);

  const applied = publishApply(ctx, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(applied.phases[0].status, 'committed');
});

test('4. Cross-target interrupt: SIGKILL claude -> omp succeeds without wiping claude intent -> claude converges', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-4-');
  const killed = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['claude'], { killAfterOp: 1 });
  assert.ok(wasKilled(killed), killed.stderr);
  const claudeCtx = makeCtx(sb, pkgV1.packageRoot, ['claude']);
  const ompCtx = makeCtx(sb, pkgV1.packageRoot, ['omp']);
  const id = resolvePublicationProjectContext(claudeCtx).projectIdentity;
  const state = stateDir(claudeCtx, sb, 'project');

  assert.ok(Object.hasOwn(readOptionalIntent(state, 'project', sb.project, id).targets, 'claude'));
  const ompRes = publishApply(ompCtx, {}, { scope: 'project', selectedTargets: ['omp'] });
  assert.equal(ompRes.phases[0].status, 'committed');
  const afterOmp = readOptionalIntent(state, 'project', sb.project, id);
  assert.ok(afterOmp !== null && Object.hasOwn(afterOmp.targets, 'claude'));
  assert.equal(Object.hasOwn(afterOmp.targets, 'omp'), false);

  const claudeRes = publishApply(claudeCtx, {}, { scope: 'project', selectedTargets: ['claude'] });
  assert.equal(claudeRes.phases[0].status, 'committed');
  assert.equal(existsSync(join(state, 'intent.json')), false);
});

test('5. Uncommitted v1 -> killed -> v2 (delete & update carry-forward) -> killed -> retry and clean+apply converge', (t) => {
  const sbRetry = createSyntheticSandbox(t, 'evc-kill-5a-');
  // Kill v1 right before ownership.json rename so v1 files exist on disk with NO ownership.json.
  assert.ok(wasKilled(spawnKilledPublish(sbRetry, pkgV1.packageRoot, 'project', ['vscode'], { killBeforeOwnership: true })));
  const ctxV2Retry = makeCtx(sbRetry, pkgV2.packageRoot, ['vscode']);
  const idRetry = resolvePublicationProjectContext(ctxV2Retry).projectIdentity;
  const stateRetry = stateDir(ctxV2Retry, sbRetry, 'project');
  assert.equal(existsSync(join(stateRetry, 'ownership.json')), false);
  const v1RemovedHash = hashBytes(readFileSync(join(sbRetry.project, '.evcrate-vscode', 'skills', 'research', 'kill-removed.md')));
  const v1SkillHash = hashBytes(readFileSync(join(sbRetry.project, '.evcrate-vscode', 'skills', 'research', 'SKILL.md')));
  const v2SkillHash = hashBytes(readFileSync(join(pkgV2.packageRoot, '.evcrate', 'source', '.evcrate-vscode', 'skills', 'research', 'SKILL.md')));

  // Run v2 and kill after op 2 (carry-forward intent.json is written pre-mutation).
  assert.ok(wasKilled(spawnKilledPublish(sbRetry, pkgV2.packageRoot, 'project', ['vscode'], { killAfterOp: 2 })));
  const intentV2 = readOptionalIntent(stateRetry, 'project', sbRetry.project, idRetry);
  const vscodeHashes = intentV2.targets.vscode.intended_hashes['.evcrate-vscode'];
  // Verify prior-intent carry-forward: delete carries [beforeHash], update carries [newHash, beforeHash].
  assert.deepEqual(vscodeHashes['skills/research/kill-removed.md'], [v1RemovedHash]);
  assert.deepEqual(vscodeHashes['skills/research/SKILL.md'], [v2SkillHash, v1SkillHash]);

  // Direct retry converges cleanly.
  const retryRes = publishApply(ctxV2Retry, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(retryRes.phases[0].status, 'committed');
  assert.equal(existsSync(join(sbRetry.project, '.evcrate-vscode', 'skills', 'research', 'kill-removed.md')), false);
  assert.equal(existsSync(join(sbRetry.project, '.evcrate-vscode', 'skills', 'research', 'kill-added', 'new.md')), true);

  // Also test uncommitted v1 -> v2 double-interrupt -> clean -> apply path.
  const sbClean = createSyntheticSandbox(t, 'evc-kill-5b-');
  assert.ok(wasKilled(spawnKilledPublish(sbClean, pkgV1.packageRoot, 'project', ['vscode'], { killBeforeOwnership: true })));
  assert.ok(wasKilled(spawnKilledPublish(sbClean, pkgV2.packageRoot, 'project', ['vscode'], { killAfterOp: 1 })));
  assert.ok(wasKilled(spawnKilledPublish(sbClean, pkgV2.packageRoot, 'project', ['vscode'], { killAfterOp: 2 })));
  const ctxV2Clean = makeCtx(sbClean, pkgV2.packageRoot, ['vscode']);
  const idClean = resolvePublicationProjectContext(ctxV2Clean).projectIdentity;
  const cleaned = cleanPublication(ctxV2Clean, { scope: 'project', projectIdentity: idClean });
  assert.equal(cleaned.action, 'cleaned');
  const resClean = publishApply(ctxV2Clean, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(resClean.phases[0].status, 'committed');
  assert.equal(existsSync(join(sbClean.project, '.evcrate-vscode', 'skills', 'research', 'kill-removed.md')), false);
  assert.equal(existsSync(join(sbClean.project, '.evcrate-vscode', 'skills', 'research', 'kill-added', 'new.md')), true);
});

test('6. User-modified file at intent path stays conflict (directoryBinding & documentBinding) and skips stale-delete', (t) => {
  // Part A: directoryBinding conflict on user modification after kill.
  const sbDir = createSyntheticSandbox(t, 'evc-kill-6a-');
  assert.ok(wasKilled(spawnKilledPublish(sbDir, pkgV1.packageRoot, 'project', ['vscode'], { killAfterOp: 1 })));
  const ctxVscode = makeCtx(sbDir, pkgV1.packageRoot, ['vscode']);
  const idVscode = resolvePublicationProjectContext(ctxVscode).projectIdentity;
  const intentVscode = readOptionalIntent(stateDir(ctxVscode, sbDir, 'project'), 'project', sbDir.project, idVscode);
  const [firstRel] = Object.keys(intentVscode.targets.vscode.intended_hashes['.evcrate-vscode']);
  const userTarget = join(sbDir.project, '.evcrate-vscode', firstRel);
  mkdirSync(dirname(userTarget), { recursive: true });
  writeFileSync(userTarget, 'USER EDIT AFTER KILL\n');
  assert.throws(
    () => publishApply(ctxVscode, {}, { scope: 'project', selectedTargets: ['vscode'] }),
    (err) => err?.code === 'PUBLICATION_FAILED'
  );
  assert.equal(readFileSync(userTarget, 'utf8'), 'USER EDIT AFTER KILL\n');

  // Part B: stale-delete skip when user modifies an intent-only path before v2 removes it.
  const sbStale = createSyntheticSandbox(t, 'evc-kill-6b-');
  assert.ok(wasKilled(spawnKilledPublish(sbStale, pkgV1.packageRoot, 'project', ['vscode'], { killBeforeOwnership: true })));
  const removedPath = join(sbStale.project, '.evcrate-vscode', 'skills', 'research', 'kill-removed.md');
  writeFileSync(removedPath, 'USER REPLACED REMOVED FILE\n');
  const ctxV2 = makeCtx(sbStale, pkgV2.packageRoot, ['vscode']);
  publishApply(ctxV2, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(readFileSync(removedPath, 'utf8'), 'USER REPLACED REMOVED FILE\n');

  // Part C: documentBinding (AGENTS.md) collision after kill stays conflict.
  const sbDoc = createSyntheticSandbox(t, 'evc-kill-6c-');
  assert.ok(wasKilled(spawnKilledPublish(sbDoc, pkgV1.packageRoot, 'project', ['codex'], { killAfterOp: 1 })));
  const agentsPath = join(sbDoc.project, 'AGENTS.md');
  writeFileSync(agentsPath, 'USER EDIT TO AGENTS.MD\n');
  const ctxCodex = makeCtx(sbDoc, pkgV1.packageRoot, ['codex']);
  assert.throws(
    () => publishApply(ctxCodex, {}, { scope: 'project', selectedTargets: ['codex'] }),
    (err) => err?.code === 'PUBLICATION_FAILED'
  );
  assert.equal(readFileSync(agentsPath, 'utf8'), 'USER EDIT TO AGENTS.MD\n');
});

test('7. Corrupt intent, journal filtering, promoting v3 & Python v1 in_progress markers, real >10k workspace, and killed upgrade preserving settled marker', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-7-');
  const ctx = makeCtx(sb, pkgV1.packageRoot, ['omp']);
  const state = stateDir(ctx, sb, 'home');
  mkdirSync(state, { recursive: true });
  const digest = hashBytes(new TextEncoder().encode('alpha\n'));
  mkdirSync(join(sb.home, '.omp', 'agent'), { recursive: true });
  writeFileSync(join(sb.home, '.omp', 'agent', 'created.md'), 'alpha\n');
  writeFileSync(join(sb.home, '.omp', 'agent', 'prev.md'), 'prev\n');

  // Real >10,000-node legacy workspace directory (101 x 100 = 10,100 files).
  const legacyWs = join(state, 'release-py-legacy');
  for (let d = 0; d < 101; d += 1) {
    const dir = join(legacyWs, `d-${d}`);
    mkdirSync(dir, { recursive: true });
    for (let f = 0; f < 100; f += 1) writeFileSync(join(dir, `f-${f}`), '');
  }

  writeFileSync(join(state, 'intent.json'), '{corrupt');
  writeFileSync(join(state, '.legacy-cleanup.json'), '{}');
  writeFileSync(join(state, 'release-marker.json'), JSON.stringify({
    schema_version: 1,
    status: 'in_progress',
    release_id: 'py-legacy',
    transaction_dir: 'release-py-legacy',
    roots: { '.omp': {} },
    managed_paths: { '.omp': ['agent/unwritten-marker.md'] },
    previous_managed_paths: { '.omp': ['agent/prev.md'] },
    operations: []
  }));
  writeFileSync(join(state, 'publication-journal.json'), JSON.stringify({
    schema_version: 1,
    transaction_type: 'target-publication',
    status: 'promoting',
    release_id: 'j-legacy',
    destination_root: sb.home,
    selected_targets: ['omp'],
    binding_order: ['.evcrate/bin', '.omp'],
    previous_managed_paths: { '.omp': ['agent/prev.md'] },
    managed_paths: { '.omp': ['agent/unwritten.md'] },
    build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: digest,
    operations: [
      { kind: 'file', action: 'create', target: 'omp', binding: '.omp', relativePath: 'agent/created.md', intendedHash: digest }
    ]
  }));

  const recovered = recoverPublication(ctx, { scope: 'home', projectIdentity: null, releaseId: null });
  assert.equal(recovered.action, 'cleaned');
  assert.deepEqual(recovered.phases, []);
  assert.equal(existsSync(legacyWs), false);
  assert.equal(existsSync(join(state, 'intent.json')), false);
  assert.equal(existsSync(join(state, 'publication-journal.json')), false);
  assert.equal(existsSync(join(state, '.legacy-cleanup.json')), false);
  assert.equal(existsSync(join(state, 'release-marker.json')), false);
  assert.equal(readFileSync(join(sb.home, '.omp', 'agent', 'prev.md'), 'utf8'), 'prev\n');
  const own = readOptionalOwnership(state, 'home', sb.home, null);
  assert.equal(own.managed_hashes.omp['.omp']['agent/created.md'], digest);
  assert.equal(own.managed_hashes.omp['.omp']['agent/prev.md'], null);
  assert.equal(own.managed_hashes.omp['.omp']['agent/unwritten.md'], undefined);
  const postLegacyApply = publishApply(ctx, {}, { scope: 'home', selectedTargets: ['omp'] });
  assert.equal(postLegacyApply.phases[0].status, 'committed');

  // Also verify v3 promoting marker cleaned cleanly, preserving previous_managed_paths and allowing next publish.
  const sbV3 = createSyntheticSandbox(t, 'evc-kill-7-v3-');
  const ctxV3 = makeCtx(sbV3, pkgV1.packageRoot, ['omp']);
  const stateV3 = stateDir(ctxV3, sbV3, 'home');
  mkdirSync(stateV3, { recursive: true });
  mkdirSync(join(sbV3.home, '.omp', 'agent'), { recursive: true });
  writeFileSync(join(sbV3.home, '.omp', 'agent', 'prev.md'), 'prev-v3\n');
  writeFileSync(join(stateV3, 'release-marker.json'), JSON.stringify({
    schema_version: 3,
    transaction_type: 'target-publication',
    scope: 'home',
    records: {
      harness: {
        phase: 'harness', scope: 'home', status: 'promoting', release_id: 'v3-prom',
        selected_targets: ['omp'], binding_order: ['.omp'],
        managed_paths: { omp: { '.omp': ['agent/unwritten.md'] } },
        previous_managed_paths: { omp: { '.omp': ['agent/prev.md'] } },
        build_manifest_path: '.evcrate/build-manifest.json', build_manifest_digest: digest,
        transaction_dir: 'release-v3-prom', retained_release_id: null,
        destination_root: sbV3.home, durable_state_root: stateV3,
        workspace_root: join(stateV3, 'release-v3-prom'), workspace_name: 'release-v3-prom',
        project_identity: null, retention: 'bounded-one-home-release'
      }
    }
  }));
  const cleanedV3 = cleanPublication(ctxV3, { scope: 'home', projectIdentity: null });
  assert.equal(cleanedV3.action, 'cleaned');
  assert.equal(existsSync(join(stateV3, 'release-marker.json')), false);
  const v3Own = readOptionalOwnership(stateV3, 'home', sbV3.home, null);
  assert.equal(v3Own.managed_hashes.omp['.omp']['agent/prev.md'], null);
  assert.equal(v3Own.managed_hashes.omp['.omp']['agent/unwritten.md'], undefined);
  assert.equal(readFileSync(join(sbV3.home, '.omp', 'agent', 'prev.md'), 'utf8'), 'prev-v3\n');
  const postV3Apply = publishApply(ctxV3, {}, { scope: 'home', selectedTargets: ['omp'] });
  assert.equal(postV3Apply.phases[0].status, 'committed');

  // Killed first upgrade from settled release-marker.json preserves non-selected settled target ownership.
  const sbUpg = createSyntheticSandbox(t, 'evc-kill-7-upg-');
  const ctxUpg = makeCtx(sbUpg, pkgV1.packageRoot, ['omp']);
  const stateUpg = stateDir(ctxUpg, sbUpg, 'home');
  mkdirSync(stateUpg, { recursive: true });
  writeFileSync(join(stateUpg, 'release-marker.json'), JSON.stringify({
    schema_version: 3,
    transaction_type: 'target-publication',
    scope: 'home',
    records: {
      harness: {
        phase: 'harness', scope: 'home', status: 'complete', release_id: 'settled-1',
        selected_targets: ['claude', 'omp'], binding_order: ['.omp', '.claude'],
        managed_paths: { claude: { '.claude': ['settings.json'] }, omp: { '.omp': ['agent/prev.md'] } },
        previous_managed_paths: {},
        build_manifest_path: '.evcrate/build-manifest.json', build_manifest_digest: digest,
        transaction_dir: 'release-settled-1', retained_release_id: null,
        destination_root: sbUpg.home, durable_state_root: stateUpg,
        workspace_root: join(stateUpg, 'release-settled-1'), workspace_name: 'release-settled-1',
        project_identity: null, retention: 'bounded-one-home-release'
      }
    }
  }));
  assert.ok(wasKilled(spawnKilledPublish(sbUpg, pkgV1.packageRoot, 'home', ['omp'], { killAfterOp: 1 })));
  cleanPublication(ctxUpg, { scope: 'home', projectIdentity: null });
  const upgOwn = readOptionalOwnership(stateUpg, 'home', sbUpg.home, null);
  assert.equal(upgOwn.managed_hashes.claude['.claude']['settings.json'], null);
  const postUpgApply = publishApply(ctxUpg, {}, { scope: 'home', selectedTargets: ['omp'] });
  assert.equal(postUpgApply.phases[0].status, 'committed');
  const postUpgOwn = readOptionalOwnership(stateUpg, 'home', sbUpg.home, null);
  assert.equal(postUpgOwn.managed_hashes.claude['.claude']['settings.json'], null);
});

test('8. HOME-scope SIGKILL mid-write -> clean -> publish --apply converges cleanly', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-8-');
  assert.ok(wasKilled(spawnKilledPublish(sb, pkgV1.packageRoot, 'home', ['omp'], { killAfterOp: 2 })));
  const ctx = makeCtx(sb, pkgV1.packageRoot, ['omp']);
  const state = stateDir(ctx, sb, 'home');
  assert.equal(existsSync(join(state, 'intent.json')), true);
  assert.equal(existsSync(join(state, 'ownership.json')), false);

  const cleaned = cleanPublication(ctx, { scope: 'home', projectIdentity: null });
  assert.equal(cleaned.action, 'cleaned');
  assert.ok(cleaned.adoptedCount >= 1);
  assert.equal(existsSync(join(state, 'intent.json')), false);

  const applied = publishApply(ctx, {}, { scope: 'home', selectedTargets: ['omp'] });
  assert.equal(applied.phases[0].status, 'committed');
});

test('9. Pi sharedJson settings.json merge converges after SIGKILL preserving user packages', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-9-');
  const piSettingsPath = join(sb.project, '.pi', 'agent', 'settings.json');
  mkdirSync(dirname(piSettingsPath), { recursive: true });
  writeFileSync(piSettingsPath, JSON.stringify({ theme: 'dark', packages: ['npm:user-custom@1.0.0'] }) + '\n');

  assert.ok(wasKilled(spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['pi'], { killAfterOp: 1 })));
  const ctx = makeCtx(sb, pkgV1.packageRoot, ['pi']);
  const id = resolvePublicationProjectContext(ctx).projectIdentity;
  const state = stateDir(ctx, sb, 'project');
  // sharedJson (pi agent/settings.json) must never appear in intent.json intended_hashes.
  const intent = readOptionalIntent(state, 'project', sb.project, id);
  assert.equal(intent.targets.pi.intended_hashes['.pi']?.['agent/settings.json'], undefined);

  const res = publishApply(ctx, {}, { scope: 'project', selectedTargets: ['pi'] });
  assert.equal(res.phases[0].status, 'committed');
  const merged = JSON.parse(readFileSync(piSettingsPath, 'utf8'));
  assert.equal(merged.theme, 'dark');
  assert.ok(merged.packages.includes('npm:user-custom@1.0.0'));
  assert.ok(merged.packages.includes('npm:pi-subagents@0.44.0'));

  // Also verify kill right before ownership.json rename (after settings.json merge already wrote) converges idempotently.
  const sbPost = createSyntheticSandbox(t, 'evc-kill-9b-');
  const piPostSettings = join(sbPost.project, '.pi', 'agent', 'settings.json');
  mkdirSync(dirname(piPostSettings), { recursive: true });
  writeFileSync(piPostSettings, JSON.stringify({ theme: 'light', packages: ['npm:user-custom@2.0.0'] }) + '\n');
  assert.ok(wasKilled(spawnKilledPublish(sbPost, pkgV1.packageRoot, 'project', ['pi'], { killBeforeOwnership: true })));
  const mergedMid = JSON.parse(readFileSync(piPostSettings, 'utf8'));
  assert.ok(mergedMid.packages.includes('npm:user-custom@2.0.0'));
  assert.ok(mergedMid.packages.includes('npm:pi-subagents@0.44.0'));
  const ctxPost = makeCtx(sbPost, pkgV1.packageRoot, ['pi']);
  const resPost = publishApply(ctxPost, {}, { scope: 'project', selectedTargets: ['pi'] });
  assert.equal(resPost.phases[0].status, 'committed');
  const mergedPost = JSON.parse(readFileSync(piPostSettings, 'utf8'));
  assert.equal(mergedPost.theme, 'light');
  assert.deepEqual(
    mergedPost.packages.filter((p) => p === 'npm:user-custom@2.0.0').length,
    1
  );
  assert.deepEqual(
    mergedPost.packages.filter((p) => p === 'npm:pi-subagents@0.44.0').length,
    1
  );
});
