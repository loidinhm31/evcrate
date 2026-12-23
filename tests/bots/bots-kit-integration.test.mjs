/** End to end through the CLI against the real kits under `bots/orca`. Temp dirs only. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { main } from '../../dist/index.js';
import {
  SKILL_DIR, editText, listFiles, makeBotHome, makeTempHome, readText, snapshot, snapshotProtected, writeText
} from './bots-test-helpers.mjs';

const packageRoot = fileURLToPath(new URL('../..', import.meta.url)).replace(/[/\\]+$/u, '');
const kitRoot = join(packageRoot, 'bots', 'orca', 'project-bot');
/** Frozen copy of the 1.0.0 kit as committed at 45e48d4c: the managed files the live bots were installed from. */
const kit100 = join(packageRoot, 'tests', 'fixtures', 'bots', 'orca-project-bot-1.0.0');
const BOT = 'projector-a';
const ORCA_NAME = 'Projector A';
/** Turn files SKILL.md points at; each is read only for its own turn type. */
const TURN_REFERENCES = ['scoped-command-execution.md', 'fix-loop.md', 'plan-writing.md', 'wrap-up.md'];

async function run(env, argv) {
  const values = [];
  const exitCode = await main([...argv, '--home', env.homeRoot, '--state-home', env.stateRoot, '--json'], {
    packageRoot, cwd: packageRoot, env: {}, now: env.now,
    output: { isTTY: false, write: (value) => values.push(value) }
  });
  return { exitCode, result: JSON.parse(values.join('')) };
}

const install = (env, mode, projectName = 'Acme') => [
  'bots', 'install', '--template', 'orca-project-bot', '--name', BOT, '--project-id', 'acme',
  '--project-name', projectName, '--project-root', env.projectRoot, mode
];
const skillPath = (botHome) => join(botHome, SKILL_DIR, 'SKILL.md');
const manifestOf = (botHome) => JSON.parse(readText(join(botHome, '.evcrate', 'bot-manifest.json')));
/** SOUL.md with every managed block removed: what the project owns. */
const ownedSoul = (botHome) => readText(join(botHome, 'SOUL.md'))
  .replace(/<!-- evcrate:managed:start id="[^"]+" -->[\s\S]*?<!-- evcrate:managed:end id="[^"]+" -->/gu, '<block>');
const nextMinor = (version) => {
  const [major, minor] = version.split('.').map(Number);
  return `${major}.${minor + 1}.0`;
};
const kitVersion = () => JSON.parse(readText(join(kitRoot, 'template.json'))).templateVersion;
const purposeSentence = (text) => text.split(/\n{2,}/u).map((part) => part.trim())
  .find((part) => part !== '' && !part.startsWith('#'));

function setup(t) {
  const env = makeTempHome(t);
  const botHome = makeBotHome(env, BOT, { orcaName: ORCA_NAME });
  writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), '# Acme deploy\n');
  return { env, botHome };
}

test('install, status, no-op update, drift and forced repair', async (t) => {
  const { env, botHome } = setup(t);
  const before = snapshot(botHome);
  const preview = await run(env, install(env, '--dry-run'));
  assert.equal(preview.result.status, 'preview');
  assert.deepEqual(snapshot(botHome), before);

  assert.equal((await run(env, install(env, '--apply'))).exitCode, 0);
  assert.equal(manifestOf(botHome).bot.orcaBotName, ORCA_NAME);
  const [status] = (await run(env, ['bots', 'status', '--name', BOT])).result.payload.bots;
  assert.deepEqual([status.state, status.orcaBotName], ['current', ORCA_NAME]);
  const listed = (await run(env, ['bots', 'list'])).result.payload.bots;
  assert.deepEqual(listed.map((bot) => bot.name), [BOT]);

  const noop = await run(env, ['bots', 'update', '--name', BOT, '--apply']);
  assert.equal(noop.exitCode, 0);
  assert.ok(noop.result.payload.bots[0].actions.every((action) => action.op === 'unchanged'));
  assert.equal(noop.result.payload.bots[0].backup, null);

  writeFileSync(skillPath(botHome), 'local edit\n');
  const edited = snapshot(botHome);
  const blocked = await run(env, ['bots', 'update', '--name', BOT, '--apply']);
  assert.equal(blocked.exitCode, 4);
  assert.equal(blocked.result.payload.code, 'DRIFT_DETECTED');
  assert.deepEqual(snapshot(botHome), edited);

  const forced = await run(env, ['bots', 'update', '--name', BOT, '--apply', '--force']);
  assert.equal(forced.exitCode, 0);
  assert.equal(readText(skillPath(botHome)), readText(join(kitRoot, SKILL_DIR, 'SKILL.md')));
  assert.equal(readText(join(forced.result.payload.bots[0].backup, SKILL_DIR, 'SKILL.md')), 'local edit\n');
});

test('a new template version updates managed content only', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, install(env, '--apply'));
  writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), '# Acme deploy, project edited\n');
  editText(join(botHome, 'SOUL.md'), '- (owner adds project-specific practices here)', '- Run the smoke suite first.');
  const owned = ownedSoul(botHome);
  const untouched = snapshotProtected(botHome);

  const current = kitVersion();
  const next = nextMinor(current);
  const copy = join(env.root, `kit-${next}`);
  cpSync(kitRoot, copy, { recursive: true });
  editText(join(copy, 'template.json'), `"${current}"`, `"${next}"`);
  editText(join(copy, 'SOUL.template.md'), '- I never approve an owner gate.', '- I never approve any owner gate.');
  writeText(join(copy, SKILL_DIR, 'references', 'memory-protocol.md'), '# Memory protocol, version two\n');

  const updated = await run(env, ['bots', 'update', '--all', '--apply', '--template-dir', copy]);
  assert.equal(updated.exitCode, 0);
  assert.equal(updated.result.status, 'applied');
  assert.match(readText(join(botHome, 'SOUL.md')), /- I never approve any owner gate\./u);
  assert.equal(readText(join(botHome, SKILL_DIR, 'references', 'memory-protocol.md')), '# Memory protocol, version two\n');
  assert.equal(ownedSoul(botHome), owned);
  assert.equal(readText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md')), '# Acme deploy, project edited\n');
  assert.deepEqual(snapshotProtected(botHome), untouched);
  assert.equal(manifestOf(botHome).templateVersion, next);
});

test('the real kit installs, reports current and carries the scoped command rules', async (t) => {
  const { env, botHome } = setup(t);
  assert.equal((await run(env, install(env, '--apply'))).exitCode, 0);
  const manifest = manifestOf(botHome);
  assert.equal(manifest.templateVersion, kitVersion());
  assert.ok(manifest.appliedMemorySeedIds.includes('scoped-command-reference'));
  const [status] = (await run(env, ['bots', 'status', '--name', BOT])).result.payload.bots;
  assert.equal(status.state, 'current');
  const soul = readText(join(botHome, 'SOUL.md'));
  assert.doesNotMatch(soul, /never run `\/evc-cmd-code`/u);
  assert.match(soul, /## Command Reference/u);
  assert.match(soul, /`worker-start`/u);
  assert.match(soul, /subagents/u);
  assert.match(readText(join(botHome, 'MEMORY.md')), /Read an evc-cmd-\* file only when a Coordinator handoff/u);
  const skill = readText(skillPath(botHome));
  for (const file of TURN_REFERENCES) {
    assert.ok(skill.includes(`(references/${file})`), `SKILL.md links ${file}`);
    assert.equal(readText(join(botHome, SKILL_DIR, 'references', file)), readText(join(kitRoot, SKILL_DIR, 'references', file)));
  }
  assert.match(readText(join(botHome, SKILL_DIR, 'references', 'scoped-command-execution.md')), /^# Scoped Command Execution$/mu);
});

test('the kit skill keeps its safety rules in SKILL.md and its links resolve', () => {
  const root = join(kitRoot, SKILL_DIR);
  const skill = readText(join(root, 'SKILL.md'));
  assert.match(skill, /start no Orca workers and no subagents/u);
  assert.match(skill, /^## 1\. Intake$/mu);
  assert.match(skill, /^## Stop rules$/mu);
  assert.match(skill, /Never `--no-verify`/u);
  assert.match(skill, /Never push, merge, rebase or open a pull request/u);
  assert.match(skill, /Never rewrite it: reply `blocked`/u);
  assert.match(skill, /do not load the skill again/u);
  assert.match(skill, /Load it again after a compaction or in a new chat/u);

  const slug = (heading) => heading.toLowerCase().replace(/[^\w\- ]/gu, '').replace(/ /gu, '-');
  const files = ['SKILL.md', ...readdirSync(join(root, 'references')).map((name) => join('references', name))];
  for (const file of files) {
    for (const [, target] of readText(join(root, file)).matchAll(/\]\(([^)\s]+)\)/gu)) {
      const [path, anchor] = target.split('#');
      const linked = path ? join(root, dirname(file), path) : join(root, file);
      assert.ok(existsSync(linked), `${file} -> ${target}`);
      if (!anchor) continue;
      const anchors = [...readText(linked).matchAll(/^#+ (.+)$/gmu)].map(([, heading]) => slug(heading));
      assert.ok(anchors.includes(anchor), `${file} -> ${target}`);
    }
  }
});

test('a bot installed from the frozen 1.0.0 kit updates to the real kit', async (t) => {
  const { env, botHome } = setup(t);
  const frozenVersion = JSON.parse(readText(join(kit100, 'template.json'))).templateVersion;
  assert.equal(frozenVersion, '1.0.0');
  // The 1.0.0 fixture omits the unmanaged kit README.md on purpose.
  assert.equal((await run(env, [...install(env, '--apply'), '--template-dir', kit100])).exitCode, 0);
  assert.equal(manifestOf(botHome).templateVersion, '1.0.0');
  assert.match(readText(join(botHome, 'SOUL.md')), /I never run `\/evc-cmd-code`/u);
  assert.ok(!manifestOf(botHome).appliedMemorySeedIds.includes('scoped-command-reference'));
  assert.doesNotMatch(readText(join(botHome, 'MEMORY.md')), /Read an evc-cmd-\* file only when/u);

  editText(join(botHome, 'SOUL.md'), '- (owner adds project-specific practices here)', '- Run the smoke suite first.');
  const memoryPath = join(botHome, 'MEMORY.md');
  writeFileSync(memoryPath, `${readText(memoryPath)}- Acme deploys on Fridays never.\n`);
  writeText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md'), '# Acme deploy, project edited\n');
  const owned = ownedSoul(botHome);
  const untouched = snapshotProtected(botHome);
  const memoryBefore = readText(memoryPath);

  const before = snapshot(botHome);
  const preview = await run(env, ['bots', 'update', '--name', BOT, '--dry-run']);
  assert.equal(preview.exitCode, 0);
  assert.equal(preview.result.status, 'preview');
  assert.deepEqual(snapshot(botHome), before);
  const ops = Object.fromEntries(preview.result.payload.bots[0].actions.map((action) => [action.path, action.op]));
  assert.equal(ops['SOUL.md'], 'update');
  assert.equal(ops[`${SKILL_DIR}/SKILL.md`], 'update');
  assert.equal(ops[`${SKILL_DIR}/references/reply-and-handoff.md`], 'update');
  assert.equal(ops[`${SKILL_DIR}/references/memory-protocol.md`], 'unchanged');
  assert.equal(ops[`${SKILL_DIR}/references/verification-checklist.md`], 'unchanged');
  for (const file of TURN_REFERENCES) assert.equal(ops[`${SKILL_DIR}/references/${file}`], 'create');
  assert.equal(ops['MEMORY.md'], 'append-seed');

  const applied = await run(env, ['bots', 'update', '--name', BOT, '--apply']);
  assert.equal(applied.exitCode, 0);
  assert.equal(applied.result.status, 'applied');
  assert.equal(manifestOf(botHome).templateVersion, kitVersion());
  for (const file of ['SKILL.md', 'references/reply-and-handoff.md', ...TURN_REFERENCES.map((name) => `references/${name}`)]) {
    assert.equal(readText(join(botHome, SKILL_DIR, file)), readText(join(kitRoot, SKILL_DIR, file)));
  }
  const soul = readText(join(botHome, 'SOUL.md'));
  assert.doesNotMatch(soul, /never run `\/evc-cmd-code`/u);
  assert.match(soul, /## Command Reference/u);
  assert.match(soul, /`worker-start`/u);
  assert.match(soul, /subagents/u);
  assert.equal(ownedSoul(botHome), owned);
  assert.match(soul, /- Run the smoke suite first\./u);
  const memory = readText(memoryPath);
  for (const line of memoryBefore.split('\n').filter((line) => line.startsWith('- '))) assert.ok(memory.includes(line), line);
  assert.match(memory, /- Acme deploys on Fridays never\./u);
  assert.equal(memory.match(/Read an evc-cmd-\* file only when a Coordinator handoff/gu).length, 1);
  assert.ok(manifestOf(botHome).appliedMemorySeedIds.includes('scoped-command-reference'));
  assert.equal(readText(join(botHome, 'skills', 'acme-deploy', 'SKILL.md')), '# Acme deploy, project edited\n');
  const protectedNow = snapshotProtected(botHome);
  for (const path of Object.keys(untouched).filter((path) => path !== 'MEMORY.md')) {
    assert.equal(protectedNow[path], untouched[path], path);
  }

  const again = await run(env, ['bots', 'update', '--name', BOT, '--apply']);
  assert.equal(again.exitCode, 0);
  assert.ok(again.result.payload.bots[0].actions.every((action) => action.op === 'unchanged'));
  assert.equal(again.result.payload.bots[0].backup, null);
  assert.equal(readText(memoryPath), memory);
});

test('the real kit renders a bounded purpose sentence for the longest project name', async (t) => {
  const { env, botHome } = setup(t);
  assert.equal((await run(env, install(env, '--apply', 'N'.repeat(60)))).exitCode, 0);
  const purpose = purposeSentence(readText(join(botHome, 'SOUL.md')));
  assert.ok(purpose.includes('N'.repeat(60)));
  assert.ok(purpose.length <= 200, `${purpose.length} chars`);
  assert.ok(!purpose.includes('<!--'));
});

test('a .bak copy is listed as orphan and left alone by update --all', async (t) => {
  const { env, botHome } = setup(t);
  await run(env, install(env, '--apply'));
  const copy = `${botHome}.bak-20261214`;
  cpSync(botHome, copy, { recursive: true });
  writeFileSync(skillPath(copy), 'old copy\n');
  const before = snapshot(copy);
  const listed = (await run(env, ['bots', 'list'])).result.payload.bots;
  assert.equal(listed.find((bot) => bot.botHome === copy).state, 'orphan');
  const updated = await run(env, ['bots', 'update', '--all', '--apply']);
  assert.equal(updated.exitCode, 0);
  assert.deepEqual(updated.result.payload.bots.map((bot) => bot.botHome), [botHome]);
  assert.deepEqual(snapshot(copy), before);
  assert.ok(listFiles(copy).length > 0);
});

const coordinatorKit = join(packageRoot, 'bots', 'orca', 'coordinator');
const COORDINATOR = 'boss';
const COORDINATOR_SKILL = 'skills/evc-orca-coordinator';
const installCoordinator = (...rest) => ['bots', 'install', '--template', 'orca-coordinator', '--name', COORDINATOR, ...rest];
const kitSoul = () => readText(join(coordinatorKit, 'SOUL.md'));
const memoryLines = (botHome) => readText(join(botHome, 'MEMORY.md')).split('\n').filter((line) => line.startsWith('- '));
const botNamed = (result, name) => result.payload.bots.find((bot) => bot.name === name);

/** A home with an installed project bot and an Orca-made folder for the Coordinator. */
async function setupBeside(t) {
  const { env, botHome: projectBotHome } = setup(t);
  assert.equal((await run(env, install(env, '--apply'))).exitCode, 0);
  return { env, projectBotHome, botHome: makeBotHome(env, COORDINATOR, { orcaName: 'The Boss' }) };
}

/** The shipped kit as an earlier version: older skill text, block and seed list, one file the kit no longer has. */
function olderCoordinatorKit(env) {
  const copy = join(env.root, 'older-coordinator-kit');
  cpSync(coordinatorKit, copy, { recursive: true });
  const version = JSON.parse(readText(join(copy, 'template.json'))).templateVersion;
  editText(join(copy, 'template.json'), `"${version}"`, '"0.9.0"');
  editText(join(copy, 'SOUL.md'), '- I never approve an owner gate myself.\n', '');
  writeFileSync(join(copy, COORDINATOR_SKILL, 'SKILL.md'), '# Older ability\n');
  writeText(join(copy, COORDINATOR_SKILL, 'references', 'retired.md'), '# Retired\n');
  const seeds = readText(join(copy, 'memory-seed.md')).trimEnd().split('\n');
  writeText(join(copy, 'memory-seed.md'), `${seeds.slice(0, -1).join('\n')}\n`);
  return copy;
}

test('the Coordinator installs beside a project bot, once, and a repeated update changes nothing', async (t) => {
  const { env, projectBotHome, botHome } = await setupBeside(t);
  const projectBotBefore = snapshot(projectBotHome);
  const protectedBefore = snapshotProtected(botHome);
  const before = snapshot(botHome);
  const preview = await run(env, installCoordinator('--dry-run'));
  assert.deepEqual([preview.exitCode, preview.result.status], [0, 'preview']);
  assert.deepEqual(snapshot(botHome), before);

  const applied = await run(env, installCoordinator('--apply'));
  assert.deepEqual([applied.exitCode, applied.result.status], [0, 'applied']);
  assert.equal(readText(join(botHome, 'SOUL.md')), kitSoul());
  assert.deepEqual(snapshot(join(botHome, COORDINATOR_SKILL)), snapshot(join(coordinatorKit, COORDINATOR_SKILL)));
  assert.equal(manifestOf(botHome).project, null);
  assert.deepEqual(snapshotProtected(botHome), protectedBefore);

  const listed = (await run(env, ['bots', 'list'])).result;
  const status = (await run(env, ['bots', 'status', '--all'])).result;
  assert.deepEqual([botNamed(listed, COORDINATOR).project, botNamed(listed, BOT).project.id], [null, 'acme']);
  assert.deepEqual([botNamed(status, COORDINATOR).project, botNamed(status, COORDINATOR).state], [null, 'current']);

  const installed = snapshot(botHome);
  const again = await run(env, installCoordinator('--apply'));
  assert.deepEqual([again.exitCode, again.result.payload.code], [4, 'ALREADY_INSTALLED']);
  const update = await run(env, ['bots', 'update', '--all', '--apply']);
  assert.equal(update.exitCode, 0);
  assert.equal(update.result.payload.bots.length, 2);
  for (const bot of update.result.payload.bots) {
    assert.ok(bot.actions.every((action) => action.op === 'unchanged'), bot.name);
    assert.equal(bot.backup, null);
  }
  assert.deepEqual(snapshot(botHome), installed);
  assert.deepEqual(snapshot(projectBotHome), projectBotBefore);
});

test('update --all brings an outdated Coordinator to the shipped kit and leaves the project bot alone', async (t) => {
  const { env, projectBotHome, botHome } = await setupBeside(t);
  assert.equal((await run(env, installCoordinator('--apply', '--template-dir', olderCoordinatorKit(env)))).exitCode, 0);
  editText(join(botHome, 'SOUL.md'), '# Coordinator\n', '# Coordinator\n\nOwner note.\n');
  writeText(join(botHome, 'skills', 'owner-notes', 'SKILL.md'), '# Owner skill\n');
  const projectBotBefore = snapshot(projectBotHome);
  const seedsBefore = memoryLines(botHome);

  const outdated = botNamed((await run(env, ['bots', 'status', '--all'])).result, COORDINATOR);
  const kit = JSON.parse(readText(join(coordinatorKit, 'template.json')));
  assert.deepEqual(
    [outdated.state, outdated.installedVersion, outdated.availableVersion, outdated.project],
    ['outdated', '0.9.0', kit.templateVersion, null]
  );

  const updated = await run(env, ['bots', 'update', '--all', '--apply']);
  assert.deepEqual([updated.exitCode, updated.result.status], [0, 'applied']);
  const bot = botNamed(updated.result, COORDINATOR);
  assert.deepEqual([bot.fromVersion, bot.toVersion], ['0.9.0', kit.templateVersion]);
  assert.deepEqual(snapshot(join(botHome, COORDINATOR_SKILL)), snapshot(join(coordinatorKit, COORDINATOR_SKILL)));
  assert.equal(readText(join(botHome, 'SOUL.md')), kitSoul().replace('# Coordinator\n', '# Coordinator\n\nOwner note.\n'));
  assert.equal(readText(join(botHome, 'skills', 'owner-notes', 'SKILL.md')), '# Owner skill\n');
  assert.equal(memoryLines(botHome).length, seedsBefore.length + 1);
  for (const line of seedsBefore) assert.ok(memoryLines(botHome).includes(line), line);
  assert.deepEqual(snapshot(projectBotHome), projectBotBefore);
  assert.equal(botNamed((await run(env, ['bots', 'status', '--all'])).result, COORDINATOR).state, 'current');
});

test('update --all --template orca-coordinator updates only the Coordinator, whatever state the project bot is in', async (t) => {
  const { env, projectBotHome, botHome } = await setupBeside(t);
  assert.equal((await run(env, installCoordinator('--apply', '--template-dir', olderCoordinatorKit(env)))).exitCode, 0);
  // Without the filter this edit stops the whole run.
  writeFileSync(skillPath(projectBotHome), 'local edit\n');
  const before = [snapshot(botHome), snapshot(projectBotHome)];
  assert.equal((await run(env, ['bots', 'update', '--all', '--apply'])).exitCode, 4);
  const filtered = ['bots', 'update', '--all', '--template', 'orca-coordinator'];
  const preview = await run(env, [...filtered, '--dry-run']);
  assert.deepEqual([preview.exitCode, preview.result.payload.bots.map((bot) => bot.name)], [0, [COORDINATOR]]);
  assert.deepEqual([snapshot(botHome), snapshot(projectBotHome)], before);

  const updated = await run(env, [...filtered, '--apply']);
  assert.deepEqual([updated.exitCode, updated.result.status], [0, 'applied']);
  assert.deepEqual(updated.result.payload.bots.map((bot) => [bot.name, bot.fromVersion]), [[COORDINATOR, '0.9.0']]);
  assert.equal(botNamed((await run(env, ['bots', 'status', '--all'])).result, COORDINATOR).state, 'current');
  assert.deepEqual(snapshot(projectBotHome), before[1]);
});

test('a local edit stops a Coordinator update, and the whole --all run, until --force', async (t) => {
  const { env, projectBotHome, botHome } = await setupBeside(t);
  await run(env, installCoordinator('--apply'));
  const skill = join(botHome, COORDINATOR_SKILL, 'SKILL.md');
  writeFileSync(skill, 'local edit\n');
  const before = [snapshot(botHome), snapshot(projectBotHome)];
  const blocked = await run(env, ['bots', 'update', '--all', '--apply']);
  assert.deepEqual([blocked.exitCode, blocked.result.payload.code], [4, 'DRIFT_DETECTED']);
  assert.deepEqual(blocked.result.payload.drift, [{ bot: COORDINATOR, path: `${COORDINATOR_SKILL}/SKILL.md`, kind: 'modified' }]);
  assert.deepEqual([snapshot(botHome), snapshot(projectBotHome)], before);

  const forced = await run(env, ['bots', 'update', '--name', COORDINATOR, '--apply', '--force']);
  assert.equal(forced.exitCode, 0);
  assert.equal(readText(skill), readText(join(coordinatorKit, COORDINATOR_SKILL, 'SKILL.md')));
  assert.equal(readText(join(forced.result.payload.bots[0].backup, COORDINATOR_SKILL, 'SKILL.md')), 'local edit\n');
});

test('a Coordinator installed by hand is adopted only with --force, keeping its SOUL.md in the backup and its memory', async (t) => {
  const { env, projectBotHome, botHome } = await setupBeside(t);
  // Before the markers and seed ids: own text in SOUL.md, some seed lines with an older date, one file the kit dropped.
  const handSoul = `${kitSoul().replace(/^<!-- evcrate:managed:.*-->\n/gmu, '')}\n## Owner rules\n\n- Ask before Fridays.\n`;
  const seedTexts = readText(join(coordinatorKit, 'memory-seed.md')).split('\n')
    .map((line) => /^- \[seed:[^\]]+\] (.+)$/u.exec(line)?.[1]).filter(Boolean);
  const present = [...seedTexts.slice(0, 3).map((text) => `- 2026-11-01 ${text}`), '- 2026-10-01 project acme -> bot:Projector A'];
  cpSync(join(coordinatorKit, COORDINATOR_SKILL), join(botHome, COORDINATOR_SKILL), { recursive: true });
  writeFileSync(join(botHome, COORDINATOR_SKILL, 'SKILL.md'), '# Hand-copied ability\n');
  const leftover = writeText(join(botHome, COORDINATOR_SKILL, 'references', 'antigravity-cli-surface.md'), '# Old\n');
  writeText(join(botHome, 'SOUL.md'), handSoul);
  writeText(join(botHome, 'MEMORY.md'), `# Memory\n\n${present.join('\n')}\n`);
  const before = snapshot(botHome);
  const notesBefore = readText(join(botHome, 'memory', 'pitfalls-and-gotchas.md'));
  const projectBotBefore = snapshot(projectBotHome);

  const blocked = await run(env, installCoordinator('--apply'));
  assert.deepEqual([blocked.exitCode, blocked.result.payload.code], [4, 'DRIFT_DETECTED']);
  assert.deepEqual(
    blocked.result.payload.drift.map((item) => item.path).sort(),
    ['SOUL.md', ...listFiles(join(coordinatorKit, COORDINATOR_SKILL)).map((path) => `${COORDINATOR_SKILL}/${path}`)].sort()
  );
  assert.deepEqual(snapshot(botHome), before);

  const adopted = await run(env, installCoordinator('--apply', '--force'));
  assert.deepEqual([adopted.exitCode, adopted.result.status], [0, 'applied']);
  const { backup } = adopted.result.payload.bots[0];
  assert.equal(readText(join(botHome, 'SOUL.md')), kitSoul());
  assert.equal(readText(join(backup, 'SOUL.md')), handSoul);
  assert.equal(readText(join(backup, COORDINATOR_SKILL, 'SKILL.md')), '# Hand-copied ability\n');
  assert.equal(readText(join(backup, 'MEMORY.md')), before['MEMORY.md']);
  const lines = memoryLines(botHome);
  assert.deepEqual(lines.slice(-present.length), present);
  assert.equal(lines.length, seedTexts.length + 1);
  for (const text of seedTexts) assert.equal(lines.filter((line) => line.endsWith(` ${text}`)).length, 1, text);
  assert.equal(readText(leftover), '# Old\n', 'files the kit does not have are left for the owner');
  assert.equal(readText(join(botHome, 'memory', 'pitfalls-and-gotchas.md')), notesBefore);
  assert.deepEqual(snapshot(projectBotHome), projectBotBefore);
  assert.equal(botNamed((await run(env, ['bots', 'status', '--all'])).result, COORDINATOR).state, 'current');
});

test('the built CLI lists bots in a fresh process', (t) => {
  const env = makeTempHome(t);
  const child = spawnSync(process.execPath, [
    join(packageRoot, 'dist', 'cli', 'evcrate.js'), 'bots', 'list', '--json', '--home', env.homeRoot, '--state-home', env.stateRoot
  ], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout).payload.bots, []);
});
