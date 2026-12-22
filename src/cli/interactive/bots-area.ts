import type { botsStatus } from '../../bots/bot-inventory.js';
import { DEBUG_HINT, failureText, writeLines } from './command-bridge.js';
import { selectOne } from './list-prompts.js';
import type { AreaOutcome, MenuArea, MenuContext } from './main-menu.js';

type BotStatus = ReturnType<typeof botsStatus>['payload']['bots'][number] & { readonly error?: string };

interface BotAction {
  readonly label: string;
  run(context: MenuContext): Promise<void>;
}

const ACTIONS: readonly BotAction[] = [{ label: 'Status', run: showStatus }];

export const botsArea: MenuArea = {
  label: 'Bots',
  async open(context): Promise<AreaOutcome> {
    const choices = ACTIONS.map((action) => ({ label: action.label, value: action }));
    for (;;) {
      const choice = await selectOne(context.terminal, { message: 'Bots', choices });
      if (choice.kind !== 'value') return choice.kind;
      await choice.value.run(context);
      if (context.bridge.stopCode() !== undefined) return 'interrupt';
    }
  }
};

async function showStatus({ terminal, bridge }: MenuContext): Promise<void> {
  const argv = ['bots', 'status', '--all'];
  bridge.show(argv);
  const answer = await bridge.query(argv);
  if (answer.result === undefined) return;
  if (answer.exitCode !== 0) {
    writeLines(terminal, [failureText(answer), DEBUG_HINT]);
    return;
  }
  const { bots } = (answer.result as unknown as { readonly payload: { readonly bots: readonly BotStatus[] } }).payload;
  writeLines(terminal, bots.length === 0 ? ['No bots found.'] : bots.flatMap(statusLines));
}

/** One short line per fact, so long paths wrap without breaking a table. */
function statusLines(bot: BotStatus): string[] {
  const { project } = bot;
  return [
    `${bot.name} (${bot.orcaBotName ?? '-'}): ${bot.state}`,
    `  version: ${bot.installedVersion ?? '-'} installed, ${bot.availableVersion ?? '-'} available`,
    `  project: ${project ? `${project.name} (${project.id}) ${project.root}` : '-'}`,
    ...bot.drift.map((item) => `  drift: ${item.path} ${item.kind}`),
    ...(bot.error === undefined ? [] : [`  error: ${bot.error}`])
  ];
}
