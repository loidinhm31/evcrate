import { createRequire } from 'node:module';
import { stripVTControlCharacters } from 'node:util';

/** The library has its own package, so the root package and Linux installs never get it. */
export const INSTALL_COMMAND = 'npm ci --prefix tests/windows-terminal';

function loadLibrary() {
  try {
    return createRequire(new URL('../windows-terminal/package.json', import.meta.url))('@lydell/node-pty');
  } catch (cause) {
    throw new Error(`The Windows terminal library cannot be loaded. Install it with: ${INSTALL_COMMAND}`, { cause });
  }
}

/** Returns why the library cannot be loaded, or undefined when it is ready. */
export function windowsTerminalLoadError() {
  try {
    loadLibrary();
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/**
 * The text a person sees. Windows puts the window title anywhere in the output, and Node 22 takes only a part of
 * that sequence out, so it goes first; at the end of the output it can still be incomplete.
 */
export const shownText = (output) =>
  stripVTControlCharacters(output.replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\|$)/gu, ''));

/**
 * Stops the worker thread that reads the pseudo console. Version 1.1.0 leaves it running after the program ends,
 * which keeps the test process alive. The public `kill()` is no help then: it looks for the ended process, prints
 * a crash and sends a signal to its old process ID, which another process may have by now.
 */
function stopReader(terminal) {
  try {
    terminal._agent._conoutSocketWorker.dispose();
  } catch (cause) {
    throw new Error('The terminal reader cannot be stopped. That uses internals of @lydell/node-pty 1.1.0.', { cause });
  }
}

/** Stops a program that still runs. Until the first output the library only queues `kill()`, maybe for ever. */
function stopProgram(terminal, hasOutput) {
  if (terminal._agent?.exitCode !== undefined) return;
  if (hasOutput) terminal.kill();
  else process.kill(terminal.pid);
}

/**
 * Runs a program in a Windows pseudo console of 80 by 24. Each step is `[text to wait for, keys]`; a function
 * instead of keys gets `(output, write)` so it can inspect the output or send keys after a delay, and the run waits
 * for the promise it may return. Text is found with the escape sequences taken out, but `output` is raw. `elapsed`
 * is the time from the last step to the end, including the second the library waits for late output.
 */
export async function runInWindowsTerminal(program, args, { env, cwd, steps = [], timeout = 60_000 }) {
  const terminal = loadLibrary().spawn(program, args, { env, cwd, cols: 80, rows: 24 });
  const waiting = [...steps];
  const answers = [];
  let output = '';
  let seen = 0;
  const startedAt = performance.now();
  let lastStepAt = startedAt;
  let lastStepText = null;
  let stopped = false;
  const writeKeys = (keys) => {
    if (!stopped) terminal.write(keys);
  };
  const answerSteps = (fail) => {
    if (waiting.length === 0) return;
    const shown = shownText(output);
    for (let at; waiting.length > 0 && (at = shown.indexOf(waiting[0][0], seen)) >= 0;) {
      const [text, answer] = waiting.shift();
      seen = at + text.length;
      lastStepAt = performance.now();
      lastStepText = text;
      if (typeof answer === 'function') {
        const answered = Promise.resolve(answer(output, writeKeys));
        answered.catch(fail);
        answers.push(answered);
      } else if (typeof answer === 'string') {
        if (answer.length > 0) terminal.write(answer);
      } else {
        // The library queues the first write, so its own error would come where nothing can catch it.
        throw new TypeError(`the step for "${text}" has no keys and no function`);
      }
    }
  };
  const timeoutMessage = () => {
    const done = steps.length - waiting.length;
    const nextStep = waiting.length > 0 ? JSON.stringify(waiting[0][0]) : '<program exit>';
    const last = lastStepText === null ? 'none' : JSON.stringify(lastStepText);
    const idleMs = Math.round(performance.now() - lastStepAt);
    const totalMs = Math.round(performance.now() - startedAt);
    return `the program was stopped before it ended (${done}/${steps.length} steps done; last=${last}; next=${nextStep}; idle=${idleMs}ms; total=${totalMs}ms):\n${output}`;
  };
  const code = await new Promise((resolve, reject) => {
    let settled = false;
    const settle = (errors, exitCode) => {
      if (settled) return;
      settled = true;
      stopped = true;
      clearTimeout(guard);
      onData.dispose();
      onExit.dispose();
      const cleanups = [() => stopReader(terminal)];
      if (errors.length > 0) cleanups.unshift(() => stopProgram(terminal, output !== ''));
      for (const cleanup of cleanups) {
        try {
          cleanup();
        } catch (error) {
          errors.push(error);
        }
      }
      if (errors.length === 0) resolve(exitCode);
      else reject(errors.length === 1 ? errors[0] : new AggregateError(errors, errors[0]?.message));
    };
    const fail = (error) => settle([error]);
    const guard = setTimeout(() => fail(new Error(timeoutMessage())), timeout);
    const onData = terminal.onData((chunk) => {
      output += chunk;
      try {
        answerSteps(fail);
      } catch (error) {
        fail(error);
      }
    });
    const onExit = terminal.onExit(({ exitCode }) => {
      Promise.all(answers).then(() => settle([], exitCode), fail);
    });
    // Without a listener an error of the input pipe ends the test process.
    terminal._agent?.inSocket?.on('error', fail);
  });
  return { code, output, stepsLeft: waiting.length, elapsed: performance.now() - lastStepAt };
}
