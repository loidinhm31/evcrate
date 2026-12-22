/** Shared planning types, safe reads and the write-set allowlist. Planning never writes. */
import { lstatSync } from 'node:fs';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { hashBytes, readBoundedFile } from '../filesystem/hashing.js';
import { containedPath, normalizeRelativePath } from '../filesystem/paths.js';
import { BOT_MANIFEST_PATH } from './bot-manifest.js';
import { decodeText, parseManagedBlocks, type ManagedBlock } from './bot-managed-blocks.js';
import { parseMemorySeed, type MemorySeed } from './bot-memory-seed.js';
import { extractPurposeSentence, renderSoulTemplate, type PlaceholderValues } from './bot-soul-renderer.js';
import type { LoadedBotTemplate } from './bot-template-loader.js';

const MAX_TARGET_BYTES = 1024 * 1024;

export interface DriftItem {
  readonly bot: string;
  readonly path: string;
  readonly kind: 'modified' | 'missing' | 'markers-corrupted';
}

export interface BotAction {
  readonly path: string;
  readonly op: 'create' | 'update' | 'delete' | 'append-seed' | 'unchanged';
}

export interface BotWrite {
  readonly path: string;
  /** SOUL.md and MEMORY.md: rollback restores them only while they hold what this run wrote. */
  readonly guarded: boolean;
  /** Builds the bytes from the file as it is right before the write; null means nothing to do. */
  readonly build: (current: Uint8Array | null) => Uint8Array | null;
}

export type ConflictCode = 'ALREADY_INSTALLED' | 'DRIFT_DETECTED' | 'IDENTITY_MISMATCH';

export interface BotChangePlan {
  readonly name: string;
  readonly botHome: string;
  readonly templateId: string;
  readonly fromVersion: string | null;
  readonly toVersion: string;
  readonly conflict?: ConflictCode;
  readonly actions: readonly BotAction[];
  readonly drift: readonly DriftItem[];
  /** Applied in order, then `deletes`, then `manifestWrite`. */
  readonly writes: readonly BotWrite[];
  readonly deletes: readonly string[];
  readonly manifestWrite: BotWrite | null;
}

export function assertWritablePath(path: string): string {
  const parts = normalizeRelativePath(path).split('/');
  const allowed = path === 'SOUL.md' || path === 'MEMORY.md' || path === BOT_MANIFEST_PATH
    || (parts[0] === 'skills' && parts.length > 2 && !parts.some((part) => part.startsWith('.')));
  if (!allowed) throw new ControlPlaneError('VALIDATION_INVALID', `refusing to write a protected bot path: ${path}`);
  return path;
}

export function readTarget(botHome: string, path: string): Uint8Array | null {
  const absolute = containedPath(botHome, path);
  try {
    if (!lstatSync(absolute).isFile()) throw new ControlPlaneError('PATH_UNSAFE', `not a regular file: ${path}`);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return null;
    if (error instanceof ControlPlaneError) throw error;
    throw new ControlPlaneError('PATH_UNSAFE', `cannot inspect ${path}`);
  }
  try { return readBoundedFile(absolute, MAX_TARGET_BYTES); } catch (error) {
    if (error instanceof ControlPlaneError) throw error;
    throw new ControlPlaneError('VALIDATION_INVALID', `file is unreadable or over 1 MiB: ${path}`);
  }
}

export function sameBytes(left: Uint8Array | null, right: Uint8Array | null): boolean {
  if (left === null || right === null) return left === right;
  return hashBytes(left) === hashBytes(right);
}

export function casConflict(path: string): never {
  throw new ControlPlaneError('CAS_CONFLICT', `${path} changed while applying`);
}

/** A write that requires the file to be exactly as it was when planned. */
export function exactWrite(path: string, planned: Uint8Array | null, next: Uint8Array, guarded: boolean): BotWrite {
  return { path: assertWritablePath(path), guarded, build: (current) => (sameBytes(current, planned) ? next : casConflict(path)) };
}

export interface TemplateContent {
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly soul: { readonly text: string; readonly ids: readonly string[]; readonly blocks: readonly ManagedBlock[] } | null;
  readonly seeds: readonly MemorySeed[];
}

/** Expands a template into target files, the rendered SOUL and the seed list. */
export function renderTemplateContent(template: LoadedBotTemplate, values: PlaceholderValues): TemplateContent {
  const files = new Map<string, Uint8Array>();
  let soul: TemplateContent['soul'] = null;
  let seeds: readonly MemorySeed[] = [];
  for (const entry of template.definition.managed) {
    if (entry.mode === 'replace') {
      for (const [path, bytes] of template.files) {
        if (path.startsWith(`${entry.source}/`)) files.set(assertWritablePath(entry.target + path.slice(entry.source.length)), bytes);
      }
      continue;
    }
    const source = decodeText(template.files.get(entry.source) as Uint8Array);
    if (entry.mode === 'seed-append') { seeds = parseMemorySeed(source); continue; }
    const text = renderSoulTemplate(source, values);
    const blocks = parseManagedBlocks(text, entry.blocks);
    if (!blocks) throw new ControlPlaneError('VALIDATION_INVALID', 'SOUL template markers do not match its declared blocks');
    extractPurposeSentence(text);
    soul = { text, ids: entry.blocks, blocks };
  }
  return { files, soul, seeds };
}

export function localDate(timestamp: number): string {
  const date = new Date(timestamp);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
