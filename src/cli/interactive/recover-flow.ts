import { resolveInvocationContext } from '../../context/invocation-context.js';
import type { InvocationContext } from '../../context/invocation-context.js';
import { writeLines } from './command-bridge.js';
import { confirm } from './line-prompts.js';
import { selectOne } from './list-prompts.js';
import type { AreaOutcome, MenuContext } from './main-menu.js';
import type { PromptOutcome } from './menu-terminal.js';

/** Where a publish or a recovery works. */
export interface Destination {
  readonly scope: 'home' | 'project';
  /** Shown to the person, such as `the project /work/app`. */
  readonly name: string;
  /** The options that select this destination in a command. */
  readonly options: readonly string[];
}

export const currentFolder = ({ runtime }: MenuContext): string => runtime.cwd ?? process.cwd();

/** The context that a command with this scope gets when it runs from the menu. */
export function commandContext({ runtime }: MenuContext, scope: Destination['scope']): InvocationContext {
  const { packageRoot, env, cwd, platformHome } = runtime;
  return resolveInvocationContext({
    packageRoot, env, cwd, platformHome, ...(scope === 'project' ? { projectRoot: cwd ?? process.cwd() } : {})
  });
}

/** Asks for the home or the project in the current folder. `projectReason` says why the project cannot be chosen. */
export function chooseDestination(
  context: MenuContext, message: string, projectReason?: string
): Promise<PromptOutcome<Destination>> {
  const folder = currentFolder(context);
  const home: Destination = { scope: 'home', name: 'your home', options: ['--scope', 'home'] };
  const project: Destination = {
    scope: 'project', name: `the project ${folder}`, options: ['--scope', 'project', `--project-root=${folder}`]
  };
  return selectOne(context.terminal, {
    message,
    choices: [
      { label: 'Home', value: home },
      { label: `This project: ${folder}`, value: project, disabledReason: projectReason }
    ]
  });
}

/** Runs cleanup of an interrupted publish so the next publish can converge. It always asks first. */
export async function recoverDestination(
  { terminal, bridge }: MenuContext, destination: Destination
): Promise<AreaOutcome> {
  writeLines(terminal, [
    `This cleans up an interrupted publish to ${destination.name} and records files evcrate finished writing.`,
    'Files you changed since then stay as they are, and no rollback copies are created.',
    'Run Publish again afterward to finish updating the remaining files.',
    'Stop all agent processes that use these harnesses first.'
  ]);
  const answer = await confirm(terminal, 'Clean up now?');
  if (answer.kind === 'interrupt') return 'interrupt';
  if (answer.kind === 'value' && answer.value) await bridge.run(['recover', ...destination.options]);
  else writeLines(terminal, ['Nothing was changed.']);
  return bridge.stopCode() === undefined ? 'back' : 'interrupt';
}

export async function recoverFlow(context: MenuContext): Promise<AreaOutcome> {
  const destination = await chooseDestination(context, 'Recover an interrupted publish');
  return destination.kind === 'value' ? recoverDestination(context, destination.value) : destination.kind;
}
