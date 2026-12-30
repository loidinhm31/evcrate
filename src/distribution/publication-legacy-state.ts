import { lstatSync, readFileSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { assertNoSymlinkAncestors, containedPath, isContained, normalizeRelativePath } from '../filesystem/paths.js';
import { isPlainObject, parseJsonDocument } from '../protocol/json.js';
import {
  MAX_PUBLICATION_STATE_BYTES, PUBLICATION_TARGET_BINDINGS,
  publicationFlatOwnership, publicationStateBindings, publicationStateDestination,
  publicationStateLayout, publicationStateOwnership, publicationStateTarget, publicationStateTargets,
  type PublicationScope, type PublicationStateOwnership
} from '../protocol/publication-payloads.js';
import { PERSISTED_TARGETS, type PersistedTarget } from '../protocol/validation.js';
import { hashFile } from '../filesystem/hashing.js';
import { MAX_PUBLICATION_FILE_BYTES, publicationMarkerRecord } from './publication-inventory.js';
import {
  INTENT_FILE_NAME, isExcludedManagedPath, type LegacyOwnershipMap, type OwnershipRecord
} from './publication-state.js';

export const PUBLICATION_JOURNAL_NAME = 'publication-journal.json';
export const LEGACY_CLEANUP_FILE = '.legacy-cleanup.json';
const RELEASE_MARKER_NAME = 'release-marker.json';
const HASH_PATTERN = /^[a-f0-9]{64}$/u;
const RELEASE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;
const HOME_WORKSPACE_NAME = /^release-[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;
const PROJECT_WORKSPACE_NAME = /^\.evcrate-publish-[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;

function isValidWorkspaceName(name: string, scope: PublicationScope): boolean {
  return scope === 'project' ? PROJECT_WORKSPACE_NAME.test(name) : HOME_WORKSPACE_NAME.test(name);
}

function validateWorkspaceCandidate(
  expectedBase: string,
  candidate: string,
  scope: PublicationScope
): string | null {
  const base = resolve(expectedBase);
  const resolved = resolve(candidate);
  if (!isContained(base, resolved)) return null;
  const rel = relative(base, resolved).replaceAll('\\', '/');
  if (!isValidWorkspaceName(rel, scope)) return null;
  return resolved;
}

/**
 * Cleanup is not an active binding: only Antigravity's recorded Gemini
 * predecessor files are eligible, and only at their exact historical paths.
 */
export function retiredBindingCleanupDestination(
  target: string, binding: string, path: string, scope: PublicationScope,
  selectedTargets: readonly string[], previous: Readonly<Record<string, unknown>>
): string | null {
  if (target !== 'gemini' || !selectedTargets.includes('antigravity')
    || !publicationStateBindings('gemini', scope, 'predecessor').includes(binding)) return null;
  const bindings = previous.gemini;
  if (!isPlainObject(bindings)) return null;
  const paths = bindings[binding];
  if (!Array.isArray(paths) || !paths.includes(path)) return null;
  return publicationStateDestination(binding, path, scope);
}

function fail(code: 'PATH_UNSAFE' | 'PUBLICATION_FAILED' | 'RECOVERY_FAILED'): never {
  throw new ControlPlaneError(code);
}

function safeUnlink(path: string): boolean {
  try {
    const stat = lstatSync(path);
    if (stat.isDirectory()) return false;
    unlinkSync(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

/**
 * Iterative symlink-safe recursive directory removal with NO 10k-node cap.
 * Refuses symlink root; unlinks symlink children without following them.
 */
export function removeLegacyWorkspaceTree(rootPath: string, expectedBase?: string, scope?: PublicationScope): boolean {
  const root = resolve(rootPath);
  if (expectedBase !== undefined && scope !== undefined) {
    if (validateWorkspaceCandidate(expectedBase, root, scope) === null) fail('PATH_UNSAFE');
  }
  assertNoSymlinkAncestors(root);
  let rootStat: ReturnType<typeof lstatSync>;
  try { rootStat = lstatSync(root); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return false;
  const stack: Array<{ dir: string; expanded: boolean }> = [{ dir: root, expanded: false }];
  while (stack.length > 0) {
    const frame = stack.pop()!;
    if (frame.expanded) {
      try { rmdirSync(frame.dir); } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      continue;
    }
    stack.push({ dir: frame.dir, expanded: true });
    let entries;
    try { entries = readdirSync(frame.dir, { withFileTypes: true }); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
    for (const entry of entries) {
      const full = join(frame.dir, entry.name);
      if (entry.isSymbolicLink() || entry.isFile()) {
        safeUnlink(full);
      } else if (entry.isDirectory()) {
        stack.push({ dir: full, expanded: false });
      } else {
        safeUnlink(full);
      }
    }
  }
  return true;
}

export function hasLegacyJournal(stateRoot: string): boolean {
  try {
    lstatSync(join(stateRoot, PUBLICATION_JOURNAL_NAME));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    return true;
  }
}

/**
 * Maps Python v1 flat managed_paths (localRoot -> relPaths[]) across ALL 7 targets' HOME
 * bindings (+ .gemini / .agents into legacy_ownership), never just selectedManifests.
 */
function mapPythonV1Ownership(
  rawManaged: Record<string, unknown>, scope: PublicationScope
): {
  readonly managedHashes: Record<string, Record<string, Record<string, string | null>>>;
  readonly legacy: Record<string, Record<string, string[]>>;
} {
  const managedHashes: Record<string, Record<string, Record<string, string | null>>> = {};
  const legacy: Record<string, Record<string, string[]>> = {};
  const localRootOwner = new Map<string, { target: PersistedTarget; binding: string }>();
  for (const target of PERSISTED_TARGETS) {
    const bindings = PUBLICATION_TARGET_BINDINGS[target];
    for (const binding of bindings) {
      const localRoot = scope === 'home' && binding === '.gemini/config' ? '.antigravity' : binding;
      localRootOwner.set(localRoot, { target, binding });
    }
  }
  for (const [root, rawPaths] of Object.entries(rawManaged)) {
    if (!Array.isArray(rawPaths) || root === '.evcrate/bin') continue;
    const paths = rawPaths.map((p) => normalizeRelativePath(p));
    if (paths.length === 0) continue;
    if (root === '.gemini') {
      legacy.gemini ??= {};
      legacy.gemini['.gemini'] = [...new Set([...(legacy.gemini['.gemini'] ?? []), ...paths])].sort();
      continue;
    }
    if (root === '.agents') {
      legacy.codex ??= {};
      legacy.codex['.agents'] = [...new Set([...(legacy.codex['.agents'] ?? []), ...paths])].sort();
      continue;
    }
    const owner = localRootOwner.get(root);
    if (!owner) continue;
    managedHashes[owner.target] ??= {};
    managedHashes[owner.target][owner.binding] ??= {};
    for (const p of paths) {
      if (isExcludedManagedPath(owner.target, scope, owner.binding, p)) continue;
      managedHashes[owner.target][owner.binding][p] = null;
    }
  }
  return { managedHashes, legacy };
}

function addNestedOwnership(
  nested: PublicationStateOwnership,
  scope: PublicationScope,
  managedHashes: Record<string, Record<string, Record<string, string | null>>>,
  legacy: Record<string, Record<string, string[]>>
): void {
  for (const [targetName, bindings] of Object.entries(nested)) {
    if (targetName === 'gemini') {
      for (const [binding, paths] of Object.entries(bindings)) {
        if (paths.length === 0) continue;
        legacy.gemini ??= {};
        legacy.gemini[binding] = [...new Set([...(legacy.gemini[binding] ?? []), ...paths])].sort();
      }
      continue;
    }
    if (!PERSISTED_TARGETS.includes(targetName as PersistedTarget)) continue;
    const allowed = publicationStateBindings(targetName as PersistedTarget, scope, 'current');
    for (const [binding, paths] of Object.entries(bindings)) {
      if (paths.length === 0) continue;
      if (!allowed.includes(binding)) {
        legacy[targetName] ??= {};
        legacy[targetName][binding] = [...new Set([...(legacy[targetName][binding] ?? []), ...paths])].sort();
        continue;
      }
      managedHashes[targetName] ??= {};
      managedHashes[targetName][binding] ??= {};
      for (const p of paths) {
        if (isExcludedManagedPath(targetName, scope, binding, p)) continue;
        managedHashes[targetName][binding][p] = null;
      }
    }
  }
}

function freezeOwnershipResult(
  scope: PublicationScope,
  destinationRoot: string,
  projectIdentity: string | null,
  releaseId: string,
  managedHashes: Record<string, Record<string, Record<string, string | null>>>,
  legacy: Record<string, Record<string, string[]>>,
  buildManifestPath: string | null,
  buildManifestDigest: string | null
): OwnershipRecord | null {
  const selectedTargets: PersistedTarget[] = [];
  const bindingOrderSet = new Set<string>();
  const frozenManaged: Record<string, Readonly<Record<string, Readonly<Record<string, string | null>>>>> = {};
  for (const [targetName, bindings] of Object.entries(managedHashes)) {
    const frozenBindings: Record<string, Readonly<Record<string, string | null>>> = {};
    let hasFiles = false;
    for (const [binding, files] of Object.entries(bindings)) {
      if (Object.keys(files).length > 0) {
        frozenBindings[binding] = Object.freeze(files);
        bindingOrderSet.add(binding);
        hasFiles = true;
      }
    }
    if (hasFiles) {
      frozenManaged[targetName] = Object.freeze(frozenBindings);
      selectedTargets.push(targetName as PersistedTarget);
    }
  }
  const frozenLegacy: Record<string, Readonly<Record<string, readonly string[]>>> = {};
  for (const [targetName, bindings] of Object.entries(legacy)) {
    const frozenBindings: Record<string, readonly string[]> = {};
    for (const [binding, paths] of Object.entries(bindings)) {
      if (paths.length > 0) frozenBindings[binding] = Object.freeze([...new Set(paths)].sort());
    }
    if (Object.keys(frozenBindings).length > 0) frozenLegacy[targetName] = Object.freeze(frozenBindings);
  }
  const hasLegacy = Object.keys(frozenLegacy).length > 0;
  if (selectedTargets.length === 0 && !hasLegacy) return null;
  return Object.freeze({
    schema_version: 4,
    scope,
    project_identity: scope === 'home' ? null : projectIdentity,
    destination_root: resolve(destinationRoot),
    release_id: releaseId,
    selected_targets: Object.freeze(selectedTargets),
    binding_order: Object.freeze([...bindingOrderSet]),
    managed_hashes: Object.freeze(frozenManaged),
    ...(hasLegacy ? { legacy_ownership: Object.freeze(frozenLegacy) } : {}),
    build_manifest_path: buildManifestPath,
    build_manifest_digest: buildManifestDigest,
    status: 'complete'
  });
}

/**
 * Converts a legacy release-marker.json (Python v1, TS v1, v2, v3) into an OwnershipRecord v4 seed.
 * For unfinished promoting / in_progress markers, seeds strictly from previous_managed_paths.
 */
export function seedOwnershipFromLegacyMarker(
  marker: Record<string, unknown>,
  scope: PublicationScope,
  destinationRoot: string,
  projectIdentity: string | null
): OwnershipRecord | null {
  const version = marker.schema_version;
  if (version !== 1 && version !== 2 && version !== 3) fail('PUBLICATION_FAILED');
  const managedHashes: Record<string, Record<string, Record<string, string | null>>> = {};
  const legacy: Record<string, Record<string, string[]>> = {};

  if (version === 1 && marker.transaction_type === undefined) {
    if (scope !== 'home') fail('PATH_UNSAFE');
    if (marker.status === 'none') return null;
    const source = marker.status === 'in_progress' ? marker.previous_managed_paths : marker.managed_paths;
    if (!isPlainObject(source)) return null;
    const mapped = mapPythonV1Ownership(source, scope);
    return freezeOwnershipResult(
      scope, destinationRoot, null,
      typeof marker.release_id === 'string' && marker.release_id ? marker.release_id : 'legacy-python-v1',
      mapped.managedHashes, mapped.legacy, null, null
    );
  }

  if (version === 1 && marker.transaction_type === 'target-publication') {
    const markerScope = marker.scope === 'project' ? 'project' : 'home';
    if (markerScope !== scope) fail('PATH_UNSAFE');
    if (scope === 'project') {
      if (typeof marker.destination_root !== 'string' || resolve(marker.destination_root) !== resolve(destinationRoot)) {
        fail('PATH_UNSAFE');
      }
      if (marker.project_identity !== projectIdentity) fail('PATH_UNSAFE');
    }
    const source = marker.status === 'promoting' ? marker.previous_managed_paths : marker.managed_paths;
    if (!isPlainObject(source)) return null;
    const selected = publicationStateTargets(marker.selected_targets, true);
    const layout = publicationStateLayout(marker.binding_order, selected, scope, scope === 'home');
    const flat = publicationFlatOwnership(source, selected, scope, layout.generation);
    addNestedOwnership(flat, scope, managedHashes, legacy);
    return freezeOwnershipResult(
      scope, destinationRoot, projectIdentity, String(marker.release_id),
      managedHashes, legacy,
      typeof marker.build_manifest_path === 'string' ? marker.build_manifest_path : null,
      typeof marker.build_manifest_digest === 'string' && HASH_PATTERN.test(marker.build_manifest_digest)
        ? marker.build_manifest_digest : null
    );
  }

  const record = publicationMarkerRecord(marker, 'harness');
  if (marker.scope !== scope) fail('PATH_UNSAFE');
  if (record === null) return null;
  if (typeof record.destination_root !== 'string' || resolve(record.destination_root) !== resolve(destinationRoot)) {
    fail('PATH_UNSAFE');
  }
  if (scope === 'project' && record.project_identity !== projectIdentity) fail('PATH_UNSAFE');
  const source = record.status === 'promoting' ? record.previous_managed_paths : record.managed_paths;
  const selected = publicationStateTargets(record.selected_targets, false);
  const layout = publicationStateLayout(record.binding_order, selected, scope, false);
  const nested = publicationStateOwnership(
    source, record.previous_managed_paths, selected, scope, layout.generation
  ).managed;
  addNestedOwnership(nested, scope, managedHashes, legacy);
  return freezeOwnershipResult(
    scope, destinationRoot, projectIdentity, String(record.release_id),
    managedHashes, legacy,
    typeof record.build_manifest_path === 'string' ? record.build_manifest_path : null,
    typeof record.build_manifest_digest === 'string' && HASH_PATTERN.test(record.build_manifest_digest)
      ? record.build_manifest_digest : null
  );
}

export interface LegacyJournalImportResult {
  readonly exists: boolean;
  readonly corrupt: boolean;
  readonly seedOwnership: OwnershipRecord | null;
  readonly adoptedCount: number;
  readonly hashUpdated: boolean;
  readonly workspaces: readonly string[];
}

/**
 * Safely reads a legacy publication-journal.json (v1-v4) for `publish --clean`:
 * - Refuses symlinked journal or ancestors with PATH_UNSAFE.
 * - Requires destination_root (v2-v4 & project) and project_identity (project).
 * - Validates workspace paths against single-segment release-<id> / .evcrate-publish-<id> under expected base;
 *   returns workspaces: [] when corrupt: true.
 * - Decodes v1 flat previous_managed_paths via publicationFlatOwnership vs v2-v4 nested via publicationStateOwnership.
 * - NEVER blindly unions journal.managed_paths; adopts ONLY operations[] where
 *   kind==='file' && (action==='create'||action==='update') && target!=='advisor-controller' && target!=='gemini',
 *   binding is active for (target, scope), relativePath normalizes safely, and contained on-disk regular file
 *   matches intendedHash.
 */
export function importLegacyJournalForClean(
  stateRoot: string,
  scope: PublicationScope,
  destinationRoot: string,
  projectIdentity: string | null,
  baseOwnership: OwnershipRecord | null
): LegacyJournalImportResult {
  const journalPath = join(stateRoot, PUBLICATION_JOURNAL_NAME);
  assertNoSymlinkAncestors(journalPath);
  let stat: ReturnType<typeof lstatSync>;
  try { stat = lstatSync(journalPath); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return { exists: false, corrupt: false, seedOwnership: baseOwnership, adoptedCount: 0, hashUpdated: false, workspaces: [] };
    }
    return { exists: true, corrupt: true, seedOwnership: baseOwnership, adoptedCount: 0, hashUpdated: false, workspaces: [] };
  }
  if (stat.isSymbolicLink()) fail('PATH_UNSAFE');
  if (!stat.isFile() || Number(stat.size) > MAX_PUBLICATION_STATE_BYTES) {
    return { exists: true, corrupt: true, seedOwnership: baseOwnership, adoptedCount: 0, hashUpdated: false, workspaces: [] };
  }
  let parsed: unknown;
  try {
    parsed = parseJsonDocument(readFileSync(journalPath), MAX_PUBLICATION_STATE_BYTES);
  } catch {
    return { exists: true, corrupt: true, seedOwnership: baseOwnership, adoptedCount: 0, hashUpdated: false, workspaces: [] };
  }
  if (!isPlainObject(parsed) || parsed.transaction_type !== 'target-publication') {
    return { exists: true, corrupt: true, seedOwnership: baseOwnership, adoptedCount: 0, hashUpdated: false, workspaces: [] };
  }
  const version = parsed.schema_version;
  if (version !== 1 && version !== 2 && version !== 3 && version !== 4) {
    return { exists: true, corrupt: true, seedOwnership: baseOwnership, adoptedCount: 0, hashUpdated: false, workspaces: [] };
  }
  const journalScope = version === 1 ? (parsed.scope === 'project' ? 'project' : 'home') : parsed.scope;
  if (journalScope !== scope) fail('PATH_UNSAFE');
  const requireDestination = version >= 2 || scope === 'project';
  if (requireDestination && typeof parsed.destination_root !== 'string') fail('PATH_UNSAFE');
  if (typeof parsed.destination_root === 'string' && resolve(parsed.destination_root) !== resolve(destinationRoot)) {
    fail('PATH_UNSAFE');
  }
  if (scope === 'project' && (typeof parsed.project_identity !== 'string' || parsed.project_identity !== projectIdentity)) {
    fail('PATH_UNSAFE');
  }

  const workspaceBase = scope === 'project' ? resolve(destinationRoot) : resolve(stateRoot);
  const workspaces: string[] = [];
  if (parsed.workspace_root !== undefined && parsed.workspace_root !== null) {
    if (typeof parsed.workspace_root !== 'string') fail('PATH_UNSAFE');
    const validated = validateWorkspaceCandidate(workspaceBase, parsed.workspace_root, scope);
    if (validated === null) fail('PATH_UNSAFE');
    assertNoSymlinkAncestors(validated);
    workspaces.push(validated);
  } else if (parsed.transaction_dir !== undefined && parsed.transaction_dir !== null) {
    if (typeof parsed.transaction_dir !== 'string') fail('PATH_UNSAFE');
    const validated = validateWorkspaceCandidate(workspaceBase, join(workspaceBase, parsed.transaction_dir), scope);
    if (validated === null) fail('PATH_UNSAFE');
    assertNoSymlinkAncestors(validated);
    workspaces.push(validated);
  }

  const managedHashes: Record<string, Record<string, Record<string, string | null>>> = {};
  const legacy: Record<string, Record<string, string[]>> = {};
  if (baseOwnership !== null) {
    for (const [t, bMap] of Object.entries(baseOwnership.managed_hashes)) {
      managedHashes[t] = {};
      for (const [b, fMap] of Object.entries(bMap)) managedHashes[t][b] = { ...fMap };
    }
    if (baseOwnership.legacy_ownership) {
      for (const [t, bMap] of Object.entries(baseOwnership.legacy_ownership)) {
        legacy[t] = {};
        for (const [b, paths] of Object.entries(bMap)) legacy[t][b] = [...paths];
      }
    }
  }

  try {
    const selected = publicationStateTargets(parsed.selected_targets, true);
    const layout = publicationStateLayout(parsed.binding_order, selected, scope, version <= 2 && scope === 'home');
    if (baseOwnership === null && isPlainObject(parsed.previous_managed_paths)) {
      if (version === 1) {
        const flat = publicationFlatOwnership(parsed.previous_managed_paths, selected, scope, layout.generation);
        addNestedOwnership(flat, scope, managedHashes, legacy);
      } else {
        const nested = publicationStateOwnership(
          parsed.previous_managed_paths, parsed.previous_managed_paths, selected, scope, layout.generation
        ).previous;
        addNestedOwnership(nested, scope, managedHashes, legacy);
      }
    }
  } catch {
    return { exists: true, corrupt: true, seedOwnership: baseOwnership, adoptedCount: 0, hashUpdated: false, workspaces: [] };
  }

  let adoptedCount = 0;
  let hashUpdated = false;
  const resolvedDest = resolve(destinationRoot);
  if (Array.isArray(parsed.operations)) {
    for (const op of parsed.operations) {
      if (!isPlainObject(op)) continue;
      if (op.kind !== 'file' || (op.action !== 'create' && op.action !== 'update')) continue;
      if (op.target === 'advisor-controller' || op.target === 'gemini') continue;
      if (typeof op.target !== 'string' || !PERSISTED_TARGETS.includes(op.target as PersistedTarget)) continue;
      if (typeof op.binding !== 'string' || typeof op.relativePath !== 'string') continue;
      if (typeof op.intendedHash !== 'string' || !HASH_PATTERN.test(op.intendedHash)) continue;
      const allowedBindings = publicationStateBindings(op.target as PersistedTarget, scope, 'current');
      if (!allowedBindings.includes(op.binding)) continue;
      let normalizedRel: string;
      try { normalizedRel = normalizeRelativePath(op.relativePath); } catch { continue; }
      if (isExcludedManagedPath(op.target, scope, op.binding, normalizedRel)) continue;
      let destPath: string;
      try {
        destPath = containedPath(resolvedDest, publicationStateDestination(op.binding, normalizedRel, scope), true);
        assertNoSymlinkAncestors(destPath);
      } catch { continue; }
      let fileStat: ReturnType<typeof lstatSync>;
      try { fileStat = lstatSync(destPath); } catch { continue; }
      if (fileStat.isSymbolicLink() || !fileStat.isFile() || Number(fileStat.size) > MAX_PUBLICATION_FILE_BYTES) continue;
      let currentHash: string;
      try { currentHash = hashFile(destPath, MAX_PUBLICATION_FILE_BYTES); } catch { continue; }
      if (currentHash !== op.intendedHash) continue;
      managedHashes[op.target] ??= {};
      managedHashes[op.target][op.binding] ??= {};
      const previousHash = managedHashes[op.target][op.binding][normalizedRel];
      if (previousHash === undefined) adoptedCount += 1;
      else if (previousHash !== currentHash) hashUpdated = true;
      managedHashes[op.target][op.binding][normalizedRel] = currentHash;
    }
  }

  const rawReleaseId = typeof parsed.release_id === 'string' && RELEASE_ID_PATTERN.test(parsed.release_id)
    ? parsed.release_id : null;
  const releaseId = rawReleaseId ?? baseOwnership?.release_id ?? 'legacy-journal';
  let manifestPath: string | null = baseOwnership?.build_manifest_path ?? null;
  let manifestDigest: string | null = baseOwnership?.build_manifest_digest ?? null;
  if (manifestPath === null || manifestDigest === null) {
    let candidatePath: string | null = null;
    if (typeof parsed.build_manifest_path === 'string') {
      try { candidatePath = normalizeRelativePath(parsed.build_manifest_path); } catch { candidatePath = null; }
    }
    const candidateDigest = typeof parsed.build_manifest_digest === 'string'
      && HASH_PATTERN.test(parsed.build_manifest_digest)
      ? parsed.build_manifest_digest : null;
    if (candidatePath !== null && candidateDigest !== null) {
      manifestPath = candidatePath;
      manifestDigest = candidateDigest;
    } else {
      manifestPath = null;
      manifestDigest = null;
    }
  }
  const seedOwnership = freezeOwnershipResult(
    scope, destinationRoot, projectIdentity, releaseId,
    managedHashes, legacy, manifestPath, manifestDigest
  );
  return { exists: true, corrupt: false, seedOwnership, adoptedCount, hashUpdated, workspaces };
}

export function collectMarkerWorkspaces(
  marker: Record<string, unknown> | null, stateRoot: string, destinationRoot: string, scope: PublicationScope
): readonly string[] {
  if (marker === null) return [];
  const base = scope === 'project' ? resolve(destinationRoot) : resolve(stateRoot);
  const valid = new Set<string>();
  const records = [marker, publicationMarkerRecord(marker, 'shared'), publicationMarkerRecord(marker, 'harness')];
  for (const record of records) {
    if (record === null) continue;
    for (const key of ['release_id', 'retained_release_id'] as const) {
      const id = record[key];
      if (typeof id === 'string' && id) {
        const name = scope === 'project' ? `.evcrate-publish-${id}` : `release-${id}`;
        const validated = validateWorkspaceCandidate(base, join(base, name), scope);
        if (validated !== null) valid.add(validated);
      }
    }
    if (typeof record.workspace_name === 'string' && record.workspace_name) {
      const validated = validateWorkspaceCandidate(base, join(base, record.workspace_name), scope);
      if (validated !== null) valid.add(validated);
    }
    if (typeof record.transaction_dir === 'string' && record.transaction_dir && scope === 'home') {
      const validated = validateWorkspaceCandidate(base, join(base, record.transaction_dir), scope);
      if (validated !== null) valid.add(validated);
    }
  }
  return [...valid];
}

export function deleteLegacyTransientFiles(
  stateRoot: string,
  includeReleaseMarker: boolean,
  includeIntent = true
): number {
  assertNoSymlinkAncestors(stateRoot);
  let removed = 0;
  const names = includeIntent
    ? [INTENT_FILE_NAME, PUBLICATION_JOURNAL_NAME, LEGACY_CLEANUP_FILE]
    : [PUBLICATION_JOURNAL_NAME, LEGACY_CLEANUP_FILE];
  for (const name of names) {
    if (safeUnlink(join(stateRoot, name))) removed += 1;
  }
  if (includeReleaseMarker && safeUnlink(join(stateRoot, RELEASE_MARKER_NAME))) removed += 1;
  return removed;
}
