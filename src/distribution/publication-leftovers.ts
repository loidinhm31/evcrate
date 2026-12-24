import { lstatSync, readdirSync, rmdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { syncDirectory } from '../filesystem/atomic.js';
import { assertNoSymlinkAncestors } from '../filesystem/paths.js';
import type { PublicationScope } from '../protocol/publication-payloads.js';
import { publicationMarkerRecord } from './publication-inventory.js';

type Marker = Record<string, unknown>;

/** The exact names that a publish gives its workspace. A person's folder with a similar name never matches. */
const WORKSPACE_NAMES: Readonly<Record<PublicationScope, RegExp>> = {
  home: /^release-[a-f0-9]{32}$/u,
  project: /^\.evcrate-publish-[a-f0-9]{32}$/u
};
/** What a publish makes in its workspace before it writes the journal. */
const EARLY_FOLDERS: ReadonlySet<string> = new Set(['stage', 'progress']);

function isRealDirectory(path: string): boolean {
  return lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
}

/** Every workspace name the marker mentions: of its own publish and of the release it keeps. */
function namedWorkspaces(marker: Marker | null): ReadonlySet<unknown> {
  const records = [marker, publicationMarkerRecord(marker, 'shared'), publicationMarkerRecord(marker, 'harness')];
  return new Set(records.flatMap((record) => record === null ? [] : [
    record.workspace_name, record.transaction_dir,
    ...[record.release_id, record.retained_release_id].flatMap((id) => [`release-${id}`, `.evcrate-publish-${id}`])
  ]));
}

/** Removes the folder if it holds at most the empty `stage/` and `progress/`. `rmdir` never removes content. */
function removeEmptyWorkspace(root: string): boolean {
  if (!isRealDirectory(root)) return false;
  const names = readdirSync(root);
  const isEmpty = (name: string): boolean => EARLY_FOLDERS.has(name)
    && isRealDirectory(join(root, name)) && readdirSync(join(root, name)).length === 0;
  if (!names.every(isEmpty)) return false;
  for (const name of names) rmdirSync(join(root, name));
  rmdirSync(root);
  return true;
}

/**
 * A publish that is killed before it writes its journal leaves an empty workspace in `parent` that no
 * record mentions. The caller holds the publish lock and makes sure that no journal exists. Such a
 * folder does no harm, so one that cannot be read or removed is left and never fails the command.
 */
export function removeEmptyWorkspaces(parent: string, scope: PublicationScope, marker: Marker | null): void {
  const root = resolve(parent);
  const attempt = <T>(task: () => T, otherwise: T): T => {
    try { return task(); } catch { return otherwise; }
  };
  const candidates = attempt(() => {
    assertNoSymlinkAncestors(root);
    const named = namedWorkspaces(marker);
    return readdirSync(root).filter((name) => WORKSPACE_NAMES[scope].test(name) && !named.has(name));
  }, []);
  const removed = candidates.filter((name) => attempt(() => removeEmptyWorkspace(join(root, name)), false));
  if (removed.length > 0) attempt(() => syncDirectory(root), undefined);
}
