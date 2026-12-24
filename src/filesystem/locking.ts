import { constants, closeSync, existsSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { parseJsonDocument } from '../protocol/json.js';
import { assertNoSymlinkAncestors, assertRealDirectory, assertRegularFile } from './paths.js';
import { canonicalJsonBytes, readBoundedFile } from './hashing.js';
import { MAX_PUBLICATION_STATE_BYTES } from '../protocol/publication-payloads.js';
import { writeAtomicFile } from './atomic.js';

const NEW_FILE = constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0);
export const PUBLISH_LOCK_NAME = 'publish.lock';
export const RELEASE_MARKER_NAME = 'release-marker.json';
const MAX_MARKER_BYTES = MAX_PUBLICATION_STATE_BYTES;
const EMPTY_LOCK_STALE_MS = 60_000;
const LINK_UNSUPPORTED = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS']);

type LockMetadata = { pid: number; startedAt: number; token: string; processStart: string | null };
type LockState = LockMetadata & { dev: number; ino: number };
/** `token` is null for an empty lock, whose owner died before writing it. */
type StaleLock = { dev: number; ino: number; token: string | null };

function fail(code: 'PATH_UNSAFE' | 'PUBLICATION_FAILED'): never {
  throw new ControlPlaneError(code);
}

function secureStateDirectory(path: string): string {
  const root = resolve(path);
  assertNoSymlinkAncestors(root);
  if (!existsSync(root)) {
    mkdirSync(root, { recursive: true });
  }
  assertRealDirectory(root);
  return root;
}

function processStartToken(pid: number): string | null {
  if (process.platform !== 'linux') return null;
  try {
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const end = stat.lastIndexOf(')');
    return end < 0 ? null : (stat.slice(end + 2).trim().split(/\s+/u)[19] ?? null);
  } catch { return null; }
}

function processAlive(metadata: LockMetadata): boolean {
  if (!Number.isSafeInteger(metadata.pid) || metadata.pid <= 0) return true;
  try { process.kill(metadata.pid, 0); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
    return true;
  }
  if (process.platform === 'linux' && metadata.processStart === null) return true;
  const current = processStartToken(metadata.pid);
  return current === null || current === metadata.processStart;
}

function readLockMetadata(path: string): LockState | false {
  try {
    const initial = assertRegularFile(path);
    const value = parseJsonDocument(readBoundedFile(path, 4096));
    if (value === null || Array.isArray(value) || typeof value !== 'object') return false;
    const record = value as Record<string, unknown>;
    if (!Number.isSafeInteger(record.pid) || !Number.isSafeInteger(record.startedAt) || typeof record.token !== 'string'
      || !/^[a-f0-9]{32}$/u.test(record.token)
      || (record.processStart !== undefined && record.processStart !== null && typeof record.processStart !== 'string')) return false;
    const final = assertRegularFile(path);
    if (Number(initial.dev) !== Number(final.dev) || Number(initial.ino) !== Number(final.ino)
      || Number(initial.size) !== Number(final.size)) return false;
    return {
      pid: record.pid as number, startedAt: record.startedAt as number, token: record.token,
      processStart: record.processStart === undefined ? null : record.processStart as string | null,
      dev: Number(final.dev), ino: Number(final.ino)
    };
  } catch { return false; }
}

function readEmptyLock(path: string): (StaleLock & { mtimeMs: number }) | false {
  try {
    const stat = assertRegularFile(path);
    return stat.size === 0 && { dev: Number(stat.dev), ino: Number(stat.ino), token: null, mtimeMs: stat.mtimeMs };
  } catch { return false; }
}

function readStaleLock(path: string): StaleLock | false {
  const owner = readLockMetadata(path);
  if (owner !== false) return !processAlive(owner) && owner;
  const empty = readEmptyLock(path);
  return empty !== false && Number.isFinite(empty.mtimeMs) && Date.now() - empty.mtimeMs > EMPTY_LOCK_STALE_MS && empty;
}

function quarantineStaleLock(path: string, current: StaleLock): void {
  const quarantine = join(dirname(path), `.${basename(path)}.stale-${randomBytes(16).toString('hex')}`);
  try { renameSync(path, quarantine); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    fail('PUBLICATION_FAILED');
  }
  const moved = current.token === null ? readEmptyLock(quarantine) : readLockMetadata(quarantine);
  if (moved === false || moved.token !== current.token || moved.dev !== current.dev || moved.ino !== current.ino) {
    // Another process took the lock meanwhile: put it back, never over a newer one.
    try { linkSync(quarantine, path); unlinkSync(quarantine); } catch { /* preserve it for manual recovery */ }
    fail('PUBLICATION_FAILED');
  }
  try { unlinkSync(quarantine); } catch { fail('PUBLICATION_FAILED'); }
}

function writeAndClose(descriptor: number, bytes: Uint8Array): void {
  try {
    writeFileSync(descriptor, bytes);
    fsyncSync(descriptor);
  } finally { closeSync(descriptor); }
}

/** Links a complete file to the lock name, so a kill never leaves a partial lock. Returns false when a lock exists. */
function createLock(path: string, metadata: Uint8Array): boolean {
  const temporary = join(dirname(path), `.${basename(path)}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`);
  let descriptor: number;
  // An entry already at this name is neither a lock nor ours to delete, so this stays outside the block below.
  try { descriptor = openSync(temporary, NEW_FILE, 0o666); } catch { return fail('PUBLICATION_FAILED'); }
  try {
    writeAndClose(descriptor, metadata);
    try { linkSync(temporary, path); } catch (error) {
      if (!LINK_UNSUPPORTED.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      writeAndClose(openSync(path, NEW_FILE, 0o666), metadata);
    }
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
    return fail('PUBLICATION_FAILED');
  } finally {
    try { unlinkSync(temporary); } catch { /* nothing reads a leftover temporary file */ }
  }
}

function acquireLock(stateRoot: string, name: string): () => void {
  const root = secureStateDirectory(stateRoot);
  const path = join(root, name);
  assertNoSymlinkAncestors(path);
  const token = randomBytes(16).toString('hex');
  const metadata = canonicalJsonBytes({
    pid: process.pid, startedAt: Date.now(), token, processStart: processStartToken(process.pid)
  });
  let created = createLock(path, metadata);
  if (!created) {
    const stale = readStaleLock(path);
    if (stale === false) fail('PUBLICATION_FAILED');
    quarantineStaleLock(path, stale);
    created = createLock(path, metadata);
  }
  if (!created) fail('PUBLICATION_FAILED');
  const acquired = readLockMetadata(path);
  if (acquired === false || acquired.token !== token) fail('PUBLICATION_FAILED');
  const identity = { dev: acquired.dev, ino: acquired.ino };
  return () => {
    try {
      const current = readLockMetadata(path);
      if (current !== false && current.token === token && current.dev === identity.dev && current.ino === identity.ino) unlinkSync(path);
    } catch { /* preserve an uncertain lock for manual recovery */ }
  };
}

export function withLock<T>(stateRoot: string, name: string, callback: () => T): T {
  const release = acquireLock(stateRoot, name);
  try { return callback(); } finally { release(); }
}

export function withPublishLock<T>(stateRoot: string, callback: () => T): T {
  return withLock(stateRoot, PUBLISH_LOCK_NAME, callback);
}


function markerPath(stateRoot: string): string {
  const root = secureStateDirectory(stateRoot);
  return join(root, RELEASE_MARKER_NAME);
}

export function readReleaseMarker(stateRoot: string): Record<string, unknown> {
  const path = markerPath(stateRoot);
  try {
    const value = parseJsonDocument(readBoundedFile(path, MAX_MARKER_BYTES));
    if (value === null || Array.isArray(value) || typeof value !== 'object') fail('PUBLICATION_FAILED');
    const marker = value as Record<string, unknown>;
    if (marker.schema_version !== 1 && marker.schema_version !== 2 && marker.schema_version !== 3) fail('PUBLICATION_FAILED');
    return marker;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { schema_version: 1, status: 'none', roots: {}, managed_paths: {} };
    }
    if (error instanceof ControlPlaneError) throw error;
    fail('PUBLICATION_FAILED');
  }
}

export function writeReleaseMarker(stateRoot: string, marker: Record<string, unknown>): void {
  if (marker.schema_version !== 1 && marker.schema_version !== 2 && marker.schema_version !== 3) fail('PUBLICATION_FAILED');
  const bytes = canonicalJsonBytes(marker);
  if (bytes.byteLength > MAX_MARKER_BYTES) fail('PUBLICATION_FAILED');
  const path = markerPath(stateRoot);
  writeAtomicFile(path, bytes);
}
