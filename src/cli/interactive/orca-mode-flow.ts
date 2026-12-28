import { lstatSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { resolveHomeRoot } from '../../context/path-resolution.js';
import { installedPublicationTargets } from '../../distribution/publication-installed-targets.js';
import { ControlPlaneError } from '../../errors/control-plane-error.js';
import { orchestrationModePath } from '../orchestration-mode-seed.js';
import type { CliRuntime } from '../types.js';
import type { BotStatus } from './bot-rows.js';
import { writeLines } from './command-bridge.js';
import { confirm } from './line-prompts.js';
import type { AreaOutcome, MenuContext } from './main-menu.js';
import type { PromptOutcome } from './menu-terminal.js';
import { commandContext } from './recover-flow.js';
import type { Destination } from './recover-flow.js';

export const ORCA_MODE_OPTIONS = ['--orchestration-mode', 'orca'] as const;

const modeFile = ({ env, cwd, platformHome }: CliRuntime): string =>
  orchestrationModePath(resolveHomeRoot({ env, cwd, platformHome }));

/** Anything at this path counts: evcrate never changes it. */
function exists(path: string): boolean {
  try {
    // Windows reports a path below a file as missing, so the folder is checked first. A linked folder is fine.
    const folder = statSync(dirname(path), { throwIfNoEntry: false });
    if (folder === undefined || folder.isDirectory()) return lstatSync(path, { throwIfNoEntry: false }) !== undefined;
  } catch (cause) {
    // `.evcrate` cannot be read.
    throw new ControlPlaneError('PATH_UNSAFE', { cause });
  }
  throw new ControlPlaneError('PATH_UNSAFE');
}

/** Why the mode file cannot be created, or undefined when it can. */
function modeFileReason({ runtime }: MenuContext): string | undefined {
  try {
    const path = modeFile(runtime);
    return exists(path) ? `already set, edit ${path} to change it` : undefined;
  } catch (error) {
    if (error instanceof ControlPlaneError) return `error ${error.code}`;
    throw error;
  }
}

/** Why Orca mode cannot be turned on from the menu, or undefined when it can. */
export function orcaModeReason(context: MenuContext): string | undefined {
  const reason = modeFileReason(context);
  if (reason !== undefined) return reason;
  try {
    const installed = installedPublicationTargets(commandContext(context, 'home'), 'home');
    return installed.length === 0 ? 'publish a harness first' : undefined;
  } catch (error) {
    // A marker that cannot be read does not mean that nothing is installed.
    if (error instanceof ControlPlaneError) return `error ${error.code}`;
    throw error;
  }
}

/** Orca mode works only once the roles have their agents. */
export function writeRolesHint({ terminal, runtime }: MenuContext): void {
  writeLines(terminal, [`Orca mode still needs workers.roles: set it in ${modeFile(runtime)}.`]);
}

async function hasCoordinator({ bridge }: MenuContext): Promise<boolean> {
  const answer = await bridge.query(['bots', 'status', '--all']);
  if (answer.exitCode !== 0 || answer.result === undefined) return false;
  const { bots } = (answer.result as unknown as { readonly payload: { readonly bots: readonly BotStatus[] } }).payload;
  return bots.some((bot) => (
    bot.templateId === 'orca-coordinator' && bot.state !== 'missing' && bot.state !== 'orphan'
  ));
}

/** Asks whether a home publish also turns on Orca mode, if a Coordinator is installed and the mode file can be created. */
export async function askOrcaMode(context: MenuContext, { scope }: Destination): Promise<PromptOutcome<boolean>> {
  const no = { kind: 'value', value: false } as const;
  if (scope !== 'home' || modeFileReason(context) !== undefined || !await hasCoordinator(context)) {
    return context.bridge.stopCode() === undefined ? no : { kind: 'interrupt' };
  }
  writeLines(context.terminal, [
    `A Coordinator bot is installed. Orca mode is not on: it needs the file ${modeFile(context.runtime)}.`
  ]);
  return confirm(context.terminal, 'Turn on Orca mode with this publish?');
}

/** Turns on Orca mode without a publish. */
export async function orcaModeFlow(context: MenuContext): Promise<AreaOutcome> {
  const { terminal, bridge, runtime } = context;
  writeLines(terminal, [`This creates ${modeFile(runtime)}. No harness is published.`]);
  const answer = await confirm(terminal, 'Turn on Orca mode?');
  if (answer.kind === 'interrupt') return 'interrupt';
  if (answer.kind === 'back' || !answer.value) {
    writeLines(terminal, ['Nothing was changed.']);
    return 'back';
  }
  const exitCode = await bridge.run(['orchestration', 'set', ...ORCA_MODE_OPTIONS]);
  if (bridge.stopCode() !== undefined) return 'interrupt';
  if (exitCode === 0) writeRolesHint(context);
  return 'back';
}
