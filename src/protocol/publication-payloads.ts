import { createHash } from 'node:crypto';
import { canonicalJson, isPlainObject, type JsonValue } from './json.js';
import { REPLACED_SETTINGS } from './replaced-settings.js';
import {
  assertExactKeys, assertSafeBoundedJson, boundedText, normalizeTarget,
  validateOpaque, PERSISTED_TARGETS, type PersistedTarget
} from './validation.js';
import { normalizeRelativePath } from '../filesystem/paths.js';
import {
  asPayloadObject, invalidResourcePayload, validateHash, validateTargetList
} from './resource-payload-validation.js';

export const PUBLICATION_SCOPES = Object.freeze(['home', 'project'] as const);
export type PublicationScope = typeof PUBLICATION_SCOPES[number];
export const PUBLICATION_PHASES = Object.freeze(['harness'] as const);
export type PublicationPhase = typeof PUBLICATION_PHASES[number];
export const PUBLICATION_APPLY_STATUSES = Object.freeze(['committed'] as const);
export type PublicationApplyStatus = typeof PUBLICATION_APPLY_STATUSES[number];
export const PUBLICATION_CHANGES_MODES = Object.freeze(['summary', 'full'] as const);
export type PublicationChangesMode = typeof PUBLICATION_CHANGES_MODES[number];
export const MAX_SUMMARY_CONFLICTS = 500;
export const MAX_SUMMARY_REPLACED_SETTINGS = 50;
export const MAX_SUMMARY_DELETIONS = 50;

export const PUBLICATION_CHANGE_ACTIONS = Object.freeze([
  'create', 'update', 'delete', 'preserve', 'merge-create', 'merge-update', 'noop', 'conflict'
] as const);
export type PublicationChangeAction = typeof PUBLICATION_CHANGE_ACTIONS[number];
export type PublicationTarget = PersistedTarget;

export const PUBLICATION_BINDING_ORDER = Object.freeze([
  '.agents/skills', '.codex', '.pi', '.gemini/config', '.omp', '.claude', '.copilot', '.evcrate-vscode'
] as const);
export const PUBLICATION_TARGET_BINDINGS = Object.freeze({
  codex: Object.freeze(['.agents/skills', '.codex']),
  pi: Object.freeze(['.pi']),
  antigravity: Object.freeze(['.gemini/config']),
  omp: Object.freeze(['.omp']),
  claude: Object.freeze(['.claude']),
  copilot: Object.freeze(['.copilot']),
  vscode: Object.freeze(['.evcrate-vscode'])
});
export const PUBLICATION_PROJECT_TARGET_BINDINGS = Object.freeze({
  claude: Object.freeze(['.claude']),
  codex: Object.freeze(['.codex', '.agents/skills', 'AGENTS.md']),
  antigravity: Object.freeze(['.antigravity', '.agents/hooks.json', '.agents/rules/evcrate-antigravity.md']),
  pi: Object.freeze(['.pi']),
  omp: Object.freeze(['.omp']),
  copilot: Object.freeze(['.copilot', '.github/copilot-instructions.md']),
  vscode: Object.freeze(['.evcrate-vscode'])
});
export const PUBLICATION_LOCAL_ROOTS = Object.freeze([
  '.evcrate/bin', '.agents/skills', '.codex', '.antigravity', '.pi', '.omp', '.claude', '.copilot', '.evcrate-vscode'
] as const);
export const MAX_PUBLICATION_RESULT_BYTES = 2 * 1024 * 1024;
export const MAX_PUBLICATION_STATE_BYTES = 64 * 1024 * 1024;
export const PUBLICATION_TARGET_LOCAL_ROOTS = Object.freeze({
  codex: Object.freeze(['.codex', '.agents/skills']),
  pi: Object.freeze(['.pi']),
  antigravity: Object.freeze(['.antigravity']),
  omp: Object.freeze(['.omp']),
  claude: Object.freeze(['.claude']),
  copilot: Object.freeze(['.copilot']),
  vscode: Object.freeze(['.evcrate-vscode'])
});
export const MAX_PUBLICATION_CHANGES = 100_000;
export const MAX_PUBLICATION_BINDINGS = 256;
export const MAX_PUBLICATION_RELEASE_ID_BYTES = 256;

// Input-only layouts recorded by 768fbb5e before the seven-target cutover.
// Never use these tables to select a build or grant new publication bindings.
export type PublicationStateTarget = PersistedTarget | 'gemini';
export type PublicationStateGeneration = 'current' | 'predecessor';
export type PublicationStateOwnership = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;
const PREDECESSOR_HOME_BINDINGS = Object.freeze({
  gemini: Object.freeze(['.gemini']), codex: Object.freeze(['.agents', '.codex']), pi: Object.freeze(['.pi']),
  antigravity: Object.freeze(['.gemini/config']), omp: Object.freeze(['.omp']), claude: Object.freeze(['.claude']),
  copilot: Object.freeze(['.copilot']), vscode: Object.freeze(['.evcrate-vscode'])
});
const PREDECESSOR_PROJECT_BINDINGS = Object.freeze({
  claude: Object.freeze(['.claude']), codex: Object.freeze(['.codex', '.agents', 'AGENTS.md']),
  gemini: Object.freeze(['.gemini', 'GEMINI.md']), antigravity: Object.freeze(['.antigravity']),
  pi: Object.freeze(['.pi']), omp: Object.freeze(['.omp']),
  copilot: Object.freeze(['.copilot']), vscode: Object.freeze(['.evcrate-vscode'])
});
const PREDECESSOR_BINDING_ORDER = [
  '.evcrate/bin', '.gemini', '.agents', '.codex', '.pi', '.gemini/config',
  '.omp', '.claude', '.copilot', '.evcrate-vscode'
] as const;
const NO_STATE_BINDINGS: readonly string[] = Object.freeze([]);

export function publicationStateTarget(value: unknown): PublicationStateTarget {
  if (value === 'gemini') return value;
  if (typeof value !== 'string' || !PERSISTED_TARGETS.includes(value as PersistedTarget)) invalidResourcePayload();
  return value as PersistedTarget;
}
export function publicationStateTargets(value: unknown, allowEmpty = false): readonly PublicationStateTarget[] {
  if (!Array.isArray(value) || (!allowEmpty && value.length === 0)
    || value.length > PERSISTED_TARGETS.length + 1) invalidResourcePayload();
  const result = value.map(publicationStateTarget);
  if (new Set(result).size !== result.length) invalidResourcePayload();
  return Object.freeze(result);
}
export function publicationStateBindings(
  target: PublicationStateTarget, scope: PublicationScope, generation: PublicationStateGeneration
): readonly string[] {
  if (generation === 'predecessor') {
    return scope === 'home' ? PREDECESSOR_HOME_BINDINGS[target] : PREDECESSOR_PROJECT_BINDINGS[target];
  }
  if (target === 'gemini') return NO_STATE_BINDINGS;
  return scope === 'home' ? PUBLICATION_TARGET_BINDINGS[target] : PUBLICATION_PROJECT_TARGET_BINDINGS[target];
}
export function publicationStateLayout(
  value: unknown, selected: readonly PublicationStateTarget[], scope: PublicationScope, shared = false
): { readonly generation: PublicationStateGeneration; readonly bindingOrder: readonly string[] } {
  if (!Array.isArray(value) || value.length > MAX_PUBLICATION_BINDINGS) invalidResourcePayload();
  const bindings = value.map(normalizeRelativePath);
  for (const generation of ['current', 'predecessor'] as const) {
    if (generation === 'current' && selected.includes('gemini')) continue;
    const wanted = selected.flatMap((target) => publicationStateBindings(target, scope, generation));
    if (shared) wanted.unshift('.evcrate/bin');
    if (new Set(wanted).size !== wanted.length) invalidResourcePayload();
    const expected = scope === 'home'
      ? (generation === 'current'
          ? (shared ? ['.evcrate/bin', ...PUBLICATION_BINDING_ORDER] : PUBLICATION_BINDING_ORDER)
          : PREDECESSOR_BINDING_ORDER)
        .filter((binding) => wanted.includes(binding))
      : wanted;
    if (bindings.length === expected.length && bindings.every((binding, index) => binding === expected[index])) {
      return Object.freeze({ generation, bindingOrder: Object.freeze(bindings) });
    }
  }
  invalidResourcePayload();
}
export function publicationStateLocalRoot(binding: string, scope: PublicationScope): string {
  return scope === 'home' && binding === '.gemini/config' ? '.antigravity' : binding;
}
export function publicationStateDestination(binding: string, path: string, scope: PublicationScope): string {
  const document = scope === 'project' && [
    'AGENTS.md', 'GEMINI.md', '.agents/hooks.json', '.agents/rules/evcrate-antigravity.md',
    '.github/copilot-instructions.md'
  ].includes(binding);
  if (document && path !== binding) invalidResourcePayload();
  return document ? binding : `${binding}/${path}`;
}
function stateOwnership(
  value: unknown, scope: PublicationScope, generation: PublicationStateGeneration
): PublicationStateOwnership {
  if (!isPlainObject(value)) invalidResourcePayload();
  const result: Record<string, Record<string, readonly string[]>> = {};
  const destinations = new Set<string>();
  for (const [rawTarget, rawBindings] of Object.entries(value)) {
    const target = publicationStateTarget(rawTarget);
    if (!isPlainObject(rawBindings)) invalidResourcePayload();
    const allowed = publicationStateBindings(target, scope, generation);
    const inherited = generation === 'current'
      ? publicationStateBindings(target, scope, 'predecessor') : NO_STATE_BINDINGS;
    const bindings: Record<string, readonly string[]> = {};
    for (const [binding, rawPaths] of Object.entries(rawBindings)) {
      if ((!allowed.includes(binding) && !inherited.includes(binding)) || !Array.isArray(rawPaths)) invalidResourcePayload();
      const paths = rawPaths.map((rawPath) => {
        const path = normalizeRelativePath(rawPath);
        const destination = publicationStateDestination(binding, path, scope);
        if (destinations.has(destination)) invalidResourcePayload();
        destinations.add(destination);
        return path;
      });
      bindings[binding] = Object.freeze(paths);
    }
    result[target] = Object.freeze(bindings);
  }
  return Object.freeze(result);
}
export function publicationStateOwnership(
  value: unknown, previousValue: unknown, selected: readonly PublicationStateTarget[],
  scope: PublicationScope, generation: PublicationStateGeneration
): { readonly managed: PublicationStateOwnership; readonly previous: PublicationStateOwnership } {
  const previous = stateOwnership(previousValue, scope, generation);
  const managed = stateOwnership(value, scope, generation);
  for (const [targetName, bindings] of Object.entries(managed)) {
    const target = publicationStateTarget(targetName);
    const active = selected.includes(target)
      ? publicationStateBindings(target, scope, generation) : NO_STATE_BINDINGS;
    for (const [binding, paths] of Object.entries(bindings)) {
      if (active.includes(binding)) continue;
      const inherited = previous[target]?.[binding];
      if (inherited === undefined || paths.some((path) => !inherited.includes(path))) invalidResourcePayload();
    }
    if (!selected.includes(target) && previous[target] === undefined) invalidResourcePayload();
  }
  return Object.freeze({ managed, previous });
}
export function publicationFlatOwnership(
  value: unknown, selected: readonly PublicationStateTarget[],
  scope: PublicationScope, generation: PublicationStateGeneration
): PublicationStateOwnership {
  if (!isPlainObject(value)) invalidResourcePayload();
  const result: Record<string, Record<string, readonly string[]>> = {};
  for (const [root, paths] of Object.entries(value)) {
    if (!Array.isArray(paths)) invalidResourcePayload();
    if (scope === 'home' && root === '.evcrate/bin') {
      if (paths.length !== 0) invalidResourcePayload();
      continue;
    }
    const owners = selected.flatMap((target) =>
      publicationStateBindings(target, scope, generation)
        .filter((binding) => publicationStateLocalRoot(binding, scope) === root)
        .map((binding) => ({ target, binding })));
    if (owners.length !== 1) invalidResourcePayload();
    const { target, binding } = owners[0];
    result[target] ??= {};
    result[target][binding] = paths;
  }
  return stateOwnership(result, scope, generation);
}

export interface PublishRequestPayload {
  readonly scope: PublicationScope;
  readonly selectedTargets: readonly PersistedTarget[];
  readonly changesMode?: PublicationChangesMode;
}
export interface CleanRequestPayload {
  readonly scope: PublicationScope;
  readonly projectIdentity: string | null;
}
export interface CleanResultPayload {
  readonly scope: PublicationScope;
  readonly projectIdentity: string | null;
  readonly action: 'none' | 'cleaned';
  readonly adoptedCount: number;
  readonly removedTempCount: number;
  readonly removedLegacyCount: number;
}
export interface RecoverRequestPayload {
  readonly scope: PublicationScope;
  readonly projectIdentity: string | null;
  readonly releaseId: string | null;
}
export type PublicationRequestPayload = PublishRequestPayload | CleanRequestPayload | RecoverRequestPayload;

export interface PublicationChange {
  readonly target: PublicationTarget;
  readonly path: string;
  readonly action: PublicationChangeAction;
  readonly beforeHash: string | null;
  readonly intendedHash: string | null;
}
export type TargetSummaryCounts = Readonly<Record<PublicationChangeAction, number>>;
export interface TargetSummaryRecord {
  readonly target: PublicationTarget;
  readonly counts: TargetSummaryCounts;
  readonly conflicts: readonly string[];
  readonly conflictsTotal: number;
  readonly replacedSettings: readonly string[];
  readonly replacedSettingsTotal: number;
  readonly deletions: readonly string[];
  readonly deletionsTotal: number;
  readonly targetDigest: string;
}
export interface DryRunPhaseRecord {
  readonly phase: PublicationPhase;
  readonly scope: PublicationScope;
  readonly selectedTargets: readonly PersistedTarget[];
  readonly bindingOrder: readonly string[];
  readonly changesMode?: PublicationChangesMode;
  readonly summaries?: readonly TargetSummaryRecord[];
  readonly changes?: readonly PublicationChange[];
}
export interface ApplyPhaseRecord extends DryRunPhaseRecord {
  readonly status: PublicationApplyStatus;
  readonly releaseId: string | null;
  readonly retainedReleaseId: string | null;
}
export interface PublishDryRunResultPayload {
  readonly scope: PublicationScope;
  readonly projectIdentity: string | null;
  readonly buildManifestPath: string;
  readonly buildManifestDigest: string;
  readonly phases: readonly [DryRunPhaseRecord];
  readonly legacyLeftovers?: readonly LegacyLeftoverRecord[];
}
export const LEGACY_LEFTOVER_KINDS = Object.freeze([
  'command', 'agent', 'skill', 'style', 'instruction'
] as const);
export type LegacyLeftoverKind = typeof LEGACY_LEFTOVER_KINDS[number];

export interface LegacyLeftoverRecord {
  readonly target: PublicationStateTarget;
  readonly path: string;
  readonly kind: LegacyLeftoverKind;
}

export interface PublishApplyResultPayload {
  readonly scope: PublicationScope;
  readonly projectIdentity: string | null;
  readonly buildManifestPath: string;
  readonly buildManifestDigest: string;
  readonly phases: readonly [ApplyPhaseRecord];
  readonly legacyLeftovers?: readonly LegacyLeftoverRecord[];
}
export interface RecoveryPhaseRecord {
  readonly phase: 'shared' | 'harness';
  readonly scope: PublicationScope;
  readonly releaseId: string;
  readonly action: 'rolled-back' | 'finalized';
  readonly selectedTargets: readonly PublicationStateTarget[];
  readonly bindingOrder: readonly string[];
}
export interface RecoverResultPayload {
  readonly scope: PublicationScope;
  readonly projectIdentity: string | null;
  readonly action: 'none' | 'recovered' | 'cleaned';
  readonly phases: readonly RecoveryPhaseRecord[];
}

const FORBIDDEN_METADATA_SEGMENTS = new Set(['.git', '.gitmodules', '.gitattributes', '.github', '.gitlab', '.hg', '.svn']);
const PROJECT_IDENTITY = /^[a-f0-9]{64}$/u;
const PHASE_KEYS = ['phase', 'scope', 'selectedTargets', 'bindingOrder', 'changes'] as const;
const SUMMARY_PHASE_KEYS = ['phase', 'scope', 'selectedTargets', 'bindingOrder', 'changesMode', 'summaries'] as const;
const FULL_PHASE_KEYS = ['phase', 'scope', 'selectedTargets', 'bindingOrder', 'changesMode', 'summaries', 'changes'] as const;
const SUMMARY_KEYS = [
  'target', 'counts', 'conflicts', 'conflictsTotal', 'replacedSettings',
  'replacedSettingsTotal', 'deletions', 'deletionsTotal', 'targetDigest'
] as const;

function compareCodePoints(left: string, right: string): number {
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const a = left.codePointAt(i) as number;
    const b = right.codePointAt(j) as number;
    if (a !== b) return a - b;
    i += a > 0xffff ? 2 : 1;
    j += b > 0xffff ? 2 : 1;
  }
  return (i < left.length ? 1 : 0) - (j < right.length ? 1 : 0);
}

function digestTuples(tuples: readonly [string, string, string | null][]): string {
  const bytes = new TextEncoder().encode(`${canonicalJson(tuples)}\n`);
  return createHash('sha256').update(bytes).digest('hex');
}

function compareSummaryTuples(
  left: readonly [string, string, string | null],
  right: readonly [string, string, string | null]
): number {
  return compareCodePoints(left[0], right[0])
    || compareCodePoints(left[1], right[1])
    || compareCodePoints(left[2] ?? '', right[2] ?? '');
}

function emptyCounts(): Record<PublicationChangeAction, number> {
  return {
    create: 0, update: 0, delete: 0, preserve: 0,
    'merge-create': 0, 'merge-update': 0, noop: 0, conflict: 0
  };
}

/**
 * Builds deterministic compact per-target summaries for summary and full receipt modes.
 * Emits one record per selected target (empty targets hash canonicalJsonBytes([])), filters
 * REPLACED_SETTINGS on action === 'update' only, and hashes [path, action, intendedHash]
 * sorted with zero-alloc compareCodePoints.
 */
export function buildTargetSummaries(
  selectedTargets: readonly PersistedTarget[],
  scope: PublicationScope,
  changeList: readonly PublicationChange[]
): readonly TargetSummaryRecord[] {
  const grouped = new Map<PersistedTarget, PublicationChange[]>();
  for (const selected of selectedTargets) grouped.set(selected, []);
  for (const change of changeList) {
    const bucket = grouped.get(change.target);
    if (bucket !== undefined) bucket.push(change);
  }
  const summaries: TargetSummaryRecord[] = [];
  for (const selected of selectedTargets) {
    const targetChanges = grouped.get(selected) ?? [];
    const counts = emptyCounts();
    const conflicts: string[] = [];
    const deletions: string[] = [];
    const replacedSettings: string[] = [];
    const replacedSet = new Set(REPLACED_SETTINGS[selected][scope]);
    const tuples: [string, string, string | null][] = [];
    for (const change of targetChanges) {
      counts[change.action] += 1;
      if (change.action === 'conflict') conflicts.push(change.path);
      else if (change.action === 'delete') deletions.push(change.path);
      else if (change.action === 'update' && replacedSet.has(change.path)) replacedSettings.push(change.path);
      tuples.push([change.path, change.action, change.intendedHash]);
    }
    conflicts.sort(compareCodePoints);
    deletions.sort(compareCodePoints);
    replacedSettings.sort(compareCodePoints);
    tuples.sort(compareSummaryTuples);
    summaries.push(Object.freeze({
      target: selected,
      counts: Object.freeze(counts),
      conflicts: Object.freeze(conflicts.slice(0, MAX_SUMMARY_CONFLICTS)),
      conflictsTotal: conflicts.length,
      replacedSettings: Object.freeze(replacedSettings.slice(0, MAX_SUMMARY_REPLACED_SETTINGS)),
      replacedSettingsTotal: replacedSettings.length,
      deletions: Object.freeze(deletions.slice(0, MAX_SUMMARY_DELETIONS)),
      deletionsTotal: deletions.length,
      targetDigest: digestTuples(tuples)
    }));
  }
  return Object.freeze(summaries);
}

export function validatePublicationChangesMode(value: unknown): PublicationChangesMode {
  if (typeof value !== 'string' || !PUBLICATION_CHANGES_MODES.includes(value as PublicationChangesMode)) {
    invalidResourcePayload();
  }
  return value as PublicationChangesMode;
}

function nonNegativeSafeInt(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) invalidResourcePayload();
  return value;
}

function assertTargetBindingPath(
  scope: PublicationScope, targetId: PersistedTarget, bindings: readonly string[], rawPath: unknown
): string {
  const path = relativeMetadataPath(rawPath);
  const matches = targetBindings(scope, targetId).filter((binding) =>
    bindings.includes(binding) && (path === binding || path.startsWith(`${binding}/`)));
  if (matches.length !== 1) invalidResourcePayload();
  return path;
}

function validateSummaryPaths(
  value: unknown, scope: PublicationScope, targetId: PersistedTarget,
  bindings: readonly string[], expectedLength: number
): readonly string[] {
  if (!Array.isArray(value) || value.length !== expectedLength) invalidResourcePayload();
  return Object.freeze(value.map((entry) => assertTargetBindingPath(scope, targetId, bindings, entry)));
}

function validateSummaries(
  value: unknown, scope: PublicationScope,
  selectedTargets: readonly PersistedTarget[], bindings: readonly string[]
): readonly TargetSummaryRecord[] {
  if (!Array.isArray(value) || value.length !== selectedTargets.length) invalidResourcePayload();
  const expected = new Set(selectedTargets);
  const seen = new Set<PersistedTarget>();
  let totalChanges = 0;
  const result = value.map((entry): TargetSummaryRecord => {
    const raw = asPayloadObject(entry);
    assertExactKeys(raw, SUMMARY_KEYS);
    const summaryTarget = target(raw.target);
    if (!expected.has(summaryTarget) || seen.has(summaryTarget)) invalidResourcePayload();
    seen.add(summaryTarget);
    const rawCounts = asPayloadObject(raw.counts);
    assertExactKeys(rawCounts, PUBLICATION_CHANGE_ACTIONS);
    const counts = emptyCounts();
    for (const action of PUBLICATION_CHANGE_ACTIONS) {
      const count = nonNegativeSafeInt(rawCounts[action]);
      counts[action] = count;
      totalChanges += count;
      if (totalChanges > MAX_PUBLICATION_CHANGES) invalidResourcePayload();
    }
    const conflictsTotal = nonNegativeSafeInt(raw.conflictsTotal);
    const deletionsTotal = nonNegativeSafeInt(raw.deletionsTotal);
    const replacedSettingsTotal = nonNegativeSafeInt(raw.replacedSettingsTotal);
    if (conflictsTotal !== counts.conflict || deletionsTotal !== counts.delete || replacedSettingsTotal > counts.update) {
      invalidResourcePayload();
    }
    const conflicts = validateSummaryPaths(
      raw.conflicts, scope, summaryTarget, bindings, Math.min(MAX_SUMMARY_CONFLICTS, conflictsTotal)
    );
    const replacedSettings = validateSummaryPaths(
      raw.replacedSettings, scope, summaryTarget, bindings, Math.min(MAX_SUMMARY_REPLACED_SETTINGS, replacedSettingsTotal)
    );
    const deletions = validateSummaryPaths(
      raw.deletions, scope, summaryTarget, bindings, Math.min(MAX_SUMMARY_DELETIONS, deletionsTotal)
    );
    return Object.freeze({
      target: summaryTarget,
      counts: Object.freeze(counts),
      conflicts,
      conflictsTotal,
      replacedSettings,
      replacedSettingsTotal,
      deletions,
      deletionsTotal,
      targetDigest: validateHash(raw.targetDigest)
    });
  });
  return Object.freeze(result);
}
function relativeMetadataPath(value: unknown): string {
  const path = normalizeRelativePath(boundedText(value, 4096, 'metadata path'));
  if (path !== '.github/copilot-instructions.md' && path.split('/').some((segment) => FORBIDDEN_METADATA_SEGMENTS.has(segment)
    || segment === '.env' || (segment.startsWith('.env.') && segment !== '.env.example'))) invalidResourcePayload();
  return path;
}
function nullableHash(value: unknown): string | null {
  return value === null ? null : validateHash(value);
}
export function validatePublicationScope(value: unknown): PublicationScope {
  if (typeof value !== 'string' || !PUBLICATION_SCOPES.includes(value as PublicationScope)) invalidResourcePayload();
  return value as PublicationScope;
}
export function validatePublicationProjectIdentity(value: unknown): string {
  if (typeof value !== 'string' || !PROJECT_IDENTITY.test(value)) invalidResourcePayload();
  return value;
}
function projectIdentity(scope: PublicationScope, value: unknown): string | null {
  return scope === 'home'
    ? value === null ? null : invalidResourcePayload()
    : validatePublicationProjectIdentity(value);
}
function targetList(value: unknown, allowEmpty = false): readonly PersistedTarget[] {
  if (allowEmpty && Array.isArray(value) && value.length === 0) return Object.freeze([]);
  return validateTargetList(value);
}
function target(value: unknown): PublicationTarget {
  return normalizeTarget(value);
}
function targetBindings(scope: PublicationScope, targetId: PersistedTarget): readonly string[] {
  return scope === 'home' ? PUBLICATION_TARGET_BINDINGS[targetId] : PUBLICATION_PROJECT_TARGET_BINDINGS[targetId];
}
function expectedHarnessBindings(scope: PublicationScope, selectedTargets: readonly PersistedTarget[]): readonly string[] {
  if (scope === 'home') {
    const wanted = new Set(selectedTargets.flatMap((targetId) => targetBindings(scope, targetId)));
    return PUBLICATION_BINDING_ORDER.filter((binding) => wanted.has(binding));
  }
  return selectedTargets.flatMap((targetId) => targetBindings(scope, targetId));
}
function bindingOrder(
  value: unknown, phase: PublicationPhase, scope: PublicationScope, selectedTargets: readonly PersistedTarget[]
): readonly string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_PUBLICATION_BINDINGS) invalidResourcePayload();
  const result = value.map(relativeMetadataPath);
  if (new Set(result).size !== result.length) invalidResourcePayload();
  const expected = expectedHarnessBindings(scope, selectedTargets);
  if (result.length !== expected.length || result.some((binding, index) => binding !== expected[index])) invalidResourcePayload();
  return Object.freeze(result);
}
function changes(
  value: unknown, phase: PublicationPhase, scope: PublicationScope,
  selectedTargets: readonly PersistedTarget[], bindings: readonly string[]
): readonly PublicationChange[] {
  if (!Array.isArray(value) || value.length > MAX_PUBLICATION_CHANGES) invalidResourcePayload();
  const result = value.map((entry): PublicationChange => {
    const raw = asPayloadObject(entry);
    assertExactKeys(raw, ['target', 'path', 'action', 'beforeHash', 'intendedHash']);
    if (typeof raw.action !== 'string' || !PUBLICATION_CHANGE_ACTIONS.includes(raw.action as PublicationChangeAction)) invalidResourcePayload();
    const changeTarget = target(raw.target);
    const path = relativeMetadataPath(raw.path);
    if (!selectedTargets.includes(changeTarget)) invalidResourcePayload();
    const matches = targetBindings(scope, changeTarget).filter((binding) =>
      bindings.includes(binding) && (path === binding || path.startsWith(`${binding}/`)));
    if (matches.length !== 1) invalidResourcePayload();
    return Object.freeze({
      target: changeTarget, path, action: raw.action as PublicationChangeAction,
      beforeHash: nullableHash(raw.beforeHash), intendedHash: nullableHash(raw.intendedHash)
    });
  });
  return Object.freeze(result);
}
function validatePhase(
  value: unknown, phase: PublicationPhase, scope: PublicationScope,
  kind: 'dry-run' | 'apply'
): DryRunPhaseRecord | ApplyPhaseRecord {
  const raw = asPayloadObject(value);
  const applyKeys = kind === 'apply' ? ['status', 'releaseId', 'retainedReleaseId'] as const : [] as const;
  const hasChangesMode = Object.hasOwn(raw, 'changesMode');
  const changesMode = hasChangesMode ? validatePublicationChangesMode(raw.changesMode) : undefined;
  const baseKeys = changesMode === 'summary'
    ? SUMMARY_PHASE_KEYS
    : changesMode === 'full' ? FULL_PHASE_KEYS : PHASE_KEYS;
  assertExactKeys(raw, [...baseKeys, ...applyKeys]);
  if (raw.phase !== phase) invalidResourcePayload();
  const phaseScope = scope;
  if (raw.scope !== phaseScope) invalidResourcePayload();
  const selectedTargets = targetList(raw.selectedTargets);
  const bindingOrderValue = bindingOrder(raw.bindingOrder, phase, scope, selectedTargets);
  const base: DryRunPhaseRecord = changesMode === 'summary'
    ? {
        phase, scope: phaseScope, selectedTargets, bindingOrder: bindingOrderValue,
        changesMode: 'summary',
        summaries: validateSummaries(raw.summaries, scope, selectedTargets, bindingOrderValue)
      }
    : changesMode === 'full'
      ? (() => {
          const validatedSummaries = validateSummaries(raw.summaries, scope, selectedTargets, bindingOrderValue);
          const validatedChanges = changes(raw.changes, phase, scope, selectedTargets, bindingOrderValue);
          const expectedSummaries = buildTargetSummaries(selectedTargets, scope, validatedChanges);
          if (canonicalJson(validatedSummaries) !== canonicalJson(expectedSummaries)) {
            invalidResourcePayload();
          }
          return {
            phase, scope: phaseScope, selectedTargets, bindingOrder: bindingOrderValue,
            changesMode: 'full',
            summaries: validatedSummaries,
            changes: validatedChanges
          };
        })()
      : {
          phase, scope: phaseScope, selectedTargets, bindingOrder: bindingOrderValue,
          changes: changes(raw.changes, phase, scope, selectedTargets, bindingOrderValue)
        };
  if (kind === 'dry-run') return Object.freeze(base);
  if (typeof raw.status !== 'string' || !PUBLICATION_APPLY_STATUSES.includes(raw.status as PublicationApplyStatus)) invalidResourcePayload();
  const status = raw.status as PublicationApplyStatus;
  const releaseId = raw.releaseId === null ? null : validateOpaque(raw.releaseId, MAX_PUBLICATION_RELEASE_ID_BYTES, 'release id');
  const retainedReleaseId = raw.retainedReleaseId === null
    ? null : validateOpaque(raw.retainedReleaseId, MAX_PUBLICATION_RELEASE_ID_BYTES, 'retained release id');
  if (releaseId === null || (scope === 'project' && retainedReleaseId !== null)) invalidResourcePayload();
  return Object.freeze({ ...base, status, releaseId, retainedReleaseId });
}
function harnessPhase(
  value: unknown, scope: PublicationScope, kind: 'dry-run' | 'apply'
): readonly [DryRunPhaseRecord] | readonly [ApplyPhaseRecord] {
  if (!Array.isArray(value) || value.length !== 1) invalidResourcePayload();
  const harness = validatePhase(value[0], 'harness', scope, kind);
  return kind === 'dry-run'
    ? Object.freeze([harness as DryRunPhaseRecord])
    : Object.freeze([harness as ApplyPhaseRecord]);
}
function validateLegacyLeftovers(
  value: unknown, selectedTargets?: readonly PublicationStateTarget[]
): readonly LegacyLeftoverRecord[] {
  if (value === undefined) return Object.freeze([]);
  if (!Array.isArray(value) || value.length > MAX_PUBLICATION_CHANGES) invalidResourcePayload();
  const seen = new Set<string>();
  const result: LegacyLeftoverRecord[] = [];
  let previousSortKey = '';
  for (const entry of value) {
    const raw = asPayloadObject(entry);
    assertExactKeys(raw, ['target', 'path', 'kind']);
    const leftoverTarget = publicationStateTarget(raw.target);
    if (selectedTargets && !selectedTargets.includes(leftoverTarget)) invalidResourcePayload();
    const path = normalizeRelativePath(boundedText(raw.path, 4096, 'leftover path'));
    if (typeof raw.kind !== 'string' || !LEGACY_LEFTOVER_KINDS.includes(raw.kind as LegacyLeftoverKind)) {
      invalidResourcePayload();
    }
    const kind = raw.kind as LegacyLeftoverKind;
    const key = `${leftoverTarget}:${path}`;
    if (seen.has(key)) invalidResourcePayload();
    seen.add(key);
    const sortKey = `${leftoverTarget}\0${path}\0${kind}`;
    if (sortKey < previousSortKey) invalidResourcePayload();
    previousSortKey = sortKey;
    result.push(Object.freeze({ target: leftoverTarget, path, kind }));
  }
  return Object.freeze(result);
}

function publishEnvelope(value: unknown, kind: 'dry-run' | 'apply'): {
  scope: PublicationScope; projectIdentity: string | null; buildManifestPath: string;
  buildManifestDigest: string; phases: readonly [DryRunPhaseRecord] | readonly [ApplyPhaseRecord];
  legacyLeftovers?: readonly LegacyLeftoverRecord[];
} {
  const raw = asPayloadObject(value);
  const scope = validatePublicationScope(raw.scope);
  const phases = harnessPhase(raw.phases, scope, kind);
  if (raw.legacyLeftovers !== undefined) {
    assertExactKeys(raw, ['scope', 'projectIdentity', 'buildManifestPath', 'buildManifestDigest', 'phases', 'legacyLeftovers']);
  } else {
    assertExactKeys(raw, ['scope', 'projectIdentity', 'buildManifestPath', 'buildManifestDigest', 'phases']);
  }
  const selectedTargets = phases[0].selectedTargets;
  const legacyLeftovers = validateLegacyLeftovers(raw.legacyLeftovers, selectedTargets);
  return {
    scope, projectIdentity: projectIdentity(scope, raw.projectIdentity),
    buildManifestDigest: validateHash(raw.buildManifestDigest),
    buildManifestPath: relativeMetadataPath(raw.buildManifestPath),
    phases,
    ...(raw.legacyLeftovers !== undefined ? { legacyLeftovers } : {})
  };
}
export function validatePublishRequestPayload(value: unknown): PublishRequestPayload {
  assertSafeBoundedJson(value);
  const raw = asPayloadObject(value);
  if (Object.hasOwn(raw, 'changesMode')) {
    assertExactKeys(raw, ['scope', 'selectedTargets', 'changesMode']);
    return Object.freeze({
      scope: validatePublicationScope(raw.scope),
      selectedTargets: validateTargetList(raw.selectedTargets),
      changesMode: validatePublicationChangesMode(raw.changesMode)
    });
  }
  assertExactKeys(raw, ['scope', 'selectedTargets']);
  return Object.freeze({ scope: validatePublicationScope(raw.scope), selectedTargets: validateTargetList(raw.selectedTargets) });
}
export function validateCleanRequestPayload(value: unknown): CleanRequestPayload {
  assertSafeBoundedJson(value);
  const raw = asPayloadObject(value);
  assertExactKeys(raw, ['scope', 'projectIdentity']);
  const scope = validatePublicationScope(raw.scope);
  return Object.freeze({ scope, projectIdentity: projectIdentity(scope, raw.projectIdentity) });
}
export function validateCleanResultPayload(value: unknown): CleanResultPayload {
  assertSafeBoundedJson(value, MAX_PUBLICATION_RESULT_BYTES);
  const raw = asPayloadObject(value);
  assertExactKeys(raw, ['scope', 'projectIdentity', 'action', 'adoptedCount', 'removedTempCount', 'removedLegacyCount']);
  const scope = validatePublicationScope(raw.scope);
  if (raw.action !== 'none' && raw.action !== 'cleaned') invalidResourcePayload();
  const adoptedCount = nonNegativeSafeInt(raw.adoptedCount);
  const removedTempCount = nonNegativeSafeInt(raw.removedTempCount);
  const removedLegacyCount = nonNegativeSafeInt(raw.removedLegacyCount);
  if (raw.action === 'none' && (adoptedCount !== 0 || removedTempCount !== 0 || removedLegacyCount !== 0)) {
    invalidResourcePayload();
  }
  return Object.freeze({
    scope,
    projectIdentity: projectIdentity(scope, raw.projectIdentity),
    action: raw.action,
    adoptedCount,
    removedTempCount,
    removedLegacyCount
  });
}
export function validateRecoverRequestPayload(value: unknown): RecoverRequestPayload {
  assertSafeBoundedJson(value);
  const raw = asPayloadObject(value);
  assertExactKeys(raw, ['scope', 'projectIdentity', 'releaseId']);
  const scope = validatePublicationScope(raw.scope);
  return Object.freeze({
    scope, projectIdentity: projectIdentity(scope, raw.projectIdentity),
    releaseId: raw.releaseId === null ? null : validateOpaque(raw.releaseId, MAX_PUBLICATION_RELEASE_ID_BYTES, 'release id')
  });
}
export function validatePublishDryRunResultPayload(value: unknown): PublishDryRunResultPayload {
  assertSafeBoundedJson(value, MAX_PUBLICATION_RESULT_BYTES);
  const result = publishEnvelope(value, 'dry-run');
  return Object.freeze({ ...result, phases: result.phases as readonly [DryRunPhaseRecord] });
}
export function validatePublishApplyResultPayload(value: unknown): PublishApplyResultPayload {
  assertSafeBoundedJson(value, MAX_PUBLICATION_RESULT_BYTES);
  const result = publishEnvelope(value, 'apply');
  return Object.freeze({ ...result, phases: result.phases as readonly [ApplyPhaseRecord] });
}
function validateRecoveryPhase(
  value: unknown, phase: 'shared' | 'harness', scope: PublicationScope
): RecoveryPhaseRecord {
  const raw = asPayloadObject(value);
  assertExactKeys(raw, ['phase', 'scope', 'releaseId', 'action', 'selectedTargets', 'bindingOrder']);
  if (raw.phase !== phase || raw.scope !== (phase === 'shared' ? 'home' : scope)) invalidResourcePayload();
  if (phase === 'shared' && (!Array.isArray(raw.selectedTargets) || raw.selectedTargets.length !== 0)) invalidResourcePayload();
  const selectedTargets = publicationStateTargets(raw.selectedTargets, phase === 'shared');
  const bindingOrderValue = publicationStateLayout(
    raw.bindingOrder, selectedTargets, scope, phase === 'shared'
  ).bindingOrder;
  if (raw.action !== 'rolled-back' && raw.action !== 'finalized') invalidResourcePayload();
  return Object.freeze({
    phase, scope: phase === 'shared' ? 'home' : scope,
    releaseId: validateOpaque(raw.releaseId, MAX_PUBLICATION_RELEASE_ID_BYTES, 'release id'),
    action: raw.action, selectedTargets, bindingOrder: bindingOrderValue
  });
}
export function validateRecoverResultPayload(value: unknown): RecoverResultPayload {
  assertSafeBoundedJson(value);
  const raw = asPayloadObject(value);
  assertExactKeys(raw, ['scope', 'projectIdentity', 'action', 'phases']);
  const scope = validatePublicationScope(raw.scope);
  const identity = projectIdentity(scope, raw.projectIdentity);
  if (raw.action !== 'none' && raw.action !== 'recovered' && raw.action !== 'cleaned') invalidResourcePayload();
  if (!Array.isArray(raw.phases) || raw.phases.length > 2) invalidResourcePayload();
  if (raw.action === 'none' || raw.action === 'cleaned') {
    if (raw.phases.length !== 0) invalidResourcePayload();
    return Object.freeze({ scope, projectIdentity: identity, action: raw.action, phases: Object.freeze([]) });
  }
  if (scope === 'project') {
    if (raw.phases.length !== 1) invalidResourcePayload();
    const phase = validateRecoveryPhase(raw.phases[0], 'harness', scope);
    return Object.freeze({ scope, projectIdentity: identity, action: 'recovered', phases: Object.freeze([phase]) });
  }
  if (raw.phases.length === 1 && isPlainObject(raw.phases[0]) && raw.phases[0].phase === 'harness') {
    const harness = validateRecoveryPhase(raw.phases[0], 'harness', scope);
    return Object.freeze({ scope, projectIdentity: identity, action: 'recovered', phases: Object.freeze([harness]) });
  }
  const shared = validateRecoveryPhase(raw.phases[0], 'shared', scope);
  if (raw.phases.length === 1) return Object.freeze({ scope, projectIdentity: identity, action: 'recovered', phases: Object.freeze([shared]) });
  const harness = validateRecoveryPhase(raw.phases[1], 'harness', scope);
  if (shared.releaseId !== harness.releaseId || shared.action !== harness.action) invalidResourcePayload();
  return Object.freeze({ scope, projectIdentity: identity, action: 'recovered', phases: Object.freeze([shared, harness]) });
}
export function validatePublicationRequestPayload(operation: string, value: unknown): JsonValue {
  if (operation === 'publish.dry-run' || operation === 'publish.apply'
    || operation === 'distribute.publish' || operation === 'distribute.all') {
    return validatePublishRequestPayload(value) as unknown as JsonValue;
  }
  if (operation === 'publish.clean') {
    return validateCleanRequestPayload(value) as unknown as JsonValue;
  }
  if (operation === 'recover' || operation === 'distribute.recover') {
    return validateRecoverRequestPayload(value) as unknown as JsonValue;
  }
  invalidResourcePayload();
}
export function validatePublicationResultPayload(operation: string, value: unknown): JsonValue {
  if (operation === 'publish.dry-run') return validatePublishDryRunResultPayload(value) as unknown as JsonValue;
  if (operation === 'publish.apply' || operation === 'distribute.publish' || operation === 'distribute.all') {
    return validatePublishApplyResultPayload(value) as unknown as JsonValue;
  }
  if (operation === 'publish.clean') return validateCleanResultPayload(value) as unknown as JsonValue;
  if (operation === 'recover' || operation === 'distribute.recover') return validateRecoverResultPayload(value) as unknown as JsonValue;
  invalidResourcePayload();
}
