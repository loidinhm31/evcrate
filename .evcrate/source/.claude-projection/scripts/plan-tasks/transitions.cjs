'use strict';

const v = require('./validation.cjs');
const state = require('./state.cjs');
const readiness = require('./readiness.cjs');
const evidence = require('./evidence.cjs');
function find(tasks, id) {
  const task = tasks.find(item => item.id === id);
  v.assert(task, 'TASK_NOT_FOUND', `Unknown task ${id}`);
  return task;
}
function owner(task, expected) {
  v.assert(task.owner === expected, 'OWNER_MISMATCH', `Task ${task.id} belongs to a different owner`);
}
function status(task, values) {
  v.assert(values.includes(task.status), 'INVALID_TRANSITION', `Task ${task.id} is ${task.status}; expected ${values.join(' or ')}`);
}
function invalidateDependents(tasks, id) {
  const affected = new Set([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const task of tasks) {
      if (!affected.has(task.id) && task.blocked_by.some(value => affected.has(value))) {
        affected.add(task.id); changed = true;
        if (state.active(task) || task.status === 'completed') state.stale(task, `Dependency ${id} reopened; coordinator must ensure prior workers are terminal`);
      }
    }
  }
}
function apply(project, tasks, operation, args) {
  const task = find(tasks, args.id);
  switch (operation) {
    case 'claim':
      status(task, ['pending']); readiness.dependenciesReady(project, tasks, task);
      task.owner = args.owner; state.event(task, 'claimed'); task.status = 'claimed'; task.reason = null;
      break;
    case 'start':
      status(task, ['claimed']); owner(task, args.owner); readiness.dependenciesReady(project, tasks, task);
      state.event(task, 'in_progress'); task.status = 'in_progress';
      break;
    case 'block':
      status(task, ['claimed', 'in_progress']); owner(task, args.owner);
      state.event(task, 'blocked', args.reason); task.status = 'blocked'; task.owner = null; task.reason = args.reason;
      break;
    case 'reopen':
      status(task, ['completed', 'blocked', 'stale']);
      invalidateDependents(tasks, task.id);
      state.event(task, 'reopened', args.reason); task.status = 'pending'; task.owner = null;
      task.reason = args.reason; task.evidence = null; task.native_bindings = [];
      break;
    case 'complete': {
      status(task, ['in_progress']); owner(task, args.owner); readiness.dependenciesReady(project, tasks, task);
      const record = evidence.complete(project, args.evidence, task);
      state.event(task, 'completed'); task.status = 'completed'; task.owner = null; task.reason = null; task.evidence = record;
      break;
    }
    default: v.fail('INVALID_ARGUMENT', 'Unknown lifecycle operation');
  }
  return task;
}
module.exports = { find, apply };
