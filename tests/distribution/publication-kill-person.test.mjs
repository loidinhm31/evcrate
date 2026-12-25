import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync,
  truncateSync, writeFileSync
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { MAX_PUBLICATION_FILE_BYTES } from '../../dist/distribution/publication-inventory.js';
import { collectRelativeFiles, makeTempDir, packageRoot } from './parity-verification-helpers.mjs';
import {
  CHILD_LIMIT, CREATED, DELETED, NO_DIRECTORY_SYNC, NO_MKFIFO, UPDATED, assertKilled, assertNoLeftovers,
  assertPersonFiles, assertSucceeded, backupStep, buildPackages, commitStep, createCase, createCasePool, describeStep,
  firstRecordStep, journalPath, killedCase, markerPath, operationIndex, placeStep, publish, readEverything, readJson,
  readPublishedTree, recover, referenceUpgrade, runScript, savedFiles, skillPath, toOlderState
} from './publication-kill-helpers.mjs';

const limited = { concurrency: CHILD_LIMIT };
const SCOPES = ['project', 'home'];
// Two files that both versions publish with the same content, so an upgrade does not touch them.
const [updated, created, deleted, same, alsoSame] = [
  UPDATED, CREATED, DELETED, 'debugging/SKILL.md', 'planning/SKILL.md'
].map((path) => skillPath('claude', path));
const MINE = 'written by the person\n';
const copyOf = (path) => `at-recovery/${path}`;
const oldOf = (path) => `before-publish/${path}`;

let packages;
let cases;
/** An undisturbed upgrade from v1 to v2 for each scope. */
const upgrades = {};
/** What v1 and v2 publish, by path. */
const OLD = {};
const NEW = {};

const read = (item, path) => {
  const file = join(item.destination, path);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
};
test.before(async () => {
  packages = await buildPackages(['claude']);
  cases = makeTempDir('evcrate-kill-cases-');
  await Promise.all(SCOPES.map(async (scope) => {
    upgrades[scope] = await referenceUpgrade(cases, packages.claude, 'claude', { scope });
  }));
  const first = createCase(cases, 'claude');
  assertSucceeded(await publish(first, packages.claude.v1), 'publish of v1');
  for (const path of [updated, created, deleted, same, alsoSame]) {
    OLD[path] = read(first, path);
    NEW[path] = read(upgrades.project.item, path);
  }
  assert.deepEqual([OLD[created], NEW[deleted]], [null, null]);
  assert.deepEqual([NEW[same], NEW[alsoSame]], [OLD[same], OLD[alsoSame]]);
});
test.after(() => {
  for (const root of [packages?.root, cases]) if (root) rmSync(root, { recursive: true, force: true });
});

/** `skip` returns why a sample cannot run here, or `false`. */
const each = (t, samples, task, skip = () => false) => Promise.all(
  Object.entries(samples).map(([name, sample]) => t.test(name, { skip: skip(name) }, () => task(sample)))
);
const skipSpecialFile = (name) => name.includes('a special file') && NO_MKFIFO;
const inBothScopes = (samples) => Object.fromEntries(SCOPES.flatMap((scope) =>
  Object.entries(samples).map(([name, sample]) => [`${scope}: ${name}`, { scope, sample }])));
const run = (item, options) => recover(item, packages.claude.v2, options);

/** Where the upgrade is killed: the step before which it stops. */
const POINTS = {
  staged: ({ steps }) => steps.find(({ op, paths }) => op === 'rename' && paths[1] === journalOf(steps)).step + 1,
  announced: ({ steps }) => firstRecordStep(steps),
  'update recorded': ({ item, steps }) => backupStep(item, steps, updated),
  'update replaced': ({ item, steps }) => placeStep(item, steps, updated) + 1,
  'create recorded': ({ item, steps }) => placeStep(item, steps, created),
  'delete recorded': ({ item, steps }) => backupStep(item, steps, deleted),
  'delete moved away': ({ item, steps }) => backupStep(item, steps, deleted) + 1,
  deleted: ({ item, steps }) => backupStep(item, steps, deleted) + 2,
  upgraded: ({ steps }) => commitStep(steps),
  committed: ({ steps }) => commitStep(steps) + 1
};
const journalOf = (steps) => steps.find(({ paths }) => basename(paths[1] ?? '') === 'publication-journal.json').paths[1];
const lend = createCasePool();
/** Runs `task` with an upgrade that was killed at that point. The case is used again after it. */
const withKilled = (scope, point, task) => lend(`${scope}, ${point}`,
  () => killedCase(cases, packages.claude, upgrades[scope], POINTS[point](upgrades[scope])), task);

/** The person writes or, for `null`, deletes files. */
function change(item, files) {
  for (const [path, content] of Object.entries(files)) {
    const file = join(item.destination, path);
    rmSync(file, { recursive: true, force: true });
    if (content === null) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}
/** The paths of one change in the workspace. */
function changeOf(item, path) {
  const journal = readJson(journalPath(item));
  const [index, workspace] = [operationIndex(journal, path), journal.workspace_root];
  return {
    workspace, file: join(item.destination, path), backup: join(workspace, 'backups', `${index}`),
    staged: join(workspace, 'stage', `${index}`), record: join(workspace, 'progress', `${index}.json`)
  };
}
const recoveredFolder = (item) => {
  const { release_id: id } = readJson(journalPath(item));
  return item.scope === 'home'
    ? join(item.home, '.evcrate', 'publication', `recovered-${id}`) : join(item.project, `.evcrate-recovered-${id}`);
};
const without = (tree, paths) => Object.fromEntries(Object.entries(tree).filter(([path]) => !paths.includes(path)));

/** The person's files are as `files` says, every other one is undone or finished, and `saved` is kept. */
function assertState(item, { files, saved, finished = false }, what) {
  const paths = Object.keys(files);
  assert.deepEqual(Object.fromEntries(paths.map((path) => [path, read(item, path)])), files, what);
  const { before, after } = upgrades[item.scope];
  assert.deepEqual(without(readPublishedTree(item), paths), without(finished ? after : before, paths), what);
  assert.deepEqual(savedFiles(item), saved, what);
  assertPersonFiles(item);
  assertNoLeftovers(item);
}
/** `recover` succeeds with that result, a second one changes nothing, and the next publish works. */
async function assertKept(item, expected) {
  const result = await run(item);
  assertSucceeded(result, 'recover');
  assert.deepEqual(
    [...new Set(result.output.payload.phases.map(({ action }) => action))],
    [expected.finished ? 'finalized' : 'rolled-back']
  );
  assertState(item, expected, 'recover');
  const tree = readEverything(item);
  assertSucceeded(await run(item), 'second recover');
  assert.deepEqual(readEverything(item), tree, 'a second recovery changes nothing');
  assertSucceeded(await publish(item, packages.claude.v2), 'publish after recover');
  const left = expected.unmanaged ?? [];
  assert.deepEqual(without(readPublishedTree(item), left), upgrades[item.scope].after);
  for (const path of left) assert.equal(read(item, path), expected.files[path], 'evcrate does not manage this file');
  assert.deepEqual(savedFiles(item), expected.saved, 'the saved files stay');
}
async function assertRefused(item, what, stays = () => null, options = {}) {
  const [everything, state] = [readEverything(item), stays()];
  const result = await run(item, options);
  assert.match(String(result.errorCode), /^(?:RECOVERY_FAILED|PATH_UNSAFE)$/u, what);
  assert.notEqual(result.code, 0);
  assert.deepEqual(readEverything(item), everything, `${what}: nothing changes`);
  assert.deepEqual(stays(), state);
}

/**
 * Table D of the plan. `at` is where the publish was killed, `files` what the person did, `result` what is there
 * after recovery when that differs, `saved` returns the saved files.
 */
const EDITS = {
  'an updated file is edited': {
    at: 'upgraded', files: { [updated]: MINE },
    saved: () => ({ [copyOf(updated)]: MINE, [oldOf(updated)]: OLD[updated] })
  },
  'an updated file is edited between its record and its replacement': {
    at: 'update recorded', files: { [updated]: MINE }, saved: () => ({ [copyOf(updated)]: MINE })
  },
  'a created file is edited': {
    at: 'upgraded', files: { [created]: MINE }, saved: () => ({ [copyOf(created)]: MINE })
  },
  'a file is made where a create had not run': {
    at: 'update replaced', files: { [created]: MINE }, saved: () => ({ [copyOf(created)]: MINE })
  },
  'a file is made where a create was only recorded': {
    at: 'create recorded', files: { [created]: MINE }, saved: () => ({ [copyOf(created)]: MINE })
  },
  'the content of a create that had not run is written': {
    at: 'create recorded', files: { [created]: 'only in v2\n' }, saved: () => ({ [copyOf(created)]: NEW[created] })
  },
  'a managed file that the publish does not touch is edited': {
    at: 'upgraded', files: { [same]: MINE }, saved: () => ({ [copyOf(same)]: MINE })
  },
  'a file that the publish had not reached is edited': {
    at: 'update replaced', files: { [deleted]: MINE }, saved: () => ({ [copyOf(deleted)]: MINE })
  },
  'a file is edited between its record and its deletion': {
    at: 'delete recorded', files: { [deleted]: MINE }, saved: () => ({ [copyOf(deleted)]: MINE })
  },
  'a deleted file is made again': {
    at: 'deleted', files: { [deleted]: MINE },
    saved: () => ({ [copyOf(deleted)]: MINE, [oldOf(deleted)]: OLD[deleted] })
  },
  'files are edited after the commit': {
    at: 'committed', finished: true, files: { [updated]: MINE, [created]: MINE, [same]: MINE },
    saved: () => ({
      [copyOf(updated)]: MINE, [oldOf(updated)]: OLD[updated], [copyOf(created)]: MINE, [copyOf(same)]: MINE
    })
  },
  'a deleted file is made again after the commit': {
    at: 'committed', finished: true, files: { [deleted]: MINE }, unmanaged: [deleted],
    saved: () => ({ [copyOf(deleted)]: MINE, [oldOf(deleted)]: OLD[deleted] })
  },
  'a file is set back to its old content after the commit': {
    at: 'committed', finished: true, files: () => ({ [updated]: OLD[updated] }),
    saved: () => ({ [copyOf(updated)]: OLD[updated], [oldOf(updated)]: OLD[updated] })
  },
  'a file is saved again without a change after the commit': {
    at: 'committed', finished: true, files: () => ({ [updated]: NEW[updated] }), saved: () => ({})
  }
};
const DELETIONS = {
  'a file that the publish does not touch': { at: 'upgraded', files: { [same]: null } },
  'a file that the publish had not reached': { at: 'update replaced', files: { [deleted]: null } },
  'an updated file between its record and its replacement': { at: 'update recorded', files: { [updated]: null } },
  'a file between its record and its deletion': { at: 'delete recorded', files: { [deleted]: null } },
  'files after the commit': {
    at: 'committed', finished: true, files: { [updated]: null, [created]: null, [same]: null }
  },
  'a created file': { at: 'upgraded', files: { [created]: null } },
  'an updated file, which comes back from its backup': {
    at: 'upgraded', files: { [updated]: null }, result: () => ({ [updated]: OLD[updated] })
  }
};
const valueOf = (value) => (typeof value === 'function' ? value() : value);

const assertSample = (scope, { at, files, result, saved = {}, ...rest }, prepare = () => {}) =>
  withKilled(scope, at, async (item) => {
    prepare(item);
    change(item, valueOf(files));
    await assertKept(item, { files: valueOf(result ?? files), saved: valueOf(saved), ...rest });
  });

test('a file that the person edited stays, and every version is saved', limited, async (t) => {
  await each(t, inBothScopes(EDITS), ({ scope, sample }) => assertSample(scope, sample));
});

test('a file that the person deleted stays missing', limited, async (t) => {
  await each(t, inBothScopes(DELETIONS), ({ scope, sample }) => assertSample(scope, sample));
});

test('older journals keep the files of the person too', limited, async (t) => {
  const names = {
    'an updated file is edited': EDITS, 'a created file is edited': EDITS, 'a deleted file is made again': EDITS,
    'files are edited after the commit': EDITS, 'a created file': DELETIONS, 'files after the commit': DELETIONS
  };
  const samples = Object.fromEntries([2, 3].flatMap((version) => Object.entries(names).map(([name, table]) =>
    [`journal v${version}, ${table === DELETIONS ? 'deleted: ' : ''}${name}`, { version, sample: table[name] }])));
  await each(t, inBothScopes(samples), ({ scope, sample: { version, sample } }) =>
    assertSample(scope, sample, (item) => toOlderState(item, version)));
});

test('the next publish reports a file that the person made at a guarded path as a conflict', limited, async (t) => {
  await each(t, { project: 'project', home: 'home' }, async (scope) => {
    const reference = createCase(cases, 'claude', { scope });
    const first = await publish(reference, packages.claude.v1);
    const guarded = Object.keys(readPublishedTree(reference)).find((path) => /\/evc-cmd-[^/]+$/u.test(path));
    const item = createCase(cases, 'claude', { scope });
    assertKilled(await publish(item, packages.claude.v1, { killAt: placeStep(reference, first.steps, guarded) }));
    change(item, { [guarded]: MINE });
    assertSucceeded(await run(item), 'recover');
    assert.deepEqual(savedFiles(item), { [copyOf(guarded)]: MINE });
    const tree = readEverything(item);
    assert.equal((await publish(item, packages.claude.v1)).errorCode, 'PUBLICATION_FAILED');
    assert.deepEqual(readEverything(item), tree, 'the refused publish changes nothing');
    assert.equal(read(item, guarded), MINE);
  });
});

test('a home release that is kept keeps all its backups', () => withKilled('home', 'committed', async (item) => {
  const { workspace_root: release, retain_transaction: isKept } = readJson(journalPath(item));
  assert.equal(isKept, true);
  const backups = () => Object.fromEntries(collectRelativeFiles(join(release, 'backups'))
    .map((path) => [path, readFileSync(join(release, 'backups', path), 'utf8')]));
  const before = backups();
  assert.ok(Object.values(before).includes(OLD[updated]));
  change(item, { [updated]: MINE, [created]: null, [deleted]: MINE });
  assertSucceeded(await run(item), 'recover');
  assertState(item, {
    finished: true, files: { [updated]: MINE, [created]: null, [deleted]: MINE },
    saved: {
      [copyOf(updated)]: MINE, [oldOf(updated)]: OLD[updated],
      [copyOf(deleted)]: MINE, [oldOf(deleted)]: OLD[deleted]
    }
  });
  assert.deepEqual(backups(), before);
  assert.equal(join(dirname(markerPath(item)), `release-${readJson(markerPath(item)).records.harness
    .retained_release_id}`), release, 'the marker still names it');
}));

/** Where the publish was killed, what the person did, what happened to the workspace, and what is saved. */
const NO_BACKUP = {
  'no record, progress/ there': ['announced', { [updated]: MINE, [same]: null }, () => {}, () => ({
    [copyOf(updated)]: MINE
  })],
  'a record and the staged file': ['update recorded', { [updated]: MINE }, () => {}, () => ({
    [copyOf(updated)]: MINE
  })],
  'a record, the old file is saved under another name': ['upgraded', { [updated]: MINE }, (item, { backup }) => {
    const folder = join(recoveredFolder(item), dirname(oldOf(updated)));
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(recoveredFolder(item), oldOf(updated)), 'another version\n');
    renameSync(backup, `${join(recoveredFolder(item), oldOf(updated))}.1`);
  }, () => ({
    [copyOf(updated)]: MINE, [oldOf(updated)]: 'another version\n', [`${oldOf(updated)}.1`]: OLD[updated]
  })],
  'a record, the old file is back in its place': ['upgraded', {}, (_item, { backup, file }) => {
    renameSync(backup, file);
  }, () => ({})],
  'no record, progress/ gone, the old file is there': ['announced', {}, (_item, { record }) => {
    rmSync(dirname(record), { recursive: true });
  }, () => ({})]
};
test('a missing backup of a file that was not replaced, or is back, does not matter', limited, async (t) => {
  await each(t, inBothScopes(NO_BACKUP), ({ scope, sample: [at, files, prepare, saved] }) =>
    withKilled(scope, at, async (item) => {
      prepare(item, changeOf(item, updated));
      change(item, files);
      await assertKept(item, { files, saved: saved() });
    }));
});

test('a committed publish is finished without its backups', limited, async (t) => {
  await each(t, inBothScopes({ edited: MINE, deleted: null }), ({ scope, sample }) =>
    withKilled(scope, 'committed', async (item) => {
      rmSync(changeOf(item, updated).backup);
      change(item, { [updated]: sample });
      await assertKept(item, {
        finished: true, files: { [updated]: sample }, saved: sample === null ? {} : { [copyOf(updated)]: MINE }
      });
    }));
});

test('a lost old version is refused and nothing changes', limited, async (t) => {
  const lose = (...names) => (item, { workspace }) => {
    for (const name of names) rmSync(join(workspace, name), { recursive: true });
  };
  const noWorkspace = lose('');
  const samples = {
    'update, no backup, edited': ['upgraded', updated, (_item, { backup }) => rmSync(backup), MINE],
    'update, no backup, deleted': ['upgraded', updated, (_item, { backup }) => rmSync(backup), null],
    'update, no backup, unchanged': ['upgraded', updated, (_item, { backup }) => rmSync(backup)],
    'delete, no backup': ['deleted', deleted, (_item, { backup }) => rmSync(backup)],
    'delete, no backup, made again': ['deleted', deleted, (_item, { backup }) => rmSync(backup), MINE],
    'update, only another version is saved': ['upgraded', updated, (item, { backup }) => {
      rmSync(backup);
      mkdirSync(join(recoveredFolder(item), dirname(oldOf(updated))), { recursive: true });
      writeFileSync(join(recoveredFolder(item), oldOf(updated)), 'another version\n');
    }, MINE],
    'no record, progress/ gone, edited': ['announced', updated, lose('progress'), MINE],
    'no record, progress/ gone, deleted': ['announced', updated, lose('progress'), null],
    'nothing replaced, no proof, no workspace, edited': ['announced', updated, noWorkspace, MINE],
    'nothing replaced, no proof, no workspace, deleted': ['announced', updated, noWorkspace, null],
    'update, no workspace': ['update replaced', updated, noWorkspace],
    'update, no workspace, edited': ['update replaced', updated, noWorkspace, MINE],
    'update, no progress/ and backups/': ['update replaced', updated, lose('progress', 'backups')],
    'delete, no workspace': ['deleted', deleted, noWorkspace],
    'delete, no progress/ and backups/': ['deleted', deleted, lose('progress', 'backups')]
  };
  await each(t, inBothScopes(samples), ({ scope, sample: [at, path, damage, content] }) =>
    withKilled(scope, at, async (item) => {
      damage(item, changeOf(item, path));
      // Another file of the person shows that nothing at all is changed or copied.
      change(item, { [same]: MINE, ...(content === undefined ? {} : { [path]: content }) });
      await assertRefused(item, 'the lost old version');
    }));
});

/** What can be at a path that is no file recovery can copy: how it is made, and what of it has to stay. */
const KINDS = {
  'a folder': [(file) => { mkdirSync(file); writeFileSync(join(file, 'mine.txt'), MINE); },
    (file) => readFileSync(join(file, 'mine.txt'), 'utf8')],
  'an empty folder': [(file) => mkdirSync(file), (file) => lstatSync(file).isDirectory()],
  'a link': [(file) => symlinkSync('my-notes.md', file), (file) => readlinkSync(file)],
  'a special file': [(file) => execFileSync('mkfifo', [file]), (file) => lstatSync(file).isFIFO()],
  'a file that is too large': [(file) => {
    writeFileSync(file, '');
    truncateSync(file, MAX_PUBLICATION_FILE_BYTES + 1);
  }, (file) => lstatSync(file).size]
};
test('what recovery can neither compare nor copy is refused', limited, async (t) => {
  const samples = Object.fromEntries(Object.entries(KINDS).flatMap(([kind, [make, stays]]) => [
    [`${kind} at an updated file`, ['upgraded', updated, make, stays]],
    [`${kind} at a deleted file`, ['deleted', deleted, make, stays]],
    [`${kind} at a created file, after the commit`, ['committed', created, make, stays]],
    [`${kind} before the first file`, ['staged', updated, make, stays]],
    [`${kind} before the first file, announced`, ['announced', updated, make, stays]],
    ...[2, 3].map((version) => [`${kind} before the first file, journal v${version}, no workspace`, [
      'staged', updated, make, stays, (item) => {
        toOlderState(item, version);
        rmSync(readJson(journalPath(item)).workspace_root, { recursive: true });
      }
    ]])
  ]));
  await each(t, inBothScopes(samples), ({ scope, sample: [at, path, make, stays, prepare = () => {}] }) =>
    withKilled(scope, at, async (item) => {
      const file = join(item.destination, path);
      prepare(item);
      // With an announced publish, recovery stops looking at the first changed file.
      change(item, { [path]: null, ...(at === 'announced' ? {} : { [same]: MINE }) });
      make(file);
      await assertRefused(item, 'what is there', () => stays(file));
    }), skipSpecialFile);
});

test('a changed backup is refused and nothing changes', limited, async (t) => {
  const samples = {
    'updated file': ['upgraded', updated], 'updated file, edited': ['upgraded', updated, MINE],
    'updated file, deleted': ['upgraded', updated, null], 'deleted file': ['deleted', deleted],
    'deleted file, made again': ['deleted', deleted, MINE], 'updated file, edited, committed': ['committed', updated, MINE]
  };
  await each(t, inBothScopes(samples), ({ scope, sample: [at, path, content] }) =>
    withKilled(scope, at, async (item) => {
      writeFileSync(changeOf(item, path).backup, 'not the recorded old file\n');
      change(item, { [same]: MINE, ...(content === undefined ? {} : { [path]: content }) });
      await assertRefused(item, 'the changed backup');
    }));
});

test('an undo before the first file keeps changed and missing files when nothing was replaced', limited, async (t) => {
  const files = { [updated]: MINE, [created]: MINE, [same]: null };
  const saved = { [copyOf(updated)]: MINE, [copyOf(created)]: MINE };
  const older = (version) => (scope, task) => withKilled(scope, 'staged', (item) => {
    toOlderState(item, version);
    return task(item);
  });
  const samples = {
    'the journal says staged': (scope, task) => withKilled(scope, 'staged', task),
    'journal v2 says staged': older(2),
    'journal v3 says staged': older(3),
    // An older evcrate put the marker of the previous publish back first.
    'the marker from before the publish': (scope, task) => lend(`${scope}, previous marker`, async () => {
      const item = createCase(cases, 'claude', { scope });
      assertSucceeded(await publish(item, packages.claude.v1), 'publish of v1');
      const marker = readFileSync(markerPath(item));
      assertKilled(await publish(item, packages.claude.v2, { killAt: POINTS.announced(upgrades[scope]) }));
      assert.equal(readJson(journalPath(item)).status, 'promoting');
      writeFileSync(markerPath(item), marker);
      return item;
    }, task)
  };
  const all = Object.fromEntries(Object.entries(samples).flatMap(([name, withCase]) => [
    [name, { withCase }], [`${name}, no workspace`, { withCase, noWorkspace: true }]
  ]));
  await each(t, inBothScopes(all), ({ scope, sample: { withCase, noWorkspace } }) => withCase(scope, async (item) => {
    if (noWorkspace) rmSync(readJson(journalPath(item)).workspace_root, { recursive: true });
    change(item, files);
    await assertKept(item, { files, saved });
  }));
});

test('an undone first publish keeps a file that the person made', limited, async (t) => {
  const samples = { 'with its workspace': false, 'without its workspace': true };
  await each(t, inBothScopes(samples), async ({ scope, sample: noWorkspace }) => {
    const reference = createCase(cases, 'claude', { scope });
    const { steps } = await publish(reference, packages.claude.v1);
    const item = createCase(cases, 'claude', { scope });
    const before = readPublishedTree(item);
    assertKilled(await publish(item, packages.claude.v1, { killAt: firstRecordStep(steps) }));
    if (noWorkspace) rmSync(readJson(journalPath(item)).workspace_root, { recursive: true });
    // No marker and no old file: nothing was published before.
    rmSync(markerPath(item));
    change(item, { [updated]: MINE });
    assertSucceeded(await run(item), 'recover');
    assert.equal(read(item, updated), MINE);
    assert.deepEqual(without(readPublishedTree(item), [updated]), before);
    assert.deepEqual(savedFiles(item), { [copyOf(updated)]: MINE });
    assertPersonFiles(item);
    assertNoLeftovers(item);
  });
});

/** Every kind of change at once, so that one sweep passes each of them. */
const CHANGES = { [updated]: MINE, [created]: MINE, [deleted]: MINE, [same]: null, [alsoSame]: MINE };
const savedChanges = () => ({
  [copyOf(updated)]: MINE, [copyOf(created)]: MINE, [copyOf(deleted)]: MINE, [copyOf(alsoSame)]: MINE,
  [oldOf(updated)]: OLD[updated], [oldOf(deleted)]: OLD[deleted]
});
const withChanged = (scope, point, task) => withKilled(scope, point, (item) => {
  change(item, CHANGES);
  return task(item);
});

for (const scope of SCOPES) {
  for (const point of ['upgraded', 'committed']) {
    const finished = point === 'committed';
    const kind = `${finished ? 'finished' : 'undone'} ${scope}`;
    test(`recovery of a ${kind} publish that keeps changed files can be killed at any step`, limited, async (t) => {
      const expected = { files: CHANGES, saved: savedChanges(), finished };
      const steps = await withChanged(scope, point, async (item) => {
        const result = await run(item);
        assertSucceeded(result, 'recover');
        assertState(item, expected);
        return result.steps.map((entry) => [entry.step, describeStep(item, entry)]);
      });
      t.diagnostic(`steps of the recovery that keeps changed files, ${kind}: ${steps.length}`);
      const samples = steps.map(([step, name]) => [`killed before step ${step}: ${name}`, step]);
      await each(t, Object.fromEntries(samples), (killAt) => withChanged(scope, point, async (item) => {
        const backups = [updated, deleted].map((path) => [path, changeOf(item, path).backup]);
        assertKilled(await run(item, { killAt }));
        for (const [path, content] of Object.entries(CHANGES)) assert.equal(read(item, path), content);
        for (const [path, backup] of backups) {
          const old = existsSync(backup) ? readFileSync(backup, 'utf8') : savedFiles(item)[oldOf(path)];
          assert.equal(old, OLD[path], `the old version of ${path} is there after the kill`);
        }
        assertSucceeded(await run(item), 'second recover');
        assertState(item, expected, 'second recover');
      }));
    });
  }
  for (const point of ['staged', 'announced']) {
    test(`files can change after an undo of a ${scope} publish, ${point}, was killed at any step`, limited, async (t) => {
      const { steps, ...result } = await withKilled(scope, point, (item) => run(item));
      assertSucceeded(result, 'recover');
      t.diagnostic(`steps of the undo before the first file, ${point}, ${scope}: ${steps.length}`);
      const files = { [updated]: MINE, [same]: null };
      const samples = steps.map(({ step }) => [`killed before step ${step}`, step]);
      await each(t, Object.fromEntries(samples), (killAt) => withKilled(scope, point, async (item) => {
        const journal = journalPath(item);
        assertKilled(await run(item, { killAt }));
        change(item, files);
        // Without a journal the undo was complete, and the change is one like any other.
        const saved = existsSync(journal) ? { [copyOf(updated)]: MINE } : {};
        assertSucceeded(await run(item), 'second recover');
        assertState(item, { files, saved });
      }));
    });
  }
}

/** The step that writes the recovered marker, and the one that removes the workspace after it. */
const isMarkerStep = ({ op, paths }) => op === 'rename' && basename(paths[1]) === 'release-marker.json';
const isCleanupStep = ({ op, paths }) =>
  op === 'rm' && /[\\/](?:\.evcrate-publish-|release-)[a-f0-9]{32}$/u.test(paths[0]);

test('a file that is edited again between killed recoveries keeps every version', limited, async (t) => {
  const stops = { 'before the marker': isMarkerStep, 'before the clean-up': isCleanupStep };
  const contents = [MINE, 'second edit\n', 'third edit\n'];
  await each(t, inBothScopes(stops), async ({ scope, sample }) => {
    const at = [];
    /** Edits the file and runs a recovery that is killed at a stop, for each stop that is known. */
    const editAndKill = async (item) => {
      for (const [index, killAt] of at.entries()) {
        change(item, { [updated]: contents[index] });
        assertKilled(await run(item, { killAt }));
        assert.equal(read(item, updated), contents[index]);
      }
      change(item, { [updated]: contents[at.length] });
    };
    // Each stop is found by a recovery that goes the same way and is not killed there.
    while (at.length < 2) {
      at.push(await withKilled(scope, 'upgraded', async (item) => {
        await editAndKill(item);
        return (await run(item)).steps.find(sample).step;
      }));
    }
    await withKilled(scope, 'upgraded', async (item) => {
      await editAndKill(item);
      await assertKept(item, {
        files: { [updated]: contents[2] },
        saved: {
          [copyOf(updated)]: contents[0], [`${copyOf(updated)}.1`]: contents[1], [`${copyOf(updated)}.2`]: contents[2],
          [oldOf(updated)]: OLD[updated]
        }
      });
    });
  });
});

/** The first step of an undo for which `matches` returns true. */
const findStep = (scope, matches) => withKilled(scope, 'upgraded', async (item) => {
  const isStep = matches(item);
  return (await run(item)).steps.find(isStep).step;
});
/** The step that puts the old version of the updated file back. */
const isPutBack = (item) => {
  const { file } = changeOf(item, updated);
  return ({ op, paths }) => op === 'rename' && paths[1] === file;
};

test('a file that changes while recovery runs is kept', limited, async (t) => {
  const samples = {
    // The new file is gone and the old one is not back yet.
    'made while the old file is put back': [updated, (item) => {
      const { record } = changeOf(item, updated);
      return ({ op, paths }) => op === 'rm' && paths[0] === record;
    }, () => ({ [copyOf(updated)]: MINE, [oldOf(updated)]: OLD[updated] })],
    'edited while an earlier file is put back': [created, isPutBack, () => ({ [copyOf(created)]: MINE })]
  };
  await each(t, inBothScopes(samples), async ({ scope, sample: [path, matches, saved] }) => {
    const step = await findStep(scope, matches);
    await withKilled(scope, 'upgraded', async (item) => {
      const file = JSON.stringify(join(item.destination, path));
      assertSucceeded(await run(item, {
        actionAt: step, action: `fs.writeFileSync(${file}, ${JSON.stringify(MINE)});`
      }), 'recover');
      assertState(item, { files: { [path]: MINE }, saved: saved() });
    });
  });
});

/** Changes node:fs in evcrate from the given step on. `body` can use FILE, `patched` and the unchanged `fs`. */
const patching = (file, body, actionAt = 1) => ({
  actionAt,
  action: `const FILE = ${JSON.stringify(file)};
    const patched = process.getBuiltinModule('node:fs');
    const { lstatSync, openSync } = patched;
    ${body}
    process.getBuiltinModule('node:module').syncBuiltinESMExports();`
});
/** Runs `action` before evcrate opens the file, with the number of times it did so before. */
const whenOpened = (action) => `let count = 0;
  patched.openSync = (path, ...rest) => {
    if (path === FILE) { const time = count++; ${action} }
    return openSync(path, ...rest);
  };`;
/** Makes a file unreadable for evcrate only, which works for every user that runs the tests. */
const cannotRead = (file) => patching(file, `const refuse = () => {
    throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
  };
  patched.accessSync = (path) => { if (path === FILE) refuse(); };
  ${whenOpened('refuse();')}`);

test('what recovery cannot read is a failed recovery, not an internal error', limited, async (t) => {
  const samples = {
    'a backup that is too large': ['upgraded', ({ backup }) => truncateSync(backup, MAX_PUBLICATION_FILE_BYTES + 1)],
    'a backup that is not readable': ['upgraded', ({ backup }) => cannotRead(backup)],
    'a file of an announced publish that is not readable': ['announced', ({ file }) => cannotRead(file)]
  };
  await each(t, inBothScopes(samples), ({ scope, sample: [at, prepare] }) => withKilled(scope, at, async (item) => {
    if (at !== 'announced') change(item, { [same]: MINE });
    const options = prepare(changeOf(item, updated));
    await assertRefused(item, 'what cannot be read', undefined, options);
  }));
});

test('a folder that disappears while recovery looks at it is no internal error', limited, async (t) => {
  await each(t, { project: 'project', home: 'home' }, (scope) => withKilled(scope, 'update replaced', async (item) => {
    change(item, { [updated]: MINE });
    const stage = join(readJson(journalPath(item)).workspace_root, 'stage');
    assert.ok(existsSync(stage));
    assertSucceeded(await run(item, patching(stage, `patched.lstatSync = (path, ...rest) => {
      const found = lstatSync(path, ...rest);
      if (path === FILE) fs.rmSync(FILE, { recursive: true, force: true });
      return found;
    };`)), 'recover');
    assertState(item, { files: { [updated]: MINE }, saved: { [copyOf(updated)]: MINE, [oldOf(updated)]: OLD[updated] } });
  }));
});

const cleanupSteps = {};
/** A recovery that restored every file and was killed before it removed the workspace. */
async function withCleanupLeft(scope, task) {
  const killAt = await (cleanupSteps[scope] ??= findStep(scope, () => isCleanupStep));
  await withKilled(scope, 'upgraded', async (item) => {
    assertKilled(await run(item, { killAt }));
    await task(item);
  });
}
test('a file that is saved while only the clean-up is left is never passed over', limited, async (t) => {
  const grow = "fs.appendFileSync(FILE, 'more\\n');";
  await each(t, { project: 'project', home: 'home' }, (scope) => withCleanupLeft(scope, async (item) => {
    change(item, { [updated]: MINE });
    const file = join(item.destination, updated);
    const endless = await run(item, patching(file, whenOpened(grow)));
    assert.deepEqual([endless.code, endless.errorCode], [5, 'RECOVERY_FAILED']);
    assert.ok(existsSync(journalPath(item)), 'the next recovery can go on');
    assert.deepEqual(savedFiles(item), {});
    change(item, { [updated]: MINE });
    assertSucceeded(await run(item, patching(file, whenOpened(`if (time === 0) { ${grow} }`))), 'recover');
    const content = `${MINE}more\n`;
    assertState(item, { files: { [updated]: content }, saved: { [copyOf(updated)]: content } });
  }));
});

test('what cannot be copied does not stop the clean-up, and no publish replaces it', limited, async (t) => {
  const samples = {
    ...Object.fromEntries(Object.entries(KINDS).map(([kind, [make, stays]]) => [kind, { make, stays }])),
    'a file that is not readable': {
      make: (file) => writeFileSync(file, MINE), stays: (file) => readFileSync(file, 'utf8'), options: cannotRead
    }
  };
  await each(t, inBothScopes(samples), ({ scope, sample: { make, stays, options = () => ({}) } }) =>
    withCleanupLeft(scope, async (item) => {
      const file = join(item.destination, updated);
      change(item, { [updated]: null });
      make(file);
      const before = stays(file);
      assertSucceeded(await run(item, options(file)), 'recover');
      assertNoLeftovers(item);
      assert.notEqual((await publish(item, packages.claude.v2, options(file))).code, 0, 'the publish is refused');
      assert.deepEqual(stays(file), before);
    }), skipSpecialFile);
});

test('a file that another program does not stop changing ends the recovery', limited, async (t) => {
  const samples = {
    // Every other time that recovery reads the file, it has other content of the same size.
    'changed and changed back': [created, () => {
      const contents = [NEW[created], 'only mine!\n'];
      assert.equal(contents[0].length, contents[1].length);
      return whenOpened(`fs.writeFileSync(FILE, ${JSON.stringify(contents)}[time % 2]);`);
    }, () => ({})],
    // The file is there when recovery wants to put the old one back, and gone when it looks again.
    'made and deleted': [deleted, ({ record }) => `let isRead = false;
      ${whenOpened('isRead = true;')}
      patched.lstatSync = (path, ...rest) => {
        if (path === ${JSON.stringify(record)}) fs.writeFileSync(FILE, 'made again');
        const found = lstatSync(path, ...rest);
        if (path === FILE && isRead) { isRead = false; fs.rmSync(FILE); }
        return found;
      };`, () => ({ [oldOf(deleted)]: OLD[deleted] })]
  };
  await each(t, inBothScopes(samples), async ({ scope, sample: [path, body, old] }) => {
    // From the step on that puts an earlier file back, so that the first look at every file is over.
    const step = await findStep(scope, isPutBack);
    await withKilled(scope, 'upgraded', async (item) => {
      const paths = changeOf(item, path);
      const result = await run(item, patching(paths.file, body(paths), step));
      assert.deepEqual([result.code, result.errorCode], [5, 'RECOVERY_FAILED']);
      change(item, { [path]: MINE });
      await assertKept(item, { files: { [path]: MINE }, saved: { [copyOf(path)]: MINE, ...valueOf(old) } });
    });
  });
});

const module = JSON.stringify(pathToFileURL(join(packageRoot, 'dist', 'distribution', 'publication-set-aside.js')).href);
/** Moves a file aside. `prelude` can use SOURCE and SAVED, the path of the file before and after. */
async function moveWhile(prelude) {
  const root = mkdtempSync(join(cases, 'move-'));
  const [source, folder] = [join(root, 'source.md'), join(root, 'recovered-1')];
  writeFileSync(source, 'content to save\n');
  const result = await runScript(root, `import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    const [SOURCE, SAVED] = [${JSON.stringify(source)}, ${JSON.stringify(join(folder, 'at-recovery', 'new.md'))}];
    delete process.env.EVCRATE_DISABLE_FSYNC;
    ${prelude}
    syncBuiltinESMExports();
    const { moveAside } = await import(${module});
    moveAside(${JSON.stringify(folder)}, 'at-recovery', 'new.md', SOURCE);`);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /RECOVERY_FAILED/u);
  const saved = join(folder, 'at-recovery', 'new.md');
  return [source, saved, join(root, 'moved.md')].map((path) => (existsSync(path) ? readFileSync(path, 'utf8') : null));
}
/** Runs `action` once, during the first sync to disk while the file has both names. */
const duringSync = (action) => `let changed = false;
  fs.fsyncSync = () => {
    if (changed || !fs.existsSync(SAVED)) return;
    changed = true;
    ${action}
  };`;

test('a saved file that changed during the sync never comes back to its place', limited, async (t) => {
  const edit = "fs.writeFileSync(SOURCE, 'edited');";
  const samples = {
    'edited and deleted': [`${edit} fs.rmSync(SOURCE);`, [null, 'edited', null]],
    'edited and moved': [`${edit} fs.renameSync(SOURCE, SOURCE.replace('source.md', 'moved.md'));`, [
      null, 'edited', 'edited'
    ]],
    'edited and replaced': [`${edit} fs.rmSync(SOURCE); fs.writeFileSync(SOURCE, 'another file');`, [
      'another file', 'edited', null
    ]]
  };
  await each(t, samples, async ([action, expected]) => {
    assert.deepEqual(await moveWhile(duringSync(action)), expected, 'the place, the saved file, the moved file');
  }, () => NO_DIRECTORY_SYNC);
  await t.test('a new file is made right after the check that the place is empty', { skip: NO_DIRECTORY_SYNC }, async () => {
    const [place, saved] = await moveWhile(`${duringSync(`${edit} fs.rmSync(SOURCE);`)}
      const { lstatSync } = fs;
      fs.lstatSync = (path, ...rest) => {
        const found = lstatSync(path, ...rest);
        if (changed && path === SOURCE && found === undefined) fs.writeFileSync(SOURCE, 'another file');
        return found;
      };`);
    assert.deepEqual([place, saved], ['another file', 'edited']);
  });
});
