'use strict';

// Loaded with `node --require` before the evcrate CLI. It numbers every call that
// changes the file system and can stop the process, or run an action, right before
// a given step, or run the action right after one:
//   EVCRATE_TEST_STEP_LOG   file that receives one JSON line per step
//   EVCRATE_TEST_KILL_AT    step number; SIGKILL is sent before that step runs
//   EVCRATE_TEST_ACTION_AT  step number; EVCRATE_TEST_ACTION runs before that step
//   EVCRATE_TEST_ACTION_AFTER  step number; EVCRATE_TEST_ACTION runs once that step is done
//   EVCRATE_TEST_ACTION     JavaScript function body with `fs` (unwrapped) and the
//                           step's `paths` in scope
const fs = require('node:fs');
const { syncBuiltinESMExports } = require('node:module');
// Loaded before node:fs is wrapped, so writing its mark is not a step.
const { killSelf } = require('./publication-kill-mark.cjs');

const real = { ...fs };
const killAt = Number(process.env.EVCRATE_TEST_KILL_AT ?? 0);
const killBeforeOwnership = process.env.EVCRATE_TEST_KILL_BEFORE_OWNERSHIP === '1';
const actionAt = Number(process.env.EVCRATE_TEST_ACTION_AT ?? 0);
const actionAfter = Number(process.env.EVCRATE_TEST_ACTION_AFTER ?? 0);
const log = process.env.EVCRATE_TEST_STEP_LOG
  ? real.openSync(process.env.EVCRATE_TEST_STEP_LOG, 'a') : null;
const openPaths = new Map();
let step = 0;
// Some node:fs functions call others; only the outer call is a step.
let nested = false;

function runAction(paths) { new Function('fs', 'paths', process.env.EVCRATE_TEST_ACTION)(real, paths); }

function beforeStep(op, paths) {
  step += 1;
  if (log !== null) real.writeSync(log, `${JSON.stringify({ step, op, paths })}\n`);
  if (step === actionAt) runAction(paths);
  if (killBeforeOwnership && op === 'rename' && paths[1] && /[\\/]ownership\.json$/u.test(paths[1])) killSelf();
  if (step === killAt) killSelf();
}

function wrap(name, op, pathsOf, changes = () => true) {
  const original = real[name];
  fs[name] = function wrapped(...args) {
    if (nested || !changes(args)) return original.apply(this, args);
    const paths = pathsOf(args).map(String);
    beforeStep(op, paths);
    nested = true;
    let result;
    try {
      result = original.apply(this, args);
    } finally {
      nested = false;
    }
    if (step === actionAfter) runAction(paths);
    return result;
  };
}

function opensForWriting([, flags = 'r']) {
  if (typeof flags === 'string') return !/^r?s?$/u.test(flags);
  const { O_WRONLY, O_RDWR, O_CREAT, O_TRUNC } = fs.constants;
  return (flags & (O_WRONLY | O_RDWR | O_CREAT | O_TRUNC)) !== 0;
}

const first = ([path]) => [path];
const both = ([from, to]) => [from, to];
const byDescriptor = ([fd]) => [openPaths.get(fd) ?? fd];

wrap('openSync', 'open', first, opensForWriting);
const countedOpen = fs.openSync;
fs.openSync = function openSync(path, ...rest) {
  const fd = countedOpen.call(this, path, ...rest);
  openPaths.set(fd, String(path));
  return fd;
};
for (const name of ['writeSync', 'writevSync', 'ftruncateSync', 'fchmodSync', 'futimesSync']) {
  wrap(name, name.replace('Sync', ''), byDescriptor);
}
for (const name of [
  'writeFileSync', 'appendFileSync', 'truncateSync', 'chmodSync', 'utimesSync', 'lutimesSync',
  'mkdirSync', 'mkdtempSync', 'rmSync', 'rmdirSync', 'unlinkSync'
]) {
  wrap(name, name.replace('Sync', ''), first);
}
for (const name of ['renameSync', 'linkSync', 'symlinkSync', 'copyFileSync', 'cpSync']) {
  wrap(name, name.replace('Sync', ''), both);
}
syncBuiltinESMExports();
