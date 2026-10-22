import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture, state, task } from './plan-tasks-fixture.mjs';

test('hydrate twice and new CLI processes preserve explicit IDs, claims, and completed dependency evidence', (t) => {
  const f = fixture(t);
  const first = f.ok('hydrate').tasks;
  assert.deepEqual(first.map(({ id }) => id), ['alpha', 'beta']);
  assert.deepEqual(f.next(), ['alpha']);
  assert.equal(f.get('beta').ready, false);
  f.ok('claim', '--id', 'alpha', '--owner', 'coordinator one; not-a-shell');
  f.ok('hydrate');
  assert.equal(f.get('alpha').status, 'claimed');
  assert.equal(f.get('alpha').owner, 'coordinator one; not-a-shell');
  f.ok('start', '--id', 'alpha', '--owner', 'coordinator one; not-a-shell');
  const evidence = f.evidence('alpha');
  const done = f.ok('complete', '--id', 'alpha', '--owner', 'coordinator one; not-a-shell', '--evidence', evidence.path).task;
  assert.equal(done.status, 'completed');
  f.ok('hydrate');
  assert.deepEqual(f.tasks().map(({ id }) => id), ['alpha', 'beta']);
  assert.equal(f.get('alpha').spec_fingerprint, first[0].spec_fingerprint);
  assert.equal(f.get('alpha').status, 'completed');
  assert.deepEqual(f.next(), ['beta']);
  f.complete('beta');
  assert.deepEqual(f.next(), []);
  assert.ok(f.tasks().every(({ status }) => status === 'completed'));
});

test('readiness queries do not claim tasks and dependency-blocked claims preserve state', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  const before = f.read(state);
  assert.deepEqual(f.next(), ['alpha']);
  assert.deepEqual(f.next(), ['alpha']);
  assert.equal(f.get('alpha').owner, null);
  assert.equal(f.fail('claim', '--id', 'beta', '--owner', 'worker-beta').code, 'DEPENDENCY_BLOCKED');
  assert.equal(f.read(state), before);
  assert.equal(f.get('beta').status, 'pending');
});

test('owner-only transitions reject foreign start, block and complete without changing state', (t) => {
  const f = fixture(t, [task('alpha')]);
  f.ok('hydrate');
  f.ok('claim', '--id', 'alpha', '--owner', 'owner-a');
  let before = f.read(state);
  assert.equal(f.fail('start', '--id', 'alpha', '--owner', 'owner-b').code, 'OWNER_MISMATCH');
  assert.equal(f.read(state), before);
  f.ok('start', '--id', 'alpha', '--owner', 'owner-a');
  const evidence = f.evidence('alpha');
  before = f.read(state);
  for (const operation of ['block', 'complete']) {
    const extra = operation === 'block' ? ['--reason', 'foreign worker'] : ['--evidence', evidence.path];
    assert.equal(f.fail(operation, '--id', 'alpha', '--owner', 'owner-b', ...extra).code, 'OWNER_MISMATCH');
    assert.equal(f.read(state), before);
  }
  f.ok('block', '--id', 'alpha', '--owner', 'owner-a', '--reason', 'Missing prerequisite');
  assert.equal(f.get('alpha').status, 'blocked');
  assert.equal(f.get('alpha').owner, null);
  f.ok('reopen', '--id', 'alpha', '--reason', 'Prerequisite now available');
  assert.equal(f.get('alpha').status, 'pending');
  assert.deepEqual(f.next(), ['alpha']);
});

test('reopen refuses stealing active work and terminal evidence cannot skip start', (t) => {
  const f = fixture(t, [task('alpha')]);
  f.ok('hydrate');
  f.ok('claim', '--id', 'alpha', '--owner', 'owner-a');
  const evidence = f.evidence('alpha');
  const before = f.read(state);
  assert.equal(f.fail('reopen', '--id', 'alpha', '--reason', 'Steal work').code, 'INVALID_TRANSITION');
  assert.equal(f.fail('complete', '--id', 'alpha', '--owner', 'owner-a', '--evidence', evidence.path).code, 'INVALID_TRANSITION');
  assert.equal(f.read(state), before);
});
