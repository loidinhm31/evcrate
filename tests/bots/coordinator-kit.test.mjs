/** The real Coordinator kit as a bot template without a project. Plans run on temp bot homes only. */
import assert from 'node:assert/strict';
import { cpSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { applyBotPlans } from '../../dist/bots/bot-apply-transaction.js';
import { planInstall } from '../../dist/bots/bot-install-plan.js';
import { botsStatus, listBots } from '../../dist/bots/bot-inventory.js';
import { readBotManifest } from '../../dist/bots/bot-manifest.js';
import { parseMemorySeed } from '../../dist/bots/bot-memory-seed.js';
import { loadBotTemplate } from '../../dist/bots/bot-template-loader.js';
import { planUpdate } from '../../dist/bots/bot-update-plan.js';
import {
  editText, fixedClock, makeBotHome, makeTempHome, readText, snapshot, snapshotProtected, throwsCode, writeText
} from './bots-test-helpers.mjs';

const kitRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'bots', 'orca', 'coordinator');
const SKILL = 'skills/evc-orca-coordinator';
const DATE = '2026-12-14';
const SEED_IDS = [
  'merge-into-source-worktree', 'verify-and-advance', 'release-settled-workers', 'coordination-ability',
  'project-bot-memory-line', 'command-by-path', 'resolve-project-bot'
];
const seeds = parseMemorySeed(readText(join(kitRoot, 'memory-seed.md')));
const kitSoul = readText(join(kitRoot, 'SOUL.md'));
const soulWithoutMarkers = kitSoul.replace(/^<!-- evcrate:managed:.*-->\n/gmu, '');

function coordinatorHome(t) {
  const env = makeTempHome(t);
  cpSync(kitRoot, join(env.packageRoot, 'bots', 'orca', 'coordinator'), { recursive: true });
  return { env, botHome: makeBotHome(env, 'coordinator') };
}
const install = (botHome, overrides = {}) => planInstall({
  name: 'coordinator', botHome, template: loadBotTemplate(kitRoot), project: null, now: fixedClock, force: false, ...overrides
});
const update = (botHome, template, force = false) => planUpdate({ botHome, template, now: fixedClock, force });
const apply = (env, plan) => applyBotPlans([plan], { stateRoot: env.stateRoot, now: fixedClock });
const memoryLines = (botHome) => readText(join(botHome, 'MEMORY.md')).split('\n').filter((line) => line.startsWith('- '));

/** A Coordinator set up by hand from the kit before it had markers and seed ids. */
function handInstalled(t, memory) {
  const { env, botHome } = coordinatorHome(t);
  cpSync(join(kitRoot, SKILL), join(botHome, SKILL), { recursive: true });
  writeText(join(botHome, 'SOUL.md'), soulWithoutMarkers);
  writeText(join(botHome, 'MEMORY.md'), memory);
  return { env, botHome };
}

test('the kit loads as orca-coordinator 1.2.0', () => {
  const { definition, files } = loadBotTemplate(kitRoot);
  assert.equal(definition.templateId, 'orca-coordinator');
  assert.equal(definition.templateVersion, '1.2.0');
  assert.deepEqual(definition.managed, [
    { mode: 'replace', source: SKILL, target: SKILL },
    { mode: 'managed-blocks', source: 'SOUL.md', target: 'SOUL.md', blocks: ['how-i-work', 'never'] },
    { mode: 'seed-append', source: 'memory-seed.md', target: 'MEMORY.md' }
  ]);
  assert.ok(files.has(`${SKILL}/SKILL.md`));
  assert.ok(!files.has('README.md'));
  assert.deepEqual(seeds.map((seed) => seed.id), SEED_IDS);
});

test('the ability launches with the route effort and gates on its receipt', () => {
  const ability = readText(join(kitRoot, SKILL, 'SKILL.md'));
  for (const part of [
    '`worker-show`, `worker-stop`',
    'orca agent models --agent <harness> --environment local --json',
    '[--model <model>] [--effort <level>] --worktree <placement>',
    'orca orchestration worker-show --dispatch <id> --environment local --json --full',
    'a missing or `null` value is a mismatch',
    '| confirmed suffix | set, equal or not | stop before launch',
    '| unconfirmed suffix | set | stop before launch',
    'verified at launch only',
    'no effort configured; ran at',
    'effort: configured=<X|none> effective=<v|null> runtime=<v|not reported>',
    'A new role step always gets a fresh worker.',
    'passes the same `--model` and `--effort`',
    'the installed selector may be older: publish EVCrate to every installed HOME target.'
  ]) assert.ok(ability.includes(part), part);
  assert.doesNotMatch(ability, /A receipt that splits a routed/u);

  const terminal = readText(join(kitRoot, SKILL, 'references', 'terminal-workers.md'));
  assert.match(terminal, /orca agent launch --environment local .*\[--model <model>\] \[--effort <level>\]/u);
  assert.match(terminal, /requested, not confirmed.*only exception to "confirmed or stopped"/u);
  const wake = terminal.split("## Receipt and wake (SKILL steps 7 and 8)")[1]?.split("\n## ")[0] ?? "";
  assert.match(wake, /read `worker-show` again before you accept `worker_done`/u);
  assert.match(wake, /equal to `X` is `verified`/u);
  assert.match(wake, /different value is a mismatch.*reject the result.*keep the gate open/u);
  assert.match(wake, /still absent keeps the status of step 7/u);
});

test('the ability moves a quota stop along the configured fallback chain and nothing else', () => {
  const ability = readText(join(kitRoot, SKILL, 'SKILL.md'));
  const section = ability.split('\n## Quota fallback\n')[1]?.split('\n## ')[0] ?? '';
  for (const part of [
    'uses `effort`, `fallbacks` or `onQuotaExhausted`, the installed selector may be older',
    '**Fallback chain.** For a role route, the chain is `worker`, then each entry of `fallbacks` in order',
    'The one exception is a refusal that is a quota stop: follow [Quota fallback](#quota-fallback).',
    'A quota fallback is not a retry: it is a new task on the next configured route.',
    'fallback: from=<harness>/<model|default> to=<harness>/<model|default>|native|stop'
  ]) assert.ok(ability.includes(part), part);
  assert.match(section, /HTTP 429/u);
  assert.match(section, /A refused effort, an unknown model, a sign-in or permission prompt, a configuration error, a failed test or any error you cannot place is not a quota stop/u);
  assert.match(section, /Stop the worker if it still runs \(`worker-stop`\), and wait until `worker-show` shows it settled/u);
  assert.match(section, /Rebuild the spec for the new route's harness \(steps 5a and 5b/u);
  assert.match(section, /Gate the new worker with steps 7 and 8 on its own route/u);
  assert.match(section, /`onQuotaExhausted` `native` runs the step as a native subagent.*`stop` stops the step/u);
  assert.match(section, /A project-bot turn has no chain/u);

  const soul = readText(join(kitRoot, 'SOUL.md'));
  assert.match(soul, /The quota fallback chain in `orchestration.json` is the only route change I make without asking, and I report it./u);
  assert.match(readText(join(kitRoot, SKILL, 'references', 'terminal-workers.md')), /quota fallback\]\(\.\.\/SKILL\.md#quota-fallback\) launches a new terminal/u);
});

test('project-bot discovery ignores status entries without a project', () => {
  const text = readText(join(kitRoot, SKILL, 'references', 'project-bot-implementor.md'));
  const rule = text.split('\n').find((line) => line.startsWith('- Drop entries of `payload.bots[]`'));
  assert.match(rule, /`state` is `orphan`.* or whose `project` is `null`.*whatever their `state`/u);
  assert.match(text, /a memory line without an entry/u);
});

test('a fresh install needs no project and applies cleanly', (t) => {
  const { env, botHome } = coordinatorHome(t);
  const before = snapshotProtected(botHome);
  const plan = install(botHome);
  assert.equal(plan.conflict, undefined);
  assert.deepEqual(plan.drift, []);
  apply(env, plan);

  const manifest = readBotManifest(botHome);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.project, null);
  assert.equal(manifest.templateId, 'orca-coordinator');
  assert.deepEqual(manifest.appliedMemorySeedIds, SEED_IDS);
  assert.equal(readText(join(botHome, 'SOUL.md')), kitSoul);
  assert.deepEqual(snapshot(join(botHome, SKILL)), snapshot(join(kitRoot, SKILL)));
  assert.deepEqual(memoryLines(botHome), seeds.map((seed) => `- ${DATE} ${seed.text}`));
  assert.deepEqual(snapshotProtected(botHome), before);

  const [listed] = listBots(env).payload.bots;
  const [status] = botsStatus(env, {}).payload.bots;
  assert.equal(listed.project, null);
  assert.equal(status.project, null);
  assert.deepEqual([status.state, status.drift], ['current', []]);
});

test('a second plan at the same version changes nothing', (t) => {
  const { env, botHome } = coordinatorHome(t);
  apply(env, install(botHome));
  const plan = update(botHome, loadBotTemplate(kitRoot));
  assert.deepEqual([plan.writes, plan.deletes, plan.manifestWrite], [[], [], null]);
  assert.equal(install(botHome).conflict, 'ALREADY_INSTALLED');
});

test('an update from 1.2.0 to a changed kit keeps owner text and needs no project', (t) => {
  const { env, botHome } = coordinatorHome(t);
  apply(env, install(botHome));
  editText(join(botHome, 'SOUL.md'), '# Coordinator\n', '# Coordinator\n\nOwner note.\n');
  writeText(join(botHome, 'skills', 'null-notes', 'SKILL.md'), '# Owner skill\n');

  const changed = join(env.root, 'changed-kit');
  cpSync(kitRoot, changed, { recursive: true });
  editText(join(changed, 'template.json'), '"1.2.0"', '"1.3.0"');
  editText(join(changed, 'SOUL.md'), '## Never\n\n', '## Never\n\n- I never skip the ledger.\n');
  editText(join(changed, 'memory-seed.md'), '- [seed:', '- [seed:added-later] A later fact.\n- [seed:');
  editText(join(changed, SKILL, 'SKILL.md'), '\n# ', '\nChanged.\n\n# ');
  rmSync(join(changed, SKILL, 'references', 'workflow-map.md'));
  writeText(join(changed, SKILL, 'references', 'added.md'), '# Added\n');

  const plan = update(botHome, loadBotTemplate(changed));
  assert.equal(plan.conflict, undefined);
  assert.deepEqual([plan.fromVersion, plan.toVersion], ['1.2.0', '1.3.0']);
  assert.deepEqual(plan.deletes, [`${SKILL}/references/workflow-map.md`]);
  apply(env, plan);

  assert.deepEqual(snapshot(join(botHome, SKILL)), snapshot(join(changed, SKILL)));
  assert.ok(existsSync(join(botHome, 'skills', 'null-notes', 'SKILL.md')));
  const soul = readText(join(botHome, 'SOUL.md'));
  assert.match(soul, /Owner note\./u);
  assert.match(soul, /- I never skip the ledger\./u);
  assert.deepEqual(memoryLines(botHome), [`- ${DATE} A later fact.`, ...seeds.map((seed) => `- ${DATE} ${seed.text}`)]);
  const manifest = readBotManifest(botHome);
  assert.deepEqual([manifest.templateVersion, manifest.project], ['1.3.0', null]);
});

test('a Coordinator installed by hand conflicts without force', (t) => {
  const { botHome } = handInstalled(t, '# Memory\n\n- 2026-11-01 Owner fact.\n');
  const before = snapshot(botHome);
  const plan = install(botHome);
  assert.equal(plan.conflict, 'DRIFT_DETECTED');
  assert.ok(plan.drift.some((item) => item.path === 'SOUL.md'));
  assert.ok(plan.drift.some((item) => item.path === `${SKILL}/SKILL.md`));
  assert.deepEqual([plan.writes, plan.manifestWrite], [[], null]);
  assert.deepEqual(snapshot(botHome), before);
});

test('force takes over a hand-made install without repeating its seed lines', (t) => {
  const present = [...seeds.slice(0, 5).map((seed) => `- 2026-11-01 ${seed.text}`), '- 2026-10-01 project acme -> bot:worker'];
  const { env, botHome } = handInstalled(t, `# Memory\n\n${present.join('\n')}\n`);
  const plan = install(botHome, { force: true });
  assert.equal(plan.conflict, undefined);
  apply(env, plan);

  assert.equal(readText(join(botHome, 'SOUL.md')), kitSoul);
  assert.deepEqual(memoryLines(botHome), [...seeds.slice(5).map((seed) => `- ${DATE} ${seed.text}`), ...present]);
  const manifest = readBotManifest(botHome);
  assert.equal(manifest.project, null);
  assert.deepEqual([...manifest.appliedMemorySeedIds].sort(), [...SEED_IDS].sort());
});

test('a template that names the project fails without one', (t) => {
  const { env, botHome } = coordinatorHome(t);
  const template = loadBotTemplate(env.templateRoot);
  assert.throws(() => install(botHome, { template }), throwsCode('VALIDATION_INVALID', /needs a project for \{\{project\./u));

  const changed = join(env.root, 'changed-kit');
  cpSync(kitRoot, changed, { recursive: true });
  editText(join(changed, 'SOUL.md'), '## Never\n\n', '## Never\n\n- I never leave {{project.name}}.\n');
  apply(env, install(botHome));
  assert.throws(() => update(botHome, loadBotTemplate(changed)), throwsCode('VALIDATION_INVALID', /project\.name/u));
});
