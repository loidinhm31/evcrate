import type { PublishDryRunResultPayload } from '../../protocol/publication-payloads.js';
import { PERSISTED_TARGETS, type PersistedTarget } from '../../protocol/validation.js';
import type { MultiChoice } from './list-prompts.js';
import { REPLACED_SETTINGS } from './replaced-settings.js';

type Change = NonNullable<PublishDryRunResultPayload['phases'][number]['changes']>[number];

/** What a publish would do to one harness. Holds paths only, never the content of a file. */
export interface HarnessSummary {
  readonly target: PersistedTarget;
  readonly installed: boolean;
  readonly add: number;
  readonly update: number;
  readonly deletions: readonly string[];
  readonly deletionsTotal: number;
  /** Paths that stop the publish of this harness. */
  readonly conflicts: readonly string[];
  readonly conflictsTotal: number;
  readonly replacedSettings: readonly string[];
  /** Files of older releases that evcrate leaves in place, relative to the folder of the harness. */
  readonly leftovers: readonly string[];
}

/** A harness whose dry run failed, with the reason to show. */
export interface FailedHarness {
  readonly target: PersistedTarget;
  readonly failure: string;
}

const MAX_DELETIONS_SHOWN = 10;

export function summarizePublish(
  payload: PublishDryRunResultPayload, installed: readonly PersistedTarget[]
): readonly HarnessSummary[] {
  const summaries = payload.phases.flatMap((phase) => phase.summaries ?? []);
  const selected = new Set(payload.phases.flatMap((phase) => phase.selectedTargets));
  if (summaries.length > 0) {
    const byTarget = new Map(summaries.map((item) => [item.target, item]));
    return PERSISTED_TARGETS.filter((target) => selected.has(target)).map((target) => {
      const item = byTarget.get(target)!;
      return {
        target,
        installed: installed.includes(target),
        add: item.counts.create + item.counts['merge-create'],
        update: item.counts.update + item.counts['merge-update'],
        deletions: item.deletions,
        deletionsTotal: item.deletionsTotal,
        conflicts: item.conflicts,
        conflictsTotal: item.conflictsTotal,
        replacedSettings: item.replacedSettings,
        leftovers: (payload.legacyLeftovers ?? []).filter((entry) => entry.target === target).map((entry) => entry.path)
      };
    });
  }
  // Legacy v1 full-only payloads without summaries[].
  const changes = payload.phases.flatMap((phase) => phase.changes ?? []);
  return PERSISTED_TARGETS.filter((target) => selected.has(target)).map((target) => {
    const paths = (...actions: readonly Change['action'][]): string[] => changes
      .filter((change) => change.target === target && actions.includes(change.action))
      .map((change) => change.path);
    const deletions = paths('delete');
    const conflicts = paths('conflict');
    const settings = REPLACED_SETTINGS[target][payload.scope];
    return {
      target,
      installed: installed.includes(target),
      add: paths('create', 'merge-create').length,
      update: paths('update', 'merge-update').length,
      deletions,
      deletionsTotal: deletions.length,
      conflicts,
      conflictsTotal: conflicts.length,
      // `merge-update` keeps the user's own keys, so only `update` is a replacement.
      replacedSettings: paths('update').filter((path) => settings.includes(path)),
      leftovers: (payload.legacyLeftovers ?? []).filter((item) => item.target === target).map((item) => item.path)
    };
  });
}

export const hasChanges = (summary: HarnessSummary): boolean =>
  summary.add + summary.update + summary.deletionsTotal > 0;

/** Such as `claude: installed, 2 to add, 1 to delete`. */
export function summaryText(summary: HarnessSummary): string {
  const counts = [
    [summary.add, 'to add'], [summary.update, 'to update'], [summary.deletionsTotal, 'to delete'],
    [summary.conflictsTotal, 'in conflict']
  ] as const;
  const pending = counts.filter(([count]) => count > 0).map(([count, text]) => `${count} ${text}`);
  const nothing = summary.installed ? 'up to date' : 'nothing to do';
  const parts = [summary.installed ? 'installed' : 'not installed', ...(pending.length === 0 ? [nothing] : pending)];
  return `${summary.target}: ${parts.join(', ')}`;
}

/** Only a harness that evcrate has published before and that has something to do is ticked. */
export function harnessRow(harness: HarnessSummary | FailedHarness): MultiChoice<PersistedTarget> {
  const { target } = harness;
  if ('failure' in harness) return { label: target, value: target, disabledReason: harness.failure };
  const label = summaryText(harness);
  if (harness.conflictsTotal > 0) return { label, value: target, disabledReason: 'conflict' };
  return { label, value: target, preselected: harness.installed && hasChanges(harness) };
}

export function conflictLines({ target, conflicts, conflictsTotal }: HarnessSummary): readonly string[] {
  if (conflictsTotal === 0) return [];
  const hidden = conflictsTotal - conflicts.length;
  return [
    `${target} has files in conflict:`,
    ...conflicts.map((path) => `  ${path}`),
    ...(hidden > 0 ? [`  and ${hidden} more conflict(s)`] : [])
  ];
}

/** Everything to know about one harness before the publish. */
export function previewLines(summary: HarnessSummary): readonly string[] {
  const hidden = summary.deletionsTotal - Math.min(summary.deletions.length, MAX_DELETIONS_SHOWN);
  return [
    summaryText(summary),
    ...summary.replacedSettings.map((path) => `  replaces your settings file ${path}`),
    ...summary.deletions.slice(0, MAX_DELETIONS_SHOWN).map((path) => `  deletes ${path}`),
    ...(hidden > 0 ? [`  and deletes ${hidden} more file(s)`] : []),
    ...summary.leftovers.map((path) => `  leaves the old file ${path}, evcrate will not remove it`)
  ];
}
