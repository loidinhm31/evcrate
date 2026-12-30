import { existsSync, lstatSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { IGNORED_ARTIFACT_DIRECTORIES, hashFile } from '../filesystem/hashing.js';
import { writeAtomicFile, syncDirectory } from '../filesystem/atomic.js';
import { assertNoSymlinkAncestors, containedPath, normalizeRelativePath } from '../filesystem/paths.js';
import { isPlainObject, parseJsonDocument } from '../protocol/json.js';
import {
  MAX_PUBLICATION_STATE_BYTES, PUBLICATION_PROJECT_TARGET_BINDINGS, PUBLICATION_TARGET_BINDINGS,
  publicationStateBindings, publicationStateDestination, publicationStateTarget,
  type PublicationScope, type PublicationStateTarget
} from '../protocol/publication-payloads.js';
import { PERSISTED_TARGETS, type PersistedTarget } from '../protocol/validation.js';
import { MAX_PUBLICATION_FILE_BYTES, PUBLICATION_TRAVERSAL_LIMITS } from './publication-inventory.js';
import type { PriorManagedOwnership } from './publication-plan.js';

export const OWNERSHIP_FILE_NAME = 'ownership.json';
export const INTENT_FILE_NAME = 'intent.json';
export const EVCRATE_TEMP_NAME = /^\.evcrate-tmp-\d+-[a-f0-9]{16}\.tmp$/u;
const HASH_PATTERN = /^[a-f0-9]{64}$/u;
const RELEASE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;

export type ManagedHashesMap = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, string | null>>>>>>;
export type LegacyOwnershipMap = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
export type IntentHashesMap = Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>>>;

export interface OwnershipRecord {
  readonly schema_version: 4;
  readonly scope: PublicationScope;
  readonly project_identity: string | null;
  readonly destination_root: string;
  readonly release_id: string;
  readonly selected_targets: readonly PersistedTarget[];
  readonly binding_order: readonly string[];
  readonly managed_hashes: ManagedHashesMap;
  readonly legacy_ownership?: LegacyOwnershipMap;
  readonly build_manifest_path: string | null;
  readonly build_manifest_digest: string | null;
  readonly status: 'complete';
}

export interface IntentTargetRecord {
  readonly binding_order: readonly string[];
  readonly intended_hashes: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
}

export interface IntentRecord {
  readonly schema_version: 1;
  readonly scope: PublicationScope;
  readonly project_identity: string | null;
  readonly destination_root: string;
  readonly release_id: string;
  readonly build_manifest_path: string;
  readonly build_manifest_digest: string;
  readonly targets: Readonly<Record<string, IntentTargetRecord>>;
}

function fail(code: 'PUBLICATION_FAILED' | 'RECOVERY_FAILED' | 'PATH_UNSAFE' = 'PUBLICATION_FAILED'): never {
  throw new ControlPlaneError(code);
}

/**
 * Paths excluded from both ownership.json managed_hashes and intent.json intended_hashes
 * because they merge user keys (sharedJson) or preserve user-owned files on HOME.
 */
export function isExcludedManagedPath(
  target: string, scope: PublicationScope, binding: string, relativePath: string
): boolean {
  if (target === 'pi' && binding === '.pi' && relativePath === 'agent/settings.json') return true;
  if (target === 'copilot' && binding === '.copilot' && relativePath === 'settings.json') return true;
  if (scope === 'home' && target === 'codex' && binding === '.codex' && relativePath === '.evcrate.json') return true;
  if (scope === 'home' && target === 'vscode' && binding === '.evcrate-vscode' && relativePath === '.evcrate.json') return true;
  return false;
}

function safeRelPath(value: unknown, code: 'PUBLICATION_FAILED' | 'RECOVERY_FAILED'): string {
  try { return normalizeRelativePath(value); } catch { fail(code); }
}

function assertScopeIdentityAndDestination(
  raw: Record<string, unknown>,
  expectedScope: PublicationScope,
  expectedDestinationRoot: string,
  expectedProjectIdentity: string | null,
  schemaError: 'PUBLICATION_FAILED' | 'RECOVERY_FAILED'
): void {
  if (raw.scope !== expectedScope) fail('PATH_UNSAFE');
  if (typeof raw.destination_root !== 'string' || resolve(raw.destination_root) !== resolve(expectedDestinationRoot)) {
    fail('PATH_UNSAFE');
  }
  if (expectedScope === 'home') {
    if (raw.project_identity !== null) fail('PATH_UNSAFE');
  } else {
    if (typeof raw.project_identity !== 'string' || !HASH_PATTERN.test(raw.project_identity)) fail(schemaError);
    if (raw.project_identity !== expectedProjectIdentity) fail('PATH_UNSAFE');
  }
}

function validateLegacyOwnership(
  value: unknown, scope: PublicationScope, code: 'PUBLICATION_FAILED' | 'RECOVERY_FAILED'
): LegacyOwnershipMap {
  if (!isPlainObject(value)) fail(code);
  const result: Record<string, Readonly<Record<string, readonly string[]>>> = {};
  for (const [targetName, rawBindings] of Object.entries(value)) {
    let target: PublicationStateTarget;
    try { target = publicationStateTarget(targetName); } catch { fail(code); }
    if (!isPlainObject(rawBindings)) fail(code);
    const bindings: Record<string, readonly string[]> = {};
    for (const [binding, rawPaths] of Object.entries(rawBindings)) {
      if (!Array.isArray(rawPaths)) fail(code);
      const allowedPredecessor = publicationStateBindings(target, scope, 'predecessor');
      const allowedCurrent = publicationStateBindings(target, scope, 'current');
      if (!allowedPredecessor.includes(binding) && !allowedCurrent.includes(binding)) fail(code);
      const paths = rawPaths.map((p) => safeRelPath(p, code));
      if (new Set(paths).size !== paths.length) fail(code);
      bindings[binding] = Object.freeze(paths);
    }
    if (Object.keys(bindings).length > 0) result[target] = Object.freeze(bindings);
  }
  return Object.freeze(result);
}

function validateManagedHashes(
  value: unknown, scope: PublicationScope
): ManagedHashesMap {
  if (!isPlainObject(value)) fail('PUBLICATION_FAILED');
  const result: Record<string, Readonly<Record<string, Readonly<Record<string, string | null>>>>> = {};
  for (const [targetName, rawBindings] of Object.entries(value)) {
    if (!PERSISTED_TARGETS.includes(targetName as PersistedTarget)) fail('PUBLICATION_FAILED');
    if (!isPlainObject(rawBindings)) fail('PUBLICATION_FAILED');
    const allowed = scope === 'home'
      ? PUBLICATION_TARGET_BINDINGS[targetName as PersistedTarget]
      : PUBLICATION_PROJECT_TARGET_BINDINGS[targetName as PersistedTarget];
    const bindings: Record<string, Readonly<Record<string, string | null>>> = {};
    for (const [binding, rawFiles] of Object.entries(rawBindings)) {
      if (!allowed.includes(binding) || !isPlainObject(rawFiles)) fail('PUBLICATION_FAILED');
      const files: Record<string, string | null> = {};
      for (const [relPath, hash] of Object.entries(rawFiles)) {
        const normalized = safeRelPath(relPath, 'PUBLICATION_FAILED');
        if (hash !== null && (typeof hash !== 'string' || !HASH_PATTERN.test(hash))) fail('PUBLICATION_FAILED');
        files[normalized] = hash;
      }
      bindings[binding] = Object.freeze(files);
    }
    result[targetName] = Object.freeze(bindings);
  }
  return Object.freeze(result);
}

export function validateOwnershipRecord(
  value: unknown,
  expectedScope: PublicationScope,
  expectedDestinationRoot: string,
  expectedProjectIdentity: string | null
): OwnershipRecord {
  if (!isPlainObject(value)) fail('PUBLICATION_FAILED');
  const allowedKeys = new Set([
    'schema_version', 'scope', 'project_identity', 'destination_root', 'release_id',
    'selected_targets', 'binding_order', 'managed_hashes', 'legacy_ownership',
    'build_manifest_path', 'build_manifest_digest', 'status'
  ]);
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) fail('PUBLICATION_FAILED');
  if (value.schema_version !== 4 || value.status !== 'complete') fail('PUBLICATION_FAILED');
  assertScopeIdentityAndDestination(
    value, expectedScope, expectedDestinationRoot, expectedProjectIdentity, 'PUBLICATION_FAILED'
  );
  if (typeof value.release_id !== 'string' || !RELEASE_ID_PATTERN.test(value.release_id)) fail('PUBLICATION_FAILED');
  if (!Array.isArray(value.selected_targets) || !Array.isArray(value.binding_order)) fail('PUBLICATION_FAILED');
  const selectedTargets = value.selected_targets.map((entry) => {
    if (typeof entry !== 'string' || !PERSISTED_TARGETS.includes(entry as PersistedTarget)) fail('PUBLICATION_FAILED');
    return entry as PersistedTarget;
  });
  if (new Set(selectedTargets).size !== selectedTargets.length) fail('PUBLICATION_FAILED');
  const bindingOrder = value.binding_order.map((entry) => safeRelPath(entry, 'PUBLICATION_FAILED'));
  if (new Set(bindingOrder).size !== bindingOrder.length) fail('PUBLICATION_FAILED');
  const legacyOwnership = value.legacy_ownership === undefined
    ? undefined : validateLegacyOwnership(value.legacy_ownership, expectedScope, 'PUBLICATION_FAILED');
  const hasLegacy = legacyOwnership !== undefined && Object.keys(legacyOwnership).length > 0;
  if ((selectedTargets.length === 0 || bindingOrder.length === 0) && !hasLegacy) fail('PUBLICATION_FAILED');
  if (value.build_manifest_path !== null) {
    safeRelPath(value.build_manifest_path, 'PUBLICATION_FAILED');
  }
  if (value.build_manifest_digest !== null
    && (typeof value.build_manifest_digest !== 'string' || !HASH_PATTERN.test(value.build_manifest_digest))) {
    fail('PUBLICATION_FAILED');
  }
  if ((value.build_manifest_path === null) !== (value.build_manifest_digest === null)) {
    fail('PUBLICATION_FAILED');
  }
  const managedHashes = validateManagedHashes(value.managed_hashes, expectedScope);
  return Object.freeze({
    schema_version: 4,
    scope: expectedScope,
    project_identity: expectedScope === 'home' ? null : expectedProjectIdentity,
    destination_root: resolve(expectedDestinationRoot),
    release_id: value.release_id,
    selected_targets: Object.freeze(selectedTargets),
    binding_order: Object.freeze(bindingOrder),
    managed_hashes: managedHashes,
    ...(hasLegacy ? { legacy_ownership: legacyOwnership } : {}),
    build_manifest_path: value.build_manifest_path as string | null,
    build_manifest_digest: value.build_manifest_digest as string | null,
    status: 'complete'
  });
}

export function validateIntentRecord(
  value: unknown,
  expectedScope: PublicationScope,
  expectedDestinationRoot: string,
  expectedProjectIdentity: string | null
): IntentRecord {
  if (!isPlainObject(value)) fail('RECOVERY_FAILED');
  const requiredKeys = [
    'schema_version', 'scope', 'project_identity', 'destination_root', 'release_id',
    'build_manifest_path', 'build_manifest_digest', 'targets'
  ];
  if (Object.keys(value).length !== requiredKeys.length || Object.keys(value).some((k) => !requiredKeys.includes(k))) {
    fail('RECOVERY_FAILED');
  }
  if (value.schema_version !== 1) fail('RECOVERY_FAILED');
  assertScopeIdentityAndDestination(
    value, expectedScope, expectedDestinationRoot, expectedProjectIdentity, 'RECOVERY_FAILED'
  );
  if (typeof value.release_id !== 'string' || !RELEASE_ID_PATTERN.test(value.release_id)) fail('RECOVERY_FAILED');
  const manifestPath = safeRelPath(value.build_manifest_path, 'RECOVERY_FAILED');
  if (typeof value.build_manifest_digest !== 'string' || !HASH_PATTERN.test(value.build_manifest_digest)) {
    fail('RECOVERY_FAILED');
  }
  if (!isPlainObject(value.targets)) fail('RECOVERY_FAILED');
  const targets: Record<string, IntentTargetRecord> = {};
  for (const [targetName, rawTarget] of Object.entries(value.targets)) {
    if (!PERSISTED_TARGETS.includes(targetName as PersistedTarget) || !isPlainObject(rawTarget)) fail('RECOVERY_FAILED');
    if (Object.keys(rawTarget).length !== 2 || !Object.hasOwn(rawTarget, 'binding_order')
      || !Object.hasOwn(rawTarget, 'intended_hashes')) fail('RECOVERY_FAILED');
    if (!Array.isArray(rawTarget.binding_order) || !isPlainObject(rawTarget.intended_hashes)) fail('RECOVERY_FAILED');
    const allowed = expectedScope === 'home'
      ? PUBLICATION_TARGET_BINDINGS[targetName as PersistedTarget]
      : PUBLICATION_PROJECT_TARGET_BINDINGS[targetName as PersistedTarget];
    const bindingOrder = rawTarget.binding_order.map((entry) => {
      const normalized = safeRelPath(entry, 'RECOVERY_FAILED');
      if (!allowed.includes(normalized)) fail('RECOVERY_FAILED');
      return normalized;
    });
    const bindingOrderSet = new Set(bindingOrder);
    if (bindingOrderSet.size !== bindingOrder.length) fail('RECOVERY_FAILED');
    const intendedHashes: Record<string, Readonly<Record<string, readonly string[]>>> = {};
    for (const [binding, rawFiles] of Object.entries(rawTarget.intended_hashes)) {
      if (!allowed.includes(binding) || !bindingOrderSet.has(binding) || !isPlainObject(rawFiles)) {
        fail('RECOVERY_FAILED');
      }
      const files: Record<string, readonly string[]> = {};
      for (const [relPath, rawList] of Object.entries(rawFiles)) {
        const normalized = safeRelPath(relPath, 'RECOVERY_FAILED');
        if (!Array.isArray(rawList) || rawList.length < 1 || rawList.length > 2) fail('RECOVERY_FAILED');
        const digests: string[] = [];
        for (const item of rawList) {
          if (typeof item !== 'string' || !HASH_PATTERN.test(item)) fail('RECOVERY_FAILED');
          digests.push(item);
        }
        files[normalized] = Object.freeze(digests);
      }
      intendedHashes[binding] = Object.freeze(files);
    }
    targets[targetName] = Object.freeze({
      binding_order: Object.freeze(bindingOrder),
      intended_hashes: Object.freeze(intendedHashes)
    });
  }
  return Object.freeze({
    schema_version: 1,
    scope: expectedScope,
    project_identity: expectedScope === 'home' ? null : expectedProjectIdentity,
    destination_root: resolve(expectedDestinationRoot),
    release_id: value.release_id,
    build_manifest_path: manifestPath,
    build_manifest_digest: value.build_manifest_digest,
    targets: Object.freeze(targets)
  });
}

function readBoundedJsonFile(path: string, errorCode: 'PUBLICATION_FAILED' | 'RECOVERY_FAILED'): unknown | null {
  assertNoSymlinkAncestors(path);
  let stat: ReturnType<typeof lstatSync>;
  try { stat = lstatSync(path); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    fail(errorCode);
  }
  if (stat.isSymbolicLink() || !stat.isFile()) fail('PATH_UNSAFE');
  if (Number(stat.size) > MAX_PUBLICATION_STATE_BYTES) fail(errorCode);
  try {
    return parseJsonDocument(readFileSync(path), MAX_PUBLICATION_STATE_BYTES);
  } catch (error) {
    if (error instanceof ControlPlaneError) throw error;
    fail(errorCode);
  }
}

export function readOptionalOwnership(
  stateRoot: string, scope: PublicationScope, destinationRoot: string, projectIdentity: string | null
): OwnershipRecord | null {
  const parsed = readBoundedJsonFile(join(stateRoot, OWNERSHIP_FILE_NAME), 'PUBLICATION_FAILED');
  if (parsed === null) return null;
  return validateOwnershipRecord(parsed, scope, destinationRoot, projectIdentity);
}

export function writeOwnershipAtomic(stateRoot: string, record: OwnershipRecord): void {
  const validated = validateOwnershipRecord(record, record.scope, record.destination_root, record.project_identity);
  const bytes = new TextEncoder().encode(`${JSON.stringify(validated)}\n`);
  if (bytes.byteLength > MAX_PUBLICATION_STATE_BYTES) fail('PUBLICATION_FAILED');
  writeAtomicFile(join(stateRoot, OWNERSHIP_FILE_NAME), bytes);
}

export function readOptionalIntent(
  stateRoot: string, scope: PublicationScope, destinationRoot: string, projectIdentity: string | null
): IntentRecord | null {
  const parsed = readBoundedJsonFile(join(stateRoot, INTENT_FILE_NAME), 'RECOVERY_FAILED');
  if (parsed === null) return null;
  return validateIntentRecord(parsed, scope, destinationRoot, projectIdentity);
}

export function writeIntentAtomic(stateRoot: string, record: IntentRecord): void {
  const validated = validateIntentRecord(record, record.scope, record.destination_root, record.project_identity);
  const bytes = new TextEncoder().encode(`${JSON.stringify(validated)}\n`);
  if (bytes.byteLength > MAX_PUBLICATION_STATE_BYTES) fail('PUBLICATION_FAILED');
  writeAtomicFile(join(stateRoot, INTENT_FILE_NAME), bytes);
}

export function deleteIntent(stateRoot: string): boolean {
  try {
    unlinkSync(join(stateRoot, INTENT_FILE_NAME));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

export function ownershipFilePath(stateRoot: string): string {
  return join(stateRoot, OWNERSHIP_FILE_NAME);
}

export function intentFilePath(stateRoot: string): string {
  return join(stateRoot, INTENT_FILE_NAME);
}

export function toPriorManagedOwnership(ownership: OwnershipRecord | null): PriorManagedOwnership {
  if (ownership === null) return Object.freeze({});
  const result: Record<string, Readonly<Record<string, readonly string[]>>> = {};
  for (const [targetName, bindings] of Object.entries(ownership.managed_hashes)) {
    const mapped: Record<string, readonly string[]> = {};
    for (const [binding, files] of Object.entries(bindings)) {
      mapped[binding] = Object.freeze(Object.keys(files).sort());
    }
    result[targetName] = Object.freeze(mapped);
  }
  if (ownership.legacy_ownership) {
    for (const [targetName, bindings] of Object.entries(ownership.legacy_ownership)) {
      const merged: Record<string, readonly string[]> = { ...(result[targetName] ?? {}) };
      for (const [binding, paths] of Object.entries(bindings)) {
        const combined = new Set([...(merged[binding] ?? []), ...paths]);
        merged[binding] = Object.freeze([...combined].sort());
      }
      result[targetName] = Object.freeze(merged);
    }
  }
  return Object.freeze(result);
}

export function fromManagedOwnership(
  scope: PublicationScope,
  selectedTargets: readonly PersistedTarget[],
  nextManaged: PriorManagedOwnership,
  knownFileHashes: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, string | null>>>>>>,
  previousOwnership: OwnershipRecord | null
): { readonly managedHashes: ManagedHashesMap; readonly legacyOwnership: LegacyOwnershipMap | undefined } {
  const managed: Record<string, Readonly<Record<string, Readonly<Record<string, string | null>>>>> = {};
  const legacy: Record<string, Record<string, string[]>> = {};

  // Carry over untouched non-selected targets from previous ownership.
  if (previousOwnership !== null) {
    for (const [targetName, bindings] of Object.entries(previousOwnership.managed_hashes)) {
      if (!selectedTargets.includes(targetName as PersistedTarget)) {
        managed[targetName] = bindings;
      }
    }
  }

  for (const [targetName, bindings] of Object.entries(nextManaged)) {
    if (targetName === 'gemini') {
      for (const [binding, paths] of Object.entries(bindings)) {
        if (paths.length > 0) {
          legacy.gemini ??= {};
          legacy.gemini[binding] = [...paths].sort();
        }
      }
      continue;
    }
    if (!PERSISTED_TARGETS.includes(targetName as PersistedTarget)) continue;
    const activeBindings = scope === 'home'
      ? PUBLICATION_TARGET_BINDINGS[targetName as PersistedTarget]
      : PUBLICATION_PROJECT_TARGET_BINDINGS[targetName as PersistedTarget];
    const targetManaged: Record<string, Readonly<Record<string, string | null>>> = {};
    for (const [binding, paths] of Object.entries(bindings)) {
      if (!activeBindings.includes(binding)) {
        if (paths.length > 0) {
          legacy[targetName] ??= {};
          legacy[targetName][binding] = [...paths].sort();
        }
        continue;
      }
      const files: Record<string, string | null> = {};
      for (const relPath of paths) {
        if (isExcludedManagedPath(targetName, scope, binding, relPath)) continue;
        const hash = knownFileHashes[targetName]?.[binding]?.[relPath]
          ?? previousOwnership?.managed_hashes[targetName]?.[binding]?.[relPath]
          ?? null;
        files[relPath] = hash;
      }
      targetManaged[binding] = Object.freeze(files);
    }
    if (selectedTargets.includes(targetName as PersistedTarget) || Object.keys(targetManaged).length > 0) {
      managed[targetName] = Object.freeze(targetManaged);
    }
  }

  const frozenLegacy: Record<string, Readonly<Record<string, readonly string[]>>> = {};
  for (const [targetName, bindings] of Object.entries(legacy)) {
    const frozenBindings: Record<string, readonly string[]> = {};
    for (const [binding, paths] of Object.entries(bindings)) {
      frozenBindings[binding] = Object.freeze([...new Set(paths)].sort());
    }
    frozenLegacy[targetName] = Object.freeze(frozenBindings);
  }
  return {
    managedHashes: Object.freeze(managed),
    legacyOwnership: Object.keys(frozenLegacy).length > 0 ? Object.freeze(frozenLegacy) : undefined
  };
}

export function mergeIntentHashes(intent: IntentRecord | null): IntentHashesMap {
  if (intent === null) return Object.freeze({});
  const result: Record<string, Record<string, Record<string, readonly string[]>>> = {};
  for (const [targetName, record] of Object.entries(intent.targets)) {
    const targetMap: Record<string, Record<string, readonly string[]>> = {};
    for (const [binding, files] of Object.entries(record.intended_hashes)) {
      const fileMap: Record<string, readonly string[]> = {};
      for (const [relPath, digests] of Object.entries(files)) {
        fileMap[relPath] = digests;
      }
      targetMap[binding] = Object.freeze(fileMap);
    }
    result[targetName] = Object.freeze(targetMap);
  }
  return Object.freeze(result);
}

export function isIntentHashMatch(
  intentHashes: IntentHashesMap | undefined,
  target: string,
  binding: string,
  relativePath: string,
  currentHash: string | null
): boolean {
  if (currentHash === null || intentHashes === undefined) return false;
  const digests = intentHashes[target]?.[binding]?.[relativePath];
  return digests !== undefined && digests.includes(currentHash);
}

export function countOwnedPaths(ownership: OwnershipRecord | null): number {
  if (ownership === null) return 0;
  let total = 0;
  for (const bindings of Object.values(ownership.managed_hashes)) {
    for (const files of Object.values(bindings)) total += Object.keys(files).length;
  }
  if (ownership.legacy_ownership) {
    for (const bindings of Object.values(ownership.legacy_ownership)) {
      for (const paths of Object.values(bindings)) total += paths.length;
    }
  }
  return total;
}

export function adoptIntentMatches(
  existingOwnership: OwnershipRecord | null,
  intent: IntentRecord | null,
  destinationRoot: string,
  scope: PublicationScope,
  projectIdentity: string | null
): { readonly ownership: OwnershipRecord | null; readonly adoptedCount: number; readonly hashUpdated: boolean } {
  if (intent === null) return { ownership: existingOwnership, adoptedCount: 0, hashUpdated: false };
  const resolvedDest = resolve(destinationRoot);
  const managed: Record<string, Record<string, Record<string, string | null>>> = {};
  if (existingOwnership !== null) {
    for (const [targetName, bindings] of Object.entries(existingOwnership.managed_hashes)) {
      managed[targetName] = {};
      for (const [binding, files] of Object.entries(bindings)) {
        managed[targetName][binding] = { ...files };
      }
    }
  }
  const selected = new Set<PersistedTarget>(existingOwnership?.selected_targets ?? []);
  const bindingOrder = new Set<string>(existingOwnership?.binding_order ?? []);
  let adoptedCount = 0;
  let hashUpdated = false;

  for (const [targetName, targetRecord] of Object.entries(intent.targets)) {
    if (!PERSISTED_TARGETS.includes(targetName as PersistedTarget)) continue;
    let targetAdopted = false;
    for (const [binding, files] of Object.entries(targetRecord.intended_hashes)) {
      for (const [relPath, digests] of Object.entries(files)) {
        if (isExcludedManagedPath(targetName, scope, binding, relPath)) continue;
        let destPath: string;
        try {
          destPath = containedPath(resolvedDest, publicationStateDestination(binding, relPath, scope), true);
          assertNoSymlinkAncestors(destPath);
        } catch { continue; }
        let stat: ReturnType<typeof lstatSync>;
        try { stat = lstatSync(destPath); } catch { continue; }
        if (stat.isSymbolicLink() || !stat.isFile() || Number(stat.size) > MAX_PUBLICATION_FILE_BYTES) continue;
        let currentHash: string;
        try { currentHash = hashFile(destPath, MAX_PUBLICATION_FILE_BYTES); } catch { continue; }
        if (!digests.includes(currentHash)) continue;
        managed[targetName] ??= {};
        managed[targetName][binding] ??= {};
        const previousHash = managed[targetName][binding][relPath];
        if (previousHash === undefined) adoptedCount += 1;
        else if (previousHash !== currentHash) hashUpdated = true;
        managed[targetName][binding][relPath] = currentHash;
        bindingOrder.add(binding);
        targetAdopted = true;
      }
    }
    if (targetAdopted) {
      selected.add(targetName as PersistedTarget);
      for (const binding of targetRecord.binding_order) bindingOrder.add(binding);
    }
  }

  if (existingOwnership === null && adoptedCount === 0) {
    return { ownership: null, adoptedCount: 0, hashUpdated: false };
  }
  const frozenManaged: Record<string, Readonly<Record<string, Readonly<Record<string, string | null>>>>> = {};
  for (const [targetName, bindings] of Object.entries(managed)) {
    const frozenBindings: Record<string, Readonly<Record<string, string | null>>> = {};
    for (const [binding, files] of Object.entries(bindings)) {
      frozenBindings[binding] = Object.freeze(files);
    }
    frozenManaged[targetName] = Object.freeze(frozenBindings);
  }
  const ownership: OwnershipRecord = Object.freeze({
    schema_version: 4,
    scope,
    project_identity: scope === 'home' ? null : projectIdentity,
    destination_root: resolvedDest,
    release_id: intent.release_id,
    selected_targets: Object.freeze([...selected]),
    binding_order: Object.freeze([...bindingOrder]),
    managed_hashes: Object.freeze(frozenManaged),
    ...(existingOwnership?.legacy_ownership ? { legacy_ownership: existingOwnership.legacy_ownership } : {}),
    build_manifest_path: existingOwnership?.build_manifest_path ?? intent.build_manifest_path,
    build_manifest_digest: existingOwnership?.build_manifest_digest ?? intent.build_manifest_digest,
    status: 'complete'
  });
  return { ownership, adoptedCount, hashUpdated };
}

function sweepSingleDirNonRecursive(dir: string): number {
  let stat: ReturnType<typeof lstatSync>;
  try { stat = lstatSync(dir); } catch { return 0; }
  if (stat.isSymbolicLink() || !stat.isDirectory()) return 0;
  let removed = 0;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  for (const entry of entries) {
    if (!EVCRATE_TEMP_NAME.test(entry.name)) continue;
    if (entry.isSymbolicLink() || entry.isDirectory()) continue;
    const full = join(dir, entry.name);
    try {
      const fileStat = lstatSync(full);
      if (fileStat.isSymbolicLink() || !fileStat.isFile()) continue;
      unlinkSync(full);
      removed += 1;
    } catch { /* ignore concurrent disappearance / busy */ }
  }
  if (removed > 0) {
    try { syncDirectory(dir); } catch { /* best-effort dir sync */ }
  }
  return removed;
}

function sweepRootRecursive(root: string, maxDepth: number): number {
  let stat: ReturnType<typeof lstatSync>;
  try { stat = lstatSync(root); } catch { return 0; }
  if (stat.isSymbolicLink() || !stat.isDirectory()) return 0;
  let removed = 0;
  const stack: Array<{ dir: string; depth: number }> = [{ dir: root, depth: 0 }];
  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries;
    try { entries = readdirSync(current.dir, { withFileTypes: true }); } catch { continue; }
    let removedHere = 0;
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (IGNORED_ARTIFACT_DIRECTORIES.has(entry.name)) continue;
        if (current.depth < maxDepth) {
          stack.push({ dir: join(current.dir, entry.name), depth: current.depth + 1 });
        }
        continue;
      }
      if (!EVCRATE_TEMP_NAME.test(entry.name) || !entry.isFile()) continue;
      const full = join(current.dir, entry.name);
      try {
        const fileStat = lstatSync(full);
        if (fileStat.isSymbolicLink() || !fileStat.isFile()) continue;
        unlinkSync(full);
        removedHere += 1;
      } catch { /* ignore concurrent disappearance / busy */ }
    }
    if (removedHere > 0) {
      removed += removedHere;
      try { syncDirectory(current.dir); } catch { /* best-effort dir sync */ }
    }
  }
  return removed;
}

function resolveSafeRelativeDir(destRoot: string, relDir: string): string | null {
  let normalized: string;
  try { normalized = normalizeRelativePath(relDir); } catch { return null; }
  let current = destRoot;
  for (const segment of normalized.split('/')) {
    current = join(current, segment);
    let stat: ReturnType<typeof lstatSync>;
    try { stat = lstatSync(current); } catch { return null; }
    if (stat.isSymbolicLink() || !stat.isDirectory()) return null;
  }
  return current;
}

/**
 * Safe temp-file sweep for `publish --clean`:
 * - sweeps `stateRoot` non-recursively (catches killed intent.json/ownership.json temp writes);
 * - sweeps project document parent dirs derived from PUBLICATION_PROJECT_TARGET_BINDINGS non-recursively;
 * - sweeps only owned/intended harness directory roots recursively, skipping symlinks (including intermediate
 *   components) & ignored dirs (node_modules, __pycache__) with PUBLICATION_TRAVERSAL_LIMITS.maxDepth.
 */
export function sweepEvcrateTempFiles(
  stateRoot: string,
  destinationRoot: string,
  scope: PublicationScope,
  harnessRoots: readonly string[]
): number {
  let removed = 0;
  try {
    assertNoSymlinkAncestors(stateRoot);
    removed = sweepSingleDirNonRecursive(resolve(stateRoot));
  } catch { /* refuse symlinked stateRoot */ }
  const dest = resolve(destinationRoot);
  try { assertNoSymlinkAncestors(dest); } catch { return removed; }
  if (scope === 'project') {
    const docParents = new Set<string>();
    for (const bindings of Object.values(PUBLICATION_PROJECT_TARGET_BINDINGS)) {
      for (const binding of bindings) {
        if (binding.includes('.md') || binding.endsWith('.json')) {
          const parent = dirname(binding);
          if (parent === '.') {
            docParents.add('.');
          } else {
            docParents.add(parent.replaceAll('\\', '/'));
          }
        }
      }
    }
    for (const relParent of docParents) {
      const fullParent = relParent === '.' ? dest : resolveSafeRelativeDir(dest, relParent);
      if (fullParent === null) continue;
      removed += sweepSingleDirNonRecursive(fullParent);
    }
  }
  const visitedRoots = new Set<string>();
  for (const relRoot of harnessRoots) {
    if (relRoot.endsWith('.md') || relRoot.endsWith('.json')) continue;
    const full = resolveSafeRelativeDir(dest, relRoot);
    if (full === null || visitedRoots.has(full)) continue;
    visitedRoots.add(full);
    removed += sweepRootRecursive(full, PUBLICATION_TRAVERSAL_LIMITS.maxDepth);
  }
  return removed;
}
