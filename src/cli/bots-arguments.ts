/** Which options each `evcrate bots` action accepts. Values are validated by `src/bots`. */
import { templateNeedsProject } from '../bots/bot-template-registry.js';
import { ControlPlaneError } from '../errors/control-plane-error.js';

export const BOTS_ACTIONS = ['list', 'status', 'install', 'update'] as const;
export type BotsAction = (typeof BOTS_ACTIONS)[number];

export const BOTS_VALUE_OPTIONS = [
  '--template', '--name', '--project-name', '--bot-home', '--branch', '--stack', '--template-dir'
] as const;
export const BOTS_FLAGS = ['--all', '--force'] as const;

const BOTS_ONLY = new Set<string>([...BOTS_VALUE_OPTIONS, ...BOTS_FLAGS]);
/** `--json` and `--debug` are not tracked as present; `--dry-run`/`--apply` are checked with the positionals. */
const GLOBAL_OPTIONS = ['--home', '--state-home', '--timeout', '--protocol-version', '--dry-run', '--apply'];
const INSTALL_REQUIRED = ['--template', '--name'];
const PROJECT_REQUIRED = ['--project-id', '--project-name', '--project-root'];
const PROJECT_OPTIONS = [...PROJECT_REQUIRED, '--branch', '--stack'];

const ACCEPTED: Readonly<Record<BotsAction, readonly string[]>> = {
  list: ['--template'],
  status: ['--name', '--all'],
  install: [...INSTALL_REQUIRED, '--bot-home', '--template-dir', '--force'],
  update: ['--name', '--all', '--template', '--template-dir', '--force']
};

/**
 * `action` is null for every non-`bots` command; `present` holds each option name given.
 * `template` is the `--template` value: it decides whether `install` takes the project options.
 */
export function validateBotsOptions(
  action: BotsAction | null, present: ReadonlySet<string>, template: string | undefined
): void {
  const reject = (): never => { throw new ControlPlaneError('USAGE_INVALID'); };
  if (action === null) {
    if ([...present].some((option) => BOTS_ONLY.has(option))) reject();
    return;
  }
  const withProject = action === 'install' && (template === undefined || templateNeedsProject(template));
  const accepted = new Set([...GLOBAL_OPTIONS, ...ACCEPTED[action], ...(withProject ? PROJECT_OPTIONS : [])]);
  if ([...present].some((option) => !accepted.has(option))) reject();
  const required = action === 'install' ? [...INSTALL_REQUIRED, ...(withProject ? PROJECT_REQUIRED : [])] : [];
  if (!required.every((option) => present.has(option))) reject();
  if ((action === 'status' || action === 'update') && present.has('--name') === present.has('--all')) reject();
}
