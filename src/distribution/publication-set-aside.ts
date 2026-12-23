import {
  closeSync, constants, fchmodSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, renameSync, unlinkSync, writeSync
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { shouldSync, syncDirectory } from '../filesystem/atomic.js';
import { hashBytes, readBoundedFile } from '../filesystem/hashing.js';
import {
  assertNoSymlinkAncestors, assertRealDirectory, assertRegularFile, containedPath
} from '../filesystem/paths.js';
import { MAX_PUBLICATION_FILE_BYTES } from './publication-inventory.js';
import type { PublicationJournal } from './publication-recovery.js';

const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;
const LINK_UNSUPPORTED = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS']);
const PARTIAL_NAME = '.partial';
const MAX_VERSIONS = 100;

/** `at-recovery` holds what was in place when recovery ran, `before-publish` an old version it could not put back. */
export type SetAsideArea = 'at-recovery' | 'before-publish';

function fail(): never { throw new ControlPlaneError('RECOVERY_FAILED'); }
function guarded<T>(task: () => T): T {
  try { return task(); } catch (error) {
    if (error instanceof ControlPlaneError) throw error;
    return fail();
  }
}
function exists(path: string): boolean {
  return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
}
function hashOf(path: string): string {
  return hashBytes(readBoundedFile(path, MAX_PUBLICATION_FILE_BYTES));
}

/** The folder for files that recovery keeps for the person. It is on the volume of the publish workspace. */
export function setAsideFolder(
  journal: Pick<PublicationJournal, 'scope' | 'destination_root' | 'durable_state_root' | 'release_id'>
): string {
  return journal.scope === 'project'
    ? join(resolve(journal.destination_root), `.evcrate-recovered-${journal.release_id}`)
    : join(resolve(journal.durable_state_root), `recovered-${journal.release_id}`);
}

/** Opens or creates a folder. A link on the way to it would lead to a folder that is not evcrate's. */
function openFolder(path: string): void {
  assertNoSymlinkAncestors(path);
  if (!exists(path)) {
    mkdirSync(path, { mode: 0o700 });
    syncDirectory(dirname(path));
  }
  assertRealDirectory(path);
}

/** Removes what a killed copy left. The publish lock guarantees that no other copy is running. */
function removePartial(folder: string): void {
  const partial = join(folder, PARTIAL_NAME);
  if (!exists(partial)) return;
  assertRegularFile(partial);
  unlinkSync(partial);
}

/** Removes the leftover of a killed copy, if there is a folder. Creates nothing. */
export function clearPartialCopy(folder: string): void {
  guarded(() => {
    assertNoSymlinkAncestors(folder);
    if (!exists(folder)) return;
    assertRealDirectory(folder);
    removePartial(folder);
  });
}

function createParents(folder: string, target: string): void {
  let current = folder;
  for (const part of relative(folder, dirname(target)).split(sep)) {
    current = join(current, part);
    openFolder(current);
  }
}

/** Finds the file that already holds this content, or else the first free name. */
function findVersion(
  folder: string, area: SetAsideArea, path: string, hash: string
): { readonly target: string; readonly saved: boolean } {
  for (let version = 0; version < MAX_VERSIONS; version += 1) {
    const target = containedPath(folder, `${area}/${path}${version === 0 ? '' : `.${version}`}`);
    if (!exists(target)) return { target, saved: false };
    assertRegularFile(target);
    if (hashOf(target) === hash) return { target, saved: true };
  }
  return fail();
}

function holds(path: string, hash: string): boolean {
  try { return hashOf(path) === hash; } catch { return false; }
}
function sameFile(left: string, right: string): boolean {
  const [first, second] = [left, right].map((path) => lstatSync(path, { throwIfNoEntry: false }));
  return first !== undefined && second !== undefined && first.ino === second.ino && first.dev === second.dev;
}

/** Takes a wrong file back out of the folder, unless that could remove or replace the only copy of a file. */
function takeBack(source: string, target: string): void {
  if (!exists(source)) renameSync(target, source);
  else if (sameFile(source, target)) unlinkSync(target);
}

function keepOnly(source: string, target: string, hash: string): void {
  if (holds(target, hash)) return;
  takeBack(source, target);
  fail();
}

/**
 * Gives a complete file its final name without ever replacing another file. The person can change the
 * source at any time, so its content is checked before it gets the name and again under that name.
 */
function place(source: string, target: string, hash: string): void {
  if (hashOf(source) !== hash) fail();
  let linked = true;
  try {
    linkSync(source, target);
  } catch (error) {
    if (!LINK_UNSUPPORTED.has((error as NodeJS.ErrnoException).code ?? '') || exists(target)) fail();
    // Linking a folder fails with the same code, and only the checked file may leave its place.
    if (hashOf(source) !== hash) fail();
    renameSync(source, target);
    linked = false;
  }
  keepOnly(source, target, hash);
  syncDirectory(dirname(target));
  // The sync takes long enough for another change.
  keepOnly(source, target, hash);
  if (!linked) return;
  // A file that was put at the source after the link is not the one that was saved.
  if (!sameFile(source, target)) fail();
  unlinkSync(source);
}

/**
 * Moves a file into the folder and returns its path there. Content that is already saved is not saved again.
 * With `expected`, only a file with that hash is moved.
 */
export function moveAside(
  folder: string, area: SetAsideArea, path: string, source: string, expected?: string
): string {
  return guarded(() => {
    assertRegularFile(source);
    const hash = hashOf(source);
    if (expected !== undefined && hash !== expected) fail();
    openFolder(folder);
    removePartial(folder);
    const { target, saved } = findVersion(folder, area, path, hash);
    if (saved) {
      if (hashOf(target) !== hash || hashOf(source) !== hash) fail();
      unlinkSync(source);
    } else {
      createParents(folder, target);
      place(source, target, hash);
    }
    syncDirectory(dirname(source));
    return target;
  });
}

function writePartial(folder: string, bytes: Uint8Array, mode: number): string {
  const partial = join(folder, PARTIAL_NAME);
  const descriptor = openSync(partial, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | NO_FOLLOW, 0o600);
  try {
    let offset = 0;
    while (offset < bytes.byteLength) offset += writeSync(descriptor, bytes, offset, bytes.byteLength - offset);
    fchmodSync(descriptor, mode);
    if (shouldSync()) fsyncSync(descriptor);
  } finally { closeSync(descriptor); }
  return partial;
}

/** Copies a file into the folder and returns its path there. Only a complete copy gets its final name. */
export function copyAside(folder: string, area: SetAsideArea, path: string, source: string): string {
  return guarded(() => {
    const mode = Number(assertRegularFile(source).mode) & 0o777;
    const bytes = readBoundedFile(source, MAX_PUBLICATION_FILE_BYTES);
    const hash = hashBytes(bytes);
    openFolder(folder);
    removePartial(folder);
    const { target, saved } = findVersion(folder, area, path, hash);
    if (saved) return target;
    createParents(folder, target);
    const partial = writePartial(folder, bytes, mode);
    if (hashOf(source) !== hash) fail();
    place(partial, target, hash);
    return target;
  });
}
