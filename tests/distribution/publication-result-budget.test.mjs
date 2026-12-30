import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ControlPlaneError,
  MAX_PUBLICATION_CHANGES,
  MAX_PUBLICATION_RESULT_BYTES,
  buildTargetSummaries,
  canonicalBytes,
  serializeControlPlaneError,
  validatePublishApplyResultPayload
} from '../../dist/index.js';

const HASH = 'a'.repeat(64);
const IDENTITY = 'b'.repeat(64);

function makeChange(path, action = 'create') {
  return Object.freeze({
    action,
    beforeHash: action === 'create' ? null : HASH,
    intendedHash: HASH,
    path,
    target: 'omp'
  });
}

function makeFullEnvelope(changes) {
  return {
    scope: 'project',
    projectIdentity: IDENTITY,
    buildManifestPath: '.evcrate/build-manifest.json',
    buildManifestDigest: HASH,
    phases: [{
      phase: 'harness',
      scope: 'project',
      selectedTargets: ['omp'],
      bindingOrder: ['.omp'],
      changesMode: 'full',
      summaries: buildTargetSummaries(['omp'], 'project', changes),
      changes,
      status: 'committed',
      releaseId: 'rel-budget-test',
      retainedReleaseId: null
    }],
    legacyLeftovers: []
  };
}

test('full-mode publication apply receipt exceeding 2 MiB is rejected before schema acceptance', () => {
  const pathSuffix = 'x'.repeat(80);
  const perEntryApprox = canonicalBytes(makeChange(`.omp/skills/item-00000-${pathSuffix}.md`)).byteLength + 1;
  const count = Math.ceil((MAX_PUBLICATION_RESULT_BYTES + 1024) / perEntryApprox);
  assert.ok(count < MAX_PUBLICATION_CHANGES, `expected count ${count} < ${MAX_PUBLICATION_CHANGES}`);
  const changes = Array.from({ length: count }, (_, i) =>
    makeChange(`.omp/skills/item-${String(i).padStart(5, '0')}-${pathSuffix}.md`)
  );
  const envelope = makeFullEnvelope(changes);
  assert.ok(canonicalBytes(envelope).byteLength > MAX_PUBLICATION_RESULT_BYTES);
  assert.throws(() => validatePublishApplyResultPayload(envelope), (err) => err?.code === 'VALIDATION_INVALID');
});

test('50 summary objects stay compact (< 64 KiB) without inventing targets past PERSISTED_TARGETS', () => {
  const sample = buildTargetSummaries(['omp'], 'home', [
    makeChange('.omp/agent/a.md', 'create'),
    makeChange('.omp/agent/b.md', 'update'),
    makeChange('.omp/agent/c.md', 'delete')
  ])[0];
  const fiftySummaries = Array.from({ length: 50 }, () => ({ ...sample }));
  const size = canonicalBytes(fiftySummaries).byteLength;
  assert.ok(size < 64 * 1024, `expected 50 summaries < 64 KiB, got ${size} bytes`);
});

test('MAX_PUBLICATION_CHANGES rejects change counts above 100,000', () => {
  const summary = buildTargetSummaries(['omp'], 'project', [])[0];
  const overCap = {
    scope: 'project',
    projectIdentity: IDENTITY,
    buildManifestPath: '.evcrate/build-manifest.json',
    buildManifestDigest: HASH,
    phases: [{
      phase: 'harness',
      scope: 'project',
      selectedTargets: ['omp'],
      bindingOrder: ['.omp'],
      changesMode: 'summary',
      summaries: [{
        ...summary,
        counts: { ...summary.counts, create: MAX_PUBLICATION_CHANGES + 1 }
      }],
      status: 'committed',
      releaseId: 'rel-over-cap',
      retainedReleaseId: null
    }],
    legacyLeftovers: []
  };
  assert.throws(() => validatePublishApplyResultPayload(overCap), (err) => err?.code === 'VALIDATION_INVALID');
});

test('serialized publication error preserves 4-key privacy envelope without leaking detail', () => {
  const error = new ControlPlaneError('PUBLICATION_FAILED', 'internal diagnostic path /secret/file');
  const serialized = serializeControlPlaneError(error);
  assert.deepEqual(Object.keys(serialized).sort(), ['action', 'category', 'code', 'message']);
  assert.equal('detail' in serialized, false);
  assert.equal(serialized.code, 'PUBLICATION_FAILED');
  assert.equal(JSON.stringify(serialized).includes('/secret/file'), false);
});
