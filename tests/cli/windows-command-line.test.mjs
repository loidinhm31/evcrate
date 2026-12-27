import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join } from 'node:path';
import test from 'node:test';

import { commandLines } from '../../dist/cli/interactive/command-line.js';

const WINDOWS_ONLY = process.platform === 'win32' ? false : 'cmd.exe and PowerShell run only on Windows';

/** Values that one line carries into both shells. */
const ONE_LINE = [
  'plain', 'two words', 'two words\\', "it's", '\u2018single\u2019', 'a(b)', 'a;b,c', '@a', '#a', '{a}', '[a]*?', '~',
  '!a!', 'R & D', 'R & D\\', 'a | b < c > d ^ e', '100%', '100 %', 'é 日本', '日本', 'a\u00a0b', 'a\u3000b\\',
  'C:\\', 'C:\\Users\\me\\', '\\\\server\\share', 'C:/a/b', '-a.b', '-a.b c', '--a.b', '--a.b=c.d', '-a:b', '-a:', '-',
  '--', '0x10', '1kb', '1.50', '+5', '/?'
];
/** Values that need another form in each shell. */
const TWO_LINES = [
  '$HOME', '$(id) a\\', 'a`b', '`a b`', 'R&D', 'R&D\\', 'R&D\\\\', "R&D's", 'a|b', 'a<b', 'a>b', 'a^b', '$a&b', '&\u2019',
  'a(b)\\', 'é\\', "it's\\", '\u201cdouble\u201d', '\u201elow', '\u2018$\u2019\u201a\u201b', 'R & D $1', 'a\u3000&$b\\'
];
/** Each value as an option value and on its own. The last argument shows whether a value swallowed its neighbour. */
const argumentLists = (values) => values.flatMap((value) => [
  ['bots', 'install', `--project-name=${value}`, '--apply'], ['bots', value, '--apply']
]);

/** The lines to paste into `shell`, one per argument list. */
function linesFor(shell, lists) {
  return lists.map((argv) => {
    const { kind, lines } = commandLines(argv, 'win32');
    if (kind === 'one') return lines[0];
    assert.equal(kind, 'shells', `no command for ${JSON.stringify(argv)}`);
    const label = `${shell}: `;
    const line = lines.find((candidate) => candidate.startsWith(label));
    assert.ok(line, `no ${shell} line for ${JSON.stringify(argv)}`);
    return line.slice(label.length);
  });
}

/** An `evcrate` with the text of the installed evcrate.cmd that prints its arguments, and an environment for it. */
function installShim(t) {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-command-line-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [bin, home] = [join(root, 'bin'), join(root, 'home')];
  mkdirSync(bin);
  mkdirSync(home);
  writeFileSync(join(bin, 'evcrate.cmd'), [
    '@ECHO OFF', 'SETLOCAL', 'node "%~dp0launcher.cjs" %*', 'EXIT /B %ERRORLEVEL%', ''
  ].join('\r\n'));
  // Only ASCII is printed, so no code page can change what the test reads.
  writeFileSync(join(bin, 'launcher.cjs'), `
    const text = JSON.stringify(process.argv.slice(2));
    const ascii = text.replace(/[^\\x20-\\x7e]/g, (unit) => '\\\\u' + unit.charCodeAt(0).toString(16).padStart(4, '0'));
    process.stdout.write(ascii + '\\n');
  `);
  const windows = process.env.SystemRoot;
  assert.ok(isAbsolute(windows ?? ''), 'SystemRoot is not a full path');
  // Nothing else of the parent is passed on: no real profile, and no modules of another PowerShell.
  const env = {
    SystemRoot: windows, WINDIR: windows, ComSpec: join(windows, 'System32', 'cmd.exe'), PATHEXT: '.COM;.EXE;.BAT;.CMD',
    PATH: [bin, dirname(process.execPath), join(windows, 'System32')].join(delimiter),
    HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home, TEMP: home, TMP: home
  };
  const run = (file, args, options) => {
    const result = spawnSync(file, args, { cwd: home, env, encoding: 'utf8', windowsHide: true, ...options });
    assert.equal(result.status, 0, `${file} failed: ${result.error ?? result.stderr}`);
    return result.stdout.trim();
  };
  return { env, run };
}

function assertPowerShellCarries(t, file, lists) {
  const { run } = installShim(t);
  const script = ['$PSVersionTable.PSVersion.ToString()', ...linesFor('PowerShell', lists)].join('\n');
  const [version, ...received] = run(file, [
    '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')
  ]).split(/\r?\n/u);
  t.diagnostic(`PowerShell ${version}`);
  assert.deepEqual(received.map((line) => JSON.parse(line)), lists);
}

/**
 * Also one long command, an argument that is only PowerShell's own sign for "stop parsing", and a last argument that
 * PowerShell refuses without quotes.
 */
const CARRIED = [
  ...argumentLists([...ONE_LINE, ...TWO_LINES]),
  [...ONE_LINE, ...TWO_LINES].filter((value) => !value.includes('%')),
  ['bots', '--%', '--apply'],
  ['bots', '-a:']
];

test('cmd.exe gives evcrate the arguments of every printed line', { skip: WINDOWS_ONLY }, (t) => {
  const { env, run } = installShim(t);
  const lines = linesFor('cmd.exe', CARRIED);
  for (const [index, argv] of CARRIED.entries()) {
    const output = run(env.ComSpec, ['/d', '/s', '/c', `"${lines[index]}"`], { windowsVerbatimArguments: true });
    assert.deepEqual(JSON.parse(output), argv, lines[index]);
  }
});

test('Windows PowerShell gives evcrate the arguments of every printed line', { skip: WINDOWS_ONLY }, (t) => {
  const file = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  assertPowerShellCarries(t, file, CARRIED);
});

const pwsh = (process.env.PATH ?? '').split(delimiter)
  .filter((folder) => isAbsolute(folder)).map((folder) => join(folder, 'pwsh.exe')).find((file) => existsSync(file));
const NO_PWSH = WINDOWS_ONLY || (pwsh === undefined && 'pwsh.exe is not installed');
test('PowerShell 7 gives evcrate the arguments of every printed line', { skip: NO_PWSH }, (t) => {
  assertPowerShellCarries(t, pwsh, CARRIED);
});

test('Windows gets one line where both shells read it alike, and a labelled line for each where not', () => {
  for (const argv of argumentLists(ONE_LINE)) assert.equal(commandLines(argv, 'win32').kind, 'one', argv.join(' '));
  for (const argv of argumentLists(TWO_LINES)) assert.equal(commandLines(argv, 'win32').kind, 'shells', argv.join(' '));

  assert.deepEqual(commandLines(['bots', 'status', '--name=my bot', '--project-root=C:\\', '-a.b'], 'win32'), {
    kind: 'one', lines: ['evcrate bots status "--name=my bot" --project-root=C:\\ "-a.b"']
  });
  assert.deepEqual(commandLines(['bots', '-a:'], 'win32'), { kind: 'one', lines: ['evcrate bots "-a:"'] });
  assert.deepEqual(commandLines(['--project-root=C:\\R&D\\', '--project-name=a(b)\\', '--stack=a $b\\'], 'win32'), {
    kind: 'shells',
    lines: [
      "PowerShell: evcrate '\"--project-root=C:\\R&D\\\\\"' '--project-name=a(b)\\' '--stack=a $b\\\\'",
      'cmd.exe: evcrate "--project-root=C:\\R&D\\\\" "--project-name=a(b)\\\\" "--stack=a $b\\\\"'
    ]
  });
});

test('Windows gets a reason and no command for arguments that no line can carry', () => {
  const cases = [
    [['--name=a"b'], 'a value contains a double quote'],
    [['--name=a\nb'], 'a value contains a control character'],
    [['--name=a\u001b[2Jb'], 'a value contains a control character'],
    [['--name=a\u202eb'], 'a value contains a control character'],
    [['bots', '', '--apply'], 'a value is empty'],
    [['--name=%PATH%'], 'its values contain more than one percent sign'],
    [['--name=100%', '--stack=50%'], 'its values contain more than one percent sign']
  ];
  for (const [argv, reason] of cases) {
    assert.deepEqual(commandLines(argv, 'win32'), {
      kind: 'none', lines: [`This command cannot be written for PowerShell or cmd.exe because ${reason}.`]
    });
  }
});

test('other systems get one line with POSIX quoting for every value', () => {
  const argv = ['bots', '--name=a.b', 'two words', "it's", '"a"', '$HOME', 'R&D', 'C:\\', '%A%', '', 'a\nb', 'é', '@a,b+c'];
  const line = "evcrate bots --name=a.b 'two words' 'it'\\''s' '\"a\"' '$HOME' 'R&D' 'C:\\' %A% '' 'a\nb' 'é' @a,b+c";
  for (const platform of ['linux', 'darwin']) {
    assert.deepEqual(commandLines(argv, platform), { kind: 'one', lines: [line] });
  }
});
