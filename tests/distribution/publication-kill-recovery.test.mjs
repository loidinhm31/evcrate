import test from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync
} from 'node:fs';
import { dirname, join } from 'node:path';

import { makeTempDir } from './parity-verification-helpers.mjs';
import {
  CHILD_LIMIT, CREATED, DELETED, UPDATED, assertKilled, assertNoLeftovers, assertPersonFiles, assertSucceeded,
  backupStep, buildPackages, commitStep, createCase, describeStep, journalPath, killedCase, markerPath,
  placeStep, publish, readEverything, readJson, readTree, recover, referenceUpgrade, savedFiles,
  skillPath, stageStep, toOlderState, writeJson
} from './publication-kill-helpers.mjs';

const limited = { concurrency: CHILD_LIMIT };
const [updated, created, deleted] = [UPDATED, CREATED, DELETED].map((path) => skillPath('claude', path));
const SCOPES = { project: 'project', home: 'home' };

let packages;
let cases;
/** An undisturbed upgrade from v1 to v2 for each scope, with the old content of the changed files. */
const upgrades = {};

test.before(async () => {
  packages = await buildPackages(['claude']);
  cases = makeTempDir('evcrate-kill-cases-');
  await Promise.all(Object.keys(SCOPES).map(async (scope) => {
    upgrades[scope] = await referenceUpgrade(cases, packages.claude, 'claude', { scope });
  }));
});
test.after(() => {
  for (const root of [packages?.root, cases]) if (root) rmSync(root, { recursive: true, force: true });
});

const each = (t, samples, task) => Promise.all(
  Object.entries(samples).map(([name, sample]) => t.test(name, () => task(sample)))
);
const run = (item, options) => recover(item, packages.claude.v2, options);
const killed = (scope, killAt, options) => killedCase(cases, packages.claude, upgrades[scope], killAt, options);
/** An upgrade with every file replaced, killed right before or right after it is committed. */
const upgraded = (scope, finished) => killed(scope, commitStep(upgrades[scope].steps) + (finished ? 1 : 0));
const workspaceOf = (item) => readJson(journalPath(item)).workspace_root;

async function assertDone(item, tree, after = upgrades[item.scope].after) {
  assert.deepEqual(readTree(item), tree);
  assert.deepEqual(savedFiles(item), {});
  assertPersonFiles(item);
  assertNoLeftovers(item);
  assertSucceeded(await publish(item, packages.claude.v2), 'publish after recover');
  assert.deepEqual(readTree(item), after);
  assertPersonFiles(item);
  assertNoLeftovers(item);
}
async function assertRolledBack(item, tree = upgrades[item.scope].before, after = undefined) {
  const result = await run(item);
  assertSucceeded(result, 'recover');
  // A home publish of an older evcrate has two phases.
  assert.deepEqual([...new Set(result.output.payload.phases.map(({ action }) => action))], ['rolled-back']);
  await assertDone(item, tree, after);
}
async function assertRefused(item, what, codes = /^(?:RECOVERY_FAILED|PATH_UNSAFE)$/u) {
  const everything = readEverything(item);
  const result = await run(item);
  assert.notEqual(result.code, 0, `${what} is refused`);
  assert.match(result.errorCode, codes, what);
  assert.deepEqual(readEverything(item), everything, `${what}: nothing changes`);
}
/** Kills a recovery that has restored every file and written its marker, right before it removes the workspace. */
let cleanupStep;
async function killBeforeCleanup(item) {
  cleanupStep ??= (async () => {
    const other = await upgraded('project', false);
    const workspace = workspaceOf(other);
    return (await run(other)).steps.find(({ op, paths }) => op === 'rm' && paths[0] === workspace).step;
  })();
  const workspace = workspaceOf(item);
  const result = await run(item, { killAt: await cleanupStep });
  assertKilled(result);
  assert.deepEqual(result.steps.at(-1).paths, [workspace], 'only the clean-up is left');
}
async function restoredCase(scope) {
  const item = await upgraded(scope, false);
  await killBeforeCleanup(item);
  return item;
}

for (const scope of Object.keys(SCOPES)) {
  for (const finished of [false, true]) {
    const kind = finished ? 'finished' : 'undone';
    test(`recovery of ${kind} ${scope} publishes can be killed at any step`, limited, async (t) => {
      const { before, after } = upgrades[scope];
      const reference = await upgraded(scope, finished);
      const { steps, ...result } = await run(reference);
      assertSucceeded(result, 'recover');
      assert.deepEqual(readTree(reference), finished ? after : before);
      t.diagnostic(`steps of the recovery, ${kind}, ${scope}: ${steps.length}`);
      await Promise.all(steps.map((entry) => t.test(
        `killed before step ${entry.step}: ${describeStep(reference, entry)}`,
        async () => {
          const item = await upgraded(scope, finished);
          const stopped = await run(item, { killAt: entry.step });
          assertKilled(stopped);
          assert.equal(describeStep(item, stopped.steps.at(-1)), describeStep(reference, entry));
          assertSucceeded(await run(item), 'second recover');
          await assertDone(item, finished ? after : before);
          rmSync(item.root, { recursive: true, force: true });
        }
      )));
    });
  }
}

test('recovery finishes when its clean-up was killed halfway', limited, async (t) => {
  const remove = (...names) => (item) => {
    for (const name of names) rmSync(join(workspaceOf(item), name), { recursive: true });
  };
  // Journal v2 could say `promoted` itself. Without `progress/` that looks like missing evidence.
  const olderJournal = (item, version) => {
    const { operations } = readJson(journalPath(item));
    toOlderState(item, version, () => operations.map((operation, index) => {
      if (operation.action === 'noop') return operation;
      const file = join(item.destination, operation.destination);
      const { dev, ino, size } = lstatSync(operation.action === 'delete' ? dirname(file) : file);
      return {
        ...operation, promoted: true,
        intended: operation.action === 'delete' ? { present: false }
          : { present: true, kind: 'file', device: dev, inode: ino, size, hash: operation.intendedHash }
      };
    }));
  };
  const samples = {
    'without progress/': remove('progress'),
    'without backups/': remove('backups'),
    'an empty workspace': remove('progress', 'backups'),
    'no workspace': (item) => rmSync(workspaceOf(item), { recursive: true })
  };
  await each(t, Object.fromEntries(Object.keys(SCOPES).flatMap((scope) => Object.entries(samples)
    .map(([name, damage]) => [`${scope}: ${name}`, { scope, damage }]))), async ({ scope, damage }) => {
    const item = await restoredCase(scope);
    damage(item);
    await assertRolledBack(item);
  });
  await each(t, Object.fromEntries(Object.keys(SCOPES).flatMap((scope) => [2, 3]
    .map((version) => [`${scope}: journal v${version} with promoted inside`, { scope, version }]))),
  async ({ scope, version }) => {
    const item = await upgraded(scope, false);
    olderJournal(item, version);
    await killBeforeCleanup(item);
    remove('progress')(item);
    await assertRolledBack(item);
  });
});

test('a replaced workspace is refused during clean-up', limited, async (t) => {
  const samples = {
    'another folder': (workspace) => {
      mkdirSync(workspace);
      writeFileSync(join(workspace, 'mine.txt'), 'file of the person\n');
    },
    'a link': (workspace) => symlinkSync(`${workspace}-moved`, workspace),
    'a file': (workspace) => writeFileSync(workspace, 'file of the person\n')
  };
  await each(t, samples, async (replace) => {
    const item = await restoredCase('project');
    const workspace = workspaceOf(item);
    renameSync(workspace, `${workspace}-moved`);
    replace(workspace);
    await assertRefused(item, 'the replaced workspace');
    rmSync(workspace, { recursive: true });
    renameSync(`${workspace}-moved`, workspace);
    await assertRolledBack(item);
  });
});

test('only the exact recovered marker of this publish allows the clean-up', limited, async (t) => {
  /** One change per field: another value of the same type, so that only the comparison can notice it. */
  const changes = {
    phase: 'shared', scope: 'home', status: 'promoting', release_id: 'f'.repeat(32), selected_targets: ['codex'],
    binding_order: ['.claude', '.evcrate'], managed_paths: {}, previous_managed_paths: {},
    build_manifest_path: '.evcrate/other.json', build_manifest_digest: 'a'.repeat(64),
    transaction_dir: `release-${'f'.repeat(32)}`, retained_release_id: 'f'.repeat(32), destination_root: '/other',
    durable_state_root: '/other', workspace_root: '/other', workspace_name: '.evcrate-publish-other',
    project_identity: 'a'.repeat(64), retention: 'bounded-one-home-release'
  };
  const top = { schema_version: 2, transaction_type: 'other', scope: 'home', records: {} };
  const item = await restoredCase('project');
  const marker = readJson(markerPath(item));
  const { harness } = marker.records;
  assert.equal(harness.status, 'recovered');
  assert.deepEqual(Object.keys(changes).sort(), Object.keys(harness).sort(), 'every field is changed once');
  assert.deepEqual(Object.keys(top).sort(), Object.keys(marker).sort());
  const forged = [
    ...Object.entries(changes).map(([key, value]) =>
      [key, { ...marker, records: { harness: { ...harness, [key]: value } } }]),
    ...Object.entries(top).map(([key, value]) => [`top-level ${key}`, { ...marker, [key]: value }]),
    ['release', { ...marker, records: { harness: {
      ...harness, release_id: 'f'.repeat(32), transaction_dir: `release-${'f'.repeat(32)}`,
      workspace_name: `.evcrate-publish-${'f'.repeat(32)}`,
      workspace_root: join(dirname(harness.workspace_root), `.evcrate-publish-${'f'.repeat(32)}`)
    } } }],
    ['one path less', { ...marker, records: { harness: {
      ...harness, managed_paths: { claude: { '.claude': harness.managed_paths.claude['.claude'].slice(1) } }
    } } }],
    ['no marker', null]
  ];
  t.diagnostic(`changed markers: ${forged.length}`);
  // A refused recovery changes nothing, so one case can take them all.
  for (const [name, value] of forged) {
    if (value === null) rmSync(markerPath(item)); else writeJson(markerPath(item), value);
    // A marker that no evcrate can write fails when it is read, with another code.
    await assertRefused(item, `a marker with another ${name}`, /^(?:RECOVERY_FAILED|PATH_UNSAFE|PUBLICATION_FAILED)$/u);
    assert.ok(existsSync(workspaceOf(item)));
  }
  writeJson(markerPath(item), marker);
  await assertRolledBack(item);

  await each(t, SCOPES, async (scope) => {
    const committed = await upgraded(scope, true);
    const promoting = readJson(markerPath(committed));
    const record = promoting.records.harness;
    writeJson(markerPath(committed), { ...promoting, records: { ...promoting.records, harness: {
      ...record, status: 'recovered', managed_paths: record.previous_managed_paths, retained_release_id: null
    } } });
    await assertRefused(committed, 'a recovered marker next to a committed journal');
    writeJson(markerPath(committed), promoting);
    assertSucceeded(await run(committed), 'recover');
    await assertDone(committed, upgrades[scope].after);
  });
});

test('a workspace deleted by hand is refused until the old files are back', limited, async (t) => {
  const samples = Object.fromEntries(Object.keys(SCOPES).flatMap((scope) => [
    [`${scope}: past an update`, { scope, path: updated, step: placeStep }],
    [`${scope}: past a delete`, { scope, path: deleted, step: backupStep }]
  ]));
  await each(t, samples, async ({ scope, path, step }) => {
    const { item: reference, steps } = upgrades[scope];
    const item = await killed(scope, step(reference, steps, path) + 1);
    const { operations, workspace_root: workspace } = readJson(journalPath(item));
    const old = [updated, deleted].map((name) => [name, operations.find(({ destination }) => destination === name)])
      .map(([name, { backup }]) => [join(item.destination, name), join(workspace, backup)])
      .filter(([, backup]) => existsSync(backup)).map(([file, backup]) => [file, readFileSync(backup)]);
    assert.ok(old.length > 0);
    rmSync(workspace, { recursive: true });
    await assertRefused(item, 'an unfinished publish without its workspace');
    for (const [file, content] of old) writeFileSync(file, content);
    if (path === deleted) {
      await assertRefused(item, 'a created file that is still there');
      rmSync(join(item.destination, created));
    }
    await assertRolledBack(item);
  });
});

/** A publish that finds a damaged staged file before its first change, so that it undoes itself. */
const damageAfter = (reference, steps) => ({
  actionAfter: stageStep(reference, steps, updated), action: "fs.writeFileSync(paths[1], 'damaged');"
});

for (const scope of Object.keys(SCOPES)) {
  test(`a ${scope} publish killed while it undoes itself can be recovered`, limited, async (t) => {
    const { item: reference, steps, before } = upgrades[scope];
    const upgrade = damageAfter(reference, steps);
    const undone = createCase(cases, 'claude', { scope });
    assertSucceeded(await publish(undone, packages.claude.v1), 'first publish');
    const result = await publish(undone, packages.claude.v2, upgrade);
    assert.equal(result.errorCode, 'PUBLICATION_FAILED');
    const points = result.steps.slice(upgrade.actionAfter);
    t.diagnostic(`steps of the undo, ${scope}: ${points.length}`);
    await Promise.all(points.map((entry) => t.test(
      `killed before step ${entry.step}: ${describeStep(undone, entry)}`,
      async () => {
        const item = await killed(scope, entry.step, upgrade);
        assertSucceeded(await run(item), 'recover');
        await assertDone(item, before);
        rmSync(item.root, { recursive: true, force: true });
      }
    )));
  });

  test(`a first ${scope} publish killed while it undoes itself can be recovered`, limited, async (t) => {
    const reference = createCase(cases, 'claude', { scope });
    const before = readTree(reference);
    const first = await publish(reference, packages.claude.v2);
    assertSucceeded(first, 'first publish');
    const after = readTree(reference);
    const staged = first.steps.find(({ op, paths }) => op === 'rename' && /[\\/]stage[\\/][0-9]+$/u.test(paths[1]));
    const damage = { actionAfter: staged.step, action: "fs.writeFileSync(paths[1], 'damaged');" };
    const undone = createCase(cases, 'claude', { scope });
    const result = await publish(undone, packages.claude.v2, damage);
    assert.equal(result.errorCode, 'PUBLICATION_FAILED');
    const points = result.steps.slice(damage.actionAfter);
    t.diagnostic(`steps of the undo of a first publish, ${scope}: ${points.length}`);
    await Promise.all(points.map((entry) => t.test(
      `killed before step ${entry.step}: ${describeStep(undone, entry)}`,
      async () => {
        const item = createCase(cases, 'claude', { scope });
        assertKilled(await publish(item, packages.claude.v2, { ...damage, killAt: entry.step }));
        assertSucceeded(await run(item), 'recover');
        await assertDone(item, before, after);
        rmSync(item.root, { recursive: true, force: true });
      }
    )));
  });
}

/**
 * An older evcrate undid a publish in the order workspace, journal, marker. A kill in between left the
 * marker of the publish, without a workspace and with or without the journal.
 */
async function olderUndo(scope, { journal, version }) {
  const { item: reference, steps } = upgrades[scope];
  const item = await killed(scope, backupStep(reference, steps, updated));
  if (version !== undefined) toOlderState(item, version);
  const workspace = workspaceOf(item);
  rmSync(workspace, { recursive: true });
  if (!journal) rmSync(journalPath(item));
  return { item, workspace };
}

test('an undo that an older evcrate did not finish can be recovered', limited, async (t) => {
  const samples = Object.fromEntries(Object.keys(SCOPES).flatMap((scope) => [undefined, 2, 3].flatMap((version) =>
    [true, false].map((journal) => [
      `${scope}: ${version === undefined ? 'current state' : `state with journal v${version}`}, `
        + `${journal ? 'journal' : 'no journal'} left`, { scope, version, journal }
    ]))));
  await each(t, samples, async ({ scope, version, journal }) => {
    const { item } = await olderUndo(scope, { journal, version });
    await assertRolledBack(item);
  });
  await t.test('a file that was changed since', async () => {
    const { item } = await olderUndo('project', { journal: true });
    writeFileSync(join(item.project, updated), 'written by the person\n');
    await assertRefused(item, 'a changed file');
  });
});

test('only the promoting record of a marker without a journal is changed', limited, async (t) => {
  await t.test('project', async () => {
    const { item } = await olderUndo('project', { journal: false });
    const path = markerPath(item);
    const { records: { harness }, ...marker } = readJson(path);
    const tree = readTree(item);
    const result = await run(item);
    assertSucceeded(result, 'recover');
    assert.deepEqual(result.output.payload.phases, [{
      action: 'rolled-back', bindingOrder: ['.claude'], phase: 'harness', releaseId: harness.release_id,
      scope: 'project', selectedTargets: ['claude']
    }]);
    assert.deepEqual(readJson(path), { ...marker, records: { harness: {
      ...harness, status: 'recovered', managed_paths: harness.previous_managed_paths, retained_release_id: null
    } } });
    assert.deepEqual(readTree(item), tree);
  });
  await t.test('home, next to a complete record', async () => {
    const { item } = await olderUndo('home', { journal: false, version: 2 });
    const path = markerPath(item);
    const { records: { shared, harness }, ...marker } = readJson(path);
    const release = 'e'.repeat(32);
    const complete = {
      ...shared, status: 'complete', release_id: release, transaction_dir: `release-${release}`,
      workspace_name: `release-${release}`, workspace_root: join(dirname(shared.workspace_root), `release-${release}`)
    };
    writeJson(path, { ...marker, records: { shared: complete, harness } });
    const tree = readTree(item);
    const result = await run(item);
    assertSucceeded(result, 'recover');
    assert.deepEqual(readJson(path), { ...marker, records: { shared: complete, harness: {
      ...harness, status: 'recovered', managed_paths: harness.previous_managed_paths, retained_release_id: null
    } } });
    assert.deepEqual(readTree(item), tree);
  });
});

test('a promoting marker without a journal is refused when it proves nothing', limited, async (t) => {
  const samples = {
    'its workspace exists': ['project', undefined, (item, workspace) => mkdirSync(workspace)],
    'records of two publishes': ['home', 2, (item) => {
      const marker = readJson(markerPath(item));
      const { shared } = marker.records;
      const release = 'e'.repeat(32);
      writeJson(markerPath(item), { ...marker, records: { ...marker.records, shared: {
        ...shared, release_id: release, transaction_dir: `release-${release}`, workspace_name: `release-${release}`,
        workspace_root: join(dirname(shared.workspace_root), `release-${release}`)
      } } });
    }],
    'a version 1 marker': ['home', undefined, (item) => {
      const { harness } = readJson(markerPath(item)).records;
      writeJson(markerPath(item), {
        schema_version: 1, status: 'promoting', transaction_type: 'target-publication',
        ...Object.fromEntries(['release_id', 'selected_targets', 'build_manifest_path', 'build_manifest_digest',
          'transaction_dir', 'retained_release_id'].map((key) => [key, harness[key]])),
        binding_order: ['.evcrate/bin', ...harness.binding_order],
        managed_paths: harness.managed_paths.claude, previous_managed_paths: harness.previous_managed_paths.claude
      });
    }]
  };
  await each(t, samples, async ([scope, version, change]) => {
    const { item, workspace } = await olderUndo(scope, { journal: false, version });
    change(item, workspace);
    await assertRefused(item, 'the marker');
  });
});
