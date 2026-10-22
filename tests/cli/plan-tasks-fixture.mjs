import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const runtime = fileURLToPath(new URL('../../.evcrate/source/.claude/scripts/plan-tasks.cjs', import.meta.url));
export const plan = 'plans/task-fixture/plan.md';
export const state = 'plans/task-fixture/tasks.json';

export function task(id, overrides = {}) {
  return {
    id, title: `Implement ${id}`, blocked_by: [], allowed_files: [`src/${id}.js`],
    constraints: ['Change only owned files.'], acceptance: ['The task behavior is implemented.'],
    verification: ['Run the focused behavior check.'], ...overrides
  };
}

function decode(result) {
  assert.ifError(result.error);
  assert.equal(result.signal, null, `CLI terminated: ${result.stderr}`);
  const lines = result.stdout.trim().split(/\r?\n/);
  assert.equal(lines.length, 1, `Expected one JSON envelope: ${result.stdout}\n${result.stderr}`);
  let body;
  try { body = JSON.parse(lines[0]); }
  catch (error) { assert.fail(`Invalid CLI JSON: ${result.stdout}\n${result.stderr}\n${error.message}`); }
  return { ...result, body };
}

export function success(result) {
  assert.equal(result.status, 0, JSON.stringify(result.body));
  assert.equal(result.body.ok, true, JSON.stringify(result.body));
  return result.body;
}

export function failure(result, code) {
  assert.notEqual(result.status, 0, JSON.stringify(result.body));
  assert.equal(result.body.ok, false);
  assert.equal(typeof result.body.error?.code, 'string');
  assert.ok(result.body.error.code.length > 0);
  assert.equal(typeof result.body.error.message, 'string');
  if (code) assert.equal(result.body.error.code, code);
  return result.body.error;
}

export function fixture(t, specs = [task('alpha'), task('beta', { blocked_by: ['alpha'] })]) {
  // Realpath the system temp directory: macOS and some CI hosts expose it through a symlink.
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'evcrate task-cli '));
  t.after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const phasePaths = new Map(specs.map((spec, index) => [spec.id,
    `plans/task-fixture/phase-${String(index + 1).padStart(2, '0')}-${spec.id}.md`]));
  const f = {
    root,
    path: (relative) => join(root, relative),
    read: (relative) => readFileSync(join(root, relative), 'utf8'),
    write(relative, content) {
      const target = join(root, relative);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, content);
    },
    json(relative, value) { f.write(relative, `${JSON.stringify(value, null, 2)}\n`); },
    phase: (id) => phasePaths.get(id),
    writePhase(spec, prose = `Implement the ${spec.id} behavior.`) {
      f.write(phasePaths.get(spec.id), `# ${spec.title}\n\n${prose}\n\n`
        + `- [ ] ${spec.title} <!-- evcrate-task:${spec.id} -->\n`
        + '- [ ] Unmanaged checklist item\n\n```evcrate-tasks\n'
        + `${JSON.stringify([spec], null, 2)}\n\`\`\`\n`);
    },
    runAt(operation, projectRoot, planPath, ...args) {
      return decode(spawnSync(process.execPath, [runtime, operation, '--root', projectRoot, '--plan', planPath, ...args],
        { cwd: root, encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }));
    },
    run(operation, ...args) { return f.runAt(operation, root, plan, ...args); },
    runAsync(operation, ...args) {
      return new Promise((resolve, reject) => {
        execFile(process.execPath, [runtime, operation, '--root', root, '--plan', plan, ...args],
          { cwd: root, encoding: 'utf8', timeout: 15000, maxBuffer: 8 * 1024 * 1024, windowsHide: true },
          (error, stdout, stderr) => {
            try {
              resolve(decode({ status: error ? error.code : 0, signal: error?.signal ?? null,
                error: error && typeof error.code !== 'number' ? error : undefined, stdout, stderr }));
            } catch (cause) { reject(cause); }
          });
      });
    },
    ok(operation, ...args) { return success(f.run(operation, ...args)); },
    fail(operation, ...args) { return failure(f.run(operation, ...args)); },
    get(id) { return f.ok('get', '--id', id).task; },
    tasks() { return f.ok('list').tasks; },
    next() { return f.ok('next').tasks.map(({ id }) => id); },
    start(id, owner = `worker-${id}`) {
      f.ok('claim', '--id', id, '--owner', owner);
      return f.ok('start', '--id', id, '--owner', owner).task;
    },
    evidence(id, mutate = () => {}) {
      const directory = `plans/task-fixture/reports/${id}`;
      const report = (gate) => {
        const relative = `${directory}/${gate}.md`;
        f.write(relative, `Test fixture for ${id}/${gate}; schema-integrity input, not a qualification receipt.\n`);
        return relative;
      };
      const check = (gate) => ({ status: 'passed', command: 'node --version', exit_code: 0, report: report(gate) });
      const bundle = {
        task_id: id, fingerprint: f.get(id).spec_fingerprint,
        implementation: { terminal: true, report: report('implementation') },
        verification: { compile: check('compile'), tests: check('tests'), smoke: check('smoke') },
        review: { status: 'passed', report: report('review') }
      };
      mutate(bundle);
      const path = `${directory}/evidence.json`;
      f.json(path, bundle);
      return { path, bundle };
    },
    complete(id, owner = `worker-${id}`) {
      f.start(id, owner);
      const evidence = f.evidence(id);
      f.ok('complete', '--id', id, '--owner', owner, '--evidence', evidence.path);
      return evidence;
    }
  };
  f.write(plan, '---\nstatus: pending\n---\n# Task fixture\n\nImplement a bounded fixture feature.\n\n'
    + specs.map((spec) => `[${spec.title}](./${phasePaths.get(spec.id).split('/').at(-1)})`).join('\n')
    + '\n\n<!-- evcrate-progress:start -->\nNot synchronized.\n<!-- evcrate-progress:end -->\n');
  for (const spec of specs) f.writePhase(spec);
  return f;
}
