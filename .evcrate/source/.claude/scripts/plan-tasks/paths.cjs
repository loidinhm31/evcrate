'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { TextDecoder } = require('node:util');
const { assert, text, fail } = require('./validation.cjs');

function relative(value, code = 'PATH_UNSAFE') {
  text(value, 4096, code, 'Project-relative path');
  assert(!value.includes('\\') && !/[\x00-\x1f\x7f:*?"<>|#]/.test(value) && !path.posix.isAbsolute(value),
    code, `Unsafe relative path: ${value}`);
  const parts = value.split('/');
  assert(parts.every(part => part && part !== '.' && part !== '..' && !/[. ]$/.test(part) &&
    !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)), code, `Nonportable relative path: ${value}`);
  return value;
}
function stat(file) {
  try { return fs.lstatSync(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function exactName(parent, name) {
  const directory = fs.opendirSync(parent);
  let count = 0;
  try {
    let entry;
    while ((entry = directory.readSync())) {
      assert(++count <= 100000, 'PATH_UNSAFE', `Directory exceeds safety inspection bound: ${parent}`);
      if (entry.name.toLowerCase() === name.toLowerCase()) {
        assert(entry.name === name, 'PATH_UNSAFE', `Case alias is not portable: ${name}`);
      }
    }
  } finally { directory.closeSync(); }
}
// Every ancestor is inspected, including ancestors above the selected project.
// This is cooperative filesystem hygiene, not protection from hostile directory races.
function inspect(absolute, kind, optional = false) {
  const parsed = path.parse(absolute);
  let current = parsed.root;
  const parts = absolute.slice(parsed.root.length).split(path.sep).filter(Boolean);
  const rootStat = stat(current);
  assert(rootStat && rootStat.isDirectory() && !rootStat.isSymbolicLink(), 'PATH_UNSAFE', 'Unsafe filesystem root');
  let missing = false;
  parts.forEach((part, index) => {
    if (!missing) exactName(current, part);
    current = path.join(current, part);
    if (missing) return;
    const info = stat(current);
    if (!info) { missing = true; return; }
    assert(!info.isSymbolicLink(), 'PATH_UNSAFE', `Symbolic link or junction rejected: ${current}`);
    const last = index === parts.length - 1;
    assert(last ? (kind === 'file' ? info.isFile() : kind === 'directory' ? info.isDirectory() :
      info.isFile() || info.isDirectory()) : info.isDirectory(), 'PATH_UNSAFE', `Wrong filesystem kind: ${current}`);
  });
  assert(!missing || optional, 'PATH_UNSAFE', `Required path does not exist: ${absolute}`);
  return missing ? null : stat(absolute);
}
function root(value) {
  text(value, 4096, 'INVALID_ARGUMENT', 'Project root');
  assert(path.isAbsolute(value), 'INVALID_ARGUMENT', '--root must be absolute');
  const selected = path.resolve(value);
  inspect(selected, 'directory');
  const real = fs.realpathSync.native(selected);
  assert(real === selected, 'PATH_UNSAFE', 'Project root must use its real canonical path and casing');
  return real;
}
function resolve(project, value, kind = 'file', optional = false) {
  relative(value);
  const absolute = path.join(project, ...value.split('/'));
  const rel = path.relative(project, absolute);
  assert(rel && !rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel), 'PATH_UNSAFE', 'Path escapes project');
  inspect(absolute, kind, optional);
  return absolute;
}
function read(project, value, max, nonempty = true) {
  const absolute = resolve(project, value);
  const descriptor = fs.openSync(absolute, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const info = fs.fstatSync(descriptor);
    assert(info.isFile() && info.size <= max && (!nonempty || info.size > 0), 'PATH_UNSAFE', `File is empty or exceeds bounds: ${value}`);
    const bytes = Buffer.alloc(info.size + 1);
    let length = 0;
    while (length < bytes.length) {
      const amount = fs.readSync(descriptor, bytes, length, bytes.length - length, null);
      if (!amount) break;
      length += amount;
    }
    assert(length <= max && length === info.size, 'PATH_UNSAFE', `File changed during bounded read: ${value}`);
    return bytes.subarray(0, length);
  } finally { fs.closeSync(descriptor); }
}
function utf8(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
  catch { fail('SPEC_INVALID', 'Source must be valid UTF-8'); }
}
module.exports = { relative, inspect, resolve, read, root, utf8, stat };
