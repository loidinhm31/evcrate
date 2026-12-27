import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync, chmodSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, writeFileSync
} from 'node:fs';
import { basename, dirname, join, parse, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canonicalJsonBytes, hashBytes, runLocalBuild } from '../../dist/index.js';
import { collectRelativeFiles, makeTempDir, packageRoot } from './parity-verification-helpers.mjs';
import { MARK, wasKilled } from './publication-kill-mark.cjs';

const cli = join(packageRoot, 'dist', 'cli', 'evcrate.js');
const preload = join(dirname(fileURLToPath(import.meta.url)), 'publication-kill-preload.cjs');

/** Child processes that may run at the same time. */
export const CHILD_LIMIT = 4;

/** The reason to skip what Windows cannot do, or `false` where the sample runs. */
const windowsCannot = (reason) => process.platform === 'win32' && `skipped on Windows: ${reason}`;
export const NO_MKFIFO = windowsCannot('there is no mkfifo to make a special file');
export const NO_MODE_BITS = windowsCannot('files have no Unix mode bits there');
export const NO_DIRECTORY_SYNC = windowsCannot('evcrate does not sync a folder there, so nothing can act during it');

// The skill that differs between the two packages, relative to a skills folder.
export const UPDATED = 'research/SKILL.md';
export const CREATED = 'research/kill-added/new.md';
export const DELETED = 'research/kill-removed.md';
const SKILLS_ROOT = {
  claude: '.claude/skills', vscode: '.evcrate-vscode/skills', omp: '.omp/skills', pi: '.pi/agent/skills'
};
export const PI_SETTINGS = '.pi/agent/settings.json';

export function skillPath(target, path) { return `${SKILLS_ROOT[target]}/${path}`; }

function runNode(args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (text) => { stdout += text; });
    child.stderr.setEncoding('utf8').on('data', (text) => { stderr += text; });
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr }));
  });
}

/** Runs `task` for every item, at most CHILD_LIMIT at once, and waits for all of them. */
async function forEachLimited(items, task) {
  const queue = [...items];
  await Promise.all(Array.from({ length: CHILD_LIMIT }, async () => {
    while (queue.length > 0) await task(queue.shift());
  }));
}

/**
 * Builds one package that can publish `target`. Runs in a child process of `buildPackages`.
 * v1 and v2 differ by one updated file, one file in a new folder and one deleted file.
 */
export async function buildPackage(root, target, version) {
  for (const item of ['.evcrate/targets', '.evcrate/registry.json', '.evcrate/source/.claude', 'dist', 'package.json']) {
    cpSync(join(packageRoot, item), join(root, item), { recursive: true });
  }
  const skills = join(root, '.evcrate', 'source', '.claude', 'skills');
  // A few skills keep every publish short. The Pi catalog names more skills, so Pi keeps them all.
  if (target !== 'pi') {
    const kept = new Set(['common', 'debugging', 'planning', 'research', 'test']);
    for (const name of readdirSync(skills)) {
      if (!kept.has(name)) rmSync(join(skills, name), { recursive: true });
    }
  }
  appendFileSync(join(skills, UPDATED), `\nKill fixture ${version}\n`);
  const [only, content] = version === 'v1' ? [DELETED, 'only in v1\n'] : [CREATED, 'only in v2\n'];
  mkdirSync(dirname(join(skills, only)), { recursive: true });
  writeFileSync(join(skills, only), content);

  const { manifestPath } = await runLocalBuild(root, [target]);
  // Publishing reads the manifest of all targets and requires the policy of each one, but checks
  // only outputs that exist. Building one target and adding the other policies is enough.
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const complete = JSON.parse(readFileSync(join(packageRoot, '.evcrate', 'build-manifest.json'), 'utf8'));
  writeFileSync(
    join(root, '.evcrate', 'build-manifest.json'),
    JSON.stringify({ ...manifest, home_policy: complete.home_policy })
  );
}

/** Returns `{ root, <target>: { v1, v2 } }`; the caller removes `root`. */
export async function buildPackages(targets) {
  const root = makeTempDir('evcrate-kill-packages-');
  const packages = { root };
  const builds = targets.flatMap((target) => ['v1', 'v2'].map((version) => ({ target, version })));
  for (const { target, version } of builds) {
    packages[target] = { ...packages[target], [version]: join(root, `${target}-${version}`) };
  }
  await forEachLimited(builds, async ({ target, version }) => {
    const call = `await buildPackage(${JSON.stringify(packages[target][version])}, '${target}', '${version}');`;
    const script = `import { buildPackage } from ${JSON.stringify(import.meta.url)};\n${call}`;
    // Builds run at the same time, so each one gets its own profile.
    const env = childEnv(join(root, `${target}-${version}-env`));
    const result = await runNode(['--input-type=module', '--eval', script], { cwd: root, env });
    assert.equal(result.code, 0, `build of ${target} ${version} failed: ${result.stderr}`);
  });
  return packages;
}

/**
 * One isolated destination: its own home, project and state folder, and files of the person in it.
 * `files` maps paths in the destination to more content of the person.
 */
export function createCase(parent, target, { scope = 'project', files = {} } = {}) {
  const root = mkdtempSync(join(parent, 'case-'));
  const item = {
    root, target, scope, home: join(root, 'home'), project: join(root, 'project'), state: join(root, 'state')
  };
  for (const path of [item.home, item.project, item.state]) mkdirSync(path);
  item.destination = scope === 'home' ? item.home : item.project;
  item.person = {
    'notes.md': 'notes of the person\n',
    [skillPath(target, 'my-skill/SKILL.md')]: 'skill of the person\n',
    [skillPath(target, 'research/my-notes.md')]: 'person file next to published files\n'
  };
  for (const [path, content] of Object.entries({ ...item.person, ...files })) {
    mkdirSync(dirname(join(item.destination, path)), { recursive: true });
    writeFileSync(join(item.destination, path), content);
  }
  return item;
}

/**
 * The variables that name the profile of the person, and where evcrate keeps its state. Windows ignores the
 * case of a name, so `Temp` counts too.
 */
const PROFILE_NAMES = /^(?:HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|TEMP|TMP|EVCRATE_HOME|EVCRATE_STATE_HOME|XDG_\w+)$/iu;

/**
 * The profile that Windows reads from other variables than HOME and TMPDIR, as folders of `base` that are
 * created here. HOMEDRIVE and HOMEPATH are set, because a child that lacks them gets those of its parent.
 */
function windowsProfile(base, home = join(base, 'home'), temp = join(base, 'temp')) {
  if (process.platform !== 'win32') return {};
  const [APPDATA, LOCALAPPDATA] = ['appdata', 'localappdata'].map((name) => join(base, name));
  for (const folder of [home, APPDATA, LOCALAPPDATA, temp]) mkdirSync(folder, { recursive: true });
  const drive = parse(home).root;
  return {
    HOME: home, USERPROFILE: home, HOMEDRIVE: drive.slice(0, 2), HOMEPATH: home.slice(drive.length - 1),
    APPDATA, LOCALAPPDATA, TEMP: temp, TMP: temp
  };
}

/** The environment of this process, on Windows with the profile of a case instead of the one of the person. */
export function childEnv(base, home) {
  if (process.platform !== 'win32') return { ...process.env };
  const kept = Object.entries(process.env).filter(([name]) => !PROFILE_NAMES.test(name));
  return { ...Object.fromEntries(kept), ...windowsProfile(base, home) };
}

/**
 * Runs node with the preload. `killAt` stops it before that step; `action` runs a function body before step
 * `actionAt` or right after step `actionAfter`. Returns the exit, the output and the list of steps.
 * A kill is reported as signal SIGKILL on every system.
 */
async function runSteps(root, args, { cwd, env = {} }, { killAt, actionAt, actionAfter, action } = {}) {
  const log = join(root, 'steps.jsonl');
  rmSync(log, { force: true });
  const result = await runNode(['--require', preload, ...args], {
    cwd,
    env: {
      PATH: process.env.PATH, TMPDIR: root, EVCRATE_DISABLE_FSYNC: '1', EVCRATE_TEST_STEP_LOG: log,
      ...(process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec } : {}),
      ...windowsProfile(root, env.HOME, root), ...env,
      ...(killAt === undefined ? {} : { EVCRATE_TEST_KILL_AT: String(killAt) }),
      ...(actionAt === undefined ? {} : { EVCRATE_TEST_ACTION_AT: String(actionAt) }),
      ...(actionAfter === undefined ? {} : { EVCRATE_TEST_ACTION_AFTER: String(actionAfter) }),
      ...(action === undefined ? {} : { EVCRATE_TEST_ACTION: action })
    }
  });
  const steps = existsSync(log)
    ? readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line)) : [];
  const exit = wasKilled(result) ? { code: null, signal: 'SIGKILL' } : {};
  return { ...result, ...exit, stderr: result.stderr.replace(MARK, ''), steps };
}

/** Runs the real CLI on a case, with the options of `runSteps`. */
async function runCli(item, packageDir, command, options) {
  const result = await runSteps(item.root, [
    cli, ...command, '--target', item.target, '--home', item.home, '--scope', item.scope,
    ...(item.scope === 'project' ? ['--project-root', item.project] : []), '--json'
  ], { cwd: packageDir, env: { HOME: item.home, EVCRATE_STATE_HOME: item.state } }, options);
  const output = result.signal === null ? JSON.parse(result.stdout) : null;
  return { ...result, output, errorCode: output?.error?.code ?? null };
}

/** Runs an ES module script with the options of `runSteps`; `root` is its folder for temporary files. */
export function runScript(root, script, options) {
  return runSteps(root, ['--input-type=module', '--eval', script], { cwd: root }, options);
}

export function publish(item, packageDir, options) {
  return runCli(item, packageDir, ['publish', '--apply'], options);
}
export function recover(item, packageDir, options) {
  return runCli(item, packageDir, ['recover'], options);
}

export function assertSucceeded(result, what) {
  assert.equal(result.code, 0, `${what}: exit ${result.code} ${result.errorCode ?? result.stderr}`);
}
export function assertKilled(result) {
  assert.equal(result.signal, 'SIGKILL', `expected a kill, got exit ${result.code} ${result.errorCode ?? ''}`);
}

/** Every file below the destination with its hash and executable bit. Folders are not listed. */
export function readTree(item) {
  return Object.fromEntries(collectRelativeFiles(item.destination)
    .filter((path) => !path.startsWith('.evcrate/publication/'))
    .map((path) => {
      const file = join(item.destination, path);
      // Files published to a home name it, so the folder of the case is left out, written with either separator.
      const content = readFileSync(file, 'latin1')
        .replaceAll(item.root, '<case>').replaceAll(item.root.replaceAll(sep, '/'), '<case>');
      const hash = createHash('sha256').update(content, 'latin1').digest('hex');
      return [path, `${hash}${lstatSync(file).mode & 0o100 ? ' x' : ''}`];
    }));
}

export function assertPersonFiles(item) {
  for (const [path, content] of Object.entries(item.person)) {
    assert.equal(readFileSync(join(item.destination, path), 'utf8'), content, `${path} changed`);
  }
}

function stateFolders(item) {
  if (item.scope === 'home') return [join(item.home, '.evcrate', 'publication')];
  const parent = join(item.state, 'evcrate', 'project-publication');
  return existsSync(parent) ? readdirSync(parent).map((name) => join(parent, name)) : [];
}

/** The folders in which a publish of this case makes its workspace, by the start of their name. */
export function workspaceFolders(item) {
  const [parent, prefix] = item.scope === 'home'
    ? [join(item.home, '.evcrate', 'publication'), 'release-'] : [item.project, '.evcrate-publish-'];
  return readdirSync(parent).filter((name) => name.startsWith(prefix) && name !== 'release-marker.json')
    .map((name) => join(parent, name));
}
/** No journal, lock or project workspace is left, and every folder of a home release holds files. */
export function assertNoLeftovers(item) {
  for (const folder of stateFolders(item)) {
    for (const name of ['publication-journal.json', 'publish.lock']) {
      assert.equal(existsSync(join(folder, name)), false, `${name} left behind`);
    }
  }
  const empty = workspaceFolders(item)
    .filter((folder) => item.scope === 'project' || collectRelativeFiles(folder).length === 0);
  assert.deepEqual(empty, [], 'workspace left behind');
}

/** A step without the parts that differ between two runs, for comparing and naming steps. */
export function describeStep(item, { op, paths }) {
  // A path in a step is written with the separator of the system or with `/`.
  const names = paths.map((path) => path.replaceAll(sep, '/').replaceAll(`${item.root.replaceAll(sep, '/')}/`, '')
    .replace(/\b[a-f0-9]{64}\b/gu, '<project>').replace(/\b[a-f0-9]{32}\b/gu, '<release>')
    .replace(/\.[0-9]+\.[a-f0-9]{16}\.tmp$/u, '.tmp'));
  return `${op} ${names.join(' -> ')}`;
}

function onlyStep(steps, what, matches) {
  const found = steps.filter(matches);
  assert.equal(found.length, 1, `${what}: expected one step, found ${found.length}`);
  return found[0].step;
}
/** The step that moves the published `path` into the backups. */
export function backupStep(item, steps, path) {
  const file = join(item.destination, path);
  return onlyStep(steps, `backup of ${path}`, ({ op, paths }) => op === 'rename' && paths[0] === file);
}
/** The step that puts the staged file at `path`. */
export function placeStep(item, steps, path) {
  const file = join(item.destination, path);
  return onlyStep(steps, `placing ${path}`, ({ op, paths }) => op === 'rename' && paths[1] === file);
}
/** The step that completes the staged file for `path`. */
export function stageStep(item, steps, path) {
  const [staged] = steps[placeStep(item, steps, path) - 1].paths;
  return onlyStep(steps, `staging ${path}`, ({ op, paths }) => op === 'rename' && paths[1] === staged);
}
/** The step that writes the journal as committed: the last journal write. */
export function commitStep(steps) {
  const writes = steps.filter(({ op, paths }) =>
    op === 'rename' && basename(paths[1] ?? '') === 'publication-journal.json');
  assert.equal(writes.length, 3, 'a publish writes its journal three times');
  return writes[2].step;
}
/** The step that adds `progress/` to a new workspace, which has only `stage/` until then. */
export function progressFolderStep(steps) {
  const first = steps.find(({ op, paths }) => op === 'mkdir' && basename(paths[0]) === 'progress');
  assert.ok(first, 'a publish makes progress/');
  return first.step;
}
/** The steps right after the first change of the updated, created and deleted file. */
export function changePoints({ item, steps }) {
  return {
    'update moved away': backupStep(item, steps, skillPath(item.target, UPDATED)) + 1,
    'update replaced': placeStep(item, steps, skillPath(item.target, UPDATED)) + 1,
    'create placed': placeStep(item, steps, skillPath(item.target, CREATED)) + 1,
    'delete moved away': backupStep(item, steps, skillPath(item.target, DELETED)) + 1
  };
}
/** The first step that puts a finished record into `progress/`; its temporary file exists before it. */
export function firstRecordStep(steps) {
  const record = steps.find(({ op, paths }) =>
    op === 'rename' && /[\\/]progress[\\/][0-9]+\.json$/u.test(paths[1] ?? ''));
  assert.ok(record, 'a publish records its files');
  return record.step;
}

/** An upgrade from v1 to v2 that nothing disturbs: the trees before and after it, and its steps. */
export async function referenceUpgrade(parent, versions, target, options) {
  const item = createCase(parent, target, options);
  assertSucceeded(await publish(item, versions.v1), 'first publish');
  const before = readTree(item);
  const result = await publish(item, versions.v2);
  assertSucceeded(result, 'upgrade');
  return { item, before, after: readTree(item), steps: result.steps };
}
/** Publishes v1, then kills the publish of v2 before step `killAt`. */
export async function killedCase(parent, versions, reference, killAt, options) {
  const { target, scope } = reference.item;
  const item = createCase(parent, target, { scope });
  assertSucceeded(await publish(item, versions.v1), 'first publish');
  assert.deepEqual(readTree(item), reference.before, 'the first publish is the same in every case');
  assertKilled(await publish(item, versions.v2, { ...options, killAt }));
  return item;
}

const stateFile = (item, name) => {
  const folders = stateFolders(item);
  assert.equal(folders.length, 1, 'a case has one state folder');
  return join(folders[0], name);
};
export const journalPath = (item) => stateFile(item, 'publication-journal.json');
export const markerPath = (item) => stateFile(item, 'release-marker.json');
export function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
export function writeJson(path, value) { writeFileSync(path, canonicalJsonBytes(value)); }

/**
 * Remembers everything in a case. A journal names files by their inode, so each file also gets a second name
 * outside the case, which keeps that inode.
 */
function recordCase(item) {
  const kept = mkdtempSync(`${item.root}-kept-`);
  const record = { folders: new Map(), files: new Map() };
  for (const entry of readdirSync(item.root, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    const { mode, ino } = lstatSync(path);
    if (entry.isDirectory()) record.folders.set(path, { mode: mode & 0o777, ino });
    else {
      assert.ok(entry.isFile(), `${path} is a file`);
      const link = join(kept, String(record.files.size));
      linkSync(path, link);
      record.files.set(path, { mode: mode & 0o777, link, content: readFileSync(path) });
    }
  }
  return record;
}
/** Brings a case back to what `recordCase` found: the same files with the same inodes, and nothing else. */
function restoreCase(item, { folders, files }) {
  const clear = (folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory() && folders.has(path)) clear(path);
      else rmSync(path, { recursive: true });
    }
  };
  clear(item.root);
  for (const [path, { mode }] of folders) {
    mkdirSync(path, { recursive: true });
    chmodSync(path, mode);
  }
  for (const [path, { mode, link, content }] of files) {
    linkSync(link, path);
    chmodSync(path, mode);
    // A test may have written into the file itself.
    if (!readFileSync(path).equals(content)) writeFileSync(path, content);
  }
  // Only a folder cannot get its inode back. The journal names the one of the workspace.
  const journal = readJson(journalPath(item));
  const { ino } = lstatSync(journal.workspace_root);
  assert.equal(journal.workspace_inode, folders.get(journal.workspace_root).ino);
  assert.equal(journal.workspace_parent_inode, lstatSync(dirname(journal.workspace_root)).ino);
  if (ino !== journal.workspace_inode) writeJson(journalPath(item), { ...journal, workspace_inode: ino });
}
/**
 * Lends killed cases to tests. Making one takes two publishes, so a case is used again for the same `key`,
 * after everything in it was put back. Cases that are in use at the same time are different ones.
 */
export function createCasePool() {
  const free = new Map();
  return async (key, make, task) => {
    if (!free.has(key)) free.set(key, []);
    let lent = free.get(key).pop();
    if (lent === undefined) {
      const item = await make();
      lent = { item, record: recordCase(item) };
    } else restoreCase(lent.item, lent.record);
    const result = await task(lent.item);
    free.get(key).push(lent);
    return result;
  };
}

/** The number of the operation for `path`, which names its files in the workspace. */
export function operationIndex(journal, path) {
  const index = journal.operations.findIndex(({ destination }) => destination === path);
  assert.notEqual(index, -1, `no operation for ${path}`);
  return index;
}

/** Rewrites the state of a killed publish as evcrate 2.x wrote it: journal v2 or v3 with marker v2. */
export function toOlderState(item, version, changeOperations = (operations) => operations) {
  const journal = readJson(journalPath(item));
  const marker = readJson(markerPath(item));
  const home = item.scope === 'home';
  const older = (records) => (home ? { shared: { ...records.harness, phase: 'shared', selected_targets: [],
    binding_order: ['.evcrate/bin'], managed_paths: {}, previous_managed_paths: {} }, ...records } : records);
  const operations = changeOperations(journal.operations);
  // A home publish of that time also handled the controller folder.
  if (home) operations.push({
    target: 'advisor-controller', binding: '.evcrate/bin', local_root: '.evcrate/bin', relative_path: '.evcrate/bin',
    kind: 'directory', action: 'noop', destination: '.evcrate/bin', backup: null, before: { present: false },
    intendedHash: null, intended: null, promoted: false
  });
  writeJson(journalPath(item), {
    ...journal, schema_version: version, operations, operation_count: operations.length,
    operations_digest: hashBytes(canonicalJsonBytes(operations)), records: older(journal.records),
    ...(home ? { logical_phase: 'combined', binding_order: ['.evcrate/bin', ...journal.binding_order] } : {})
  });
  writeJson(markerPath(item), { ...marker, schema_version: 2, records: older(marker.records) });
}

/** Rewrites a stuck home publish as evcrate 1.x wrote it: journal and marker v1, which have no records. */
export function toVersion1(item) {
  toOlderState(item, 2);
  const { records, logical_phase: phase, ...journal } = readJson(journalPath(item));
  assert.equal(phase, 'combined', 'only a home publish has this form');
  const flat = (paths) => ({ '.evcrate/bin': [], ...paths[item.target] });
  const older = {
    ...journal, schema_version: 1, managed_paths: flat(journal.managed_paths),
    previous_managed_paths: flat(journal.previous_managed_paths)
  };
  writeJson(journalPath(item), older);
  writeJson(markerPath(item), Object.fromEntries([
    'schema_version', 'status', 'transaction_type', 'release_id', 'selected_targets', 'binding_order', 'managed_paths',
    'previous_managed_paths', 'build_manifest_path', 'build_manifest_digest', 'transaction_dir', 'retained_release_id'
  ].map((key) => [key, older[key]])));
}

/** The files that recovery kept for the person, by their path in the `recovered` folders. */
export function savedFiles(item) {
  const [parent, prefix] = item.scope === 'home'
    ? [join(item.home, '.evcrate', 'publication'), 'recovered-'] : [item.project, '.evcrate-recovered-'];
  return Object.fromEntries(readdirSync(parent).filter((name) => name.startsWith(prefix))
    .flatMap((name) => collectRelativeFiles(join(parent, name))
      .map((path) => [path, readFileSync(join(parent, name, path), 'utf8')])));
}
/** `readTree` without the `recovered` folder of a project. */
export function readPublishedTree(item) {
  return Object.fromEntries(Object.entries(readTree(item)).filter(([path]) => !path.startsWith('.evcrate-recovered-')));
}
/** Everything a refused recovery must leave alone: the destination, the workspace, the journal and the marker. */
export function readEverything(item) {
  const roots = [item.destination, ...(item.scope === 'home' ? [] : stateFolders(item))];
  return roots.map((root) => Object.fromEntries(collectRelativeFiles(root)
    .filter((path) => !path.endsWith('publish.lock'))
    .map((path) => {
      const file = join(root, path);
      return [path, lstatSync(file).isSymbolicLink() ? 'link' : readFileSync(file).toString('base64')];
    })));
}
