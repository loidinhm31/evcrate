import { existsSync, lstatSync, mkdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import type { InvocationContext } from '../context/invocation-context.js';
import { resolvePublicationProjectContext } from '../context/invocation-context.js';
import type { VerifiedCurrentBuild } from './build-resolution.js';
import { resolveCurrentPublicationBuild } from './build-resolution.js';
import {
  MAX_PUBLICATION_FILE_BYTES, publicationMarkerRecord, publicationSnapshot,
  readOptionalPublicationMarker, type PublicationNodeSnapshot
} from './publication-inventory.js';
import {
  LEGACY_CLEANUP_FILE, collectMarkerWorkspaces, deleteLegacyTransientFiles, hasLegacyJournal,
  importLegacyJournalForClean, removeLegacyWorkspaceTree, seedOwnershipFromLegacyMarker
} from './publication-legacy-state.js';
import {
  adoptIntentMatches, countOwnedPaths, deleteIntent, fromManagedOwnership, isExcludedManagedPath,
  isIntentHashMatch, mergeIntentHashes, readOptionalIntent, readOptionalOwnership, sweepEvcrateTempFiles,
  toPriorManagedOwnership, writeIntentAtomic, writeOwnershipAtomic,
  type IntentHashesMap, type IntentRecord, type IntentTargetRecord, type OwnershipRecord
} from './publication-state.js';
import {
  MAX_PUBLICATION_RESULT_BYTES, PUBLICATION_CHANGES_MODES, PUBLICATION_PROJECT_TARGET_BINDINGS,
  PUBLICATION_TARGET_BINDINGS, buildTargetSummaries,
  publicationFlatOwnership, publicationStateLayout, publicationStateTargets,
  validatePublishApplyResultPayload,
  type ApplyPhaseRecord, type CleanRequestPayload, type CleanResultPayload, type DryRunPhaseRecord,
  type PublishApplyResultPayload, type PublishDryRunResultPayload, type PublicationChangesMode,
  type PublicationScope, type PublishRequestPayload, type RecoverRequestPayload, type RecoverResultPayload
} from '../protocol/publication-payloads.js';
import { canonicalBytes, isPlainObject } from '../protocol/json.js';
import { assertNoSymlinkAncestors, assertRealDirectory } from '../filesystem/paths.js';
import { sameVolume, syncDirectory, writeAtomicProjectionFile } from '../filesystem/atomic.js';
import { withPublishLock } from '../filesystem/locking.js';
import {
  createPublicationPlanSet, type PlannedPublicationOperation,
  type PriorManagedOwnership, type PublicationPhasePlan, type PublicationPlan
} from './publication-plan.js';
import { detectLegacyLeftovers } from './legacy-leftovers.js';

export const PUBLICATION_STATE_DIRECTORY = '.evcrate/publication';
export const MAX_RETAINED_RELEASE_BYTES = 512 * 1024 * 1024;
export const MAX_RETAINED_RELEASE_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface PublicationHooks {
  readonly beforeBinding?: (binding: string, index: number) => void;
  readonly afterBinding?: (binding: string, index: number) => void;
  readonly beforeOperation?: (operation: PlannedPublicationOperation, index: number) => void;
  readonly afterOperation?: (operation: PlannedPublicationOperation, index: number) => void;
}
export interface PublicationOptions {
  readonly now?: () => number;
  readonly hooks?: PublicationHooks;
  readonly abortSignal?: AbortSignal;
  readonly onPhaseTiming?: (phase: 'verify' | 'plan' | 'apply', ms: number) => void;
}
function timed<T>(options: PublicationOptions, phase: 'verify' | 'plan' | 'apply', fn: () => T): T {
  const hook = options.onPhaseTiming;
  if (hook === undefined) return fn();
  const start = performance.now();
  try {
    return fn();
  } finally {
    hook(phase, performance.now() - start);
  }
}

export type TransactionRetention = 'bounded-one-home-release' | 'none';
export interface TransactionDescriptor {
  readonly logicalPhase: 'harness';
  readonly scope: PublicationScope;
  readonly releaseId: string;
  readonly destinationRoot: string;
  readonly durableStateRoot: string;
  readonly transactionWorkspaceRoot: string;
  readonly journalPath: string;
  readonly markerPath: string;
  readonly backupRoot: string;
  readonly selectedTargets: readonly string[];
  readonly projectIdentity: string | null;
  readonly lockPaths: readonly string[];
  readonly lockOrder: readonly string[];
  readonly retention: TransactionRetention;
  readonly bindings: readonly string[];
  readonly operations: readonly PlannedPublicationOperation[];
}

export function publicationStateRoot(homeRoot: string): string {
  return join(resolve(homeRoot), PUBLICATION_STATE_DIRECTORY);
}
export function markerPath(stateRoot: string): string {
  return join(stateRoot, 'release-marker.json');
}
export function projectStateRoot(context: InvocationContext, identity: string): string {
  return join(resolve(context.stateRoot), 'project-publication', identity);
}

function fail(
  code: 'PUBLICATION_FAILED' | 'ROLLBACK_FAILED' | 'RECOVERY_FAILED' | 'CAS_CONFLICT' | 'PATH_UNSAFE' = 'PUBLICATION_FAILED',
  detail?: string
): never {
  throw new ControlPlaneError(code, detail);
}
function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) fail();
}
function sameSnapshot(left: PublicationNodeSnapshot, right: PublicationNodeSnapshot): boolean {
  const keys = ['present', 'kind', 'device', 'inode', 'size', 'hash'] as const;
  return keys.every((key) => left[key] === right[key]);
}
function assertBefore(operation: PlannedPublicationOperation): void {
  if (!sameSnapshot(publicationSnapshot(operation.destination), operation.beforeSnapshot)) fail('CAS_CONFLICT');
}

function markerManagedOwnership(
  marker: Record<string, unknown> | null, phase: 'shared' | 'harness'
): PriorManagedOwnership {
  const record = marker?.schema_version === 2 || marker?.schema_version === 3
    ? publicationMarkerRecord(marker, phase) : marker;
  const value = record?.managed_paths;
  if (value === undefined) return Object.freeze({});
  if (!isPlainObject(value)) fail('RECOVERY_FAILED');
  if (marker?.schema_version === 2 || marker?.schema_version === 3) return value as PriorManagedOwnership;
  return Object.freeze({});
}
export function homePriorOwnership(marker: Record<string, unknown> | null): PriorManagedOwnership {
  if (marker?.schema_version === 2 || marker?.schema_version === 3) return markerManagedOwnership(marker, 'harness');
  if (marker?.transaction_type === 'target-publication') {
    if (marker.status !== 'complete' && marker.status !== 'recovered') fail('RECOVERY_FAILED');
    const selected = publicationStateTargets(marker.selected_targets, true);
    const layout = publicationStateLayout(marker.binding_order, selected, 'home', true);
    return publicationFlatOwnership(marker.managed_paths, selected, 'home', layout.generation);
  }
  return Object.freeze({});
}
export function projectPriorOwnership(marker: Record<string, unknown> | null): PriorManagedOwnership {
  if (marker?.schema_version === 2 || marker?.schema_version === 3) return markerManagedOwnership(marker, 'harness');
  if (marker === null || marker.managed_paths === undefined) return Object.freeze({});
  const selected = publicationStateTargets(marker.selected_targets);
  const layout = publicationStateLayout(marker.binding_order, selected, 'project');
  return publicationFlatOwnership(marker.managed_paths, selected, 'project', layout.generation);
}

export function assertProjectMarkerBinding(
  marker: Record<string, unknown> | null, projectRoot: string, stateRoot: string, identity: string
): void {
  if (marker === null) return;
  if (marker.schema_version === 2 || marker.schema_version === 3) {
    if (marker.scope !== 'project') fail('PATH_UNSAFE');
    const record = publicationMarkerRecord(marker, 'harness');
    if (record === null
      || record.project_identity !== identity
      || record.destination_root !== resolve(projectRoot)
      || record.durable_state_root !== resolve(stateRoot)
      || typeof record.workspace_root !== 'string' || typeof record.workspace_name !== 'string'
      || resolve(record.workspace_root) !== join(resolve(projectRoot), record.workspace_name)) fail('PATH_UNSAFE');
    return;
  }
  if (marker.schema_version !== 1 || marker.transaction_type !== 'target-publication'
    || marker.scope !== 'project' || marker.project_identity !== identity
    || typeof marker.destination_root !== 'string' || typeof marker.durable_state_root !== 'string'
    || typeof marker.workspace_root !== 'string' || typeof marker.workspace_name !== 'string'
    || resolve(marker.destination_root) !== resolve(projectRoot)
    || resolve(marker.durable_state_root) !== resolve(stateRoot)
    || resolve(marker.workspace_root) !== join(resolve(projectRoot), marker.workspace_name)) fail('PATH_UNSAFE');
}

function assertSettledRecord(record: Record<string, unknown> | null): void {
  if (record !== null && record.status !== 'complete' && record.status !== 'recovered') {
    fail('RECOVERY_FAILED');
  }
}

function assertLegacyMarkerForScope(
  marker: Record<string, unknown> | null,
  scope: PublicationScope,
  destinationRoot: string,
  stateRoot: string,
  projectIdentity: string | null
): void {
  if (marker === null) return;
  const hasPhases = marker.schema_version === 2 || marker.schema_version === 3;
  if (scope === 'project') {
    assertProjectMarkerBinding(marker, destinationRoot, stateRoot, projectIdentity!);
    assertSettledRecord(hasPhases ? publicationMarkerRecord(marker, 'harness') : marker);
    return;
  }
  if (hasPhases) {
    if (marker.scope !== 'home') fail('PATH_UNSAFE');
    for (const phase of ['shared', 'harness'] as const) {
      const record = publicationMarkerRecord(marker, phase);
      if (record !== null && typeof record.destination_root === 'string'
        && resolve(record.destination_root) !== resolve(destinationRoot)) {
        fail('PATH_UNSAFE');
      }
      assertSettledRecord(record);
    }
    return;
  }
  if (marker.transaction_type === 'target-publication') {
    if (marker.scope !== undefined) fail('RECOVERY_FAILED');
    assertSettledRecord(marker);
    return;
  }
  if (marker.schema_version === 1) {
    if (marker.status === 'none') return;
    assertSettledRecord(marker);
  }
}

interface ScopedStateSnapshot {
  readonly ownership: OwnershipRecord | null;
  readonly priorManaged: PriorManagedOwnership;
  readonly intent: IntentRecord | null;
  readonly intentHashes: IntentHashesMap;
  readonly marker: Record<string, unknown> | null;
}

function readScopedState(
  stateRoot: string,
  scope: PublicationScope,
  destinationRoot: string,
  projectIdentity: string | null
): ScopedStateSnapshot {
  if (hasLegacyJournal(stateRoot)) fail('RECOVERY_FAILED');
  const intent = readOptionalIntent(stateRoot, scope, destinationRoot, projectIdentity);
  const existingOwnership = readOptionalOwnership(stateRoot, scope, destinationRoot, projectIdentity);
  const marker = readOptionalPublicationMarker(markerPath(stateRoot));
  assertLegacyMarkerForScope(marker, scope, destinationRoot, stateRoot, projectIdentity);
  const ownership = existingOwnership !== null
    ? existingOwnership
    : marker !== null
      ? seedOwnershipFromLegacyMarker(marker, scope, destinationRoot, projectIdentity)
      : null;
  return {
    ownership,
    priorManaged: toPriorManagedOwnership(ownership),
    intent,
    intentHashes: mergeIntentHashes(intent),
    marker
  };
}

function assertSelectedTargets(context: InvocationContext, selectedTargets: readonly string[]): void {
  const actualSorted = [...selectedTargets].sort();
  const expectedSorted = [...context.selectedTargetIds].sort();
  if (actualSorted.length !== expectedSorted.length
    || actualSorted.some((target, index) => target !== expectedSorted[index])) {
    throw new ControlPlaneError('PROTOCOL_INVALID');
  }
}
function assertPublishRequest(context: InvocationContext, request: PublishRequestPayload): void {
  if (request.scope !== 'home' && request.scope !== 'project') throw new ControlPlaneError('PROTOCOL_INVALID');
  if (request.changesMode !== undefined && !PUBLICATION_CHANGES_MODES.includes(request.changesMode)) {
    throw new ControlPlaneError('PROTOCOL_INVALID');
  }
  assertSelectedTargets(context, request.selectedTargets);
}
function assertScopeIdentityRequest(
  context: InvocationContext,
  scope: PublicationScope,
  projectIdentity: string | null
): void {
  if (scope !== 'home' && scope !== 'project') throw new ControlPlaneError('PROTOCOL_INVALID');
  if (scope === 'home' && projectIdentity !== null) throw new ControlPlaneError('PROTOCOL_INVALID');
  if (scope === 'project' && projectIdentity === null) throw new ControlPlaneError('PROTOCOL_INVALID');
  if (scope === 'project') {
    const identity = resolvePublicationProjectContext(context).projectIdentity;
    if (identity !== projectIdentity) throw new ControlPlaneError('PROTOCOL_INVALID');
  }
}
function assertRecoverRequest(context: InvocationContext, request: RecoverRequestPayload): void {
  assertScopeIdentityRequest(context, request.scope, request.projectIdentity);
}

function buildPhaseRecord(
  phase: 'harness',
  scope: PublicationScope,
  selectedTargets: DryRunPhaseRecord['selectedTargets'],
  bindingOrder: DryRunPhaseRecord['bindingOrder'],
  changeList: NonNullable<DryRunPhaseRecord['changes']>,
  changesMode: PublicationChangesMode
): DryRunPhaseRecord {
  const summaries = buildTargetSummaries(selectedTargets, scope, changeList);
  if (changesMode === 'full') {
    return Object.freeze({
      phase, scope, selectedTargets, bindingOrder, changesMode: 'full', summaries, changes: changeList
    });
  }
  return Object.freeze({
    phase, scope, selectedTargets, bindingOrder, changesMode: 'summary', summaries
  });
}

function createDryRunPayload(
  plan: PublicationPhasePlan,
  previousOwnership: PriorManagedOwnership,
  changesMode: PublicationChangesMode
): PublishDryRunResultPayload {
  const legacyLeftovers = detectLegacyLeftovers({
    scope: plan.scope,
    selectedTargets: plan.selectedTargets,
    destinationRoot: plan.destinationRoot,
    currentOwnership: plan.managedOwnership,
    previousOwnership
  });
  return Object.freeze({
    scope: plan.scope,
    projectIdentity: plan.projectIdentity,
    buildManifestPath: plan.buildManifestPath,
    buildManifestDigest: plan.buildManifestDigest,
    phases: [buildPhaseRecord('harness', plan.scope, plan.selectedTargets, plan.bindingOrder, plan.changes, changesMode)] as const,
    legacyLeftovers
  });
}

function createApplyPayload(
  plan: PublicationPhasePlan,
  releaseId: string,
  previousOwnership: PriorManagedOwnership,
  scanLeftovers: boolean,
  changesMode: PublicationChangesMode
): PublishApplyResultPayload {
  const legacyLeftovers = scanLeftovers
    ? detectLegacyLeftovers({
        scope: plan.scope,
        selectedTargets: plan.selectedTargets,
        destinationRoot: plan.destinationRoot,
        currentOwnership: plan.managedOwnership,
        previousOwnership
      })
    : Object.freeze([]);
  const phase: ApplyPhaseRecord = Object.freeze({
    ...buildPhaseRecord('harness', plan.scope, plan.selectedTargets, plan.bindingOrder, plan.changes, changesMode),
    status: 'committed' as const,
    releaseId,
    retainedReleaseId: null
  });
  return Object.freeze({
    scope: plan.scope,
    projectIdentity: plan.projectIdentity,
    buildManifestPath: plan.buildManifestPath,
    buildManifestDigest: plan.buildManifestDigest,
    phases: [phase] as const,
    legacyLeftovers
  });
}

function assertApplyResultBudget(
  plan: PublicationPhasePlan, releaseId: string, changesMode: PublicationChangesMode
): void {
  const candidate = createApplyPayload(plan, releaseId, {}, false, changesMode);
  try {
    validatePublishApplyResultPayload(candidate);
    if (canonicalBytes(candidate).byteLength > MAX_PUBLICATION_RESULT_BYTES - 4096) fail('PUBLICATION_FAILED');
  } catch {
    fail('PUBLICATION_FAILED');
  }
}

function existingRealAncestor(path: string): string {
  let current = resolve(path);
  while (true) {
    try {
      lstatSync(current);
      assertRealDirectory(current);
      return current;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        if (error instanceof ControlPlaneError) throw error;
        fail('PATH_UNSAFE', `failed stating ancestor of "${path}" at "${current}": ${(error as Error).message}`);
      }
      const parent = dirname(current);
      if (parent === current) fail('PATH_UNSAFE', `reached filesystem root without finding ancestor for "${path}"`);
      current = parent;
    }
  }
}

function ensureHomeDirectory(homeRoot: string): string {
  const resolved = resolve(homeRoot);
  assertNoSymlinkAncestors(resolved);
  const existing = lstatSync(resolved, { throwIfNoEntry: false });
  if (existing === undefined) {
    try {
      mkdirSync(resolved, { recursive: true });
    } catch (error) {
      if (error instanceof ControlPlaneError) throw error;
      fail('PATH_UNSAFE');
    }
  }
  assertRealDirectory(resolved);
  return resolved;
}

function preflightStateVolume(stateRoot: string, destinationRoot: string): void {
  assertNoSymlinkAncestors(destinationRoot);
  assertRealDirectory(destinationRoot);
  assertNoSymlinkAncestors(stateRoot);
  const ancestor = existingRealAncestor(stateRoot);
  if (!sameVolume(destinationRoot, ancestor)) {
    fail('PATH_UNSAFE', `destinationRoot "${destinationRoot}" and stateRoot ancestor "${ancestor}" are on different volumes`);
  }
}

function removeEmptyStateDirectory(dir: string): void {
  try {
    rmdirSync(dir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTEMPTY' || code === 'EBUSY' || code === 'EPERM') return;
    throw error;
  }
}

function buildIntentRecord(
  plan: PublicationPhasePlan,
  releaseId: string,
  existingIntent: IntentRecord | null,
  priorIntentHashes: IntentHashesMap
): IntentRecord {
  const mergedTargets: Record<string, IntentTargetRecord> = { ...(existingIntent?.targets ?? {}) };
  for (const target of plan.selectedTargets) {
    const bindingOrder: string[] = [];
    const intendedHashes: Record<string, Record<string, readonly string[]>> = {};
    for (const bindingPlan of plan.bindings) {
      if (bindingPlan.target !== target) continue;
      if (!bindingOrder.includes(bindingPlan.binding)) bindingOrder.push(bindingPlan.binding);
      for (const op of bindingPlan.operations) {
        if (op.target !== target || op.cleanup === 'retired-binding') continue;
        if (isExcludedManagedPath(op.target, plan.scope, op.binding, op.relativePath)) continue;
        const digests: string[] = [];
        if ((op.action === 'create' || op.action === 'update' || op.action === 'noop')
          && op.intendedHash !== null) {
          digests.push(op.intendedHash);
        }
        if ((op.action === 'update' || op.action === 'delete')
          && typeof op.beforeSnapshot.hash === 'string'
          && isIntentHashMatch(priorIntentHashes, op.target, op.binding, op.relativePath, op.beforeSnapshot.hash)
          && !digests.includes(op.beforeSnapshot.hash)) {
          digests.push(op.beforeSnapshot.hash);
        }
        if (digests.length === 0) continue;
        intendedHashes[op.binding] ??= {};
        intendedHashes[op.binding][op.relativePath] = Object.freeze(digests.slice(0, 2));
      }
    }
    const frozenIntended: Record<string, Readonly<Record<string, readonly string[]>>> = {};
    for (const [binding, files] of Object.entries(intendedHashes)) {
      frozenIntended[binding] = Object.freeze(files);
    }
    mergedTargets[target] = Object.freeze({
      binding_order: Object.freeze(bindingOrder),
      intended_hashes: Object.freeze(frozenIntended)
    });
  }
  return Object.freeze({
    schema_version: 1,
    scope: plan.scope,
    project_identity: plan.projectIdentity,
    destination_root: resolve(plan.destinationRoot),
    release_id: releaseId,
    build_manifest_path: plan.buildManifestPath,
    build_manifest_digest: plan.buildManifestDigest,
    targets: Object.freeze(mergedTargets)
  });
}

function collectWrittenHashes(
  plan: PublicationPhasePlan
): Record<string, Record<string, Record<string, string | null>>> {
  const result: Record<string, Record<string, Record<string, string | null>>> = {};
  for (const bindingPlan of plan.bindings) {
    if (bindingPlan.target === 'gemini') continue;
    for (const op of bindingPlan.operations) {
      if (op.target === 'gemini' || op.cleanup === 'retired-binding') continue;
      if (op.action !== 'create' && op.action !== 'update' && op.action !== 'noop') continue;
      if (isExcludedManagedPath(op.target, plan.scope, op.binding, op.relativePath)) continue;
      result[op.target] ??= {};
      result[op.target][op.binding] ??= {};
      result[op.target][op.binding][op.relativePath] = op.intendedHash;
    }
  }
  return result;
}

function applyConvergent(
  plan: PublicationPhasePlan,
  stateRoot: string,
  releaseId: string,
  state: ScopedStateSnapshot,
  options: PublicationOptions
): void {
  if (plan.bindings.some(({ operations }) => operations.some(({ action }) => action === 'conflict'))) {
    fail('PUBLICATION_FAILED');
  }
  const work: PlannedPublicationOperation[] = [];
  for (const binding of plan.bindings) {
    for (const op of binding.operations) {
      if (op.action !== 'noop' && op.action !== 'preserve') work.push(op);
    }
  }
  if (work.length > 0) {
    const intentRecord = buildIntentRecord(plan, releaseId, state.intent, state.intentHashes);
    writeIntentAtomic(stateRoot, intentRecord);
  }
  const touchedDirs = new Set<string>();
  let workIndex = 0;
  try {
    for (const [bindingIndex, binding] of plan.bindings.entries()) {
      options.hooks?.beforeBinding?.(binding.binding, bindingIndex);
      for (const operation of binding.operations) {
        if (operation.action === 'noop' || operation.action === 'preserve') continue;
        checkAbort(options.abortSignal);
        options.hooks?.beforeOperation?.(operation, workIndex);
        assertBefore(operation);
        if (operation.action === 'delete') {
          if (operation.beforeSnapshot.kind !== 'file') fail('PATH_UNSAFE');
          unlinkSync(operation.destination);
          touchedDirs.add(dirname(operation.destination));
        } else {
          const content = operation.content;
          if (content === null) fail('PUBLICATION_FAILED');
          if (content.byteLength > MAX_PUBLICATION_FILE_BYTES) fail('PUBLICATION_FAILED');
          writeAtomicProjectionFile(operation.destination, content, {
            executable: operation.executable ?? false,
            syncDir: false
          });
          touchedDirs.add(dirname(operation.destination));
        }
        options.hooks?.afterOperation?.(operation, workIndex);
        workIndex += 1;
      }
      options.hooks?.afterBinding?.(binding.binding, bindingIndex);
    }
    for (const dir of touchedDirs) syncDirectory(dir);
  } catch (error) {
    if (error instanceof ControlPlaneError) throw error;
    fail('PUBLICATION_FAILED');
  }

  const writtenHashes = collectWrittenHashes(plan);
  const { managedHashes, legacyOwnership } = fromManagedOwnership(
    plan.scope, plan.selectedTargets, plan.managedOwnership, writtenHashes, state.ownership
  );
  const selectedTargets = Object.keys(managedHashes) as PublicationPlan['selectedTargets'][number][];
  const bindingOrderSet = new Set<string>();
  if (state.ownership !== null) {
    for (const binding of state.ownership.binding_order) {
      const stillOwned = Object.values(managedHashes).some((targetMap) => Object.hasOwn(targetMap, binding));
      if (stillOwned) bindingOrderSet.add(binding);
    }
  }
  for (const binding of plan.bindingOrder) bindingOrderSet.add(binding);
  const ownershipRecord: OwnershipRecord = Object.freeze({
    schema_version: 4,
    scope: plan.scope,
    project_identity: plan.projectIdentity,
    destination_root: resolve(plan.destinationRoot),
    release_id: releaseId,
    selected_targets: Object.freeze(selectedTargets),
    binding_order: Object.freeze([...bindingOrderSet]),
    managed_hashes: managedHashes,
    ...(legacyOwnership !== undefined ? { legacy_ownership: legacyOwnership } : {}),
    build_manifest_path: plan.buildManifestPath,
    build_manifest_digest: plan.buildManifestDigest,
    status: 'complete'
  });
  writeOwnershipAtomic(stateRoot, ownershipRecord);
  if (state.intent !== null) {
    const remainingTargets: Record<string, IntentTargetRecord> = {};
    for (const [targetName, targetRecord] of Object.entries(state.intent.targets)) {
      if (!plan.selectedTargets.includes(targetName as PublicationPlan['selectedTargets'][number])) {
        remainingTargets[targetName] = targetRecord;
      }
    }
    if (Object.keys(remainingTargets).length > 0) {
      writeIntentAtomic(stateRoot, Object.freeze({
        ...state.intent,
        targets: Object.freeze(remainingTargets)
      }));
    } else {
      deleteIntent(stateRoot);
    }
  } else if (work.length > 0) {
    deleteIntent(stateRoot);
  }
  if (state.marker !== null) {
    const legacyWorkspaces = collectMarkerWorkspaces(state.marker, stateRoot, plan.destinationRoot, plan.scope);
    deleteLegacyTransientFiles(stateRoot, true, false);
    for (const workspace of legacyWorkspaces) {
      try { removeLegacyWorkspaceTree(workspace, plan.scope === 'project' ? plan.destinationRoot : stateRoot, plan.scope); }
      catch { /* best-effort cleanup */ }
    }
  } else if (existsSync(join(stateRoot, LEGACY_CLEANUP_FILE))) {
    try { unlinkSync(join(stateRoot, LEGACY_CLEANUP_FILE)); } catch { /* best-effort cleanup */ }
  }
}

export function publishDryRun(
  context: InvocationContext,
  request: PublishRequestPayload = { scope: 'home', selectedTargets: context.selectedTargetIds }
): PublishDryRunResultPayload {
  assertPublishRequest(context, request);
  const changesMode = request.changesMode ?? 'summary';
  if (request.scope === 'project') {
    const projectContext = resolvePublicationProjectContext(context);
    const identity = projectContext.projectIdentity;
    const projectState = projectStateRoot(context, identity);
    assertNoSymlinkAncestors(projectState);
    const state = readScopedState(projectState, 'project', projectContext.canonicalRoot, identity);
    const plans = createPublicationPlanSet(context, {
      scope: 'project',
      priorManagedOwnership: state.priorManaged,
      intentHashes: state.intentHashes
    });
    return createDryRunPayload(plans.harness, state.priorManaged, changesMode);
  }
  const stateRoot = publicationStateRoot(context.homeRoot);
  assertNoSymlinkAncestors(context.homeRoot);
  assertNoSymlinkAncestors(stateRoot);
  const state = readScopedState(stateRoot, 'home', context.homeRoot, null);
  const plans = createPublicationPlanSet(context, {
    scope: 'home',
    priorManagedOwnership: state.priorManaged,
    intentHashes: state.intentHashes
  });
  return createDryRunPayload(plans.harness, state.priorManaged, changesMode);
}

export function publishApply(
  context: InvocationContext, options: PublicationOptions = {},
  request: PublishRequestPayload = { scope: 'home', selectedTargets: context.selectedTargetIds }
): PublishApplyResultPayload {
  assertPublishRequest(context, request);
  const changesMode = request.changesMode ?? 'summary';
  if (request.scope === 'project') {
    const projectContext = resolvePublicationProjectContext(context);
    const identity = projectContext.projectIdentity;
    const projectState = projectStateRoot(context, identity);
    const projectParent = dirname(projectState);
    assertNoSymlinkAncestors(projectContext.canonicalRoot);
    assertRealDirectory(projectContext.canonicalRoot);
    assertNoSymlinkAncestors(projectState);
    const createdState = !existsSync(projectState);
    const createdParent = !existsSync(projectParent);
    let committed = false;
    try {
      return withPublishLock(projectState, () => {
        const state = readScopedState(projectState, 'project', projectContext.canonicalRoot, identity);
        const build = timed(options, 'verify', () => resolveCurrentPublicationBuild({
          packageRoot: context.packageRoot, canonicalSourceRoot: context.canonicalSourceRoot,
          targetRegistryPath: context.registryPath,
          selectedTargets: context.selectedTargetIds, mode: 'consumer'
        }));
        const plans = timed(options, 'plan', () => createPublicationPlanSet(context, {
          scope: 'project', build,
          priorManagedOwnership: state.priorManaged,
          intentHashes: state.intentHashes
        }));
        const releaseId = randomUUID().replaceAll('-', '');
        assertApplyResultBudget(plans.harness, releaseId, changesMode);
        timed(options, 'apply', () => applyConvergent(plans.harness, projectState, releaseId, state, options));
        committed = true;
        return createApplyPayload(plans.harness, releaseId, state.priorManaged, true, changesMode);
      });
    } finally {
      if (createdState && !committed) {
        removeEmptyStateDirectory(projectState);
        if (createdParent) removeEmptyStateDirectory(projectParent);
      }
    }
  }
  const stateRoot = publicationStateRoot(context.homeRoot);
  ensureHomeDirectory(context.homeRoot);
  preflightStateVolume(stateRoot, context.homeRoot);
  return withPublishLock(stateRoot, () => {
    if (!sameVolume(stateRoot, context.homeRoot)) {
      fail('PATH_UNSAFE', `stateRoot "${stateRoot}" and homeRoot "${context.homeRoot}" are on different volumes`);
    }
    const state = readScopedState(stateRoot, 'home', context.homeRoot, null);
    const build = timed(options, 'verify', () => resolveCurrentPublicationBuild({
      packageRoot: context.packageRoot, canonicalSourceRoot: context.canonicalSourceRoot,
      targetRegistryPath: context.registryPath,
      selectedTargets: context.selectedTargetIds, mode: 'consumer'
    }));
    const plans = timed(options, 'plan', () => createPublicationPlanSet(context, {
      scope: 'home', build,
      priorManagedOwnership: state.priorManaged,
      intentHashes: state.intentHashes
    }));
    const releaseId = randomUUID().replaceAll('-', '');
    assertApplyResultBudget(plans.harness, releaseId, changesMode);
    timed(options, 'apply', () => applyConvergent(plans.harness, stateRoot, releaseId, state, options));
    return createApplyPayload(plans.harness, releaseId, state.priorManaged, true, changesMode);
  });
}

function collectSweepHarnessRoots(
  scope: PublicationScope,
  ownership: OwnershipRecord | null,
  intent: IntentRecord | null,
  corruptTransient: boolean
): readonly string[] {
  const roots = new Set<string>();
  if (ownership !== null) {
    for (const bindings of Object.values(ownership.managed_hashes)) {
      for (const binding of Object.keys(bindings)) roots.add(binding);
    }
    if (ownership.legacy_ownership) {
      for (const bindings of Object.values(ownership.legacy_ownership)) {
        for (const binding of Object.keys(bindings)) roots.add(binding);
      }
    }
  }
  if (intent !== null) {
    for (const targetRecord of Object.values(intent.targets)) {
      for (const binding of targetRecord.binding_order) roots.add(binding);
    }
  }
  if (corruptTransient) {
    const table = scope === 'home' ? PUBLICATION_TARGET_BINDINGS : PUBLICATION_PROJECT_TARGET_BINDINGS;
    for (const bindings of Object.values(table)) {
      for (const binding of bindings) roots.add(binding);
    }
  }
  return [...roots];
}

export function cleanPublication(
  context: InvocationContext,
  request: CleanRequestPayload = { scope: 'home', projectIdentity: null }
): CleanResultPayload {
  assertScopeIdentityRequest(context, request.scope, request.projectIdentity);
  const destinationRoot = request.scope === 'project'
    ? resolvePublicationProjectContext(context).canonicalRoot
    : resolve(context.homeRoot);
  const stateRoot = request.scope === 'project'
    ? projectStateRoot(context, request.projectIdentity!)
    : publicationStateRoot(context.homeRoot);

  assertNoSymlinkAncestors(destinationRoot);
  assertNoSymlinkAncestors(stateRoot);
  const stateStat = lstatSync(stateRoot, { throwIfNoEntry: false });
  if (stateStat === undefined) {
    return Object.freeze({
      scope: request.scope,
      projectIdentity: request.projectIdentity,
      action: 'none',
      adoptedCount: 0,
      removedTempCount: 0,
      removedLegacyCount: 0
    });
  }
  if (stateStat.isSymbolicLink() || !stateStat.isDirectory()) fail('PATH_UNSAFE');

  return withPublishLock(stateRoot, () => {
    const existingOwnership = readOptionalOwnership(stateRoot, request.scope, destinationRoot, request.projectIdentity);

    // Fail closed on corrupt release-marker.json (never delete a corrupt ownership ledger).
    const marker = readOptionalPublicationMarker(markerPath(stateRoot));
    if (marker !== null) {
      if (request.scope === 'project') {
        assertProjectMarkerBinding(marker, destinationRoot, stateRoot, request.projectIdentity!);
      } else if (marker.schema_version === 2 || marker.schema_version === 3) {
        if (marker.scope !== 'home') fail('PATH_UNSAFE');
        for (const phase of ['shared', 'harness'] as const) {
          const record = publicationMarkerRecord(marker, phase);
          if (record !== null && typeof record.destination_root === 'string'
            && resolve(record.destination_root) !== resolve(destinationRoot)) {
            fail('PATH_UNSAFE');
          }
        }
      } else if (marker.transaction_type === 'target-publication' && marker.scope !== undefined) {
        fail('PATH_UNSAFE');
      }
    }

    let corruptTransient = false;
    let intent: IntentRecord | null = null;
    try {
      intent = readOptionalIntent(stateRoot, request.scope, destinationRoot, request.projectIdentity);
    } catch (error) {
      if (error instanceof ControlPlaneError && error.code === 'PATH_UNSAFE') throw error;
      intent = null;
      corruptTransient = true;
    }

    let seedOwnership = existingOwnership;
    if (seedOwnership === null && marker !== null) {
      seedOwnership = seedOwnershipFromLegacyMarker(marker, request.scope, destinationRoot, request.projectIdentity);
    }

    const journalResult = importLegacyJournalForClean(
      stateRoot, request.scope, destinationRoot, request.projectIdentity, seedOwnership
    );
    if (journalResult.corrupt) corruptTransient = true;
    let currentOwnership = journalResult.seedOwnership;
    let adoptedCount = journalResult.adoptedCount;
    let hashUpdated = journalResult.hashUpdated;

    const intentAdopted = adoptIntentMatches(
      currentOwnership, intent, destinationRoot, request.scope, request.projectIdentity
    );
    currentOwnership = intentAdopted.ownership;
    adoptedCount += intentAdopted.adoptedCount;
    hashUpdated = hashUpdated || intentAdopted.hashUpdated;

    if (currentOwnership !== null && countOwnedPaths(currentOwnership) > 0
      && (existingOwnership === null || adoptedCount > 0 || hashUpdated)) {
      writeOwnershipAtomic(stateRoot, currentOwnership);
    }

    let removedLegacyCount = deleteLegacyTransientFiles(stateRoot, marker !== null);
    const workspaceBase = request.scope === 'project' ? destinationRoot : stateRoot;
    const workspaceSet = new Set<string>([
      ...collectMarkerWorkspaces(marker, stateRoot, destinationRoot, request.scope),
      ...journalResult.workspaces
    ]);
    for (const workspace of workspaceSet) {
      try {
        if (removeLegacyWorkspaceTree(workspace, workspaceBase, request.scope)) removedLegacyCount += 1;
      } catch (error) {
        if (error instanceof ControlPlaneError && error.code === 'PATH_UNSAFE') throw error;
        /* best-effort workspace removal */
      }
    }

    const harnessRoots = collectSweepHarnessRoots(request.scope, currentOwnership, intent, corruptTransient);
    const removedTempCount = sweepEvcrateTempFiles(stateRoot, destinationRoot, request.scope, harnessRoots);
    const didWork = adoptedCount > 0 || hashUpdated || removedTempCount > 0 || removedLegacyCount > 0;
    return Object.freeze({
      scope: request.scope,
      projectIdentity: request.projectIdentity,
      action: didWork ? 'cleaned' : 'none',
      adoptedCount,
      removedTempCount,
      removedLegacyCount
    });
  });
}

export function recoverPublication(
  context: InvocationContext,
  request: RecoverRequestPayload = { scope: 'home', projectIdentity: null, releaseId: null }
): RecoverResultPayload {
  assertRecoverRequest(context, request);
  if (request.releaseId !== null) throw new ControlPlaneError('PROTOCOL_INVALID');
  const cleaned = cleanPublication(context, {
    scope: request.scope,
    projectIdentity: request.projectIdentity
  });
  return Object.freeze({
    scope: request.scope,
    projectIdentity: request.projectIdentity,
    action: cleaned.action,
    phases: Object.freeze([])
  });
}

export interface PublicationHandler {
  publishDryRun(
    context: InvocationContext, request?: PublishRequestPayload
  ): PublishDryRunResultPayload | Promise<PublishDryRunResultPayload>;
  publishApply(
    context: InvocationContext, options?: PublicationOptions, request?: PublishRequestPayload
  ): PublishApplyResultPayload | Promise<PublishApplyResultPayload>;
  recover(
    context: InvocationContext, request?: RecoverRequestPayload
  ): RecoverResultPayload | Promise<RecoverResultPayload>;
  clean?(
    context: InvocationContext, request?: CleanRequestPayload
  ): CleanResultPayload | Promise<CleanResultPayload>;
}

export const defaultPublicationHandler: PublicationHandler = Object.freeze({
  publishDryRun,
  publishApply,
  recover: recoverPublication,
  clean: cleanPublication
});
