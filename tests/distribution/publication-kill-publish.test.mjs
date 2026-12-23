import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { makeTempDir } from './parity-verification-helpers.mjs';
import {
  CHILD_LIMIT, CREATED, DELETED, PI_SETTINGS, UPDATED, assertKilled, assertNoLeftovers, assertPersonFiles,
  assertSucceeded, backupStep, buildPackages, commitStep, createCase, describeStep, firstRecordStep, placeStep,
  publish, readTree, recover, skillPath, stageStep
} from './publication-kill-helpers.mjs';

let packages;
let cases;
/** An undisturbed upgrade of a project from v1 to v2 for each target. */
const upgrades = {};

async function undisturbedUpgrade(target, options) {
  const item = createCase(cases, target, options);
  assertSucceeded(await publish(item, packages[target].v1), 'first publish');
  const before = readTree(item);
  const result = await publish(item, packages[target].v2);
  assertSucceeded(result, 'upgrade');
  const after = readTree(item);
  assertPersonFiles(item);
  assertNoLeftovers(item);
  return { item, before, after, steps: result.steps };
}

test.before(async () => {
  packages = await buildPackages(['claude', 'vscode', 'omp', 'pi']);
  cases = makeTempDir('evcrate-kill-cases-');
  await Promise.all(['claude', 'vscode', 'omp', 'pi'].map(async (target) => {
    upgrades[target] = await undisturbedUpgrade(target);
  }));
});
test.after(() => {
  for (const root of [packages?.root, cases]) if (root) rmSync(root, { recursive: true, force: true });
});

/** Publishes v1, then kills the publish of v2 before step `killAt`. */
async function killedUpgrade(target, killAt, reference = upgrades[target]) {
  const item = createCase(cases, target);
  assertSucceeded(await publish(item, packages[target].v1), 'first publish');
  assert.deepEqual(readTree(item), reference.before, 'the first publish is the same in every case');
  const killed = await publish(item, packages[target].v2, { killAt });
  assertKilled(killed);
  assert.equal(
    describeStep(item, killed.steps.at(-1)), describeStep(reference.item, reference.steps[killAt - 1]),
    'the kill hit the intended step'
  );
  return item;
}

/** After a kill: `recover` undoes or finishes the publish, and the next publish works. */
async function assertRecovers(item, packageDir, { before, after, finished }) {
  assertSucceeded(await recover(item, packageDir), 'recover');
  assert.deepEqual(readTree(item), finished ? after : before, finished ? 'not finished' : 'not undone');
  assertPersonFiles(item);
  assertNoLeftovers(item);
  assertSucceeded(await publish(item, packageDir), 'publish after recover');
  assert.deepEqual(readTree(item), after);
  assertPersonFiles(item);
  assertNoLeftovers(item);
}

/** The steps right after the first change of the updated, created and deleted file. */
function changePoints({ item, steps }) {
  return {
    'update moved away': backupStep(item, steps, skillPath(item.target, UPDATED)) + 1,
    'update replaced': placeStep(item, steps, skillPath(item.target, UPDATED)) + 1,
    'create placed': placeStep(item, steps, skillPath(item.target, CREATED)) + 1,
    'delete moved away': backupStep(item, steps, skillPath(item.target, DELETED)) + 1
  };
}

test('a project upgrade killed at any step can be recovered', { concurrency: CHILD_LIMIT }, async (t) => {
  const reference = upgrades.claude;
  const committed = commitStep(reference.steps);
  t.diagnostic(`steps of the project upgrade: ${reference.steps.length}`);
  await Promise.all(reference.steps.map((entry) => t.test(
    `killed before step ${entry.step}: ${describeStep(reference.item, entry)}`,
    async () => {
      const item = await killedUpgrade('claude', entry.step);
      await assertRecovers(item, packages.claude.v2, { ...reference, finished: entry.step > committed });
      rmSync(item.root, { recursive: true, force: true });
    }
  )));
});

test('a first publish to an empty project can be recovered', { concurrency: CHILD_LIMIT }, async (t) => {
  const reference = createCase(cases, 'claude');
  const before = readTree(reference);
  const { steps, ...result } = await publish(reference, packages.claude.v2);
  assertSucceeded(result, 'first publish');
  const after = readTree(reference);
  const committed = commitStep(steps);
  const points = {
    'first temporary record': firstRecordStep(steps),
    'a create placed': placeStep(reference, steps, skillPath('claude', CREATED)) + 1,
    'all placed, not committed': committed,
    committed: committed + 1
  };
  await Promise.all(Object.entries(points).map(([name, killAt]) => t.test(name, async () => {
    const item = createCase(cases, 'claude');
    assertKilled(await publish(item, packages.claude.v2, { killAt }));
    await assertRecovers(item, packages.claude.v2, { before, after, finished: killAt > committed });
  })));
});

test('killed upgrades of the other targets can be recovered', { concurrency: CHILD_LIMIT }, async (t) => {
  const samples = ['vscode', 'omp', 'pi'].flatMap((target) => {
    const points = changePoints(upgrades[target]);
    return ['update replaced', 'create placed'].map((name) => ({ target, name, killAt: points[name] }));
  });
  await Promise.all(samples.map(({ target, name, killAt }) => t.test(`${target}: ${name}`, async () => {
    const item = await killedUpgrade(target, killAt);
    await assertRecovers(item, packages[target].v2, { ...upgrades[target], finished: false });
  })));
});

test('a kill at the merged Pi settings file can be recovered', { concurrency: CHILD_LIMIT }, async (t) => {
  const settings = JSON.stringify({ theme: 'dark', packages: ['npm:package-of-the-person@1.0.0'] });
  const samples = [
    { action: 'merge-create', files: {} },
    { action: 'merge-update', files: { [PI_SETTINGS]: settings } }
  ];
  await Promise.all(samples.map(({ action, files }) => t.test(action, async () => {
    const reference = createCase(cases, 'pi', { files });
    const before = readTree(reference);
    const first = await publish(reference, packages.pi.v2);
    assertSucceeded(first, 'first publish');
    const after = readTree(reference);
    const change = first.output.payload.phases[0].changes.find(({ path }) => path.endsWith('settings.json'));
    assert.equal(change?.action, action);
    const merged = JSON.parse(readFileSync(join(reference.project, PI_SETTINGS), 'utf8'));
    assert.equal(merged.theme, action === 'merge-update' ? 'dark' : undefined);

    const item = createCase(cases, 'pi', { files });
    const killAt = placeStep(reference, first.steps, PI_SETTINGS) + 1;
    assertKilled(await publish(item, packages.pi.v2, { killAt }));
    await assertRecovers(item, packages.pi.v2, { before, after, finished: false });
  })));
});

test('publishing straight after a kill recovers first', { concurrency: CHILD_LIMIT }, async (t) => {
  const { steps, after } = upgrades.claude;
  const points = { ...changePoints(upgrades.claude), committed: commitStep(steps) + 1 };
  await Promise.all(Object.entries(points).map(([name, killAt]) => t.test(name, async () => {
    const item = await killedUpgrade('claude', killAt);
    assertSucceeded(await publish(item, packages.claude.v2), 'publish after the kill');
    assert.deepEqual(readTree(item), after);
    assertPersonFiles(item);
    assertNoLeftovers(item);
  })));
});

test('the older build can be published after a killed upgrade', async () => {
  // The marker already lists the files of v2, so the file that v2 was going to delete looks like a
  // file of the person until the killed publish is undone. VS Code refuses to publish over those.
  const { item: reference, steps, before } = upgrades.vscode;
  const item = await killedUpgrade('vscode', backupStep(reference, steps, skillPath('vscode', DELETED)));
  assertSucceeded(await publish(item, packages.vscode.v1), 'publish of the older build');
  assert.deepEqual(readTree(item), before);
  assertPersonFiles(item);
  assertNoLeftovers(item);
});

test('a staged file damaged before its record undoes the publish', { concurrency: CHILD_LIMIT }, async (t) => {
  const { item: reference, steps, before, after } = upgrades.claude;
  // The updated file is the first change of the upgrade; the created file follows it.
  await Promise.all([UPDATED, CREATED].map((path) => t.test(path, async () => {
    const item = createCase(cases, 'claude');
    assertSucceeded(await publish(item, packages.claude.v1), 'first publish');
    const result = await publish(item, packages.claude.v2, {
      actionAfter: stageStep(reference, steps, skillPath('claude', path)),
      action: "fs.writeFileSync(paths[1], 'damaged');"
    });
    assert.equal(result.errorCode, 'PUBLICATION_FAILED');
    assert.deepEqual(readTree(item), before);
    assertPersonFiles(item);
    assertNoLeftovers(item);
    assertSucceeded(await publish(item, packages.claude.v2), 'next publish');
    assert.deepEqual(readTree(item), after);
  })));
});

test('recovery refuses unknown names in progress/', async () => {
  const item = await killedUpgrade('claude', changePoints(upgrades.claude)['create placed']);
  const workspace = readdirSync(item.project).find((name) => name.startsWith('.evcrate-publish-'));
  const progress = join(item.project, workspace, 'progress');
  // Only the exact name of a temporary record is skipped, so most of these differ from it in one part.
  for (const name of [
    'extra.txt', '0.json.tmp', '.0.json.tmp', '.x.json.123.0123456789abcdef.tmp',
    '.0.json.x.0123456789abcdef.tmp', '.0.json.123.0123456789abcde.tmp', '.0.json.123.0123456789ABCDEF.tmp',
    '.0.json.123.0123456789abcdef.tmp.bak', 'x.0.json.123.0123456789abcdef.tmp'
  ]) {
    writeFileSync(join(progress, name), '');
    const tree = readTree(item);
    const result = await recover(item, packages.claude.v2);
    assert.equal(result.errorCode, 'RECOVERY_FAILED', name);
    assert.deepEqual(readTree(item), tree, `${name}: nothing changes`);
    rmSync(join(progress, name));
  }
  writeFileSync(join(progress, '.0.json.123.0123456789abcdef.tmp'), '');
  await assertRecovers(item, packages.claude.v2, { ...upgrades.claude, finished: false });
});

test('a file the person writes during a publish is kept', { concurrency: CHILD_LIMIT }, async (t) => {
  const { item: reference, steps } = await undisturbedUpgrade('claude', { scope: 'home' });
  const updated = skillPath('claude', UPDATED);
  const deleted = skillPath('claude', DELETED);
  const samples = [
    ['changed between its record and its replacement', updated, { actionAt: backupStep(reference, steps, updated) }],
    ['changed right after its replacement', updated, { actionAfter: placeStep(reference, steps, updated) }],
    ['created again during its delete', deleted, { actionAfter: backupStep(reference, steps, deleted) }]
  ];
  await Promise.all(samples.map(([name, path, at]) => t.test(name, async () => {
    const item = createCase(cases, 'claude', { scope: 'home' });
    assertSucceeded(await publish(item, packages.claude.v1), 'first publish');
    const file = join(item.home, path);
    const action = `fs.writeFileSync(${JSON.stringify(file)}, 'written by the person\\n');`;
    const result = await publish(item, packages.claude.v2, { ...at, action });
    assert.equal(result.errorCode, 'CAS_CONFLICT');
    const [staged, recorded] = result.steps.slice(0, at.actionAt ?? at.actionAfter)
      .map(({ op, paths }) => (op === 'rename' ? /\/((?:stage|progress)\/[0-9]+(?:\.json)?)$/u.exec(paths[1])?.[1] : null))
      .filter(Boolean).slice(-2);
    assert.equal(recorded, `${staged.replace('stage', 'progress')}.json`, 'the file was recorded first');
    assert.equal(readFileSync(file, 'utf8'), 'written by the person\n');
    assertPersonFiles(item);
  })));
});
