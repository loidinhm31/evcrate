import { createRequire } from 'node:module';
import { stripVTControlCharacters } from 'node:util';

/** The library has its own package, so the root package and Linux installs never get it. */
const INSTALL_COMMAND = 'npm ci --prefix tests/windows-terminal';

function loadLibrary() {
  try {
    return createRequire(new URL('../windows-terminal/package.json', import.meta.url))('@lydell/node-pty');
  } catch (cause) {
    throw new Error(`The Windows terminal library cannot be loaded. Install it with: ${INSTALL_COMMAND}`, { cause });
  }
}

/**
 * The text a person sees. Windows puts the window title anywhere in the output, and Node 22 takes only a part of
 * that sequence out, so it goes first; at the end of the output it can still be incomplete.
 */
const shownText = (output) =>
  stripVTControlCharacters(output.replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\|$)/gu, ''));

/**
 * Stops the worker thread that reads the pseudo console. Version 1.1.0 leaves it running after the program ends,
 * which keeps the test process alive. The public `kill()` is no help then: it looks for the ended process, prints
 * a crash and sends a signal to its old process ID, which another process may have by now.
 */
const stopReader = (terminal) => terminal._agent._conoutSocketWorker.dispose();

/**
 * Runs a program in a Windows pseudo console of 80 by 24. Each step is `[text to wait for, keys]`; a function
 * instead of keys gets the output so far. Text is found with the escape sequences taken out, but `output` is raw.
 * `elapsed` is the time from the last step to the end, including the second the library waits for late output.
 */
export async function runInWindowsTerminal(program, args, { env, cwd, steps = [], timeout = 60_000 }) {
  const terminal = loadLibrary().spawn(program, args, { env, cwd, cols: 80, rows: 24 });
  const waiting = [...steps];
  let output = '';
  let seen = 0;
  let lastStepAt = performance.now();
  terminal.onData((chunk) => {
    output += chunk;
    if (waiting.length === 0) return;
    const shown = shownText(output);
    for (let at; waiting.length > 0 && (at = shown.indexOf(waiting[0][0], seen)) >= 0;) {
      const [text, answer] = waiting.shift();
      seen = at + text.length;
      lastStepAt = performance.now();
      if (typeof answer === 'function') answer(output);
      else terminal.write(answer);
    }
  });
  const code = await new Promise((resolve, reject) => {
    const guard = setTimeout(() => {
      terminal.kill();
      reject(new Error(`the program was stopped before it ended:\n${output}`));
    }, timeout);
    terminal.onExit(({ exitCode }) => {
      clearTimeout(guard);
      stopReader(terminal);
      resolve(exitCode);
    });
  });
  return { code, output, stepsLeft: waiting.length, elapsed: performance.now() - lastStepAt };
}
