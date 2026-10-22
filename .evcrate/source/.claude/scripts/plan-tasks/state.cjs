'use strict';

const path = require('node:path');
const v = require('./validation.cjs');
const paths = require('./paths.cjs');
const contracts = require('./contracts.cjs');
const evidence = require('./evidence.cjs');
const STATUSES = ['pending', 'claimed', 'in_progress', 'blocked', 'completed', 'stale'];
const TASK_FIELDS = [...contracts.FIELDS, 'source_phase', 'spec_fingerprint', 'status', 'owner', 'reason', 'evidence', 'native_bindings', 'history'];
function statePath(plan) { return path.posix.join(path.posix.dirname(plan), 'tasks.json'); }
function active(task) { return task.status === 'claimed' || task.status === 'in_progress'; }
function validate(state, project, plan) {
  const code = 'STATE_INVALID';
  v.object(state, ['version', 'project_root', 'plan', 'source_fingerprint', 'tasks'], code, 'Task state');
  v.assert(state.version === 1 && state.project_root === project && state.plan === plan, code, 'State version or project/plan identity mismatch');
  v.hash(state.source_fingerprint, code, 'source fingerprint');
  v.array(state.tasks, v.LIMITS.tasks, code, 'State tasks', 1);
  const namespaces = new Set();
  state.tasks.forEach(task => {
    v.object(task, TASK_FIELDS, code, 'State task'); contracts.contract(contracts.pick(task), project, code);
    paths.relative(task.source_phase, code);
    v.assert(path.posix.dirname(task.source_phase) === path.posix.dirname(plan) &&
      /^phase-\d{2,}-[a-z0-9-]+\.md$/.test(path.posix.basename(task.source_phase)), code, 'Invalid source phase');
    v.hash(task.spec_fingerprint, code, 'task fingerprint');
    v.assert(STATUSES.includes(task.status), code, 'Unknown task status');
    if (active(task)) v.token(task.owner, code, 'Owner');
    else v.assert(task.owner === null, code, 'Inactive task cannot retain an owner');
    if (task.reason !== null) v.text(task.reason, 4096, code, 'Transition reason');
    v.assert((task.status === 'completed') === (task.evidence !== null), code, 'Only completed tasks may retain current evidence');
    if (task.evidence) evidence.validateRecord(task.evidence);
    v.array(task.native_bindings, 128, code, 'Native bindings');
    const localNamespaces = new Set();
    task.native_bindings.forEach(binding => {
      v.object(binding, ['host', 'session', 'native_id', 'spec_fingerprint'], code, 'Native binding');
      for (const key of ['host', 'session', 'native_id']) v.token(binding[key], code, key);
      v.assert(binding.spec_fingerprint === task.spec_fingerprint, code, 'Stale native binding');
      const local = JSON.stringify([binding.host, binding.session]);
      const global = JSON.stringify([binding.host, binding.session, binding.native_id]);
      v.assert(!localNamespaces.has(local) && !namespaces.has(global), code, 'Conflicting native bindings');
      localNamespaces.add(local); namespaces.add(global);
    });
    v.array(task.history, 1024, code, 'Task history');
    task.history.forEach(event => {
      v.object(event, ['at', 'event', 'owner', 'reason'], code, 'History entry');
      v.assert(typeof event.at === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(event.at) &&
        Number.isFinite(Date.parse(event.at)), code, 'Invalid history timestamp');
      v.assert(['claimed', 'in_progress', 'blocked', 'completed', 'reopened', 'stale'].includes(event.event), code, 'Invalid history event');
      if (event.owner !== null) v.token(event.owner, code, 'Historical owner');
      if (event.reason !== null) v.text(event.reason, 4096, code, 'Historical reason');
    });
    v.assert(task.status === 'pending' || task.history.length > 0, code, 'Executed task lacks history');
  });
  contracts.graph(state.tasks, code);
  const owned = state.tasks.filter(active);
  for (let i = 0; i < owned.length; i++) for (let j = 0; j < i; j++) {
    v.assert(!owned[i].allowed_files.some(a => owned[j].allowed_files.some(b => v.overlap(a, b))), code, 'State contains conflicting active ownership');
  }
  return state;
}
function read(project, plan, optional = false) {
  const file = statePath(plan);
  const absolute = paths.resolve(project, file, 'file', optional);
  if (!paths.stat(absolute)) return null;
  const bytes = paths.read(project, file, v.LIMITS.state);
  return validate(v.json(bytes, 'STATE_INVALID', 'Task state'), project, plan);
}
function event(task, name, reason = null) {
  v.assert(task.history.length < 1024, 'STATE_INVALID', `Task history limit reached for ${task.id}; reconcile state explicitly`);
  task.history.push({ at: new Date().toISOString(), event: name, owner: task.owner, reason });
}
function stale(task, reason) {
  event(task, 'stale', reason);
  task.status = 'stale'; task.owner = null; task.evidence = null; task.native_bindings = []; task.reason = reason;
}
function initial(task) {
  return { ...task, status: 'pending', owner: null, reason: null, evidence: null, native_bindings: [], history: [] };
}
function reconcile(previous, source, project, plan) {
  const existing = new Map((previous?.tasks || []).map(task => [task.id, task]));
  const currentIds = new Set(source.tasks.map(task => task.id));
  for (const task of existing.values()) {
    v.assert(currentIds.has(task.id) || (task.status === 'pending' && !task.history.length && !task.native_bindings.length),
      'REMOVED_TASK_HISTORY', `Removed task ${task.id} has execution history; restore its contract and reconcile explicitly before removal`);
  }
  const tasks = source.tasks.map(spec => {
    const old = existing.get(spec.id);
    if (!old) return initial(spec);
    if (old.spec_fingerprint === spec.spec_fingerprint) return old;
    const updated = { ...old, ...spec };
    stale(updated, 'Source contract or dependency revision changed');
    return updated;
  });
  return validate({ version: 1, project_root: project, plan, source_fingerprint: source.source_fingerprint, tasks }, project, plan);
}
function assertCurrent(state, source) {
  v.assert(state.source_fingerprint === source.source_fingerprint && state.tasks.length === source.tasks.length,
    'SPEC_DRIFT', 'Plan/phase specification changed; run hydrate to reconcile');
  const current = new Map(source.tasks.map(task => [task.id, task]));
  for (const task of state.tasks) {
    const spec = current.get(task.id);
    v.assert(spec && spec.spec_fingerprint === task.spec_fingerprint && spec.source_phase === task.source_phase &&
      JSON.stringify(contracts.pick(spec)) === JSON.stringify(contracts.pick(task)), 'SPEC_DRIFT', 'Stored task contract differs from source; run hydrate');
  }
}
module.exports = { statePath, active, validate, read, event, stale, initial, reconcile, assertCurrent };
