import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync,
  truncateSync, writeFileSync
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { canonicalJsonBytes } from '../../dist/index.js';
import { MAX_PUBLICATION_FILE_BYTES } from '../../dist/distribution/publication-inventory.js';
import { makeTempDir } from './parity-verification-helpers.mjs';
import {
  CHILD_LIMIT, CREATED, DELETED, NO_MKFIFO, UPDATED, assertNoLeftovers, assertPersonFiles, assertSucceeded,
  buildPackages, commitStep, createCase, createCasePool, firstRecordStep, journalPath, killedCase, markerPath,
  operationIndex, publish, readEverything, readJson, readPublishedTree, recover, referenceUpgrade, savedFiles,
  skillPath, toOlderState, toVersion1, writeJson
} from './publication-kill-helpers.mjs';

// Follows docs/interactive-cli.md, "When recovery is refused": each refusal, what the guide says to do, and
// then a recovery that succeeds without losing a file or an old version of the person.
const limited = { concurrency: CHILD_LIMIT };
const SCOPES = ['project', 'home'];
// Both versions publish `same` with the same content, so an upgrade does not touch it.
const [updated, created, deleted, same] = [UPDATED, CREATED, DELETED, 'debugging/SKILL.md']
  .map((path) => skillPath('claude', path));
const MINE = 'written by the person\n';
const EXIT = { RECOVERY_FAILED: 5, PUBLICATION_FAILED: 5, PATH_UNSAFE: 3, CAS_CONFLICT: 4, INTERNAL_ERROR: 6 };
const copyOf = (path) => `at-recovery/${path}`;
const oldOf = (path) => `before-publish/${path}`;

let packages;
let cases;
const upgrades = {};
/** The old version of each file, which the person has in Git. */
const OLD = {};

const readFile = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);
test.before(async () => {
  packages = await buildPackages(['claude']);
  cases = makeTempDir('evcrate-kill-advice-');
  await Promise.all(SCOPES.map(async (scope) => {
    upgrades[scope] = await referenceUpgrade(cases, packages.claude, 'claude', { scope });
  }));
  const first = createCase(cases, 'claude');
  assertSucceeded(await publish(first, packages.claude.v1), 'publish of v1');
  for (const path of [updated, deleted, same]) OLD[path] = readFile(join(first.destination, path));
});
test.after(() => {
  for (const root of [packages?.root, cases]) if (root) rmSync(root, { recursive: true, force: true });
});

const run = (item, options) => recover(item, packages.claude.v2, options);
/** `skip` returns why a sample cannot run here, or `false`. */
const each = (t, samples, task, skip = () => false) => Promise.all(
  Object.entries(samples).map(([name, sample]) => t.test(name, { skip: skip(name) }, () => task(sample)))
);
const inScopes = (samples, scopes = SCOPES) => Object.fromEntries(scopes.flatMap((scope) =>
  Object.entries(samples).map(([name, sample]) => [`${scope}: ${name}`, { scope, ...sample }])));

const POINTS = {
  staged: (steps) => steps.find(({ op, paths }) =>
    op === 'rename' && basename(paths[1] ?? '') === 'publication-journal.json').step + 1,
  announced: (steps) => firstRecordStep(steps),
  upgraded: (steps) => commitStep(steps),
  committed: (steps) => commitStep(steps) + 1
};
const lend = createCasePool();
const withKilled = (scope, at, task) => lend(`${scope}, ${at}`,
  () => killedCase(cases, packages.claude, upgrades[scope], POINTS[at](upgrades[scope].steps)), task);

/** The paths of a case that the person finds with the journal. */
function placesOf(item) {
  const journal = readJson(journalPath(item));
  const { workspace_root: workspace = join(dirname(journalPath(item)), journal.transaction_dir) } = journal;
  const elsewhere = join(item.root, 'elsewhere');
  mkdirSync(elsewhere, { recursive: true });
  return {
    item, workspace, elsewhere, journal: journalPath(item), marker: markerPath(item),
    file: (path) => join(item.destination, path),
    backup: (path) => join(workspace, 'backups', String(operationIndex(journal, path))),
    record: (path) => join(workspace, 'progress', `${operationIndex(journal, path)}.json`)
  };
}
/** Writes into the file itself, as `cp <old version> <file>` does. */
const write = (path, content = MINE) => (places) => writeFileSync(places.file(path), content);
/** Saves a new file at the place, as Git and many editors do. */
const replace = (path, content) => (places) => {
  writeFileSync(`${places.file(path)}.new`, content());
  renameSync(`${places.file(path)}.new`, places.file(path));
};
/** Moves a file out of the way, to where the person can find it. */
const move = (from, elsewhere) => renameSync(from, join(elsewhere, basename(dirname(from)) + basename(from)));
const moveAway = (path) => (places) => move(places.file(path), places.elsewhere);
const moveBackup = (path) => (places) => move(places.backup(path), places.elsewhere);
const all = (...actions) => (places) => actions.reduce((last, action) => action(places) ?? last, undefined);
const contentsIn = (folder) => readdirSync(folder).filter((name) => lstatSync(join(folder, name)).size < 1e6
  && lstatSync(join(folder, name)).isFile()).map((name) => readFileSync(join(folder, name), 'utf8'));

const without = (tree, paths) => Object.fromEntries(Object.entries(tree).filter(([path]) => !paths.includes(path)));
/** `changing` are files that another program changes. `partly`: evcrate had put some files back before it refused. */
async function assertRefused(places, code, options, { changing = [], partly = false } = {}) {
  const everything = () => readEverything(places.item).map((tree) => without(tree, changing));
  const before = everything();
  const result = await run(places.item, options);
  assert.deepEqual([result.errorCode, result.code], [code, EXIT[code]]);
  if (partly) assert.notDeepEqual(everything(), before, 'a part is done');
  else assert.deepEqual(everything(), before, 'nothing changes');
}

/**
 * `harm` returns options for `recover` when the cause is not on the disk. `advice` is what the guide says.
 * `files` is what is there afterwards when it is not the old (`finished`: the new) version, `saved` what recovery
 * saved and `kept` what the person has elsewhere.
 */
async function assertAdvice({
  scope, at = 'upgraded', older = () => {}, harm, code, changing, partly, advice, ...expected
}) {
  await withKilled(scope, at, async (item) => {
    older(item);
    const places = placesOf(item);
    await assertRefused(places, code, harm(places) ?? {}, { changing, partly });
    advice(places);
    assertSucceeded(await run(item), 'recover after the advice');
    const { files = {}, saved = {}, kept = [], finished = false } = expected;
    const { before, after } = upgrades[scope];
    const paths = Object.keys(files);
    assert.deepEqual(without(readPublishedTree(item), paths), without(finished ? after : before, paths));
    for (const [path, content] of Object.entries(files)) assert.equal(readFile(places.file(path)), content, path);
    assert.deepEqual(savedFiles(item), Object.fromEntries(Object.entries(saved)
      .map(([path, content]) => [path, typeof content === 'function' ? content() : content])));
    assert.deepEqual(contentsIn(places.elsewhere).sort(), [...kept].sort(), 'what the person has elsewhere');
    assertPersonFiles(item);
    assertNoLeftovers(item);
    assertSucceeded(await publish(item, packages.claude.v2), 'publish after recover');
  });
}

/** Runs `action` in evcrate each time that it opens the file. */
const whenOpened = (path, action, prelude = '') => (places) => ({
  actionAt: 1,
  action: `const FILE = ${JSON.stringify(places.file(path))};
    const patched = process.getBuiltinModule('node:fs');
    const { openSync } = patched;
    ${prelude}
    patched.openSync = (path, ...rest) => {
      if (path === FILE) { ${action} }
      return openSync(path, ...rest);
    };
    process.getBuiltinModule('node:module').syncBuiltinESMExports();`
});
const none = () => {};

const IN_THE_WAY = {
  'a folder': [(file) => { mkdirSync(file); writeFileSync(join(file, 'mine.txt'), MINE); }, 'RECOVERY_FAILED'],
  'a file over 16 MiB': [(file) => {
    writeFileSync(file, '');
    truncateSync(file, MAX_PUBLICATION_FILE_BYTES + 1);
  }, 'RECOVERY_FAILED'],
  'a link': [(file) => symlinkSync('my-notes.md', file), 'PATH_UNSAFE'],
  'a special file': [(file) => execFileSync('mkfifo', [file]), 'PATH_UNSAFE']
};
test('what is in the way is moved away', limited, async (t) => {
  await each(t, inScopes(Object.fromEntries(Object.entries(IN_THE_WAY).map(([kind, [make, code]]) => [kind, {
    harm: ({ file }) => { rmSync(file(updated)); make(file(updated)); }, code,
    advice: (places) => {
      const kindOf = (path) => [lstatSync(path).mode, lstatSync(path).size];
      const target = places.file(updated);
      const found = kindOf(target);
      move(target, places.elsewhere);
      assert.deepEqual(kindOf(join(places.elsewhere, basename(dirname(target)) + basename(target))), found);
    }
  }]))), assertAdvice, (name) => name.includes('a special file') && NO_MKFIFO);
});

test('a file that evcrate cannot read is moved away or made readable', limited, async (t) => {
  // evcrate alone cannot read it, so that this works for every user that runs the tests.
  const unreadable = whenOpened(updated, 'refuse();', `const refuse = () => {
      throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
    };
    patched.accessSync = (path) => { if (path === FILE) refuse(); };`);
  const harm = all(write(updated), unreadable);
  await each(t, inScopes({
    'moved away': { harm, code: 'RECOVERY_FAILED', advice: moveAway(updated), kept: [MINE] },
    'made readable': {
      harm, code: 'RECOVERY_FAILED', advice: none, files: { [updated]: MINE },
      saved: { [copyOf(updated)]: MINE, [oldOf(updated)]: () => OLD[updated] }
    }
  }), assertAdvice);
});

// Windows refuses a rename over an open file, so there the program moves the open one away first.
const SAVE_AS_NEW = process.platform === 'win32'
  ? `fs.renameSync(FILE, FILE + '.old'); fs.writeFileSync(FILE, 'saved again'); fs.rmSync(FILE + '.old');`
  : `fs.writeFileSync(FILE + '.new', 'saved again'); fs.renameSync(FILE + '.new', FILE);`;

test('a program that keeps changing a file is stopped', limited, async (t) => {
  const samples = {
    'the file is saved as a new one': ['CAS_CONFLICT', SAVE_AS_NEW],
    'the file grows': ['PATH_UNSAFE', "fs.appendFileSync(FILE, 'more');"]
  };
  // The program is there only while the first recovery runs. It acts after evcrate opened the file.
  await each(t, inScopes(Object.fromEntries(Object.entries(samples).map(([name, [code, action]]) => [name, {
    code, changing: [updated], harm: all(write(updated), whenOpened(updated,
      `const descriptor = openSync(path, ...rest); ${action} return descriptor;`)),
    advice: write(updated), files: { [updated]: MINE },
    saved: { [copyOf(updated)]: MINE, [oldOf(updated)]: () => OLD[updated] }
  }]))), assertAdvice);
});

const OTHER = 'not the old version\n';
const changeBackup = (path) => (places) => writeFileSync(places.backup(path), OTHER);
const loseBackup = (path) => (places) => rmSync(places.backup(path));
const oldVersion = (path) => replace(path, () => OLD[path]);
test('the old version of a file takes the place of a changed or lost backup', limited, async (t) => {
  const code = 'RECOVERY_FAILED';
  await each(t, inScopes({
    'changed backup': {
      code, harm: changeBackup(updated), advice: all(oldVersion(updated), moveBackup(updated)), kept: [OTHER]
    },
    'changed backup of an edited file': {
      code, harm: all(changeBackup(updated), write(updated)),
      advice: all(moveAway(updated), oldVersion(updated), moveBackup(updated)), kept: [MINE, OTHER]
    },
    'lost backup of an edited file': {
      code, harm: all(loseBackup(updated), write(updated)), advice: all(moveAway(updated), oldVersion(updated)),
      kept: [MINE]
    },
    'lost backup of a deleted file': { code, harm: loseBackup(deleted), advice: oldVersion(deleted) },
    'lost backup of a deleted file that is made again': {
      code, harm: all(loseBackup(deleted), write(deleted)), advice: all(moveAway(deleted), oldVersion(deleted)),
      kept: [MINE]
    },
    'changed backup of an edited file, committed': {
      at: 'committed', finished: true, code, harm: all(changeBackup(updated), write(updated)),
      advice: moveBackup(updated), files: { [updated]: MINE }, saved: { [copyOf(updated)]: MINE }, kept: [OTHER]
    }
  }), assertAdvice);
});

const deleteWorkspace = ({ workspace }) => rmSync(workspace, { recursive: true });
test('the old versions are put back after the working folder was deleted', limited, async (t) => {
  await each(t, inScopes({
    'with an edited file': {
      code: 'RECOVERY_FAILED', harm: all(deleteWorkspace, write(updated)), kept: [MINE],
      advice: all(moveAway(updated), oldVersion(updated), oldVersion(deleted), ({ file }) => rmSync(file(created)))
    }
  }), assertAdvice);
});

test('a damaged or edited record of the publish is put back', limited, async (t) => {
  const edited = (change) => (text) => canonicalJsonBytes(change(JSON.parse(text)));
  const damaged = () => '{';
  const samples = {
    'damaged journal': ['journal', damaged, 'RECOVERY_FAILED'],
    'edited journal': ['journal', edited((value) => ({ ...value, operation_count: 1 })), 'RECOVERY_FAILED'],
    'damaged marker': ['marker', damaged, 'PUBLICATION_FAILED'],
    'edited marker': ['marker', edited(({ records: { harness }, ...value }) => ({
      ...value, records: { harness: { ...harness, build_manifest_digest: '0'.repeat(64) } }
    })), 'RECOVERY_FAILED'],
    'damaged record': ['record', damaged, 'INTERNAL_ERROR'],
    'edited record': ['record', edited((value) => ({ ...value, promoted: false })), 'RECOVERY_FAILED']
  };
  await each(t, inScopes(Object.fromEntries(Object.entries(samples).map(([name, [kind, change, code]]) => {
    const pathOf = (places) => (kind === 'record' ? places.record(updated) : places[kind]);
    return [name, {
      code, harm: (places) => {
        places.original = readFileSync(pathOf(places), 'utf8');
        writeFileSync(pathOf(places), change(places.original));
      },
      advice: (places) => writeFileSync(pathOf(places), places.original)
    }];
  }))), assertAdvice);
});

/** Rewrites a killed home publish as evcrate 2.0 left it: no record of a file, and no identity of the workspace. */
function asEvcrate20(item) {
  toVersion1(item);
  const { workspace_root: workspace, ...journal } = readJson(journalPath(item));
  rmSync(join(workspace, 'progress'), { recursive: true });
  for (const key of ['scope', 'destination_root', 'durable_state_root', 'workspace_name', 'workspace_device',
    'workspace_inode', 'workspace_parent_device', 'workspace_parent_inode', 'project_identity', 'retention',
    'lock_paths', 'lock_order']) delete journal[key];
  writeJson(journalPath(item), journal);
  // The marker says so until the publish is complete.
  if (journal.status === 'committed') {
    writeJson(markerPath(item), { ...readJson(markerPath(item)), status: 'promoting' });
  }
}
const version1 = (samples) => Object.fromEntries(Object.entries(samples)
  .map(([name, sample]) => [name, { scope: 'home', older: asEvcrate20, code: 'RECOVERY_FAILED', ...sample }]));
const copyElsewhere = (path) => ({ file, elsewhere }) => copyFileSync(file(path), join(elsewhere, 'copy.md'));

test('a file that changed since evcrate 2.0 or older was interrupted is handled by hand', limited, async (t) => {
  const byHand = (path) => ({ harm: write(path), advice: moveAway(path), kept: [MINE] });
  const inPlace = (path) => ({
    harm: write(path), advice: all(copyElsewhere(path), (places) => write(path, OLD[path])(places)), kept: [MINE]
  });
  await each(t, version1({
    'it was replaced': byHand(updated),
    // The strict rules look at one file after the other, so what comes first is back when they refuse.
    'it was added': { ...byHand(created), partly: true },
    'it was deleted and is made again': { ...byHand(deleted), partly: true },
    'it was replaced and is over 16 MiB now': {
      code: 'INTERNAL_ERROR', harm: ({ file }) => truncateSync(file(updated), MAX_PUBLICATION_FILE_BYTES + 1),
      advice: moveAway(updated)
    },
    'the publish does not touch it': inPlace(same),
    'the publish had not reached it': { at: 'announced', ...inPlace(updated) }
  }), assertAdvice);
});

/** An older evcrate wrote its first journal before it knew the identity of the folder. It had replaced nothing. */
const withoutIdentity = (version) => (item) => {
  toOlderState(item, version);
  const journal = readJson(journalPath(item));
  assert.equal(journal.status, 'staged');
  rmSync(join(journal.workspace_root, 'progress'), { recursive: true });
  writeJson(journalPath(item), {
    ...journal, workspace_device: null, workspace_inode: null, workspace_parent_device: null,
    workspace_parent_inode: null
  });
};
test('a working folder without an identity in the journal is deleted', limited, async (t) => {
  const samples = SCOPES.flatMap((scope) => [2, 3].map((version) => [`${scope}: journal v${version}`, {
    scope, at: 'staged', older: withoutIdentity(version), harm: write(updated),
    code: scope === 'home' ? 'RECOVERY_FAILED' : 'PATH_UNSAFE', files: { [updated]: MINE },
    advice: (places) => {
      assert.deepEqual(readdirSync(places.workspace, { recursive: true }), ['stage'], 'it holds no file');
      deleteWorkspace(places);
    }
  }]));
  await each(t, Object.fromEntries(samples), assertAdvice);
});

test('a publish that evcrate 2.0 or older committed is finished when no file changed', async () => {
  await withKilled('home', 'committed', async (item) => {
    asEvcrate20(item);
    assertSucceeded(await run(item), 'recover');
    assert.deepEqual(readPublishedTree(item), upgrades.home.after);
    assertNoLeftovers(item);
  });
});

test('what no step of the person can repair stays refused and unchanged', limited, async (t) => {
  const samples = {
    'a home publish, committed, the working folder is deleted': {
      scope: 'home', at: 'committed', code: 'RECOVERY_FAILED', harm: deleteWorkspace
    },
    ...version1({
      'evcrate 2.0, committed, an edited file': { at: 'committed', harm: write(updated) },
      'evcrate 2.0, committed, a deleted file': { at: 'committed', harm: ({ file }) => rmSync(file(updated)) },
      'evcrate 2.0, the working folder is deleted': { harm: deleteWorkspace },
      'evcrate 2.0, an untouched file is replaced by a new one': { harm: oldVersion(same) },
      'evcrate 2.0, an untouched file is deleted': { harm: ({ file }) => rmSync(file(same)) }
    })
  };
  await each(t, samples, ({ scope, at = 'upgraded', older = () => {}, code, harm }) => withKilled(scope, at,
    async (item) => {
      older(item);
      const places = placesOf(item);
      harm(places);
      await assertRefused(places, code);
    }));
});
