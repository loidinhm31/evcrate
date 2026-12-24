import { accessSync, constants, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { assertNoSymlinkAncestors, containedPath } from '../filesystem/paths.js';
import {
  MAX_PUBLICATION_FILE_BYTES, publicationNode, publicationSnapshot, type PublicationNodeSnapshot
} from './publication-inventory.js';
import type { PublicationJournal, PublicationJournalOperation } from './publication-recovery.js';
import { copyAside, isSaved, setAsideFolder } from './publication-set-aside.js';

/** How often recovery looks at a file that another program keeps changing before it gives up. */
export const MAX_FILE_ATTEMPTS = 3;

function fail(): never { throw new ControlPlaneError('RECOVERY_FAILED'); }
export function sameNode(left: PublicationNodeSnapshot, right: PublicationNodeSnapshot): boolean {
  return (['present', 'kind', 'device', 'inode', 'size', 'hash'] as const).every((key) => left[key] === right[key]);
}
export function sameContent(left: PublicationNodeSnapshot, right: PublicationNodeSnapshot): boolean {
  return left.present === right.present && left.kind === right.kind && left.hash === right.hash;
}

/** Journals of older formats, and folders, keep the strict rules: a file must be the old or the published one. */
export function keepsPersonFiles(journal: PublicationJournal, operation: PublicationJournalOperation): boolean {
  return journal.schema_version >= 2 && journal.workspace_device !== null && operation.kind === 'file';
}

/** What is too large or not readable can be neither compared nor copied, which is no internal error. */
function readable<T>(read: () => T): T {
  try { return read(); } catch (error) {
    if (error instanceof ControlPlaneError) throw error;
    return fail();
  }
}
export function fileNode(path: string): PublicationNodeSnapshot {
  const node = readable(() => publicationNode(path));
  return node.present && node.kind !== 'file' ? fail() : node;
}
/** What is at the destination of an operation now. */
export function currentNode(
  journal: PublicationJournal, operation: PublicationJournalOperation
): PublicationNodeSnapshot {
  const path = join(resolve(journal.destination_root), operation.destination);
  return operation.kind === 'file' ? fileNode(path)
    : readable(() => publicationSnapshot(path, operation.target === 'advisor-controller'));
}
export function isPresent(path: string): boolean {
  return readable(() => lstatSync(path, { throwIfNoEntry: false })) !== undefined;
}
function isFolder(path: string): boolean {
  return readable(() => lstatSync(path, { throwIfNoEntry: false }))?.isDirectory() === true;
}

/**
 * What recovery does with one file. `restore`: evcrate's file goes and the old one comes back. `remove`: evcrate
 * created it. `set-aside`: evcrate's content, but nothing proves who made the file. `finish`: the publish was
 * committed. `keep`: the person's file or gap stays, with `save` for a copy of it.
 */
interface FilePlan {
  readonly step: 'restore' | 'remove' | 'set-aside' | 'finish' | 'keep';
  readonly save: boolean; readonly current: PublicationNodeSnapshot; readonly hasBackup: boolean;
}

/** Decides for one file and changes nothing. Fails when an old version is lost or was changed. */
export function planFile(journal: PublicationJournal, operation: PublicationJournalOperation, index: number): FilePlan {
  const workspace = resolve(journal.workspace_root);
  const { before, promoted, intended, intendedHash } = operation;
  const current = fileNode(containedPath(journal.destination_root, operation.destination));
  const backup = operation.backup === null ? null : containedPath(workspace, operation.backup);
  const hasBackup = backup !== null && isPresent(backup);
  const plan = (step: FilePlan['step'], save = false): FilePlan => ({ step, save, current, hasBackup });
  const mutates = operation.action !== 'noop' && operation.action !== 'preserve';
  // A file that was saved again with the published content is no change here.
  const isFinished = !current.present || current.hash === (mutates ? intendedHash : before.hash);
  if (journal.status === 'committed' && isFinished) return plan('finish');
  if (hasBackup && !sameNode(fileNode(backup), before)) fail();
  if (journal.status === 'committed') return plan('keep', true);
  if (hasBackup && !current.present) return plan('restore');
  if (!hasBackup && sameContent(current, before)) return plan('keep');
  if (!mutates) return plan('keep', current.present);

  const stage = join(workspace, 'stage');
  const isStaged = isFolder(stage) && isPresent(join(stage, String(index)));
  const isPublished = !isStaged && current.present
    && (promoted && intended !== null ? sameNode(current, intended) : current.hash === intendedHash);
  if (isPublished && (hasBackup || !before.present)) {
    // Older engines recorded a file after they replaced it. Only a missing staged file shows that they did.
    if (!promoted && (journal.status !== 'promoting' || !isFolder(stage))) fail();
    if (hasBackup) return plan('restore');
    return plan(promoted ? 'remove' : 'set-aside');
  }
  if (before.present && !hasBackup) {
    const isReplaced = promoted ? !isStaged : !isFolder(join(workspace, 'progress'));
    const isOldSaved = (): boolean =>
      isSaved(setAsideFolder(journal), 'before-publish', operation.destination, before.hash ?? fail());
    if (isReplaced && !isOldSaved()) fail();
  }
  return plan('keep', current.present);
}

/** False for what stays no file that recovery can copy, however often it looks. A missing file can come back. */
function isCopyable(path: string): boolean {
  try {
    assertNoSymlinkAncestors(path);
    const found = lstatSync(path);
    if (!found.isFile() || found.size > MAX_PUBLICATION_FILE_BYTES) return false;
    accessSync(path, constants.R_OK);
    return true;
  } catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT'; }
}

/** True when a file is there that is not the old one. Fails when another program does not stop changing it. */
function isChangedFile(journal: PublicationJournal, operation: PublicationJournalOperation, attempts: number): boolean {
  let current: PublicationNodeSnapshot;
  try { current = currentNode(journal, operation); } catch {
    if (!isCopyable(join(resolve(journal.destination_root), operation.destination))) return false;
    return attempts > 1 ? isChangedFile(journal, operation, attempts - 1) : fail();
  }
  return current.present && !sameContent(current, operation.before);
}

function saveFiles(journal: PublicationJournal, operations: readonly PublicationJournalOperation[]): void {
  for (const { destination } of operations) {
    copyAside(setAsideFolder(journal), 'at-recovery', destination, join(resolve(journal.destination_root), destination));
  }
}

/** Copies every file that is not the old one. Refuses what cannot be copied before it copies any. */
export function saveChangedFiles(journal: PublicationJournal): void {
  saveFiles(journal, journal.operations.filter((operation) => {
    const current = currentNode(journal, operation);
    if (!current.present || sameContent(current, operation.before)) return false;
    return operation.kind === 'file' || fail();
  }));
}

/**
 * The same when only the clean-up is left. What cannot be copied does not stop it, because no publish
 * replaces that. A file that only changes while it is read is not passed over.
 */
export function saveFilesBeforeCleanup(journal: PublicationJournal): void {
  saveFiles(journal, journal.operations.filter((operation) =>
    operation.kind === 'file' && isChangedFile(journal, operation, MAX_FILE_ATTEMPTS)));
}
