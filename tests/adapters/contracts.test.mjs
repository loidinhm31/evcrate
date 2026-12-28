import assert from 'node:assert/strict';
import {
  createProjectionBuildContext,
  createResourceGraph,
  createStagedRoot,
  getProjectionAdapter,
  hashBytes,
  loadTargetManifestRegistry,
  PROJECTION_QUALIFICATION_ORDER,
  writeProjectionFile,
} from '../../dist/index.js';
import { projectionExpectations, registerProjectionExpectation } from '../../dist/adapters/types.js';
import { vscodeAdapter } from '../../dist/adapters/vscode/index.js';
import { replaceKnownNames } from '../../dist/adapters/copilot/prompts.js';
import { translateHarnessReferences } from '../../dist/adapters/omp/commands.js';
import { renderHarness } from '../../dist/adapters/copilot/text.js';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cpSync,
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { after, afterEach, before, test } from 'node:test';

const repository = process.cwd();
const python = process.env.EVCRATE_TEST_PYTHON || 'python3';
const registry = loadTargetManifestRegistry(join(repository, '.evcrate/targets/manifest.json'));
const canonicalRoot = join(repository, '.evcrate/source/.claude');
const fixtureRoot = mkdtempSync(join(process.platform === 'win32' ? tmpdir() : '/tmp', 'evcrate-adapter-contracts-'));
const runtimeHome = join(fixtureRoot, 'home');
const runtimeTemp = join(fixtureRoot, 'tmp');
const stages = [];
const temporaryRoots = [];
const materializedTargets = new Map();

function code(expected) {
  return (error) => error?.code === expected;
}
function temporaryDirectory() {
  const root = mkdtempSync(join(fixtureRoot, 'temporary-'));
  temporaryRoots.push(root);
  return root;
}
function materialize(target) {
  const cached = materializedTargets.get(target);
  if (cached) return cached;
  const stage = createStagedRoot(fixtureRoot, `.projection-${target}-`);
  stages.push(stage);
  const context = createProjectionBuildContext(registry.targets.get(target), canonicalRoot, stage);
  const adapter = getProjectionAdapter(target);
  adapter.build(context);
  const validation = adapter.validate(context);
  assert.equal(validation.valid, true, `${target}: ${JSON.stringify(validation.diagnostics)}`);
  assert.equal(validation.diagnostics.length, 0);
  const result = { stage, context };
  materializedTargets.set(target, result);
  return result;
}
function freshProjection(target) {
  const source = materialize(target);
  const stage = createStagedRoot(fixtureRoot, `.mutation-${target}-`);
  stages.push(stage);
  const context = createProjectionBuildContext(registry.targets.get(target), canonicalRoot, stage);
  for (const name of readdirSync(source.stage.path)) {
    cpSync(join(source.stage.path, name), join(stage.path, name), { recursive: true });
  }
  for (const expectation of projectionExpectations(source.context)) {
    registerProjectionExpectation(context, expectation);
  }
  return { stage, context, adapter: getProjectionAdapter(target) };
}
function filesUnder(root, prefix = '') {
  const entries = readdirSync(join(root, prefix), { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name));
  const result = [];
  for (const entry of entries) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) result.push(...filesUnder(root, path));
    else if (entry.isFile()) result.push(path);
  }
  return result;
}
function invokeRuntime(args, cwd, env, input = '{}') {
  const result = spawnSync(process.execPath, args, {
    cwd, env: { ...process.env, HOME: runtimeHome, USERPROFILE: runtimeHome, TMPDIR: runtimeTemp, TMP: runtimeTemp, TEMP: runtimeTemp, ...env },
    input, encoding: 'utf8'
  });
  assert.equal(result.status, 0, `${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}
function installProjections(destination) {
  for (const target of PROJECTION_QUALIFICATION_ORDER) {
    const source = materialize(target).stage.path;
    for (const name of readdirSync(source)) {
      cpSync(join(source, name), join(destination, name), { recursive: true });
    }
  }
}
function installedProjectionRoot() {
  const stage = createStagedRoot(fixtureRoot, '.installed-');
  stages.push(stage);
  installProjections(stage.path);
  symlinkSync(join(repository, 'node_modules'), join(stage.path, 'node_modules'), 'dir');
  return stage.path;
}


before(() => {
  mkdirSync(runtimeHome);
  mkdirSync(runtimeTemp);
  for (const target of PROJECTION_QUALIFICATION_ORDER) materialize(target);
});
after(() => {
  for (const stage of stages.splice(0)) stage.cleanup();
  rmSync(fixtureRoot, { recursive: true, force: true });
});
afterEach(() => {
  for (const root of temporaryRoots.splice(0)) rmSync(root, { recursive: true, force: true });
});
test('brainstormer model projects through each target contract', () => {
  const claude = materialize('claude').stage.path;
  assert.match(readFileSync(join(claude, '.claude/agents/evc-brainstormer.md'), 'utf8'), /^model: opus$/mu);

  const codex = materialize('codex').stage.path;
  const codexAgent = readFileSync(join(codex, '.codex/agents/evc-brainstormer.toml'), 'utf8');
  assert.match(codexAgent, /^model = "gpt-5\.6-sol"$/mu);
  assert.match(codexAgent, /^model_reasoning_effort = "high"$/mu);

  const omp = materialize('omp').stage.path;
  assert.match(readFileSync(join(omp, '.omp/agents/evc-brainstormer.md'), 'utf8'), /^model: "@slow"$/mu);

  const pi = materialize('pi').stage.path;
  const piRoles = JSON.parse(readFileSync(join(pi, '.pi/agent/evcrate/model-roles.json'), 'utf8'));
  assert.deepEqual(piRoles.agents['evc-brainstormer'], { role: 'strong', source: 'canonical-agent-frontmatter' });

  const copilot = materialize('copilot').stage.path;
  const copilotAudit = JSON.parse(readFileSync(join(copilot, '.copilot/evcrate/agent-tool-audit.json'), 'utf8'));
  assert.deepEqual(copilotAudit.agents['evc-brainstormer'].model, {
    source: 'opus',
    target: null,
    reason: 'Copilot inherits the active model',
  });
  assert.equal(copilotAudit.agents['evc-brainstormer'].droppedFields.includes('model'), true);
  assert.doesNotMatch(readFileSync(join(copilot, '.copilot/agents/evc-brainstormer.agent.md'), 'utf8'), /^model\s*:/mu);

  const antigravity = materialize('antigravity').stage.path;
  assert.throws(() => lstatSync(join(antigravity, '.antigravity/agents/brainstormer.md')), { code: 'ENOENT' });
  assert.match(readFileSync(join(antigravity, '.antigravity/agents/evc-brainstormer.md'), 'utf8'), /^model: pro$/mu);
});

test('Copilot relative skill handoffs resolve across package and reference nesting', () => {
  const skills = { review: 'evc-review' };
  const root = temporaryDirectory();
  for (const [document, link] of [
    ['fix/SKILL.md', '../review/SKILL.md'],
    ['fix/references/procedure.md', '../../review/SKILL.md'],
  ]) {
    const rendered = replaceKnownNames(`[Review](${link}#decision)`, skills);
    const destination = rendered.match(/\]\(([^#)]+)#decision\)/u)?.[1];
    assert.equal(resolve(dirname(join(root, document)), destination), join(root, 'evc-review/SKILL.md'));
  }
  const unrelated = '[Remote](https://example.test/review/SKILL.md) [Local](references/review/SKILL.md)';
  assert.equal(replaceKnownNames(unrelated, skills), unrelated);
});



test('target-specific managed settings and command maps stay independent', () => {
  const pi = materialize('pi').stage.path;
  const piSettings = JSON.parse(readFileSync(join(pi, '.pi/agent/evcrate/managed-settings.json'), 'utf8'));
  assert.deepEqual(Object.keys(piSettings).sort(), ['packages', 'schema']);
  assert.deepEqual(piSettings.packages, [
    'npm:pi-subagents@0.44.0',
    'npm:@juicesharp/rpiv-ask-user-question@2.4.0',
    'npm:@juicesharp/rpiv-todo@2.4.0',
  ]);
  const omp = materialize('omp').stage.path;
  const commandMap = JSON.parse(readFileSync(join(omp, '.omp/evcrate/command-name-map.json'), 'utf8'));
  assert.equal(commandMap.schema, 'evcrate-omp-command-map-v1');
  assert.ok(commandMap.commands.length > 0);
  assert.ok(commandMap.commands.every(({ source, sourceName, target, targetName }) => source === target && target === `${targetName}.md` && /^evc-cmd-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u.test(target) && !sourceName.includes(':')));
  const copilot = materialize('copilot').stage.path;
  const managed = JSON.parse(readFileSync(join(copilot, '.copilot/evcrate/managed-settings.json'), 'utf8'));
  assert.deepEqual(Object.keys(managed).sort(), ['effortLevel', 'includeCoAuthoredBy', 'statusLine']);
  assert.equal(managed.includeCoAuthoredBy, false);
  assert.equal(managed.effortLevel, 'high');
});

test('Codex and Antigravity project flat evc command and agent identities', () => {
  const commandName = 'evc-cmd-code-x-auto';
  const codex = materialize('codex').stage.path;
  const codexSkill = readFileSync(join(codex, `.agents/skills/${commandName}/SKILL.md`), 'utf8');
  assert.match(codexSkill, new RegExp(`^name: "${commandName}"$`, 'mu'));
  assert.match(codexSkill, new RegExp(`^Command Path: \\$${commandName}$`, 'mu'));
  assert.match(codexSkill, /\$evc-cmd-/u);
  assert.doesNotMatch(codexSkill, /cmd_\*/u);

  const antigravity = materialize('antigravity').stage.path;
  const antigravitySkill = readFileSync(join(antigravity, `.antigravity/skills/${commandName}/SKILL.md`), 'utf8');
  assert.match(antigravitySkill, new RegExp(`^name: ${commandName}$`, 'mu'));
  assert.match(antigravitySkill, new RegExp(`^Command Path: /${commandName}$`, 'mu'));
  const commandNames = readdirSync(join(canonicalRoot, 'commands'))
    .filter((name) => name.endsWith('.md'))
    .map((name) => name.slice(0, -3));
  for (const [skillRoot, quoted] of ([
    [join(codex, '.agents/skills'), true],
    [join(antigravity, '.antigravity/skills'), false],
  ])) {
    for (const name of commandNames) {
      const projected = readFileSync(join(skillRoot, name, 'SKILL.md'), 'utf8');
      assert.match(projected, new RegExp(`^name: ${quoted ? '"' : ''}${name}${quoted ? '"' : ''}$`, 'mu'));
    }
  }
  const agentNames = readdirSync(join(canonicalRoot, 'agents'))
    .filter((name) => name.endsWith('.md'))
    .map((name) => name.slice(0, -3));
  for (const name of agentNames) {
    const projectedAgent = readFileSync(join(antigravity, `.antigravity/agents/${name}.md`), 'utf8');
    assert.match(projectedAgent, new RegExp(`^name: ${name}$`, 'mu'));
    assert.match(projectedAgent.split('---')[1], /^model: (?:pro|flash|inherit)$/mu);
    assert.match(projectedAgent.split('---')[1], /^tools:\n(?:  - [a-z_]+\n)+/mu);
  }

  const codexScout = readFileSync(join(codex, '.codex/agents/evc-scout-external.toml'), 'utf8');
  assert.match(codexScout, /agy -p \\"\[prompt\]\\" --model gemini-3\.7-flash-high/u);
});

test('Antigravity command path derives only from the source filename', () => {
  const sourceContainer = temporaryDirectory();
  const sourceRoot = join(sourceContainer, '.claude');
  cpSync(canonicalRoot, sourceRoot, { recursive: true, dereference: true });
  const commandPath = join(sourceRoot, 'commands/evc-cmd-code-x-auto.md');
  writeFileSync(commandPath, readFileSync(commandPath, 'utf8').replace('---\n', '---\nname: /wrong-command\n'));
  const stage = createStagedRoot(fixtureRoot, '.antigravity-command-path-');
  stages.push(stage);
  const context = createProjectionBuildContext(registry.targets.get('antigravity'), sourceRoot, stage);
  getProjectionAdapter('antigravity').build(context);
  const projected = readFileSync(join(stage.path, '.antigravity/skills/evc-cmd-code-x-auto/SKILL.md'), 'utf8');
  assert.match(projected, /^Command Path: \/evc-cmd-code-x-auto$/mu);
});

test('Antigravity rejects conflicting canonical agent names before emission', () => {
  const sourceContainer = temporaryDirectory();
  const sourceRoot = join(sourceContainer, '.claude');
  cpSync(canonicalRoot, sourceRoot, { recursive: true, dereference: true });
  const agentPath = join(sourceRoot, 'agents/evc-planner.md');
  writeFileSync(agentPath, readFileSync(agentPath, 'utf8').replace(/^name: evc-planner$/mu, 'name: evc-other'));
  const stage = createStagedRoot(fixtureRoot, '.antigravity-agent-name-');
  stages.push(stage);
  const context = createProjectionBuildContext(registry.targets.get('antigravity'), sourceRoot, stage);
  assert.throws(() => getProjectionAdapter('antigravity').build(context), code('VALIDATION_INVALID'));
});


test('resource graph snapshots dist assets and rejects unsafe source entries', () => {
  const graph = createResourceGraph(canonicalRoot);
  assert.ok(graph.files.some(({ path }) => path === 'skills/mcp-management/scripts/dist/cli.js'));
  assert.equal(Object.isFrozen(graph), true);
  assert.equal(Object.isFrozen(graph.files), true);
  assert.equal(Object.isFrozen(graph.files[0]), true);
  assert.equal(graph.files.find(({ path }) => path === 'skills/mcp-management/scripts/dist/cli.js').hash.length, 64);
  const root = temporaryDirectory();
  writeFileSync(join(root, 'safe.txt'), 'safe');
  symlinkSync(join(root, 'safe.txt'), join(root, 'unsafe.txt'));
  assert.throws(() => createResourceGraph(root), code('PATH_UNSAFE'));
});
test('registered adapters reject mutated resource graph byte buffers', () => {
  const stage = createStagedRoot(fixtureRoot, '.graph-mutation-');
  stages.push(stage);
  const context = createProjectionBuildContext(registry.targets.get('claude'), canonicalRoot, stage);
  const file = context.resources.files.find(({ bytes }) => bytes.byteLength > 0);
  const original = file.bytes[0];
  file.bytes[0] ^= 0xff;
  assert.throws(() => getProjectionAdapter('claude').build(context), code('PATH_UNSAFE'));
  file.bytes[0] = original;
});

test('projection writes reject traversal and preserve graph bytes', () => {
  const { context } = freshProjection('claude');
  assert.throws(() => writeProjectionFile(context, '../outside', new TextEncoder().encode('escape')), code('PATH_UNSAFE'));
  assert.throws(() => writeProjectionFile(context, 'manual/file.txt', new TextEncoder().encode('escape')), code('PATH_UNSAFE'));
  const expected = new TextEncoder().encode('stable');
  assert.equal(hashBytes(expected).length, 64);
  assert.throws(() => lstatSync(join(context.stage.path, 'outside')), { code: 'ENOENT' });
  assert.throws(() => lstatSync(join(context.stage.path, 'manual')), { code: 'ENOENT' });
  writeProjectionFile(context, '.claude/manual/file.txt', expected);
  assert.deepEqual([...readFileSync(join(context.stage.path, '.claude/manual/file.txt'))], [...expected]);
});

test('validators reject missing, extra, modified, symlink, and special outputs while accepting mode changes', () => {
  const missing = freshProjection('antigravity');
  rmSync(join(missing.stage.path, '.agents/rules/evcrate-antigravity.md'));
  assert.equal(missing.adapter.validate(missing.context).diagnostics.some(({ code }) => code === 'missing'), true);

  const extra = freshProjection('codex');
  writeFileSync(join(extra.stage.path, '.codex/unexpected-output'), 'unexpected');
  assert.equal(extra.adapter.validate(extra.context).diagnostics.some(({ code }) => code === 'unexpected'), true);

  const modified = freshProjection('antigravity');
  const modifiedPath = join(modified.stage.path, '.antigravity/hooks.json');
  const changed = Uint8Array.from(readFileSync(modifiedPath));
  changed[0] ^= 0xff;
  writeFileSync(modifiedPath, changed);
  assert.equal(modified.adapter.validate(modified.context).diagnostics.some(({ code }) => code === 'hash-mismatch'), true);

  const wrongMode = freshProjection('omp');
  const modePath = join(wrongMode.stage.path, '.omp/evcrate/commands/evc-cmd-code.md');
  const initialMode = lstatSync(modePath).mode & 0o777;
  chmodSync(modePath, initialMode ^ 0o100);
  assert.equal(wrongMode.adapter.validate(wrongMode.context).valid, true);

  const wrongDirectoryMode = freshProjection('codex');
  const directoryModePath = join(wrongDirectoryMode.stage.path, '.agents/skills');
  chmodSync(directoryModePath, 0o700);
  assert.equal(wrongDirectoryMode.adapter.validate(wrongDirectoryMode.context).valid, true);

  const claudeDirectoryMode = freshProjection('claude');
  chmodSync(join(claudeDirectoryMode.stage.path, '.claude'), 0o700);
  assert.equal(claudeDirectoryMode.adapter.validate(claudeDirectoryMode.context).valid, true);
  const symlink = freshProjection('pi');
  const outside = temporaryDirectory();
  const outsidePath = join(outside, 'payload');
  const symlinkPath = join(symlink.stage.path, '.pi/agent/evcrate/commands/evc-cmd-code.md');
  writeFileSync(outsidePath, 'outside');
  rmSync(symlinkPath);
  symlinkSync(outsidePath, symlinkPath);
  assert.equal(symlink.adapter.validate(symlink.context).diagnostics.some(({ code }) => code === 'unsafe'), true);

  if (process.platform !== 'win32') {
    const special = freshProjection('copilot');
    const specialPath = join(special.stage.path, '.copilot/special-output');
    execFileSync('mkfifo', [specialPath]);
    assert.equal(special.adapter.validate(special.context).diagnostics.some(({ code }) => code === 'unsafe'), true);
  }
});

test('installed runtime entrypoints resolve children from their own roots and keep workspace context', () => {
  const container = temporaryDirectory();
  const installed = installedProjectionRoot();
  const workspace = join(container, 'workspace with spaces');
  mkdirSync(workspace, { recursive: true });
  mkdirSync(join(container, '.codex'), { recursive: true });

  const claude = invokeRuntime(
    [join(installed, '.claude/hooks/session-init.cjs')],
    workspace, { CLAUDE_PROJECT_DIR: workspace }
  );
  assert.equal(claude.includes('EVCREATE_HOOK_UNAVAILABLE'), false);

  const codex = JSON.parse(invokeRuntime(
    [join(installed, '.codex/hooks/session-start.cjs')],
    workspace, { CODEX_PROJECT_DIR: workspace }
  ));
  assert.equal(codex.hookSpecificOutput?.hookEventName, 'SessionStart');

  const invocation = JSON.parse(invokeRuntime(
    [join(installed, '.antigravity/hooks/pre-invocation.cjs')],
    workspace, { AGY_PROJECT_DIR: workspace },
    JSON.stringify({
      conversationId: 'installed-context-session',
      workspacePaths: [workspace],
      transcriptPath: join(container, 'transcript.jsonl'),
      invocationNum: 0,
      initialNumSteps: 0,
    })
  ));
  assert.ok(invocation.injectSteps.length > 0);
  assert.ok(invocation.injectSteps.every(({ ephemeralMessage }) => typeof ephemeralMessage === 'string' && ephemeralMessage.length > 0));

  const antigravity = JSON.parse(invokeRuntime(
    [join(installed, '.antigravity/hooks/scout-block.cjs')],
    workspace, { AGY_PROJECT_DIR: workspace },
    JSON.stringify({ conversationId: 'installed-policy-session', workspacePaths: [workspace], toolCall: { name: 'run_command', args: { CommandLine: 'echo safe' } } })
  ));
  assert.equal(antigravity.decision, 'allow');

  const ompProgram = [
    `import { runCanonicalHook } from ${JSON.stringify(`file://${join(installed, '.omp/evcrate/omp-hook-runtime.ts')}`)};`,
    `const result = await runCanonicalHook('session-init.cjs', {}, { cwd: ${JSON.stringify(workspace)} });`,
    'process.exitCode = result.code;'
  ].join('\n');
  invokeRuntime(
    ['--experimental-strip-types', '--input-type=module', '--eval', ompProgram],
    workspace, {}
  );


  const piProgram = [
    `import extension from ${JSON.stringify(`file://${join(installed, '.pi/agent/extensions/evcrate/index.js')}`)};`,
    'const handlers = new Map();',
    'const pi = { on(name, handler) { handlers.set(name, handler); }, registerCommand() {}, registerTool() {}, getActiveTools() { return []; }, getAllTools() { return []; }, setActiveTools() {}, events: { on() {} } };',
    'const result = await extension(pi);',
    'process.stdout.write(JSON.stringify({ agentRoot: result.agentRoot, resourceRoot: result.resourceRoot }));'
  ].join('\n');
  const pi = JSON.parse(invokeRuntime(
    ['--input-type=module', '--eval', piProgram],
    workspace, { PI_CODING_AGENT_DIR: join(installed, '.pi/agent') }
  ));
  assert.equal(pi.agentRoot, join(installed, '.pi/agent'));
  assert.equal(pi.resourceRoot, join(installed, '.pi/agent/evcrate'));
});

test('installed runtime entrypoints resolve workspace and HOME precedence in all seven projections', () => {
  const workspace = temporaryDirectory();
  const foreignCwd = temporaryDirectory();
  const userHome = temporaryDirectory();
  const homeDefault = join(userHome, '.evcrate', 'orchestration.json');
  mkdirSync(dirname(homeDefault));
  writeFileSync(homeDefault, '{"mode":"orca"}');
  const env = { HOME: userHome, USERPROFILE: userHome };
  const switchPath = join(workspace, '.evcrate', 'orchestration.json');
  mkdirSync(dirname(switchPath));
  writeFileSync(switchPath, '{"mode":"native"}');
  const vscode = createStagedRoot(fixtureRoot, '.orchestration-vscode-');
  stages.push(vscode);
  vscodeAdapter.build(createProjectionBuildContext(registry.targets.get('vscode'), canonicalRoot, vscode));
  const roots = {
    antigravity: '.antigravity', claude: '.claude', codex: '.codex',
    copilot: '.copilot/evcrate', omp: '.omp/evcrate', pi: '.pi/agent/evcrate',
    vscode: '.evcrate-vscode/evcrate',
  };
  for (const [target, root] of Object.entries(roots)) {
    const stage = target === 'vscode' ? vscode : materialize(target).stage;
    const resourceRoot = join(stage.path, root);
    const selector = join(resourceRoot, 'scripts', 'orchestration-mode.cjs');
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace], foreignCwd, env)), { ok: true, mode: 'native' }, target);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', foreignCwd], workspace, env)), { ok: true, mode: 'orca' }, target);
    const workerConfig = JSON.stringify({
      mode: 'orca',
      workers: {
        default: { harness: 'omp', model: '@worker' },
        classes: { coding: { harness: 'codex', model: 'provider/model' }, heavy: { harness: 'claude' } },
        roles: { 'evc-scout': { harness: 'agy' } }
      }
    });
    writeFileSync(switchPath, workerConfig);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace], foreignCwd, env)), { ok: true, mode: 'orca' }, target);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace, '--role', 'evc-scout'], foreignCwd, env)),
      { ok: true, mode: 'orca', worker: { harness: 'antigravity' }, source: 'role' }, target);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace, '--role', 'evc-planner'], foreignCwd, env)),
      { ok: true, mode: 'orca', worker: { harness: 'omp', model: '@worker' }, source: 'default' }, target);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace, '--role', 'evc-planner', '--work-class', 'coding'], foreignCwd, env)),
      { ok: true, mode: 'orca', worker: { harness: 'codex', model: 'provider/model' }, source: 'class' }, target);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace, '--work-class', 'heavy'], foreignCwd, env)),
      { ok: true, mode: 'orca', worker: { harness: 'claude' }, source: 'class' }, target);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace, '--work-class', 'coding', '--role', 'evc-scout'], foreignCwd, env)),
      { ok: true, mode: 'orca', worker: { harness: 'antigravity' }, source: 'role' }, target);
    writeFileSync(homeDefault, workerConfig);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', foreignCwd, '--role', 'evc-planner'], workspace, env)),
      { ok: true, mode: 'orca', worker: { harness: 'omp', model: '@worker' }, source: 'default' }, target);
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', foreignCwd, '--work-class', 'coding'], workspace, env)),
      { ok: true, mode: 'orca', worker: { harness: 'codex', model: 'provider/model' }, source: 'class' }, target);
    writeFileSync(switchPath, '{"mode":"orca"}');
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace, '--role', 'evc-scout'], foreignCwd, env)),
      { ok: true, mode: 'orca', worker: null }, target);
    writeFileSync(switchPath, '{"mode":"native"}');
    assert.deepEqual(JSON.parse(invokeRuntime([selector, '--root', workspace, '--role', 'evc-planner'], foreignCwd, env)),
      { ok: true, mode: 'native' }, target);
    writeFileSync(homeDefault, '{"mode":"orca"}');
  }
});

test('installed runtime wrappers deny missing and symlinked child hooks', () => {
  const container = temporaryDirectory();
  const installed = installedProjectionRoot();
  const workspace = join(container, 'workspace');
  mkdirSync(workspace, { recursive: true });

  const codexChild = join(installed, '.codex/hooks/scout-block.cjs');
  rmSync(codexChild);
  const missing = JSON.parse(invokeRuntime(
    [join(installed, '.codex/hooks/pretool-scout-block.cjs')],
    workspace, { CODEX_PROJECT_DIR: workspace }
  ));
  assert.equal(missing.hookSpecificOutput.permissionDecision, 'deny');
  assert.equal(missing.hookSpecificOutput.permissionDecisionReason, 'EVCREATE_HOOK_UNAVAILABLE');

  const antigravityChild = join(installed, '.antigravity/hooks/scout-block.cjs.original.cjs');
  rmSync(antigravityChild);
  symlinkSync(join(installed, '.antigravity/hooks/privacy-block.cjs.original.cjs'), antigravityChild);
  const symlinked = JSON.parse(invokeRuntime(
    [join(installed, '.antigravity/hooks/scout-block.cjs')],
    workspace, { AGY_PROJECT_DIR: workspace },
    JSON.stringify({ conversationId: 'symlink-policy-session', workspacePaths: [workspace], toolCall: { name: 'run_command', args: { CommandLine: 'echo safe' } } })
  ));
  assert.equal(symlinked.decision, 'deny');
  assert.equal(symlinked.reason, 'EVCREATE_HOOK_UNAVAILABLE');
});

const SCRIPT_DIRS = {
  claude: '.claude/scripts',
  antigravity: '.antigravity/scripts',
  codex: '.codex/scripts',
  pi: '.pi/agent/evcrate/scripts',
  omp: '.omp/evcrate/scripts',
  copilot: '.copilot/evcrate/scripts',
  vscode: '.evcrate-vscode/evcrate/scripts',
};

// Listing scripts run with piped output, as agents run them. UTF-8 mode and an inherited encoding
// override are removed so a script that does not set UTF-8 itself still fails on Windows.
// The copy of process.env is case-sensitive, but Windows is not, so match the names in any case.
function listingEnv() {
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
  for (const key of Object.keys(env)) {
    if (/^python(ioencoding|utf8)$/iu.test(key)) delete env[key];
  }
  env.PYTHONUTF8 = '0';
  return env;
}
function runListingScanners(target, scriptDir, cwd, env) {
  // PYTHONSAFEPATH (Python 3.11+) leaves the script folder off sys.path; the scanners must still run.
  for (const childEnv of [env, { ...env, PYTHONSAFEPATH: '1' }]) {
    for (const script of ['scan_commands.py', 'scan_skills.py']) {
      const run = spawnSync(python, [join(scriptDir, script)], { cwd, env: childEnv, encoding: 'utf8' });
      assert.equal(run.status, 0, `${target} ${script} failed: ${run.stderr}`);
      assert.match(run.stdout, /✓ Saved metadata to /u, `${target} ${script} did not report its data file`);
    }
  }
}

test('seven-target scanner and catalog contracts hold from foreign CWD', () => {
  for (const target of PROJECTION_QUALIFICATION_ORDER) {
    const { stage } = materialize(target);
    const scriptDir = join(stage.path, SCRIPT_DIRS[target]);
    const scanCommands = join(scriptDir, 'scan_commands.py');
    const scanSkills = join(scriptDir, 'scan_skills.py');
    const genCatalogs = join(scriptDir, 'generate_catalogs.py');
    const layoutPath = join(scriptDir, 'scanner-layout.json');

    assert.equal(existsSync(scanCommands), true, `${target}: scan_commands.py missing`);
    assert.equal(existsSync(scanSkills), true, `${target}: scan_skills.py missing`);
    assert.equal(existsSync(genCatalogs), true, `${target}: generate_catalogs.py missing`);
    assert.equal(existsSync(layoutPath), true, `${target}: scanner-layout.json missing`);

    const layout = JSON.parse(readFileSync(layoutPath, 'utf8'));
    assert.equal(layout.schema, 'evcrate-scanner-layout-v1');

    const cmdRoot = join(scriptDir, layout.commands.root);
    const skillRoot = join(scriptDir, layout.skills.root);
    assert.equal(existsSync(cmdRoot), true, `${target}: commands root missing: ${cmdRoot}`);
    assert.equal(existsSync(skillRoot), true, `${target}: skills root missing: ${skillRoot}`);

    const initialCmdData = readFileSync(join(scriptDir, 'commands_data.yaml'), 'utf8');
    const initialSkillData = readFileSync(join(scriptDir, 'skills_data.yaml'), 'utf8');

    // Plant unrelated valid command and skill in target native roots
    let cleanupUnrelated = () => {};
    if (layout.commands.format === 'toml') {
      const cmdFile = join(cmdRoot, 'unrelated-user-cmd.toml');
      writeFileSync(cmdFile, 'description = "Unrelated user command"\nprompt = "Unrelated"');
      cleanupUnrelated = () => rmSync(cmdFile, { force: true });
    } else if (layout.commands.format === 'command-skill') {
      const dir = join(cmdRoot, 'cmd_unrelated_user');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'SKILL.md'), '---\nname: cmd_unrelated_user\ndescription: Unrelated command\n---\n# Unrelated');
      cleanupUnrelated = () => rmSync(dir, { recursive: true, force: true });
    } else {
      const cmdFile = join(cmdRoot, 'unrelated-user-cmd.md');
      writeFileSync(cmdFile, '---\ndescription: Unrelated command\nargument-hint: ""\n---\n# Unrelated');
      cleanupUnrelated = () => rmSync(cmdFile, { force: true });
    }

    const unrelatedSkillDir = join(skillRoot, 'unrelated-user-skill');
    mkdirSync(unrelatedSkillDir, { recursive: true });
    writeFileSync(join(unrelatedSkillDir, 'SKILL.md'), '---\nname: unrelated-user-skill\ndescription: Unrelated skill\n---\n# Unrelated');

    // Run both scanners from foreign CWD
    const foreignCwd = temporaryDirectory();
    const env = listingEnv();

    runListingScanners(target, scriptDir, foreignCwd, env);

    const regeneratedCmd = readFileSync(join(scriptDir, 'commands_data.yaml'), 'utf8');
    const regeneratedSkill = readFileSync(join(scriptDir, 'skills_data.yaml'), 'utf8');

    assert.equal(regeneratedCmd.includes('unrelated'), false, `${target} included unrelated command`);
    assert.equal(regeneratedSkill.includes('unrelated'), false, `${target} included unrelated skill`);

    const genCmd = spawnSync(python, [genCatalogs, '--commands'], { cwd: foreignCwd, env, encoding: 'utf8' });
    assert.equal(genCmd.status, 0, `${target} generate_catalogs --commands failed: ${genCmd.stderr}`);

    const genSkill = spawnSync(python, [genCatalogs, '--skills'], { cwd: foreignCwd, env, encoding: 'utf8' });
    assert.equal(genSkill.status, 0, `${target} generate_catalogs --skills failed: ${genSkill.stderr}`);

    cleanupUnrelated();
    rmSync(unrelatedSkillDir, { recursive: true, force: true });
  }

  // VS Code is outside the qualification order. Only its scanners run here: its command names
  // are `cmd-*`, which generate_catalogs.py --commands rejects.
  const vscode = createStagedRoot(fixtureRoot, '.scanner-vscode-');
  stages.push(vscode);
  vscodeAdapter.build(createProjectionBuildContext(registry.targets.get('vscode'), canonicalRoot, vscode));
  runListingScanners('vscode', join(vscode.path, SCRIPT_DIRS.vscode), temporaryDirectory(), listingEnv());
});

test('projected scanners fail closed on missing target, duplicate map, and unsafe path', () => {
  const { stage } = materialize('omp');
  const scriptDir = join(stage.path, SCRIPT_DIRS.omp);
  const scanCommands = join(scriptDir, 'scan_commands.py');
  const cmdDataFile = join(scriptDir, 'commands_data.yaml');
  const cmdMapFile = join(stage.path, '.omp/evcrate/command-name-map.json');
  const foreignCwd = temporaryDirectory();
  const env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
  const initialCmdData = readFileSync(cmdDataFile, 'utf8');

  // Missing allowlisted command file
  const targetCmd = join(stage.path, '.omp/evcrate/commands/evc-cmd-code.md');
  const backupCmd = readFileSync(targetCmd, 'utf8');
  rmSync(targetCmd);
  const missingRun = spawnSync(python, [scanCommands], { cwd: foreignCwd, env, encoding: 'utf8' });
  assert.notEqual(missingRun.status, 0);
  assert.match(missingRun.stderr, /missing or unsafe/i);
  assert.equal(readFileSync(cmdDataFile, 'utf8'), initialCmdData);
  writeFileSync(targetCmd, backupCmd);

  // Duplicate target in authority map
  const backupMap = readFileSync(cmdMapFile, 'utf8');
  const dupMap = JSON.parse(backupMap);
  dupMap.commands.push({ ...dupMap.commands[0] });
  writeFileSync(cmdMapFile, JSON.stringify(dupMap, null, 2));
  const dupRun = spawnSync(python, [scanCommands], { cwd: foreignCwd, env, encoding: 'utf8' });
  assert.notEqual(dupRun.status, 0);
  assert.match(dupRun.stderr, /duplicate/i);
  assert.equal(readFileSync(cmdDataFile, 'utf8'), initialCmdData);
  writeFileSync(cmdMapFile, backupMap);

  // Unsafe path in authority map
  const unsafeMap = JSON.parse(backupMap);
  unsafeMap.commands.push({ source: 'outside.md', sourceName: 'outside', target: '../outside.md', targetName: 'outside' });
  writeFileSync(cmdMapFile, JSON.stringify(unsafeMap, null, 2));
  const unsafeRun = spawnSync(python, [scanCommands], { cwd: foreignCwd, env, encoding: 'utf8' });
  assert.notEqual(unsafeRun.status, 0);
  assert.match(unsafeRun.stderr, /missing or unsafe/i);
  assert.equal(readFileSync(cmdDataFile, 'utf8'), initialCmdData);
  writeFileSync(cmdMapFile, backupMap);
});

// omp and pi keep user .env files in their agent folder.
const SETTINGS_TOOLS = {
  omp: {
    root: '.omp',
    scripts: '.omp/evcrate/scripts',
    installedScripts: '.omp/agent/evcrate/scripts',
    checkSetup: '.omp/skills/ai-multimodal/scripts/check_setup.py',
  },
  pi: {
    root: '.pi',
    scripts: '.pi/agent/evcrate/scripts',
    installedScripts: '.pi/agent/evcrate/scripts',
    checkSetup: '.pi/agent/skills/ai-multimodal/scripts/check_setup.py',
  },
};
const UNSET_SETTING = 'EVCRATE_TEST_UNSET_SETTING';

// Children get a temporary profile, so no real .env file is ever read. PYTHONIOENCODING is removed and
// UTF-8 mode is off, as agents run these scripts.
function settingsEnv(home, extra = {}) {
  const env = { ...process.env };
  const replaced = /^(?:home|userprofile|python(?:ioencoding|utf8|path)|gemini_api_key|evcrate_test_unset_setting)$/iu;
  for (const key of Object.keys(env)) {
    if (replaced.test(key)) delete env[key];
  }
  return { ...env, HOME: home, USERPROFILE: home, PYTHONUTF8: '0', PYTHONDONTWRITEBYTECODE: '1', ...extra };
}
function writeSettings(path, settings) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Object.entries(settings).map(([name, value]) => `${name}=${value}\n`).join(''));
}

test('omp and pi resolvers read user settings from the agent folder first', () => {
  for (const [target, tool] of Object.entries(SETTINGS_TOOLS)) {
    const resolver = join(materialize(target).stage.path, tool.scripts, 'resolve_env.py');
    const home = temporaryDirectory();
    const project = temporaryDirectory();
    mkdirSync(join(project, '.git'));
    const lookup = (cwd) => spawnSync(python, ['-S', resolver, UNSET_SETTING, '--skill', 'demo'],
      { cwd, env: settingsEnv(home), encoding: 'utf8' });
    const finds = (expected, cwd = project) => {
      const run = lookup(cwd);
      assert.equal(run.stdout.trim(), expected, `${target}: ${run.stderr}`);
      assert.equal(run.status, 0, `${target}: ${run.stderr}`);
    };
    const findsNothing = () => {
      const run = lookup(project);
      assert.equal(run.status, 1, `${target}: found ${run.stdout}`);
      assert.match(run.stderr, /not found/u, target);
    };
    const userFiles = [
      ['from-skill', 'agent/skills/demo/.env'],
      ['from-shared', 'agent/skills/.env'],
      ['from-global', 'agent/.env'],
      ['from-older', '.env'],
    ].map(([value, path]) => [value, join(home, tool.root, path)]);
    for (const [value, path] of userFiles) writeSettings(path, { [UNSET_SETTING]: value });

    const projectFile = join(project, tool.root, '.env');
    writeSettings(projectFile, { [UNSET_SETTING]: 'from-project' });
    finds('from-project');
    rmSync(projectFile);
    for (const [value, path] of userFiles) {
      finds(value);
      rmSync(path);
    }
    findsNothing();
    writeSettings(join(home, tool.root, 'skills/.env'), { [UNSET_SETTING]: 'from-unused' });
    writeSettings(join(home, tool.root, 'skills/demo/.env'), { [UNSET_SETTING]: 'from-unused' });
    findsNothing();

    // Outside a repository the root search stops at HOME, which is not a project.
    writeSettings(join(home, tool.root, 'agent/.env'), { [UNSET_SETTING]: 'from-global' });
    writeSettings(join(home, tool.root, '.env'), { [UNSET_SETTING]: 'from-older' });
    const folder = join(home, 'work', 'notes');
    mkdirSync(folder, { recursive: true });
    finds('from-global', folder);
    finds('from-global', home);
  }
});

test('omp and pi skill scripts import the published resolver', () => {
  for (const [target, tool] of Object.entries(SETTINGS_TOOLS)) {
    const stage = materialize(target).stage.path;
    const home = temporaryDirectory();
    cpSync(join(stage, tool.scripts), join(home, tool.installedScripts), { recursive: true });
    const run = spawnSync(python, [
      '-S', '-c', 'import runpy, sys; runpy.run_path(sys.argv[1])["check_centralized_resolver"]()',
      join(stage, tool.checkSetup),
    ], { cwd: home, env: settingsEnv(home, { PYTHONUTF8: '1' }), encoding: 'utf8' });
    assert.equal(run.status, 0, `${target}: ${run.stderr}`);
    assert.match(run.stdout, /Centralized resolver can be imported/u, target);
  }
});

test('omp skill scripts import the published win_compat', () => {
  const stage = materialize('omp').stage.path;
  const home = temporaryDirectory();
  const installed = join(home, SETTINGS_TOOLS.omp.installedScripts);
  cpSync(join(stage, SETTINGS_TOOLS.omp.scripts), installed, { recursive: true });
  const stubs = temporaryDirectory();
  writeFileSync(join(stubs, 'openpyxl.py'), 'load_workbook = None\n');
  for (const script of [
    'databases/scripts/db_migrate.py', 'databases/scripts/db_performance_check.py',
    'devops/scripts/docker_optimize.py', 'xlsx/recalc.py',
  ]) {
    const run = spawnSync(python, [
      '-S', '-c', 'import runpy, sys; runpy.run_path(sys.argv[1]); print(sys.modules["win_compat"].__file__)',
      join(stage, '.omp/skills', script),
    ], { cwd: home, env: settingsEnv(home, { PYTHONPATH: stubs, PYTHONUTF8: '1' }), encoding: 'utf8' });
    assert.equal(run.status, 0, `${script}: ${run.stderr}`);
    assert.equal(realpathSync(run.stdout.trim()), realpathSync(join(installed, 'win_compat.py')), script);
  }
});

test('omp sends only agent-folder home joins to the agent folder', () => {
  const agent = "home / '.omp' / 'agent'";
  for (const [source, expected] of [
    ["home / '.claude' / 'skills' / skill", `${agent} / 'skills' / skill`],
    ["home / '.claude' / '.env'", `${agent} / '.env'`],
    ["Path.home() / '.claude' / 'scripts'", "Path.home() / '.omp' / 'agent' / 'evcrate' / 'scripts'"],
    ['home / ".claude" / "hooks"', 'home / ".omp" / "agent" / "evcrate" / "hooks"'],
    ["home / '.claude' / '.evcrate.json'", "home / '.omp' / '.evcrate.json'"],
    ["home / '.claude' / 'scripts-old'", "home / '.omp' / 'scripts-old'"],
    ["project / '.claude' / '.env'", "project / '.omp' / '.env'"],
  ]) assert.equal(translateHarnessReferences(source), expected, source);
});

// Stand-ins for the packages the skill scripts that load .env files import.
const STAND_IN_PACKAGES = {
  'dotenv/__init__.py': `import os

def load_dotenv(path, override=False):
    with open(path, encoding='utf-8') as handle:
        for line in handle:
            name, separator, value = line.strip().partition('=')
            if separator and (override or name not in os.environ):
                os.environ[name] = value
`,
  'google/__init__.py': '',
  // Python before 3.14 evaluates annotations such as genai.Client while the script loads.
  'google/genai/__init__.py': 'def __getattr__(name):\n    return object\n',
  'google/genai/types.py': 'def __getattr__(name):\n    return object\n',
};
// Prints the key a loader finds, then the made-up setting the process holds afterwards.
const LOADER_DRIVER = `import os, runpy, sys
kind, script = sys.argv[1], sys.argv[2]
scope = runpy.run_path(script)
if script.endswith('gemini_batch_process.py'):
    # An importable resolver would answer instead of the fallback this case covers.
    assert scope['CENTRALIZED_RESOLVER_AVAILABLE'] is False
if kind == 'function':
    print(scope['find_api_key']())
elif kind == 'class':
    loaded = scope['EnvLoader'].load_env_files()
    print(loaded.get('GEMINI_API_KEY'))
    print(loaded.get('${UNSET_SETTING}'))
    sys.exit()
else:
    print(os.environ.get('GEMINI_API_KEY'))
print(os.environ.get('${UNSET_SETTING}'))
`;
const PI_LOADERS = [
  ['function', 'ai-multimodal/scripts/document_converter.py'],
  ['module', 'ai-multimodal/scripts/media_optimizer.py'],
  ['function', 'ai-multimodal/scripts/gemini_batch_process.py'],
  ['class', 'repomix/scripts/repomix_batch.py'],
  ['node', 'docs-seeker/scripts/utils/env-loader.js'],
];

// Makes every realpath call fail, as a permission change or an unlink after the existence check would.
const UNRESOLVABLE_PATHS = "require('fs').realpathSync.native = () => { throw Object.assign(new Error('denied'), { code: 'EACCES' }); };";

function standInPackages() {
  const stubs = temporaryDirectory();
  for (const [path, source] of Object.entries(STAND_IN_PACKAGES)) {
    mkdirSync(dirname(join(stubs, path)), { recursive: true });
    writeFileSync(join(stubs, path), source);
  }
  return stubs;
}

test('standalone pi loaders read the user agent folder below the install files', () => {
  const stage = materialize('pi').stage.path;
  const stubs = standInPackages();
  for (const install of ['home', 'project']) {
    const home = temporaryDirectory();
    const root = install === 'home' ? home : temporaryDirectory();
    const skills = join(root, '.pi/agent/skills');
    cpSync(join(stage, '.pi/agent/skills'), skills, { recursive: true });
    const agentFile = join(home, '.pi/agent/.env');
    const olderFile = join(home, '.pi/.env');
    const skillsFile = join(skills, '.env');
    const projectFile = join(root, '.pi/.env');

    for (const [kind, script] of PI_LOADERS) {
      const skillFile = join(skills, script.split('/')[0], '.env');
      const load = (processSettings = {}, preamble = '') => {
        const args = kind === 'node'
          ? [process.execPath, ['-e', `${preamble}const env = require(process.argv[1]).loadEnv(); console.log(env.GEMINI_API_KEY); console.log(env.${UNSET_SETTING});`, join(skills, script)]]
          : [python, ['-S', '-c', LOADER_DRIVER, kind, join(skills, script)]];
        const run = spawnSync(...args, { cwd: home, env: settingsEnv(home, { PYTHONPATH: stubs, ...processSettings }), encoding: 'utf8' });
        assert.equal(run.status, 0, `${install} ${script}: ${run.stderr}`);
        return run.stdout.trim().split(/\r?\n/u);
      };
      const finds = (expected) => assert.equal(load()[0], expected, `${install} ${script}`);
      const files = (entries) => {
        for (const path of [agentFile, olderFile, skillFile, skillsFile, projectFile]) rmSync(path, { force: true });
        for (const [path, value] of entries) writeSettings(path, { GEMINI_API_KEY: value, [UNSET_SETTING]: value });
      };

      files([[agentFile, 'from-agent']]);
      finds('from-agent');
      files([[olderFile, 'from-older']]);
      finds('from-older');
      files([[agentFile, 'from-agent'], [olderFile, 'from-older']]);
      finds('from-agent');
      assert.deepEqual(load({ [UNSET_SETTING]: 'from-process' }), ['from-agent', 'from-process'], `${install} ${script}`);
      assert.deepEqual(load({ GEMINI_API_KEY: 'from-process', [UNSET_SETTING]: 'from-process' }), ['from-process', 'from-process'], `${install} ${script}`);
      files([[agentFile, 'from-agent'], [olderFile, 'from-older'], [skillsFile, 'from-skills']]);
      finds('from-skills');
      files([[agentFile, 'from-agent'], [skillsFile, 'from-skills'], [skillFile, 'from-skill']]);
      finds('from-skill');
      if (kind === 'node') {
        files([[agentFile, 'from-agent'], [olderFile, 'from-older']]);
        assert.equal(load({}, UNRESOLVABLE_PATHS)[0], 'from-agent', `${install} ${script}`);
      }
      // An older user file that links to itself counts as missing. Path.resolve raises on it before Python 3.13.
      files([[agentFile, 'from-agent']]);
      symlinkSync('.env', olderFile);
      finds('from-agent');
      if (install === 'project') {
        files([[agentFile, 'from-agent'], [olderFile, 'from-older'], [projectFile, 'from-project']]);
        finds('from-project');
      }
      files([]);
    }
  }
});

// Each install's skills folder and root folder. The Gemini batch script reads the .env files beside its
// install itself when no resolver can be imported, as in a project install with no user install.
// The Copilot copy is left out while Copilot checks are deferred.
const GEMINI_FALLBACK_INSTALLS = {
  canonical: ['.claude/skills', '.claude'],
  claude: ['.claude/skills', '.claude'],
  antigravity: ['.antigravity/skills', '.antigravity'],
  codex: ['.agents/skills', '.codex'],
  omp: ['.omp/skills', '.omp'],
  pi: ['.pi/agent/skills', '.pi'],
  vscode: ['.evcrate-vscode/skills', '.evcrate-vscode'],
};

test('Gemini batch fallback keeps process values and reads the skill .env first', () => {
  const stubs = standInPackages();
  const vscode = createStagedRoot(fixtureRoot, '.fallback-vscode-');
  stages.push(vscode);
  vscodeAdapter.build(createProjectionBuildContext(registry.targets.get('vscode'), canonicalRoot, vscode));
  for (const [target, [skillsFolder, rootFolder]] of Object.entries(GEMINI_FALLBACK_INSTALLS)) {
    const source = target === 'canonical' ? join(canonicalRoot, 'skills')
      : join(target === 'vscode' ? vscode.path : materialize(target).stage.path, skillsFolder);
    const home = temporaryDirectory();
    const project = temporaryDirectory();
    const skill = join(project, skillsFolder, 'ai-multimodal');
    cpSync(join(source, 'ai-multimodal'), skill, { recursive: true });

    const load = (processSettings = {}) => {
      const run = spawnSync(python, ['-S', '-c', LOADER_DRIVER, 'function', join(skill, 'scripts/gemini_batch_process.py')],
        { cwd: project, env: settingsEnv(home, { PYTHONPATH: stubs, ...processSettings }), encoding: 'utf8' });
      assert.equal(run.status, 0, `${target}: ${run.stderr}`);
      return run.stdout.trim().split(/\r?\n/u);
    };
    // Highest first: skill, shared, install root.
    const files = [
      ['from-skill', join(skill, '.env')],
      ['from-shared', join(project, skillsFolder, '.env')],
      ['from-root', join(project, rootFolder, '.env')],
    ];
    for (const [value, path] of files) writeSettings(path, { GEMINI_API_KEY: value, [UNSET_SETTING]: value });

    assert.deepEqual(load({ [UNSET_SETTING]: 'from-process' }), ['from-skill', 'from-process'], target);
    assert.deepEqual(load({ GEMINI_API_KEY: 'from-process', [UNSET_SETTING]: 'from-process' }),
      ['from-process', 'from-process'], target);
    // A name exported with an empty value is present, so no file fills it.
    assert.deepEqual(load({ GEMINI_API_KEY: '' }), ['None', 'from-skill'], target);
    for (const [value, path] of files) {
      assert.deepEqual(load(), [value, value], `${target}: ${value}`);
      rmSync(path);
    }
    assert.deepEqual(load(), ['None', 'None'], target);
  }
});

test('omp and pi projections name user settings only in the agent folder', () => {
  for (const [target, tool] of Object.entries(SETTINGS_TOOLS)) {
    const root = join(materialize(target).stage.path, tool.root);
    for (const path of filesUnder(root)) {
      const source = readFileSync(join(root, path), 'utf8');
      if (!path.endsWith('/resolve_env.py')) assert.doesNotMatch(source, /~\/\.(?:omp|pi)\/\.env/u, `${target}: ${path}`);
      if (path.endsWith('.py')) {
        assert.doesNotMatch(source, /(?:home|Path\.home\(\))\s*\/\s*['"]\.(?:omp|pi)['"]\s*\/\s*['"]scripts['"]/u, `${target}: ${path}`);
      }
    }
  }
});

// Each tool's project and user .env folders, as its published env resolver reads them.
// The Copilot copy is left out while Copilot checks are deferred.
const RESOLVER_FOLDERS = {
  claude: ['.claude', '.claude'],
  antigravity: ['.antigravity', '.gemini/config'],
  codex: ['.codex', '.codex'],
  omp: ['.omp', '.omp/agent'],
  pi: ['.pi', '.pi/agent'],
};

// A published resolver, an empty temporary profile and a temporary project for one tool.
function resolverSandbox(target) {
  const resolver = join(materialize(target).stage.path, SCRIPT_DIRS[target], 'resolve_env.py');
  const home = temporaryDirectory();
  const project = temporaryDirectory();
  mkdirSync(join(project, '.git'));
  const run = (args, extra) => spawnSync(python, ['-S', resolver, ...args],
    { cwd: project, env: settingsEnv(home, extra), encoding: 'utf8' });
  return { home, project, run };
}

test('env resolvers print the same with captured output as in UTF-8 mode', () => {
  const value = 'from-đ';
  const found = { [UNSET_SETTING]: value };
  const cases = [
    [[UNSET_SETTING, '--verbose'], found, 0, /✓ EVCRATE_TEST_UNSET_SETTING found in: Runtime environment.*\r?\nfrom-đ/u],
    [[UNSET_SETTING, '--verbose'], {}, 1, /❌ EVCRATE_TEST_UNSET_SETTING not found in any location/u],
    [[UNSET_SETTING, '--find-all'], found, 0, /✓ Resolved value \(highest priority\): from-đ/u],
    [[UNSET_SETTING, '--find-all'], {}, 1, /❌ Variable 'EVCRATE_TEST_UNSET_SETTING' not found/u],
    [['--show-hierarchy', '--skill', 'demo'], {}, 0, /2\. Project skill-specific \(demo\)\s+✗/u],
    [[UNSET_SETTING], found, 0, /^from-đ\r?\n$/u],
  ];
  for (const target of Object.keys(RESOLVER_FOLDERS)) {
    const { run } = resolverSandbox(target);
    for (const [args, settings, status, output] of cases) {
      const label = `${target}: ${args.join(' ')}`;
      const captured = run(args, settings);
      assert.equal(captured.status, status, `${label}: ${captured.stderr}`);
      assert.match(captured.stdout, output, label);
      const utf8 = run(args, { ...settings, PYTHONUTF8: '1' });
      assert.deepEqual([captured.status, captured.stdout, captured.stderr], [utf8.status, utf8.stdout, utf8.stderr], label);
    }
  }

  const vscode = createStagedRoot(fixtureRoot, '.resolver-vscode-');
  stages.push(vscode);
  vscodeAdapter.build(createProjectionBuildContext(registry.targets.get('vscode'), canonicalRoot, vscode));
  assert.deepEqual(filesUnder(vscode.path).filter((path) => path.endsWith('resolve_env.py')), []);
});

test('env resolvers read a UTF-8 project .env without python-dotenv', async (t) => {
  const windowsOnly = process.platform !== 'win32' && 'byte order marks and ANSI files are handled on Windows only';
  const ansiProbe = spawnSync(python, ['-S', '-c',
    'import locale; print(b"\\xe9".decode(locale.getpreferredencoding(False), "replace") == "\\xe9")',
  ], { env: settingsEnv(temporaryDirectory()), encoding: 'utf8' });
  assert.equal(ansiProbe.status, 0, ansiProbe.stderr);
  const cases = [
    { name: 'UTF-8 with a Vietnamese comment', expected: 'giá-đ', skip: false,
      content: Buffer.from(`# Á: khóa dùng thử\n${UNSET_SETTING}=giá-đ\n`, 'utf8') },
    { name: 'UTF-8 with a byte order mark, key on the first line', expected: 'giá-đ', skip: windowsOnly,
      content: Buffer.from(`\uFEFF${UNSET_SETTING}=giá-đ\n`, 'utf8') },
    { name: 'ANSI file with é', expected: 'café',
      skip: windowsOnly || (ansiProbe.stdout.trim() !== 'True' && 'the system code page does not read byte 0xE9 as é'),
      content: Buffer.from(`${UNSET_SETTING}=café\n`, 'latin1') },
  ];
  for (const { name, expected, skip, content } of cases) {
    await t.test(name, { skip }, () => {
      for (const [target, [projectFolder, userFolder]] of Object.entries(RESOLVER_FOLDERS)) {
        const { home, project, run } = resolverSandbox(target);
        writeSettings(join(home, userFolder, '.env'), { [UNSET_SETTING]: 'from-user' });
        mkdirSync(join(project, projectFolder), { recursive: true });
        writeFileSync(join(project, projectFolder, '.env'), content);
        const lookup = run([UNSET_SETTING]);
        assert.equal(lookup.status, 0, `${target}: ${lookup.stderr}`);
        assert.equal(lookup.stdout.trim(), expected, target);
      }
    });
  }
});

// Loads a skill script without running its main part. The Gemini scripts then look up the key through
// their own find_api_key(); check_setup.py imports the resolver only inside its functions.
const COPILOT_DRIVER = `import runpy, sys
script, module = sys.argv[1], sys.argv[2]
scope = runpy.run_path(script)
if module == 'resolve_env':
    if script.endswith('check_setup.py'):
        scope['check_centralized_resolver']()
    key = scope['find_api_key']()
    print(scope.get('CENTRALIZED_RESOLVER_AVAILABLE'))
    print(key)
if module in sys.modules:
    print(sys.modules[module].__file__)
`;
const COPILOT_GEMINI_SCRIPTS = [
  'evc-ai-multimodal/scripts/check_setup.py',
  'evc-ai-multimodal/scripts/gemini_batch_process.py',
];
const COPILOT_SHARED_IMPORTS = [
  ...COPILOT_GEMINI_SCRIPTS.map((script) => ['resolve_env', script]),
  ['win_compat', 'evc-databases/scripts/db_migrate.py'],
  ['win_compat', 'evc-databases/scripts/db_performance_check.py'],
  ['win_compat', 'evc-devops/scripts/docker_optimize.py'],
  ['win_compat', 'evc-xlsx/recalc.py'],
];

// A temporary install of the projected Copilot files, and a separate project for the scripts to run in.
// The project holds .git, so the project root search stays inside it.
function copilotInstall(folders) {
  const stage = materialize('copilot').stage.path;
  const home = temporaryDirectory();
  const project = temporaryDirectory();
  mkdirSync(join(project, '.git'));
  const stubs = temporaryDirectory();
  for (const [path, source] of [...Object.entries(STAND_IN_PACKAGES), ['openpyxl.py', 'load_workbook = None\n']]) {
    mkdirSync(dirname(join(stubs, path)), { recursive: true });
    writeFileSync(join(stubs, path), source);
  }
  const install = folders.includes('evcrate') ? home : project;
  for (const folder of folders) {
    cpSync(join(stage, '.copilot', folder), join(install, '.copilot', folder), { recursive: true });
  }
  const run = (script, module, processSettings = {}) => {
    const result = spawnSync(python, ['-S', '-c', COPILOT_DRIVER, join(install, '.copilot/skills', script), module],
      { cwd: project, env: settingsEnv(home, { PYTHONPATH: stubs, PYTHONUTF8: '1', ...processSettings }), encoding: 'utf8' });
    assert.equal(result.status, 0, `${script}: ${result.stderr}`);
    return { stdout: result.stdout, lines: result.stdout.trim().split(/\r?\n/u) };
  };
  return { stage, home, project, run };
}

test('copilot skill scripts load the published shared code', () => {
  const { stage, home, run } = copilotInstall(['skills', 'evcrate']);
  writeSettings(join(home, '.copilot/.env'), { GEMINI_API_KEY: 'from-copilot-global' });
  for (const [module, script] of COPILOT_SHARED_IMPORTS) {
    const { stdout, lines } = run(script, module);
    assert.equal(realpathSync(lines.at(-1)), realpathSync(join(home, '.copilot/evcrate/scripts', `${module}.py`)), script);
    if (module === 'resolve_env') assert.equal(lines.at(-2), 'from-copilot-global', script);
    if (script.endsWith('check_setup.py')) assert.match(stdout, /Centralized resolver can be imported/u);
  }
  for (const path of filesUnder(stage)) {
    if (!/\.(?:py|md)$/u.test(path)) continue;
    assert.doesNotMatch(readFileSync(join(stage, path), 'utf8'),
      /(?:home|Path\.home\(\))\s*\/\s*['"]\.copilot['"]\s*\/\s*['"]scripts['"]/u, path);
  }
});

test('copilot Gemini scripts read the documented .env files through the published resolver', () => {
  const { home, project, run } = copilotInstall(['skills', 'evcrate']);
  // Highest first. Publication installs the skill as evc-ai-multimodal.
  const files = [
    ['from-project-skill', join(project, '.copilot/skills/evc-ai-multimodal/.env')],
    ['from-project-shared', join(project, '.copilot/skills/.env')],
    ['from-project-global', join(project, '.copilot/.env')],
    ['from-user-skill', join(home, '.copilot/skills/evc-ai-multimodal/.env')],
    ['from-user-shared', join(home, '.copilot/skills/.env')],
    ['from-user-global', join(home, '.copilot/.env')],
  ];
  for (const script of COPILOT_GEMINI_SCRIPTS) {
    const finds = (expected, processSettings) => {
      const { lines } = run(script, 'resolve_env', processSettings);
      assert.equal(lines.at(-2), expected, script);
      if (script.endsWith('gemini_batch_process.py')) assert.equal(lines.at(-3), 'True', script);
    };
    const userSkill = files[3];
    writeSettings(userSkill[1], { GEMINI_API_KEY: userSkill[0] });
    finds(userSkill[0]);
    for (const [value, path] of files) writeSettings(path, { GEMINI_API_KEY: value });
    finds('from-process', { GEMINI_API_KEY: 'from-process' });
    for (const [value, path] of files) {
      finds(value);
      rmSync(path);
    }
    finds('None');
  }
});

test('a project-only copilot install keeps the Gemini fallback', () => {
  const { project, run } = copilotInstall(['skills']);
  writeSettings(join(project, '.copilot/skills/evc-ai-multimodal/.env'), { GEMINI_API_KEY: 'from-project-skill' });
  const { lines } = run('evc-ai-multimodal/scripts/gemini_batch_process.py', 'resolve_env');
  assert.deepEqual(lines.slice(-2), ['False', 'from-project-skill']);
});

test('copilot moves only the shared scripts HOME join under evcrate', () => {
  for (const [source, expected] of [
    ["Path.home() / '.claude' / 'scripts'", "Path.home() / '.copilot' / 'evcrate' / 'scripts'"],
    ['Path.home() / ".claude" / "scripts"', 'Path.home() / ".copilot" / "evcrate" / "scripts"'],
    ["Path.home() / '.claude' / 'hooks'", "Path.home() / '.copilot' / 'hooks'"],
    ["Path.home() / '.claude' / 'skills'", "Path.home() / '.copilot' / 'skills'"],
    ["Path.home() / '.claude' / 'scripts-old'", "Path.home() / '.copilot' / 'scripts-old'"],
    ["project / '.claude' / 'scripts'", "project / '.copilot' / 'scripts'"],
  ]) assert.equal(renderHarness(source), expected, source);
});
