/** `install` and `update`: preview or apply under the bot lock. `list`/`status` live in bot-inventory. */
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { withLock } from '../filesystem/locking.js';
import { applyBotPlans, type ApplyHooks } from './bot-apply-transaction.js';
import type { BotChangePlan } from './bot-change-plan.js';
import { assertBotHome, resolveBotHome, type ProjectInputs } from './bot-inputs.js';
import { planInstall } from './bot-install-plan.js';
import { errorReason, type BotRoots } from './bot-inventory.js';
import { discoverBots, resolveBotByName, type DiscoveredBot } from './bot-registry.js';
import { loadRegisteredTemplate, templateNeedsProject } from './bot-template-registry.js';
import { planUpdate } from './bot-update-plan.js';

export { botsStatus, listBots, type BotRoots } from './bot-inventory.js';

export const BOT_LOCK_NAME = 'orca-bots';

export interface BotOperationContext extends BotRoots {
  readonly now: () => number;
  readonly hooks?: ApplyHooks;
}

export interface InstallOptions {
  readonly templateId: string;
  readonly name: string;
  /** Null exactly for a template that serves no project. */
  readonly project: ProjectInputs | null;
  readonly botHome?: string;
  readonly templateDir?: string;
  readonly force?: boolean;
  readonly apply: boolean;
}

export interface UpdateOptions {
  /** One bot by name; omit it and set `all` for every non-orphan bot. */
  readonly name?: string;
  readonly all?: boolean;
  readonly templateId?: string;
  readonly templateDir?: string;
  readonly force?: boolean;
  readonly apply: boolean;
}

/** Conflicts in any bot stop the whole run before anything is written. */
function finish(context: BotOperationContext, plans: readonly BotChangePlan[], apply: boolean) {
  const conflicts = plans.map((plan) => plan.conflict);
  const code = (['IDENTITY_MISMATCH', 'ALREADY_INSTALLED', 'DRIFT_DETECTED'] as const).find((item) => conflicts.includes(item));
  const backups = apply && !code ? applyBotPlans(plans, context) : new Map<string, string>();
  const bots = plans.map((plan) => ({
    name: plan.name, botHome: plan.botHome, templateId: plan.templateId,
    fromVersion: plan.fromVersion, toVersion: plan.toVersion, actions: plan.actions,
    ...(apply && !code ? { backup: backups.get(plan.botHome) ?? null } : {}),
    ...(plan.conflict ? { conflict: plan.conflict } : {})
  }));
  if (code) {
    return { status: 'conflict' as const, payload: { code, drift: plans.flatMap((plan) => plan.drift), bots } };
  }
  const drift = plans.flatMap((plan) => plan.drift);
  return { status: apply ? 'applied' as const : 'preview' as const, payload: { drift, bots } };
}

/** A dry run is read-only and needs no lock. */
function locked<T>(context: BotOperationContext, apply: boolean, run: () => T): T {
  return apply ? withLock(context.stateRoot, BOT_LOCK_NAME, run) : run();
}

export function installBot(context: BotOperationContext, options: InstallOptions) {
  return locked(context, options.apply, () => {
    const template = loadRegisteredTemplate({
      templateId: options.templateId, packageRoot: context.packageRoot, templateDir: options.templateDir
    });
    const needsProject = templateNeedsProject(options.templateId);
    if (needsProject !== (options.project !== null)) {
      throw new ControlPlaneError('VALIDATION_INVALID',
        `template "${options.templateId}" ${needsProject ? 'needs a project' : 'takes no project'}`);
    }
    const botHome = resolveBotHome({ name: options.name, homeRoot: context.homeRoot, botHome: options.botHome });
    const plan = planInstall({
      name: options.name, botHome, template, project: options.project, now: context.now, force: options.force ?? false
    });
    return finish(context, [plan], options.apply);
  });
}

function selectBots(context: BotOperationContext, options: UpdateOptions): readonly DiscoveredBot[] {
  const bots = discoverBots(context);
  if (options.name !== undefined) return [resolveBotByName(bots, options.name)];
  if (!options.all) throw new ControlPlaneError('VALIDATION_INVALID', 'choose one bot name or all bots');
  return bots.filter((bot) => bot.state !== 'orphan' && (bot.manifest || bot.manifestError)
    && (options.templateId === undefined || bot.templateId === options.templateId));
}

function planBot(context: BotOperationContext, bot: DiscoveredBot, options: UpdateOptions): BotChangePlan {
  if (bot.manifestError) {
    throw new ControlPlaneError(bot.manifestError.code, `bot "${bot.name}": ${errorReason(bot.manifestError)}`);
  }
  if (!bot.manifest) throw new ControlPlaneError('VALIDATION_INVALID', `bot "${bot.name}" has no manifest at ${bot.botHome}`);
  if (options.templateId !== undefined && options.templateId !== bot.manifest.templateId) {
    throw new ControlPlaneError('VALIDATION_INVALID', `bot "${bot.name}" was installed from "${bot.manifest.templateId}"`);
  }
  const template = loadRegisteredTemplate({
    templateId: bot.manifest.templateId, packageRoot: context.packageRoot, templateDir: options.templateDir
  });
  return planUpdate({ botHome: assertBotHome(bot.botHome), template, now: context.now, force: options.force ?? false });
}

export function updateBots(context: BotOperationContext, options: UpdateOptions) {
  return locked(context, options.apply, () => finish(
    context, selectBots(context, options).map((bot) => planBot(context, bot, options)), options.apply
  ));
}
