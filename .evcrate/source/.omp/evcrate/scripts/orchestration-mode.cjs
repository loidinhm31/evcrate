#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { homedir } = require('node:os');
const path = require('node:path');
const { TextDecoder } = require('node:util');

const MAX_ROOT_BYTES = 4096;
const MAX_CONFIG_BYTES = 1024;
const CONFIG_DIR = '.evcrate';
const CONFIG_FILE = 'orchestration.json';
const VALID_MODES = new Set(['native', 'orca']);
const ERROR_CODES = new Set(['ROOT_INVALID', 'CONFIG_UNSAFE', 'CONFIG_INVALID', 'CONFIG_UNREADABLE']);

class ModeResolutionError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function fail(code) {
  throw new ModeResolutionError(code);
}

function sameIdentity(left, right) {
  return Boolean(left && right && left.dev === right.dev && left.ino === right.ino);
}

function sameContents(left, right) {
  return sameIdentity(left, right) && left.size === right.size
    && left.mtimeMs === right.mtimeMs && left.ctimeMs === right.ctimeMs;
}

function classifyFsError(error, missingCode) {
  const code = error && error.code;
  if (code === 'ENOENT') return missingCode;
  if (code === 'EACCES' || code === 'EPERM') return 'CONFIG_UNREADABLE';
  if (code === 'ELOOP' || code === 'ENOTDIR') return 'CONFIG_UNSAFE';
  return 'CONFIG_UNREADABLE';
}

function lstatPath(targetPath, optional, missingCode = 'CONFIG_UNSAFE') {
  try {
    return fs.lstatSync(targetPath);
  } catch (error) {
    if (optional && error && error.code === 'ENOENT') return null;
    fail(classifyFsError(error, missingCode));
  }
}

function parseRootArg(argv) {
  if (!Array.isArray(argv) || argv.length !== 2 || argv[0] !== '--root') fail('ROOT_INVALID');
  return validateRoot(argv[1]);
}

function validateRoot(raw) {
  if (typeof raw !== 'string' || !raw) fail('ROOT_INVALID');
  if (/[\u0000-\u001f\u007f]/u.test(raw) || Buffer.byteLength(raw, 'utf8') > MAX_ROOT_BYTES) fail('ROOT_INVALID');
  if (process.platform === 'win32') {
    if (!/^[a-z]:\\/iu.test(raw) || raw.includes('/')) fail('ROOT_INVALID');
    const tail = raw.slice(3);
    if (tail && tail.split('\\').some((part) => !part || part === '.' || part === '..')) fail('ROOT_INVALID');
    return raw;
  }
  // Reject lexical dot/empty segments before filesystem walks so path resolution cannot hide symlink traversal.
  if (!raw.startsWith('/')) fail('ROOT_INVALID');
  if (raw !== '/' && (raw.endsWith('/') || raw.includes('//')
    || raw.slice(1).split('/').some((part) => !part || part === '.' || part === '..'))) {
    fail('ROOT_INVALID');
  }
  return raw;
}

function verifyDirectoryAccess(dirPath, expectedStat) {
  // Windows cannot open directories through Node's regular file descriptor API.
  if (process.platform === 'win32') {
    try {
      fs.opendirSync(dirPath).closeSync();
    } catch (error) {
      fail(classifyFsError(error, 'CONFIG_UNSAFE'));
    }
    const observed = lstatPath(dirPath, false);
    if (!observed.isDirectory() || observed.isSymbolicLink() || !sameIdentity(observed, expectedStat)) fail('CONFIG_UNSAFE');
    return;
  }
  const flags = fs.constants.O_RDONLY | (fs.constants.O_DIRECTORY || 0) | (fs.constants.O_NOFOLLOW || 0);
  let fd;
  try { fd = fs.openSync(dirPath, flags); } catch (error) { fail(classifyFsError(error, 'CONFIG_UNSAFE')); }
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isDirectory() || !sameIdentity(opened, expectedStat)) fail('CONFIG_UNSAFE');
  } finally {
    fs.closeSync(fd);
  }
}

function assertRealCanonicalPath(targetPath, missingCode) {
  let realPath;
  try { realPath = fs.realpathSync.native(targetPath); } catch (error) { fail(classifyFsError(error, missingCode)); }
  if (realPath !== targetPath) fail('CONFIG_UNSAFE');
}

function inspectRootDirectory(rootPath) {
  const anchor = path.parse(rootPath).root;
  const anchorStat = lstatPath(anchor, false, 'ROOT_INVALID');
  if (anchorStat.isSymbolicLink() || !anchorStat.isDirectory()) fail('CONFIG_UNSAFE');
  const tail = rootPath.slice(anchor.length);
  const segments = tail ? tail.split(path.sep) : [];
  let current = anchor;
  let rootStat = anchorStat;
  for (let i = 0; i < segments.length; i += 1) {
    current = current === anchor ? `${anchor}${segments[i]}` : path.join(current, segments[i]);
    const stat = lstatPath(current, false, 'ROOT_INVALID');
    if (stat.isSymbolicLink()) fail('CONFIG_UNSAFE');
    if (!stat.isDirectory()) fail(i === segments.length - 1 ? 'ROOT_INVALID' : 'CONFIG_UNSAFE');
    rootStat = stat;
  }
  assertRealCanonicalPath(rootPath, 'ROOT_INVALID');
  verifyDirectoryAccess(rootPath, rootStat);
  return rootStat;
}

function assertUnchangedDirs(rootPath, rootStat, dotEvcratePath, evcrateStat) {
  const afterRoot = lstatPath(rootPath, false, 'CONFIG_UNSAFE');
  if (afterRoot.isSymbolicLink() || !sameIdentity(afterRoot, rootStat)) fail('CONFIG_UNSAFE');
  if (dotEvcratePath) {
    const afterEvcrate = lstatPath(dotEvcratePath, false, 'CONFIG_UNSAFE');
    if (afterEvcrate.isSymbolicLink() || !sameIdentity(afterEvcrate, evcrateStat)) fail('CONFIG_UNSAFE');
  }
}

function readBoundedConfig(configPath, configStat, rootPath, rootStat, dotEvcratePath, evcrateStat) {
  // O_NONBLOCK prevents blocking if a regular file is raced with a FIFO before openSync.
  const flags = fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0);
  let fd;
  try { fd = fs.openSync(configPath, flags); } catch (error) { fail(classifyFsError(error, 'CONFIG_UNSAFE')); }
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || !sameContents(opened, configStat)) fail('CONFIG_UNSAFE');
    if (opened.size === 0 || opened.size > MAX_CONFIG_BYTES) fail('CONFIG_INVALID');
    const buffer = Buffer.alloc(MAX_CONFIG_BYTES + 1);
    let totalRead = 0;
    while (totalRead < buffer.length) {
      let n;
      try { n = fs.readSync(fd, buffer, totalRead, buffer.length - totalRead, null); } catch (error) {
        if (error && error.code === 'EINTR') continue;
        fail(classifyFsError(error, 'CONFIG_UNREADABLE'));
      }
      if (n === 0) break;
      totalRead += n;
    }
    const afterFd = fs.fstatSync(fd);
    const afterPath = lstatPath(configPath, false, 'CONFIG_UNSAFE');
    if (afterPath.isSymbolicLink() || !afterPath.isFile() || !sameContents(opened, afterFd)
      || !sameContents(opened, afterPath) || totalRead !== opened.size) {
      fail('CONFIG_UNSAFE');
    }
    assertUnchangedDirs(rootPath, rootStat, dotEvcratePath, evcrateStat);
    return buffer.subarray(0, totalRead);
  } finally {
    fs.closeSync(fd);
  }
}

function skipWs(text, offset) {
  while (offset < text.length && (text[offset] === ' ' || text[offset] === '\t' || text[offset] === '\n' || text[offset] === '\r')) {
    offset += 1;
  }
  return offset;
}

function readJsonString(text, start) {
  if (text[start] !== '"') fail('CONFIG_INVALID');
  let offset = start + 1;
  let escaped = false;
  while (offset < text.length) {
    const code = text.charCodeAt(offset);
    if (escaped) { escaped = false; offset += 1; continue; }
    if (code === 0x5c) { escaped = true; offset += 1; continue; }
    if (code === 0x22) {
      offset += 1;
      let value;
      try { value = JSON.parse(text.slice(start, offset)); } catch { fail('CONFIG_INVALID'); }
      if (typeof value !== 'string') fail('CONFIG_INVALID');
      return { value, nextOffset: offset };
    }
    if (code < 0x20) fail('CONFIG_INVALID');
    offset += 1;
  }
  fail('CONFIG_INVALID');
}

function parseOrchestrationMode(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.byteLength === 0 || bytes.byteLength > MAX_CONFIG_BYTES) fail('CONFIG_INVALID');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { fail('CONFIG_INVALID'); }
  let offset = skipWs(text, 0);
  if (text[offset] !== '{') fail('CONFIG_INVALID');
  const key = readJsonString(text, skipWs(text, offset + 1));
  if (key.value !== 'mode') fail('CONFIG_INVALID');
  offset = skipWs(text, key.nextOffset);
  if (text[offset] !== ':') fail('CONFIG_INVALID');
  const val = readJsonString(text, skipWs(text, offset + 1));
  if (!VALID_MODES.has(val.value)) fail('CONFIG_INVALID');
  offset = skipWs(text, val.nextOffset);
  if (text[offset] !== '}') fail('CONFIG_INVALID');
  if (skipWs(text, offset + 1) !== text.length) fail('CONFIG_INVALID');
  return val.value;
}

function readModeAt(rootPath) {
  const rootStat = inspectRootDirectory(rootPath);
  const dotEvcratePath = path.join(rootPath, CONFIG_DIR);
  const evcrateStat = lstatPath(dotEvcratePath, true);
  if (evcrateStat === null) {
    assertUnchangedDirs(rootPath, rootStat);
    if (lstatPath(dotEvcratePath, true) !== null) fail('CONFIG_UNSAFE');
    return null;
  }
  if (evcrateStat.isSymbolicLink() || !evcrateStat.isDirectory()) fail('CONFIG_UNSAFE');
  verifyDirectoryAccess(dotEvcratePath, evcrateStat);
  assertRealCanonicalPath(dotEvcratePath, 'CONFIG_UNSAFE');
  const configPath = path.join(dotEvcratePath, CONFIG_FILE);
  const configStat = lstatPath(configPath, true);
  if (configStat === null) {
    assertUnchangedDirs(rootPath, rootStat, dotEvcratePath, evcrateStat);
    if (lstatPath(configPath, true) !== null) fail('CONFIG_UNSAFE');
    return null;
  }
  if (configStat.isSymbolicLink() || !configStat.isFile()) fail('CONFIG_UNSAFE');
  return parseOrchestrationMode(readBoundedConfig(configPath, configStat, rootPath, rootStat, dotEvcratePath, evcrateStat));
}

function main(argv = process.argv.slice(2)) {
  try {
    const mode = readModeAt(parseRootArg(argv)) ?? readModeAt(validateRoot(homedir())) ?? 'native';
    process.stdout.write(`${JSON.stringify({ ok: true, mode })}\n`);
    return 0;
  } catch (error) {
    const code = error instanceof ModeResolutionError && ERROR_CODES.has(error.code) ? error.code : 'CONFIG_UNREADABLE';
    process.stdout.write(`${JSON.stringify({ ok: false, error: { code } })}\n`);
    return 1;
  }
}

if (require.main === module) process.exitCode = main();
module.exports = { main };
