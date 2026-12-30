import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageRoot } from './parity-verification-helpers.mjs';
import { MARK, wasKilled } from './publication-kill-mark.cjs';

const cli = join(packageRoot, 'dist', 'cli', 'evcrate.js');
const preload = join(dirname(fileURLToPath(import.meta.url)), 'publication-kill-preload.cjs');

const SKILLS_ROOT = {
  claude: '.claude/skills', vscode: '.evcrate-vscode/skills', omp: '.omp/skills', pi: '.pi/agent/skills'
};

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

const PROFILE_NAMES = /^(?:HOME|USERPROFILE|HOMEDRIVE|HOMEPATH|APPDATA|LOCALAPPDATA|TEMP|TMP|EVCRATE_HOME|EVCRATE_STATE_HOME|XDG_\w+)$/iu;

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

export async function runSteps(root, args, { cwd, env = {} }, { killAt, actionAt, actionAfter, action } = {}) {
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

async function runCli(item, packageDir, command, options) {
  const result = await runSteps(item.root, [
    cli, ...command, '--target', item.target, '--home', item.home, '--scope', item.scope,
    ...(item.scope === 'project' ? ['--project-root', item.project] : []), '--json'
  ], { cwd: packageDir, env: { HOME: item.home, EVCRATE_STATE_HOME: item.state } }, options);
  const output = result.signal === null ? JSON.parse(result.stdout) : null;
  return { ...result, output, errorCode: output?.error?.code ?? null };
}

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
  assert.equal(result.signal, null, `${what} was stopped by ${result.signal}`);
  assert.equal(result.code, 0, `${what} exited with ${result.code}: ${result.stdout}${result.stderr}`);
}

export function assertPersonFiles(item) {
  for (const [path, content] of Object.entries(item.person)) {
    assert.equal(readFileSync(join(item.destination, path), 'utf8'), content, `${path} changed`);
  }
}

export function stateDirOf(item) {
  assert.equal(item.scope, 'home', `stateDirOf only supports home scope, got ${item.scope}`);
  return join(item.home, '.evcrate', 'publication');
}

export function assertNoLeftovers(item) {
  const state = stateDirOf(item);
  assert.equal(existsSync(join(state, 'publish.lock')), false, 'publish.lock remained');
  assert.equal(existsSync(join(state, 'intent.json')), false, 'intent.json remained');
  assert.equal(existsSync(join(state, 'publication-journal.json')), false, 'publication-journal.json remained');
  assert.equal(existsSync(join(state, 'release-marker.json')), false, 'release-marker.json remained');
}
