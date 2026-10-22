import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fixture, plan, state } from './plan-tasks-fixture.mjs';

const namespace = ['--host', 'fixture-native-host', '--session', 'session-one'];
const project = (f, args = namespace) => f.ok('project', ...args);
const nativeID = (projection, id) => projection.tasks.find((entry) => entry.id === id).native_id;

test('projection exposes current portable identity without inventing native IDs or changing execution', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  const before = f.read(state);
  const output = project(f);
  assert.equal(resolve(output.project_root), resolve(f.root));
  assert.equal(output.plan, plan);
  assert.equal(output.host, 'fixture-native-host');
  assert.equal(output.session, 'session-one');
  assert.deepEqual(output.tasks.map(({ id }) => id), ['alpha', 'beta']);
  for (const entry of output.tasks) {
    const contract = f.get(entry.id);
    assert.equal(entry.spec_fingerprint, contract.spec_fingerprint);
    assert.equal(entry.title, contract.title);
    assert.deepEqual(entry.blocked_by, contract.blocked_by);
    assert.equal(entry.status, 'pending');
    assert.equal(entry.native_id, null);
    assert.equal(resolve(entry.project_root), resolve(f.root));
    assert.equal(entry.plan, plan);
  }
  assert.equal(f.read(state), before);
  assert.deepEqual(f.next(), ['alpha']);
});

test('real returned native mappings survive new processes and binding is idempotent within a namespace', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  f.ok('bind', '--id', 'alpha', ...namespace, '--native-id', 'actual-returned-42');
  assert.equal(nativeID(project(f), 'alpha'), 'actual-returned-42');
  f.ok('bind', '--id', 'alpha', ...namespace, '--native-id', 'actual-returned-42');
  f.ok('hydrate');
  assert.equal(nativeID(project(f), 'alpha'), 'actual-returned-42');
  assert.equal(nativeID(project(f), 'beta'), null);
  assert.equal(f.get('alpha').status, 'pending');
  const before = f.read(state);
  assert.equal(f.fail('bind', '--id', 'beta', ...namespace, '--native-id', 'actual-returned-42').code, 'NATIVE_ID_CONFLICT');
  assert.equal(f.read(state), before);
  assert.equal(nativeID(project(f), 'alpha'), 'actual-returned-42');
  assert.equal(nativeID(project(f), 'beta'), null);
});

test('host and session namespace isolation allow IDs reused by a different board, never leak old mappings', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  f.ok('bind', '--id', 'alpha', ...namespace, '--native-id', '42');
  for (const args of [
    ['--host', 'fixture-native-host', '--session', 'session-two'],
    ['--host', 'another-host', '--session', 'session-one']
  ]) {
    assert.equal(nativeID(project(f, args), 'alpha'), null);
    f.ok('bind', '--id', 'beta', ...args, '--native-id', '42');
    assert.equal(nativeID(project(f, args), 'beta'), '42');
    assert.equal(nativeID(project(f, args), 'alpha'), null);
  }
  assert.equal(nativeID(project(f), 'alpha'), '42');
  assert.equal(nativeID(project(f), 'beta'), null);
});

test('managed sync is byte-idempotent, updates only marked checkboxes and keeps fingerprints current', (t) => {
  const f = fixture(t);
  f.write(plan, `${f.read(plan)}\n- [ ] Unmanaged overview checklist\n`);
  f.ok('hydrate');
  f.complete('alpha');
  const fingerprints = new Map(f.tasks().map(({ id, spec_fingerprint }) => [id, spec_fingerprint]));
  const result = f.ok('sync');
  assert.ok(Array.isArray(result.updated));
  assert.ok(Array.isArray(result.diagnostics));
  const phase = f.read(f.phase('alpha'));
  assert.match(phase, /- \[x\] Implement alpha <!-- evcrate-task:alpha -->/i);
  assert.match(phase, /- \[ \] Unmanaged checklist item/);
  assert.match(f.read(f.phase('beta')), /- \[ \] Implement beta <!-- evcrate-task:beta -->/);
  assert.match(f.read(plan), /- \[ \] Unmanaged overview checklist/);
  assert.ok(!f.read(plan).includes('Not synchronized.'));
  const overview = f.read(plan);
  const second = f.ok('sync');
  assert.deepEqual(second.updated, []);
  assert.equal(f.read(plan), overview);
  assert.equal(f.read(f.phase('alpha')), phase);
  f.ok('hydrate');
  for (const entry of f.tasks()) assert.equal(entry.spec_fingerprint, fingerprints.get(entry.id));
  assert.equal(f.get('alpha').status, 'completed');
  assert.deepEqual(f.next(), ['beta']);
});

test('managed status exclusions do not exclude arbitrary prose or marker text', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  const fingerprint = f.get('alpha').spec_fingerprint;
  f.write(plan, f.read(plan).replace('status: pending', 'status: in-progress'));
  assert.equal(f.get('alpha').spec_fingerprint, fingerprint);
  f.write(f.phase('alpha'), f.read(f.phase('alpha')).replace('- [ ] Implement alpha', '- [x] Implement alpha'));
  assert.equal(f.get('alpha').spec_fingerprint, fingerprint);
  f.write(f.phase('alpha'), f.read(f.phase('alpha')).replace('Implement alpha <!--', 'Different task marker text <!--'));
  assert.equal(f.fail('get', '--id', 'alpha').code, 'SPEC_DRIFT');
});

for (const marker of ['missing', 'duplicate', 'unknown']) {
  test(`sync reports ${marker} markers and preserves unmanaged content`, (t) => {
    const f = fixture(t);
    const phase = f.phase('alpha');
    if (marker === 'missing') f.write(phase, f.read(phase).replace('<!-- evcrate-task:alpha -->', ''));
    if (marker === 'duplicate') f.write(phase, `${f.read(phase)}\n- [ ] Duplicate <!-- evcrate-task:alpha -->\n`);
    if (marker === 'unknown') f.write(phase, `${f.read(phase)}\n- [ ] Unknown <!-- evcrate-task:foreign -->\n`);
    f.ok('hydrate');
    const result = f.ok('sync');
    assert.ok(result.diagnostics.length > 0);
    assert.match(f.read(phase), /- \[ \] Unmanaged checklist item/);
    assert.equal(f.get('alpha').status, 'pending');
  });
}
