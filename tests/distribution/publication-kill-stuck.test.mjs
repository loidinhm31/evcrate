import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync,
  symlinkSync, writeFileSync
} from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { clearPartialCopy,copyAside, moveAside } from '../../dist/distribution/publication-set-aside.js';
import { hashBytes } from '../../dist/index.js';
import { collectRelativeFiles, makeTempDir, packageRoot } from './parity-verification-helpers.mjs';
import {
  CHILD_LIMIT, CREATED, DELETED, NO_DIRECTORY_SYNC, NO_MODE_BITS, PI_SETTINGS, UPDATED, assertKilled,
  assertNoLeftovers, assertPersonFiles, assertSucceeded, backupStep, buildPackages, createCase, describeStep,
  journalPath, killedCase, operationIndex, placeStep, publish, readEverything, readJson, readPublishedTree, readTree,
  recover, referenceUpgrade, runScript, savedFiles, skillPath, toOlderState, toVersion1
} from './publication-kill-helpers.mjs';

const limited = { concurrency: CHILD_LIMIT };
const NEW_FILE = `at-recovery/${skillPath('claude', CREATED)}`;
const NEW_CONTENT = 'only in v2\n';

let packages;
let cases;
/** An undisturbed upgrade from v1 to v2 for each scope. */
const upgrades = {};

test.before(async () => {
  packages = await buildPackages(['claude', 'pi']);
  cases = makeTempDir('evcrate-kill-cases-');
  await Promise.all(['project', 'home'].map(async (scope) => {
    upgrades[scope] = await referenceUpgrade(cases, packages.claude, 'claude', { scope });
  }));
});
test.after(() => {
  for (const root of [packages?.root, cases]) if (root) rmSync(root, { recursive: true, force: true });
});

const each = (t, samples, task) => Promise.all(
  Object.entries(samples).map(([name, sample]) => t.test(name, () => task(sample)))
);
/** The path and number of the journal's operation for `path`. */
function changeOf(item, path) {
  const journal = readJson(journalPath(item));
  const index = operationIndex(journal, path);
  const workspace = journal.workspace_root;
  return {
    index, workspace, file: join(item.destination, path), backup: join(workspace, 'backups', `${index}`),
    staged: join(workspace, 'stage', `${index}`), record: join(workspace, 'progress', `${index}.json`)
  };
}

/**
 * An older evcrate replaced a file before it recorded it. Killing the publish right after the
 * replacement and taking the record away gives the state that a kill in between left behind.
 */
async function stuckUpgrade(kind, scope) {
  const reference = upgrades[scope];
  const [path, step] = {
    update: [UPDATED, placeStep], create: [CREATED, placeStep], delete: [DELETED, backupStep]
  }[kind];
  const published = skillPath('claude', path);
  const item = await killedCase(
    cases, packages.claude, reference, step(reference.item, reference.steps, published) + 1
  );
  const change = changeOf(item, published);
  if (kind === 'delete') {
    renameSync(change.record, join(dirname(change.record), `.${change.index}.json.4242.0123456789abcdef.tmp`));
    rmSync(change.staged);
  } else rmSync(change.record);
  return { item, ...change };
}

/** `recover` undoes the publish, a second one has nothing to do, and the next publish works. */
async function assertUndone(item, versions, { before, after }, saved = {}) {
  const result = await recover(item, versions.v2);
  assertSucceeded(result, 'recover');
  // A home publish of an older evcrate has two phases.
  assert.deepEqual([...new Set(result.output.payload.phases.map(({ action }) => action))], ['rolled-back']);
  assert.deepEqual(readPublishedTree(item), before);
  assert.deepEqual(savedFiles(item), saved);
  assertPersonFiles(item);
  assertNoLeftovers(item);
  const tree = readEverything(item);
  assertSucceeded(await recover(item, versions.v2), 'second recover');
  assert.deepEqual(readEverything(item), tree, 'a second recovery changes nothing');
  assertSucceeded(await publish(item, versions.v2), 'publish after recover');
  assert.deepEqual(readPublishedTree(item), after);
  assert.deepEqual(savedFiles(item), saved);
  assertPersonFiles(item);
  assertNoLeftovers(item);
}

const STUCK = Object.fromEntries(['project', 'home'].flatMap((scope) =>
  ['update', 'create', 'delete'].map((kind) => [`${scope}: ${kind}`, { scope, kind }])));

test('an install that an older evcrate left stuck can be recovered', limited, async (t) => {
  if (NO_MODE_BITS) t.diagnostic(`mode of the recovered folder not checked, ${NO_MODE_BITS}`);
  await each(t, STUCK, async ({ scope, kind }) => {
    const { item, index, workspace } = await stuckUpgrade(kind, scope);
    const [updated, created] = [UPDATED, CREATED].map((path) => changeOf(item, skillPath('claude', path)).index);
    assert.deepEqual(collectRelativeFiles(workspace), {
      update: [`backups/${updated}`],
      create: [`backups/${updated}`, `progress/${updated}.json`],
      delete: [
        `backups/${updated}`, `backups/${index}`, `progress/.${index}.json.4242.0123456789abcdef.tmp`,
        `progress/${updated}.json`, `progress/${created}.json`
      ].sort()
    }[kind], 'the same files as an older evcrate left');
    assert.deepEqual(readdirSync(join(workspace, 'stage')), []);
    await assertUndone(item, packages.claude, upgrades[scope], kind === 'create' ? { [NEW_FILE]: NEW_CONTENT } : {});
    if (kind === 'create') {
      const folder = scope === 'home' ? join(item.home, '.evcrate', 'publication') : item.project;
      const name = readdirSync(folder).find((entry) => /^(?:\.evcrate-)?recovered-/u.test(entry));
      if (!NO_MODE_BITS) assert.equal(lstatSync(join(folder, name)).mode & 0o777, 0o700);
    }
  });
});

test('publishing over a stuck install recovers first', limited, async (t) => {
  await each(t, { update: 'update', create: 'create' }, async (kind) => {
    const { item } = await stuckUpgrade(kind, 'project');
    assertSucceeded(await publish(item, packages.claude.v2), 'publish');
    assert.deepEqual(readPublishedTree(item), upgrades.project.after);
    assert.deepEqual(savedFiles(item), kind === 'create' ? { [NEW_FILE]: NEW_CONTENT } : {});
    assertPersonFiles(item);
    assertNoLeftovers(item);
  });
});

test('stuck installs with an older journal can be recovered', limited, async (t) => {
  await each(t, STUCK, async ({ scope, kind }) => {
    const { item } = await stuckUpgrade(kind, scope);
    toOlderState(item, 3);
    await assertUndone(item, packages.claude, upgrades[scope], kind === 'create' ? { [NEW_FILE]: NEW_CONTENT } : {});
  });
});

test('a stuck Pi settings file can be recovered', limited, async (t) => {
  const settings = JSON.stringify({ theme: 'dark', packages: ['npm:package-of-the-person@1.0.0'] });
  await each(t, { 'merge-update': { [PI_SETTINGS]: settings }, 'merge-create': {} }, async (files) => {
    const reference = createCase(cases, 'pi', { files });
    const before = readTree(reference);
    const first = await publish(reference, packages.pi.v2);
    assertSucceeded(first, 'first publish');
    const merged = readFileSync(join(reference.project, PI_SETTINGS), 'utf8');

    const item = createCase(cases, 'pi', { files });
    assertKilled(await publish(item, packages.pi.v2, { killAt: placeStep(reference, first.steps, PI_SETTINGS) + 1 }));
    rmSync(changeOf(item, PI_SETTINGS).record);
    assert.equal(readFileSync(join(item.project, PI_SETTINGS), 'utf8'), merged);
    await assertUndone(
      item, packages.pi, { before, after: readTree(reference) },
      files[PI_SETTINGS] === undefined ? { [`at-recovery/${PI_SETTINGS}`]: merged } : {}
    );
    if (files[PI_SETTINGS] !== undefined) {
      assert.equal(JSON.parse(readFileSync(join(item.project, PI_SETTINGS), 'utf8')).theme, 'dark');
    }
  });
});

test('a file without a record is left alone when the proof is incomplete', limited, async (t) => {
  const samples = {
    'update, no stage folder': ['update', ({ staged }) => rmSync(dirname(staged), { recursive: true })],
    'create, no stage folder': ['create', ({ staged }) => rmSync(dirname(staged), { recursive: true })],
    'update, the stage folder is a link': ['update', ({ staged, item }) => {
      rmSync(dirname(staged), { recursive: true });
      mkdirSync(join(item.root, 'empty'));
      symlinkSync(join(item.root, 'empty'), dirname(staged));
    }],
    'update, other backup': ['update', ({ backup }) => writeFileSync(backup, 'not the recorded old file\n')]
  };
  await each(t, samples, async ([kind, damage]) => {
    const stuck = await stuckUpgrade(kind, 'project');
    damage(stuck);
    const [file, backup] = [stuck.file, stuck.backup].map((path) => (existsSync(path) ? readFileSync(path) : null));
    const result = await recover(stuck.item, packages.claude.v2);
    assert.equal(result.errorCode, 'RECOVERY_FAILED');
    assert.deepEqual(readFileSync(stuck.file), file, 'the file stays');
    assert.deepEqual(existsSync(stuck.backup) ? readFileSync(stuck.backup) : null, backup, 'its backup stays');
    assert.deepEqual(savedFiles(stuck.item), {});
    assertPersonFiles(stuck.item);
  });
});

test('a file without a record that evcrate did not place stays as the file of the person', limited, async (t) => {
  const samples = {
    'update, still staged': ['update', ({ staged, file }) => writeFileSync(staged, readFileSync(file))],
    'create, still staged': ['create', ({ staged, file }) => writeFileSync(staged, readFileSync(file))],
    'update, no backup': ['update', ({ backup }) => rmSync(backup)],
    'update, other content': ['update', ({ file }) => writeFileSync(file, 'written by the person\n')],
    'create, other content': ['create', ({ file }) => writeFileSync(file, 'written by the person\n')]
  };
  const { before } = upgrades.project;
  await each(t, samples, async ([kind, damage]) => {
    const stuck = await stuckUpgrade(kind, 'project');
    damage(stuck);
    const [file, backup] = [stuck.file, stuck.backup]
      .map((path) => (existsSync(path) ? readFileSync(path, 'utf8') : null));
    const result = await recover(stuck.item, packages.claude.v2);
    assertSucceeded(result, 'recover');
    assert.equal(readFileSync(stuck.file, 'utf8'), file, 'the file stays');
    const path = skillPath('claude', { update: UPDATED, create: CREATED }[kind]);
    assert.deepEqual(savedFiles(stuck.item), {
      [`at-recovery/${path}`]: file, ...(backup === null ? {} : { [`before-publish/${path}`]: backup })
    });
    const others = (tree) => Object.fromEntries(Object.entries(tree).filter(([name]) => name !== path));
    assert.deepEqual(others(readPublishedTree(stuck.item)), others(before), 'the other files are undone');
    assertPersonFiles(stuck.item);
    assertNoLeftovers(stuck.item);
  });
});

test('a version 1 journal never proves who made a file without a record', limited, async (t) => {
  await each(t, { update: 'update', create: 'create' }, async (kind) => {
    // The same state with a version 2 journal is recovered, so only the version makes the difference.
    const newer = (await stuckUpgrade(kind, 'home')).item;
    toOlderState(newer, 2);
    assertSucceeded(await recover(newer, packages.claude.v2), 'recover of a version 2 journal');
    assert.deepEqual(readPublishedTree(newer), upgrades.home.before);

    const { item, file, backup } = await stuckUpgrade(kind, 'home');
    toVersion1(item);
    const [content, old] = [file, backup].map((path) => (existsSync(path) ? readFileSync(path) : null));
    const journal = readFileSync(journalPath(item));
    assert.equal((await recover(item, packages.claude.v2)).errorCode, 'RECOVERY_FAILED');
    assert.deepEqual(readFileSync(file), content, 'the file stays');
    assert.deepEqual(existsSync(backup) ? readFileSync(backup) : null, old, 'its backup stays');
    assert.deepEqual(readFileSync(journalPath(item)), journal, 'the journal stays');
    assert.deepEqual(savedFiles(item), {});
    assertPersonFiles(item);
  });
});

test('a created file that the person changes during recovery stays in its place', limited, async (t) => {
  const link = (item) => readlinkSync(item.file);
  const samples = {
    'edited before the folder is made': ['mkdir', "fs.writeFileSync(FILE, 'edited');"],
    'edited before it is moved': ['link', "fs.writeFileSync(FILE, 'edited');"],
    'replaced by a link before it is moved': ['link', "fs.rmSync(FILE); fs.symlinkSync('my-notes.md', FILE);", link]
  };
  const reference = (await stuckUpgrade('create', 'project')).item;
  const { steps } = await recover(reference, packages.claude.v2);
  await each(t, samples, async ([op, action, read = ({ file }) => readFileSync(file, 'utf8')]) => {
    const { item, file } = await stuckUpgrade('create', 'project');
    const { step } = steps.find((entry) => entry.op === op
      && entry.paths.at(-1).replaceAll(sep, '/').includes('/.evcrate-recovered-'));
    const result = await recover(item, packages.claude.v2, {
      actionAt: step, action: action.replaceAll('FILE', JSON.stringify(file))
    });
    assert.ok(['RECOVERY_FAILED', 'PATH_UNSAFE'].includes(result.errorCode), `got ${result.errorCode}`);
    assert.equal(read({ file }), read === link ? 'my-notes.md' : 'edited');
    assert.deepEqual(savedFiles(item), {});
    assertPersonFiles(item);
    // With evcrate's content back in place, nothing of the refused try is in the way.
    rmSync(file);
    writeFileSync(file, NEW_CONTENT);
    await assertUndone(item, packages.claude, upgrades.project, { [NEW_FILE]: NEW_CONTENT });
  });
});

test('a moved file never replaces one that is already saved', async () => {
  const { item } = await stuckUpgrade('create', 'project');
  const folder = join(item.project, `.evcrate-recovered-${readJson(journalPath(item)).release_id}`);
  mkdirSync(dirname(join(folder, NEW_FILE)), { recursive: true });
  writeFileSync(join(folder, NEW_FILE), 'saved before\n');
  writeFileSync(join(folder, '.partial'), 'half a co');
  await assertUndone(item, packages.claude, upgrades.project, {
    [NEW_FILE]: 'saved before\n', [`${NEW_FILE}.1`]: NEW_CONTENT
  });
});

test('recovery of a created file can be killed at any step', limited, async (t) => {
  const { before, after } = upgrades.project;
  const reference = (await stuckUpgrade('create', 'project')).item;
  const { steps, ...result } = await recover(reference, packages.claude.v2);
  assertSucceeded(result, 'recover');
  t.diagnostic(`steps of the recovery with a moved file: ${steps.length}`);
  await Promise.all(steps.map((entry) => t.test(
    `killed before step ${entry.step}: ${describeStep(reference, entry)}`,
    async () => {
      const { item } = await stuckUpgrade('create', 'project');
      assertKilled(await recover(item, packages.claude.v2, { killAt: entry.step }));
      assertSucceeded(await recover(item, packages.claude.v2), 'second recover');
      assert.deepEqual(readPublishedTree(item), before);
      assert.deepEqual(savedFiles(item), { [NEW_FILE]: NEW_CONTENT });
      assertPersonFiles(item);
      assertNoLeftovers(item);
      assertSucceeded(await publish(item, packages.claude.v2), 'publish after recover');
      assert.deepEqual(readPublishedTree(item), after);
      rmSync(item.root, { recursive: true, force: true });
    }
  )));
});

const PATH = 'skills/new.md';
const SAVED = `at-recovery/${PATH}`;
/** A folder with one executable file of the person to save, next to the `recovered` folder. */
function saveCase() {
  const root = mkdtempSync(join(cases, 'save-'));
  const source = join(root, 'source.sh');
  writeFileSync(source, 'content to save\n');
  chmodSync(source, 0o751);
  return { root, source, folder: join(root, 'recovered-1') };
}
const save = (item, task, area = 'at-recovery') => task(item.folder, area, PATH, item.source);
const contents = (folder) => Object.fromEntries(
  collectRelativeFiles(folder).map((path) => [path, readFileSync(join(folder, path), 'utf8')])
);

const module = JSON.stringify(pathToFileURL(join(packageRoot, 'dist', 'distribution', 'publication-set-aside.js')).href);
const noLinks = `import fs from 'node:fs';
  import { syncBuiltinESMExports } from 'node:module';
  fs.linkSync = () => { throw Object.assign(new Error('no links here'), { code: 'EPERM' }); };
  syncBuiltinESMExports();`;
const moveScript = (item, prelude = '') => `${prelude}
  const { moveAside } = await import(${module});
  moveAside(${JSON.stringify(item.folder)}, 'at-recovery', '${PATH}', ${JSON.stringify(item.source)});`;

test('saving a file can be killed at any step', limited, async (t) => {
  if (NO_MODE_BITS) t.diagnostic(`mode of the saved file not checked, ${NO_MODE_BITS}`);
  const samples = Object.fromEntries(['copyAside', 'moveAside'].flatMap((task) => [
    [`${task}`, { task }],
    [`${task} without hard links`, { task, prelude: noLinks }],
    [`${task} next to another version`, { task, saved: { [SAVED]: 'saved before\n' } }],
    [`${task} of content that is already saved`, { task, saved: { [SAVED]: 'content to save\n' } }]
  ]));
  await each(t, samples, async ({ task, prelude = '', saved = {} }) => {
    const run = (item, options) => runScript(item.root, `${prelude}
      const { ${task} } = await import(${module});
      ${task}(${JSON.stringify(item.folder)}, 'at-recovery', '${PATH}', ${JSON.stringify(item.source)});`, options);
    const prepare = () => {
      const item = saveCase();
      for (const [path, content] of Object.entries(saved)) {
        mkdirSync(dirname(join(item.folder, path)), { recursive: true });
        writeFileSync(join(item.folder, path), content);
      }
      return item;
    };
    const isSaved = Object.values(saved).includes('content to save\n');
    const expected = isSaved ? saved : { ...saved, [saved[SAVED] ? `${SAVED}.1` : SAVED]: 'content to save\n' };
    const check = (item) => {
      assert.deepEqual(contents(item.folder), expected);
      if (!isSaved) {
        const [path] = Object.keys(expected).filter((name) => saved[name] === undefined);
        if (!NO_MODE_BITS) assert.equal(lstatSync(join(item.folder, path)).mode & 0o777, 0o751, 'the mode is kept');
        assert.equal(lstatSync(join(item.folder, path)).nlink, 1);
      }
      assert.equal(existsSync(item.source), task === 'copyAside');
    };
    const reference = prepare();
    const { steps, code, stderr } = await run(reference);
    assert.equal(code, 0, stderr);
    check(reference);
    t.diagnostic(`steps of ${task}${prelude && ' without hard links'}, ${Object.keys(saved).length} saved`
      + `${isSaved ? ' with this content' : ''}: ${steps.length}`);
    for (const { step } of steps) {
      const item = prepare();
      assertKilled(await run(item, { killAt: step }));
      // The final name never holds a part of the file, and the content is never gone.
      for (const [path, content] of Object.entries(contents(item.folder))) {
        if (path !== '.partial') assert.equal(content, expected[path], `${path} after a kill at step ${step}`);
      }
      const again = await run(item);
      assert.equal(again.code, 0, `second run after a kill at step ${step}: ${again.stderr}`);
      check(item);
    }
  });
});

test('a file that changes while it is saved is refused and kept', limited, async (t) => {
  const script = (item) => `const { copyAside } = await import(${module});
    copyAside(${JSON.stringify(item.folder)}, 'at-recovery', '${PATH}', ${JSON.stringify(item.source)});`;
  const reference = saveCase();
  const { steps } = await runScript(reference.root, script(reference));
  const written = steps.find(({ op, paths }) => op === 'write' && paths[0].endsWith('.partial')).step;
  const item = saveCase();
  const result = await runScript(item.root, script(item), {
    actionAfter: written, action: `fs.writeFileSync(${JSON.stringify(item.source)}, 'changed meanwhile');`
  });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /RECOVERY_FAILED/u);
  assert.equal(readFileSync(item.source, 'utf8'), 'changed meanwhile');
  assert.equal(save(item, copyAside), join(item.folder, SAVED));
  assert.deepEqual(contents(item.folder), { [SAVED]: 'changed meanwhile' });
});

test('a file that changes while it is moved is refused and stays', limited, async (t) => {
  const file = (item) => readFileSync(item.source, 'utf8');
  // The system can return a link target in another form than it was given, so ask it for that form.
  const probe = join(cases, 'link-form');
  symlinkSync('/nowhere', probe);
  const nowhere = readlinkSync(probe);
  rmSync(probe);
  const changes = {
    'edited': ["fs.writeFileSync(SOURCE, 'changed meanwhile');", file, 'changed meanwhile'],
    'replaced by a file': ["fs.rmSync(SOURCE); fs.writeFileSync(SOURCE, 'another file');", file, 'another file'],
    'replaced by a link': ["fs.rmSync(SOURCE); fs.symlinkSync('/nowhere', SOURCE);",
      (item) => readlinkSync(item.source), nowhere],
    'replaced by a folder': ['fs.rmSync(SOURCE); fs.mkdirSync(SOURCE);', (item) => readdirSync(item.source).length, 0]
  };
  const moments = {
    'before the first folder is made': [(steps) => steps[0], 'actionAt'],
    'before it is placed': [(steps) => steps.find(({ op }) => op === 'link' || op === 'rename'), 'actionAt'],
    'after it is placed': [(steps) => steps.find(({ op }) => op === 'link'), 'actionAfter']
  };
  const samples = Object.fromEntries(Object.entries({ '': '', ' without hard links': noLinks }).flatMap(
    ([suffix, prelude]) => Object.entries(moments).flatMap(([moment, [find, option]]) =>
      Object.entries(changes)
        // Without hard links the file is gone from its place as soon as it is placed.
        .filter(() => !(prelude && option === 'actionAfter'))
        .map(([change, sample]) => [`${change} ${moment}${suffix}`, { prelude, find, option, change, sample }]))
  ));
  const steps = {};
  for (const prelude of ['', noLinks]) {
    const reference = saveCase();
    const result = await runScript(reference.root, moveScript(reference, prelude));
    assert.equal(result.code, 0, result.stderr);
    steps[prelude] = result.steps;
  }
  await each(t, samples, async ({ prelude, find, option, change, sample: [action, read, expected] }) => {
    const item = saveCase();
    const result = await runScript(item.root, moveScript(item, prelude), {
      [option]: find(steps[prelude]).step, action: action.replaceAll('SOURCE', JSON.stringify(item.source))
    });
    assert.equal(result.code, 1);
    assert.match(result.stderr, /RECOVERY_FAILED|PATH_UNSAFE/u);
    assert.equal(read(item), expected, 'what the person put there stays');
    // A file that was replaced after it got its second name is complete there and may be the only copy.
    const saved = option === 'actionAfter' && change !== 'edited' ? { [SAVED]: 'content to save\n' } : {};
    assert.deepEqual(existsSync(item.folder) ? contents(item.folder) : {}, saved);
    // The refused try does not block a later one.
    rmSync(item.source, { recursive: true });
    writeFileSync(item.source, 'content to save\n');
    assert.equal(save(item, moveAside), join(item.folder, SAVED));
    assert.deepEqual(contents(item.folder), { [SAVED]: 'content to save\n' });
    assert.equal(existsSync(item.source), false);
  });
});

/**
 * Replaces `call` of node:fs with `result`. The first call while the saved file is there (`saved` is true)
 * or not there (false) runs `action` first.
 */
const changeDuring = (item, call, action, saved, result) => `import fs from 'node:fs';
  import { syncBuiltinESMExports } from 'node:module';
  delete process.env.EVCRATE_DISABLE_FSYNC;
  let changed = false;
  fs.${call} = () => {
    if (!changed && fs.existsSync(${JSON.stringify(join(item.folder, SAVED))}) === ${saved}) {
      changed = true;
      ${action.replaceAll('SOURCE', JSON.stringify(item.source))}
    }
    ${result}
  };
  syncBuiltinESMExports();`;

test('what takes the place of a file while it is linked never leaves that place', limited, async (t) => {
  const reference = saveCase();
  const { steps } = await runScript(reference.root, moveScript(reference));
  const link = steps.find(({ op }) => op === 'link').step;
  const folder = 'fs.rmSync(SOURCE); fs.mkdirSync(SOURCE);';
  const edit = "fs.writeFileSync(SOURCE, 'changed meanwhile');";
  const isFolder = (item) => assert.deepEqual(readdirSync(item.source), []);
  const unsupported = "throw Object.assign(new Error('no links here'), { code: 'EPERM' });";
  const samples = {
    // Linking a folder fails with the code of a disk without hard links.
    'a folder': [() => '', { actionAt: link, action: folder }, isFolder],
    'a folder, without hard links': [
      (item) => changeDuring(item, 'linkSync', folder, false, unsupported), {}, isFolder
    ],
    'an edit, without hard links': [
      (item) => changeDuring(item, 'linkSync', edit, false, unsupported), {},
      (item) => assert.equal(readFileSync(item.source, 'utf8'), 'changed meanwhile')
    ]
  };
  await each(t, samples, async ([prelude, { action, ...options }, stays]) => {
    const run = async (killAt) => {
      const item = saveCase();
      const result = await runScript(item.root, moveScript(item, prelude(item)), {
        ...options, killAt, action: action?.replaceAll('SOURCE', JSON.stringify(item.source))
      });
      stays(item);
      assert.deepEqual(contents(item.folder), {});
      return result;
    };
    const { code, stderr, steps: taken } = await run();
    assert.equal(code, 1);
    assert.match(stderr, /RECOVERY_FAILED|PATH_UNSAFE/u);
    // Were it moved and put back, a kill in between would leave it in the folder.
    const moves = taken.filter(({ op }) => op === 'rename' || op === 'unlink');
    for (const { step } of moves) await run(step);
    assert.deepEqual(moves, []);
  });
});

test('an edit while the folder is synced to disk stays in its place', { skip: NO_DIRECTORY_SYNC }, async () => {
  const item = saveCase();
  const edit = "fs.writeFileSync(SOURCE, 'changed meanwhile');";
  const result = await runScript(item.root, moveScript(item, changeDuring(item, 'fsyncSync', edit, true, '')));
  assert.equal(readFileSync(item.source, 'utf8'), 'changed meanwhile');
  assert.equal(result.code, 1);
  assert.match(result.stderr, /RECOVERY_FAILED/u);
  assert.deepEqual(contents(item.folder), {});
  // The refused try does not block a later one.
  assert.equal(save(item, moveAside), join(item.folder, SAVED));
  assert.deepEqual(contents(item.folder), { [SAVED]: 'changed meanwhile' });
});

test('a wrong file is taken back before the folder is synced to disk', async (t) => {
  if (NO_DIRECTORY_SYNC) t.diagnostic('order not checked on Windows: evcrate does not sync a folder there');
  const reference = saveCase();
  const { steps } = await runScript(reference.root, moveScript(reference));
  const item = saveCase();
  const mark = JSON.stringify(fileURLToPath(new URL('./publication-kill-mark.cjs', import.meta.url)));
  const kill = `process.getBuiltinModule('node:module').createRequire(${mark})(${mark}).killSelf();`;
  const result = await runScript(item.root, moveScript(item, changeDuring(item, 'fsyncSync', kill, true, '')), {
    actionAt: steps.find(({ op }) => op === 'link').step,
    action: `fs.writeFileSync(${JSON.stringify(item.source)}, 'changed meanwhile');`
  });
  assert.equal(result.signal, null, 'no sync came while the wrong file was there');
  assert.equal(result.code, 1);
  assert.equal(readFileSync(item.source, 'utf8'), 'changed meanwhile');
  assert.deepEqual(contents(item.folder), {});
});

test('only the content that allowed the move is moved', () => {
  const item = saveCase();
  const move = (content) => moveAside(item.folder, 'at-recovery', PATH, item.source, hashBytes(Buffer.from(content)));
  assert.throws(() => move('what was there before\n'), { code: 'RECOVERY_FAILED' });
  assert.equal(readFileSync(item.source, 'utf8'), 'content to save\n');
  assert.equal(existsSync(item.folder), false);
  assert.equal(move('content to save\n'), join(item.folder, SAVED));
});

test('every version gets its own name until all names are taken', () => {
  for (const task of [copyAside, moveAside]) {
    const item = saveCase();
    const put = (content) => {
      writeFileSync(item.source, content);
      return save(item, task).slice(item.folder.length + 1).replaceAll(sep, '/');
    };
    assert.deepEqual(['one', 'two', 'one', 'two'].map(put), [SAVED, `${SAVED}.1`, SAVED, `${SAVED}.1`]);
    for (let version = 2; version < 100; version += 1) assert.equal(put(`${version}`), `${SAVED}.${version}`);
    assert.equal(put('one'), SAVED);
    const taken = contents(item.folder);
    assert.throws(() => put('one too many'), { code: 'RECOVERY_FAILED' });
    assert.equal(readFileSync(item.source, 'utf8'), 'one too many');
    assert.deepEqual(contents(item.folder), taken);
    assert.equal(save(item, task, 'before-publish'), join(item.folder, 'before-publish', PATH));
  }
});

test('links and other nodes in the recovered folder are refused', () => {
  const elsewhere = (item) => {
    const path = join(item.root, 'elsewhere');
    mkdirSync(path);
    return path;
  };
  const samples = {
    'the folder is a link': (item) => symlinkSync(elsewhere(item), item.folder),
    'the area is a link': (item) => {
      mkdirSync(item.folder);
      symlinkSync(elsewhere(item), join(item.folder, 'at-recovery'));
    },
    'the name is a link': (item) => {
      mkdirSync(dirname(join(item.folder, SAVED)), { recursive: true });
      symlinkSync(join(elsewhere(item), 'file'), join(item.folder, SAVED));
    },
    'the name is a folder': (item) => mkdirSync(join(item.folder, SAVED), { recursive: true }),
    'the partial copy is a link': (item) => {
      mkdirSync(item.folder);
      symlinkSync(join(elsewhere(item), 'file'), join(item.folder, '.partial'));
    }
  };
  for (const [name, prepare] of Object.entries(samples)) {
    for (const task of [copyAside, moveAside]) {
      const item = saveCase();
      prepare(item);
      assert.throws(() => save(item, task), ({ code }) => ['RECOVERY_FAILED', 'PATH_UNSAFE'].includes(code), name);
      assert.equal(readFileSync(item.source, 'utf8'), 'content to save\n', name);
      if (existsSync(join(item.root, 'elsewhere'))) assert.deepEqual(readdirSync(join(item.root, 'elsewhere')), []);
    }
  }
  // A link further up leads to folders that are not evcrate's.
  for (const task of [copyAside, moveAside, clearPartialCopy]) {
    for (const partial of [true, false]) {
      const item = saveCase();
      const real = join(elsewhere(item), 'below');
      mkdirSync(real);
      if (partial) {
        mkdirSync(join(real, 'recovered-1'));
        writeFileSync(join(real, 'recovered-1', '.partial'), 'of someone else\n');
      }
      const kept = [readdirSync(real), contents(real)];
      symlinkSync(join(item.root, 'elsewhere'), join(item.root, 'link'));
      const linked = { ...item, folder: join(item.root, 'link', 'below', 'recovered-1') };
      assert.throws(() => save(linked, task), { code: 'PATH_UNSAFE' }, `${task.name}, partial copy: ${partial}`);
      assert.deepEqual([readdirSync(real), contents(real)], kept, `${task.name}, partial copy: ${partial}`);
      assert.equal(readFileSync(item.source, 'utf8'), 'content to save\n');
    }
  }
  const item = saveCase();
  clearPartialCopy(item.folder);
  assert.equal(existsSync(item.folder), false, 'clearing a partial copy creates nothing');
});
