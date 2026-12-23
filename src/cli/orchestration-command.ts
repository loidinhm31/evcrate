/** `evcrate orchestration set`: writes the Orca mode file of one scope and publishes nothing. */
import type { InvocationContext } from '../context/invocation-context.js';
import { ControlPlaneError } from '../errors/control-plane-error.js';
import { readBoundedFile } from '../filesystem/hashing.js';
import { isPlainObject, parseJsonDocument } from '../protocol/json.js';
import type { CliOptions } from './arguments.js';
import { orchestrationModePath, orchestrationModeRoot, seedOrchestrationMode, type OrchestrationMode } from './orchestration-mode-seed.js';
import type { CliOrchestrationResult } from './output.js';

const ACCEPTED = new Set([
  '--orchestration-mode', '--scope', '--project-root', '--home', '--state-home', '--timeout', '--protocol-version'
]);
/** The limit of `orchestration-mode.cjs`, which reads the file when a role is routed. */
const MAX_MODE_FILE_BYTES = 16 * 1024;

/** `present` holds each option name given, without `--json` and `--debug`. */
export function validateOrchestrationOptions(present: ReadonlySet<string>): void {
  if (!present.has('--orchestration-mode') || [...present].some((option) => !ACCEPTED.has(option))) {
    throw new ControlPlaneError('USAGE_INVALID');
  }
}

function readMode(path: string): OrchestrationMode {
  let value: unknown;
  try {
    // `ignoreBOM` keeps a byte order mark in the text, so that it is refused here as it is by the reader.
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    value = parseJsonDocument(decoder.decode(readBoundedFile(path, MAX_MODE_FILE_BYTES)));
  } catch (error) {
    if (error instanceof ControlPlaneError || (error as NodeJS.ErrnoException).syscall !== undefined) throw error;
    throw new ControlPlaneError('VALIDATION_INVALID', `${path} is not a valid mode file: ${(error as Error).message}`);
  }
  const mode = isPlainObject(value) ? value.mode : undefined;
  if (mode !== 'native' && mode !== 'orca') {
    throw new ControlPlaneError('VALIDATION_INVALID', `${path} has no "mode" of "native" or "orca"`);
  }
  return mode;
}

export function runOrchestrationCommand(
  options: CliOptions, context: InvocationContext, requestId: string
): CliOrchestrationResult {
  const requestedMode = options.orchestrationMode;
  if (requestedMode === undefined) throw new ControlPlaneError('USAGE_INVALID');
  const root = orchestrationModeRoot(options, context);
  const path = orchestrationModePath(root);
  const created = seedOrchestrationMode(root, requestedMode) === 'created';
  const mode = created ? requestedMode : readMode(path);
  return Object.freeze({
    protocol: 'evcrate-cli', protocolVersion: 1, requestId, command: 'orchestration set',
    status: created ? 'applied' : mode === requestedMode ? 'ok' : 'conflict',
    payload: Object.freeze({ scope: options.scope, path, mode, requestedMode })
  });
}
