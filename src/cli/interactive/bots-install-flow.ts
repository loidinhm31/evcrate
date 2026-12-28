import { join } from 'node:path';
import { coordinatorSnapshot, listInstallableBotHomes } from '../../bots/bot-candidates.js';
import type { BotCandidate } from '../../bots/bot-candidates.js';
import { resolveHomeRoot } from '../../context/path-resolution.js';
import { orchestrationModePath } from '../orchestration-mode-seed.js';
import { driftText, fileLines, overwriteLines } from './bot-rows.js';
import type { BotAnswer } from './bot-rows.js';
import { ask } from './bots-update-flow.js';
import { DEBUG_HINT, leadToCommand, shellPlatform, writeLines } from './command-bridge.js';
import { confirm } from './line-prompts.js';
import { selectOne } from './list-prompts.js';
import type { AreaOutcome, MenuContext } from './main-menu.js';
import type { PromptOutcome } from './menu-terminal.js';
import { askProject } from './project-form.js';
import { targetsWork } from './targets-area.js';

const PROJECT_BOT = 'orca-project-bot';
const COORDINATOR = 'orca-coordinator';
const KINDS = [{ label: 'Project bot', value: PROJECT_BOT }, { label: 'Coordinator', value: COORDINATOR }];

/** What is left for the person to do, without the steps that this platform does not support. */
function coordinatorNextSteps(context: MenuContext, homeRoot: string): readonly string[] {
  const heading = 'Left to do for the Coordinator:';
  if (!targetsWork(context)) {
    return [
      heading, '  1. Restart the bot in Orca.',
      'To run roles as Orca workers it also needs Publish and Orca mode, which this menu supports on Linux and Windows only.'
    ];
  }
  return [
    heading,
    '  1. Publish EVCrate to a harness (main menu, Targets).',
    '  2. Turn on Orca mode (main menu, Targets).',
    `  3. Set workers.roles in ${orchestrationModePath(homeRoot)}.`,
    '  4. Restart the bot in Orca.'
  ];
}

/** Lets the person pick a free bot home and what to install there, shows the files, asks, and installs. */
export async function installBotFlow(context: MenuContext): Promise<AreaOutcome> {
  const { terminal, bridge, runtime } = context;
  const homeRoot = resolveHomeRoot({ env: runtime.env, cwd: runtime.cwd, platformHome: runtime.platformHome });
  const homes = listInstallableBotHomes(homeRoot);
  if (homes.length === 0) {
    writeLines(terminal, [
      `No bot to install into: every bot in ${join(homeRoot, '.orca', 'bots')} is already set up, or there is none.`,
      'Create the bot in Orca first.'
    ]);
    return 'back';
  }
  const home = await selectOne(terminal, {
    message: 'Install into', choices: homes.map((value) => ({ label: `${value.name} (${value.orcaBotName})`, value }))
  });
  if (home.kind !== 'value') return home.kind;
  const template = await selectOne(terminal, { message: 'Kind of bot', choices: KINDS });
  if (template.kind !== 'value') return template.kind;
  const project: PromptOutcome<readonly string[]> = template.value === PROJECT_BOT
    ? await askProject(terminal, runtime.cwd ?? process.cwd())
    : { kind: 'value', value: [] };
  if (project.kind !== 'value') return project.kind;

  const argv = ['bots', 'install', `--template=${template.value}`, `--name=${home.value.name}`, ...project.value];
  const preview = await ask(bridge, [...argv, '--dry-run']);
  if (bridge.stopCode() !== undefined) return 'interrupt';
  const force = canAdopt(home.value, template.value, preview);
  const approved = force
    ? await approveAdoption(context, homeRoot, home.value, argv, preview)
    : await approveInstall(context, home.value.name, argv, preview);
  if (approved.kind !== 'value') return approved.kind;
  if (!approved.value) return 'back';
  const exitCode = await bridge.run([...argv, '--apply', ...(force ? ['--force'] : [])]);
  if (exitCode === 0 && template.value === COORDINATOR) {
    writeLines(terminal, coordinatorNextSteps(context, homeRoot));
  }
  return 'back';
}

type Conflict = Extract<BotAnswer, { kind: 'conflict' }>;

/** Only a Coordinator that was installed by hand may be replaced. */
function canAdopt(home: BotCandidate, template: string, preview: BotAnswer): preview is Conflict {
  return template === COORDINATOR && home.hasCoordinatorAbility
    && preview.kind === 'conflict' && preview.code === 'DRIFT_DETECTED';
}

/** Says why nothing is installed. */
function refuse(
  { terminal, runtime }: MenuContext, answer: BotAnswer, argv: readonly string[]
): PromptOutcome<boolean> {
  if (answer.kind === 'conflict') {
    writeLines(terminal, [
      `Nothing was changed: ${answer.code}`, ...answer.drift.map((item) => `  ${driftText(item)}`),
      ...leadToCommand('To look at it again:', [...argv, '--dry-run'], shellPlatform(runtime))
    ]);
  } else if (answer.kind === 'failed') writeLines(terminal, [answer.reason, DEBUG_HINT]);
  return { kind: 'value', value: false };
}

async function approveInstall(
  context: MenuContext, name: string, argv: readonly string[], preview: BotAnswer
): Promise<PromptOutcome<boolean>> {
  if (preview.kind !== 'done') return refuse(context, preview, argv);
  writeLines(context.terminal, [`${name}:`, ...fileLines(preview.actions)]);
  return confirm(context.terminal, `Install into ${name}?`);
}

/** `--force` takes any bot and any content, so the bot and its files are checked here, before and after the question. */
async function approveAdoption(
  context: MenuContext, homeRoot: string, home: BotCandidate, argv: readonly string[], conflict: Conflict
): Promise<PromptOutcome<boolean>> {
  const { terminal, bridge } = context;
  const { name } = home;
  const stop = (reason: string): PromptOutcome<boolean> => {
    writeLines(terminal, [`Nothing was changed: ${reason}`]);
    return { kind: 'value', value: false };
  };
  const replaced = `${name} is no longer the Coordinator that was listed, or a file in it cannot be read.`;
  if (coordinatorSnapshot(homeRoot, home, []) === undefined) return stop(replaced);
  const forced = await ask(bridge, [...argv, '--dry-run', '--force']);
  if (bridge.stopCode() !== undefined) return { kind: 'interrupt' };
  if (forced.kind !== 'done') return refuse(context, forced, argv);
  // Memory is left out: it is only added to, and the bot may write it at any time.
  const paths = forced.actions.map((action) => action.path).filter((path) => path !== 'MEMORY.md');
  const before = coordinatorSnapshot(homeRoot, home, paths);
  if (before === undefined) return stop(replaced);
  writeLines(terminal, overwriteLines(
    name, conflict.drift, forced.actions, 'The whole SOUL.md and the ability files are replaced. Memory is kept.'
  ));
  const answer = await confirm(terminal, `Replace the whole SOUL.md and the ability files of ${name}?`);
  if (answer.kind !== 'value' || !answer.value) return answer;
  const now = coordinatorSnapshot(homeRoot, home, paths);
  if (now === undefined) return stop(replaced);
  return now === before ? answer : stop(`the files of ${name} changed after the question; try again.`);
}
