import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync
} from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { collectRelativeFiles, makeTempDir } from './parity-verification-helpers.mjs';
import {
  CHILD_LIMIT, assertKilled, assertNoLeftovers, assertPersonFiles, assertSucceeded, buildPackages, changePoints,
  commitStep, createCase, describeStep, markerPath, progressFolderStep, publish, readJson, readTree, recover,
  workspaceFolders
} from './publication-kill-helpers.mjs';

const limited = { concurrency: CHILD_LIMIT };
const DAY = 24 * 60 * 60 * 1000;
// Eight days pass before the publish, so its own new backups count as older than the limit of seven days.
const LATER = { actionAt: 1, action: `const now = Date.now; Date.now = () => now() + ${8 * DAY};` };

/**
 * Upgrades of a home: the versions published before, the version that is killed, and which release is kept
 * at the end. `older` is the release that was kept before the upgrade.
 */
const SCENARIOS = {
  'first upgrade': { history: ['v1'], to: 'v2', keeps: 'new' },
  'older release replaced': { history: ['v2', 'v1'], to: 'v2', keeps: 'new' },
  'new release too old': { history: ['v2', 'v1'], to: 'v2', keeps: 'older', options: LATER },
  'nothing to replace': { history: ['v1', 'v2'], to: 'v2', keeps: 'older' }
};

let packages;
let cases;
/** Each upgrade without a kill: its steps and the trees before and after it. */
const references = {};

const keptRelease = (item) => readJson(markerPath(item)).records.harness.retained_release_id;
const releaseFolder = (item, id) => join(dirname(markerPath(item)), `release-${id}`);
const files = (folder) => Object.fromEntries(collectRelativeFiles(folder)
  .map((path) => [path, readFileSync(join(folder, path), 'base64')]));

/** A home right before the upgrade of a scenario. */
async function prepared({ history, options }) {
  const item = createCase(cases, 'claude', { scope: 'home' });
  for (const version of history) assertSucceeded(await publish(item, packages.claude[version]), `publish of ${version}`);
  const older = keptRelease(item);
  assert.equal(older !== null, history.length > 1, 'only an upgrade keeps a release');
  // For the publish that runs eight days later, the older release is still new.
  if (options === LATER) {
    const later = new Date(Date.now() + 8 * DAY);
    utimesSync(releaseFolder(item, older), later, later);
  }
  return { item, older, olderFiles: older === null ? null : files(releaseFolder(item, older)) };
}

test.before(async () => {
  packages = await buildPackages(['claude']);
  cases = makeTempDir('evcrate-kill-cases-');
  await Promise.all(Object.entries(SCENARIOS).map(async ([name, scenario]) => {
    const { item, older } = await prepared(scenario);
    const before = readTree(item);
    const { steps, ...result } = await publish(item, packages.claude[scenario.to], scenario.options);
    assertSucceeded(result, name);
    const kept = keptRelease(item);
    assert.equal(kept === older ? 'older' : 'new', scenario.keeps, name);
    assert.deepEqual(workspaceFolders(item), [releaseFolder(item, kept)], `${name}: one release is kept`);
    references[name] = { item, before, after: readTree(item), steps };
  }));
});
test.after(() => {
  for (const root of [packages?.root, cases]) if (root) rmSync(root, { recursive: true, force: true });
});

/** Kills the upgrade before step `killAt`; `recover` and two more publishes then work. */
async function assertRecovers(name, killAt) {
  const scenario = SCENARIOS[name];
  const reference = references[name];
  const { item, older, olderFiles } = await prepared(scenario);
  const killed = await publish(item, packages.claude[scenario.to], { ...scenario.options, killAt });
  assertKilled(killed);
  assert.equal(
    describeStep(item, killed.steps.at(-1)), describeStep(reference.item, reference.steps[killAt - 1]),
    'the kill hit the intended step'
  );
  const keptBefore = keptRelease(item);

  assertSucceeded(await recover(item, packages.claude.v2), 'recover');
  const finished = killAt > commitStep(reference.steps);
  assert.deepEqual(readTree(item), finished ? reference.after : reference.before);
  assertPersonFiles(item);
  assertNoLeftovers(item);
  const kept = keptRelease(item);
  if (kept !== null) assert.ok(existsSync(releaseFolder(item, kept)), 'the marker names a folder that is gone');
  if (older !== null) {
    if (keptBefore === older) assert.equal(kept, older, 'the older release is forgotten');
    const folder = releaseFolder(item, older);
    if (scenario.keeps === 'older' || !finished || existsSync(folder)) assert.deepEqual(files(folder), olderFiles);
  }

  // The first one publishes the same version again, the second one replaces files.
  for (const version of ['v2', 'v1']) {
    assertSucceeded(await publish(item, packages.claude[version]), `publish of ${version} after recover`);
    assertPersonFiles(item);
    assertNoLeftovers(item);
  }
  assert.notEqual(keptRelease(item), null, 'the last publish keeps its own release');
  rmSync(item.root, { recursive: true, force: true });
  return keptBefore === older;
}

for (const name of ['first upgrade', 'older release replaced']) {
  test(`${name}: a killed home upgrade can be recovered`, limited, async (t) => {
    const { steps } = references[name];
    const points = {
      'only stage/ made': progressFolderStep(steps),
      'workspace made': progressFolderStep(steps) + 1,
      ...changePoints(references[name]),
      'all replaced': commitStep(steps),
      committed: commitStep(steps) + 1
    };
    await Promise.all(Object.entries(points).map(([point, killAt]) => t.test(point, () => assertRecovers(name, killAt))));
  });
}

for (const name of ['older release replaced', 'new release too old', 'nothing to replace']) {
  test(`${name}: the end of a home commit can be killed at any step`, limited, async (t) => {
    const { steps } = references[name];
    const end = steps.filter(({ step }) => step > commitStep(steps));
    t.diagnostic(`steps of the end of a home commit, ${name}: ${end.length}`);
    const olderNamed = [];
    await Promise.all(end.map((entry) => t.test(
      `killed before step ${entry.step}: ${describeStep(references[name].item, entry)}`,
      async () => { if (await assertRecovers(name, entry.step)) olderNamed.push(entry.step); }
    )));
    assert.equal(olderNamed.length > 0, SCENARIOS[name].keeps === 'older', 'kills with the older release named');
  });
}

test('unknown release folders with backups do not fail a publish and stay as they are', async () => {
  const { item, older } = await prepared(SCENARIOS['older release replaced']);
  const unknown = ['a', 'b', 'c'].map((digit) => releaseFolder(item, digit.repeat(32)));
  for (const folder of unknown) cpSync(releaseFolder(item, older), folder, { recursive: true });
  // What a home release looked like after a kill, and a name that no evcrate ever used.
  mkdirSync(join(unknown[1], 'progress'), { recursive: true });
  unknown.push(releaseFolder(item, 'of the person'));
  mkdirSync(unknown[3]);
  writeFileSync(join(unknown[3], 'notes.md'), 'notes of the person\n');
  const before = unknown.map(files);
  for (const version of ['v2', 'v1', 'v1']) {
    const result = await publish(item, packages.claude[version]);
    assertSucceeded(result, `publish of ${version}`);
    assert.deepEqual(unknown.map(files), before);
    assert.deepEqual(
      workspaceFolders(item).sort(), [...unknown, releaseFolder(item, keptRelease(item))].sort(),
      'the limit of one release still holds for known releases'
    );
  }
  assert.equal(existsSync(releaseFolder(item, older)), false);
});

/** A case with a finished publish, and the path of the workspace folder for an id. */
async function publishedCase(scope) {
  const item = createCase(cases, 'claude', { scope });
  for (const version of ['v1', 'v2']) assertSucceeded(await publish(item, packages.claude[version]), 'publish');
  const folder = (id) => (scope === 'home' ? releaseFolder(item, id) : join(item.project, `.evcrate-publish-${id}`));
  return { item, folder };
}
const ID = 'abcdef0123456789abcdef012345678';
const COMMANDS = { recover, publish };
const samples = ['home', 'project'].flatMap((scope) => Object.keys(COMMANDS).map((command) => ({ scope, command })));

function makeEmptyWorkspaces(folder) {
  const workspaces = [['stage', 'progress'], ['stage'], ['progress'], []];
  return workspaces.map((names, index) => {
    const root = folder(`${ID}${index}`);
    mkdirSync(root);
    for (const name of names) mkdirSync(join(root, name));
    return root;
  });
}

test('empty workspaces are removed', limited, async (t) => {
  await Promise.all(samples.map(({ scope, command }) => t.test(`${scope}: ${command}`, async () => {
    const { item, folder } = await publishedCase(scope);
    const empty = makeEmptyWorkspaces(folder);
    const tree = readTree(item);
    const result = await COMMANDS[command](item, packages.claude.v2);
    assertSucceeded(result, command);
    if (command === 'recover') assert.equal(result.output.payload.action, 'none');
    assert.deepEqual(empty.filter((path) => existsSync(path)), []);
    assert.deepEqual(readTree(item), tree);
    assertNoLeftovers(item);
  })));
});

test('removing empty workspaces can be killed at any step', limited, async (t) => {
  const { item: reference, folder } = await publishedCase('project');
  makeEmptyWorkspaces(folder);
  const { steps } = await recover(reference, packages.claude.v2);
  const removals = steps.filter(({ op }) => op === 'rmdir');
  assert.equal(removals.length, 8, 'four folders and what is in them');
  await Promise.all(removals.map(({ step }) => t.test(`killed before step ${step}`, async () => {
    const { item, folder: folderOf } = await publishedCase('project');
    makeEmptyWorkspaces(folderOf);
    assertKilled(await recover(item, packages.claude.v2, { killAt: step }));
    assertSucceeded(await recover(item, packages.claude.v2), 'second recover');
    assertNoLeftovers(item);
  })));
});

test('links and folders with anything else in them are left alone', limited, async (t) => {
  await Promise.all(samples.map(({ scope, command }) => t.test(`${scope}: ${command}`, async () => {
    const { item, folder } = await publishedCase(scope);
    const outside = join(item.root, 'outside');
    mkdirSync(join(outside, 'stage'), { recursive: true });
    const inside = (make) => (root) => { mkdirSync(root); make(root); };
    const others = [
      (root) => symlinkSync(outside, root),
      (root) => writeFileSync(root, ''),
      inside((root) => writeFileSync(join(root, 'file'), '')),
      inside((root) => { mkdirSync(join(root, 'stage')); writeFileSync(join(root, 'stage', '0'), ''); }),
      inside((root) => { mkdirSync(join(root, 'stage')); mkdirSync(join(root, 'progress', 'folder'), { recursive: true }); }),
      inside((root) => { mkdirSync(join(root, 'stage')); mkdirSync(join(root, 'backups')); }),
      inside((root) => symlinkSync(join(outside, 'stage'), join(root, 'stage'))),
      inside((root) => { mkdirSync(join(root, 'progress')); writeFileSync(join(root, 'stage'), ''); })
    ].map((make, index) => {
      const root = folder(`${ID}${index}`);
      make(root);
      return root;
    });
    // Empty folders whose name only resembles one of evcrate.
    for (const id of [ID, `${ID}00`, `${ID}A`, `${ID}0.bak`, 'notes']) {
      mkdirSync(folder(id));
      others.push(folder(id));
    }
    const listing = () => others.map((root) => (lstatSync(root).isDirectory()
      ? readdirSync(root, { recursive: true, withFileTypes: true })
        .map((entry) => [entry.name, entry.isDirectory(), entry.isSymbolicLink()]).sort()
      : [basename(root), lstatSync(root).isSymbolicLink()]));
    const before = listing();
    assertSucceeded(await COMMANDS[command](item, packages.claude.v2), command);
    assert.deepEqual(listing(), before);
    assert.deepEqual(readdirSync(outside), ['stage']);
  })));
});

test('an empty release folder stays while the marker names it or an old clean-up is unfinished', async () => {
  const { item, folder } = await publishedCase('home');
  const kept = folder(keptRelease(item));
  rmSync(kept, { recursive: true });
  mkdirSync(kept);
  const [unknown] = makeEmptyWorkspaces(folder);
  const cleanup = join(dirname(markerPath(item)), '.legacy-cleanup.json');
  writeFileSync(cleanup, '{}');
  assertSucceeded(await recover(item, packages.claude.v2), 'recover with an unfinished clean-up');
  assert.deepEqual([kept, unknown].map((path) => existsSync(path)), [true, true]);
  rmSync(cleanup);
  assertSucceeded(await recover(item, packages.claude.v2), 'recover');
  assert.deepEqual([kept, unknown].map((path) => existsSync(path)), [true, false]);
});

test('empty project workspaces stay while an old clean-up is unfinished', async () => {
  const { item, folder } = await publishedCase('project');
  const empty = makeEmptyWorkspaces(folder);
  const existing = () => empty.filter((path) => existsSync(path));
  // The file is next to the marker, not in the project with the workspaces.
  const cleanup = join(dirname(markerPath(item)), '.legacy-cleanup.json');
  assert.notEqual(dirname(cleanup), dirname(empty[0]));
  writeFileSync(cleanup, '{}');
  assertSucceeded(await recover(item, packages.claude.v2), 'recover with an unfinished clean-up');
  assert.deepEqual(existing(), empty);
  rmSync(cleanup);
  assertSucceeded(await recover(item, packages.claude.v2), 'recover');
  assert.deepEqual(existing(), []);
});

/** Makes a call of node:fs in evcrate fail for the paths that end with `end`, from the first step on. */
const failing = (call, end, error) => ({
  actionAt: 1,
  action: `const patched = process.getBuiltinModule('node:fs');
    const original = patched.${call};
    patched.${call} = (path, ...rest) => {
      if (String(path).endsWith(${JSON.stringify(end)})) throw ${error};
      return original(path, ...rest);
    };
    process.getBuiltinModule('node:module').syncBuiltinESMExports();`
});
const codeError = (code) => `Object.assign(new Error('${code}'), { code: '${code}' })`;

test('only an expected failure to remove an empty workspace is passed over', limited, async (t) => {
  const outcomes = {
    ...Object.fromEntries(['EACCES', 'EPERM', 'EBUSY', 'ENOTEMPTY', 'EROFS'].map((code) => [code, [codeError(code), true]])),
    EIO: [codeError('EIO'), false], ENOSPC: [codeError('ENOSPC'), false],
    'a programming error': ["new TypeError('not a function')", false]
  };
  const calls = { 'removing the folder': 'rmdirSync', 'reading the folder': 'readdirSync' };
  const all = Object.entries(outcomes).flatMap(([name, [error, isExpected]]) =>
    Object.entries(calls).map(([what, call]) => ({ name: `${name} while ${what}`, error, isExpected, call })));
  await Promise.all(all.map(({ name, error, isExpected, call }) => t.test(name, async () => {
    const { item, folder } = await publishedCase('project');
    const [broken, other] = makeEmptyWorkspaces(folder);
    const result = await recover(item, packages.claude.v2, failing(call, broken, error));
    assert.equal(existsSync(broken), true);
    if (isExpected) {
      assertSucceeded(result, 'recover');
      assert.equal(existsSync(other), false, 'the other ones are removed');
    } else assert.equal(result.code, 6, 'the error is reported');
    // Nothing blocks the next run.
    assertSucceeded(await recover(item, packages.claude.v2), 'next recover');
    assertNoLeftovers(item);
  })));
});

test('an older release that cannot be read is a failed recovery, not an internal error', async () => {
  const name = 'nothing to replace';
  const { steps } = references[name];
  // The last marker names the older release.
  const marked = steps.findLast(({ op, paths }) => op === 'rename' && basename(paths[1]) === 'release-marker.json').step;
  const { item, older, olderFiles } = await prepared(SCENARIOS[name]);
  assertKilled(await publish(item, packages.claude.v2, { killAt: marked + 1 }));
  assert.equal(keptRelease(item), older);
  const marker = readFileSync(markerPath(item));
  const result = await recover(item, packages.claude.v2, failing('lstatSync', `release-${older}`, codeError('EACCES')));
  assert.equal(result.errorCode, 'RECOVERY_FAILED');
  assert.equal(result.code, 5);
  assert.deepEqual(readFileSync(markerPath(item)), marker);
  assertSucceeded(await recover(item, packages.claude.v2), 'recover');
  assert.equal(keptRelease(item), older);
  assert.deepEqual(files(releaseFolder(item, older)), olderFiles);
});
