/** Strict loader for a bot template kit: `template.json` plus its managed sources. */
import { lstatSync, readdirSync, type Stats } from 'node:fs';
import { basename, join } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { canonicalJsonBytes, compareCanonicalPaths, hashBytes, readBoundedFile } from '../filesystem/hashing.js';
import { containedPath, normalizeRelativePath } from '../filesystem/paths.js';
import { parseJsonDocument } from '../protocol/json.js';
import { assertExactKeys } from '../protocol/validation.js';

export const TEMPLATE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/u;
export const SEMVER_PATTERN = /^\d+\.\d+\.\d+$/u;
const MAX_FILE_BYTES = 256 * 1024;
const MAX_FILES = 64;

export type BotManagedEntry =
  | { readonly mode: 'replace'; readonly source: string; readonly target: string }
  | { readonly mode: 'seed-append'; readonly source: string; readonly target: string }
  | { readonly mode: 'managed-blocks'; readonly source: string; readonly target: string; readonly blocks: readonly string[] };

export interface BotTemplateDefinition {
  readonly schemaVersion: 1;
  readonly templateId: string;
  readonly templateVersion: string;
  readonly managed: readonly BotManagedEntry[];
}

export interface LoadedBotTemplate {
  readonly definition: BotTemplateDefinition;
  /** Keyed by POSIX path relative to the template root. */
  readonly files: ReadonlyMap<string, Uint8Array>;
  readonly templateHash: string;
}

function invalid(detail: string): never {
  throw new ControlPlaneError('VALIDATION_INVALID', detail);
}

function statSource(path: string): Stats {
  try { return lstatSync(path); } catch { return invalid(`template source is missing: ${path}`); }
}

function collect(root: string, relativePath: string, files: Map<string, Uint8Array>): void {
  if (relativePath.split('/').some((part) => part.startsWith('.'))) invalid(`dot entry in template: ${relativePath}`);
  const path = containedPath(root, relativePath);
  const stat = statSource(path);
  if (stat.isSymbolicLink()) throw new ControlPlaneError('PATH_UNSAFE', `symlink in template: ${relativePath}`);
  if (stat.isDirectory()) {
    for (const name of readdirSync(path).sort(compareCanonicalPaths)) collect(root, `${relativePath}/${name}`, files);
    return;
  }
  if (!stat.isFile()) invalid(`not a regular file in template: ${relativePath}`);
  if (stat.size > MAX_FILE_BYTES) invalid(`template file is over 256 KiB: ${relativePath}`);
  if (!files.has(relativePath) && files.size >= MAX_FILES) invalid('template holds more than 64 files');
  files.set(relativePath, readBoundedFile(path, MAX_FILE_BYTES));
}

/** Targets are an allowlist (A8): a template can never reach identity, memory topics or CLI state. */
function parseEntry(value: unknown): BotManagedEntry {
  const mode = (value as { mode?: unknown } | null)?.mode;
  if (mode !== 'replace' && mode !== 'managed-blocks' && mode !== 'seed-append') invalid('unknown managed mode');
  assertExactKeys(value, mode === 'managed-blocks' ? ['mode', 'source', 'target', 'blocks'] : ['mode', 'source', 'target']);
  const source = normalizeRelativePath(value.source);
  const target = normalizeRelativePath(value.target);
  if (mode === 'seed-append') {
    if (target !== 'MEMORY.md') invalid('seed-append target must be MEMORY.md');
    return { mode, source, target };
  }
  if (mode === 'replace') {
    const name = basename(source);
    if (name.startsWith('.') || target !== `skills/${name}`) invalid('replace target must be skills/<source directory name>');
    return { mode, source, target };
  }
  const blocks = value.blocks;
  if (target !== 'SOUL.md') invalid('managed-blocks target must be SOUL.md');
  if (!Array.isArray(blocks) || blocks.length === 0 || new Set(blocks).size !== blocks.length
    || blocks.some((id) => typeof id !== 'string' || !TEMPLATE_ID_PATTERN.test(id))) invalid('managed block ids are invalid');
  return { mode, source, target, blocks: blocks as string[] };
}

function parseDefinition(bytes: Uint8Array): BotTemplateDefinition {
  let value: unknown;
  try { value = parseJsonDocument(bytes); } catch { invalid('template.json is not valid JSON'); }
  assertExactKeys(value, ['schemaVersion', 'templateId', 'templateVersion', 'managed']);
  const { schemaVersion, templateId, templateVersion, managed } = value;
  if (schemaVersion !== 1) invalid('unsupported template schemaVersion');
  if (typeof templateId !== 'string' || !TEMPLATE_ID_PATTERN.test(templateId)) invalid('templateId is invalid');
  if (typeof templateVersion !== 'string' || !SEMVER_PATTERN.test(templateVersion)) invalid('templateVersion is not MAJOR.MINOR.PATCH');
  if (!Array.isArray(managed) || managed.length === 0) invalid('managed must be a non-empty array');
  const entries = managed.map(parseEntry);
  if (new Set(entries.map((entry) => entry.target)).size !== entries.length) invalid('managed targets must be unique');
  return { schemaVersion, templateId, templateVersion, managed: entries };
}

export function loadBotTemplate(root: string): LoadedBotTemplate {
  const definitionPath = join(root, 'template.json');
  if (!statSource(definitionPath).isFile()) invalid('template.json is not a regular file');
  const definition = parseDefinition(readBoundedFile(definitionPath, MAX_FILE_BYTES));
  const files = new Map<string, Uint8Array>();
  for (const entry of definition.managed) {
    const isDirectory = statSource(containedPath(root, entry.source)).isDirectory();
    if (isDirectory !== (entry.mode === 'replace')) {
      invalid(`managed source "${entry.source}" must be a ${entry.mode === 'replace' ? 'directory' : 'file'}`);
    }
    collect(root, entry.source, files);
  }
  const hashed = [...files].sort(([left], [right]) => compareCanonicalPaths(left, right))
    .map(([path, bytes]) => [path, hashBytes(bytes)]);
  const templateHash = `sha256:${hashBytes(canonicalJsonBytes({ managed: definition.managed, files: hashed }))}`;
  return { definition, files, templateHash };
}
