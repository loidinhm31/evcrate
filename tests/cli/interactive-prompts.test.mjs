import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { getEventListeners } from 'node:events';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createMenuTerminal } from '../../dist/cli/interactive/menu-terminal.js';
import { printable, textWidth, truncateEnd, truncateStart } from '../../dist/cli/interactive/terminal-text.js';
import { selectMany, selectOne } from '../../dist/cli/interactive/list-prompts.js';
import { askText, confirm } from '../../dist/cli/interactive/line-prompts.js';
import {
  CLOSED, KEY, createFakeTerminal, createFakeTty, inRealTerminal, isWindows, opened, repeat,
  runInTerminal, runInWindowsTerminal, runProgram, shellQuote, shownText, type, windowsSandboxEnv
} from './interactive-test-helpers.mjs';

const BACK = { kind: 'back' };
const INTERRUPT = { kind: 'interrupt' };
const value = (result) => ({ kind: 'value', value: result });
const moduleUrl = (name) => JSON.stringify(new URL(`../../dist/cli/interactive/${name}.js`, import.meta.url).href);

const fruit = [
  { label: 'Apple', value: 'apple' },
  { label: 'Banana', value: 'banana', disabledReason: 'sold out' },
  { label: 'Cherry', value: 'cherry' }
];
const fifty = Array.from({ length: 50 }, (_, index) => ({ label: `Row ${index + 1}`, value: index + 1 }));

// --- terminal text ---

test('printable replaces control, bidirectional and line-separator characters', () => {
  assert.equal(printable('a\u001b[31mb\r\n\u0007\u007f\u009bc'), 'a?[31mb?????c');
  for (const code of [0x61c, 0x200e, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e, 0x2066, 0x2069]) {
    assert.equal(printable(`x${String.fromCodePoint(code)}y`), 'x?y', code.toString(16));
  }
  assert.equal(printable('Dự án – 東京 🚀'), 'Dự án – 東京 🚀');
});

test('truncation keeps the start or the end within the width', () => {
  assert.equal(truncateEnd('abcdef', 6), 'abcdef');
  assert.equal(truncateEnd('abcdef', 4), 'abc…');
  assert.equal(truncateStart('abcdef', 4), '…def');
  assert.equal(truncateEnd('abcdef', 0), '');
  assert.equal(truncateStart('abcdef', 0), '');
  assert.equal(textWidth('東京'), 4);
  assert.equal(truncateEnd('東京都', 4), '東…');
  assert.equal(truncateStart('東京都', 4), '…都');
  assert.equal(textWidth('e\u0301'), 1);
});

test('truncation never splits a character from its combining marks', () => {
  assert.equal(truncateStart('abce\u0301fg', 3), '…fg');
  assert.equal(truncateStart('abce\u0301fg', 4), '…e\u0301fg');
  assert.equal(truncateEnd('abe\u0301cd', 4), 'abe\u0301…');
  const family = '👨\u200d👩\u200d👧';
  assert.equal(truncateEnd(`a${family}bcd`, 6), 'a…');
  assert.equal(truncateStart(`abc${family}d`, 6), '…d');
});

// --- terminal lifecycle ---

function assertReleased(tty, signal) {
  assert.deepEqual(tty.input.rawModes, [true, false]);
  assert.equal(tty.screen.cursorShown, true);
  assert.equal(tty.screen.autowrap, true);
  assertLetGo(tty, signal);
}

/** What holds even when the terminal is gone and cannot be restored: nothing listens, nothing flows. */
function assertLetGo({ input, output }, signal) {
  // Node does not pause a destroyed stream, which cannot keep the process alive either.
  assert.ok(input.destroyed || input.isPaused());
  for (const event of ['keypress', 'data']) assert.equal(input.listenerCount(event), 0, event);
  assert.equal(output.listenerCount('error'), 0);
  if (signal) assert.equal(getEventListeners(signal, 'abort').length, 0);
}

test('the terminal is held during a prompt and restored after an answer', async () => {
  const tty = createFakeTty();
  const counts = () => ['end', 'close', 'error'].map((event) => tty.input.listenerCount(event));
  const before = counts();
  const { signal } = new AbortController();
  const terminal = createMenuTerminal({ ...tty, signal });
  const outcome = await terminal.prompt(async (nextKey) => {
    assert.equal(tty.input.isRaw, true);
    assert.equal(tty.screen.cursorShown, false);
    assert.equal(tty.screen.autowrap, false);
    tty.input.write('x');
    return value((await nextKey()).text);
  });
  assert.deepEqual(outcome, value('x'));
  assertReleased(tty, signal);
  assert.deepEqual(counts(), before);
});

test('the terminal is restored after an error', async () => {
  const tty = createFakeTty();
  await assert.rejects(createMenuTerminal(tty).prompt(async () => { throw new Error('boom'); }), /boom/u);
  assertReleased(tty);
});

test('the terminal is restored after an abort, which wins over pending keys', async () => {
  const tty = createFakeTty();
  const cancellation = new AbortController();
  const terminal = createMenuTerminal({ ...tty, signal: cancellation.signal });
  const waiting = selectOne(terminal, { message: 'Pick', choices: fruit });
  await opened(tty);
  tty.input.write('\r');
  cancellation.abort();
  assert.deepEqual(await waiting, INTERRUPT);
  assertReleased(tty, cancellation.signal);

  assert.deepEqual(await confirm(terminal, 'Again?'), INTERRUPT);
  assert.deepEqual(tty.input.rawModes, [true, false], 'an aborted terminal is not taken again');
});

test('the terminal is restored after end of input, and the prompt is interrupted', async () => {
  const tty = createFakeTty();
  const terminal = createMenuTerminal(tty);
  const waiting = askText(terminal, { message: 'Name' });
  await opened(tty);
  tty.input.end('ab');
  assert.deepEqual(await waiting, INTERRUPT);
  assertReleased(tty);
  assert.deepEqual(await askText(terminal, { message: 'Name' }), INTERRUPT, 'a later prompt does not wait forever');
});

test('a failing input stream interrupts the prompt', async () => {
  const tty = createFakeTty();
  const waiting = confirm(createMenuTerminal(tty), 'Go?');
  await opened(tty);
  tty.input.destroy(new Error('EIO'));
  assert.deepEqual(await waiting, INTERRUPT);
  assertReleased(tty);
});

test('a terminal that hangs up during a prompt interrupts it without an unhandled error', async () => {
  for (const hungUp of [
    (tty) => tty.input.write('x'), // the next redraw fails
    (tty) => tty.input.write('y\r'), // the answer cannot be shown
    (tty) => tty.input.end(),
    (tty) => tty.input.destroy(new Error('read EIO'))
  ]) {
    const tty = createFakeTty();
    const terminal = createMenuTerminal(tty);
    const waiting = confirm(terminal, 'Go?');
    await opened(tty);
    tty.hangUp();
    hungUp(tty);
    assert.deepEqual(await waiting, INTERRUPT);
    assertLetGo(tty);
    assert.deepEqual(await confirm(terminal, 'Again?'), INTERRUPT, 'a later prompt does not wait forever');
  }
});

test('a terminal that is gone before a prompt opens interrupts it without an unhandled error', async () => {
  const tty = createFakeTty();
  tty.hangUp();
  assert.deepEqual(await confirm(createMenuTerminal(tty), 'Go?'), INTERRUPT);
  assertLetGo(tty);
});

test('keys pressed before a prompt shows are ignored', async () => {
  const tty = createFakeTty();
  const terminal = createMenuTerminal(tty);
  const list = { message: 'Pick', choices: fruit };
  tty.input.write('\r');
  const first = selectOne(terminal, list);
  tty.input.write('\r');
  await opened(tty);
  // The keys after the first Enter are too late for this prompt and too early for the next one.
  tty.input.write('\u001b[B\u001b[B\r\r\u001b');
  assert.deepEqual(await first, value('cherry'));

  tty.input.write('y\r');
  const second = confirm(terminal, 'Go?');
  await opened(tty);
  assert.equal(tty.screen.lines.at(-1), '[y/N] ');
  await delay(600); // a lone Esc is recognised after 500 ms
  assert.equal(tty.screen.lines.at(-1), '[y/N] ', 'the Esc from the prompt before does not end this one');
  tty.input.write('\r');
  assert.deepEqual(await second, value(false));
  assertLetGo(tty);
});

test('input that ends, or an abort, before the question shows interrupts the prompt', async () => {
  for (const stop of [(tty) => tty.input.end('y\r'), (_tty, cancellation) => cancellation.abort()]) {
    const tty = createFakeTty();
    const cancellation = new AbortController();
    const waiting = confirm(createMenuTerminal({ ...tty, signal: cancellation.signal }), 'Go?');
    stop(tty, cancellation);
    assert.deepEqual(await waiting, INTERRUPT);
    assert.equal(tty.screen.text, '');
    assertReleased(tty, cancellation.signal);
  }
});

test('raw mode that was on before a prompt stays on after it', async () => {
  const tty = createFakeTty({ isRaw: true });
  await createMenuTerminal(tty).prompt(async () => BACK);
  assert.equal(tty.input.isRaw, true);
});

test('real key bytes reach every prompt, one prompt after another', async () => {
  const tty = createFakeTty();
  const terminal = createMenuTerminal(tty);
  const answer = async (prompt, bytes) => {
    await opened(tty);
    tty.input.write(bytes);
    return prompt;
  };
  const list = { message: 'Pick', choices: fruit };
  assert.deepEqual(await answer(selectOne(terminal, list), '\u001b[B\u001b[B\r'), value('cherry'));
  assert.deepEqual(await answer(selectMany(terminal, list), ' \u001b[B\u001b[Ba\r'), value(['apple', 'cherry']));
  assert.deepEqual(await answer(askText(terminal, { message: 'Name' }), 'Dự ánx\u007f\r'), value('Dự án'));
  assert.deepEqual(await answer(confirm(terminal, 'Go?'), 'y\r'), value(true));
  assert.deepEqual(await answer(confirm(terminal, 'Go?'), '\u0003'), INTERRUPT);
  assert.deepEqual(await answer(confirm(terminal, 'Go?'), '\u0004'), BACK);
  assert.deepEqual(await answer(confirm(terminal, 'Go?'), '\u001b'), BACK);
  assert.equal(tty.input.listenerCount('keypress'), 0);
});

test('a terminal without a size uses 80 by 24', () => {
  const terminal = createMenuTerminal(createFakeTty({ columns: 0, rows: 0 }));
  assert.deepEqual([terminal.columns, terminal.rows], [80, 24]);
});

// --- process exit ---

function promptContext(t) {
  const base = { ...process.env, TERM: 'xterm' };
  if (!isWindows) return { env: base, cwd: undefined };
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'evcrate-prompts-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { env: windowsSandboxEnv(root, base), cwd: root };
}

const onePrompt = `
  import { createMenuTerminal } from ${moduleUrl('menu-terminal')};
  import { confirm } from ${moduleUrl('line-prompts')};
  const outcome = await confirm(createMenuTerminal(), 'Go?');
  console.log('outcome=' + JSON.stringify(outcome) + ' raw=' + process.stdin.isRaw);
`;

// Windows ConPTY strips DEC autowrap (?7l/?7h) even from raw writes, so record what createMenuTerminal wrote to stderr.
const onePromptWindows = `
  import { createMenuTerminal } from ${moduleUrl('menu-terminal')};
  import { confirm } from ${moduleUrl('line-prompts')};
  let written = '';
  const originalWrite = process.stderr.write;
  process.stderr.write = function (...args) {
    written += String(args[0]);
    return originalWrite.apply(this, args);
  };
  const outcome = await confirm(createMenuTerminal(), 'Go?');
  const wrapRestored = written.lastIndexOf('\\u001b[?7l') >= 0
    && written.lastIndexOf('\\u001b[?7h') > written.lastIndexOf('\\u001b[?7l');
  console.log('outcome=' + JSON.stringify(outcome) + ' raw=' + process.stdin.isRaw + ' wrapRestored=' + wrapRestored);
`;

test('a process that showed one prompt exits by itself with stdin still open', async (t) => {
  const { env, cwd } = promptContext(t);
  const result = await runProgram(process.execPath, ['--input-type=module', '-e', onePrompt], {
    env, cwd, steps: [['[y/N]', 'y\r']]
  });
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /outcome=\{"kind":"value","value":true\}/u);
  assert.ok(result.elapsed < 2_000, `took ${result.elapsed} ms`);
});

for (const [name, keys, expected] of [
  ['an answer', 'y\r', '{"kind":"value","value":true}'],
  ['Ctrl-C', '\u0003', '{"kind":"interrupt"}'],
  ['Esc', '\u001b', '{"kind":"back"}']
]) {
  test(`in a pseudo-terminal the process exits by itself after ${name}`, inRealTerminal, async (t) => {
    const { env, cwd } = promptContext(t);
    if (isWindows) {
      const result = await runInWindowsTerminal(
        process.execPath, ['--input-type=module', '-e', onePromptWindows], { env, cwd, steps: [['[y/N]', keys]] }
      );
      const output = shownText(result.output);
      assert.equal(result.stepsLeft, 0, output);
      assert.ok(output.includes(`outcome=${expected} raw=false wrapRestored=true`), output);
      assert.equal(result.code, 0, output);
      assert.ok(result.output.lastIndexOf('\u001b[?25h') > result.output.lastIndexOf('\u001b[?25l'));
      // Fixed floor on Windows is ~1.5 s (500 ms lone-Esc timeout + ~1 s node-pty exit grace); match entry limit.
      assert.ok(result.elapsed < 5_000, `took ${result.elapsed} ms`);
      return;
    }
    // stty runs after the process, so it reports the mode the terminal was left in.
    const command = `${shellQuote(process.execPath)} --input-type=module -e ${shellQuote(onePrompt)}; echo code=$?; stty -a`;
    const result = await runInTerminal(command, { env, steps: [['[y/N]', keys]] });
    assert.ok(result.output.includes(`outcome=${expected} raw=false`), result.output);
    assert.match(result.output, /code=0/u);
    assert.match(result.output, /(?<!-)\bicanon\b/u);
    assert.match(result.output, /(?<!-)\becho\b/u);
    assert.ok(result.output.lastIndexOf('\u001b[?25h') > result.output.lastIndexOf('\u001b[?25l'));
    assert.ok(result.output.lastIndexOf('\u001b[?7h') > result.output.lastIndexOf('\u001b[?7l'));
    assert.ok(result.elapsed < 2_000, `took ${result.elapsed} ms`);
  });
}

test('in a pseudo-terminal keys pressed while a command runs do not reach the next prompt', inRealTerminal, async (t) => {
  const { env, cwd } = promptContext(t);
  const twoPrompts = `
    import { createMenuTerminal } from ${moduleUrl('menu-terminal')};
    import { confirm } from ${moduleUrl('line-prompts')};
    const terminal = createMenuTerminal();
    const first = await confirm(terminal, 'First?');
    console.log('busy');
    await new Promise((resolve) => setTimeout(resolve, 500));
    const second = await confirm(terminal, 'Second?');
    console.log('answers=' + first.value + ',' + second.value);
  `;
  const steps = [['[y/N]', 'y\r'], ['busy', 'y\ry'], ['[y/N]', '\r']];
  if (isWindows) {
    const result = await runInWindowsTerminal(process.execPath, ['--input-type=module', '-e', twoPrompts], { env, cwd, steps });
    const output = shownText(result.output);
    assert.equal(result.stepsLeft, 0, output);
    assert.equal(result.code, 0, output);
    assert.match(output, /answers=true,false/u);
    return;
  }
  const command = `${shellQuote(process.execPath)} --input-type=module -e ${shellQuote(twoPrompts)}`;
  const result = await runInTerminal(command, { env, steps });
  assert.match(result.output, /answers=true,false/u);
});

test('importing the prompt modules leaves stdin alone', (t) => {
  const { env, cwd } = promptContext(t);
  const code = `
    let touched = false;
    const { get } = Object.getOwnPropertyDescriptor(process, 'stdin');
    Object.defineProperty(process, 'stdin', { configurable: true, get() { touched = true; return get.call(process); } });
    await import(${moduleUrl('menu-terminal')});
    await import(${moduleUrl('list-prompts')});
    await import(${moduleUrl('line-prompts')});
    console.log('touched=' + touched);
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env, cwd });
  assert.equal(result.stdout, 'touched=false\n', result.stderr);
});

// --- keys every prompt shares ---

const everyPrompt = {
  selectOne: (terminal) => selectOne(terminal, { message: 'Pick', choices: fruit }),
  selectMany: (terminal) => selectMany(terminal, { message: 'Pick', choices: fruit }),
  askText: (terminal) => askText(terminal, { message: 'Name' }),
  confirm: (terminal) => confirm(terminal, 'Go?')
};
for (const [name, prompt] of Object.entries(everyPrompt)) {
  test(`${name}: Esc and Ctrl-D go back, Ctrl-C and closed input interrupt, and the frame is cleared`, async () => {
    for (const [key, expected] of [
      [KEY.escape, BACK], [KEY.ctrlD, BACK], [KEY.ctrlC, INTERRUPT], [CLOSED, INTERRUPT]
    ]) {
      const terminal = createFakeTerminal([key]);
      assert.deepEqual(await prompt(terminal), expected);
      assert.equal(terminal.screen.text, '');
    }
  });
}

test('displayed values cannot send escape sequences', async () => {
  const evil = 'x\u001b]0;owned\u0007\u202e\u2028\ny';
  const seen = [];
  const look = (screen) => seen.push(screen.text);
  const choices = [{ label: evil, value: 1 }, { label: evil, value: 2, disabledReason: evil }];
  const terminals = [
    createFakeTerminal([look, KEY.down, KEY.enter, look, KEY.up, KEY.enter]),
    createFakeTerminal([look, KEY.space, KEY.enter]),
    createFakeTerminal([look, KEY.enter, look, ...type('\u202eok'), look, KEY.enter]),
    createFakeTerminal([look, KEY.enter])
  ];
  await selectOne(terminals[0], { message: evil, choices });
  await selectMany(terminals[1], { message: evil, choices });
  const typed = await askText(terminals[2], {
    message: evil, defaultValue: evil, validate: (text) => (text === evil ? evil : undefined)
  });
  assert.deepEqual(typed, value('\u202eok'), 'only the display is changed, not the value');
  await confirm(terminals[3], evil);
  // The fake screen already throws on control characters; bidirectional ones and separators are checked here.
  for (const text of [...seen, ...terminals.map((terminal) => terminal.output.join(''))]) {
    assert.doesNotMatch(text, /[\u202e\u2028\u0007]|\u001b\]/u);
  }
  assert.match(seen[0], /x\?\]0;owned\?{4}y/u);
});

// --- list prompts ---

test('selectOne moves with the arrow keys, stops at both ends and leaves one summary line', async () => {
  const terminal = createFakeTerminal([
    KEY.up, (screen) => assert.match(screen.text, /^> Apple$/mu),
    ...repeat(KEY.down, 9), (screen) => assert.match(screen.text, /^> Cherry$/mu),
    KEY.enter
  ]);
  assert.deepEqual(await selectOne(terminal, { message: 'Pick', choices: fruit }), value('cherry'));
  assert.deepEqual(terminal.screen.lines, ['Pick: Cherry', '']);
});

test('selectOne never returns a disabled row and says why', async () => {
  const terminal = createFakeTerminal([
    (screen) => assert.match(screen.text, /Banana \(sold out\)/u),
    KEY.down, KEY.enter, (screen) => assert.match(screen.text, /Not available: sold out/u),
    KEY.down, (screen) => assert.doesNotMatch(screen.text, /Not available/u), KEY.enter
  ]);
  assert.deepEqual(await selectOne(terminal, { message: 'Pick', choices: fruit }), value('cherry'));
});

test('selectOne starts on the first enabled row and can return a falsy value', async () => {
  const choices = [{ label: 'Off', value: 1, disabledReason: 'no' }, { label: 'Zero', value: 0 }];
  assert.deepEqual(await selectOne(createFakeTerminal([KEY.enter]), { message: 'Pick', choices }), value(0));
});

test('lists that are empty or fully disabled stay open and return nothing', async () => {
  const off = [{ label: 'Off', value: 1, disabledReason: 'no' }];
  for (const choices of [[], off]) {
    const keys = [KEY.up, KEY.down, KEY.space, ...type('a'), KEY.enter, KEY.escape];
    assert.deepEqual(await selectOne(createFakeTerminal(keys), { message: 'Pick', choices }), BACK);
    assert.deepEqual(await selectMany(createFakeTerminal(keys), { message: 'Pick', choices }), BACK);
  }
});

test('selectMany toggles with Space and returns the values in list order', async () => {
  const terminal = createFakeTerminal([
    KEY.down, KEY.down, KEY.space, KEY.up, KEY.up, KEY.space,
    (screen) => assert.match(screen.text, /> \[x\] Apple\n {2}\[-\] Banana \(sold out\)\n {2}\[x\] Cherry/u),
    KEY.enter
  ]);
  assert.deepEqual(await selectMany(terminal, { message: 'Pick', choices: fruit }), value(['apple', 'cherry']));
  assert.deepEqual(terminal.screen.lines, ['Pick: Apple, Cherry', '']);

  const twice = createFakeTerminal([KEY.space, KEY.space, KEY.down, KEY.down, KEY.space, KEY.enter]);
  assert.deepEqual(await selectMany(twice, { message: 'Pick', choices: fruit }), value(['cherry']));
});

test('selectMany: a ticks every enabled row, then clears them', async () => {
  const all = createFakeTerminal([KEY.space, ...type('a'), KEY.enter]);
  assert.deepEqual(await selectMany(all, { message: 'Pick', choices: fruit }), value(['apple', 'cherry']));
  const none = createFakeTerminal([
    ...type('aa'), (screen) => assert.doesNotMatch(screen.text, /\[x\]/u), KEY.escape
  ]);
  assert.deepEqual(await selectMany(none, { message: 'Pick', choices: fruit }), BACK);
});

test('selectMany never selects a disabled row, even a preselected one', async () => {
  const choices = fruit.map((choice) => ({ ...choice, preselected: choice.value !== 'apple' }));
  const terminal = createFakeTerminal([
    KEY.down, KEY.space, (screen) => assert.match(screen.text, /Not available: sold out/u), KEY.enter
  ]);
  assert.deepEqual(await selectMany(terminal, { message: 'Pick', choices }), value(['cherry']));
});

test('selectMany with nothing selected shows a hint and stays open', async () => {
  const terminal = createFakeTerminal([
    KEY.enter, (screen) => assert.match(screen.text, /Nothing selected/u), KEY.space, KEY.enter
  ]);
  assert.deepEqual(await selectMany(terminal, { message: 'Pick', choices: fruit }), value(['apple']));
});

test('a 50-row list scrolls on a 10-row terminal and never leaves the frame', async () => {
  const check = (row) => (screen) => {
    assert.equal(screen.lines[0], 'Pick');
    assert.equal(screen.lines.length, 9);
    assert.match(screen.text, new RegExp(`^> .*Row ${row}$`, 'mu'));
    assert.match(screen.lines.at(-1), new RegExp(`^${row}/50 `, 'u'));
  };
  const down = Array.from({ length: 49 }, (_, index) => [KEY.down, check(index + 2)]).flat();
  const up = Array.from({ length: 20 }, (_, index) => [KEY.up, check(49 - index)]).flat();
  const one = createFakeTerminal([check(1), ...down, ...up, KEY.enter], { rows: 10 });
  assert.deepEqual(await selectOne(one, { message: 'Pick', choices: fifty }), value(30));
  const many = createFakeTerminal([KEY.space, ...down, KEY.space, ...up, KEY.enter], { rows: 10 });
  assert.deepEqual(await selectMany(many, { message: 'Pick', choices: fifty }), value([1, 50]));
});

test('long rows are cut to the terminal width', async () => {
  const choices = [{ label: 'x'.repeat(100), value: 1 }];
  const terminal = createFakeTerminal([
    (screen) => {
      assert.equal(screen.lines[0], `${'m'.repeat(19)}…`);
      assert.equal(screen.lines[1], `> ${'x'.repeat(17)}…`);
    },
    KEY.enter
  ], { columns: 20 });
  await selectOne(terminal, { message: 'm'.repeat(50), choices });
});

test('wide and combining characters keep rows within the terminal width', async () => {
  const choices = [{ label: '東京'.repeat(10), value: 1 }, { label: 'e\u0301'.repeat(30), value: 2 }];
  const terminal = createFakeTerminal([
    (screen) => {
      assert.equal(screen.lines[1], `> ${'東京'.repeat(4)}…`);
      assert.equal(screen.lines[2], `  ${'e\u0301'.repeat(17)}…`);
      assert.ok(screen.grid.every((row) => row.length <= 20));
    },
    KEY.enter
  ], { columns: 20 });
  await selectOne(terminal, { message: 'Pick', choices });
});

test('selectMany does not suggest ticking a row when none can be ticked', async () => {
  for (const choices of [[], [{ label: 'Off', value: 1, disabledReason: 'no' }]]) {
    const terminal = createFakeTerminal([
      KEY.enter, (screen) => assert.equal(screen.lines.at(-1), 'Nothing to choose. Esc goes back.'), KEY.escape
    ]);
    assert.deepEqual(await selectMany(terminal, { message: 'Pick', choices }), BACK);
  }
});

// --- line prompts ---

test('askText returns typed text, with Backspace removing whole characters', async () => {
  const terminal = createFakeTerminal([
    KEY.backspace, ...type('ab🚀'), KEY.backspace, KEY.backspace, ...type('c d'),
    (screen) => {
      assert.equal(screen.lines.at(-1), '> ac d');
      assert.equal(screen.cursorShown, true);
    },
    KEY.enter
  ]);
  assert.deepEqual(await askText(terminal, { message: 'Name' }), value('ac d'));
  assert.deepEqual(terminal.screen.lines, ['Name: ac d', '']);
});

test('askText ignores keys that type nothing', async () => {
  const terminal = createFakeTerminal([
    ...type('a'), KEY.up, { name: 'x', meta: true }, { name: 'x', ctrl: true, text: '\u0018' },
    { name: 'tab', text: '\t' }, ...type('b'), KEY.enter
  ]);
  assert.deepEqual(await askText(terminal, { message: 'Name' }), value('ab'));
});

test('askText keeps the text of a pasted key that also holds control characters', async () => {
  const terminal = createFakeTerminal([{ text: 'my-\u001bbot\t' }, { text: '\r\n1' }, KEY.enter]);
  assert.deepEqual(await askText(terminal, { message: 'Name' }), value('my-bot1'));
});

test('askText uses the default only for an empty line', async () => {
  const options = { message: 'Branch', defaultValue: 'develop' };
  const empty = createFakeTerminal([(screen) => assert.match(screen.text, /develop/u), KEY.enter]);
  assert.deepEqual(await askText(empty, options), value('develop'));
  assert.deepEqual(await askText(createFakeTerminal([...type('main'), KEY.enter]), options), value('main'));
  assert.deepEqual(await askText(createFakeTerminal([KEY.enter]), { message: 'Stack' }), value(''));
});

test('askText shows the validator message, keeps the text and asks again', async () => {
  const validate = (text) => (/^[a-z]+$/u.test(text) ? undefined : 'Use a to z.');
  const terminal = createFakeTerminal([
    ...type('ab1'), KEY.enter,
    (screen) => assert.deepEqual(screen.lines, ['Id', 'Use a to z.', '> ab1']),
    KEY.backspace, (screen) => assert.deepEqual(screen.lines, ['Id', '> ab']),
    KEY.enter
  ]);
  assert.deepEqual(await askText(terminal, { message: 'Id', validate }), value('ab'));
  const badDefault = createFakeTerminal([KEY.enter, (screen) => assert.match(screen.text, /Use a to z/u), KEY.escape]);
  assert.deepEqual(await askText(badDefault, { message: 'Id', defaultValue: '1', validate }), BACK);
});

test('askText shows the end of a 200-character path in 40 columns and returns it whole', async () => {
  const path = `/${Array.from({ length: 199 }, (_, index) => String.fromCharCode(97 + (index % 26))).join('')}`;
  const keys = [...path].flatMap((character, index) => [...type(character), (screen) => {
    const line = screen.lines.at(-1);
    assert.ok(line.endsWith(path.slice(Math.max(0, index - 20), index + 1)), line);
    assert.equal(screen.column, line.length);
    assert.ok(screen.column < 40, 'the cursor has its own column');
  }]);
  const terminal = createFakeTerminal([...keys, KEY.enter], { columns: 40 });
  assert.deepEqual(await askText(terminal, { message: 'Folder' }), value(path));
});

test('askText cuts a long line between whole characters, whatever their width', async () => {
  const text = 'Dự án 東京 e\u0301👩\u200d💻'.repeat(4).normalize('NFD');
  const parts = [...new Intl.Segmenter().segment(text)].map(({ segment }) => segment);
  const typed = [];
  const keys = parts.flatMap((part) => [{ text: part }, (screen) => {
    typed.push(part);
    const shown = screen.lines.at(-1).slice('> '.length);
    const rest = shown.replace(/^…/u, '');
    assert.ok(typed.join('').endsWith(rest), shown);
    assert.ok(typed.some((_, index) => typed.slice(index).join('') === rest), JSON.stringify(shown));
    assert.ok(screen.column < 12);
  }]);
  const terminal = createFakeTerminal([...keys, KEY.enter], { columns: 12 });
  assert.deepEqual(await askText(terminal, { message: 'Name' }), value(text));
});

test('askText: Ctrl-D does nothing on a filled line and goes back once it is empty', async () => {
  const terminal = createFakeTerminal([
    ...type('a'), KEY.ctrlD, (screen) => assert.equal(screen.lines.at(-1), '> a'), KEY.backspace, KEY.ctrlD
  ]);
  assert.deepEqual(await askText(terminal, { message: 'Name' }), BACK);
});

test('confirm returns Yes only for y or yes', async () => {
  for (const [text, expected] of [
    ['', false], ['y', true], ['Y', true], ['yes', true], ['n', false], ['no', false], ['any', false], ['yn', false]
  ]) {
    const terminal = createFakeTerminal([...type(text), KEY.enter]);
    assert.deepEqual(await confirm(terminal, 'Go?'), value(expected), JSON.stringify(text));
    assert.equal(terminal.screen.lines[0], expected ? 'Go? Yes' : 'Go? No');
  }
  const corrected = createFakeTerminal([...type('y'), KEY.backspace, KEY.enter]);
  assert.deepEqual(await confirm(corrected, 'Go?'), value(false));
});

test('confirm shows the end of a long line, so Backspace has a visible effect', async () => {
  const terminal = createFakeTerminal([
    ...type(`${'a'.repeat(40)}xy`), (screen) => assert.equal(screen.lines.at(-1), `[y/N] …${'a'.repeat(10)}xy`),
    KEY.backspace, (screen) => assert.equal(screen.lines.at(-1), `[y/N] …${'a'.repeat(11)}x`),
    KEY.enter
  ], { columns: 20 });
  assert.deepEqual(await confirm(terminal, 'Go?'), value(false));
});
