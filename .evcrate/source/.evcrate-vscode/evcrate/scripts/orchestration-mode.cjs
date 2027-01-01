#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { homedir } = require('node:os');
const path = require('node:path');
const { TextDecoder } = require('node:util');

const MAX_ROOT_BYTES = 4096;
const MAX_CONFIG_BYTES = 16 * 1024;
const CONFIG_DIR = '.evcrate';
const CONFIG_FILE = 'orchestration.json';
const VALID_MODES = new Set(['native', 'orca']);
const ROLE_PATTERN = /^evc-[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const HARNESS_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const WORK_CLASSES = ['coding', 'heavy', 'small', 'hard-blocker'];
const MAX_FALLBACKS = 4;
const QUOTA_POLICIES = new Set(['stop', 'native']);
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
  if (!Array.isArray(argv) || argv.length < 2 || argv.length > 6 || argv.length % 2 !== 0 || argv[0] !== '--root') fail('ROOT_INVALID');
  const result = { root: validateRoot(argv[1]) };
  for (let i = 2; i < argv.length; i += 2) {
    const key = argv[i] === '--role' ? 'role' : argv[i] === '--work-class' ? 'workClass' : null;
    if (!key || Object.hasOwn(result, key)) fail('ROOT_INVALID');
    const value = argv[i + 1];
    if (key === 'role' ? !validIdentifier(value, ROLE_PATTERN) : !WORK_CLASSES.includes(value)) fail('ROOT_INVALID');
    result[key] = value;
  }
  return result;
}

function validIdentifier(value, pattern) {
  return typeof value === 'string' && value.length <= 64 && pattern.test(value);
}

function validateRoot(raw) {
  if (typeof raw !== 'string' || !raw) fail('ROOT_INVALID');
  if (/[\u0000-\u001f\u007f]/u.test(raw) || Buffer.byteLength(raw, 'utf8') > MAX_ROOT_BYTES) fail('ROOT_INVALID');
  if (process.platform === 'win32') {
    const normalized = raw.replace(/\//g, '\\');
    if (!/^[a-z]:\\/iu.test(normalized)) fail('ROOT_INVALID');
    const tail = normalized.slice(3);
    if (tail && tail.split('\\').some((part) => !part || part === '.' || part === '..')) fail('ROOT_INVALID');
    return normalized;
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
      if (typeof value !== 'string' || !value.isWellFormed()) fail('CONFIG_INVALID');
      return { value, nextOffset: offset };
    }
    if (code < 0x20) fail('CONFIG_INVALID');
    offset += 1;
  }
  fail('CONFIG_INVALID');
}

// This schema needs objects and strings, and arrays only as `fallbacks` values. Decode keys
// before checking duplicates; JSON.parse alone would silently accept duplicate routing decisions.
function parseOrchestrationConfig(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.byteLength === 0 || bytes.byteLength > MAX_CONFIG_BYTES) fail('CONFIG_INVALID');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { fail('CONFIG_INVALID'); }
  let offset = skipWs(text, 0);
  function string() {
    const result = readJsonString(text, offset);
    offset = skipWs(text, result.nextOffset);
    return result.value;
  }
  // An array entry is one level deeper than the route that holds it, so it may reach depth 5.
  function object(depth, maxDepth = 4) {
    if (depth > maxDepth || text[offset] !== '{') fail('CONFIG_INVALID');
    const result = Object.create(null);
    offset = skipWs(text, offset + 1);
    if (text[offset] === '}') { offset = skipWs(text, offset + 1); return result; }
    while (true) {
      const key = string();
      if (Object.hasOwn(result, key) || text[offset] !== ':') fail('CONFIG_INVALID');
      offset = skipWs(text, offset + 1);
      if (text[offset] === '{') result[key] = object(depth + 1);
      else if (text[offset] === '[') {
        if (key !== 'fallbacks') fail('CONFIG_INVALID');
        result[key] = array(depth + 1);
      } else result[key] = string();
      if (text[offset] === '}') { offset = skipWs(text, offset + 1); return result; }
      if (text[offset] !== ',') fail('CONFIG_INVALID');
      offset = skipWs(text, offset + 1);
    }
  }
  function array(depth) {
    const result = [];
    offset = skipWs(text, offset + 1);
    if (text[offset] === ']') { offset = skipWs(text, offset + 1); return result; }
    while (true) {
      if (result.length >= MAX_FALLBACKS) fail('CONFIG_INVALID');
      result.push(object(depth, 5));
      if (text[offset] === ']') { offset = skipWs(text, offset + 1); return result; }
      if (text[offset] !== ',') fail('CONFIG_INVALID');
      offset = skipWs(text, offset + 1);
    }
  }
  const config = object(1);
  if (offset !== text.length) fail('CONFIG_INVALID');
  assertKeys(config, ['mode', 'workers']);
  if (!VALID_MODES.has(config.mode)) fail('CONFIG_INVALID');
  if (Object.hasOwn(config, 'workers')) {
    assertKeys(config.workers, ['default', 'classes', 'roles', 'fallbacks', 'onQuotaExhausted']);
    if (Object.hasOwn(config.workers, 'fallbacks')) validateFallbacks(config.workers.fallbacks);
    if (Object.hasOwn(config.workers, 'onQuotaExhausted') && !QUOTA_POLICIES.has(config.workers.onQuotaExhausted)) {
      fail('CONFIG_INVALID');
    }
    if (Object.hasOwn(config.workers, 'default')) validateRoute(config.workers.default, true);
    if (Object.hasOwn(config.workers, 'classes')) {
      assertKeys(config.workers.classes, WORK_CLASSES);
      for (const route of Object.values(config.workers.classes)) validateRoute(route, true);
    }
    if (Object.hasOwn(config.workers, 'roles')) {
      const roles = config.workers.roles;
      assertKeys(roles);
      const entries = Object.entries(roles);
      if (entries.length > 64) fail('CONFIG_INVALID');
      for (const [role, route] of entries) {
        if (!validIdentifier(role, ROLE_PATTERN)) fail('CONFIG_INVALID');
        validateRoute(route, true);
      }
    }
  }
  return config;
}

function assertKeys(value, allowed) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || (allowed && Object.keys(value).some(key => !allowed.includes(key)))) fail('CONFIG_INVALID');
}

function routeKey(route) {
  return JSON.stringify([route.harness, route.model ?? null, route.effort ?? null]);
}

// A fallback is a complete route of its own, tried in order after a quota stop; it has no chain of its own.
function validateFallbacks(fallbacks, primary) {
  if (!Array.isArray(fallbacks) || fallbacks.length > MAX_FALLBACKS) fail('CONFIG_INVALID');
  const seen = new Set(primary ? [routeKey(primary)] : []);
  for (const route of fallbacks) {
    validateRoute(route, false);
    const key = routeKey(route);
    if (seen.has(key)) fail('CONFIG_INVALID');
    seen.add(key);
  }
}

function validateRoute(route, allowFallbacks) {
  assertKeys(route, allowFallbacks ? ['harness', 'model', 'effort', 'fallbacks'] : ['harness', 'model', 'effort']);
  if (!validIdentifier(route.harness, HARNESS_PATTERN)) fail('CONFIG_INVALID');
  if (Object.hasOwn(route, 'model') && (typeof route.model !== 'string' || !route.model
    || Buffer.byteLength(route.model, 'utf8') > 256 || /[\s\u0000-\u001f\u007f-\u009f]/u.test(route.model))) fail('CONFIG_INVALID');
  // Orca decides which levels a model accepts, so only the shape is checked; effort always names its model.
  if (Object.hasOwn(route, 'effort') && (!Object.hasOwn(route, 'model')
    || !validIdentifier(route.effort, HARNESS_PATTERN))) fail('CONFIG_INVALID');
  if (route.harness === 'agy') route.harness = 'antigravity';
  if (Object.hasOwn(route, 'fallbacks')) validateFallbacks(route.fallbacks, route);
}

function selectWorker(config, role, workClass) {
  const workers = config.workers;
  if (role !== undefined && workers?.roles && Object.hasOwn(workers.roles, role)) return { worker: workers.roles[role], source: 'role' };
  if (workClass !== undefined && workers?.classes && Object.hasOwn(workers.classes, workClass)) {
    return { worker: workers.classes[workClass], source: 'class' };
  }
  return { worker: workers?.default ?? null, source: 'default' };
}

function withoutFallbacks(route) {
  const { fallbacks, ...rest } = route;
  return rest;
}

function readConfigAt(rootPath) {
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
  return parseOrchestrationConfig(readBoundedConfig(configPath, configStat, rootPath, rootStat, dotEvcratePath, evcrateStat));
}

function main(argv = process.argv.slice(2)) {
  try {
    const { root, role, workClass } = parseRootArg(argv);
    const config = readConfigAt(root) ?? readConfigAt(validateRoot(homedir())) ?? { mode: 'native' };
    const result = { ok: true, mode: config.mode };
    if ((role !== undefined || workClass !== undefined) && config.mode === 'orca') {
      const { worker, source } = selectWorker(config, role, workClass);
      result.worker = worker && withoutFallbacks(worker);
      // Tells the coordinator a listed role apart from a fallback route; no route, no source.
      if (worker) {
        result.source = source;
        // A route's own list replaces the shared one, as routes never merge; an empty list turns it off.
        const chain = Object.hasOwn(worker, 'fallbacks') ? worker.fallbacks : config.workers?.fallbacks ?? [];
        // The shared list may name the selected route itself; trying it again would hit the same limit.
        const fallbacks = chain.filter(route => routeKey(route) !== routeKey(worker));
        if (fallbacks.length > 0) result.fallbacks = fallbacks;
        if (config.workers && Object.hasOwn(config.workers, 'onQuotaExhausted')) {
          result.onQuotaExhausted = config.workers.onQuotaExhausted;
        }
      }
    }
    process.stdout.write(`${JSON.stringify(result)}\n`);
    return 0;
  } catch (error) {
    const code = error instanceof ModeResolutionError && ERROR_CODES.has(error.code) ? error.code : 'CONFIG_UNREADABLE';
    process.stdout.write(`${JSON.stringify({ ok: false, error: { code } })}\n`);
    return 1;
  }
}

if (require.main === module) process.exitCode = main();
module.exports = { main };
