import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { fixture, state, task } from './plan-tasks-fixture.mjs';

const invalidBundles = [
  ['nonterminal implementation', (e) => { e.implementation.terminal = false; }],
  ['missing implementation', (e) => { delete e.implementation; }],
  ['foreign task ID', (e) => { e.task_id = 'other-task'; }],
  ['old fingerprint', (e) => { e.fingerprint = '0'.repeat(64); }],
  ['failed tests', (e) => { e.verification.tests.status = 'failed'; e.verification.tests.exit_code = 1; }],
  ['nonzero passing check', (e) => { e.verification.compile.exit_code = 2; }],
  ['missing smoke', (e) => { delete e.verification.smoke; }],
  ['missing review', (e) => { delete e.review; }],
  ['failed review with high score', (e) => { e.review.status = 'failed'; e.review.score = 10; }],
  ['extra top-level field', (e) => { e.approved = true; }],
  ['unexplained compile exemption', (e) => { e.verification.compile = { status: 'not_applicable', report: e.verification.compile.report }; }],
  ['unauthorized tests waiver', (e) => { e.verification.tests = { status: 'waived', report: e.verification.tests.report }; }]
];

for (const [name, mutate] of invalidBundles) {
  test(`completion rejects ${name}; dependent remains blocked`, (t) => {
    const f = fixture(t);
    f.ok('hydrate');
    f.start('alpha');
    const evidence = f.evidence('alpha', mutate);
    const before = f.read(state);
    assert.equal(f.fail('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', evidence.path).code, 'EVIDENCE_INVALID');
    assert.equal(f.read(state), before);
    assert.equal(f.get('alpha').status, 'in_progress');
    assert.equal(f.get('beta').ready, false);
    assert.deepEqual(f.next(), []);
  });
}

test('completion requires existing nonempty reports, not only a valid envelope', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  f.start('alpha');
  const evidence = f.evidence('alpha');
  const before = f.read(state);
  f.write(evidence.bundle.review.report, '');
  f.fail('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', evidence.path);
  assert.equal(f.read(state), before);
  rmSync(f.path(evidence.bundle.review.report));
  f.fail('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', evidence.path);
  assert.equal(f.read(state), before);
  assert.equal(f.get('beta').ready, false);
});

for (const mutation of ['report-bytes', 'evidence-bytes', 'missing-report', 'missing-evidence']) {
  test(`completed evidence ${mutation} mutation blocks downstream readiness and claim`, (t) => {
    const f = fixture(t);
    f.ok('hydrate');
    const evidence = f.complete('alpha');
    assert.deepEqual(f.next(), ['beta']);
    if (mutation === 'report-bytes') f.write(evidence.bundle.review.report, 'Report changed after completion.\n');
    if (mutation === 'evidence-bytes') f.write(evidence.path, `${f.read(evidence.path)} \n`);
    if (mutation === 'missing-report') rmSync(f.path(evidence.bundle.verification.tests.report));
    if (mutation === 'missing-evidence') rmSync(f.path(evidence.path));
    assert.equal(f.get('beta').ready, false);
    assert.ok(f.get('beta').diagnostics.includes('DEPENDENCY_EVIDENCE_INVALID'));
    assert.ok(f.get('alpha').diagnostics.includes('EVIDENCE_INVALID'));
    assert.deepEqual(f.next(), []);
    f.fail('claim', '--id', 'beta', '--owner', 'worker-beta');
    assert.equal(f.get('beta').status, 'pending');
  });
}

function waiveTests(f, e) {
  f.write('project-policy.md', 'Fixture policy: tests may be explicitly waived for the documentation-only fixture.\n');
  e.verification.tests = {
    status: 'waived', authorization: 'project-policy.md: documentation-only fixture policy',
    report: e.verification.tests.report
  };
}

test('explicit tests waiver and justified compile exemption allow completion without claiming tests passed', (t) => {
  const f = fixture(t);
  f.ok('hydrate');
  f.start('alpha');
  const evidence = f.evidence('alpha', (e) => {
    waiveTests(f, e);
    e.verification.compile = {
      status: 'not_applicable', reason: 'Documentation-only fixture has no compiled sources.',
      report: e.verification.compile.report
    };
  });
  assert.equal(f.ok('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', evidence.path).task.status, 'completed');
  assert.equal(JSON.parse(f.read(evidence.path)).verification.tests.status, 'waived');
  assert.deepEqual(f.next(), ['beta']);
});

for (const gate of ['compile', 'smoke', 'review']) {
  for (const status of ['failed', 'waived']) {
    test(`explicit tests waiver cannot bypass ${status} ${gate} gate`, (t) => {
      const f = fixture(t, [task('alpha')]);
      f.ok('hydrate');
      f.start('alpha');
      const evidence = f.evidence('alpha', (e) => {
        waiveTests(f, e);
        if (gate === 'review') e.review.status = status;
        else {
          e.verification[gate].status = status;
          if (status === 'failed') e.verification[gate].exit_code = 1;
        }
      });
      assert.equal(f.fail('complete', '--id', 'alpha', '--owner', 'worker-alpha', '--evidence', evidence.path).code, 'EVIDENCE_INVALID');
      assert.equal(f.get('alpha').status, 'in_progress');
    });
  }
}
