'use strict';

const v = require('./validation.cjs');
const readiness = require('./readiness.cjs');
const { find } = require('./transitions.cjs');
function project(root, plan, tasks, host, session) {
  return { project_root: root, plan, host, session,
    tasks: readiness.views(root, tasks).map(task => {
      const binding = task.native_bindings.find(item => item.host === host && item.session === session);
      return { project_root: root, plan, id: task.id, spec_fingerprint: task.spec_fingerprint,
        title: task.title, blocked_by: task.blocked_by, status: task.status, native_id: binding?.native_id ?? null,
        handoff: { source_phase: task.source_phase, allowed_files: task.allowed_files, constraints: task.constraints,
          acceptance: task.acceptance, verification: task.verification }, ready: task.ready, diagnostics: task.diagnostics };
    }) };
}
function bind(tasks, args) {
  const task = find(tasks, args.id);
  for (const other of tasks) {
    for (const binding of other.native_bindings) {
      if (binding.host !== args.host || binding.session !== args.session) continue;
      v.assert(binding.native_id !== args['native-id'] || other.id === task.id,
        'NATIVE_ID_CONFLICT', 'Returned native ID is already bound to another task in this host/session');
    }
  }
  const old = task.native_bindings.find(binding => binding.host === args.host && binding.session === args.session);
  if (old) {
    v.assert(old.native_id === args['native-id'], 'NATIVE_ID_CONFLICT', 'Task already has a different returned ID in this host/session; inspect native identity before rebinding');
    return task;
  }
  v.assert(task.native_bindings.length < 128, 'STATE_INVALID', 'Native binding bound reached');
  task.native_bindings.push({ host: args.host, session: args.session, native_id: args['native-id'], spec_fingerprint: task.spec_fingerprint });
  return task;
}
module.exports = { project, bind };
