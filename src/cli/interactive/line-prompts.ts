import { isEnter, runPrompt } from './menu-terminal.js';
import type { MenuKey, MenuTerminal, PromptOutcome } from './menu-terminal.js';
import { printable, truncateStart } from './terminal-text.js';

export interface TextOptions {
  readonly message: string;
  /** Returned when Enter is pressed on an empty line. */
  readonly defaultValue?: string;
  /** Returns why the value is not accepted, or undefined to accept it. */
  readonly validate?: (value: string) => string | undefined;
}

const CONTROLS = /\p{Cc}/gu;

/** The line after a key: Backspace removes the last character, typed or pasted text is added without controls. */
function edited(line: string, key: MenuKey): string {
  if (key.name === 'backspace') return [...line].slice(0, -1).join('');
  return key.text && !key.ctrl && !key.meta ? line + key.text.replace(CONTROLS, '') : line;
}

/** The line being typed: shows its end when it is too long, with one column free for the cursor. */
function inputLine(terminal: MenuTerminal, prefix: string, line: string): string {
  return prefix + truncateStart(printable(line), terminal.columns - prefix.length - 1);
}

/** Asks for one line. The cursor stays at its end; a long line shows its last part and is returned whole. */
export function askText(terminal: MenuTerminal, options: TextOptions): Promise<PromptOutcome<string>> {
  const { message, defaultValue, validate } = options;
  let value = '';
  let problem: string | undefined;
  return runPrompt<string>(terminal, {
    showCursor: true,
    lines() {
      return [
        message,
        ...(defaultValue === undefined ? [] : [`Enter for: ${defaultValue}`]),
        ...(problem === undefined ? [] : [problem]),
        inputLine(terminal, '> ', value)
      ];
    },
    onKey(key) {
      problem = undefined;
      if (isEnter(key)) {
        const answer = value === '' ? defaultValue ?? '' : value;
        problem = validate?.(answer);
        return problem === undefined ? { kind: 'value', value: answer } : undefined;
      }
      value = edited(value, key);
      return undefined;
    },
    ignoresCtrlD: () => value !== '',
    summary: (answer) => `${message}: ${answer}`
  });
}

/** Asks yes or no. Only `y` or `yes` and then Enter means Yes, as in the VS Code questions. */
export function confirm(terminal: MenuTerminal, message: string): Promise<PromptOutcome<boolean>> {
  let typed = '';
  return runPrompt<boolean>(terminal, {
    showCursor: true,
    // The answer has its own line, so a long question cannot push it out of view.
    lines: () => [message, inputLine(terminal, '[y/N] ', typed)],
    onKey(key) {
      if (isEnter(key)) return { kind: 'value', value: /^y(es)?$/iu.test(typed.trim()) };
      typed = edited(typed, key);
      return undefined;
    },
    summary: (answer) => `${message} ${answer ? 'Yes' : 'No'}`
  });
}
