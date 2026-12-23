/** Read-only `list` and `status` views over the discovered bots. */
import { ControlPlaneError } from '../errors/control-plane-error.js';
import type { DriftItem } from './bot-change-plan.js';
import { detectDrift } from './bot-drift.js';
import { assertBotHome, readOrcaBotIdentity } from './bot-inputs.js';
import type { BotManifest } from './bot-manifest.js';
import { discoverBots, resolveBotByName, type DiscoveredBot } from './bot-registry.js';
import type { LoadedBotTemplate } from './bot-template-loader.js';
import { loadRegisteredTemplate } from './bot-template-registry.js';

export interface BotRoots {
  readonly homeRoot: string;
  readonly stateRoot: string;
  readonly packageRoot: string;
}

export type BotState = 'current' | 'outdated' | 'drifted' | 'identity-mismatch' | 'missing' | 'orphan';

function identityFields(bot: DiscoveredBot) {
  const manifest = bot.manifest;
  const project = manifest?.project ?? null;
  return {
    name: bot.name,
    orcaBotName: manifest?.bot.orcaBotName ?? null,
    orcaBotId: manifest?.bot.orcaBotId ?? null,
    botHome: bot.botHome,
    project: project && { id: project.id, name: project.name, root: project.root },
    templateId: bot.templateId
  };
}

/** Many validators throw without a detail; a failure must still be reported. */
export function errorReason(error: ControlPlaneError): string {
  return error.detail ?? `${error.code}: ${error.message}`;
}

/** Why a bot could not be read; absent for a healthy one. */
function errorField(detail: string | undefined): { error?: string } {
  return detail === undefined ? {} : { error: detail };
}

/** One unreadable bot is reported as drifted and never fails the others. */
function inspectFiles(botHome: string, manifest: BotManifest): { drift: DriftItem[]; error?: string } {
  try {
    assertBotHome(botHome);
    return { drift: detectDrift(botHome, manifest) };
  } catch (error) {
    if (error instanceof ControlPlaneError) return { drift: [], error: errorReason(error) };
    if (error instanceof Error && 'syscall' in error) return { drift: [], error: error.message };
    throw error;
  }
}

export function listBots(roots: BotRoots, filter: { readonly templateId?: string } = {}) {
  const bots = discoverBots(roots)
    .filter((bot) => filter.templateId === undefined || bot.templateId === filter.templateId)
    .map((bot) => ({
      ...identityFields(bot), templateVersion: bot.manifest?.templateVersion ?? null, source: bot.source, state: bot.state,
      ...errorField(bot.manifestError && errorReason(bot.manifestError))
    }));
  return { status: 'ok' as const, payload: { bots } };
}

function availableTemplate(templateId: string, packageRoot: string): LoadedBotTemplate | null {
  try { return loadRegisteredTemplate({ templateId, packageRoot }); } catch (error) {
    if (error instanceof ControlPlaneError && error.code === 'CAPABILITY_UNSUPPORTED') return null;
    throw error;
  }
}

function identityMatches(botHome: string, manifest: BotManifest): boolean {
  try { return readOrcaBotIdentity(botHome).orcaBotId === manifest.bot.orcaBotId; } catch { return false; }
}

function inspectBot(bot: DiscoveredBot, packageRoot: string) {
  const manifest = bot.manifest;
  const base = { ...identityFields(bot), installedVersion: manifest?.templateVersion ?? null };
  if (!manifest) {
    return { ...base, availableVersion: null, state: 'missing' as BotState, drift: [] as DriftItem[],
      ...errorField(bot.manifestError && errorReason(bot.manifestError)) };
  }
  const template = availableTemplate(manifest.templateId, packageRoot);
  const availableVersion = template?.definition.templateVersion ?? null;
  if (bot.state === 'orphan') return { ...base, availableVersion, state: 'orphan' as BotState, drift: [] as DriftItem[] };
  const { drift, error } = inspectFiles(bot.botHome, manifest);
  const state: BotState = !identityMatches(bot.botHome, manifest) ? 'identity-mismatch'
    : error !== undefined || drift.length ? 'drifted'
      : template && template.templateHash !== manifest.templateHash ? 'outdated' : 'current';
  return { ...base, availableVersion, state, drift, ...errorField(error) };
}

export function botsStatus(roots: BotRoots, selection: { readonly name?: string }) {
  const discovered = discoverBots(roots);
  const selected = selection.name === undefined ? discovered : [resolveBotByName(discovered, selection.name)];
  return { status: 'ok' as const, payload: { bots: selected.map((bot) => inspectBot(bot, roots.packageRoot)) } };
}
