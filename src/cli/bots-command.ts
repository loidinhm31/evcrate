/** `evcrate bots` dispatch: a non-resource `evcrate-cli` result over the `src/bots` library. */
import { resolve } from 'node:path';
import { readOrcaBotIdentity } from '../bots/bot-inputs.js';
import { botsStatus, installBot, listBots, updateBots, type BotOperationContext } from '../bots/bot-operations.js';
import { loadRegisteredTemplate, templateNeedsProject } from '../bots/bot-template-registry.js';
import type { InvocationContext } from '../context/invocation-context.js';
import type { JsonValue } from '../protocol/json.js';
import type { CliInvocation } from './arguments.js';
import type { BotsAction } from './bots-arguments.js';
import type { CliBotsResult } from './output.js';
import type { CliRuntime } from './types.js';

/** Display name for install/update summaries; an unreadable `bot.json` must not hide the outcome. */
function orcaBotName(botHome: string): string | null {
  try { return readOrcaBotIdentity(botHome).orcaBotName; } catch { return null; }
}

function runAction(action: BotsAction, invocation: CliInvocation, context: InvocationContext, runtime: CliRuntime) {
  const { options } = invocation;
  const operation: BotOperationContext = {
    homeRoot: context.homeRoot, stateRoot: context.stateRoot, packageRoot: context.packageRoot,
    now: runtime.now ?? Date.now
  };
  const templateDir = options.templateDir === undefined
    ? undefined : resolve(runtime.cwd ?? process.cwd(), options.templateDir);
  // An id that is not bundled must fail rather than select no bots.
  if ((action === 'list' || action === 'update') && options.template !== undefined) {
    loadRegisteredTemplate({ templateId: options.template, packageRoot: context.packageRoot, templateDir });
  }
  switch (action) {
    case 'list': return listBots(operation, { templateId: options.template });
    case 'status': return botsStatus(operation, { name: options.name });
    case 'install': return installBot(operation, {
      // Presence is enforced by the parser. The raw root and bot home keep the library's absolute-path checks.
      templateId: options.template!, name: options.name!,
      project: templateNeedsProject(options.template!) ? {
        projectId: context.projectId!, projectName: options.projectName!, projectRoot: options.projectRoot!,
        branch: options.branch, stack: options.stack
      } : null,
      botHome: options.botHome, templateDir, force: options.force, apply: options.apply === true
    });
    case 'update': return updateBots(operation, {
      name: options.name, all: options.all, templateId: options.template, templateDir,
      force: options.force, apply: options.apply === true
    });
  }
}

export function runBotsCommand(
  action: BotsAction, invocation: CliInvocation, context: InvocationContext, runtime: CliRuntime, requestId: string
): CliBotsResult {
  const outcome = runAction(action, invocation, context, runtime);
  const payload = action === 'install' || action === 'update'
    ? {
      ...outcome.payload,
      bots: (outcome.payload.bots as readonly { botHome: string }[])
        .map((bot) => ({ ...bot, orcaBotName: orcaBotName(bot.botHome) }))
    }
    : outcome.payload;
  return Object.freeze({
    protocol: 'evcrate-cli', protocolVersion: 1, requestId, command: `bots ${action}` as const,
    status: outcome.status, payload: payload as unknown as JsonValue
  });
}
