import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shellQuote } from '../../dist/distribution/publication-rules.js';

test('win32: never emits single quotes (cmd.exe passes them literally to node argv)', () => {
  assert.equal(shellQuote('C:\\Users\\loidi\\.gemini\\config\\hooks\\scout-block.cjs', 'win32'),
    'C:/Users/loidi/.gemini/config/hooks/scout-block.cjs');
  assert.equal(shellQuote('C:\\Users\\Jane Doe\\.gemini\\config\\hooks\\scout-block.cjs', 'win32'),
    '"C:/Users/Jane Doe/.gemini/config/hooks/scout-block.cjs"');
  assert.equal(shellQuote("C:\\Users\\o'brien\\hooks\\a.cjs", 'win32'), '"C:/Users/o\'brien/hooks/a.cjs"');
});

test('posix: keeps single-quote shell quoting', () => {
  assert.equal(shellQuote('/home/u/.gemini/config/hooks/a.cjs', 'linux'), '/home/u/.gemini/config/hooks/a.cjs');
  assert.equal(shellQuote('/home/a b/hooks/a.cjs', 'linux'), "'/home/a b/hooks/a.cjs'");
  assert.equal(shellQuote("/home/o'b/a.cjs", 'darwin'), "'/home/o'\\''b/a.cjs'");
});
