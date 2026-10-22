'use strict';

const v = require('./validation.cjs');
const contracts = require('./contracts.cjs');
const state = require('./state.cjs');
const evidence = require('./evidence.cjs');
function evaluate(project, tasks) {
  const result = new Map();
  const byId = new Map(tasks.map(task => [task.id, task]));
  const active = tasks.filter(state.active);
  for (const task of contracts.graph(tasks, 'STATE_INVALID')) {
    const diagnostics = [];
    const blocked = task.blocked_by.filter(id => !result.get(id).valid_completion);
    const conflicts = active.filter(other => other.id !== task.id &&
      task.allowed_files.some(a => other.allowed_files.some(b => v.overlap(a, b)))).map(other => other.id).sort();
    if (task.status !== 'pending') diagnostics.push(`STATUS_${task.status.toUpperCase()}`);
    if (blocked.some(id => byId.get(id).status !== 'completed')) diagnostics.push('DEPENDENCY_NOT_COMPLETED');
    if (blocked.some(id => byId.get(id).status === 'completed')) diagnostics.push('DEPENDENCY_EVIDENCE_INVALID');
    if (conflicts.length) diagnostics.push('OWNERSHIP_CONFLICT');
    const validEvidence = task.status === 'completed' && evidence.fresh(project, task);
    if (task.status === 'completed' && !validEvidence) diagnostics.push('EVIDENCE_INVALID');
    result.set(task.id, { ready: task.status === 'pending' && !blocked.length && !conflicts.length,
      diagnostics, blocked_by_tasks: blocked, conflicts_with: conflicts,
      valid_completion: task.status === 'completed' && validEvidence && !blocked.length });
  }
  return result;
}
function view(task, evaluated) {
  const { valid_completion, ...readiness } = evaluated.get(task.id);
  return { ...task, ...readiness };
}
function views(project, tasks) {
  const evaluated = evaluate(project, tasks);
  return tasks.map(task => view(task, evaluated)).sort((a, b) => a.id.localeCompare(b.id, 'en'));
}
function dependenciesReady(project, tasks, task) {
  const item = evaluate(project, tasks).get(task.id);
  v.assert(!item.blocked_by_tasks.length, 'DEPENDENCY_BLOCKED', `Dependencies are incomplete or evidence changed: ${item.blocked_by_tasks.join(', ')}`);
  v.assert(!item.conflicts_with.length, 'OWNERSHIP_CONFLICT', `Writable files are owned by: ${item.conflicts_with.join(', ')}`);
}
module.exports = { evaluate, view, views, dependenciesReady };
