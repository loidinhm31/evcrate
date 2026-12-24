import { resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { canonicalJsonBytes, hashBytes } from '../filesystem/hashing.js';
import { containedPath } from '../filesystem/paths.js';
import { isPlainObject } from '../protocol/json.js';
import { currentNode, isPresent, sameContent, saveChangedFiles } from './publication-file-plan.js';
import { publicationMarkerRecord } from './publication-inventory.js';
import type { PublicationJournal, PublicationRecoveryOutcome, PublicationStateRecord } from './publication-recovery.js';

type Marker = Record<string, unknown>;

function fail(): never { throw new ControlPlaneError('RECOVERY_FAILED'); }
function sameJson(left: unknown, right: unknown): boolean {
  return hashBytes(canonicalJsonBytes(left)) === hashBytes(canonicalJsonBytes(right));
}
function isDone(record: Marker | null): boolean {
  return record === null || record.status === 'complete' || record.status === 'recovered';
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

/**
 * Undoes a publish that replaced nothing: saves the files that changed and returns true. Without proof that
 * nothing was replaced, every file must have its old content. A promoting marker of this publish is no proof.
 */
export function undoneBeforeFirstFile(journal: PublicationJournal, marker: Marker | null, workspacePresent: boolean): boolean {
  if (journal.schema_version < 2 || journal.workspace_device === null || journal.status === 'committed'
    || journal.operations.some(({ promoted, backup }) => promoted || (workspacePresent && backup !== null
      && isPresent(containedPath(journal.workspace_root, backup))))) return false;
  const isPrevious = isPreviousMarker(journal, marker);
  const isKnown = journalRecords(journal).every(([phase]) => publicationMarkerRecord(marker, phase) !== null)
    || journal.operations.every(({ before }) => !before.present);
  if (journal.status === 'staged' || (isPrevious && isKnown)) {
    saveChangedFiles(journal);
    return true;
  }
  return (isPrevious || isPromotingMarker(journal, marker)) && journal.operations.every((operation) =>
    sameContent(currentNode(journal, operation), operation.before));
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
