import { emitKeypressEvents } from 'node:readline';
import { PassThrough } from 'node:stream';
import type { Readable, Writable } from 'node:stream';
import { setImmediate as nextTurn, setTimeout as delay } from 'node:timers/promises';
import { printable, truncateEnd } from './terminal-text.js';

export interface MenuKey {
  /** Key name from Node's readline, such as `up`, `return`, `escape` or `a`. */
  readonly name?: string;
  /** Characters the key types; absent for keys that type nothing. */
  readonly text?: string;
  readonly ctrl?: boolean;
  readonly meta?: boolean;
}

/** `interrupt` covers Ctrl-C, closed input, a terminal that is gone and an aborted signal. */
export type PromptOutcome<T> =
  | { readonly kind: 'value'; readonly value: T }
  | { readonly kind: 'back' }
  | { readonly kind: 'interrupt' };

/** Resolves to the next key, or to undefined when no more keys can come. */
export type NextKey = () => Promise<MenuKey | undefined>;

export interface MenuTerminal {
  readonly columns: number;
  readonly rows: number;
  /** Writes as is: pass values from outside through `printable` first. */
  write(text: string): void;
  /**
   * Holds the terminal in raw mode while `run` reads keys, and restores it on every way out.
   * Keys pressed before `run` starts are ignored: they were not meant for a question nobody had seen.
   */
  prompt<T>(run: (nextKey: NextKey) => Promise<PromptOutcome<T>>): Promise<PromptOutcome<T>>;
}

export interface MenuTerminalOptions {
  readonly input?: Readable & { readonly isRaw?: boolean; setRawMode?(mode: boolean): unknown };
  readonly output?: Writable & { readonly columns?: number; readonly rows?: number };
  readonly signal?: AbortSignal;
}

export interface PromptView<T> {
  /** Lines to show now; the cursor stays at the end of the last one. */
  lines(): readonly string[];
  /** Returns an outcome to end the prompt, or undefined to keep it open. */
  onKey(key: MenuKey): PromptOutcome<T> | undefined;
  /** The line left on screen after an answer. */
  summary(value: T): string;
  readonly showCursor?: boolean;
  /** True while Ctrl-D should do nothing instead of going back. */
  ignoresCtrlD?(): boolean;
}

const BACK = Object.freeze({ kind: 'back' } as const);
const INTERRUPT = Object.freeze({ kind: 'interrupt' } as const);
const SHOW_CURSOR = '\u001b[?25h';
const HIDE_CURSOR = '\u001b[?25l';
const AUTOWRAP_ON = '\u001b[?7h';
const AUTOWRAP_OFF = '\u001b[?7l';
const INPUT_END_EVENTS = ['end', 'close', 'error'] as const;

/** Streams are read here, not on import, so loading this module leaves stdin alone. */
export function createMenuTerminal(options: MenuTerminalOptions = {}): MenuTerminal {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stderr;
  const { signal } = options;
  const write = (text: string): void => { output.write(text); };

  return {
    // A terminal that does not know its size reports 0.
    get columns() { return output.columns || 80; },
    get rows() { return output.rows || 24; },
    write,
    async prompt<T>(run: (nextKey: NextKey) => Promise<PromptOutcome<T>>): Promise<PromptOutcome<T>> {
      const lost = (): boolean => signal?.aborted === true || output.destroyed;
      if (lost() || input.readableEnded || input.destroyed) return INTERRUPT;
      const keys: MenuKey[] = [];
      let ended = false;
      let wake: (() => void) | undefined;
      const onEnd = (): void => { ended = true; wake?.(); };
      const nextKey: NextKey = async () => {
        while (keys.length === 0 && !ended && !lost()) {
          await new Promise<void>((resolve) => { wake = resolve; });
        }
        return lost() ? undefined : keys.shift();
      };

      // Each prompt decodes keys on its own stream, so half a key sequence cannot reach the next prompt.
      const decoder = new PassThrough();
      emitKeypressEvents(decoder);
      decoder.on('keypress', (text: string | undefined, key: Omit<MenuKey, 'text'>) => {
        keys.push({ name: key.name, ctrl: key.ctrl, meta: key.meta, text });
        wake?.();
      });
      const drainQuietMs = process.platform === 'win32' && (input as { readonly isTTY?: boolean }).isTTY === true
        ? 25
        : 0;
      const drainStart = drainQuietMs > 0 ? performance.now() : 0;
      let lastByteAt = drainStart;
      let open = false;
      let quietTurns = 0;
      const onData = (chunk: Buffer | string): void => {
        if (open) decoder.emit('data', chunk);
        else {
          quietTurns = 0;
          if (drainQuietMs > 0) lastByteAt = performance.now();
        }
      };

      const wasRaw = input.isRaw === true;
      let outcome: PromptOutcome<T> = INTERRUPT;
      try {
        for (const event of INPUT_END_EVENTS) input.on(event, onEnd);
        output.on('error', onEnd);
        signal?.addEventListener('abort', onEnd);
        input.setRawMode?.(true);
        input.on('data', onData);
        input.resume();
        // Waiting keys arrive one read per turn of the event loop. The first turn may end before any read.
        // On Windows ConPTY, libuv reads buffered console input on a worker thread and can emit it several turns
        // (~1-2 ms idle, more under load) after `resume()`, so keep draining until stdin stays briefly quiet.
        while (!ended && !lost()) {
          if (quietTurns < 2) {
            await nextTurn();
            quietTurns += 1;
          } else if (
            drainQuietMs > 0
            && performance.now() - lastByteAt < drainQuietMs
            && performance.now() - drainStart < 250
          ) {
            await delay(5);
          } else {
            break;
          }
        }
        if (!ended && !lost()) {
          open = true;
          write(HIDE_CURSOR + AUTOWRAP_OFF);
          outcome = await run(nextKey);
        }
      } finally {
        input.off('data', onData);
        signal?.removeEventListener('abort', onEnd);
        // On Windows ConPTY, pausing and leaving raw mode in the same turn as a stdin `data` event after an
        // earlier timer-driven release (such as readline's Esc timeout) hangs Node on exit.
        if (process.platform === 'win32') await nextTurn();
        // A flowing stdin would keep the process alive after the menu ends.
        input.pause();
        try {
          input.setRawMode?.(wasRaw);
        } finally {
          await writeAndSettle(output, AUTOWRAP_ON + SHOW_CURSOR);
          // Last, because a terminal that hung up reports failed writes and mode changes as `error` events.
          output.off('error', onEnd);
          for (const event of INPUT_END_EVENTS) input.off(event, onEnd);
        }
      }
      return lost() ? INTERRUPT : outcome;
    }
  };
}

/** Resolves once a failure of this write, or of one before it, has been reported as an `error` event. */
function writeAndSettle(output: Writable, text: string): Promise<void> {
  return new Promise((resolve) => { output.write(text, () => setImmediate(resolve)); });
}

/** Enter sends `return`; a pasted line feed arrives as `enter`. */
export const isEnter = (key: MenuKey): boolean => key.name === 'return' || key.name === 'enter';

/** Closed input, Ctrl-C, Esc and Ctrl-D mean the same in every prompt; other keys belong to the view. */
function outcomeOf<T>(key: MenuKey | undefined, view: PromptView<T>): PromptOutcome<T> | undefined {
  if (key === undefined || (key.ctrl && key.name === 'c')) return INTERRUPT;
  if (key.ctrl && key.name === 'd') return view.ignoresCtrlD?.() ? undefined : BACK;
  return key.name === 'escape' ? BACK : view.onKey(key);
}

/** Draws a view, redraws it in place after each key and returns its outcome. */
export function runPrompt<T>(terminal: MenuTerminal, view: PromptView<T>): Promise<PromptOutcome<T>> {
  return terminal.prompt<T>(async (nextKey) => {
    let height = 0;
    const draw = (lines: readonly string[], end = ''): void => {
      const up = height > 1 ? `\u001b[${height - 1}A` : '';
      const fitted = lines.map((line) => truncateEnd(printable(line), terminal.columns));
      terminal.write(`${up}\r\u001b[J${fitted.join('\r\n')}${end}`);
      height = lines.length;
    };
    if (view.showCursor) terminal.write(SHOW_CURSOR);
    for (;;) {
      draw(view.lines());
      const outcome = outcomeOf(await nextKey(), view);
      if (outcome === undefined) continue;
      if (outcome.kind === 'value') draw([view.summary(outcome.value)], '\r\n');
      else draw([]);
      return outcome;
    }
  });
}
