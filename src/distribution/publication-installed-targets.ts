import type { InvocationContext } from '../context/invocation-context.js';
import { resolvePublicationProjectContext } from '../context/invocation-context.js';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { assertNoSymlinkAncestors } from '../filesystem/paths.js';
import { PERSISTED_TARGETS, type PersistedTarget } from '../protocol/validation.js';
import { publicationMarkerRecord, readOptionalPublicationMarker } from './publication-inventory.js';
import type { PriorManagedOwnership } from './publication-plan.js';
import { readPublicationJournal } from './publication-recovery.js';
import {
  assertProjectMarkerBinding, homePriorOwnership, markerPath, projectPriorOwnership, projectStateRoot,
  publicationStateRoot
} from './publication.js';

type Marker = Record<string, unknown>;

function assertSettled(record: Marker | null): void {
  if (record !== null && record.status !== 'complete' && record.status !== 'recovered') {
    throw new ControlPlaneError('RECOVERY_FAILED');
  }
}

/** Reads the marker of a state root; an interrupted publish has left a journal there and fails. */
function readMarker(stateRoot: string): Marker | null {
  if (readPublicationJournal(stateRoot)) throw new ControlPlaneError('RECOVERY_FAILED');
  return readOptionalPublicationMarker(markerPath(stateRoot));
}

const hasPhases = (marker: Marker): boolean => marker.schema_version === 2 || marker.schema_version === 3;

function projectOwnership(context: InvocationContext): PriorManagedOwnership {
  const { canonicalRoot, projectIdentity } = resolvePublicationProjectContext(context);
  const stateRoot = projectStateRoot(context, projectIdentity);
  const marker = readMarker(stateRoot);
  assertProjectMarkerBinding(marker, canonicalRoot, stateRoot, projectIdentity);
  assertSettled(marker !== null && hasPhases(marker) ? publicationMarkerRecord(marker, 'harness') : marker);
  return projectPriorOwnership(marker);
}

function homeOwnership(context: InvocationContext): PriorManagedOwnership {
  assertNoSymlinkAncestors(context.homeRoot);
  const marker = readMarker(publicationStateRoot(context.homeRoot));
  if (marker !== null && hasPhases(marker)) {
    if (marker.scope !== 'home') throw new ControlPlaneError('PATH_UNSAFE');
    for (const phase of ['shared', 'harness'] as const) assertSettled(publicationMarkerRecord(marker, phase));
  } else if (marker?.transaction_type === 'target-publication') {
    if (marker.scope !== undefined) throw new ControlPlaneError('RECOVERY_FAILED');
    assertSettled(marker);
  }
  return homePriorOwnership(marker);
}

/**
 * The harnesses that own at least one path in the publication marker of a scope; none without a marker.
 * It only reads, and makes the same checks as `publishDryRun` first, so a bad marker fails with the same error.
 */
export function installedPublicationTargets(
  context: InvocationContext, scope: 'home' | 'project'
): readonly PersistedTarget[] {
  const ownership: PriorManagedOwnership = scope === 'project' ? projectOwnership(context) : homeOwnership(context);
  return PERSISTED_TARGETS.filter((target) =>
    Object.values(ownership[target] ?? {}).some((paths) => paths.length > 0));
}
