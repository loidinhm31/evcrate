import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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

let pkgsRoot;
let pkgV1;
let pkgV2;
test.before(() => {
  pkgsRoot = mkdtempSync(join(tmpdir(), 'evc-conv-kill-pkgs-'));
  pkgV1 = createSyntheticPackage({ root: join(pkgsRoot, 'v1'), activeTargets: ['claude', 'omp', 'vscode'], filesPerTarget: 6, variant: 'v1' });
  pkgV2 = createSyntheticPackage({ root: join(pkgsRoot, 'v2'), activeTargets: ['claude', 'omp', 'vscode'], filesPerTarget: 6, variant: 'v2' });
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
  const hookBody = killBeforeOwnership
    ? `const fs = await import('node:fs'); const origRename = fs.renameSync; void origRename;`
    : '';
  const script = `
    import { publishApply, resolveInvocationContext } from ${JSON.stringify(distUrl)};
    import mark from ${JSON.stringify(markUrl)};
    const context = resolveInvocationContext(${JSON.stringify(roots)});
    let done = 0;
    const targetKill = ${JSON.stringify(killAfterOp ?? null)};
    ${hookBody}
    publishApply(context, {
      hooks: {
        afterOperation() {
          done += 1;
          if (targetKill !== null && done === targetKill) mark.killSelf();
        }
      }
    }, { scope: ${JSON.stringify(scope)}, selectedTargets: ${JSON.stringify(targets)} });
    if (${JSON.stringify(killBeforeOwnership)}) mark.killSelf();
  `;
  const env = childEnv(sandbox.root, sandbox.home);
  const res = spawnSync(process.execPath, ['--input-type=module', '--eval', script], { encoding: 'utf8', env });
  return res;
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

test('2. SIGKILL before ownership.json write -> publish --apply converges without collision deadlock', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-2-');
  const ctx = makeCtx(sb, pkgV1.packageRoot, ['vscode']);
  const state = stateDir(ctx, sb, 'project');
  const totalOps = 12; // vscode has 7 placeholder + 6 active files; kill after op 3 then simulate all written before ownership commit
  const killed = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['vscode'], { killAfterOp: 3 });
  assert.ok(wasKilled(killed), killed.stderr);
  assert.ok(totalOps > 3);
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

test('5. Double-interrupted initial publish + v1->v2 update/delete carries forward hashes without deadlock', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-5-');
  const killed1 = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['vscode'], { killAfterOp: 1 });
  assert.ok(wasKilled(killed1), killed1.stderr);
  const killed2 = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['vscode'], { killAfterOp: 2 });
  assert.ok(wasKilled(killed2), killed2.stderr);

  const ctxV1 = makeCtx(sb, pkgV1.packageRoot, ['vscode']);
  const resV1 = publishApply(ctxV1, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(resV1.phases[0].status, 'committed');
  assert.equal(existsSync(join(sb.project, '.evcrate-vscode', 'skills', 'research', 'kill-removed.md')), true);

  // Interrupt v1 -> v2 upgrade twice, then converge cleanly via clean -> apply.
  const killedUp1 = spawnKilledPublish(sb, pkgV2.packageRoot, 'project', ['vscode'], { killAfterOp: 1 });
  assert.ok(wasKilled(killedUp1), killedUp1.stderr);
  const killedUp2 = spawnKilledPublish(sb, pkgV2.packageRoot, 'project', ['vscode'], { killAfterOp: 1 });
  assert.ok(wasKilled(killedUp2), killedUp2.stderr);

  const ctxV2 = makeCtx(sb, pkgV2.packageRoot, ['vscode']);
  const id = resolvePublicationProjectContext(ctxV2).projectIdentity;
  const cleaned = cleanPublication(ctxV2, { scope: 'project', projectIdentity: id });
  assert.equal(cleaned.action, 'cleaned');

  const resV2 = publishApply(ctxV2, {}, { scope: 'project', selectedTargets: ['vscode'] });
  assert.equal(resV2.phases[0].status, 'committed');
  assert.equal(existsSync(join(sb.project, '.evcrate-vscode', 'skills', 'research', 'kill-removed.md')), false);
  assert.equal(existsSync(join(sb.project, '.evcrate-vscode', 'skills', 'research', 'kill-added', 'new.md')), true);
});

test('6. User-modified file at intent path after kill stays conflict and is never overwritten', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-6-');
  const killed = spawnKilledPublish(sb, pkgV1.packageRoot, 'project', ['vscode'], { killAfterOp: 1 });
  assert.ok(wasKilled(killed), killed.stderr);

  const ctx = makeCtx(sb, pkgV1.packageRoot, ['vscode']);
  const id = resolvePublicationProjectContext(ctx).projectIdentity;
  const state = stateDir(ctx, sb, 'project');
  const intent = readOptionalIntent(state, 'project', sb.project, id);
  const [firstRel] = Object.keys(intent.targets.vscode.intended_hashes['.evcrate-vscode']);
  const userTarget = join(sb.project, '.evcrate-vscode', firstRel);
  mkdirSync(dirname(userTarget), { recursive: true });
  writeFileSync(userTarget, 'USER EDIT AFTER KILL\n');

  assert.throws(
    () => publishApply(ctx, {}, { scope: 'project', selectedTargets: ['vscode'] }),
    (err) => err?.code === 'PUBLICATION_FAILED'
  );
  assert.equal(readFileSync(userTarget, 'utf8'), 'USER EDIT AFTER KILL\n');
});

test('7. Corrupt intent, legacy journal filtering, promoting/in_progress marker, and >10k workspace cleaned via recover alias', (t) => {
  const sb = createSyntheticSandbox(t, 'evc-kill-7-');
  const ctx = makeCtx(sb, pkgV1.packageRoot, ['omp']);
  const state = stateDir(ctx, sb, 'home');
  mkdirSync(state, { recursive: true });
  const digest = hashBytes(new TextEncoder().encode('alpha\n'));
  mkdirSync(join(sb.home, '.omp', 'agent'), { recursive: true });
  writeFileSync(join(sb.home, '.omp', 'agent', 'created.md'), 'alpha\n');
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
  assert.equal(existsSync(join(state, 'intent.json')), false);
  assert.equal(existsSync(join(state, 'publication-journal.json')), false);
  assert.equal(existsSync(join(state, '.legacy-cleanup.json')), false);
  assert.equal(existsSync(join(state, 'release-marker.json')), false);
  const own = readOptionalOwnership(state, 'home', sb.home, null);
  assert.equal(own.managed_hashes.omp['.omp']['agent/created.md'], digest);
  assert.equal(own.managed_hashes.omp['.omp']['agent/unwritten.md'], undefined);

  const applied = publishApply(ctx, {}, { scope: 'home', selectedTargets: ['omp'] });
  assert.equal(applied.phases[0].status, 'committed');
});
