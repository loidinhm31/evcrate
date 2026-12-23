import { lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { removePath } from '../filesystem/atomic.js';
import { canonicalJsonBytes, hashBytes } from '../filesystem/hashing.js';
import { containedPath } from '../filesystem/paths.js';
import { isPlainObject } from '../protocol/json.js';
import {
  publicationMarkerRecord, publicationNode, publicationSnapshot, type PublicationNodeSnapshot
} from './publication-inventory.js';
import type {
  PublicationJournal, PublicationJournalOperation, PublicationRecoveryOutcome, PublicationStateRecord
} from './publication-recovery.js';
import { moveAside, setAsideFolder } from './publication-set-aside.js';

type Marker = Record<string, unknown>;

function fail(): never { throw new ControlPlaneError('RECOVERY_FAILED'); }
function sameJson(left: unknown, right: unknown): boolean {
  return hashBytes(canonicalJsonBytes(left)) === hashBytes(canonicalJsonBytes(right));
}
export function sameNode(left: PublicationNodeSnapshot, right: PublicationNodeSnapshot): boolean {
  const keys = ['present', 'kind', 'device', 'inode', 'size', 'hash'] as const;
  return keys.every((key) => left[key] === right[key]);
}
export function sameContent(left: PublicationNodeSnapshot, right: PublicationNodeSnapshot): boolean {
  return left.present === right.present && left.kind === right.kind && left.hash === right.hash;
}
function operationSnapshot(operation: PublicationJournalOperation, path: string): PublicationNodeSnapshot {
  return publicationSnapshot(path, operation.target === 'advisor-controller');
}
function isDone(record: Marker | null): boolean {
  return record === null || record.status === 'complete' || record.status === 'recovered';
}

/** Removes a published file, but only when nobody changed it since `expected` was read. */
export function removeUnchanged(path: string, expected: PublicationNodeSnapshot, controller: boolean): void {
  if (!sameNode(publicationSnapshot(path, controller), expected)) fail();
  removePath(path);
}

/**
 * Older engines replaced a file before they recorded it, so a kill in between left evcrate's file
 * without a record. A missing staged file shows that the replacement ran. With the old version in the
 * backups the file is removed. Without an old version nothing proves who made it, so it is kept aside.
 */
export function clearUnrecordedFile(
  journal: PublicationJournal, operation: PublicationJournalOperation, index: number,
  destination: string, current: PublicationNodeSnapshot
): void {
  const workspace = resolve(journal.workspace_root);
  if (journal.schema_version < 2 || journal.status !== 'promoting' || journal.workspace_device === null) fail();
  if (operation.kind !== 'file' || current.kind !== 'file'
    || operation.intendedHash === null || current.hash !== operation.intendedHash) fail();
  if (lstatSync(join(workspace, 'stage'), { throwIfNoEntry: false })?.isDirectory() !== true) fail();
  if (lstatSync(join(workspace, 'stage', String(index)), { throwIfNoEntry: false }) !== undefined) fail();
  if (operation.before.present) {
    if (operation.backup === null) fail();
    if (!sameNode(publicationSnapshot(containedPath(workspace, operation.backup)), operation.before)) fail();
    removeUnchanged(destination, current, false);
    return;
  }
  if (!sameNode(publicationSnapshot(destination), current)) fail();
  moveAside(setAsideFolder(journal), 'at-recovery', operation.destination, destination, operation.intendedHash);
}

/** The marker that recovery writes last is the proof that every file is restored and only clean-up is left. */
export function onlyCleanupLeft(journal: PublicationJournal, marker: Marker | null, recovered: Marker): boolean {
  return journal.schema_version >= 2 && journal.workspace_device !== null && journal.status !== 'committed'
    && marker !== null && sameJson(marker, recovered)
    && [publicationMarkerRecord(marker, 'shared'), publicationMarkerRecord(marker, 'harness')].every(isDone);
}

function journalRecords(journal: PublicationJournal): ReadonlyArray<readonly ['shared' | 'harness', PublicationStateRecord]> {
  return Object.entries(journal.records ?? {})
    .flatMap(([phase, record]) => record === null ? [] : [[phase as 'shared' | 'harness', record] as const]);
}

/** True for the marker from before this publish, which an undo puts back first. */
export function isPreviousMarker(journal: PublicationJournal, marker: Marker | null): boolean {
  const records = journalRecords(journal);
  if (journal.schema_version < 2 || records.length === 0) return false;
  // A version 1 marker is migrated before a publish, except the one that says nothing was published.
  const empty = marker === null || (marker.schema_version === 1 && marker.status === 'none');
  if (!empty) {
    if ((marker.schema_version !== 2 && marker.schema_version !== 3) || marker.scope !== journal.scope) return false;
    for (const phase of ['shared', 'harness'] as const) {
      const record = publicationMarkerRecord(marker, phase);
      if (record !== null && (!isDone(record) || record.release_id === journal.release_id
        || record.destination_root !== resolve(journal.destination_root)
        || record.durable_state_root !== resolve(journal.durable_state_root)
        || record.project_identity !== journal.project_identity)) return false;
    }
  }
  return records.every(([phase, record]) =>
    sameJson(publicationMarkerRecord(marker, phase)?.managed_paths ?? {}, record.previous_managed_paths));
}

/** True while the marker still announces this publish. */
export function isPromotingMarker(journal: PublicationJournal, marker: Marker | null): boolean {
  const records = journalRecords(journal);
  return records.length > 0 && records.every(([phase]) => {
    const record = publicationMarkerRecord(marker, phase);
    return record?.status === 'promoting' && record.release_id === journal.release_id;
  });
}

/** True when nothing is recorded, nothing is in the backups and every destination has its old content. */
export function nothingReplaced(journal: PublicationJournal, workspacePresent: boolean): boolean {
  if (journal.schema_version < 2 || journal.workspace_device === null || journal.status === 'committed'
    || journal.operations.some((operation) => operation.promoted)) return false;
  return journal.operations.every((operation) => {
    if (workspacePresent && operation.backup !== null
      && publicationNode(containedPath(journal.workspace_root, operation.backup)).present) return false;
    const current = operationSnapshot(operation, containedPath(journal.destination_root, operation.destination));
    return sameContent(current, operation.before);
  });
}

/**
 * An older engine that undid a publish removed its journal before it put the marker back. Returns the
 * marker without that announcement, or null when no record is `promoting`. Other records stay as they are.
 */
export function clearPromotingMarker(marker: Marker | null): {
  readonly marker: Marker; readonly workspaceRoot: string; readonly outcome: PublicationRecoveryOutcome;
} | null {
  if (marker === null || !isPlainObject(marker.records)) return null;
  const changed = (['shared', 'harness'] as const).flatMap((phase) => {
    const record = publicationMarkerRecord(marker, phase);
    return record?.status === 'promoting' ? [record as unknown as PublicationStateRecord] : [];
  });
  const [first] = changed;
  if (first === undefined) return null;
  if (changed.some((record) => record.release_id !== first.release_id)) fail();
  const cleared = changed.map((record) => [record.phase, {
    ...record, status: 'recovered', managed_paths: record.previous_managed_paths, retained_release_id: null
  }]);
  return {
    marker: { ...marker, records: { ...marker.records, ...Object.fromEntries(cleared) } },
    workspaceRoot: first.workspace_root,
    outcome: {
      action: 'rolled-back', releaseId: first.release_id,
      selectedTargets: changed.flatMap((record) => record.selected_targets),
      bindingOrder: changed.flatMap((record) => record.binding_order)
    }
  };
}
