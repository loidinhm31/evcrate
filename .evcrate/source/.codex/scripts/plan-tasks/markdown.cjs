'use strict';

const { assert } = require('./validation.cjs');
const START = '<!-- evcrate-progress:start -->';
const END = '<!-- evcrate-progress:end -->';
const MARKER = /<!-- evcrate-task:([a-z0-9]+(?:-[a-z0-9]+)*) -->/g;
function lines(text) { return text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').split('\n'); }
function blocks(text) {
  const rows = lines(text);
  const found = [];
  let opened = null;
  rows.forEach((line, index) => {
    if (!opened) {
      const match = /^ {0,3}(`{3,}|~{3,})([^\r\n]*)$/.exec(line);
      if (match) opened = { start: index, marker: match[1][0], length: match[1].length, language: match[2].trim() };
    } else if (new RegExp(`^ {0,3}${opened.marker}{${opened.length},}\\s*$`).test(line)) {
      found.push({ ...opened, end: index, body: rows.slice(opened.start + 1, index).join('\n') });
      opened = null;
    }
  });
  assert(!opened, 'SPEC_INVALID', 'Unclosed Markdown fence');
  return found;
}
function prose(text) {
  const rows = lines(text);
  for (const block of blocks(text)) for (let index = block.start; index <= block.end; index++) rows[index] = '';
  return rows.join('\n');
}
function progressRange(text) {
  const rows = lines(text);
  const starts = rows.flatMap((line, i) => line === START ? [i] : []);
  const ends = rows.flatMap((line, i) => line === END ? [i] : []);
  assert(starts.length <= 1 && ends.length === starts.length &&
    (!starts.length || starts[0] < ends[0]), 'SPEC_INVALID', 'Conflicting managed progress markers');
  return starts.length ? [starts[0], ends[0]] : null;
}
function overviewSemantic(text) {
  let rows = lines(text);
  const range = progressRange(text);
  if (range) rows.splice(range[0] + 1, range[1] - range[0] - 1);
  if (rows[0] === '---') {
    const end = rows.indexOf('---', 1);
    assert(end !== -1, 'SPEC_INVALID', 'Unclosed overview YAML frontmatter');
    rows = rows.filter((line, i) => !(i > 0 && i < end && /^status\s*:/.test(line)));
  }
  return rows.join('\n');
}
function phaseSemantic(text) {
  const fenced = blocks(text);
  return lines(text).map((line, i) => {
    if (fenced.some(block => i >= block.start && i <= block.end)) return line;
    MARKER.lastIndex = 0;
    if (MARKER.test(line)) return line.replace(/^(\s*[-*+]\s+\[)[ xX](\])/, '$1 $2');
    return line;
  }).join('\n');
}
module.exports = { START, END, MARKER, lines, blocks, prose, progressRange, overviewSemantic, phaseSemantic };
