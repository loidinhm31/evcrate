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

/** Runs the recovery of an interrupted publish. It always asks first. */
export async function recoverDestination(
  { terminal, bridge }: MenuContext, destination: Destination
): Promise<AreaOutcome> {
  const folder = destination.scope === 'home'
    ? '~/.evcrate/publication/recovered-<id>/' : '.evcrate-recovered-<id>/ in the project';
  writeLines(terminal, [
    `Recovery finishes or undoes an interrupted publish to ${destination.name}.`,
    'Files you changed since then stay as they are, and files you deleted stay missing.',
    'A deleted file comes back only if evcrate still has to put its old version back.',
    `Copies of changed files go to ${folder}. Do not commit that folder: it can hold settings.`,
    'Stop all agent processes that use these harnesses first.'
  ]);
  const answer = await confirm(terminal, 'Recover now?');
  if (answer.kind === 'interrupt') return 'interrupt';
  if (answer.kind === 'value' && answer.value) await bridge.run(['recover', ...destination.options]);
  else writeLines(terminal, ['Nothing was changed.']);
  return bridge.stopCode() === undefined ? 'back' : 'interrupt';
}

export async function recoverFlow(context: MenuContext): Promise<AreaOutcome> {
  const destination = await chooseDestination(context, 'Recover an interrupted publish');
  return destination.kind === 'value' ? recoverDestination(context, destination.value) : destination.kind;
}
