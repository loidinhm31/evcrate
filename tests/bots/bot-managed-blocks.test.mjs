import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodeText, hashBlockInterior, mergeSoul, parseManagedBlocks
} from '../../dist/bots/bot-managed-blocks.js';
import { throwsCode } from './bots-test-helpers.mjs';

const IDS = ['one', 'two'];
const start = (id) => `<!-- evcrate:managed:start id="${id}" -->`;
const end = (id) => `<!-- evcrate:managed:end id="${id}" -->`;
const doc = `head\r\n\n${start('one')}\nA\n${end('one')}\nbetween  \n${start('two')}\nB\n${end('two')}`;

test('parses declared blocks in order, with the last marker at end of file', () => {
  const blocks = parseManagedBlocks(doc, IDS);
  assert.deepEqual(blocks.map((block) => [block.id, block.interior]), [['one', 'A\n'], ['two', 'B\n']]);
  assert.match(hashBlockInterior('A\n'), /^[a-f0-9]{64}$/u);
});

test('replaces interiors and keeps every other byte', () => {
  const bytes = Buffer.from(`\uFEFF${doc}\ntail é`, 'utf8');
  const text = decodeText(bytes);
  const parsed = (source) => ({ text: source, blocks: parseManagedBlocks(source, IDS) });
  const next = mergeSoul(parsed(text), parsed(doc.replace('A\n', 'new\nlines\n')));
  assert.deepEqual(Buffer.from(next, 'utf8'), Buffer.from(bytes.toString('utf8').replace('A\n', 'new\nlines\n'), 'utf8'));
});

test('detects every corruption case', () => {
  const cases = {
    'missing end': doc.replace(end('one'), ''),
    'duplicate id': `${doc}\n${start('one')}\nx\n${end('one')}\n`,
    'swapped order': doc.replaceAll('"one"', '"tmp"').replaceAll('"two"', '"one"').replaceAll('"tmp"', '"two"'),
    nested: doc.replace('A\n', `${start('two')}\nA\n`),
    'undeclared id': `${doc}\n${start('three')}\nx\n${end('three')}\n`,
    'extra spaces': doc.replace(start('one'), `  ${start('one')}`),
    'trailing space': doc.replace(end('two'), `${end('two')} `),
    'stray marker': `<!-- evcrate:managed:begin id="one" -->\n${doc}`,
    'end without start': doc.replace(start('one'), ''),
    'no blocks': 'plain text'
  };
  for (const [label, text] of Object.entries(cases)) assert.equal(parseManagedBlocks(text, IDS), null, label);
});

test('rejects bytes that are not UTF-8', () => {
  assert.throws(() => decodeText(Uint8Array.of(0xff, 0x00)), throwsCode('VALIDATION_INVALID'));
});
