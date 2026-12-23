import { resolve } from 'node:path';
import { resolveProject } from '../../bots/bot-inputs.js';
import type { ProjectInputs } from '../../bots/bot-inputs.js';
import { errorReason } from '../../bots/bot-inventory.js';
import { resolveProjectRoot } from '../../context/path-resolution.js';
import { ControlPlaneError } from '../../errors/control-plane-error.js';
import { askText } from './line-prompts.js';
import type { MenuTerminal, PromptOutcome } from './menu-terminal.js';

const ID_RULE = 'Not a valid id. Use letters, digits, ".", "_" and "-", start with a letter or digit, at most 128 characters.';

/** Why the engine would refuse these values, or undefined when it accepts them. */
function refusal(check: () => unknown): string | undefined {
  try { check(); return undefined; } catch (error) {
    if (error instanceof ControlPlaneError) return errorReason(error);
    throw error;
  }
}

function folderProblem(folder: string): string | undefined {
  return refusal(() => {
    // Placeholders stand in for the later answers, so only the folder is judged here.
    resolveProject({ projectId: 'id', projectName: 'name', projectRoot: resolveProjectRoot(folder), branch: 'main' });
  });
}

/** Asks for the project of a new bot, one checked answer at a time, and returns the install options. */
export async function askProject(terminal: MenuTerminal, cwd: string): Promise<PromptOutcome<readonly string[]>> {
  const current = resolve(cwd);
  const folder = await askText(terminal, {
    message: 'Project folder',
    ...(folderProblem(current) === undefined ? { defaultValue: current } : {}),
    validate: (value) => (value === '' ? 'Type the path of a Git checkout.' : folderProblem(resolve(cwd, value)))
  });
  if (folder.kind !== 'value') return folder;
  // Removes a trailing slash, which the command would refuse.
  const projectRoot = resolve(cwd, folder.value);
  const problem = (answers: Partial<ProjectInputs>): string | undefined => refusal(() => resolveProject({
    projectId: 'id', projectName: 'name', projectRoot, branch: 'main', ...answers
  }));

  const projectId = await askText(terminal, {
    message: 'Project id',
    validate: (value) => (problem({ projectId: value }) === undefined ? undefined : ID_RULE)
  });
  if (projectId.kind !== 'value') return projectId;
  const projectName = await askText(terminal, {
    message: 'Project name', validate: (value) => problem({ projectName: value })
  });
  if (projectName.kind !== 'value') return projectName;
  const branch = await askText(terminal, {
    message: 'Default branch (empty: read it from the repository)',
    validate: (value) => (value === ''
      ? problem({ branch: undefined }) && 'The branch cannot be read from this folder. Type its name.'
      : problem({ branch: value }))
  });
  if (branch.kind !== 'value') return branch;
  const stack = await askText(terminal, {
    message: 'Stack (empty: not specified)',
    validate: (value) => (value === '' ? undefined : problem({ stack: value }))
  });
  if (stack.kind !== 'value') return stack;

  return {
    kind: 'value',
    value: [
      `--project-root=${projectRoot}`, `--project-id=${projectId.value}`, `--project-name=${projectName.value}`,
      ...(branch.value === '' ? [] : [`--branch=${branch.value}`]),
      ...(stack.value === '' ? [] : [`--stack=${stack.value}`])
    ]
  };
}
