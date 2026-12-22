/** Validation of install inputs and of the Orca-owned files that are only read. */
import { lstatSync, type Stats } from 'node:fs';
import { basename, isAbsolute, join, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { readBoundedFile } from '../filesystem/hashing.js';
import { assertNoSymlinkAncestors, assertRealDirectory } from '../filesystem/paths.js';
import { validateProjectId } from '../protocol/validation.js';
import type { BotProject } from './bot-manifest.js';
import { assertPlaceholderValue } from './bot-soul-renderer.js';

export const BOT_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,62}$/u;
export const DEFAULT_STACK = 'not specified';
const DOCS_POINTERS = Object.freeze(['docs/', 'AGENTS.md']);
const MAX_BOT_JSON_BYTES = 256 * 1024;
const CONTROL = /[\u0000-\u001f\u007f]/u;

export interface ProjectInputs {
  readonly projectId: string;
  readonly projectName: string;
  readonly projectRoot: string;
  readonly branch?: string;
  readonly stack?: string;
}

export interface OrcaBotIdentity { readonly orcaBotId: string; readonly orcaBotName: string; }

function invalid(detail: string): never {
  throw new ControlPlaneError('VALIDATION_INVALID', detail);
}

export function assertBotName(name: string): string {
  if (!BOT_NAME_PATTERN.test(name)) invalid('bot name must match [a-z0-9][a-z0-9-]{0,62}');
  return name;
}

export function assertBotHome(botHome: string): string {
  assertNoSymlinkAncestors(botHome);
  assertRealDirectory(botHome);
  return botHome;
}

export function resolveBotHome(options: { readonly name: string; readonly homeRoot: string; readonly botHome?: string }): string {
  const name = assertBotName(options.name);
  if (options.botHome !== undefined && !isAbsolute(options.botHome)) invalid('--bot-home must be absolute');
  const botHome = resolve(options.botHome ?? join(options.homeRoot, '.orca', 'bots', name));
  assertBotHome(botHome);
  if (basename(botHome) !== name) invalid('bot name must equal the bot home folder name');
  return botHome;
}

/** `bot.json` is written by Orca; both fields are required (V4). */
export function readOrcaBotIdentity(botHome: string): OrcaBotIdentity {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(readBoundedFile(join(botHome, 'bot.json'), MAX_BOT_JSON_BYTES)));
  } catch {
    invalid('bot.json is missing or not readable JSON; create the bot in Orca first');
  }
  const { id, name } = (value ?? {}) as { id?: unknown; name?: unknown };
  const usable = (field: unknown): field is string => typeof field === 'string' && field !== '' && !CONTROL.test(field);
  if (!usable(id) || !usable(name)) invalid('bot.json needs a string "id" and a string "name"');
  return { orcaBotId: id, orcaBotName: name };
}

/** Reads `.git/HEAD` directly; no git subprocess. */
function defaultBranch(projectRoot: string): string {
  let head = '';
  try { head = new TextDecoder().decode(readBoundedFile(join(projectRoot, '.git', 'HEAD'), 4096)); } catch { /* reported below */ }
  const match = /^ref: refs\/heads\/(\S+)\s*$/u.exec(head);
  if (!match) invalid('cannot read the default branch from .git/HEAD; pass --branch');
  return match[1];
}

export function resolveProject(inputs: ProjectInputs): BotProject {
  const id = validateProjectId(inputs.projectId);
  const name = assertPlaceholderValue(inputs.projectName, '--project-name', 60);
  if (!isAbsolute(inputs.projectRoot)) invalid('--project-root must be absolute');
  const root = assertPlaceholderValue(resolve(inputs.projectRoot), '--project-root');
  assertRealDirectory(root);
  let git: Stats;
  try { git = lstatSync(join(root, '.git')); } catch { invalid('--project-root holds no .git'); }
  if (!git.isDirectory() && !git.isFile()) invalid('--project-root holds no .git');
  return {
    id, name, root,
    defaultBranch: assertPlaceholderValue(inputs.branch ?? defaultBranch(root), '--branch'),
    stack: assertPlaceholderValue(inputs.stack ?? DEFAULT_STACK, '--stack', 120),
    docsPointers: DOCS_POINTERS
  };
}
