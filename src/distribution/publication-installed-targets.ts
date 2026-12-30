import { resolve } from 'node:path';
import type { InvocationContext } from '../context/invocation-context.js';
import { resolvePublicationProjectContext } from '../context/invocation-context.js';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { assertNoSymlinkAncestors } from '../filesystem/paths.js';
import { PERSISTED_TARGETS, type PersistedTarget } from '../protocol/validation.js';
import { publicationMarkerRecord, readOptionalPublicationMarker } from './publication-inventory.js';
import { hasLegacyJournal, seedOwnershipFromLegacyMarker } from './publication-legacy-state.js';
import type { PriorManagedOwnership } from './publication-plan.js';
import {
  readOptionalIntent, readOptionalOwnership, toPriorManagedOwnership
} from './publication-state.js';
import {
  assertProjectMarkerBinding, markerPath, projectStateRoot, publicationStateRoot
} from './publication.js';

type Marker = Record<string, unknown>;

function assertSettled(record: Marker | null): void {
  if (record !== null && record.status !== 'complete' && record.status !== 'recovered') {
    throw new ControlPlaneError('RECOVERY_FAILED');
  }
}

const hasPhases = (marker: Marker): boolean => marker.schema_version === 2 || marker.schema_version === 3;

function readOwnershipForScope(
  stateRoot: string,
  scope: 'home' | 'project',
  destinationRoot: string,
  projectIdentity: string | null
): PriorManagedOwnership {
  assertNoSymlinkAncestors(stateRoot);
  if (hasLegacyJournal(stateRoot)) throw new ControlPlaneError('RECOVERY_FAILED');
  // Corrupt intent.json fails with RECOVERY_FAILED; valid intent.json is tolerated.
  readOptionalIntent(stateRoot, scope, destinationRoot, projectIdentity);
  const ownership = readOptionalOwnership(stateRoot, scope, destinationRoot, projectIdentity);
  const marker = readOptionalPublicationMarker(markerPath(stateRoot));
  if (marker !== null) {
    if (scope === 'project') {
      assertProjectMarkerBinding(marker, destinationRoot, stateRoot, projectIdentity!);
      assertSettled(hasPhases(marker) ? publicationMarkerRecord(marker, 'harness') : marker);
    } else if (hasPhases(marker)) {
      if (marker.scope !== 'home') throw new ControlPlaneError('PATH_UNSAFE');
      for (const phase of ['shared', 'harness'] as const) {
        const record = publicationMarkerRecord(marker, phase);
        if (record !== null && typeof record.destination_root === 'string'
          && resolve(record.destination_root) !== resolve(destinationRoot)) {
          throw new ControlPlaneError('PATH_UNSAFE');
        }
        assertSettled(record);
      }
    } else if (marker.transaction_type === 'target-publication') {
      if (marker.scope !== undefined) throw new ControlPlaneError('RECOVERY_FAILED');
      assertSettled(marker);
    } else if (marker.schema_version === 1 && marker.status !== 'none') {
      assertSettled(marker);
    }
  }
  if (ownership !== null) return toPriorManagedOwnership(ownership);
  if (marker === null) return Object.freeze({});
  const seeded = seedOwnershipFromLegacyMarker(marker, scope, destinationRoot, projectIdentity);
  return toPriorManagedOwnership(seeded);
}

/**
 * The harnesses that own at least one path in ownership.json (or a settled legacy marker) of a scope.
 * It only reads, and makes the same checks as `publishDryRun` first, so bad state fails with the same error.
 */
export function installedPublicationTargets(
  context: InvocationContext, scope: 'home' | 'project'
): readonly PersistedTarget[] {
  let ownership: PriorManagedOwnership;
  if (scope === 'project') {
    const { canonicalRoot, projectIdentity } = resolvePublicationProjectContext(context);
    ownership = readOwnershipForScope(projectStateRoot(context, projectIdentity), 'project', canonicalRoot, projectIdentity);
  } else {
    assertNoSymlinkAncestors(context.homeRoot);
    ownership = readOwnershipForScope(publicationStateRoot(context.homeRoot), 'home', context.homeRoot, null);
  }
  return PERSISTED_TARGETS.filter((target) =>
    Object.values(ownership[target] ?? {}).some((paths) => paths.length > 0));
}
