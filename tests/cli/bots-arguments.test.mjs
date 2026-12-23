import test from 'node:test';
import assert from 'node:assert/strict';
import { parseArguments } from '../../dist/index.js';

const codeOf = (argv) => {
  try { parseArguments(argv); return null; } catch (error) { return error.code; }
};
const rejects = (cases) => {
  for (const argv of cases) assert.equal(codeOf(argv), 'USAGE_INVALID', argv.join(' '));
};
const accepts = (cases) => {
  for (const argv of cases) assert.equal(codeOf(argv), null, argv.join(' '));
};

const install = [
  'bots', 'install', '--template', 'orca-project-bot', '--name', 'worker',
  '--project-id', 'acme', '--project-name', 'Acme', '--project-root', '/srv/acme'
];
const globals = ['--home', '/h', '--state-home', '/s', '--json', '--debug', '--timeout', '1000', '--protocol-version', '1'];
const withoutOption = (argv, option) => {
  const index = argv.indexOf(option);
  return [...argv.slice(0, index), ...argv.slice(index + 2)];
};

test('list accepts only --template and no mode flag', () => {
  accepts([['bots', 'list'], ['bots', 'list', '--template', 'orca-project-bot'], ['bots', 'list', ...globals]]);
  rejects([
    ['bots', 'list', '--dry-run'], ['bots', 'list', '--apply'], ['bots', 'list', '--name', 'worker'],
    ['bots', 'list', '--all'], ['bots', 'list', '--force'], ['bots', 'list', '--template-dir', 'kit']
  ]);
});

test('status needs exactly one of --name and --all', () => {
  accepts([['bots', 'status', '--name', 'worker'], ['bots', 'status', '--all', ...globals]]);
  rejects([
    ['bots', 'status'], ['bots', 'status', '--name', 'worker', '--all'], ['bots', 'status', '--all', '--dry-run'],
    ['bots', 'status', '--all', '--apply'], ['bots', 'status', '--all', '--force'],
    ['bots', 'status', '--all', '--template', 'orca-project-bot']
  ]);
});

test('install needs its five identity options and exactly one mode', () => {
  accepts([
    [...install, '--dry-run'], [...install, '--apply', '--force', ...globals],
    [...install, '--apply', '--bot-home', '/h/b', '--branch', 'dev', '--stack', 'node', '--template-dir', 'kit']
  ]);
  rejects([install, [...install, '--dry-run', '--apply'], [...install, '--apply', '--all']]);
  for (const option of ['--template', '--name', '--project-id', '--project-name', '--project-root']) {
    rejects([[...withoutOption(install, option), '--apply']]);
  }
});

test('a Coordinator install needs only a template and a name, and takes no project option', () => {
  const coordinator = ['bots', 'install', '--template', 'orca-coordinator', '--name', 'boss'];
  accepts([
    [...coordinator, '--dry-run'],
    [...coordinator, '--apply', '--force', '--bot-home', '/h/boss', '--template-dir', 'kit', ...globals]
  ]);
  rejects([
    coordinator, [...withoutOption(coordinator, '--name'), '--apply'],
    ['bots', 'install', '--name', 'boss', '--apply'], [...coordinator, '--apply', '--all']
  ]);
  for (const option of ['--project-id', '--project-name', '--project-root', '--branch', '--stack']) {
    rejects([[...coordinator, '--apply', option, 'value'], [...coordinator, '--dry-run', `${option}=value`]]);
  }
  // The template value decides, wherever it stands and however it is written.
  accepts([['bots', 'install', '--apply', '--name', 'boss', '--template=orca-coordinator']]);
});

test('an unknown template keeps the project options', () => {
  const unknown = install.map((item) => (item === 'orca-project-bot' ? 'nope' : item));
  accepts([[...unknown, '--apply', '--branch', 'dev', '--stack', 'node']]);
  rejects([['bots', 'install', '--template', 'nope', '--name', 'worker', '--apply']]);
});

test('update needs one selector and one mode', () => {
  accepts([
    ['bots', 'update', '--name', 'worker', '--dry-run'],
    ['bots', 'update', '--all', '--apply', '--force', '--template', 'orca-project-bot', '--template-dir', 'kit', ...globals]
  ]);
  rejects([
    ['bots', 'update', '--all'], ['bots', 'update', '--dry-run'],
    ['bots', 'update', '--name', 'worker', '--all', '--apply'],
    ['bots', 'update', '--all', '--apply', '--branch', 'dev'], ['bots', 'update', '--all', '--apply', '--stack', 'node'],
    ['bots', 'update', '--all', '--apply', '--bot-home', '/h/b'], ['bots', 'update', '--all', '--apply', '--project-id', 'acme']
  ]);
});

test('unknown actions, foreign options and duplicates are rejected', () => {
  rejects([
    ['bots'], ['bots', 'remove'], ['bots', 'list', 'extra'],
    ['bots', 'list', '--target', 'omp'], ['bots', 'list', '--scope', 'home'], ['bots', 'list', '--id', 'x'],
    ['bots', 'list', '--source', '/x'], ['bots', 'list', '--project-root', '/x'], ['bots', 'list', '--request-file', 'r.json'],
    ['bots', 'list', '--register-vscode-settings'], ['bots', 'list', '--install-vscode-companion'],
    ['bots', 'list', '--vscode-editor', 'code'], ['bots', 'list', '--orchestration-mode', 'orca'],
    ['bots', 'status', '--all', '--all'], ['bots', 'status', '--name', 'a', '--name', 'b'],
    ['bots', 'update', '--all', '--apply', '--force', '--force'], ['bots', 'status', '--all=yes']
  ]);
});

test('bots-only options are rejected on other commands', () => {
  for (const option of ['--template', '--name', '--project-name', '--bot-home', '--branch', '--stack', '--template-dir']) {
    rejects([['version', option, 'value'], ['publish', '--dry-run', option, 'value']]);
  }
  for (const flag of ['--all', '--force']) rejects([['version', flag], ['publish', '--apply', flag]]);
});

test('parsed bots options reach the invocation', () => {
  const parsed = parseArguments([...install, '--apply', '--force', '--branch=other-inline']);
  assert.deepEqual(parsed.command, { kind: 'bots', action: 'install' });
  assert.equal(parsed.options.branch, 'other-inline');
  assert.equal(parsed.options.projectName, 'Acme');
  assert.equal(parsed.options.force, true);
  assert.equal(parsed.options.apply, true);
  assert.equal(parsed.options.all, false);
});
