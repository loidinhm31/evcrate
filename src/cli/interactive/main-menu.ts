import type { CliRuntime } from '../types.js';
import { botsArea } from './bots-area.js';
import { createCommandBridge, failureText, writeLines } from './command-bridge.js';
import type { CommandBridge } from './command-bridge.js';
import { selectOne } from './list-prompts.js';
import { createMenuTerminal } from './menu-terminal.js';
import type { MenuTerminal } from './menu-terminal.js';
import { targetsArea } from './targets-area.js';

export interface MenuContext {
  readonly terminal: MenuTerminal;
  readonly bridge: CommandBridge;
  readonly runtime: CliRuntime;
}

/** `interrupt` ends the whole menu; `back` returns to the level above. */
export type AreaOutcome = 'back' | 'interrupt';

export interface MenuArea {
  readonly label: string;
  open(context: MenuContext): Promise<AreaOutcome>;
}

/** The main menu shows these in order, above Quit. */
const AREAS: readonly MenuArea[] = [botsArea, targetsArea];
const QUIT = { label: 'Quit', value: undefined };

/** Shows the main menu until the person quits, and returns the exit code of the process. */
export async function runMainMenu(
  runtime: CliRuntime,
  terminal: MenuTerminal = createMenuTerminal({ signal: runtime.abortSignal })
): Promise<number> {
  const bridge = createCommandBridge(runtime, terminal);
  const context: MenuContext = { terminal, bridge, runtime };
  const version = await bridge.query(['version']);
  if (version.exitCode !== 0) {
    // Every other command would fail for the same reason, such as a home folder that cannot be used.
    if (version.result) writeLines(terminal, [failureText(version)]);
    return version.exitCode;
  }
  const { payload } = version.result as unknown as { readonly payload: { readonly version: string } };
  const message = `EVCrate ${payload.version}`;
  const choices = [...AREAS.map((area) => ({ label: area.label, value: area })), QUIT];

  for (;;) {
    const choice = await selectOne<MenuArea | undefined>(terminal, { message, choices });
    if (choice.kind === 'interrupt') return bridge.stopCode() ?? 130;
    if (choice.kind === 'back' || choice.value === undefined) return 0;
    if (await choice.value.open(context) === 'interrupt') return bridge.stopCode() ?? 130;
  }
}
