import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { assertPlaceholderValue, extractPurposeSentence, renderSoulTemplate } from '../../dist/bots/bot-soul-renderer.js';
import { fixtureTemplate, readText, throwsCode } from './bots-test-helpers.mjs';

const values = {
  'bot.name': 'projector-a', 'project.id': 'acme', 'project.name': 'n'.repeat(60), 'project.root': '/srv/acme',
  'project.defaultBranch': 'main', 'project.stack': 'node'
};
const template = readText(join(fixtureTemplate, 'SOUL.template.md'));

test('renders every placeholder and keeps a short purpose sentence', () => {
  const soul = renderSoulTemplate(template, values);
  assert.ok(!soul.includes('{{'));
  const expected = soul.split(/\n\n/u).find((paragraph) => paragraph.trim() && !paragraph.startsWith('#'));
  assert.equal(extractPurposeSentence(soul), expected);
  assert.ok(extractPurposeSentence(soul).length <= 200);
  assert.ok(!extractPurposeSentence(soul).includes('<!--'));
});

test('rejects leftover placeholders', () => {
  assert.throws(() => renderSoulTemplate('{{project.owner}}', values), throwsCode('VALIDATION_INVALID'));
});

test('without a project, bot.name still renders and a project placeholder is refused', () => {
  const botOnly = { 'bot.name': 'coordinator' };
  assert.equal(renderSoulTemplate('# {{bot.name}}\n', botOnly), '# coordinator\n');
  for (const name of Object.keys(values).filter((key) => key.startsWith('project.'))) {
    assert.throws(() => renderSoulTemplate(`x {{${name}}}`, botOnly), throwsCode('VALIDATION_INVALID', /needs a project/u), name);
  }
});

test('rejects values that could break a line or inject markers', () => {
  for (const value of ['', ' x', 'a\nb', 'a\rb', 'a\tb', 'a\u2028b', 'a\u2029b', 'a<!--', 'a-->', '{{x', 'x}}', 7]) {
    assert.throws(() => assertPlaceholderValue(value, 'v'), throwsCode('VALIDATION_INVALID'), JSON.stringify(value));
  }
  assert.throws(() => assertPlaceholderValue('x'.repeat(61), 'name', 60), throwsCode('VALIDATION_INVALID'));
  assert.equal(assertPlaceholderValue('é'.repeat(60), 'name', 60).length, 60);
});

test('rejects a purpose sentence that is too long or holds a comment', () => {
  for (const text of [`# T\n\n${'x'.repeat(201)}\n`, '# T\n\nhi <!-- c -->\n', '# T\n']) {
    assert.throws(() => extractPurposeSentence(text), throwsCode('VALIDATION_INVALID'));
  }
});
