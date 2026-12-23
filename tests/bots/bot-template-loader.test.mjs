import assert from 'node:assert/strict';
import { mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { loadBotTemplate } from '../../dist/bots/bot-template-loader.js';
import { loadRegisteredTemplate, templateNeedsProject } from '../../dist/bots/bot-template-registry.js';
import { copyFixtureTemplate, editText, makeTempHome, readText, throwsCode, writeText } from './bots-test-helpers.mjs';

const SKILL = 'skills/evc-project-implementor';
function kit(t) {
  const env = makeTempHome(t);
  return { env, root: copyFixtureTemplate(join(env.root, 'kit')) };
}
function definition(root) { return JSON.parse(readText(join(root, 'template.json'))); }
function writeDefinition(root, value) { writeText(join(root, 'template.json'), JSON.stringify(value)); }

test('loads the fixture with a deterministic hash that excludes README.md', (t) => {
  const { root } = kit(t);
  const first = loadBotTemplate(root);
  assert.match(first.templateHash, /^sha256:[a-f0-9]{64}$/u);
  assert.deepEqual([...first.files.keys()].sort(), [
    'SOUL.template.md', 'memory-seed.md', `${SKILL}/SKILL.md`, `${SKILL}/references/a.md`
  ]);
  writeText(join(root, 'README.md'), 'docs only');
  assert.equal(loadBotTemplate(root).templateHash, first.templateHash);
});

test('changing only the managed array changes templateHash', (t) => {
  const { root } = kit(t);
  const before = loadBotTemplate(root).templateHash;
  const value = definition(root);
  value.managed[1].blocks = ['never', 'how-i-work'];
  writeDefinition(root, value);
  assert.notEqual(loadBotTemplate(root).templateHash, before);
});

test('rejects targets outside the allowlist', (t) => {
  const { root } = kit(t);
  const original = definition(root);
  for (const target of ['.evcrate/x', 'memory/x', 'AGENTS.md', 'CLAUDE.md', 'bot.json', 'skills/other-name', 'skills/.hidden']) {
    for (const index of [0, 1, 2]) {
      const value = structuredClone(original);
      value.managed[index].target = target;
      writeDefinition(root, value);
      assert.throws(() => loadBotTemplate(root), throwsCode('VALIDATION_INVALID'), `${index}:${target}`);
    }
  }
});

test('rejects unknown keys and a bad version', (t) => {
  const { root } = kit(t);
  const original = definition(root);
  for (const change of [
    (value) => { value.extra = 1; }, (value) => { value.managed[0].extra = 1; },
    (value) => { value.templateVersion = '1.0'; }, (value) => { value.schemaVersion = 2; },
    (value) => { value.managed[1].blocks = []; }, (value) => { value.managed[0].mode = 'copy'; }
  ]) {
    const value = structuredClone(original);
    change(value);
    writeDefinition(root, value);
    assert.throws(() => loadBotTemplate(root), throwsCode('VALIDATION_INVALID'));
  }
});

test('rejects symlinked files and directories as unsafe paths', (t) => {
  for (const link of [`${SKILL}/linked.md`, `${SKILL}/linked-dir`]) {
    const { env, root } = kit(t);
    writeText(join(env.root, 'outside', 'x.md'), 'x');
    symlinkSync(join(env.root, 'outside', link.endsWith('.md') ? 'x.md' : ''), join(root, link));
    assert.throws(() => loadBotTemplate(root), throwsCode('PATH_UNSAFE'), link);
  }
});

test('rejects dot entries, oversize files and too many files', (t) => {
  for (const [path, content] of [[`${SKILL}/.env`, 'x'], [`${SKILL}/big.md`, 'x'.repeat(256 * 1024 + 1)]]) {
    const { root } = kit(t);
    writeText(join(root, path), content);
    assert.throws(() => loadBotTemplate(root), throwsCode('VALIDATION_INVALID'), path);
  }
  const { root } = kit(t);
  mkdirSync(join(root, SKILL, 'many'), { recursive: true });
  for (let index = 0; index < 65; index += 1) writeText(join(root, SKILL, 'many', `${index}.md`), 'x');
  assert.throws(() => loadBotTemplate(root), throwsCode('VALIDATION_INVALID', /64 files/u));
});

test('rejects a missing source', (t) => {
  const { root } = kit(t);
  rmSync(join(root, 'memory-seed.md'));
  assert.throws(() => loadBotTemplate(root), throwsCode('VALIDATION_INVALID'));
});

test('registry: unknown ids, and template-dir id mismatch', (t) => {
  const { env, root } = kit(t);
  const load = (templateId, templateDir) => loadRegisteredTemplate({ templateId, packageRoot: env.packageRoot, templateDir });
  assert.throws(() => load('nope'), throwsCode('CAPABILITY_UNSUPPORTED', /unknown bot template/u));
  assert.throws(() => load('nope', root), throwsCode('CAPABILITY_UNSUPPORTED'));
  assert.throws(() => load('__proto__'), throwsCode('CAPABILITY_UNSUPPORTED'));
  assert.equal(load('orca-project-bot', root).definition.templateId, 'orca-project-bot');
  editText(join(root, 'template.json'), '"orca-project-bot"', '"other-bot"');
  assert.throws(() => load('orca-project-bot', root), throwsCode('VALIDATION_INVALID'));
});

test('registry: the Coordinator is bundled and is the only template without a project', () => {
  const template = loadRegisteredTemplate({ templateId: 'orca-coordinator', packageRoot: join(import.meta.dirname, '..', '..') });
  assert.equal(template.definition.templateId, 'orca-coordinator');
  assert.equal(templateNeedsProject('orca-coordinator'), false);
  for (const id of ['orca-project-bot', 'nope', '__proto__', 'constructor']) assert.equal(templateNeedsProject(id), true, id);
});

test('the shipped project-bot kit loads and renders under the loader rules', async () => {
  const { renderTemplateContent } = await import('../../dist/bots/bot-change-plan.js');
  const template = loadRegisteredTemplate({ templateId: 'orca-project-bot', packageRoot: join(import.meta.dirname, '..', '..') });
  const content = renderTemplateContent(template, {
    'bot.name': 'b'.repeat(63), 'project.id': 'acme', 'project.name': 'n'.repeat(60), 'project.root': '/srv/acme',
    'project.defaultBranch': 'main', 'project.stack': 'node'
  });
  assert.deepEqual(content.soul.ids, ['how-i-work', 'never']);
  assert.ok(content.seeds.length > 0);
  assert.ok(content.files.has('skills/evc-project-implementor/SKILL.md'));
});
