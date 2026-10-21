import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync } from 'node:fs';
import { failure, fixture, plan, state, task } from './plan-tasks-fixture.mjs';

for (const path of ['../escape.js', '/absolute.js', 'C:/absolute.js', 'src/../escape.js', 'src/*.js']) {
  test(`unsafe allowed_files identity ${JSON.stringify(path)} preserves prior state`, (t) => {
    const f = fixture(t, [task('alpha')]);
    f.ok('hydrate');
    const before = f.read(state);
    f.writePhase(task('alpha', { allowed_files: [path] }));
    f.fail('hydrate');
    assert.equal(f.read(state), before);
  });
}

test('portable plan traversal and absolute plan paths are rejected without touching valid state', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  const before = f.read(state);
  failure(f.runAt('hydrate', f.root, '../outside/plan.md'));
  failure(f.runAt('hydrate', f.root, f.path(plan)));
  failure(f.runAt('hydrate', '.', plan));
  assert.equal(f.read(state), before);
});

test('linked phase traversal cannot replace valid task state', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  const before = f.read(state);
  f.write(plan, `${f.read(plan)}\n[Escaping phase](../../../phase-99-outside.md)\n`);
  f.fail('hydrate');
  assert.equal(f.read(state), before);
});

for (const [name, mutate] of [
  ['truncated JSON', () => '{"version":'],
  ['unsupported version', (s) => { s.version = 999; }],
  ['unknown task status', (s) => { s.tasks[0].status = 'magically-done'; }],
  ['duplicate task identity', (s) => { s.tasks.push(structuredClone(s.tasks[0])); }],
  ['foreign project identity', (s) => { s.project_root = '/another/project'; }]
]) {
  test(`malformed state: ${name} is preserved byte-for-byte by reads and hydration`, (t) => {
    const f = fixture(t);
    f.ok('hydrate');
    const current = JSON.parse(f.read(state));
    const replacement = mutate(current);
    f.write(state, replacement ?? JSON.stringify(current));
    const corrupt = f.read(state);
    for (const operation of ['list', 'hydrate']) {
      assert.equal(f.fail(operation).code, 'STATE_INVALID');
      assert.equal(f.read(state), corrupt);
    }
  });
}

test('unsafe evidence/report traversal cannot complete work or mutate authority', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  f.start('alpha');
  const evidence = f.evidence('alpha', (e) => { e.review.report = '../outside-review.md'; });
  const before = f.read(state);
  f.fail('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', evidence.path);
  f.fail('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', '../outside-evidence.json');
  assert.equal(f.read(state), before);
  assert.equal(f.get('beta').ready, false);
});

function directoryLink(t, f, alias, target) {
  mkdirSync(f.path(target), { recursive: true });
  try { symlinkSync(f.path(target), f.path(alias), process.platform === 'win32' ? 'junction' : 'dir'); }
  catch (error) {
    if (!['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP'].includes(error.code)) throw error;
    t.skip(`Directory symlink/junction unavailable: ${error.code}`);
    return false;
  }
  return true;
}

test('symlink or junction ancestry in allowed files is rejected where supported', (t) => {
  const f = fixture(t, [task('alpha')]);
  f.ok('hydrate');
  const before = f.read(state);
  if (!directoryLink(t, f, 'linked-source', 'real-source')) return;
  f.writePhase(task('alpha', { allowed_files: ['linked-source/file.js'] }));
  assert.equal(f.fail('hydrate').code, 'PATH_UNSAFE');
  assert.equal(f.read(state), before);
});

test('plan directory aliases are rejected rather than followed where supported', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  const before = f.read(state);
  if (!directoryLink(t, f, 'linked-plan', 'plans/task-fixture')) return;
  assert.equal(failure(f.runAt('list', f.root, 'linked-plan/plan.md')).code, 'PATH_UNSAFE');
  assert.equal(f.read(state), before);
});

test('report directory aliases cannot satisfy terminal evidence where supported', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  f.start('alpha');
  if (!directoryLink(t, f, 'linked-reports', 'real-reports')) return;
  f.write('real-reports/review.md', 'Existing review fixture through unsafe alias.\n');
  const evidence = f.evidence('alpha', (e) => { e.review.report = 'linked-reports/review.md'; });
  const before = f.read(state);
  f.fail('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', evidence.path);
  assert.equal(f.read(state), before);
});
