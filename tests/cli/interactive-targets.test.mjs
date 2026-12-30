/** The Targets menu: publish, recover and Orca mode, in temp homes with their own state folder. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import entry from '../../dist/index.js';
import { commandLines } from '../../dist/cli/interactive/command-line.js';
import { runMainMenu } from '../../dist/cli/interactive/main-menu.js';
import {
  conflictLines, harnessRow, hasChanges, previewLines, summarizePublish, summaryText
} from '../../dist/cli/interactive/publish-summary.js';
import { REPLACED_SETTINGS } from '../../dist/cli/interactive/replaced-settings.js';
import {
  PUBLICATION_BINDING_ORDER, PUBLICATION_PROJECT_TARGET_BINDINGS, PUBLICATION_TARGET_BINDINGS
} from '../../dist/protocol/publication-payloads.js';
import { PERSISTED_TARGETS } from '../../dist/protocol/validation.js';
import { makeBotHome, makeTempHome, readText, snapshot, writeText } from '../bots/bots-test-helpers.mjs';
import { createFakeTerminal, KEY, type } from './interactive-test-helpers.mjs';

const { ControlPlaneError, main, publicationStateRoot, resolvePublicationProjectContext } = entry;
const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');
const [ENTER, DOWN, SPACE, ESC, CTRL_C] = [KEY.enter, KEY.down, KEY.space, KEY.escape, KEY.ctrlC];
const YES = [...type('y'), ENTER];
const NO = [ENTER];
const QUIT = [ESC, ESC];
const TARGETS = [DOWN, ENTER];
const PUBLISH_HOME = [...TARGETS, ENTER, ENTER];
const PUBLISH_PROJECT = [...TARGETS, ENTER, DOWN, ENTER];
const RECOVER = [...TARGETS, DOWN, ENTER];
const ORCA_MODE = [...TARGETS, DOWN, DOWN, ENTER];

/** The real platform, because the paths are real. The menu supports no other one, so macOS runs the Linux tests. */
const PLATFORM = process.platform === 'win32' ? 'win32' : 'linux';

/** What the menu prints for a command: one line, or one for each shell. A value with spaces goes into `rest`. */
function shown(words, ...rest) {
  const { kind, lines } = commandLines([...words.split(' '), ...rest], PLATFORM);
  return (kind === 'one' ? [`$ ${lines[0]}`] : lines).map((line) => `${line}\r\n`).join('');
}
/** The menu writes each command on its own, with a prompt sign, a shell label or the reason why it shows none. */
const isCommand = (text) => /^(?:\$ |PowerShell: |This command cannot be written)/u.test(text);

function setup(t) {
  const env = makeTempHome(t);
  const printed = [];
  const runtime = {
    packageRoot, cwd: env.projectRoot, now: env.now, platformHome: join(env.root, 'platform-home'), platform: PLATFORM,
    // Without APPDATA the VS Code step on Windows would read the settings of the person who runs the tests.
    env: { EVCRATE_HOME: env.homeRoot, EVCRATE_STATE_HOME: env.stateRoot, APPDATA: join(env.root, 'app-data') },
    output: { isTTY: true, write: (value) => printed.push(value) }
  };
  return { env, runtime, printed, modeFile: join(env.homeRoot, '.evcrate', 'orchestration.json') };
}

/** Runs the menu and returns its exit code, everything it wrote, and the commands it printed. */
async function runMenu(runtime, keys) {
  const terminal = createFakeTerminal(keys, { columns: 400, rows: 60 });
  const exitCode = await runMainMenu(runtime, terminal);
  const text = terminal.output.join('');
  assert.deepEqual(terminal.queue, [], `every key was used:\n${text}`);
  assert.doesNotMatch(text, /The command failed/u);
  return { exitCode, text, commands: terminal.output.filter(isCommand) };
}

/** A key that keeps the screen a person sees at that point in `seen`. */
const look = (seen) => (screen) => seen.push([...screen.lines]);

/** Checks that each text is there, in this order. */
function assertInOrder(text, parts) {
  let from = 0;
  for (const part of parts) {
    const at = text.indexOf(part, from);
    assert.notEqual(at, -1, `expected ${JSON.stringify(part)} after position ${from} in:\n${text}`);
    from = at + part.length;
  }
}

const row = (lines, target) => lines.find((line) => /^[> ] \[/u.test(line) && line.slice(6).startsWith(target));

/** The marker a publish leaves behind, for harnesses that each own one path. */
function markInstalled({ env }, targets) {
  const state = publicationStateRoot(env.homeRoot);
  mkdirSync(state, { recursive: true, mode: 0o700 });
  const wanted = new Set(targets.flatMap((target) => PUBLICATION_TARGET_BINDINGS[target]));
  const harness = {
    phase: 'harness', scope: 'home', status: 'complete', release_id: 'earlier', selected_targets: targets,
    binding_order: PUBLICATION_BINDING_ORDER.filter((binding) => wanted.has(binding)),
    managed_paths: Object.fromEntries(targets.map((target) => [
      target, { [PUBLICATION_TARGET_BINDINGS[target].at(-1)]: ['owned.md'] }
    ])),
    previous_managed_paths: {}, build_manifest_path: '.evcrate/build-manifest.json',
    build_manifest_digest: 'a'.repeat(64), transaction_dir: 'release-earlier', retained_release_id: null,
    destination_root: env.homeRoot, durable_state_root: state, workspace_root: join(state, 'release-earlier'),
    workspace_name: 'release-earlier', project_identity: null, retention: 'bounded-one-home-release'
  };
  const marker = { schema_version: 3, transaction_type: 'target-publication', scope: 'home', records: { harness } };
  writeFileSync(join(state, 'release-marker.json'), JSON.stringify(marker), { mode: 0o600 });
}

const HASH = 'b'.repeat(64);
const change = (target, action, path) => ({ target, path, action, beforeHash: null, intendedHash: HASH });

/** A result of the publication engine. `plan` holds the changes, leftovers or error code of each harness. */
function payloadOf(plan, scope, targets, projectIdentity = null) {
  const wanted = new Set(targets.flatMap((target) => PUBLICATION_TARGET_BINDINGS[target]));
  return {
    scope, projectIdentity, buildManifestPath: '.evcrate/build-manifest.json', buildManifestDigest: HASH,
    phases: [{
      phase: 'harness', scope, selectedTargets: targets,
      bindingOrder: scope === 'home' ? PUBLICATION_BINDING_ORDER.filter((binding) => wanted.has(binding))
        : targets.flatMap((target) => PUBLICATION_PROJECT_TARGET_BINDINGS[target]),
      changes: targets.flatMap((target) => (plan[target]?.changes ?? []).map(([action, path]) => change(target, action, path)))
    }],
    legacyLeftovers: targets.flatMap((target) => (plan[target]?.leftovers ?? [])
      .map((path) => ({ target, path, kind: 'skill' })))
      .sort((left, right) => (`${left.target}\0${left.path}` < `${right.target}\0${right.path}` ? -1 : 1))
  };
}

/** Replaces the engine. `calls` holds what it was asked, such as `dry-run home claude,codex`. */
function fakeEngine(context, plan) {
  const calls = [];
  const answer = (kind, invocation, { scope, selectedTargets }) => {
    calls.push(`${kind} ${scope} ${selectedTargets.join(',')}`);
    const failed = selectedTargets.find((target) => plan[target]?.error);
    if (failed) throw new ControlPlaneError(plan[failed].error, `${failed} cannot be published`);
    const identity = scope === 'home' ? null : resolvePublicationProjectContext(invocation).projectIdentity;
    return payloadOf(plan, scope, [...selectedTargets], identity);
  };
  context.runtime = {
    ...context.runtime,
    publicationHandler: {
      publishDryRun: (invocation, request) => answer('dry-run', invocation, request),
      publishApply(invocation, _options, request) {
        const payload = answer('apply', invocation, request);
        const result = { status: 'committed', releaseId: 'release', retainedReleaseId: null };
        const { legacyLeftovers: _leftovers, ...rest } = payload;
        return { ...rest, phases: [{ ...payload.phases[0], ...result }] };
      },
      recover(invocation, { scope, projectIdentity }) {
        calls.push(`recover ${scope}`);
        return { scope, projectIdentity, action: 'none', phases: [] };
      }
    }
  };
  return calls;
}
const ALL = [...PERSISTED_TARGETS].sort().join(',');
const applied = (commands) => commands.filter((command) => command.includes('--apply'));

async function installCoordinator({ env, runtime }) {
  makeBotHome(env, 'boss');
  const quiet = { ...runtime, output: { isTTY: false, write() {} } };
  const argv = ['bots', 'install', '--template=orca-coordinator', '--name=boss', '--apply', '--json'];
  assert.equal(await main(argv, quiet), 0);
}

// --- summary ---

test('each change action is counted once, and only an update of a settings file replaces it', () => {
  const plan = {
    claude: {
      changes: [
        ['create', '.claude/a'], ['merge-create', '.claude/b'], ['update', '.claude/settings.json'],
        ['merge-update', '.claude/.evcrateignore'], ['delete', '.claude/d'], ['noop', '.claude/e'],
        ['preserve', '.claude/f'], ['conflict', '.claude/g']
      ],
      leftovers: ['skills/old']
    }
  };
  const [summary, ...others] = summarizePublish(payloadOf(plan, 'home', ['claude']), ['claude']);
  assert.deepEqual(others, []);
  assert.deepEqual(summary, {
    target: 'claude', installed: true, add: 2, update: 2,
    deletions: ['.claude/d'], deletionsTotal: 1,
    conflicts: ['.claude/g'], conflictsTotal: 1,
    replacedSettings: ['.claude/settings.json'], leftovers: ['skills/old']
  });
  assert.equal(summaryText(summary), 'claude: installed, 2 to add, 2 to update, 1 to delete, 1 in conflict');
  assert.equal(harnessRow(summary).disabledReason, 'conflict');
  assert.deepEqual(conflictLines(summary), ['claude has files in conflict:', '  .claude/g']);
});

test('only an installed harness with something to do starts ticked', () => {
  const plan = {
    claude: { changes: [['create', '.claude/a']] }, codex: { changes: [['noop', '.codex/a']] },
    pi: { changes: [['create', '.pi/a']] }
  };
  const summaries = summarizePublish(payloadOf(plan, 'home', ['claude', 'codex', 'pi', 'omp']), ['claude', 'codex']);
  assert.deepEqual(summaries.map(hasChanges), [true, false, true, false]);
  assert.deepEqual(summaries.map(harnessRow), [
    { label: 'claude: installed, 1 to add', value: 'claude', preselected: true },
    { label: 'codex: installed, up to date', value: 'codex', preselected: false },
    { label: 'pi: not installed, 1 to add', value: 'pi', preselected: false },
    { label: 'omp: not installed, nothing to do', value: 'omp', preselected: false }
  ]);
  assert.deepEqual(harnessRow({ target: 'vscode', failure: 'error PATH_UNSAFE' }), {
    label: 'vscode', value: 'vscode', disabledReason: 'error PATH_UNSAFE'
  });
});

test('settings files are matched by the paths of the chosen scope, for every harness', () => {
  for (const scope of ['home', 'project']) {
    const plan = Object.fromEntries(PERSISTED_TARGETS.map((target) => [target, {
      changes: REPLACED_SETTINGS[target][scope].map((path) => ['update', path])
    }]));
    // Goes through the bindings check of the protocol, so a path that no publish can write fails here.
    const payload = entry.validatePublishDryRunResultPayload(
      payloadOf(plan, scope, [...PERSISTED_TARGETS], scope === 'home' ? null : HASH)
    );
    for (const summary of summarizePublish(payload, [])) {
      assert.deepEqual(summary.replacedSettings, REPLACED_SETTINGS[summary.target][scope], `${scope} ${summary.target}`);
    }
  }
  const homeOnly = { antigravity: { changes: [['update', '.gemini/config/hooks.json']] } };
  const payload = { ...payloadOf(homeOnly, 'home', ['antigravity']), scope: 'project' };
  assert.deepEqual(summarizePublish(payload, [])[0].replacedSettings, []);
});

test('the upgrade guidance lists exactly the paths of the table, for every harness and scope', () => {
  const guidance = readText(join(packageRoot, 'docs', 'upgrade-backup-and-leftover-guidance.md'));
  const paths = (cell) => [...cell.matchAll(/`([^`]+)`/gu)].map((match) => match[1]);
  const listed = Object.fromEntries([...guidance.matchAll(/^\| `(\w+)` \|([^|]+)\|([^|]+)\|$/gmu)].map(
    ([, target, home, project]) => [target, {
      home: paths(home), project: paths(project.trim() === 'Same paths' ? home : project)
    }]
  ));
  assert.deepEqual(listed, REPLACED_SETTINGS);
});

/** The changes of a real dry run of every harness. */
async function dryRunChanges({ runtime, env }, scope) {
  const printed = [];
  const output = { isTTY: false, write: (value) => printed.push(value) };
  const options = scope === 'home' ? [] : [`--project-root=${env.projectRoot}`];
  const exitCode = await main(['publish', '--dry-run', '--changes=full', '--scope', scope, ...options, '--json'], { ...runtime, output });
  assert.equal(exitCode, 0, printed.join(''));
  return JSON.parse(printed.join('')).payload.phases[0].changes;
}

for (const scope of ['home', 'project']) {
  test(`the ${scope} table holds exactly the settings files that a publish of this build replaces`, async (t) => {
    const context = setup(t);
    const root = scope === 'home' ? context.env.homeRoot : context.env.projectRoot;
    // The hooks of the VS Code plugin are a part of the bundle, not settings of the user.
    const isSettings = ({ path }) => /(^|\/)(settings\.json|config\.toml|hooks\.json|\.evcrate\.json|\.evcrateignore)$/u.test(path)
      && !path.startsWith('.evcrate-vscode/com.github.copilot/');
    const fresh = (await dryRunChanges(context, scope)).filter(isSettings);
    for (const { path } of fresh) writeText(join(root, path), '{"mine":"kept"}');
    const edited = (await dryRunChanges(context, scope)).filter(isSettings);
    // The action does not tell a merge from a replacement. The result does: in a replaced file the user's content makes
    // no difference. A conflict counts: the harness stops only for a file that it has not published itself before.
    const replaced = (target) => edited.filter((item) => item.target === target
      && ['update', 'conflict'].includes(item.action)
      && fresh.some((other) => other.path === item.path && other.intendedHash === item.intendedHash));
    for (const target of PERSISTED_TARGETS) {
      assert.deepEqual(replaced(target).map((item) => item.path).sort(), [...REPLACED_SETTINGS[target][scope]].sort(), target);
    }
    const merged = edited.filter((item) => !replaced(item.target).includes(item) && item.action !== 'preserve');
    assert.deepEqual(merged.map((item) => item.path).sort(), ['.copilot/settings.json', '.pi/agent/settings.json']);
  });
}

test('the backup commands of the Coordinator kit copy every settings file that a home publish replaces', () => {
  const kit = readText(join(packageRoot, 'bots', 'orca', 'coordinator', 'README.md'));
  const [, files] = /^ *for f in ([^;]+); do$/mu.exec(kit);
  assert.deepEqual(
    files.split(/[\s\\]+/u).sort(), PERSISTED_TARGETS.flatMap((target) => REPLACED_SETTINGS[target].home).sort()
  );
});

test('the preview names settings, at most ten deletions and the files evcrate leaves', () => {
  const deletions = Array.from({ length: 12 }, (_, index) => `.claude/old-${index}`);
  const plan = {
    claude: {
      changes: [['update', '.claude/settings.json'], ...deletions.map((path) => ['delete', path])], leftovers: ['skills/old']
    }
  };
  const lines = (count) => {
    const [summary] = summarizePublish(payloadOf(plan, 'home', ['claude']), ['claude']);
    return previewLines({ ...summary, deletions: deletions.slice(0, count), deletionsTotal: count });
  };
  assert.deepEqual(lines(12), [
    'claude: installed, 1 to update, 12 to delete', '  replaces your settings file .claude/settings.json',
    ...deletions.slice(0, 10).map((path) => `  deletes ${path}`), '  and deletes 2 more file(s)',
    '  leaves the old file skills/old, evcrate will not remove it'
  ]);
  assert.equal(lines(10).some((line) => line.includes('more file(s)')), false);
});

test('summarizePublish uses phase.summaries totals past 50/500 preview caps', () => {
  const deletions50 = Array.from({ length: 50 }, (_, i) => `.claude/del-${i}`);
  const conflicts500 = Array.from({ length: 500 }, (_, i) => `.claude/conf-${i}`);
  const payload = {
    scope: 'home',
    projectIdentity: null,
    buildManifestPath: '.evcrate/build-manifest.json',
    buildManifestDigest: HASH,
    phases: [{
      phase: 'harness',
      scope: 'home',
      selectedTargets: ['claude'],
      bindingOrder: ['.claude'],
      changesMode: 'summary',
      summaries: [{
        target: 'claude',
        counts: { create: 1, update: 2, delete: 55, preserve: 0, 'merge-create': 0, 'merge-update': 0, noop: 0, conflict: 505 },
        conflicts: conflicts500,
        conflictsTotal: 505,
        replacedSettings: ['.claude/settings.json'],
        replacedSettingsTotal: 1,
        deletions: deletions50,
        deletionsTotal: 55,
        targetDigest: HASH
      }]
    }],
    legacyLeftovers: []
  };
  const [summary] = summarizePublish(payload, ['claude']);
  assert.equal(summary.deletionsTotal, 55);
  assert.equal(summary.conflictsTotal, 505);
  assert.equal(summaryText(summary), 'claude: installed, 1 to add, 2 to update, 55 to delete, 505 in conflict');
  assert.equal(harnessRow(summary).disabledReason, 'conflict');
  const conflicts = conflictLines(summary);
  assert.equal(conflicts.at(-1), '  and 5 more conflict(s)');
  const preview = previewLines(summary);
  assert.ok(preview.includes('  and deletes 45 more file(s)'));
});

// --- publish ---

test('all harnesses are listed with their changes, and exactly the ticked ones are previewed and published', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude', 'codex']);
  writeText(join(context.env.homeRoot, '.gemini', 'config', 'hooks.json'), '{}');
  const calls = fakeEngine(context, {
    claude: { changes: [['update', '.claude/settings.json'], ['delete', '.claude/gone']], leftovers: ['skills/old'] },
    codex: { changes: [['noop', '.codex/config.toml']] },
    antigravity: { changes: [['update', '.gemini/config/hooks.json']] },
    pi: { changes: [['create', '.pi/a']] }
  });
  const seen = [];
  const { exitCode, text, commands } = await runMenu(context.runtime, [
    ...PUBLISH_HOME, look(seen), DOWN, DOWN, DOWN, SPACE, ENTER, look(seen), ...YES, ...QUIT
  ]);
  assert.equal(exitCode, 0);
  assert.deepEqual(PERSISTED_TARGETS.map((target) => row(seen[0], target)?.slice(2)), [
    '[x] claude: installed, 1 to update, 1 to delete', '[ ] codex: installed, up to date',
    '[ ] antigravity: not installed, 1 to update', '[ ] pi: not installed, 1 to add',
    '[ ] omp: not installed, nothing to do', '[ ] copilot: not installed, nothing to do',
    '[ ] vscode: not installed, nothing to do'
  ]);
  assert.match(seen[1].at(-1), /^\[y\/N\] /u);
  const selection = '--scope home --target claude --target pi';
  const [preview, apply] = [shown(`publish --dry-run ${selection}`), shown(`publish --apply ${selection}`)];
  assert.deepEqual(commands, [preview, apply]);
  assert.deepEqual(calls, [`dry-run home ${ALL}`, 'dry-run home claude,pi', 'apply home claude,pi']);
  assertInOrder(text, [
    'Checking harnesses…', preview, 'claude: installed, 1 to update, 1 to delete\r\n',
    '  replaces your settings file .claude/settings.json\r\n', '  deletes .claude/gone\r\n',
    '  leaves the old file skills/old, evcrate will not remove it\r\n', 'pi: not installed, 1 to add\r\n',
    'Make a backup', 'This publishes claude, pi to your home.', 'Publish 2 harness(es)?', apply
  ]);
  assert.doesNotMatch(text, /The build comes from/u);
});

test('the publish question defaults to No, and No, Esc and Ctrl-C publish nothing', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  const calls = fakeEngine(context, { claude: { changes: [['create', '.claude/a']] } });
  for (const answer of [NO, [ESC]]) {
    const { exitCode, text, commands } = await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, ...answer, ...QUIT]);
    assert.equal(exitCode, 0);
    assert.match(text, /Nothing was published\./u);
    assert.deepEqual(applied(commands), []);
  }
  assert.equal((await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, CTRL_C])).exitCode, 130);
  assert.equal(calls.some((call) => call.startsWith('apply')), false);
});

/** Makes the menu publish from a build of its own, a folder that a test can break, and returns that folder. */
function useOwnBuild(context) {
  const build = join(context.env.root, 'other-build');
  for (const path of ['package.json', join('.evcrate', 'targets'), join('bots', 'orca')]) {
    cpSync(join(packageRoot, path), join(build, path), { recursive: true });
  }
  for (const folder of ['agents', 'commands', 'hooks', 'skills', 'workflows']) {
    mkdirSync(join(build, '.evcrate', 'source', '.claude', folder), { recursive: true });
  }
  context.runtime = { ...context.runtime, packageRoot: build };
  return build;
}

test('the question names the folder of a build that is not the installed package', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  const build = useOwnBuild(context);
  fakeEngine(context, { claude: { changes: [['create', '.claude/a']] } });
  const { text } = await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, ...NO, ...QUIT]);
  assertInOrder(text, [`The build comes from ${build}, not from the installed package.`, 'Publish 1 harness(es)?']);
});

for (const lost of [join('.evcrate', 'source'), join('.evcrate', 'targets', 'manifest.json')]) {
  test(`when ${lost} is lost before the last question, the error is shown and the Targets menu comes back`, async (t) => {
    const context = setup(t);
    markInstalled(context, ['claude']);
    await installCoordinator(context);
    const build = useOwnBuild(context);
    const calls = fakeEngine(context, { claude: { changes: [['create', '.claude/a']] } });
    const seen = [];
    // The Orca mode question is open when the file goes, so the preview before it still worked.
    const { exitCode, text, commands } = await runMenu(context.runtime, [
      ...PUBLISH_HOME, ENTER, () => rmSync(join(build, lost), { recursive: true }), ...NO, look(seen), ...QUIT
    ]);
    assert.equal(exitCode, 0);
    assertInOrder(text, ['Turn on Orca mode with this publish?', 'error ', 'Nothing was published.', 'Targets']);
    assert.doesNotMatch(text, /Publish 1 harness/u);
    assert.ok(seen[0].includes('Targets'), seen[0].join('\n'));
    assert.deepEqual(applied(commands), []);
    assert.equal(calls.some((call) => call.startsWith('apply')), false);
  });
}

test('one harness that fails its dry run is disabled with its code, and the others can be published', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude', 'codex']);
  const calls = fakeEngine(context, {
    claude: { changes: [['create', '.claude/a']] }, codex: { error: 'PATH_UNSAFE' }
  });
  const seen = [];
  const { commands } = await runMenu(context.runtime, [...PUBLISH_HOME, look(seen), ENTER, ...YES, ...QUIT]);
  assert.equal(row(seen[0], 'codex').slice(2), '[-] codex (error PATH_UNSAFE)');
  assert.equal(row(seen[0], 'claude').slice(2), '[x] claude: installed, 1 to add');
  assert.deepEqual(calls, [
    `dry-run home ${ALL}`, ...PERSISTED_TARGETS.map((target) => `dry-run home ${target}`),
    'dry-run home claude', 'apply home claude'
  ]);
  assert.deepEqual(applied(commands), [shown('publish --apply --scope home --target claude')]);
});

test('a conflict disables its harness and lists the paths', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude', 'codex']);
  fakeEngine(context, {
    claude: { changes: [['create', '.claude/a']] }, codex: { changes: [['create', '.codex/a'], ['conflict', '.codex/hooks.json']] }
  });
  const seen = [];
  const { text } = await runMenu(context.runtime, [...PUBLISH_HOME, look(seen), ESC, ...QUIT]);
  assert.equal(row(seen[0], 'codex').slice(2), '[-] codex: installed, 1 to add, 1 in conflict (conflict)');
  assertInOrder(text, ['codex has files in conflict:\r\n  .codex/hooks.json\r\n', 'Harnesses to publish']);
});

test('a conflict or an error that appears in the preview of the selection stops before the question', async (t) => {
  for (const [late, expected] of [
    [{ changes: [['conflict', '.claude/mine']] }, 'claude has files in conflict:\r\n  .claude/mine\r\nNothing was published.'],
    [{ error: 'PATH_UNSAFE' }, 'error PATH_UNSAFE: ']
  ]) {
    const context = setup(t);
    markInstalled(context, ['claude']);
    const plan = { claude: { changes: [['create', '.claude/a']] } };
    const calls = fakeEngine(context, plan);
    const { text, commands } = await runMenu(context.runtime, [
      ...PUBLISH_HOME, () => { plan.claude = late; }, ENTER, ...QUIT
    ]);
    const preview = shown('publish --dry-run --scope home --target claude');
    assert.deepEqual(commands, [preview]);
    assert.deepEqual(calls, [`dry-run home ${ALL}`, 'dry-run home claude']);
    assertInOrder(text, [preview, expected]);
    assert.match(text, /Nothing was published\./u);
    assert.doesNotMatch(text, /Publish 1 harness/u);
  }
});

test('a marker that cannot be read is shown with its code and publishes nothing', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  writeFileSync(join(publicationStateRoot(context.env.homeRoot), 'release-marker.json'), '{', { mode: 0o600 });
  const calls = fakeEngine(context, {});
  const seen = [];
  const { exitCode, text, commands } = await runMenu(context.runtime, [...PUBLISH_HOME, look(seen), ...QUIT]);
  assert.equal(exitCode, 0);
  assertInOrder(text, ['error PUBLICATION_FAILED: ', 'Nothing was published.']);
  assert.deepEqual([calls, commands], [[], []]);
  assert.match(seen[0].join('\n'), /Orca mode \(error PUBLICATION_FAILED\)/u, 'not shown as "publish a harness first"');
});

test('a project publish names its folder in the question and in every command', async (t) => {
  const context = setup(t);
  const calls = fakeEngine(context, {
    antigravity: { changes: [['update', '.antigravity/hooks.json'], ['update', '.agents/hooks.json']] }
  });
  await installCoordinator(context);
  const { text, commands } = await runMenu(context.runtime, [
    ...PUBLISH_PROJECT, DOWN, DOWN, SPACE, ENTER, ...YES, ...QUIT
  ]);
  const { projectRoot } = context.env;
  const selection = [`--project-root=${projectRoot}`, '--target', 'antigravity'];
  assert.deepEqual(commands, ['--dry-run', '--apply'].map((mode) => shown(`publish ${mode} --scope project`, ...selection)));
  assert.deepEqual(calls, [`dry-run project ${ALL}`, 'dry-run project antigravity', 'apply project antigravity']);
  assertInOrder(text, [
    `This project: ${projectRoot}`, '  replaces your settings file .antigravity/hooks.json',
    '  replaces your settings file .agents/hooks.json', `This publishes antigravity to the project ${projectRoot}.`,
    'Publish 1 harness(es)?'
  ]);
  assert.doesNotMatch(text, /Turn on Orca mode with this publish/u);
  assert.equal(existsSync(context.modeFile), false);
});

test('a project publish is refused in an evcrate checkout', async (t) => {
  const context = setup(t);
  writeText(join(context.env.projectRoot, '.evcrate', 'targets', 'manifest.json'), '{}');
  const calls = fakeEngine(context, {});
  const seen = [];
  // Enter on the disabled row does nothing, so the list stays open for Esc.
  const { commands } = await runMenu(context.runtime, [...PUBLISH_PROJECT, look(seen), ESC, ...QUIT]);
  assert.ok(seen[0].includes(`> - This project: ${context.env.projectRoot} (this is an evcrate checkout)`), seen[0].join('\n'));
  assert.deepEqual([calls, commands], [[], []]);
});

/** The companion extension that a publish of the VS Code harness leaves in the home. The fake engine writes no files. */
function writeCompanion({ env }) {
  const vsixRelativePath = 'evcrate/companion/evcrate-model-bindings-1.0.0.vsix';
  const vsix = 'companion';
  const plugin = join(env.homeRoot, '.evcrate-vscode');
  writeText(join(plugin, vsixRelativePath), vsix);
  writeText(join(plugin, 'evcrate', 'companion', 'package.json'), JSON.stringify({
    schema: 'evcrate-vscode-companion-descriptor-v1', extensionId: 'eigencrate.evcrate-model-bindings',
    version: '1.0.0', buildIdentity: HASH, vsixRelativePath,
    vsixSha256: createHash('sha256').update(vsix).digest('hex'),
    supportedHost: {
      vscodeVersion: '1.140.0', vscodeCommit: '07f806f999227108933c2e30515b26eecc1fda74', copilotChatVersion: '0.68.0',
      apiProposal: 'chatPromptFiles', extensionKind: ['workspace']
    },
    intentSchema: 'evcrate-vscode-agent-intent-v1'
  }));
}

test('both questions about VS Code still come after a publish of that harness', async (t) => {
  const context = setup(t);
  markInstalled(context, ['vscode']);
  writeCompanion(context);
  fakeEngine(context, { vscode: { changes: [['create', '.evcrate-vscode/a']] } });
  const asked = [];
  const editorCalls = [];
  const answers = { isInputTTY: true, isOutputTTY: true, isErrorTTY: true, writeNotice() {}, writeStderr() {} };
  const console = (name) => ({ ...answers, confirm: async () => { asked.push(name); return false; } });
  const { exitCode, text } = await runMenu({
    ...context.runtime, vscodeSettingsConsole: console('settings'), vscodeCompanionConsole: console('companion'),
    vscodeEditorExecutable: '/no-such-editor/code',
    processRunner: {
      async run({ args }) {
        editorCalls.push(args.at(-1));
        return { exitCode: 0, signal: null, stdout: '', stderr: '', termination: 'completed' };
      }
    }
  }, [...PUBLISH_HOME, ENTER, () => assert.deepEqual(asked, []), ...YES, ...QUIT]);
  assert.equal(exitCode, 0);
  assert.deepEqual(asked, ['settings', 'companion'], `${text}${context.printed.join('')}`);
  assert.deepEqual(editorCalls, ['--version', '--show-versions'], 'two answers of no install nothing');
});

test('two chosen harnesses are really published to a temp home, and a second look shows them up to date', async (t) => {
  const context = setup(t);
  const { homeRoot } = context.env;
  const replaced = ['.claude/.evcrate.json', '.claude/settings.json', '.codex/config.toml'];
  const settings = replaced.map((path) => join(homeRoot, path));
  writeText(settings[0], '{"mine":"secret-token"}');
  writeText(settings[1], '{"mine":"secret-token"}');
  writeText(settings[2], 'mine = "secret-token"\n');
  const kept = writeText(join(homeRoot, '.codex', '.evcrate.json'), '{"mine":"secret-token"}');
  writeText(join(homeRoot, '.omp', 'mine.md'), 'mine\n');
  writeText(join(homeRoot, '.pi', 'mine.md'), 'mine\n');
  const others = () => ['.omp', '.pi'].map((folder) => snapshot(join(homeRoot, folder)));
  const before = others();
  const seen = [];
  const atQuestion = (screen) => {
    look(seen)(screen);
    for (const path of settings) assert.match(readText(path), /secret-token/u, 'nothing is replaced before the answer');
  };
  const { exitCode, text, commands } = await runMenu(context.runtime, [
    ...PUBLISH_HOME, look(seen), SPACE, DOWN, SPACE, ENTER, atQuestion, ...YES, ENTER, ENTER, look(seen), ESC, ...QUIT
  ]);
  assert.equal(exitCode, 0);
  for (const target of PERSISTED_TARGETS) {
    assert.match(row(seen[0], target), new RegExp(`^[> ] \\[[ -]\\] ${target}: not installed, `, 'u'));
  }
  const [question, settingsPattern] = [seen[1].join('\n'), /replaces your settings file (\S+)/gu];
  assert.deepEqual([...question.matchAll(settingsPattern)].map((match) => match[1]).sort(), replaced);
  assertInOrder(question, ['  replaces your settings file .codex/config.toml', 'Publish 2 harness(es)?']);
  assert.deepEqual(applied(commands), [shown('publish --apply --scope home --target claude --target codex')]);
  for (const target of ['claude', 'codex']) {
    assert.equal(row(seen[2], target).slice(2), `[ ] ${target}: installed, up to date`);
  }
  assert.ok(seen[2].includes('Every installed harness is up to date.'));
  assert.ok(seen[2].includes('To turn on Orca mode without a publish, choose Orca mode in the Targets menu.'));
  assert.deepEqual(others(), before);
  for (const folder of ['.copilot', '.evcrate-vscode', '.gemini']) {
    assert.equal(existsSync(join(homeRoot, folder)), false, folder);
  }
  for (const path of settings) assert.doesNotMatch(readText(path), /secret-token/u);
  assert.equal(readText(kept), '{"mine":"secret-token"}', 'the home publish keeps the .evcrate.json of Codex');
  assert.doesNotMatch(text, /secret-token/u);
});

test('a real project publish of codex names and replaces an .evcrate.json that was there before', async (t) => {
  const context = setup(t);
  const settings = writeText(join(context.env.projectRoot, '.codex', '.evcrate.json'), '{"mine":"secret-token"}');
  const seen = [];
  const atQuestion = (screen) => {
    look(seen)(screen);
    assert.match(readText(settings), /secret-token/u, 'nothing is replaced before the answer');
  };
  const { exitCode, commands } = await runMenu(context.runtime, [
    ...PUBLISH_PROJECT, DOWN, SPACE, ENTER, atQuestion, ...YES, ...QUIT
  ]);
  assert.equal(exitCode, 0);
  assertInOrder(seen[0].join('\n'), ['  replaces your settings file .codex/.evcrate.json', 'Publish 1 harness(es)?']);
  assert.deepEqual(applied(commands), [
    shown('publish --apply --scope project', `--project-root=${context.env.projectRoot}`, '--target', 'codex')
  ]);
  const source = readText(join(packageRoot, '.evcrate', 'source', '.claude', '.evcrate.json'));
  assert.deepEqual(JSON.parse(readText(settings)), JSON.parse(source));
});

// --- the area and recovery ---

test('on Linux and Windows Publish and Recover are enabled, and Orca mode waits only for a harness', async (t) => {
  for (const platform of ['linux', 'win32']) {
    const seen = [];
    await runMenu({ ...setup(t).runtime, platform }, [...TARGETS, look(seen), ...QUIT]);
    assert.deepEqual(
      seen[0].slice(-5, -1), ['Targets', '> Publish', '  Recover', '  - Orca mode (publish a harness first)'], platform
    );
  }
});

test('on macOS every entry is disabled with the reason, and Bots still works', async (t) => {
  const context = setup(t);
  const seen = [];
  const { exitCode, text, commands } = await runMenu({ ...context.runtime, platform: 'darwin' }, [
    ...TARGETS, ENTER, DOWN, ENTER, DOWN, ENTER, look(seen), ESC, ENTER, ENTER, ...QUIT
  ]);
  assert.equal(exitCode, 0);
  assert.deepEqual(seen[0].slice(-5, -1), ['Targets', '  - Publish (supported on Linux and Windows only)',
    '  - Recover (supported on Linux and Windows only)', '> - Orca mode (supported on Linux and Windows only)']);
  assert.deepEqual(commands, [shown('bots status --all')]);
  assert.match(text, /No bots found\./u);
});

test('Recover asks first, for the home and for the project', async (t) => {
  const context = setup(t);
  const calls = fakeEngine(context, {});
  const refused = await runMenu(context.runtime, [...RECOVER, ENTER, ...NO, ...QUIT]);
  assert.deepEqual([refused.commands, calls], [[], []]);
  assertInOrder(refused.text, [
    'This cleans up an interrupted publish to your home and records files evcrate finished writing.',
    'Files you changed since then stay as they are, and no rollback copies are created.',
    'Run Publish again afterward to finish updating the remaining files.',
    'Stop all agent processes', 'Clean up now?', 'Nothing was changed.'
  ]);

  const home = await runMenu(context.runtime, [...RECOVER, ENTER, ...YES, ...QUIT]);
  assert.deepEqual(home.commands, [shown('recover --scope home')]);
  const project = await runMenu(context.runtime, [...RECOVER, DOWN, ENTER, ...YES, ...QUIT]);
  assert.deepEqual(project.commands, [shown('recover --scope project', `--project-root=${context.env.projectRoot}`)]);
  assertInOrder(project.text, [`the project ${context.env.projectRoot}`, 'Clean up now?']);
  assert.deepEqual(calls, ['recover home', 'recover project']);
});

test('Esc and Ctrl-C on the Recover question change nothing', async (t) => {
  const context = setup(t);
  const calls = fakeEngine(context, {});
  const back = await runMenu(context.runtime, [...RECOVER, ENTER, ESC, ...QUIT]);
  assert.equal(back.exitCode, 0);
  assertInOrder(back.text, ['Clean up now?', 'Nothing was changed.']);
  const stopped = await runMenu(context.runtime, [...RECOVER, ENTER, CTRL_C]);
  assert.equal(stopped.exitCode, 130);
  assert.match(stopped.text, /Clean up now\?/u);
  assert.deepEqual([back.commands, stopped.commands, calls], [[], [], []]);
});

test('an interrupted publish leads to Recover, which has its own question', async (t) => {
  const context = setup(t);
  const calls = fakeEngine(context, {});
  const state = publicationStateRoot(context.env.homeRoot);
  mkdirSync(state, { recursive: true, mode: 0o700 });
  writeFileSync(join(state, 'publication-journal.json'), '{', { mode: 0o600 });
  const refused = await runMenu(context.runtime, [...PUBLISH_HOME, ...NO, ...QUIT]);
  assertInOrder(refused.text, [
    'error RECOVERY_FAILED: ', 'An earlier publish left legacy or corrupt state. Clean it up before you publish again.',
    'Clean up now?', 'Nothing was changed.'
  ]);
  assert.deepEqual([refused.commands, calls], [[], []]);
  const accepted = await runMenu(context.runtime, [...PUBLISH_HOME, ...YES, ...QUIT]);
  assert.deepEqual([accepted.commands, calls], [[shown('recover --scope home')], ['recover home']]);
});

test('a publish that is interrupted while the menu checks the harnesses also leads to Recover', async (t) => {
  const context = setup(t);
  const calls = fakeEngine(context, { claude: { error: 'RECOVERY_FAILED' } });
  const { commands } = await runMenu(context.runtime, [...PUBLISH_HOME, ...YES, ...QUIT]);
  assert.deepEqual([commands, calls], [[shown('recover --scope home')], [`dry-run home ${ALL}`, 'recover home']]);
});

// --- Orca mode ---

test('with a Coordinator and no mode file a home publish can turn on Orca mode, for the ticked harnesses only', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  await installCoordinator(context);
  const calls = fakeEngine(context, {
    claude: { changes: [['create', '.claude/a']] }, codex: { changes: [['create', '.codex/a']] }
  });
  const declined = await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, ...NO, ...YES, ...QUIT]);
  assert.match(declined.text, /Turn on Orca mode with this publish\?\r\n\[y\/N\] /u);
  assert.deepEqual(applied(declined.commands), [shown('publish --apply --scope home --target claude')]);
  assert.equal(existsSync(context.modeFile), false);

  calls.length = 0;
  const { text, commands } = await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, ...YES, ...YES, ...QUIT]);
  assert.deepEqual(commands, [
    shown('publish --dry-run --scope home --target claude'),
    shown('publish --apply --scope home --target claude --orchestration-mode orca')
  ]);
  assert.deepEqual(calls, [`dry-run home ${ALL}`, 'dry-run home claude', 'apply home claude']);
  assert.equal(JSON.parse(readText(context.modeFile)).mode, 'orca');
  assert.ok(text.includes(`Orca mode still needs workers.roles: set it in ${context.modeFile}.`));

  const again = await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, ...NO, ...QUIT]);
  assert.doesNotMatch(again.text, /Turn on Orca mode with this publish/u, 'not asked once the file exists');
});

test('Esc and Ctrl-C on the Orca mode question of a publish publish nothing', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  await installCoordinator(context);
  const calls = fakeEngine(context, { claude: { changes: [['create', '.claude/a']] } });
  for (const [keys, expected] of [[[ESC, ...QUIT], 0], [[CTRL_C], 130]]) {
    calls.length = 0;
    const { exitCode, text, commands } = await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, ...keys]);
    assert.equal(exitCode, expected);
    assert.match(text, /Turn on Orca mode with this publish\?/u);
    assert.doesNotMatch(text, /Publish 1 harness/u);
    assert.deepEqual(commands, [shown('publish --dry-run --scope home --target claude')]);
    assert.deepEqual(calls, [`dry-run home ${ALL}`, 'dry-run home claude']);
    assert.equal(existsSync(context.modeFile), false);
  }
});

test('without a Coordinator a home publish does not ask about Orca mode', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  fakeEngine(context, { claude: { changes: [['create', '.claude/a']] } });
  const { text, commands } = await runMenu(context.runtime, [...PUBLISH_HOME, ENTER, ...YES, ...QUIT]);
  assert.doesNotMatch(text, /Turn on Orca mode/u);
  assert.deepEqual(applied(commands), [shown('publish --apply --scope home --target claude')]);
});

test('the Orca mode entry creates the mode file after a Yes and publishes nothing', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  const calls = fakeEngine(context, {});
  const declined = await runMenu(context.runtime, [...ORCA_MODE, ...NO, ...QUIT]);
  assertInOrder(declined.text, [`This creates ${context.modeFile}.`, 'Turn on Orca mode?\r\n[y/N] ', 'Nothing was changed.']);
  assert.deepEqual(declined.commands, []);
  assert.equal(existsSync(context.modeFile), false);

  const seen = [];
  const { exitCode, text, commands } = await runMenu(context.runtime, [...ORCA_MODE, ...YES, look(seen), ...QUIT]);
  assert.equal(exitCode, 0);
  assert.deepEqual([commands, calls], [[shown('orchestration set --orchestration-mode orca')], []]);
  assert.equal(JSON.parse(readText(context.modeFile)).mode, 'orca');
  assert.ok(text.includes(`Orca mode still needs workers.roles: set it in ${context.modeFile}.`));
  assert.ok(seen[0].includes(`  - Orca mode (already set, edit ${context.modeFile} to change it)`), seen[0].join('\n'));
});

test('Esc and Ctrl-C on the question of the Orca mode entry create no file', async (t) => {
  const context = setup(t);
  markInstalled(context, ['claude']);
  for (const [keys, expected] of [[[ESC, ...QUIT], 0], [[CTRL_C], 130]]) {
    const { exitCode, text, commands } = await runMenu(context.runtime, [...ORCA_MODE, ...keys]);
    assert.equal(exitCode, expected);
    assert.match(text, /Turn on Orca mode\?/u);
    assert.deepEqual(commands, []);
    assert.equal(existsSync(context.modeFile), false);
  }
});

test('the Orca mode entry is disabled while no harness is installed', async (t) => {
  const context = setup(t);
  const seen = [];
  const { commands } = await runMenu(context.runtime, [...ORCA_MODE, look(seen), ...QUIT]);
  assert.ok(seen[0].includes('> - Orca mode (publish a harness first)'), seen[0].join('\n'));
  assert.deepEqual(commands, []);
  assert.equal(existsSync(context.modeFile), false);
});

test('a mode file in a linked .evcrate folder counts as already set', async (t) => {
  const context = setup(t);
  const target = join(context.env.root, 'linked');
  writeText(join(target, 'orchestration.json'), '{}');
  // Windows creates a junction without extra rights; other systems ignore the type.
  symlinkSync(target, join(context.env.homeRoot, '.evcrate'), 'junction');
  const seen = [];
  await runMenu(context.runtime, [...TARGETS, look(seen), ...QUIT]);
  assert.ok(seen[0].includes(`  - Orca mode (already set, edit ${context.modeFile} to change it)`), seen[0].join('\n'));
});

/** Ways in which the folder of the mode file cannot be used. */
const UNUSABLE = {
  'is a file': (folder) => writeFileSync(folder, 'mine'),
  // The root user can read every folder.
  ...(process.getuid?.() === 0 ? {} : { 'cannot be read': (folder) => mkdirSync(folder, { mode: 0o000 }) })
};

const skipUnusable = (problem) => (problem === 'cannot be read' && process.platform === 'win32'
  ? 'Windows has no mode 000, so the folder stays readable' : false);

/** Runs the menu, then makes the folder usable again: the temp home cannot be removed before that. */
async function runWithUnusable(folder, runtime, keys) {
  try { return await runMenu(runtime, keys); } finally { chmodSync(folder, 0o700); }
}

for (const [problem, makeUnusable] of Object.entries(UNUSABLE)) {
  const options = { skip: skipUnusable(problem) };
  test(`when .evcrate ${problem}, the Orca mode entry shows an error and a project publish still works`, options, async (t) => {
    const context = setup(t);
    const folder = join(context.env.homeRoot, '.evcrate');
    makeUnusable(folder);
    fakeEngine(context, { claude: { changes: [['create', '.claude/a']] } });
    const seen = [];
    const { exitCode, commands } = await runWithUnusable(folder, context.runtime, [
      ...TARGETS, look(seen), ENTER, DOWN, ENTER, SPACE, ENTER, ...YES, ...QUIT
    ]);
    assert.equal(exitCode, 0);
    assert.ok(seen[0].includes('  - Orca mode (error PATH_UNSAFE)'), seen[0].join('\n'));
    assert.deepEqual(applied(commands), [
      shown('publish --apply --scope project', `--project-root=${context.env.projectRoot}`, '--target', 'claude')
    ]);
  });

  test(`when .evcrate ${problem} by the time of the Orca mode question, a home publish goes on without it`, options, async (t) => {
    const context = setup(t);
    markInstalled(context, ['claude']);
    await installCoordinator(context);
    fakeEngine(context, { claude: { changes: [['create', '.claude/a']] } });
    const folder = join(context.env.homeRoot, '.evcrate');
    const breakFolder = () => {
      rmSync(folder, { recursive: true });
      makeUnusable(folder);
    };
    const { exitCode, text, commands } = await runWithUnusable(folder, context.runtime, [
      ...PUBLISH_HOME, breakFolder, ENTER, ...YES, ...QUIT
    ]);
    assert.equal(exitCode, 0);
    assert.doesNotMatch(text, /Turn on Orca mode with this publish/u);
    assert.deepEqual(applied(commands), [shown('publish --apply --scope home --target claude')]);
  });
}
