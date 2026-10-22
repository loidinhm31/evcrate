import test from 'node:test';
import assert from 'node:assert/strict';
import { failure, fixture, success, task } from './plan-tasks-fixture.mjs';

for (const [name, first, second] of [
  ['directory descendants', 'src/shared', 'src/shared/worker.js'],
  ['case-normalized directory descendants', 'src/Shared', 'SRC/shared/worker.js'],
  ['case-normalized same file', 'src/Widget.js', 'src/widget.js']
]) {
  test(`${name} conflict while claimed, but unrelated path prefixes stay independent`, (t) => {
    const f = fixture(t, [task('alpha', { allowed_files: [first] }),
      task('beta', { allowed_files: [second] }), task('gamma', { allowed_files: ['src/shared-other/worker.js'] })]);
    f.ok('hydrate');
    f.ok('claim', '--id', 'alpha', '--owner', 'owner-alpha');
    assert.ok(!f.next().includes('beta'));
    assert.ok(f.next().includes('gamma'));
    assert.ok(f.get('beta').conflicts_with.includes('alpha'));
    assert.equal(f.fail('claim', '--id', 'beta', '--owner', 'owner-beta').code, 'OWNERSHIP_CONFLICT');
    f.ok('claim', '--id', 'gamma', '--owner', 'owner-gamma');
    f.ok('block', '--id', 'alpha', '--owner', 'owner-alpha', '--reason', 'Yield ownership');
    f.ok('claim', '--id', 'beta', '--owner', 'owner-beta');
    assert.equal(f.get('beta').owner, 'owner-beta');
  });
}

test('verification-only tasks with no writable files can be claimed independently', (t) => {
  const f = fixture(t, [task('alpha', { allowed_files: [] }), task('beta', { allowed_files: [] })]);
  f.ok('hydrate');
  f.ok('claim', '--id', 'alpha', '--owner', 'owner-alpha');
  f.ok('claim', '--id', 'beta', '--owner', 'owner-beta');
  assert.ok(f.tasks().every(({ status }) => status === 'claimed'));
});

test('real simultaneous CLI processes cannot both claim overlapping writable paths', async (t) => {
  const f = fixture(t, [task('alpha', { allowed_files: ['src/shared'] }),
    task('beta', { allowed_files: ['SRC/Shared/race.js'] })]);
  f.ok('hydrate');
  // Start both children before awaiting either result: no in-process runtime or mocked lock.
  const results = await Promise.all(['alpha', 'beta'].map((id) =>
    f.runAsync('claim', '--id', id, '--owner', `owner-${id}`)));
  const winners = results.filter(({ body }) => body.ok);
  assert.equal(winners.length, 1);
  const winner = success(winners[0]).task;
  for (const result of results.filter(({ body }) => !body.ok)) {
    assert.ok(['LOCKED', 'OWNERSHIP_CONFLICT'].includes(failure(result).code));
  }
  assert.equal(f.tasks().filter(({ status }) => status === 'claimed').length, 1);
  assert.equal(f.get(winner.id).owner, winner.owner);
  const loser = winner.id === 'alpha' ? 'beta' : 'alpha';
  f.ok('block', '--id', winner.id, '--owner', winner.owner, '--reason', 'Race winner terminal');
  f.ok('claim', '--id', loser, '--owner', `owner-${loser}`);
  assert.equal(f.get(loser).status, 'claimed');
});

test('same-task concurrent claim race has one durable owner and leaves a usable lock', async (t) => {
  const f = fixture(t, [task('alpha')]);
  f.ok('hydrate');
  const results = await Promise.all(Array.from({ length: 6 }, (_, index) =>
    f.runAsync('claim', '--id', 'alpha', '--owner', `racer-${index}`)));
  const winners = results.filter(({ body }) => body.ok);
  assert.equal(winners.length, 1);
  const winner = success(winners[0]).task;
  for (const result of results.filter(({ body }) => !body.ok)) {
    assert.ok(['LOCKED', 'INVALID_TRANSITION'].includes(failure(result).code));
  }
  assert.equal(f.get('alpha').owner, winner.owner);
  assert.equal(f.get('alpha').status, 'claimed');
  f.ok('start', '--id', 'alpha', '--owner', winner.owner);
  assert.equal(f.get('alpha').status, 'in_progress');
});
