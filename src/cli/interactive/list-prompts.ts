import { isEnter, runPrompt } from './menu-terminal.js';
import type { MenuKey, MenuTerminal, PromptOutcome } from './menu-terminal.js';

export interface Choice<T> {
  readonly label: string;
  readonly value: T;
  /** Why this row cannot be chosen; a row with a reason is never returned. */
  readonly disabledReason?: string;
}

export interface MultiChoice<T> extends Choice<T> {
  /** Ticked when the list opens; ignored on a disabled row. */
  readonly preselected?: boolean;
}

export interface ListOptions<C> {
  readonly message: string;
  readonly choices: readonly C[];
}

/** Lines the list needs besides its rows: the message, the help line and one spare. */
const RESERVED_LINES = 3;
const NOTHING_TO_CHOOSE = 'Nothing to choose. Esc goes back.';

/** Cursor and visible window over the rows, plus the hint shown until the next key. */
class ListState<T> {
  cursor: number;
  hint: string | undefined;
  private top = 0;

  constructor(private readonly options: ListOptions<Choice<T>>) {
    this.cursor = Math.max(0, options.choices.findIndex((choice) => choice.disabledReason === undefined));
  }

  /** Moves on Up or Down; returns whether the key was used. */
  move(key: MenuKey): boolean {
    this.hint = undefined;
    if (key.name !== 'up' && key.name !== 'down') return false;
    const last = Math.max(0, this.options.choices.length - 1);
    this.cursor = Math.min(last, Math.max(0, this.cursor + (key.name === 'up' ? -1 : 1)));
    return true;
  }

  /** The row under the cursor, or undefined with a hint when it cannot be chosen. */
  enabledChoice(): Choice<T> | undefined {
    const choice = this.options.choices[this.cursor];
    if (choice !== undefined && choice.disabledReason === undefined) return choice;
    this.hint = choice === undefined ? NOTHING_TO_CHOOSE : `Not available: ${choice.disabledReason}`;
    return undefined;
  }

  lines(rows: number, help: string, marker: (choice: Choice<T>) => string): string[] {
    const { message, choices } = this.options;
    const visible = Math.max(1, rows - RESERVED_LINES);
    if (this.cursor < this.top) this.top = this.cursor;
    if (this.cursor >= this.top + visible) this.top = this.cursor - visible + 1;
    this.top = Math.min(this.top, Math.max(0, choices.length - visible));
    const shown = choices.slice(this.top, this.top + visible).map((choice, offset) => {
      const pointer = this.top + offset === this.cursor ? '>' : ' ';
      const reason = choice.disabledReason === undefined ? '' : ` (${choice.disabledReason})`;
      return `${pointer} ${marker(choice)}${choice.label}${reason}`;
    });
    const position = choices.length > visible ? `${this.cursor + 1}/${choices.length}  ` : '';
    return [message, ...shown, this.hint ?? `${position}${help}`];
  }
}

/** Up/Down move, Enter chooses. */
export function selectOne<T>(terminal: MenuTerminal, options: ListOptions<Choice<T>>): Promise<PromptOutcome<T>> {
  const state = new ListState(options);
  let chosen: Choice<T> | undefined;
  return runPrompt<T>(terminal, {
    lines: () => state.lines(terminal.rows, 'Enter: choose  Esc: back', (choice) => (
      choice.disabledReason === undefined ? '' : '- '
    )),
    onKey(key) {
      if (state.move(key) || !isEnter(key)) return undefined;
      chosen = state.enabledChoice();
      return chosen && { kind: 'value', value: chosen.value };
    },
    summary: () => `${options.message}: ${chosen?.label ?? ''}`
  });
}

/** Up/Down move, Space ticks a row, `a` ticks or clears all enabled rows, Enter confirms. */
export function selectMany<T>(
  terminal: MenuTerminal,
  options: ListOptions<MultiChoice<T>>
): Promise<PromptOutcome<readonly T[]>> {
  const state = new ListState<T>(options);
  const enabled = options.choices.filter((choice) => choice.disabledReason === undefined);
  const ticked = new Set<Choice<T>>(enabled.filter((choice) => choice.preselected));
  // In list order, whatever order the rows were ticked in.
  const selected = (): Choice<T>[] => enabled.filter((choice) => ticked.has(choice));

  const toggle = (choice: Choice<T> | undefined): void => {
    if (choice !== undefined && !ticked.delete(choice)) ticked.add(choice);
  };
  const toggleAll = (): void => {
    const shouldTick = ticked.size < enabled.length;
    ticked.clear();
    if (shouldTick) enabled.forEach((choice) => ticked.add(choice));
  };

  return runPrompt<readonly T[]>(terminal, {
    lines: () => state.lines(terminal.rows, 'Space: tick  a: all  Enter: confirm  Esc: back', (choice) => {
      if (choice.disabledReason !== undefined) return '[-] ';
      return ticked.has(choice) ? '[x] ' : '[ ] ';
    }),
    onKey(key) {
      if (state.move(key)) return undefined;
      if (key.name === 'space') toggle(state.enabledChoice());
      else if (key.name === 'a' && !key.ctrl && !key.meta) toggleAll();
      else if (isEnter(key)) {
        if (ticked.size > 0) return { kind: 'value', value: selected().map((choice) => choice.value) };
        state.hint = enabled.length === 0 ? NOTHING_TO_CHOOSE : 'Nothing selected. Space ticks a row.';
      }
      return undefined;
    },
    summary: () => `${options.message}: ${selected().map((choice) => choice.label).join(', ')}`
  });
}
