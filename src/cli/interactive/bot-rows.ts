import type { DriftItem } from '../../bots/bot-change-plan.js';
import type { botsStatus } from '../../bots/bot-inventory.js';
import type { installBot, updateBots } from '../../bots/bot-operations.js';
import { failureText } from './command-bridge.js';
import type { QueryAnswer } from './command-bridge.js';
import { commandLines } from './command-line.js';
import type { MultiChoice } from './list-prompts.js';

export type BotStatus = ReturnType<typeof botsStatus>['payload']['bots'][number] & { readonly error?: string };
type CommandResult = ReturnType<typeof installBot> | ReturnType<typeof updateBots>;
export type FileAction = CommandResult['payload']['bots'][number]['actions'][number];

/** What an install or update of one bot answered. */
export type BotAnswer =
  | { readonly kind: 'done'; readonly actions: readonly FileAction[]; readonly backup: string | undefined }
  | { readonly kind: 'conflict'; readonly code: string; readonly drift: readonly DriftItem[]; readonly reason: string }
  | { readonly kind: 'failed'; readonly reason: string };

const FILE_VERBS: Readonly<Record<FileAction['op'], string>> = {
  create: 'create', update: 'update', delete: 'delete', 'append-seed': 'add lines to', unchanged: 'keep'
};

/** Free text and names go in as `--option=value`, so a value can never be read as an option. */
export function updateArguments(name: string, ...flags: readonly string[]): readonly string[] {
  return ['bots', 'update', `--name=${name}`, ...flags];
}

/** Local edits that `--force` can replace. It cannot repair damaged markers. */
export function canOverwrite(drift: readonly DriftItem[]): boolean {
  return !drift.some((item) => item.kind === 'markers-corrupted');
}

export const driftText = (item: DriftItem): string => `${item.path} ${item.kind}`;

/** The bots `bots update --name` would choose from, as in `resolveBotByName`: orphans never count, live bots win. */
function sharesName(bot: BotStatus, bots: readonly BotStatus[]): boolean {
  const usable = bots.filter((other) => other.name === bot.name && other.state !== 'orphan');
  const live = usable.filter((other) => other.state !== 'missing' || other.error !== undefined);
  const candidates = live.length > 0 ? live : usable;
  return candidates.length > 1 && candidates.includes(bot);
}

/** Where to read more about a bot. A row has room for one line only, so any other form names no exact command. */
function inspectHint(name: string, platform: NodeJS.Platform): string {
  const { kind, lines } = commandLines(updateArguments(name, '--dry-run'), platform);
  return kind === 'one' ? `see ${lines[0]}` : "run bots update --dry-run with the bot's name";
}

function disabledReason(
  bot: BotStatus, bots: readonly BotStatus[], platform: NodeJS.Platform
): string | undefined {
  const inspect = inspectHint(bot.name, platform);
  if (bot.state === 'orphan') return 'orphan: a copy, or its bot has moved';
  if (sharesName(bot, bots)) return 'name used twice';
  if (bot.state === 'identity-mismatch') return 'identity mismatch: another Orca bot now uses this folder';
  if (bot.error !== undefined) return `${bot.error}; ${inspect}`;
  if (bot.state === 'missing') return 'missing: the folder or its manifest is gone';
  if (bot.state === 'current') return 'up to date';
  return canOverwrite(bot.drift) ? undefined : `damaged markers in SOUL.md; ${inspect}`;
}

/** One row per bot. Only outdated bots start ticked; a bot with local edits must be ticked by hand. */
export function updateRows(
  bots: readonly BotStatus[], platform: NodeJS.Platform
): readonly MultiChoice<BotStatus>[] {
  return bots.map((bot) => {
    const reason = disabledReason(bot, bots, platform);
    const edits = bot.drift.length === 0 ? '' : `  local edits: overwrite ${bot.drift.map(driftText).join(', ')}`;
    const versions = `${bot.installedVersion ?? '-'} -> ${bot.availableVersion ?? '-'}`;
    return {
      label: `${bot.name}  ${bot.state}  ${versions}  ${bot.project?.name ?? '-'}${reason === undefined ? edits : ''}`,
      value: bot,
      preselected: bot.state === 'outdated',
      ...(reason === undefined ? {} : { disabledReason: reason })
    };
  });
}

export function readAnswer(answer: QueryAnswer): BotAnswer {
  if (answer.result === undefined || answer.result.status === 'error') {
    return { kind: 'failed', reason: failureText(answer) };
  }
  const { payload } = answer.result as unknown as CommandResult;
  if ('code' in payload && payload.code !== undefined) {
    const files = payload.drift.map(driftText).join(', ');
    return { kind: 'conflict', code: payload.code, drift: payload.drift, reason: `${payload.code}${files && `: ${files}`}` };
  }
  const [bot] = payload.bots;
  if (answer.exitCode !== 0 || bot === undefined) return { kind: 'failed', reason: failureText(answer) };
  return { kind: 'done', actions: bot.actions, backup: ('backup' in bot && bot.backup) || undefined };
}

/** The files a command creates, updates, deletes or adds lines to. An update of SOUL.md may keep the text around its blocks. */
export function fileLines(actions: readonly FileAction[]): readonly string[] {
  const changes = actions.filter((action) => action.op !== 'unchanged');
  return changes.length === 0 ? ['  no file changes'] : changes.map((action) => `  ${FILE_VERBS[action.op]} ${action.path}`);
}

/** What a person must see before the extra confirmation that allows `--force`. */
export function overwriteLines(
  name: string, edits: readonly DriftItem[], actions: readonly FileAction[], replaced: string
): readonly string[] {
  return [
    `${name} has files that differ from what EVCrate wrote:`,
    ...edits.map((item) => `  ${driftText(item)}`),
    'If you say yes:',
    ...fileLines(actions),
    `${replaced} The old files are kept in a backup folder. The bot must be idle.`
  ];
}
