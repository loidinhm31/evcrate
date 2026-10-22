'use strict';

const fs = require('node:fs');
const crypto = require('node:crypto');
const v = require('./validation.cjs');
const paths = require('./paths.cjs');
const state = require('./state.cjs');
function same(a, b) { return a && b && a.dev === b.dev && a.ino === b.ino; }
function removeOwned(project, relative, identity) {
  const absolute = paths.resolve(project, relative, 'file', true);
  const actual = paths.stat(absolute);
  v.assert(!actual || same(actual, identity), 'PATH_UNSAFE', `Owned temporary identity changed: ${relative}`);
  if (actual) fs.unlinkSync(absolute);
}
function locked(project, plan, operation) {
  const relative = `${state.statePath(plan)}.lock`;
  const absolute = paths.resolve(project, relative, 'file', true);
  let descriptor;
  try { descriptor = fs.openSync(absolute, 'wx', 0o600); }
  catch (error) { if (error.code === 'EEXIST') v.fail('LOCKED', 'Plan is locked; wait for the owner or explicitly investigate abandoned locks. Locks are never stolen.'); throw error; }
  const identity = fs.fstatSync(descriptor);
  try {
    fs.writeFileSync(descriptor, JSON.stringify({ pid: process.pid, token: crypto.randomUUID() }));
    fs.fsyncSync(descriptor);
    return operation();
  } finally {
    fs.closeSync(descriptor);
    removeOwned(project, relative, identity);
  }
}
function atomic(project, relative, bytes, max, expected = undefined) {
  v.assert(Buffer.byteLength(bytes) <= max, 'STATE_INVALID', `Atomic output exceeds bounds: ${relative}`);
  const absolute = paths.resolve(project, relative, 'file', true);
  const temporary = `${relative}.tmp-${crypto.randomUUID()}`;
  const tempAbsolute = paths.resolve(project, temporary, 'file', true);
  let descriptor; let identity; let renamed = false;
  try {
    descriptor = fs.openSync(tempAbsolute, 'wx', 0o600);
    identity = fs.fstatSync(descriptor);
    fs.writeFileSync(descriptor, bytes); fs.fsyncSync(descriptor);
    fs.closeSync(descriptor); descriptor = undefined;
    paths.resolve(project, relative, 'file', true);
    paths.resolve(project, temporary, 'file');
    if (expected !== undefined) {
      v.assert(v.digest(paths.read(project, relative, max, false)) === expected, 'SPEC_DRIFT', `File changed before managed update: ${relative}`);
    }
    fs.renameSync(tempAbsolute, absolute); renamed = true;
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
    if (!renamed && identity) removeOwned(project, temporary, identity);
  }
}
function save(project, plan, value) {
  state.validate(value, project, plan);
  atomic(project, state.statePath(plan), `${JSON.stringify(value, null, 2)}\n`, v.LIMITS.state);
}
module.exports = { locked, atomic, save };
