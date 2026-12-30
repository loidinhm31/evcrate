import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { canonicalJson } from '../protocol/json.js';
import { assertNoSymlinkAncestors, assertRealDirectory, assertRegularFile, normalizeRelativePath } from './paths.js';

export const IGNORED_ARTIFACT_DIRECTORIES = Object.freeze(new Set(['node_modules', '__pycache__']));
export const IGNORED_SOURCE_DIRECTORIES = Object.freeze(new Set(['dist']));
export const IGNORED_ARTIFACT_FILES = Object.freeze(new Set(['.coverage']));
export const IGNORED_ARTIFACT_SUFFIXES = Object.freeze(new Set(['.pyc', '.pyo']));
export const IGNORED_TREE_FILES = Object.freeze(new Set(['.gitignore']));
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;
const HASH_SCRATCH = Buffer.allocUnsafe(64 * 1024);
function unsafe(): never {
  throw new ControlPlaneError('PATH_UNSAFE');
}

function parts(value: string): readonly string[] {
  return value.split(/[\\/]/u).filter(Boolean);
}

export function isIgnoredArtifact(value: string): boolean {
  const pathParts = parts(value);
  const name = pathParts.at(-1) ?? '';
  const suffix = name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '';
  return pathParts.some((part) => IGNORED_ARTIFACT_DIRECTORIES.has(part))
    || IGNORED_ARTIFACT_FILES.has(name) || IGNORED_ARTIFACT_SUFFIXES.has(suffix);
}

export function isIgnoredSource(value: string): boolean {
  return isIgnoredArtifact(value) || parts(value).some((part) => IGNORED_SOURCE_DIRECTORIES.has(part));
}

export function canonicalJsonBytes(value: unknown): Uint8Array {
  return new TextEncoder().encode(`${canonicalJson(value)}\n`);
}

export function hashBytes(value: Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

function hashOpenDescriptor(descriptor: number, expectedStat: ReturnType<typeof fstatSync>): string {
  const digest = createHash('sha256');
  const size = Number(expectedStat.size);
  let offset = 0;
  while (offset < size) {
    const count = readSync(descriptor, HASH_SCRATCH, 0, Math.min(HASH_SCRATCH.byteLength, size - offset), offset);
    if (count === 0) unsafe();
    digest.update(HASH_SCRATCH.subarray(0, count));
    offset += count;
  }
  return digest.digest('hex');
}

/**
 * Internal helper for DFS tree walkers that already checked root ancestry and dirent type.
 * Returns both digest and fstat size so callers avoid an extra lstatSync per file.
 */
export function hashFileOpened(path: string, checkLeafStat = false): { readonly hash: string; readonly size: number } {
  const preStat = checkLeafStat ? assertRegularFile(path) : null;
  const descriptor = openSync(path, constants.O_RDONLY | NO_FOLLOW);
  try {
    const opened = fstatSync(descriptor);
    if (!opened.isFile()) unsafe();
    if (preStat !== null && ((process.platform !== 'win32' && Number(opened.dev) !== Number(preStat.dev))
      || Number(opened.ino) !== Number(preStat.ino)
      || Number(opened.size) !== Number(preStat.size))) {
      unsafe();
    }
    const hash = hashOpenDescriptor(descriptor, opened);
    const final = fstatSync(descriptor);
    if (Number(final.dev) !== Number(opened.dev) || Number(final.ino) !== Number(opened.ino)
      || Number(final.size) !== Number(opened.size)) {
      unsafe();
    }
    return { hash, size: Number(opened.size) };
  } finally {
    closeSync(descriptor);
  }
}

export function hashFile(path: string): string {
  assertNoSymlinkAncestors(path);
  const stat = assertRegularFile(path);
  const descriptor = openSync(path, constants.O_RDONLY | NO_FOLLOW);
  try {
    const opened = fstatSync(descriptor);
    if (!opened.isFile()
      || (process.platform !== 'win32' && Number(opened.dev) !== Number(stat.dev))
      || Number(opened.ino) !== Number(stat.ino)
      || Number(opened.size) !== Number(stat.size)) {
      unsafe();
    }
    const digest = hashOpenDescriptor(descriptor, opened);
    const final = fstatSync(descriptor);
    // Leaf swap check only (ancestor ancestry was checked before open; O_NOFOLLOW protects POSIX).
    const current = assertRegularFile(path);
    if (Number(final.dev) !== Number(opened.dev) || Number(final.ino) !== Number(opened.ino)
      || Number(final.size) !== Number(opened.size)
      || Number(current.dev) !== Number(opened.dev) || Number(current.ino) !== Number(opened.ino)
      || Number(current.size) !== Number(opened.size)) {
      unsafe();
    }
    return digest;
  } finally {
    closeSync(descriptor);
  }
}
export function resourceFileHashBytes(bytes: Uint8Array): string {
  const fileHash = hashBytes(bytes);
  return hashBytes(new TextEncoder().encode(`f\0\0${fileHash}\n`));
}

export function resourceFileHash(path: string): string {
  const fileHash = hashFile(path);
  return hashBytes(new TextEncoder().encode(`f\0\0${fileHash}\n`));
}

/**
 * Internal helper for DFS tree walkers that already checked root ancestry and dirent type.
 * Returns zero-copy Uint8Array view over a dedicated Buffer.alloc slab plus fstat size.
 */
export function readBoundedFileOpened(
  path: string, maxBytes: number, checkLeafStat = false
): { readonly bytes: Uint8Array; readonly size: number } {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid byte limit');
  const initial = checkLeafStat ? assertRegularFile(path) : null;
  if (initial !== null && Number(initial.size) > maxBytes) throw new RangeError('File is oversized');
  const descriptor = openSync(path, constants.O_RDONLY | NO_FOLLOW);
  try {
    const opened = fstatSync(descriptor);
    const size = Number(opened.size);
    if (!opened.isFile() || size > maxBytes) unsafe();
    if (initial !== null && ((process.platform !== 'win32' && Number(opened.dev) !== Number(initial.dev))
      || Number(opened.ino) !== Number(initial.ino)
      || size !== Number(initial.size))) unsafe();
    const bytes = Buffer.alloc(size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(descriptor, bytes, offset, bytes.length - offset, offset);
      if (!count) unsafe();
      offset += count;
    }
    const final = fstatSync(descriptor);
    if (Number(final.dev) !== Number(opened.dev) || Number(final.ino) !== Number(opened.ino)
      || Number(final.size) !== size) unsafe();
    return { bytes: new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength), size };
  } finally {
    closeSync(descriptor);
  }
}

export function readBoundedFile(path: string, maxBytes: number): Uint8Array {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) throw new RangeError('Invalid byte limit');
  assertNoSymlinkAncestors(path);
  const initial = assertRegularFile(path);
  if (Number(initial.size) > maxBytes) throw new RangeError('File is oversized');
  const descriptor = openSync(path, constants.O_RDONLY | NO_FOLLOW);
  try {
    const opened = fstatSync(descriptor);
    const size = Number(opened.size);
    if (!opened.isFile()
      || (process.platform !== 'win32' && Number(opened.dev) !== Number(initial.dev))
      || Number(opened.ino) !== Number(initial.ino)
      || size !== Number(initial.size) || size > maxBytes) unsafe();
    const bytes = Buffer.alloc(size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(descriptor, bytes, offset, bytes.length - offset, offset);
      if (!count) unsafe();
      offset += count;
    }
    const final = fstatSync(descriptor);
    if (Number(final.dev) !== Number(opened.dev) || Number(final.ino) !== Number(opened.ino)
      || Number(final.size) !== size) unsafe();
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  } finally {
    closeSync(descriptor);
  }
}

export function compareCanonicalPaths(left: string, right: string): number {
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const lp = left.codePointAt(i) as number;
    const rp = right.codePointAt(j) as number;
    if (lp !== rp) return lp - rp;
    i += lp > 0xffff ? 2 : 1;
    j += rp > 0xffff ? 2 : 1;
  }
  return (i < left.length ? 1 : 0) - (j < right.length ? 1 : 0);
}

function hashRecords(records: readonly string[]): string {
  const digest = createHash('sha256');
  for (const record of records) digest.update(record, 'utf8');
  return digest.digest('hex');
}

function collectTree(root: string, sourceMode: boolean): string[] {
  assertNoSymlinkAncestors(root);
  assertRealDirectory(root);
  const records: Array<{ path: string; value: string }> = [];
  const visit = (directory: string): void => {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) => compareCanonicalPaths(left.name, right.name));
    for (const entry of entries) {
      const path = join(directory, entry.name);
      const relativePath = relative(root, path).split('\\').join('/');
      if ((sourceMode ? isIgnoredSource : isIgnoredArtifact)(relativePath)) continue;
      if (IGNORED_TREE_FILES.has(entry.name)) continue;
      const normalized = normalizeRelativePath(relativePath);
      if (entry.isSymbolicLink()) unsafe();
      if (entry.isDirectory()) {
        records.push({ path: normalized, value: `d\0${normalized}\n` });
        visit(path);
      } else if (entry.isFile()) {
        records.push({ path: normalized, value: `f\0${normalized}\0${hashFileOpened(path).hash}\n` });
      } else {
        const stat = lstatSync(path);
        if (stat.isSymbolicLink()) unsafe();
        if (stat.isDirectory()) {
          records.push({ path: normalized, value: `d\0${normalized}\n` });
          visit(path);
        } else if (stat.isFile()) {
          records.push({ path: normalized, value: `f\0${normalized}\0${hashFileOpened(path, true).hash}\n` });
        } else unsafe();
      }
    }
  };
  visit(root);
  return records.sort((left, right) => compareCanonicalPaths(left.path, right.path)).map(({ value }) => value);
}

export function treeHash(root: string): string {
  return hashRecords(collectTree(root, false));
}

export function sourceTreeHash(root: string): string {
  return hashRecords(collectTree(root, true));
}
export interface CompleteTreeHashLimits {
  readonly maxFiles: number; readonly maxDirectories: number; readonly maxBytes: number;
  readonly maxFileBytes: number; readonly maxDepth: number; readonly maxPathBytes: number;
}
export const COMPLETE_TREE_HASH_LIMITS: CompleteTreeHashLimits = Object.freeze({
  maxFiles: 100_000, maxDirectories: 100_000, maxBytes: 256 * 1024 * 1024,
  maxFileBytes: 16 * 1024 * 1024, maxDepth: 32, maxPathBytes: 4096
});
export function completeTreeHash(root: string, limits: CompleteTreeHashLimits = COMPLETE_TREE_HASH_LIMITS): string {
  assertNoSymlinkAncestors(root);
  assertRealDirectory(root);
  let files = 0; let directories = 1; let bytes = 0;
  const records: Array<{ path: string; value: string }> = [{ path: '', value: 'd\0\n' }];
  const visit = (directory: string, depth: number): void => {
    if (depth > limits.maxDepth) unsafe();
    let entries;
    try { entries = readdirSync(directory, { withFileTypes: true }).sort((left, right) => compareCanonicalPaths(left.name, right.name)); }
    catch { unsafe(); }
    for (const entry of entries) {
      const path = join(directory, entry.name);
      const relativePath = normalizeRelativePath(relative(root, path).split('\\').join('/'));
      if (Buffer.byteLength(relativePath, 'utf8') > limits.maxPathBytes) unsafe();
      if (IGNORED_TREE_FILES.has(entry.name)) continue;
      if (entry.isSymbolicLink()) unsafe();
      let isDir = entry.isDirectory();
      let isFile = entry.isFile();
      if (!isDir && !isFile) {
        const stat = lstatSync(path);
        if (stat.isSymbolicLink() || (!stat.isFile() && !stat.isDirectory())) unsafe();
        isDir = stat.isDirectory();
        isFile = stat.isFile();
      }
      if (isDir) {
        if (++directories > limits.maxDirectories) unsafe();
        records.push({ path: relativePath, value: `d\0${relativePath}\n` });
        visit(path, depth + 1);
      } else if (isFile) {
        const { hash, size } = hashFileOpened(path, !entry.isFile());
        if (++files > limits.maxFiles || size > limits.maxFileBytes || bytes > limits.maxBytes - size) unsafe();
        bytes += size;
        records.push({ path: relativePath, value: `f\0${relativePath}\0${hash}\n` });
      } else unsafe();
    }
  };
  visit(root, 0);
  return hashRecords(records.sort((left, right) => compareCanonicalPaths(left.path, right.path)).map(({ value }) => value));
}

