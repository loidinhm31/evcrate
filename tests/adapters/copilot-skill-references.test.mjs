import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createProjectionBuildContext, createStagedRoot, loadTargetManifestRegistry } from '../../dist/index.js';
import { buildCommandMap, convertCommands } from '../../dist/adapters/copilot/commands.js';
import { replaceKnownNames, translatePrompt } from '../../dist/adapters/copilot/prompts.js';

const names = { test: 'evc-test', planning: 'evc-planning', research: 'evc-research' };

test('skill naming preserves domain identifiers while translating explicit skill references', () => {
  const ordinary = [
    '- `test`: Adding or updating tests',
    '- Keywords "test", "spec", "coverage" → prefix = `test`',
    '2. Run `test`',
    'Use `planning` as the database column name.',
    '```js\nconst tasks = { test: `test`, planning: `planning` };\n```',
    'Read https://example.test/skills/test and https://example.test/`test` unchanged.',
  ].join('\n');
  assert.equal(replaceKnownNames(ordinary, names), ordinary);

  const source = 'Activate the `test` skill; use skill `planning`. Use `research` and `planning` skills. Read .claude/skills/test/SKILL.md and [policy](../test/references/test-principles.md).';
  const expected = 'Activate the `evc-test` skill; use skill `evc-planning`. Use `evc-research` and `evc-planning` skills. Read .claude/skills/evc-test/SKILL.md and [policy](../evc-test/references/test-principles.md).';
  assert.equal(replaceKnownNames(source, names), expected);
  assert.equal(replaceKnownNames(expected, names), expected);
});

test('explicit skill lists support Oxford commas without matching unrelated skill-prefixed words', () => {
  assert.equal(
    replaceKnownNames('Use `test`, `research`, and `planning` skills.', names),
    'Use `evc-test`, `evc-research`, and `evc-planning` skills.',
  );
  assert.equal(
    replaceKnownNames('Use `research` skill-based labels and `test` skill-creator inputs.', names),
    'Use `research` skill-based labels and `test` skill-creator inputs.',
  );
});

test('projected command preserves task and commit names beside the renamed test skill', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'evcrate-copilot-skill-identity-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'source');
  mkdirSync(join(source, 'commands'), { recursive: true });
  writeFileSync(join(source, 'commands/evc-cmd-test.md'), '---\ndescription: Validate tests\n---\nUse the `test` skill at `.claude/skills/test/SKILL.md`.\nCommit type is `test`; run the task `test`.\n');
  const stage = createStagedRoot(source, '.copilot-skill-identity-');
  t.after(() => stage.cleanup());
  const registry = loadTargetManifestRegistry(join(process.cwd(), '.evcrate/targets/manifest.json'));
  const context = createProjectionBuildContext(registry.targets.get('copilot'), source, stage);
  const commands = buildCommandMap(context);
  convertCommands(context, commands, (value) => translatePrompt(value, commands, names), []);
  const body = readFileSync(join(stage.path, '.copilot/skills/evc-cmd-test/SKILL.md'), 'utf8');
  assert.ok(body.includes('Use the `evc-test` skill'));
  assert.ok(body.includes('.copilot/skills/evc-test/SKILL.md'));
  assert.ok(body.includes('Commit type is `test`; run the task `test`.'));
});

test('canonical planning command activations and template skill spec translate correctly', () => {
  const planningNames = { ...names, 'template-skill': 'evc-template-skill' };
  const canonicalPlanCommands = [
    'evc-cmd-plan.md',
    'evc-cmd-plan-x-fast.md',
    'evc-cmd-plan-x-hard.md',
    'evc-cmd-plan-x-parallel.md',
    'evc-cmd-plan-x-two.md',
    'evc-cmd-plan-x-cro.md',
  ];
  for (const file of canonicalPlanCommands) {
    const content = readFileSync(join(process.cwd(), '.evcrate/source/.claude/commands', file), 'utf8');
    const translated = translatePrompt(content, {}, planningNames);
    assert.ok(translated.includes('`evc-planning`'), `${file} must translate planning activation to evc-planning`);
    assert.ok(!translated.includes('`planning`'), `${file} must not contain bare \`planning\``);

    // Assert that any referenced planning files use the projected path and actually exist
    const refMatches = [...translated.matchAll(/\.copilot\/skills\/evc-planning\/references\/([A-Za-z0-9_-]+\.md)/g)];
    for (const match of refMatches) {
      const refFile = match[1];
      const diskPath = join(process.cwd(), '.evcrate/source/.copilot/skills/evc-planning/references', refFile);
      assert.ok(existsSync(diskPath), `${file} references ${refFile} which must exist at ${diskPath}`);
    }
  }
  const specContent = readFileSync(join(process.cwd(), '.evcrate/source/.claude/skills/agent_skills_spec.md'), 'utf8');
  const translatedSpec = translatePrompt(specContent, {}, planningNames);
  assert.ok(translatedSpec.includes('`evc-template-skill` skill example'), 'agent_skills_spec.md must translate to evc-template-skill');

  // Verify that the projected reference files and template skill exist in the actual projected tree
  for (const ref of [
    'research-phase.md',
    'codebase-understanding.md',
    'solution-design.md',
    'plan-organization.md',
    'output-standards.md',
    'plan-review.md'
  ]) {
    const refPath = join(process.cwd(), '.evcrate/source/.copilot/skills/evc-planning/references', ref);
    assert.ok(existsSync(refPath), `Projected planning reference must exist: ${refPath}`);
  }
  const templateSkillPath = join(process.cwd(), '.evcrate/source/.copilot/skills/evc-template-skill/SKILL.md');
  assert.ok(existsSync(templateSkillPath), `Projected template skill must exist: ${templateSkillPath}`);
});
