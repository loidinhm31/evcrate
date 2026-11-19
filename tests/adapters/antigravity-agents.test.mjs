import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import {
  createProjectionBuildContext,
  createStagedRoot,
  getProjectionAdapter,
  loadTargetManifestRegistry
} from '../../dist/index.js';
import { parseMarkdownFrontmatter } from '../../dist/adapters/markdown-frontmatter.js';
import { publishFile } from '../../dist/distribution/publication-rules.js';

const repository = process.cwd();
const manifest = loadTargetManifestRegistry(join(repository, '.evcrate/targets/manifest.json')).targets.get('antigravity');

let suiteRoot;
let canonicalFixture;

function buildMinimalSource(root) {
  mkdirSync(join(root, 'agents'), { recursive: true });
  mkdirSync(join(root, 'commands'), { recursive: true });
  mkdirSync(join(root, 'skills/test-skill'), { recursive: true });
  mkdirSync(join(root, 'scripts'), { recursive: true });
  mkdirSync(join(root, 'hooks'), { recursive: true });

  writeFileSync(join(root, 'AGENTS.md'), '# AGENTS.md\nCanonical instructions.\n');
  writeFileSync(join(root, 'settings.json'), JSON.stringify({ hooks: {} }));
  writeFileSync(join(root, 'commands/evc-cmd-sample.md'), '---\ndescription: Sample command\n---\nRun sample.\n');
  writeFileSync(join(root, 'skills/test-skill/SKILL.md'), '---\nname: test-skill\ndescription: Test skill\n---\nUse test skill.\n');
  writeFileSync(join(root, 'scripts/commands_data.yaml'), [
    '- source: evc-cmd-sample.md',
    '  name: /evc-cmd-sample',
    '  path: evc-cmd-sample.md',
    '  description: Sample command',
    '  argument_hint: ""',
    '  category: core',
    ''
  ].join('\n'));
  writeFileSync(join(root, 'scripts/skills_data.yaml'), [
    '- source: test-skill/SKILL.md',
    '  name: test-skill',
    '  path: test-skill/SKILL.md',
    '  description: Test skill',
    '  category: utilities',
    '  has_scripts: false',
    '  has_references: false',
    ''
  ].join('\n'));
}

function buildAntigravity(sourceRoot, t) {
  const stage = createStagedRoot(suiteRoot, '.antigravity-agents-');
  t.after(() => stage.cleanup());
  const context = createProjectionBuildContext(manifest, sourceRoot, stage);
  const adapter = getProjectionAdapter('antigravity');
  adapter.build(context);
  const validation = adapter.validate(context);
  assert.equal(validation.valid, true);
  return stage.path;
}

before(() => {
  suiteRoot = mkdtempSync(join(tmpdir(), 'evcrate-antigravity-agents-'));
  canonicalFixture = join(suiteRoot, 'canonical/.claude');
  buildMinimalSource(canonicalFixture);
  cpSync(join(repository, '.evcrate/source/.claude/agents'), join(canonicalFixture, 'agents'), { recursive: true });
});

after(() => {
  if (suiteRoot) rmSync(suiteRoot, { recursive: true, force: true });
});

test('Antigravity projects all canonical Claude agent actors with valid tiers, YAML tool lists, rewritten paths, and matrix entries', (t) => {
  const staged = buildAntigravity(canonicalFixture, t);
  const projectedAgentsDir = join(staged, '.antigravity/agents');
  const expectedFiles = readdirSync(join(canonicalFixture, 'agents')).filter((f) => f.endsWith('.md')).sort();
  const actualFiles = readdirSync(projectedAgentsDir).filter((f) => f.endsWith('.md')).sort();
  assert.deepEqual(actualFiles, expectedFiles);

  const expectedModels = {
    'evc-brainstormer': 'gemini-4-argon-high',
    'evc-planner': 'gemini-4-argon-high',
    'evc-code-reviewer': 'gemini-4-hydrogen-high',
    'evc-debugger': 'gemini-4-hydrogen-high',
    'evc-fullstack-developer': 'gemini-4-hydrogen-high',
    'evc-ui-ux-designer': 'inherit',
    'evc-tester': 'gemini-3.8-flash-high',
    'evc-git-manager': 'gemini-3.8-flash-high',
    'evc-scout': 'gemini-3.8-flash-high'
  };
  for (const [name, expectedModel] of Object.entries(expectedModels)) {
    const content = readFileSync(join(projectedAgentsDir, `${name}.md`), 'utf8');
    const parsed = parseMarkdownFrontmatter(content);
    assert.equal(parsed.data.name, name);
    assert.equal(parsed.data.model, expectedModel);
    assert.equal(typeof parsed.data.description, 'string');
    assert.ok(parsed.data.description.length > 0);
  }

  // Tool allowlists convert from comma-separated Claude strings into YAML arrays without escalating bash access.
  const gitManager = parseMarkdownFrontmatter(readFileSync(join(projectedAgentsDir, 'evc-git-manager.md'), 'utf8'));
  assert.ok(Array.isArray(gitManager.data.tools));
  assert.ok(gitManager.data.tools.includes('run_command'));
  assert.ok(gitManager.data.tools.includes('read_file'));
  assert.equal(gitManager.data.tools.includes('write_file'), false);

  const projectManager = parseMarkdownFrontmatter(readFileSync(join(projectedAgentsDir, 'evc-project-manager.md'), 'utf8'));
  assert.ok(Array.isArray(projectManager.data.tools));
  assert.ok(projectManager.data.tools.includes('write_file'));
  assert.equal(projectManager.data.tools.includes('run_command'), false);

  // Body references to .claude/ are rewritten to .antigravity/.
  const tester = readFileSync(join(projectedAgentsDir, 'evc-tester.md'), 'utf8');
  assert.ok(tester.includes('.antigravity/skills/test/references/test-principles.md'));
  assert.equal(tester.includes('.claude/'), false);

  // HOME publication preserves agents/evc-*.md under ~/.gemini/config/agents/.
  const published = publishFile(manifest, 'agents/evc-brainstormer.md', readFileSync(join(projectedAgentsDir, 'evc-brainstormer.md')), '/tmp/home/.gemini/config');
  assert.equal(published?.relativePath, 'agents/evc-brainstormer.md');
  assert.match(Buffer.from(published.content).toString('utf8'), /^model: gemini-4-argon-high$/mu);

  // Matrix records each migrated agent actor.
  const matrix = JSON.parse(readFileSync(join(staged, '.antigravity/migration-behavior-matrix.json'), 'utf8'));
  const agentBehaviors = matrix.behaviors.filter((b) => b.kind === 'agent-actor');
  assert.equal(agentBehaviors.length, expectedFiles.length);
  for (const file of expectedFiles) {
    const name = file.slice(0, -3);
    assert.ok(agentBehaviors.some((b) =>
      b.source === file && b.status === 'migrated' && b.target === `agents/${file}` && b.target_name === name
    ));
  }
});

test('Antigravity rejects unsupported agent model tier or empty description', (t) => {
  const badModelRoot = join(suiteRoot, 'bad-model/.claude');
  buildMinimalSource(badModelRoot);
  writeFileSync(join(badModelRoot, 'agents/evc-custom.md'), '---\nname: evc-custom\ndescription: Custom\nmodel: unknown-tier\n---\nBody\n');
  const stage1 = createStagedRoot(suiteRoot, '.bad-model-');
  t.after(() => stage1.cleanup());
  assert.throws(
    () => getProjectionAdapter('antigravity').build(createProjectionBuildContext(manifest, badModelRoot, stage1)),
    (err) => err?.code === 'VALIDATION_INVALID'
  );

  const badDescRoot = join(suiteRoot, 'bad-desc/.claude');
  buildMinimalSource(badDescRoot);
  writeFileSync(join(badDescRoot, 'agents/evc-custom.md'), '---\nname: evc-custom\ndescription: "  "\nmodel: haiku\n---\nBody\n');
  const stage2 = createStagedRoot(suiteRoot, '.bad-desc-');
  t.after(() => stage2.cleanup());
  assert.throws(
    () => getProjectionAdapter('antigravity').build(createProjectionBuildContext(manifest, badDescRoot, stage2)),
    (err) => err?.code === 'VALIDATION_INVALID'
  );
  assert.equal(existsSync(join(stage2.path, '.antigravity/agents/evc-custom.md')), false);
});
