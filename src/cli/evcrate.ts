#!/usr/bin/env node
import '../adapters/index.js';
import { runMainMenu } from './interactive/main-menu.js';
import { canOpenMenu } from './interactive/menu-gate.js';
import { main } from './main.js';
import type { CliRuntime } from './types.js';

const cancellation = new AbortController();
let signalCode: 130 | 143 | undefined;

function handleSignal(code: 130 | 143): void {
  signalCode = code;
  cancellation.abort();
}

const onInterrupt = (): void => handleSignal(130);
const onTerminate = (): void => handleSignal(143);
process.once('SIGINT', onInterrupt);
process.once('SIGTERM', onTerminate);

/** A reader that has seen enough, such as `head`, does not make the command fail. */
function ignoreClosedPipe(error: NodeJS.ErrnoException): void {
  if (error.code !== 'EPIPE') throw error;
}
for (const stream of [process.stdout, process.stderr]) {
  // The menu handles a lost terminal itself. The listener stays: every later write reports the closed pipe again.
  if (!stream.isTTY) stream.on('error', ignoreClosedPipe);
}

const runtime: CliRuntime = {
  abortSignal: cancellation.signal,
  // Read when asked, so the menu can tell SIGINT from SIGTERM while it is open.
  get signalCode() { return signalCode; }
};
async function run(): Promise<void> {
  try {
    const argv = process.argv.slice(2);
    // The gate comes second: with arguments stdin is left alone.
    const opensMenu = argv.length === 0 && canOpenMenu(process);
    const exitCode = opensMenu ? await runMainMenu(runtime) : await main(argv, runtime);
    process.exitCode = signalCode ?? exitCode;
  } finally {
    process.removeListener('SIGINT', onInterrupt);
    process.removeListener('SIGTERM', onTerminate);
  }
}

run().catch((error) => {
  const message = error instanceof Error ? error.stack || error.message : String(error);
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify({
      protocol: 'evcrate-cli',
      status: 'error',
      error: { code: 'INTERNAL_ERROR', category: 'internal', action: 'Retry or inspect the bounded diagnostic.', message }
    }) + '\n');
  } else {
    process.stderr.write(`${message}\n`);
  }
  process.exitCode = signalCode ?? 6;
});
