import { setImmediate as nextTurn } from 'node:timers/promises';
import { main } from '../main.js';
import type { CliResult } from '../output.js';
import type { CliRuntime } from '../types.js';
import { commandLines } from './command-line.js';
import type { MenuTerminal } from './menu-terminal.js';
import { printable } from './terminal-text.js';

export interface QueryAnswer {
  readonly exitCode: number;
  /** Absent when the process was told to stop. */
  readonly result?: CliResult;
}

/** Runs evcrate commands from the menu through `main()`. Pass free text as `--option=value`: it may start with `--`. */
export interface CommandBridge {
  /** Prints the command a person could type to do the same. */
  show(argv: readonly string[]): void;
  /** Runs a command quietly and returns its JSON result. */
  query(argv: readonly string[]): Promise<QueryAnswer>;
  /** Prints the command, then runs it with its normal output. */
  run(argv: readonly string[]): Promise<number>;
  /** The exit code after SIGINT or SIGTERM, or undefined while the menu may go on. */
  stopCode(): 130 | 143 | undefined;
}

export const DEBUG_HINT = 'To see the cause, run the command again with --debug.';

/** The platform whose shells the printed commands are for. */
export const shellPlatform = (runtime: CliRuntime): NodeJS.Platform => runtime.platform ?? process.platform;

/** `lead` with the command after it, or below it when one line cannot serve every shell of the platform. */
export function leadToCommand(lead: string, argv: readonly string[], platform: NodeJS.Platform): readonly string[] {
  const { kind, lines } = commandLines(argv, platform);
  if (kind === 'one') return [`${lead} ${lines[0]}`];
  return [lead.endsWith(':') ? lead : `${lead}:`, ...lines.map((line) => `  ${line}`)];
}

/** Writes text between prompts. Control characters are replaced, so a value that holds one shows as `?`. */
export function writeLines(terminal: MenuTerminal, lines: readonly string[]): void {
  terminal.write(lines.map((line) => `${printable(line)}\r\n`).join(''));
}

/** `runtime` is the entry point's own object: its `signalCode` is read again after each command. */
export function createCommandBridge(runtime: CliRuntime, terminal: MenuTerminal): CommandBridge {
  const stopCode = (): 130 | 143 | undefined => (
    runtime.abortSignal?.aborted ? runtime.signalCode ?? 130 : undefined
  );
  const show = (argv: readonly string[]): void => {
    const { kind, lines } = commandLines(argv, shellPlatform(runtime));
    writeLines(terminal, kind === 'one' ? lines.map((line) => `$ ${line}`) : lines);
  };

  async function execute(argv: readonly string[], commandRuntime: CliRuntime): Promise<number> {
    const stoppedBefore = stopCode();
    if (stoppedBefore !== undefined) return stoppedBefore;
    const exitCode = await main(argv, commandRuntime);
    // A signal that came while a command kept the event loop busy is only delivered now. Two turns, because
    // the first one skips the signal when the command ended inside an I/O callback.
    await nextTurn();
    await nextTurn();
    return stopCode() ?? exitCode;
  }

  return {
    show,
    stopCode,
    async query(argv) {
      let text = '';
      const output = { isTTY: false, write: (value: string): void => { text += value; } };
      // A getter, because the spread alone would keep the value from before the command.
      const quiet: CliRuntime = { ...runtime, output, get signalCode() { return runtime.signalCode; } };
      const exitCode = await execute(argv.includes('--json') ? argv : [...argv, '--json'], quiet);
      return stopCode() === undefined ? { exitCode, result: JSON.parse(text) as CliResult } : { exitCode };
    },
    async run(argv) {
      if (stopCode() === undefined) show(argv);
      const exitCode = await execute(argv, runtime);
      if (exitCode !== 0 && stopCode() === undefined) {
        writeLines(terminal, [`The command failed with exit code ${exitCode}. ${DEBUG_HINT}`]);
      }
      return exitCode;
    }
  };
}

/** One line for a query that did not succeed. */
export function failureText({ exitCode, result }: QueryAnswer): string {
  return result?.status === 'error'
    ? `error ${result.error.code}: ${result.error.message}`
    : `The command failed with exit code ${exitCode}.`;
}
