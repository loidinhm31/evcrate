import { canonicalJson } from '../protocol/json.js';
import { serializeControlPlaneError, CONTROL_PLANE_ERROR_DETAILS } from '../errors/control-plane-error.js';
import type { SerializedControlPlaneError } from '../errors/control-plane-error.js';
import { CONTROL_PLANE_EXIT_CODES } from '../errors/control-plane-error.js';
import type { ResourceResult } from '../protocol/resource-control.js';
import type { JsonValue } from '../protocol/json.js';
import type { CliOutput } from './types.js';

export interface CliErrorResult {
  readonly protocol: 'evcrate-cli';
  readonly protocolVersion: 1;
  readonly requestId: string;
  readonly command: string;
  readonly status: 'error';
  readonly error: SerializedControlPlaneError;
}

export interface CliBotsResult {
  readonly protocol: 'evcrate-cli';
  readonly protocolVersion: 1;
  readonly requestId: string;
  readonly command: `bots ${'list' | 'status' | 'install' | 'update'}`;
  readonly status: 'ok' | 'preview' | 'applied' | 'conflict';
  readonly payload: JsonValue;
}

export interface CliOrchestrationResult {
  readonly protocol: 'evcrate-cli';
  readonly protocolVersion: 1;
  readonly requestId: string;
  readonly command: 'orchestration set';
  readonly status: 'ok' | 'applied' | 'conflict';
  readonly payload: {
    readonly scope: 'home' | 'project';
    readonly path: string;
    /** The mode the file holds after the command. */
    readonly mode: 'native' | 'orca';
    readonly requestedMode: 'native' | 'orca';
  };
}

export type CliResult = ResourceResult | CliErrorResult | CliBotsResult | CliOrchestrationResult;

export interface RenderOptions {
  readonly json?: boolean;
  readonly isTTY?: boolean;
  readonly debug?: boolean;
}

export function createCliErrorResult(
  requestId: string,
  command: string,
  error: unknown
): CliErrorResult {
  return Object.freeze({
    protocol: 'evcrate-cli', protocolVersion: 1, requestId, command, status: 'error',
    error: serializeControlPlaneError(error)
  });
}

function formatLegacyLeftoversWarning(leftovers: unknown): string {
  if (!Array.isArray(leftovers) || leftovers.length === 0) return '';
  const lines = [
    '',
    'Warning: Preserved untracked legacy artifacts detected:',
    ...leftovers.map((l: Record<string, unknown>) => `  - [${String(l.target)}] ${String(l.path)} (${String(l.kind)})`),
    'Manual review recommended: these unmanaged files were preserved and not deleted. Review and back up any customizations before manual removal.'
  ];
  return lines.join('\n');
}

interface BotsTextEntry {
  readonly name: string;
  readonly orcaBotName: string | null;
  readonly templateId: string | null;
  readonly fromVersion?: string | null;
  readonly toVersion?: string;
  readonly actions?: readonly { readonly op: string }[];
  readonly state?: string;
  readonly project?: { readonly id: string } | null;
  readonly drift?: readonly BotsTextDrift[];
  readonly backup?: string | null;
  readonly error?: string;
}
interface BotsTextDrift { readonly bot?: string; readonly path: string; readonly kind: string; }

/** Folder names and manifest strings reach the terminal here, so control characters are removed. */
const printable = (value: string): string => value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, '?');

function botsText(result: CliBotsResult): string {
  const payload = result.payload as unknown as {
    readonly code?: string; readonly bots: readonly BotsTextEntry[]; readonly drift?: readonly BotsTextDrift[];
  };
  const lines = [result.status === 'conflict' ? `conflict ${payload.code}` : result.status];
  for (const bot of payload.bots) {
    const label = `${bot.name} (${bot.orcaBotName ?? '-'})`;
    if (bot.actions) {
      const changes = bot.actions.filter((action) => action.op !== 'unchanged').length;
      lines.push(`${label} ${bot.templateId} ${bot.fromVersion ?? 'none'}->${bot.toVersion} ${changes} change(s)`);
    } else {
      lines.push(`${label} ${bot.state} ${bot.project?.id ?? '-'}`);
    }
    // Additive to the one-line format: the restore point after a write, and why a bot could not be read.
    if (bot.backup) lines.push(`${bot.name} backup ${bot.backup}`);
    if (bot.error) lines.push(`${bot.name} error ${bot.error}`);
  }
  const drift = payload.drift ?? payload.bots.flatMap((bot) => (bot.drift ?? []).map((item) => ({ ...item, bot: bot.name })));
  lines.push(...drift.map((item) => `${item.bot} ${item.path} ${item.kind}`));
  return lines.map(printable).join('\n');
}

function orchestrationText({ status, payload }: CliOrchestrationResult): string {
  const lines = [status, `${payload.scope} ${payload.path} ${payload.mode}`];
  if (status === 'conflict') {
    lines.push(`The file was not changed. To use ${payload.requestedMode} mode, edit "mode" in ${payload.path}`);
  }
  return lines.map(printable).join('\n');
}

function statusText(result: Record<string, unknown>, debug = false): string {
  if (result.status === 'error') {
    const error = result.error as Record<string, unknown> | undefined;
    const isDebug = debug || process.argv.includes('--debug')
      || process.env.EVCRATE_DEBUG === '1' || process.env.EVCRATE_DEBUG === 'true';
    const detail = (isDebug && error && CONTROL_PLANE_ERROR_DETAILS.get(error))
      ? `\n[DEBUG] Detail: ${CONTROL_PLANE_ERROR_DETAILS.get(error)}`
      : '';
    return error ? `error ${String(error.code)}: ${String(error.message)}${detail}` : 'error';
  }
  if (result.command === 'orchestration set') return orchestrationText(result as unknown as CliOrchestrationResult);
  if (result.protocol === 'evcrate-cli') return botsText(result as unknown as CliBotsResult);
  if (result.status === 'recovered') return 'recovered';
  if (result.status === 'published' || result.status === 'activated') {
    const payload = result.payload as Record<string, unknown> | undefined;
    const warning = formatLegacyLeftoversWarning(payload?.legacyLeftovers);
    return `published${warning}`;
  }
  if (result.status === 'preview') {
    const payload = result.payload as Record<string, unknown> | undefined;
    const warning = formatLegacyLeftoversWarning(payload?.legacyLeftovers);
    return `preview${warning}`;
  }
  if (result.status === 'ok') {
    const payload = result.payload as Record<string, unknown> | undefined;
    if (result.operation === 'publish.clean') {
      return payload?.action === 'cleaned' ? 'cleaned' : 'nothing to clean';
    }
    return payload?.version ? `evcrate ${String(payload.version)}` : 'ok';
  }
  return String(result.status ?? 'ok');
}

export function renderResult(result: CliResult, options: RenderOptions = {}): string {
  const machine = options.json === true || options.isTTY !== true;
  if (machine) return `${canonicalJson(result)}\n`;
  return `${statusText(result as unknown as Record<string, unknown>, options.debug)}\n`;
}

export function writeResult(
  result: CliResult,
  output: CliOutput = { isTTY: Boolean(process.stdout.isTTY), write: (value) => process.stdout.write(value) },
  options: RenderOptions = {}
): string {
  const rendered = renderResult(result, { ...options, isTTY: options.isTTY ?? output.isTTY });
  output.write(rendered);
  return rendered;
}

export function exitCodeForResult(result: CliResult): number {
  if (result.protocol === 'evcrate-cli' && result.status === 'error') return CONTROL_PLANE_EXIT_CODES[result.error.category];
  if (result.status === 'ok' || result.status === 'preview' || result.status === 'applied'
    || result.status === 'published' || result.status === 'activated' || result.status === 'recovered') return 0;
  if (result.status === 'conflict') return 4;
  if (result.status === 'error') return CONTROL_PLANE_EXIT_CODES[result.error.category];
  return 6;
}
