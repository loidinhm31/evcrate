'use strict';

const v = require('./validation.cjs');
const paths = require('./paths.cjs');
const FIELDS = ['id', 'title', 'blocked_by', 'allowed_files', 'constraints', 'acceptance', 'verification'];
function contract(task, project, code = 'SPEC_INVALID') {
  v.object(task, FIELDS, code, 'Task contract');
  v.id(task.id, code); v.text(task.title, 240, code, 'Task title');
  v.array(task.blocked_by, 128, code, 'Dependencies');
  task.blocked_by.forEach(value => v.id(value, code));
  v.unique(task.blocked_by, code, 'dependencies');
  v.array(task.allowed_files, 128, code, 'Allowed files');
  task.allowed_files.forEach(value => { paths.relative(value, code); paths.resolve(project, value, 'either', true); });
  v.unique(task.allowed_files.map(value => value.toLowerCase()), code, 'allowed files');
  v.strings(task.constraints, 64, code, 'Constraints');
  v.strings(task.acceptance, 64, code, 'Acceptance', 1);
  v.strings(task.verification, 64, code, 'Verification', 1);
}
function graph(tasks, code = 'SPEC_INVALID') {
  v.array(tasks, v.LIMITS.tasks, code, 'Tasks', 1);
  v.unique(tasks.map(task => task.id), code, 'task IDs');
  const byId = new Map(tasks.map(task => [task.id, task]));
  const visited = new Set(); const active = new Set(); const ordered = [];
  function visit(task) {
    v.assert(!active.has(task.id), code, `Dependency cycle at ${task.id}`);
    if (visited.has(task.id)) return;
    active.add(task.id);
    for (const dependency of task.blocked_by) {
      v.assert(byId.has(dependency), code, `Unknown dependency ${dependency} for ${task.id}`);
      visit(byId.get(dependency));
    }
    active.delete(task.id); visited.add(task.id); ordered.push(task);
  }
  tasks.forEach(visit);
  return ordered;
}
function pick(task) { return Object.fromEntries(FIELDS.map(key => [key, task[key]])); }
module.exports = { FIELDS, contract, graph, pick };
