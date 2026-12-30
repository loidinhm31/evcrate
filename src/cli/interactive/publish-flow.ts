import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { InvocationContext } from '../../context/invocation-context.js';
import { installedPublicationTargets } from '../../distribution/publication-installed-targets.js';
import { ControlPlaneError } from '../../errors/control-plane-error.js';
import type { PublishDryRunResultPayload } from '../../protocol/publication-payloads.js';
import { PERSISTED_TARGETS, type PersistedTarget } from '../../protocol/validation.js';
import { DEBUG_HINT, failureText, writeLines } from './command-bridge.js';
import type { QueryAnswer } from './command-bridge.js';
import { confirm } from './line-prompts.js';
import { selectMany } from './list-prompts.js';
import type { AreaOutcome, MenuContext } from './main-menu.js';
import { askOrcaMode, ORCA_MODE_OPTIONS, orcaModeReason, writeRolesHint } from './orca-mode-flow.js';
import { conflictLines, harnessRow, hasChanges, previewLines, summarizePublish } from './publish-summary.js';
import type { FailedHarness, HarnessSummary } from './publish-summary.js';
import { chooseDestination, commandContext, currentFolder, recoverDestination } from './recover-flow.js';
import type { Destination } from './recover-flow.js';

/** The package that holds this file: `dist/cli/interactive` is three folders below its root. */
const INSTALLED_PACKAGE = join(__dirname, '..', '..', '..');

/** A dry run either has a payload, or the code and text of its error. */
type Preview =
  | { readonly payload: PublishDryRunResultPayload }
  | { readonly code: string; readonly text: string };

/** A step gives its result, or says that the flow ends here and how. */
type Step<T> = { readonly value: T } | { readonly end: AreaOutcome };

const publishArguments = (
  mode: '--dry-run' | '--apply', { options }: Destination, targets: readonly PersistedTarget[]
): readonly string[] => ['publish', mode, ...options, ...targets.flatMap((target) => ['--target', target])];

function readPreview(answer: QueryAnswer): Preview {
  const { result, exitCode } = answer;
  if (result?.status === 'error') return { code: result.error.code, text: failureText(answer) };
  if (exitCode !== 0) return { code: `exit code ${exitCode}`, text: failureText(answer) };
  return { payload: (result as unknown as { readonly payload: PublishDryRunResultPayload }).payload };
}

/** Shows an error. An interrupted publish goes on to Recover, which has its own question. */
async function endWithError(
  context: MenuContext, destination: Destination, { code, text }: { readonly code: string; readonly text: string }
): Promise<{ readonly end: AreaOutcome }> {
  writeLines(context.terminal, [text]);
  if (code === 'RECOVERY_FAILED') {
    writeLines(context.terminal, ['An earlier publish left legacy or corrupt state. Clean it up before you publish again.']);
    return { end: await recoverDestination(context, destination) };
  }
  writeLines(context.terminal, ['Nothing was published.', DEBUG_HINT]);
  return { end: 'back' };
}

/** Reads from the context that the publish gets. It may fail at any step, when a file it needs is gone by then. */
async function readContext<T>(
  context: MenuContext, destination: Destination, read: (invocation: InvocationContext) => T
): Promise<Step<T>> {
  try {
    return { value: read(commandContext(context, destination.scope)) };
  } catch (error) {
    if (!(error instanceof ControlPlaneError)) throw error;
    return endWithError(context, destination, { code: error.code, text: `error ${error.code}: ${error.message}` });
  }
}

/** Dry runs all harnesses at once, and one by one when that fails, so one bad harness does not hide the others. */
async function checkHarnesses(
  context: MenuContext, destination: Destination, installed: readonly PersistedTarget[]
): Promise<Step<readonly (HarnessSummary | FailedHarness)[]>> {
  const { bridge, terminal } = context;
  const preview = async (targets: readonly PersistedTarget[]): Promise<Preview> =>
    readPreview(await bridge.query(publishArguments('--dry-run', destination, targets)));
  writeLines(terminal, ['Checking harnesses…']);
  const all = await preview(PERSISTED_TARGETS);
  if (bridge.stopCode() !== undefined) return { end: 'interrupt' };
  if ('payload' in all) return { value: summarizePublish(all.payload, installed) };
  if (all.code === 'RECOVERY_FAILED') return endWithError(context, destination, all);

  const harnesses: (HarnessSummary | FailedHarness)[] = [];
  for (const target of PERSISTED_TARGETS) {
    const one = await preview([target]);
    if (bridge.stopCode() !== undefined) return { end: 'interrupt' };
    if ('payload' in one) harnesses.push(...summarizePublish(one.payload, installed));
    else if (one.code === 'RECOVERY_FAILED') return endWithError(context, destination, one);
    else harnesses.push({ target, failure: `error ${one.code}` });
  }
  return { value: harnesses };
}

/** What to know before the list opens: conflicts, and the way to Orca mode when there is nothing to publish. */
function listNotes(
  context: MenuContext, { scope }: Destination, harnesses: readonly (HarnessSummary | FailedHarness)[]
): readonly string[] {
  const summaries = harnesses.filter((harness): harness is HarnessSummary => !('failure' in harness));
  const installed = summaries.filter((summary) => summary.installed);
  const upToDate = summaries.length === harnesses.length && installed.length > 0
    && installed.every((summary) => !hasChanges(summary) && summary.conflictsTotal === 0);
  return [
    ...summaries.flatMap(conflictLines),
    ...(upToDate ? ['Every installed harness is up to date.'] : []),
    ...(upToDate && scope === 'home' && orcaModeReason(context) === undefined
      ? ['To turn on Orca mode without a publish, choose Orca mode in the Targets menu.'] : [])
  ];
}

/** Dry runs exactly the selection and shows all of it. A conflict or an error ends the flow. */
async function previewSelection(
  context: MenuContext, destination: Destination, targets: readonly PersistedTarget[],
  installed: readonly PersistedTarget[]
): Promise<Step<true>> {
  const { bridge, terminal } = context;
  const argv = publishArguments('--dry-run', destination, targets);
  bridge.show(argv);
  const preview = readPreview(await bridge.query(argv));
  if (bridge.stopCode() !== undefined) return { end: 'interrupt' };
  if ('code' in preview) return endWithError(context, destination, preview);
  const summaries = summarizePublish(preview.payload, installed);
  writeLines(terminal, summaries.flatMap(previewLines));
  const conflicts = summaries.flatMap(conflictLines);
  const conflictCount = summaries.reduce((sum, summary) => sum + summary.conflictsTotal, 0);
  if (conflictCount === 0) return { value: true };
  writeLines(terminal, [...conflicts, 'Nothing was published.']);
  return { end: 'back' };
}

function confirmationLines(
  packageRoot: string, { name }: Destination, targets: readonly PersistedTarget[]
): readonly string[] {
  return [
    'Make a backup of your own changes first: replaced and deleted files lose them.',
    ...(packageRoot === INSTALLED_PACKAGE
      ? [] : [`The build comes from ${packageRoot}, not from the installed package.`]),
    `This publishes ${targets.join(', ')} to ${name}.`
  ];
}

/** Lets the person pick harnesses, shows what would change, asks, and publishes exactly that. */
export async function publishFlow(context: MenuContext): Promise<AreaOutcome> {
  const { terminal, bridge } = context;
  // Such a folder is where the harness files are made, so a publish would write over their sources.
  const isCheckout = existsSync(join(currentFolder(context), '.evcrate', 'targets', 'manifest.json'));
  const chosen = await chooseDestination(context, 'Publish to', isCheckout ? 'this is an evcrate checkout' : undefined);
  if (chosen.kind !== 'value') return chosen.kind;
  const destination = chosen.value;

  const installed = await readContext(
    context, destination, (invocation) => installedPublicationTargets(invocation, destination.scope)
  );
  if ('end' in installed) return installed.end;
  const harnesses = await checkHarnesses(context, destination, installed.value);
  if ('end' in harnesses) return harnesses.end;
  writeLines(terminal, listNotes(context, destination, harnesses.value));
  const picked = await selectMany(terminal, {
    message: 'Harnesses to publish', choices: harnesses.value.map(harnessRow)
  });
  if (picked.kind !== 'value') return picked.kind;
  const preview = await previewSelection(context, destination, picked.value, installed.value);
  if ('end' in preview) return preview.end;

  const orcaMode = await askOrcaMode(context, destination);
  if (orcaMode.kind !== 'value') return orcaMode.kind;
  const packageRoot = await readContext(context, destination, (invocation) => invocation.packageRoot);
  if ('end' in packageRoot) return packageRoot.end;
  writeLines(terminal, confirmationLines(packageRoot.value, destination, picked.value));
  const answer = await confirm(terminal, `Publish ${picked.value.length} harness(es)?`);
  if (answer.kind === 'interrupt') return 'interrupt';
  if (answer.kind === 'back' || !answer.value) {
    writeLines(terminal, ['Nothing was published.']);
    return 'back';
  }
  const exitCode = await bridge.run([
    ...publishArguments('--apply', destination, picked.value), ...(orcaMode.value ? ORCA_MODE_OPTIONS : [])
  ]);
  if (bridge.stopCode() !== undefined) return 'interrupt';
  if (exitCode !== 0) writeLines(terminal, ['If the publish was interrupted, choose Recover in the Targets menu to clean up, then publish again.']);
  else if (orcaMode.value) writeRolesHint(context);
  return 'back';
}
