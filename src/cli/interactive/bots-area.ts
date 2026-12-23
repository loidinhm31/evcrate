import type { BotStatus } from './bot-rows.js';
import { installBotFlow } from './bots-install-flow.js';
import { readBots, updateBotsFlow } from './bots-update-flow.js';
import { writeLines } from './command-bridge.js';
import { selectOne } from './list-prompts.js';
import type { AreaOutcome, MenuArea, MenuContext } from './main-menu.js';

interface BotAction {
  readonly label: string;
  /** `back` shows this menu again. */
  run(context: MenuContext): Promise<AreaOutcome>;
}

const ACTIONS: readonly BotAction[] = [
  { label: 'Status', run: showStatus },
  { label: 'Update', run: updateBotsFlow },
  { label: 'Install', run: installBotFlow }
];

export const botsArea: MenuArea = {
  label: 'Bots',
  async open(context): Promise<AreaOutcome> {
    const choices = ACTIONS.map((action) => ({ label: action.label, value: action }));
    for (;;) {
      const choice = await selectOne(context.terminal, { message: 'Bots', choices });
      if (choice.kind !== 'value') return choice.kind;
      const outcome = await choice.value.run(context);
      if (outcome === 'interrupt' || context.bridge.stopCode() !== undefined) return 'interrupt';
    }
  }
};

async function showStatus(context: MenuContext): Promise<AreaOutcome> {
  context.bridge.show(['bots', 'status', '--all']);
  writeLines(context.terminal, (await readBots(context) ?? []).flatMap(statusLines));
  return 'back';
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
