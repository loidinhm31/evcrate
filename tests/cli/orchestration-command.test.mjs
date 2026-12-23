import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ControlPlaneError, main, runAllManifestsBuild } from '../../dist/index.js';
import { prepareFixtureWorkspace } from '../distribution/parity-verification-helpers.mjs';

const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');

/** A handler that fails every publication call, so that a command that publishes anything cannot succeed. */
const failingHandler = {
  publishDryRun() { throw new ControlPlaneError('PUBLICATION_FAILED'); },
  publishApply() { throw new ControlPlaneError('PUBLICATION_FAILED'); },
  recover() { throw new ControlPlaneError('PUBLICATION_FAILED'); }
};

function setup(t) {
  const base = mkdtempSync(join(tmpdir(), 'evcrate-orchestration-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const env = { base, home: join(base, 'home'), project: join(base, 'project'), state: join(base, 'state') };
  mkdirSync(env.home);
  mkdirSync(join(env.project, '.git'), { recursive: true });
  return env;
}

async function run(env, argv, { tty = false, ...runtime } = {}) {
  const values = [];
  const exitCode = await main([
    ...argv, '--home', env.home, '--state-home', env.state, '--project-root', env.project
  ], {
    packageRoot: repositoryRoot, cwd: env.project, env: {}, packageVersion: '1.0.0', requestId: () => 'mode-1',
    output: { isTTY: tty, write: (value) => values.push(value) }, publicationHandler: failingHandler, ...runtime
  });
  const text = values.join('');
  return { exitCode, text, result: tty ? undefined : JSON.parse(text) };
}

const setMode = (env, scope, mode, options) => run(env, [
  'orchestration', 'set', '--orchestration-mode', mode, ...(scope === undefined ? [] : ['--scope', scope])
], options);
const modeFile = (env, scope) => join(env[scope], '.evcrate', 'orchestration.json');

function writeModeFile(env, scope, content) {
  mkdirSync(join(env[scope], '.evcrate'), { recursive: true });
  writeFileSync(modeFile(env, scope), content);
}

/** Every entry under `root` with its kind, permissions, modification time and content. */
function tree(root) {
  const entries = {};
  for (const name of readdirSync(root, { recursive: true }).sort()) {
    const path = join(root, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) entries[name] = `dir ${stat.mode}`;
    else if (stat.isSymbolicLink()) entries[name] = `link ${readlinkSync(path)}`;
    else entries[name] = `file ${stat.mode} ${stat.mtimeMs} ${createHash('sha256').update(readFileSync(path)).digest('hex')}`;
  }
  return entries;
}

for (const scope of ['home', 'project']) {
  const other = scope === 'home' ? 'project' : 'home';

  test(`${scope} scope: a missing file is created and publishes nothing`, async (t) => {
    for (const mode of ['orca', 'native']) {
      const env = setup(t);
      const { exitCode, result } = await setMode(env, scope, mode);
      assert.equal(exitCode, 0);
      assert.deepEqual(result, {
        protocol: 'evcrate-cli', protocolVersion: 1, requestId: 'mode-1', command: 'orchestration set', status: 'applied',
        payload: { scope, path: modeFile(env, scope), mode, requestedMode: mode }
      });
      assert.equal(readFileSync(modeFile(env, scope), 'utf8'), `{"mode":"${mode}"}\n`);
      assert.deepEqual(readdirSync(env[scope], { recursive: true }).filter((name) => !name.startsWith('.git')).sort(),
        ['.evcrate', join('.evcrate', 'orchestration.json')]);
      assert.equal(existsSync(join(env[other], '.evcrate')), false);
      assert.equal(existsSync(env.state), false);
    }
  });

  test(`${scope} scope: a file with the same mode is left as it is`, async (t) => {
    const env = setup(t);
    writeModeFile(env, scope, '{\n  "mode": "orca",\n  "workers": { "roles": { "evc-tester": { "harness": "codex" } } }\n}\n');
    const before = tree(env.base);
    const { exitCode, result } = await setMode(env, scope, 'orca');
    assert.deepEqual([exitCode, result.status, result.payload.mode], [0, 'ok', 'orca']);
    assert.deepEqual(tree(env.base), before);
  });

  test(`${scope} scope: a file with the other mode is a conflict and is left as it is`, async (t) => {
    for (const [held, requested] of [['native', 'orca'], ['orca', 'native']]) {
      const env = setup(t);
      writeModeFile(env, scope, `{"mode":"${held}"}`);
      const before = tree(env.base);
      const { exitCode, result } = await setMode(env, scope, requested);
      assert.deepEqual([exitCode, result.status], [4, 'conflict']);
      assert.deepEqual(result.payload, { scope, path: modeFile(env, scope), mode: held, requestedMode: requested });
      assert.deepEqual(tree(env.base), before);
    }
  });

  test(`${scope} scope: a file without a valid mode is refused and left as it is`, async (t) => {
    const invalid = {
      empty: '', 'not JSON': '{mode: orca}', 'not an object': '["orca"]', 'no mode': '{"workers":{}}',
      'unknown mode': '{"mode":"auto"}', 'mode twice': '{"mode":"native","mode":"orca"}',
      'byte order mark': '\uFEFF{"mode":"orca"}', 'not UTF-8': Buffer.from([0x22, 0xff, 0x22]),
      'too large': `{"mode":"orca"}${' '.repeat(16 * 1024)}`
    };
    for (const [name, content] of Object.entries(invalid)) {
      const env = setup(t);
      writeModeFile(env, scope, content);
      const before = tree(env.base);
      const { exitCode, result } = await setMode(env, scope, 'orca');
      assert.deepEqual([exitCode, result.error?.code], [3, 'VALIDATION_INVALID'], name);
      assert.deepEqual(tree(env.base), before, name);
    }
  });

  test(`${scope} scope: a symlink or a folder in place of the file is refused and left as it is`, async (t) => {
    const unsafe = {
      'link to a valid file': (env) => {
        writeFileSync(join(env.base, 'elsewhere.json'), '{"mode":"orca"}');
        symlinkSync(join(env.base, 'elsewhere.json'), modeFile(env, scope));
      },
      'dangling link': (env) => symlinkSync(join(env.base, 'nowhere.json'), modeFile(env, scope)),
      folder: (env) => mkdirSync(modeFile(env, scope)),
      'linked .evcrate folder': (env) => {
        rmSync(join(env[scope], '.evcrate'), { recursive: true });
        mkdirSync(join(env.base, 'elsewhere'));
        symlinkSync(join(env.base, 'elsewhere'), join(env[scope], '.evcrate'));
      }
    };
    for (const [name, prepare] of Object.entries(unsafe)) {
      const env = setup(t);
      mkdirSync(join(env[scope], '.evcrate'));
      prepare(env);
      const before = tree(env.base);
      const { exitCode, result } = await setMode(env, scope, 'orca');
      assert.deepEqual([exitCode, result.error?.code], [3, 'PATH_UNSAFE'], name);
      assert.deepEqual(tree(env.base), before, name);
    }
  });
}

test('the scope defaults to home', async (t) => {
  const env = setup(t);
  const { exitCode, result } = await setMode(env, undefined, 'orca');
  assert.deepEqual([exitCode, result.payload.scope, result.payload.path], [0, 'home', modeFile(env, 'home')]);
  assert.equal(existsSync(modeFile(env, 'project')), false);
});

test('text output names the file, and a conflict says what to edit', async (t) => {
  for (const scope of ['home', 'project']) {
    const env = setup(t);
    const path = modeFile(env, scope);
    assert.equal((await setMode(env, scope, 'native', { tty: true })).text, `applied\n${scope} ${path} native\n`);
    assert.equal((await setMode(env, scope, 'native', { tty: true })).text, `ok\n${scope} ${path} native\n`);
    const conflict = await setMode(env, scope, 'orca', { tty: true });
    assert.equal(conflict.exitCode, 4);
    assert.equal(conflict.text,
      `conflict\n${scope} ${path} native\nThe file was not changed. To use orca mode, edit "mode" in ${path}\n`);
  }
});

test('a usage error names the command and writes nothing', async (t) => {
  const env = setup(t);
  for (const argv of [['orchestration', 'set'], ['orchestration', 'set', '--orchestration-mode', 'orca', '--target', 'omp']]) {
    const { exitCode, result } = await run(env, argv);
    assert.deepEqual([exitCode, result.error.code], [2, 'USAGE_INVALID']);
  }
  assert.equal(existsSync(join(env.home, '.evcrate')), false);
});

test('beside one published harness the command adds the mode file and changes no other file', async (t) => {
  const packageRoot = join(setup(t).base, 'package');
  prepareFixtureWorkspace(packageRoot);
  await runAllManifestsBuild(packageRoot, { jobs: 2 });
  for (const scope of ['home', 'project']) {
    const env = setup(t);
    // Without a handler of its own, `main` runs the real publisher.
    const published = await run(env, ['publish', '--apply', '--target', 'omp', '--scope', scope], {
      packageRoot, publicationHandler: undefined
    });
    assert.deepEqual([published.exitCode, published.result.status], [0, 'published'], published.text);
    assert.equal(existsSync(modeFile(env, scope)), false);
    const before = tree(env.base);
    assert.ok(Object.keys(before).some((name) => name.startsWith(join(scope, '.omp'))), 'the harness is published');

    const { exitCode, result } = await setMode(env, scope, 'orca', { packageRoot });
    assert.deepEqual([exitCode, result.status], [0, 'applied']);
    const { [join(scope, '.evcrate', 'orchestration.json')]: created, ...rest } = tree(env.base);
    assert.notEqual(created, undefined);
    // A project publish does not make the `.evcrate` folder, so there the command makes it.
    const folder = join(scope, '.evcrate');
    if (!(folder in before)) delete rest[folder];
    assert.deepEqual(rest, before);
  }
});
