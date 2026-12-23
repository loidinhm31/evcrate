import { linkSync, lstatSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolvePublicationProjectContext, type InvocationContext } from '../context/invocation-context.js';
import { ControlPlaneError, exitCodeForError } from '../errors/control-plane-error.js';
import { shouldSync, syncDirectory } from '../filesystem/atomic.js';
import { assertNoSymlinkAncestors, assertRealDirectory, assertRegularFile } from '../filesystem/paths.js';
import type { CliOptions } from './arguments.js';

export type OrchestrationMode = NonNullable<CliOptions['orchestrationMode']>;

/** The folder whose `.evcrate/orchestration.json` the chosen scope uses. */
export function orchestrationModeRoot(options: CliOptions, context: InvocationContext): string {
  return options.scope === 'project' ? resolvePublicationProjectContext(context).canonicalRoot : context.homeRoot;
}

export const orchestrationModePath = (root: string): string => join(root, '.evcrate', 'orchestration.json');

/** Creates the mode file. An existing file is never changed. */
export function seedOrchestrationMode(root: string, mode: OrchestrationMode): 'created' | 'preserved' {
  const directory = join(root, '.evcrate');
  assertNoSymlinkAncestors(directory);
  assertRealDirectory(root);
  try { mkdirSync(directory, { mode: 0o700 }); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  assertRealDirectory(directory);

  const destination = orchestrationModePath(root);
  const existing = lstatSync(destination, { throwIfNoEntry: false });
  if (existing) {
    if (!existing.isFile()) throw new ControlPlaneError('PATH_UNSAFE');
    return 'preserved';
  }

  const staging = mkdtempSync(join(directory, '.orchestration-'));
  try {
    const temporary = join(staging, 'mode.json');
    writeFileSync(temporary, `${JSON.stringify({ mode })}\n`, { flag: 'wx', mode: 0o600, flush: shouldSync() });
    assertNoSymlinkAncestors(directory);
    // A hard link installs complete bytes without replacing a concurrently created file.
    try { linkSync(temporary, destination); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      assertRegularFile(destination);
      return 'preserved';
    }
    syncDirectory(directory);
    return 'created';
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

// CLI-only setup after a committed harness publication; not a managed resource.
export function seedPublishedOrchestrationMode(options: CliOptions, context: InvocationContext): number | undefined {
  const mode = options.orchestrationMode;
  if (mode === undefined) return undefined;
  const label = options.scope === 'project' ? '<project-root>' : '~';
  const location = `${label}/.evcrate/orchestration.json`;
  try {
    const outcome = seedOrchestrationMode(orchestrationModeRoot(options, context), mode);
    process.stderr.write(outcome === 'created'
      ? `[orchestration] Created ${location} with mode ${mode}.\n`
      : `[orchestration] Preserved existing ${location}; requested mode was not applied.\n`);
    return undefined;
  } catch (error) {
    const failure = error instanceof ControlPlaneError ? error : new ControlPlaneError('PUBLICATION_FAILED');
    process.stderr.write(`[orchestration] Harness publication committed, but could not initialize ${location} (${failure.code}).\n`);
    return exitCodeForError(failure);
  }
}
