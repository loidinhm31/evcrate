import { contentSnapshot } from '../../bots/bot-candidates.js';
import type { DriftItem } from '../../bots/bot-change-plan.js';
import {
  canOverwrite, fileLines, overwriteLines, readAnswer, updateArguments, updateRows
} from './bot-rows.js';
import type { BotAnswer, BotStatus, FileAction } from './bot-rows.js';
import { commandLine, DEBUG_HINT, failureText, writeLines } from './command-bridge.js';
import type { CommandBridge } from './command-bridge.js';
import { confirm } from './line-prompts.js';
import { selectMany } from './list-prompts.js';
import type { AreaOutcome, MenuContext } from './main-menu.js';

interface UpdatePlan {
  readonly name: string;
  /** Local edits that the update would replace; empty for a normal update. */
  readonly edits: readonly DriftItem[];
  readonly actions: readonly FileAction[];
  /** What an overwrite would replace, to notice a second edit of a file that is already in `edits`. */
  readonly content?: string;
}

/** Every bot with its state, or undefined when they could not be read; the reason is on the screen then. */
export async function readBots({ bridge, terminal }: MenuContext): Promise<readonly BotStatus[] | undefined> {
  const answer = await bridge.query(['bots', 'status', '--all']);
  if (answer.result === undefined) return undefined;
  if (answer.exitCode !== 0) {
    writeLines(terminal, [failureText(answer), DEBUG_HINT]);
    return undefined;
  }
  const { bots } = (answer.result as unknown as { readonly payload: { readonly bots: readonly BotStatus[] } }).payload;
  if (bots.length === 0) writeLines(terminal, ['No bots found.']);
  return bots;
}

/** Shows a command and runs it. The caller checks `stopCode()` before it uses the answer. */
export async function ask(bridge: CommandBridge, argv: readonly string[]): Promise<BotAnswer> {
  bridge.show(argv);
  return readAnswer(await bridge.query(argv));
}

/**
 * Dry runs one bot; a string says why it cannot be updated. `--force` also skips the identity check, so it is
 * only used after a dry run without it found nothing but local edits.
 */
async function planUpdate(
  bot: BotStatus, bridge: CommandBridge, run: (argv: readonly string[]) => Promise<BotAnswer>
): Promise<UpdatePlan | string> {
  const { name } = bot;
  const normal = await run(updateArguments(name, '--dry-run'));
  if (normal.kind === 'done') return { name, edits: [], actions: normal.actions };
  const onlyEdits = bot.state === 'drifted' && normal.kind === 'conflict'
    && normal.code === 'DRIFT_DETECTED' && canOverwrite(normal.drift);
  if (!onlyEdits || bridge.stopCode() !== undefined) return normal.reason;
  const forced = await run(updateArguments(name, '--dry-run', '--force'));
  if (forced.kind !== 'done') return forced.reason;
  // The bot may write its memory at any time, and an update only adds to that file.
  const paths = forced.actions.map(({ path }) => path).filter((path) => path !== 'MEMORY.md');
  const content = contentSnapshot(bot.botHome, paths);
  if (content === undefined) return 'its files cannot be read';
  return { name, edits: normal.drift, actions: forced.actions, content };
}

/** Lets the person pick bots, shows what would change, asks, and updates them one at a time. */
export async function updateBotsFlow(context: MenuContext): Promise<AreaOutcome> {
  const { terminal, bridge } = context;
  const bots = await readBots(context);
  if (bots === undefined || bots.length === 0) return 'back';
  if (!bots.some((bot) => bot.state === 'outdated')) writeLines(terminal, ['No bot is outdated.']);
  const picked = await selectMany(terminal, { message: 'Update bots', choices: updateRows(bots) });
  if (picked.kind !== 'value') return picked.kind;

  const results = new Map(picked.value.map((bot) => [bot.name, 'not run']));
  const plans = new Map<BotStatus, UpdatePlan>();
  for (const bot of picked.value) {
    const plan = await planUpdate(bot, bridge, (argv) => ask(bridge, argv));
    if (bridge.stopCode() !== undefined) return 'interrupt';
    if (typeof plan === 'string') {
      results.set(bot.name, `failed, ${plan}`);
      writeLines(terminal, [`${bot.name} is left out: ${plan}`]);
    } else {
      plans.set(bot, plan);
      if (plan.edits.length === 0) writeLines(terminal, [`${bot.name}:`, ...fileLines(plan.actions)]);
    }
  }

  // Every question comes before the first write, so Esc on any of them leaves all bots as they are.
  const approved = await askApproval(context, plans, results);
  if (approved === 'back') writeLines(terminal, ['Nothing was changed.']);
  if (typeof approved === 'string') return approved;
  await applyPlans(context, approved, results);
  writeLines(terminal, ['Result:', ...[...results].map(([name, result]) => `  ${name}: ${result}`)]);
  if ([...results.values()].some((result) => result.startsWith('failed'))) writeLines(terminal, [DEBUG_HINT]);
  return bridge.stopCode() === undefined ? 'back' : 'interrupt';
}

/** One question for all normal updates, then one for each bot whose local edits would be replaced. */
async function askApproval(
  { terminal }: MenuContext, plans: ReadonlyMap<BotStatus, UpdatePlan>, results: Map<string, string>
): Promise<ReadonlyMap<BotStatus, UpdatePlan> | AreaOutcome> {
  const approved = new Map<BotStatus, UpdatePlan>();
  const normal = [...plans].filter(([, plan]) => plan.edits.length === 0);
  const edited = [...plans].filter(([, plan]) => plan.edits.length > 0);
  const questions = [
    ...(normal.length === 0 ? [] : [{
      about: normal,
      lines: [`These bots must be idle: ${normal.map(([, plan]) => plan.name).join(', ')}`],
      question: `Update ${normal.length} bot(s)?`
    }]),
    ...edited.map(([bot, plan]) => ({
      about: [[bot, plan] as const],
      lines: overwriteLines(plan.name, plan.edits, plan.actions, 'The local edits are replaced.'),
      question: `Overwrite the local edits of ${plan.name}?`
    }))
  ];
  for (const { about, lines, question } of questions) {
    writeLines(terminal, lines);
    const answer = await confirm(terminal, question);
    if (answer.kind !== 'value') return answer.kind;
    for (const [bot, plan] of about) {
      if (answer.value) approved.set(bot, plan);
      else results.set(plan.name, 'declined');
    }
  }
  return approved;
}

/** A failed bot does not stop the others; a signal does, and the rest stay `not run`. */
async function applyPlans(
  { bridge }: MenuContext, plans: ReadonlyMap<BotStatus, UpdatePlan>, results: Map<string, string>
): Promise<void> {
  for (const [bot, plan] of plans) {
    const { name } = plan;
    const overwrite = plan.edits.length > 0;
    if (overwrite) {
      // The question may have been open for a long time, and `--force` would not notice a change since then.
      const now = await planUpdate(bot, bridge, async (argv) => readAnswer(await bridge.query(argv)));
      if (bridge.stopCode() !== undefined) return;
      if (JSON.stringify(now) !== JSON.stringify(plan)) {
        results.set(name, `failed, ${typeof now === 'string' ? now : 'its files changed after the question; try again'}`);
        continue;
      }
    }
    const answer = await ask(bridge, updateArguments(name, '--apply', ...(overwrite ? ['--force'] : [])));
    if (bridge.stopCode() !== undefined) {
      results.set(name, `interrupted, check it with ${commandLine(['bots', 'status', `--name=${name}`])}`);
      return;
    }
    if (answer.kind !== 'done') results.set(name, `failed, ${answer.reason}`);
    else results.set(name, `${overwrite ? 'overwritten' : 'updated'}${answer.backup ? `, backup in ${answer.backup}` : ''}`);
  }
}
