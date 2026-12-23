/** Shared fixtures for the `evcrate bots` library tests. Everything lives in a temp dir. */
import {
  cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const testsRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
export const fixtureTemplate = join(testsRoot, 'fixtures', 'bots', 'project-bot-template');
export const fixedClock = () => Date.UTC(2026, 11, 14, 5, 30, 0);
export const orcaPlaceholder = (title) =>
  `# ${title}\n\nDescribe ${title} here: what it is for, how it talks, and what it must never do.\n`;

export function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}
export const readText = (path) => readFileSync(path, 'utf8');
export const editText = (path, from, to) => {
  const text = readText(path);
  if (!text.includes(from)) throw new Error(`"${from}" is not in ${path}`);
  writeFileSync(path, text.replace(from, to));
};

export function copyFixtureTemplate(destination) {
  cpSync(fixtureTemplate, destination, { recursive: true });
  return destination;
}

/** A temp HOME, state home, project checkout and package root holding the fixture kit. */
export function makeTempHome(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'evcrate-bots-')));
  t?.after(() => rmSync(root, { recursive: true, force: true }));
  const homeRoot = join(root, 'home');
  const stateRoot = join(root, 'state');
  const packageRoot = join(root, 'package');
  const projectRoot = join(root, 'acme');
  mkdirSync(homeRoot, { recursive: true });
  writeText(join(projectRoot, '.git', 'HEAD'), 'ref: refs/heads/main\n');
  const templateRoot = copyFixtureTemplate(join(packageRoot, 'bots', 'orca', 'project-bot'));
  return { root, homeRoot, stateRoot, packageRoot, projectRoot, templateRoot, now: fixedClock };
}

export function makeBotHome(env, name, { id = `id-${name}`, orcaName = name, soul } = {}) {
  const botHome = join(env.homeRoot, '.orca', 'bots', name);
  writeText(join(botHome, 'bot.json'), JSON.stringify({ id, name: orcaName, agent: 'claude', members: [] }));
  writeText(join(botHome, 'SOUL.md'), soul ?? orcaPlaceholder(orcaName));
  writeText(join(botHome, 'AGENTS.md'), '# agents\n');
  writeText(join(botHome, 'CLAUDE.md'), '@AGENTS.md\n');
  writeText(join(botHome, 'memory', 'pitfalls-and-gotchas.md'), '# pitfalls\n');
  return botHome;
}

const PROJECT_KEYS = ['projectId', 'projectName', 'projectRoot', 'branch', 'stack'];

/** Overrides are flat: the project fields go into `project`. Pass `project: null` for a bot without one. */
export function installOptions(env, name, overrides = {}) {
  const entries = Object.entries(overrides);
  const project = Object.fromEntries(entries.filter(([key]) => PROJECT_KEYS.includes(key)));
  const rest = Object.fromEntries(entries.filter(([key]) => !PROJECT_KEYS.includes(key)));
  return {
    templateId: 'orca-project-bot', name, apply: true,
    project: { projectId: 'acme', projectName: 'Acme', projectRoot: env.projectRoot, ...project }, ...rest
  };
}

export function listFiles(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split('\\').join('/')).sort();
}

export function snapshot(root) {
  return Object.fromEntries(listFiles(root).map((path) => [path, readText(join(root, path))]));
}

/** Bytes and mtime of everything the CLI must never write. */
export function snapshotProtected(botHome) {
  const paths = ['AGENTS.md', 'CLAUDE.md', 'bot.json', ...listFiles(join(botHome, 'memory')).map((path) => `memory/${path}`)];
  return Object.fromEntries(paths.map((path) => {
    const absolute = join(botHome, path);
    return [path, `${statSync(absolute).mtimeMs}:${readText(absolute)}`];
  }));
}

export const throwsCode = (code, pattern) => (error) =>
  error?.code === code && (pattern === undefined || pattern.test(error.detail ?? ''));

export const SKILL_DIR = 'skills/evc-project-implementor';

/** Temp home with one Orca bot installed from the fixture kit. */
export async function installedBot(t, name = 'worker') {
  const env = makeTempHome(t);
  const botHome = makeBotHome(env, name);
  const operations = await import('../../dist/bots/bot-operations.js');
  operations.installBot(env, installOptions(env, name));
  return { env, botHome, name, operations };
}

/** A new template version: changed block and skill, one added and one removed reference. */
export function bumpTemplate(env, version = '1.1.0') {
  const root = env.templateRoot;
  editText(join(root, 'template.json'), '"1.0.0"', `"${version}"`);
  editText(join(root, 'SOUL.template.md'), '- I never push.', '- I never push or merge.');
  writeText(join(root, SKILL_DIR, 'SKILL.md'), '# Implementor\n\nFixture ability, version two.\n');
  writeText(join(root, SKILL_DIR, 'references', 'b.md'), '# Reference B\n');
  rmSync(join(root, SKILL_DIR, 'references', 'a.md'));
}
