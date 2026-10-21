import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, plan, state, task } from './plan-tasks-fixture.mjs';

const graph = () => [task('alpha'), task('beta', { blocked_by: ['alpha'] }),
  task('gamma', { blocked_by: ['beta'] }), task('delta')];

for (const change of ['phase-prose', 'task-contract', 'overview-prose']) {
  test(`${change} drift fails closed; hydration invalidates current task and transitive dependents`, (t) => {
    const f = fixture(t, graph());
    f.ok('hydrate');
    f.complete('alpha');
    f.complete('beta');
    f.start('gamma');
    f.complete('delta');
    const fingerprints = new Map(f.tasks().map((entry) => [entry.id, entry.spec_fingerprint]));
    f.ok('bind', '--id', 'alpha', '--host', 'test-host', '--session', 'run-one', '--native-id', 'returned-42');
    const before = f.read(state);
    if (change === 'phase-prose') f.write(f.phase('alpha'), `${f.read(f.phase('alpha'))}\nNew substantive implementation constraint.\n`);
    if (change === 'task-contract') f.writePhase(task('alpha', { title: 'Renamed but stable alpha', acceptance: ['A revised acceptance requirement.'] }));
    if (change === 'overview-prose') f.write(plan, `${f.read(plan)}\nThe overview now requires a different feature boundary.\n`);
    for (const [operation, args] of [['get', ['--id', 'alpha']], ['next', []], ['sync', []]]) {
      assert.equal(f.fail(operation, ...args).code, 'SPEC_DRIFT');
      assert.equal(f.read(state), before);
    }
    f.ok('hydrate');
    assert.deepEqual(new Set(f.tasks().map(({ id }) => id)), new Set(['alpha', 'beta', 'gamma', 'delta']));
    for (const id of ['alpha', 'beta', 'gamma']) {
      const current = f.get(id);
      assert.equal(current.status, 'stale');
      assert.equal(current.owner, null);
      assert.equal(current.evidence, null);
      assert.notEqual(current.spec_fingerprint, fingerprints.get(id));
      assert.equal(current.ready, false);
    }
    const delta = f.get('delta');
    assert.equal(delta.status, change === 'overview-prose' ? 'stale' : 'completed');
    if (change !== 'overview-prose') assert.equal(delta.spec_fingerprint, fingerprints.get('delta'));
    const projection = f.ok('project', '--host', 'test-host', '--session', 'run-one');
    assert.equal(projection.tasks.find(({ id }) => id === 'alpha').native_id, null);
    f.ok('reopen', '--id', 'alpha', '--reason', 'Planner accepted the revised contract');
    assert.deepEqual(f.next(), ['alpha']);
    f.complete('alpha');
    assert.equal(f.get('beta').status, 'stale');
    f.ok('reopen', '--id', 'beta', '--reason', 'Reverify dependency revision');
    assert.deepEqual(f.next(), ['beta']);
  });
}

test('reopen of a completed prerequisite invalidates completed and active transitive work', (t) => {
  const f = fixture(t, graph());
  f.ok('hydrate');
  f.complete('alpha');
  f.complete('beta');
  f.start('gamma');
  f.ok('reopen', '--id', 'alpha', '--reason', 'Implementation must be corrected');
  assert.equal(f.get('alpha').status, 'pending');
  for (const id of ['beta', 'gamma']) {
    const current = f.get(id);
    assert.equal(current.status, 'stale');
    assert.equal(current.owner, null);
    assert.equal(current.ready, false);
  }
  assert.equal(f.get('delta').status, 'pending');
  assert.deepEqual(new Set(f.next()), new Set(['alpha', 'delta']));
});

test('removing a task with execution history refuses hydration and preserves state', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  f.start('alpha');
  f.ok('block', '--id', 'alpha', '--owner', 'worker-alpha', '--reason', 'Waiting');
  const before = f.read(state);
  f.write(f.phase('alpha'), '# Reconciled phase\n\n```evcrate-tasks\n[]\n```\n');
  f.writePhase(task('beta'));
  assert.equal(f.fail('hydrate').code, 'REMOVED_TASK_HISTORY');
  assert.equal(f.read(state), before);
});

for (const [name, specs] of [
  ['unknown dependency', [task('alpha', { blocked_by: ['missing'] })]],
  ['dependency cycle', [task('alpha', { blocked_by: ['beta'] }), task('beta', { blocked_by: ['alpha'] })]],
  ['self cycle', [task('alpha', { blocked_by: ['alpha'] })]],
  ['duplicate stable ID', [task('alpha'), task('beta')]]
]) {
  test(`${name} cannot overwrite a valid existing graph`, (t) => {
    const f = fixture(t, [task('alpha'), task('beta')]);
    f.ok('hydrate');
    const before = f.read(state);
    for (const spec of specs) f.writePhase(spec);
    if (name === 'duplicate stable ID') {
      f.write(f.phase('beta'), f.read(f.phase('alpha')));
    }
    assert.equal(f.fail('hydrate').code, 'SPEC_INVALID');
    assert.equal(f.read(state), before);
  });
}
