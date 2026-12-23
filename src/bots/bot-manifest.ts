/** `<bot-home>/.evcrate/bot-manifest.json`: what the CLI installed and last wrote. */
import { lstatSync } from 'node:fs';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { canonicalJsonBytes, readBoundedFile } from '../filesystem/hashing.js';
import { containedPath, normalizeRelativePath } from '../filesystem/paths.js';
import { isPlainObject, parseJsonDocument } from '../protocol/json.js';
import { assertExactKeys, validateProjectId } from '../protocol/validation.js';
import { SEMVER_PATTERN, TEMPLATE_ID_PATTERN } from './bot-template-loader.js';

export const BOT_MANIFEST_PATH = '.evcrate/bot-manifest.json';
const MAX_MANIFEST_BYTES = 64 * 1024;
const HEX = /^[a-f0-9]{64}$/u;

export interface BotProject {
  readonly id: string;
  readonly name: string;
  readonly root: string;
  readonly defaultBranch: string;
  readonly stack: string;
  readonly docsPointers: readonly string[];
}

export type ManagedFileRecord =
  | { readonly mode: 'replace'; readonly sha256: string }
  | { readonly mode: 'managed-blocks'; readonly blocks: Readonly<Record<string, string>> };

export interface BotManifest {
  readonly schemaVersion: 1;
  readonly templateId: string;
  readonly templateVersion: string;
  readonly templateHash: string;
  readonly installedAt: string;
  readonly updatedAt: string;
  readonly bot: { readonly name: string; readonly orcaBotId: string; readonly orcaBotName: string };
  /** Null for a bot that belongs to no project, such as the Coordinator. */
  readonly project: BotProject | null;
  readonly managedFiles: Readonly<Record<string, ManagedFileRecord>>;
  readonly appliedMemorySeedIds: readonly string[];
}

function check(condition: boolean, field: string): asserts condition {
  if (!condition) throw new ControlPlaneError('VALIDATION_INVALID', `bot manifest field is invalid: ${field}`);
}

function text(value: unknown, field: string): string {
  check(typeof value === 'string' && value !== '', field);
  return value;
}

function timestamp(value: unknown, field: string): void {
  const parsed = new Date(text(value, field));
  check(!Number.isNaN(parsed.getTime()) && parsed.toISOString() === value, field);
}

/** Prune deletes from this list, so a replace path may only point inside `skills/`. */
function checkManagedFile(path: string, record: unknown): void {
  check(isPlainObject(record), path);
  if (record.mode === 'managed-blocks') {
    assertExactKeys(record, ['mode', 'blocks']);
    const blocks = record.blocks;
    check(path === 'SOUL.md' && isPlainObject(blocks), path);
    check(Object.entries(blocks).every(([id, hash]) => TEMPLATE_ID_PATTERN.test(id) && typeof hash === 'string' && HEX.test(hash)), path);
    return;
  }
  assertExactKeys(record, ['mode', 'sha256']);
  check(record.mode === 'replace' && typeof record.sha256 === 'string' && HEX.test(record.sha256), path);
  const parts = normalizeRelativePath(path).split('/');
  check(parts[0] === 'skills' && parts.length > 2 && !parts.some((part) => part.startsWith('.')), path);
}

function checkProject(project: unknown): void {
  assertExactKeys(project, ['id', 'name', 'root', 'defaultBranch', 'stack', 'docsPointers']);
  validateProjectId(project.id);
  for (const key of ['name', 'root', 'defaultBranch', 'stack']) text(project[key], `project.${key}`);
  check(Array.isArray(project.docsPointers) && project.docsPointers.every((item) => typeof item === 'string'), 'project.docsPointers');
}

export function parseBotManifest(bytes: Uint8Array): BotManifest {
  let value: unknown;
  try { value = parseJsonDocument(bytes, MAX_MANIFEST_BYTES); } catch { check(false, 'document'); }
  assertExactKeys(value, ['schemaVersion', 'templateId', 'templateVersion', 'templateHash', 'installedAt', 'updatedAt',
    'bot', 'project', 'managedFiles', 'appliedMemorySeedIds']);
  check(value.schemaVersion === 1, 'schemaVersion');
  check(TEMPLATE_ID_PATTERN.test(text(value.templateId, 'templateId')), 'templateId');
  check(SEMVER_PATTERN.test(text(value.templateVersion, 'templateVersion')), 'templateVersion');
  const hash = text(value.templateHash, 'templateHash');
  check(hash.startsWith('sha256:') && HEX.test(hash.slice(7)), 'templateHash');
  timestamp(value.installedAt, 'installedAt');
  timestamp(value.updatedAt, 'updatedAt');
  const { bot, project, managedFiles, appliedMemorySeedIds } = value;
  assertExactKeys(bot, ['name', 'orcaBotId', 'orcaBotName']);
  for (const key of ['name', 'orcaBotId', 'orcaBotName']) text(bot[key], `bot.${key}`);
  if (project !== null) checkProject(project);
  check(isPlainObject(managedFiles), 'managedFiles');
  for (const [path, record] of Object.entries(managedFiles)) checkManagedFile(path, record);
  check(Array.isArray(appliedMemorySeedIds)
    && appliedMemorySeedIds.every((id) => typeof id === 'string' && TEMPLATE_ID_PATTERN.test(id)), 'appliedMemorySeedIds');
  return value as unknown as BotManifest;
}

export function serializeBotManifest(manifest: BotManifest): Uint8Array {
  const bytes = canonicalJsonBytes(manifest);
  check(bytes.byteLength <= MAX_MANIFEST_BYTES, 'size');
  parseBotManifest(bytes);
  return bytes;
}

/** Returns null when the bot has no manifest; an unsafe or invalid one throws. */
export function readBotManifestBytes(botHome: string): Uint8Array | null {
  const path = containedPath(botHome, BOT_MANIFEST_PATH);
  try { lstatSync(path); } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw new ControlPlaneError('PATH_UNSAFE', `cannot inspect ${path}`);
  }
  try { return readBoundedFile(path, MAX_MANIFEST_BYTES); } catch (error) {
    if (error instanceof ControlPlaneError) throw error;
    throw new ControlPlaneError('VALIDATION_INVALID', `bot manifest is unreadable or oversized: ${path}`);
  }
}

export function readBotManifest(botHome: string): BotManifest | null {
  const bytes = readBotManifestBytes(botHome);
  return bytes === null ? null : parseBotManifest(bytes);
}
