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

test('Antigravity projects all canonical Claude agent actors with mapped model tiers, single native tools, least-privilege defaults, and matrix entries', (t) => {
  const staged = buildAntigravity(canonicalFixture, t);
  const projectedAgentsDir = join(staged, '.antigravity/agents');
  const expectedFiles = readdirSync(join(canonicalFixture, 'agents')).filter((f) => f.endsWith('.md')).sort();
  const actualFiles = readdirSync(projectedAgentsDir).filter((f) => f.endsWith('.md')).sort();
  assert.deepEqual(actualFiles, expectedFiles);

  const legacyToolNames = new Set([
    'view_file', 'grep_search', 'find_by_name', 'list_dir',
    'replace_file_content', 'multi_replace_file_content', 'write_to_file'
  ]);
  const expectedAgents = {
    'evc-brainstormer': { model: 'pro', tools: ['read_file', 'write_file', 'run_command', 'manage_task', 'search_web'] },
    'evc-code-reviewer': { model: 'pro', tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'] },
    'evc-copywriter': { model: 'pro', tools: ['read_file', 'edit_file', 'write_file', 'search_web'] },
    'evc-database-admin': { model: 'pro', tools: ['read_file', 'write_file', 'run_command', 'manage_task'] },
    'evc-debugger': { model: 'pro', tools: ['read_file', 'write_file', 'run_command', 'manage_task'] },
    'evc-docs-manager': { model: 'flash', tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'] },
    'evc-fullstack-developer': { model: 'pro', tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task'] },
    'evc-git-manager': { model: 'flash', tools: ['read_file', 'run_command', 'manage_task'] },
    'evc-journal-writer': { model: 'flash', tools: ['read_file', 'write_file'] },
    'evc-mcp-manager': { model: 'flash', tools: ['read_file', 'run_command', 'manage_task'] },
    'evc-planner': { model: 'pro', tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task', 'search_web'] },
    'evc-project-manager': { model: 'flash', tools: ['read_file', 'edit_file', 'write_file', 'search_web', 'manage_task'] },
    'evc-researcher': { model: 'flash', tools: ['read_file', 'write_file', 'run_command', 'manage_task', 'search_web'] },
    'evc-scout': { model: 'flash', tools: ['read_file', 'search_web', 'run_command', 'manage_task'] },
    'evc-scout-external': { model: 'flash', tools: ['read_file', 'search_web', 'run_command', 'manage_task'] },
    'evc-tester': { model: 'flash', tools: ['read_file', 'run_command', 'manage_task'] },
    'evc-ui-ux-designer': { model: 'inherit', tools: ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task', 'search_web'] }
  };
  assert.deepEqual(Object.keys(expectedAgents).sort(), expectedFiles.map((file) => file.slice(0, -3)).sort());

  for (const [name, expected] of Object.entries(expectedAgents)) {
    const content = readFileSync(join(projectedAgentsDir, `${name}.md`), 'utf8');
    const parsed = parseMarkdownFrontmatter(content);
    assert.equal(parsed.data.name, name);
    assert.equal(parsed.data.model, expected.model, `${name} model mismatch`);
    assert.match(content.split('---')[1], new RegExp(`^model: ${expected.model}$`, 'mu'), `${name} frontmatter must emit mapped model`);
    assert.equal(typeof parsed.data.description, 'string');
    assert.ok(parsed.data.description.length > 0);
    assert.deepEqual(parsed.data.tools, expected.tools, `${name} tools mismatch`);
    assert.equal(new Set(parsed.data.tools).size, parsed.data.tools.length, `${name} duplicate tool entry`);
    for (const tool of parsed.data.tools) {
      assert.equal(legacyToolNames.has(tool), false, `${name} emitted legacy tool ${tool}`);
    }
  }

  // Least-privilege separation across explicit and defaulted agents.
  const gitManager = parseMarkdownFrontmatter(readFileSync(join(projectedAgentsDir, 'evc-git-manager.md'), 'utf8'));
  assert.equal(gitManager.data.tools.includes('write_file'), false);
  assert.equal(gitManager.data.tools.includes('edit_file'), false);

  const projectManager = parseMarkdownFrontmatter(readFileSync(join(projectedAgentsDir, 'evc-project-manager.md'), 'utf8'));
  assert.equal(projectManager.data.tools.includes('run_command'), false);

  const testerParsed = parseMarkdownFrontmatter(readFileSync(join(projectedAgentsDir, 'evc-tester.md'), 'utf8'));
  assert.equal(testerParsed.data.tools.includes('edit_file'), false);
  assert.equal(testerParsed.data.tools.includes('write_file'), false);

  const journalParsed = parseMarkdownFrontmatter(readFileSync(join(projectedAgentsDir, 'evc-journal-writer.md'), 'utf8'));
  assert.equal(journalParsed.data.tools.includes('run_command'), false);
  assert.equal(journalParsed.data.tools.includes('search_web'), false);

  // Body references to .claude/ are rewritten to .antigravity/.
  const tester = readFileSync(join(projectedAgentsDir, 'evc-tester.md'), 'utf8');
  assert.ok(tester.includes('.antigravity/skills/test/references/test-principles.md'));
  assert.equal(tester.includes('.claude/'), false);

  // HOME publication preserves agents/evc-*.md under ~/.gemini/config/agents/ with mapped models.
  for (const [name, expectedModel] of [['evc-brainstormer', 'pro'], ['evc-tester', 'flash'], ['evc-ui-ux-designer', 'inherit']]) {
    const published = publishFile(manifest, `agents/${name}.md`, readFileSync(join(projectedAgentsDir, `${name}.md`)), '/tmp/home/.gemini/config');
    assert.equal(published?.relativePath, `agents/${name}.md`);
    assert.match(Buffer.from(published.content).toString('utf8').split('---')[1], new RegExp(`^model: ${expectedModel}$`, 'mu'));
  }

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

test('Antigravity preserves explicit empty tool allowlist, omitted model, and fallback tools for unknown custom agents', (t) => {
  const customRoot = join(suiteRoot, 'custom-tools/.claude');
  buildMinimalSource(customRoot);
  writeFileSync(join(customRoot, 'agents/evc-empty-tools.md'), '---\nname: evc-empty-tools\ndescription: Empty tools\nmodel: sonnet\ntools: []\n---\nBody\n');
  writeFileSync(join(customRoot, 'agents/evc-custom-default.md'), '---\nname: evc-custom-default\ndescription: Default tools\nmodel: opus\n---\nBody\n');
  writeFileSync(join(customRoot, 'agents/evc-omitted-model.md'), '---\nname: evc-omitted-model\ndescription: Omitted model\n---\nBody\n');
  const staged = buildAntigravity(customRoot, t);
  const emptyParsed = parseMarkdownFrontmatter(readFileSync(join(staged, '.antigravity/agents/evc-empty-tools.md'), 'utf8'));
  assert.deepEqual(emptyParsed.data.tools, []);
  assert.equal(emptyParsed.data.model, 'pro');

  const defaultParsed = parseMarkdownFrontmatter(readFileSync(join(staged, '.antigravity/agents/evc-custom-default.md'), 'utf8'));
  assert.deepEqual(defaultParsed.data.tools, ['read_file', 'edit_file', 'write_file', 'run_command', 'manage_task', 'search_web']);
  assert.equal(defaultParsed.data.model, 'pro');

  const omittedRaw = readFileSync(join(staged, '.antigravity/agents/evc-omitted-model.md'), 'utf8');
  const omittedParsed = parseMarkdownFrontmatter(omittedRaw);
  assert.equal(omittedParsed.data.model, undefined);
  assert.doesNotMatch(omittedRaw.split('---')[1], /^model\s*:/mu);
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
