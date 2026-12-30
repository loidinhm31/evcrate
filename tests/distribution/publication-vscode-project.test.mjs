import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  rmSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  publishApply, publishDryRun, recoverPublication,
  resolveInvocationContext, resolvePublicationProjectContext
} from '../../dist/index.js';
import { createSyntheticPackage } from './synthetic-package-fixture.mjs';

let packageRoot;
let synth;
test.before(() => {
  synth = createSyntheticPackage({ activeTargets: ['vscode'], filesPerTarget: 4 });
  packageRoot = synth.packageRoot;
});
test.after(() => synth?.cleanup());

function directory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  chmodSync(path, 0o700);
}

test('VS Code target project publication commits scoped .evcrate-vscode without clobbering .evcrate.json', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-vscode-project-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home);
  directory(project);

  const projectVscode = join(project, '.evcrate-vscode');
  directory(projectVscode);
  const userConfig = join(projectVscode, '.evcrate.json');
  writeFileSync(userConfig, '{"customUserSetting":true}\n', { mode: 0o600 });
  const unownedUserDoc = join(projectVscode, 'my-notes.txt');
  writeFileSync(unownedUserDoc, 'do not delete\n', { mode: 0o600 });

  try {
    const context = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['vscode']
    });
    const request = { scope: 'project', selectedTargets: ['vscode'] };
    const identity = resolvePublicationProjectContext(context).projectIdentity;

    const preview = publishDryRun(context, request);
    assert.equal(preview.scope, 'project');
    assert.equal(preview.phases.length, 1);
    assert.equal(preview.phases[0].phase, 'harness');
    assert.equal(preview.phases[0].scope, 'project');

    const result = publishApply(context, {}, request);
    assert.equal(result.scope, 'project');
    assert.equal(result.phases.length, 1);
    assert.equal(result.phases[0].phase, 'harness');
    assert.equal(result.phases[0].scope, 'project');

    assert.equal(existsSync(join(projectVscode, 'plugin.json')), true);
    assert.equal(readFileSync(userConfig, 'utf8'), '{"customUserSetting":true}\n');
    assert.equal(readFileSync(unownedUserDoc, 'utf8'), 'do not delete\n');
    assert.equal(existsSync(join(project, '.evcrate')), false);
    assert.equal(existsSync(join(home, '.evcrate-vscode')), false);

    const projectState = join(context.stateRoot, 'project-publication', identity);
    const ownership = JSON.parse(readFileSync(join(projectState, 'ownership.json'), 'utf8'));
    assert.equal(ownership.schema_version, 4);
    assert.equal(ownership.scope, 'project');
    assert.equal(ownership.status, 'complete');
    assert.equal(ownership.destination_root, project);
    assert.deepEqual(ownership.selected_targets, ['vscode']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('Scope-isolated recovery preserves independent scopes for VS Code target', () => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-vscode-recovery-'));
  const home = join(root, 'home');
  const project = join(root, 'project');
  directory(home);
  directory(project);

  try {
    const homeContext = resolveInvocationContext({ packageRoot, cwd: packageRoot, home, targets: ['vscode'] });
    publishApply(homeContext);

    const projectContext = resolveInvocationContext({
      packageRoot, cwd: packageRoot, home, projectRoot: project, targets: ['vscode']
    });
    const request = { scope: 'project', selectedTargets: ['vscode'] };
    const identity = resolvePublicationProjectContext(projectContext).projectIdentity;
    publishApply(projectContext, {}, request);

    const projectRecovery = recoverPublication(projectContext, {
      scope: 'project', projectIdentity: identity, releaseId: null
    });
    assert.equal(projectRecovery.action, 'none');
    assert.equal(existsSync(join(home, '.evcrate-vscode', 'plugin.json')), true);

    const homeRecovery = recoverPublication(homeContext, {
      scope: 'home', projectIdentity: null, releaseId: null
    });
    assert.equal(homeRecovery.action, 'none');
    assert.equal(existsSync(join(project, '.evcrate-vscode', 'plugin.json')), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
