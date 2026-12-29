import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough, Writable } from 'node:stream';
import { setImmediate as nextTurn } from 'node:timers/promises';

/** Keys as the menu terminal delivers them. */
export const KEY = Object.freeze({
  up: { name: 'up' },
  down: { name: 'down' },
  enter: { name: 'return', text: '\r' },
  space: { name: 'space', text: ' ' },
  escape: { name: 'escape' },
  backspace: { name: 'backspace', text: '\u007f' },
  ctrlC: { name: 'c', ctrl: true, text: '\u0003' },
  ctrlD: { name: 'd', ctrl: true, text: '\u0004' }
});

/** One key per character, as typed or pasted text arrives. */
export const type = (text) => [...text].map((character) => ({
  name: /^[a-z0-9]$/iu.test(character) ? character.toLowerCase() : undefined, text: character
}));

export const repeat = (key, count) => Array.from({ length: count }, () => key);

/** Stands for closed input among the keys of a fake terminal. */
export const CLOSED = Symbol('closed input');

const ZERO_WIDTH = /^[\p{Mn}\u200d]$/u;
const DOUBLE_WIDTH = /^[\p{Script=Han}\p{Emoji_Presentation}]$/u;

/**
 * Applies the escape sequences the prompts use, so tests can check what a person would see. A wide character
 * takes two cells, the second one empty; a combining mark joins the cell before it.
 */
export class FakeScreen {
  constructor(columns, rows) {
    Object.assign(this, { columns, rows, grid: [[]], row: 0, column: 0, cursorShown: true, autowrap: true });
  }

  write(text) {
    for (const [token, count, code] of text.matchAll(/\u001b\[(\??\d*)([A-Za-z])|[^]/gu)) {
      if (code === undefined) this.#put(token);
      else if (code === 'A') this.row = Math.max(0, this.row - Number(count || 1));
      else if (code === 'J') {
        this.grid.length = this.row + 1;
        this.grid[this.row].length = Math.min(this.grid[this.row].length, this.column);
      } else if (count === '?25') this.cursorShown = code === 'h';
      else if (count === '?7') this.autowrap = code === 'h';
      else throw new Error(`Unexpected escape sequence ${JSON.stringify(token)}`);
    }
  }

  #put(character) {
    if (character === '\r') this.column = 0;
    else if (character === '\n') {
      this.row += 1;
      this.grid[this.row] ??= [];
      if (this.grid.length > this.rows) {
        this.grid.shift();
        this.row -= 1;
      }
    } else if (/\p{Cc}/u.test(character)) {
      throw new Error(`Control character ${JSON.stringify(character)} on screen`);
    } else if (ZERO_WIDTH.test(character)) {
      this.grid[this.row][this.column - 1] += character;
    } else {
      for (const cell of DOUBLE_WIDTH.test(character) ? [character, ''] : [character]) {
        this.grid[this.row][Math.min(this.column, this.columns - 1)] = cell;
        this.column = Math.min(this.column + 1, this.columns);
      }
    }
  }

  get lines() { return this.grid.map((line) => line.join('')); }
  get text() { return this.lines.join('\n'); }
}

/**
 * A `MenuTerminal` that feeds `keys` and draws on a `FakeScreen`. A function among the keys runs when the
 * prompt asks for its next key, so it sees the screen at that point. Running out of keys is an error:
 * the prompt should have ended before.
 */
export function createFakeTerminal(keys = [], { columns = 80, rows = 24 } = {}) {
  const screen = new FakeScreen(columns, rows);
  const queue = [...keys];
  const output = [];
  return {
    columns, rows, screen, queue, output,
    write(text) {
      output.push(text);
      screen.write(text);
    },
    prompt(run) {
      return run(async () => {
        while (typeof queue[0] === 'function') queue.shift()(screen);
        if (queue.length === 0) throw new Error(`The prompt is still open after the last key:\n${screen.text}`);
        const key = queue.shift();
        return key === CLOSED ? undefined : key;
      });
    }
  };
}

/**
 * Streams that stand in for a terminal's stdin and stderr, for the real menu terminal. After `hangUp()` they
 * fail like Node's do once the terminal is gone: both a write and a mode change report an `error` event.
 */
export function createFakeTty({ columns = 80, rows = 24, isRaw = false } = {}) {
  let gone = false;
  const input = Object.assign(new PassThrough(), {
    isRaw,
    rawModes: [],
    setRawMode(mode) {
      if (gone) {
        this.emit('error', new Error('setRawMode EIO'));
        return this;
      }
      this.isRaw = mode;
      this.rawModes.push(mode);
      return this;
    }
  });
  const screen = new FakeScreen(columns, rows);
  const output = Object.assign(new Writable({
    decodeStrings: false,
    write(chunk, _encoding, done) {
      if (!gone) screen.write(chunk);
      done(gone ? new Error('write EIO') : null);
    }
  }), { columns, rows });
  return { input, output, screen, hangUp() { gone = true; } };
}

/** Waits until a prompt on a fake terminal shows its question: it ignores every key before that. */
export async function opened({ screen }) {
  while (screen.autowrap) await nextTurn();
}

export const shellQuote = (text) => `'${text.replaceAll("'", `'\\''`)}'`;

export const isWindows = process.platform === 'win32';
const windowsTerminal = isWindows ? await import('./windows-terminal.mjs') : undefined;
const windowsLoadError = windowsTerminal?.windowsTerminalLoadError();
const hasScript = !isWindows && existsSync('/usr/bin/script')
  && /util-linux/u.test(spawnSync('/usr/bin/script', ['--version'], { encoding: 'utf8' }).stdout ?? '');
/** Test options for tests that directly call `/usr/bin/script` (`runInTerminal`). */
export const inTerminal = { skip: hasScript ? false : 'needs /usr/bin/script from util-linux' };
/** Test options for tests that use `runInWindowsTerminal` on Windows and `/usr/bin/script` on Linux. */
export const inRealTerminal = {
  skip: isWindows
    ? (windowsLoadError && process.env.EVCRATE_REQUIRE_WINDOWS_TERMINAL !== '1' ? windowsLoadError : false)
    : inTerminal.skip
};

const WINDOWS_SANDBOX_ENV_KEY = /^(?:home|userprofile|appdata|localappdata|temp|tmp)$/iu;

/** On Windows, points all six profile and temp variables inside `root`. Linux stays unchanged. */
export function windowsSandboxEnv(root, baseEnv = process.env) {
  if (!isWindows) return { ...baseEnv };
  const dirs = {
    home: join(root, 'home'),
    appdata: join(root, 'appdata'),
    localappdata: join(root, 'localappdata'),
    tmp: join(root, 'tmp')
  };
  for (const dir of Object.values(dirs)) mkdirSync(dir, { recursive: true });
  // Strip case-insensitive duplicates so mixed-case caller keys (e.g. `UserProfile`, `Temp`) cannot survive.
  const cleaned = Object.fromEntries(
    Object.entries(baseEnv).filter(([key]) => !WINDOWS_SANDBOX_ENV_KEY.test(key))
  );
  return {
    ...cleaned,
    HOME: dirs.home,
    USERPROFILE: dirs.home,
    APPDATA: dirs.appdata,
    LOCALAPPDATA: dirs.localappdata,
    TEMP: dirs.tmp,
    TMP: dirs.tmp
  };
}

/**
 * Windows ConPTY strips DEC autowrap (`?7l`/`?7h`) even from raw writes, so record what the child wrote to stderr
 * and verify raw mode and autowrap restoration on exit.
 */
export function writeTerminalCheck(root) {
  const path = join(root, 'check-terminal.cjs');
  writeFileSync(path, `
const fs = require('node:fs');
let written = '';
const originalWrite = process.stderr.write;
process.stderr.write = function (...args) {
  written += String(args[0]);
  return originalWrite.apply(this, args);
};
process.on('exit', () => {
  const lastOff = written.lastIndexOf('\\u001b[?7l');
  const lastOn = written.lastIndexOf('\\u001b[?7h');
  const wrapRestored = lastOff >= 0 && lastOn > lastOff;
  fs.writeSync(2, 'terminal-state raw=' + process.stdin.isRaw + ' wrapRestored=' + wrapRestored + '\\n');
});
`);
  return path;
}

/** Strips OSC window titles and VT control sequences from Windows pseudo console output. */
export const shownText = (output) => (windowsTerminal ? windowsTerminal.shownText(output) : output);

/** Runs a program directly in a Windows pseudo console. */
export const runInWindowsTerminal = async (program, args, options) => {
  if (!windowsTerminal) throw new Error('runInWindowsTerminal is only available on Windows');
  return windowsTerminal.runInWindowsTerminal(program, args, options);
};

/**
 * Stops a child process that hangs, for example in a menu that waits for a key. It is not a speed limit: on a
 * busy machine one evcrate start, normally 0.3 s, can take over 10 s and still be correct.
 */
export const HANG_GUARD_MS = 60_000;

/**
 * Runs a program. Each step is `[text to wait for, keys]`; a function instead of keys gets the output so far.
 * `elapsed` is the time from the last step to the end, with stdin still open.
 */
export async function runProgram(program, args, { env, cwd, steps = [] }) {
  const child = spawn(program, args, { env, cwd, stdio: 'pipe', timeout: HANG_GUARD_MS, killSignal: 'SIGKILL' });
  const waiting = [...steps];
  let output = '';
  let seen = 0;
  let lastStepAt = performance.now();
  const onOutput = (chunk) => {
    output += chunk;
    for (let at; waiting.length > 0 && (at = output.indexOf(waiting[0][0], seen)) >= 0;) {
      const [text, answer] = waiting.shift();
      seen = at + text.length;
      lastStepAt = performance.now();
      if (typeof answer === 'function') answer(output);
      else child.stdin.write(answer);
    }
  };
  child.stdout.on('data', onOutput);
  child.stderr.on('data', onOutput);
  const [code, signal] = await new Promise((resolve, reject) => {
    child.on('error', reject).on('close', (...ended) => resolve(ended));
  });
  assert.equal(signal, null, `the program was stopped before it ended:\n${output}`);
  return { code, output, stepsLeft: waiting.length, elapsed: performance.now() - lastStepAt };
}

/** Runs a shell command in a pseudo-terminal, with the options and the result of `runProgram`. */
export const runInTerminal = (command, options) =>
  runProgram('/usr/bin/script', ['-qc', command, '/dev/null'], options);
