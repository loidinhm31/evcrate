'use strict';

const source = require('./source.cjs');
const state = require('./state.cjs');
const storage = require('./storage.cjs');
const readiness = require('./readiness.cjs');
const transitions = require('./transitions.cjs');
const native = require('./native.cjs');
const markdownSync = require('./sync.cjs');
const { parse } = require('./arguments.cjs');
const MUTATIONS = new Set(['hydrate', 'claim', 'start', 'block', 'reopen', 'complete', 'sync', 'bind']);
function execute(operation, args) {
  const project = args.root; const plan = args.plan;
  const current = source.load(project, plan);
  const previous = state.read(project, plan, operation === 'hydrate');
  if (operation === 'hydrate') {
    const reconciled = state.reconcile(previous, current, project, plan);
    storage.save(project, plan, reconciled);
    return { tasks: readiness.views(project, reconciled.tasks) };
  }
  state.assertCurrent(previous, current);
  switch (operation) {
    case 'list': return { tasks: readiness.views(project, previous.tasks) };
    case 'next': return { tasks: readiness.views(project, previous.tasks).filter(task => task.ready) };
    case 'get': {
      const task = transitions.find(previous.tasks, args.id);
      return { task: readiness.view(task, readiness.evaluate(project, previous.tasks)) };
    }
    case 'project': return native.project(project, plan, previous.tasks, args.host, args.session);
    case 'sync': return markdownSync.sync(project, plan, current, previous.tasks);
    case 'bind': {
      const task = native.bind(previous.tasks, args);
      storage.save(project, plan, previous);
      return { task: readiness.view(task, readiness.evaluate(project, previous.tasks)) };
    }
    default: {
      const task = transitions.apply(project, previous.tasks, operation, args);
      storage.save(project, plan, previous);
      return { task: readiness.view(task, readiness.evaluate(project, previous.tasks)) };
    }
  }
}
function run(argv) {
  const { operation, args } = parse(argv);
  const perform = () => ({ ok: true, ...execute(operation, args) });
  return MUTATIONS.has(operation) ? storage.locked(args.root, args.plan, perform) : perform();
}
module.exports = { run };
