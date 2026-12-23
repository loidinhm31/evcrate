# Debugger Report: Intermittent Failure of `without a terminal` Entry Test (Phase 2)

**Target:** `tests/cli/interactive-entry.test.mjs:142` (assertion `:151`)
**Base SHA:** `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Head SHA:** `42e77d55ffd6f97d53bd181f6c28289b0fd06e9b` (`feat/interactive-cli`)
**Environment:** Linux, Node `v26.13.1`, 16 CPUs, load average `27.8–35.8` during diagnosis (~40 during tester runs)
**Authority:** Diagnosis only; no tracked files modified.

---

## Executive Summary

Both observed failures (`status: null` in `entry-1.log` and `status: 1` in `test-cli.log`) come from the **same trigger**: the `10_000` ms `spawnSync` timeout (`tests/cli/interactive-entry.test.mjs:149`) firing under heavy host contention. It is **not** specific to bare `publish` (reproduction failed on `bots status` and `[]` with the same timeout signature).

When `spawnSync` times out on Node `v26.13.1`, Node sends `SIGTERM` **and closes the child's stdio pipes**, then waits for the child to exit:
- Timeout **before** `src/cli/evcrate.ts:19` (`process.once('SIGTERM', onTerminate)`) -> default `SIGTERM` kills child -> `status: null`, `signal: 'SIGTERM'`, `error.code: 'ETIMEDOUT'`.
- Timeout **after** `src/cli/evcrate.ts:19` and **before** `writeResult()` flushes `process.stdout.write()` (`src/cli/main.ts:13,69`, `src/cli/output.ts:138`) -> child catches `SIGTERM`, writes error JSON to the already-closed stdout pipe -> unhandled `Error: write EPIPE` on `process.stdout` -> Node exits **`1`**, overriding `process.exitCode` (`2` or `143`), while `spawnSync` still sets `error.code: 'ETIMEDOUT'` and empty `stdout`/`stderr`.
- `tests/cli/interactive-entry.test.mjs:151` asserts `assert.equal(result.status, 2, argv.join(' '))` without surfacing `result.error` or `result.signal`, hiding `ETIMEDOUT` in both failures.

**Smallest justified repair:** test-only edit to `tests/cli/interactive-entry.test.mjs` — raise `spawnSync` `timeout` at `:149` from `10_000` to `30_000` (matching `tests/cli/package-smoke.test.mjs:79,103`) and assert/include `result.error`, `result.signal`, and `result.stderr` in diagnostics.

---

## 1. Answers to the Four Questions

### Q1. What produced exit `1`, and what produced `status: null`? Same cause or two?

**Same root cause** (`spawnSync` 10 s timeout firing at `tests/cli/interactive-entry.test.mjs:149`), branching on whether the timeout fires before or after `src/cli/evcrate.ts:19` installs its `SIGTERM` listener:

1. **`status: null` (`entry-1.log`, `14679 ms`, `publish`):**
   - Timeout fires during Node startup / synchronous module imports (`src/cli/evcrate.ts:2-5`) before line 19 registers `process.once('SIGTERM', onTerminate)`.
   - Kernel terminates child on uncaught `SIGTERM` -> `spawnSync` returns `{ status: null, signal: 'SIGTERM', error: ETIMEDOUT }`.
   - Timing matches: 8–9 prior spawns (~4.7 s) + 10.0 s timeout = `14.68 s` (normal 10-spawn pass takes `2.74–3.31 s` in `entry-2..4.log` and our runs 7–10).
2. **`status: 1` (`test-cli.log`, `15338 ms`, `publish`):**
   - Timeout fires **after** `src/cli/evcrate.ts:19` registers `process.once('SIGTERM', onTerminate)` and **before** `writeResult()` completes `process.stdout.write(rendered)` (`src/cli/main.ts:13,69` -> `src/cli/output.ts:138`).
   - Because `spawnSync` closes stdio pipes on timeout while the child ignores default `SIGTERM` termination, `process.stdout.write()` emits an async `'error'` event (`EPIPE`) on `process.stdout`.
   - Neither `src/cli/evcrate.ts` nor `src/cli/main.ts` registers a `process.stdout` `'error'` handler (`grep -rn "EPIPE\|stdout\.on" src/` returned no stdout handlers). The async stream error bypasses both `main()`'s `try/catch` (`src/cli/main.ts:60`) and `run().catch()` (`src/cli/evcrate.ts:38`, which sets exit code `6`).
   - Node's uncaught-exception path terminates the child with **exit code `1`**, overriding `process.exitCode` (`2` or `143`). `spawnSync` returns `{ status: 1, signal: null, error: ETIMEDOUT, stdout: '', stderr: '' }`.
   - Timing matches: 8–9 prior spawns (~5.3 s) + 10.0 s timeout = `15.34 s`.
   - **Evidence (Node `v26.13.1` controlled reproducer mirroring `evcrate.ts`):**
     - Timeout before `process.once('SIGTERM', ...)`: `{ status: null, signal: 'SIGTERM', err: 'ETIMEDOUT' }`.
     - Timeout after `process.once('SIGTERM', ...)` + sync `process.stdout.write(...)` + `process.exitCode = 2`: `{ status: 1, signal: null, err: 'ETIMEDOUT', stdout: '', stderr: '' }`, child `uncaughtException` recorded `UNCAUGHT:EPIPE:write EPIPE`.
     - Timeout after `process.once('SIGTERM', ...)` + async delay before `process.stdout.write(...)` + `process.exitCode = signalCode ?? 2` (`143`): `{ status: 1, signal: null, err: 'ETIMEDOUT' }`.
     - Same without `process.stdout.write(...)` or with `process.stdout.on('error', ...)` ignoring `EPIPE`: `{ status: 2, signal: null, err: 'ETIMEDOUT' }`.
   - **Status of explanation:** Direct hook-free reproduction against the compiled CLI entrypoint file was blocked by the local tool hook (see Section 4), so the exact `test-cli.log` `1 !== 2` occurrence on the compiled binary is **inferred from matching timing (`15338 ms`), code path audit (`evcrate.ts:19` -> `main.ts:13,69` -> `output.ts:138`), elimination of all other exit-1 paths, and deterministic reproduction on the same Node `v26.13.1` runtime**.

### Q2. Is it a defect in the product, in the test, or in the environment?

- **Primary defect: Test + Environment.**
  - **Environment (trigger):** Host CPU/I/O contention (load avg `27.8–40` on 16 CPUs, compounded by parallel `node --test` workers in `npm run test:cli`) produces 7–12 s stalls across unrelated tests — including in-process tests that do not spawn `evcrate`:
    - `test-cli.log`: `without EVCRATE_HOME` (`10046 ms` vs `139 ms` in `menu.log`), `text rendering shows status` (`10543 ms`), `a process that showed one prompt` (`9741 ms` vs `97 ms` in `prompts.log`), `bare evcrate ... Esc` (`11336 ms`), `bare evcrate with one stream redirected` (`12390 ms`).
    - `entry-1..5.log` & our run (`task-50`): `incomplete commands in a terminal` (`14858 ms`, `12402 ms` vs `2215–2927 ms`), `bare evcrate ... Esc` (`10073 ms` in `entry-4.log`), `without a terminal` (`12013 ms` PASS in `entry-5.log`, `14831 ms` and `17576 ms` PASS in our runs 1–2).
  - **Test (`tests/cli/interactive-entry.test.mjs:146-154`):**
    - `timeout: 10_000` (`:149`) is the tightest CLI `spawnSync` timeout in `tests/cli/` (compare `tests/cli/package-smoke.test.mjs:79,103` `30_000`, `tests/cli/interactive-test-helpers.mjs:167` `20_000`, `tests/cli/plan-tasks-fixture.mjs:72,78` `15_000`) and runs 10 sequential cold Node spawns per test execution.
    - `assert.equal(result.status, 2, argv.join(' '))` (`:151`) drops `result.error`, `result.signal`, and `result.stderr`, obscuring `ETIMEDOUT`.
- **Product (`src/cli/arguments.ts`, `src/cli/main.ts`, `src/cli/evcrate.ts`):**
  - Bare `publish` parsing (`src/cli/arguments.ts:120,145`) is **not** defective; it always throws `ControlPlaneError('USAGE_INVALID')` -> exit `2`.
  - Secondary pre-existing behavior: `src/cli/evcrate.ts` catches `SIGTERM` (`:19`) without an `EPIPE` listener on `process.stdout`, causing uncaught `EPIPE` -> exit `1` whenever stdout closes before `writeResult()`. Not a regression and not the trigger of the flake.

### Q3. Did phase 2 introduce it, or does it already exist at the base SHA?

- **The failing test was introduced in Phase 2:** `git ls-tree --name-only d754d69535e4a1b159cfb9287b3dc046bca48182 tests/cli/` confirms `tests/cli/interactive-entry.test.mjs` (and its `10_000` ms `spawnSync` loop + terse assertion) did not exist at base SHA.
- **The `SIGTERM` + unhandled `EPIPE` -> exit `1` CLI behavior already existed at base SHA (`d754d69535e4a1b159cfb9287b3dc046bca48182`):**
  - `git show d754d69535e4a1b159cfb9287b3dc046bca48182:src/cli/evcrate.ts` already registers `process.once('SIGTERM', onTerminate)` at `:17` and calls `main(process.argv.slice(2), runtime)` at `:24` with no `EPIPE` handler.
  - `git diff d754d69535e4a1b159cfb9287b3dc046bca48182..42e77d55ffd6f97d53bd181f6c28289b0fd06e9b -- src/cli/main.ts src/cli/arguments.ts src/cli/output.ts` is empty.
  - For `argv = ['publish']`, `src/cli/evcrate.ts:29` (`argv.length === 0 && canOpenMenu(process)`) short-circuits on `argv.length === 0` (`false`) and invokes `main(argv, runtime)` identically to base SHA.
  - Phase 2 added 2 static imports to `src/cli/evcrate.ts` (`./interactive/main-menu.js`, `./interactive/menu-gate.js`; 8 files in `src/cli/interactive/` out of 205 `.ts` files in `src/`), only marginally affecting cold-start cost relative to the pre-existing `../adapters/index.js` + `./main.js` graph.

### Q4. What is the smallest justified repair, and which files does it touch?

- **Files touched (1 file):** `tests/cli/interactive-entry.test.mjs` only (no product code or frozen CLI interface changes).
- **Change at `tests/cli/interactive-entry.test.mjs:148-151`:**
  1. Increase `timeout: 10_000` to `timeout: 30_000` (consistent with `tests/cli/package-smoke.test.mjs:79,103`).
  2. Surface spawn failures explicitly before/in the status assertion (e.g., assert `result.error === undefined` and include `argv`, `extra`, `result.signal`, `result.error?.message`, and `result.stderr` in assertion failure messages) so timeouts never present as bare `1 !== 2` or `null !== 2`.
- **Not recommended in minimal repair:** Adding a `process.stdout` `EPIPE` handler in `src/cli/evcrate.ts` changes broken-pipe exit semantics outside the test failure and touches frozen CLI contracts; keep out of scope unless explicitly requested.

---

## 2. Reproduction Attempts, Run Counts, and Results

| Attempt | Command / Method | Runs | Pass | Fail | Key Evidence |
| --- | --- | --- | --- | --- | --- |
| Full entry suite | `node --test tests/cli/interactive-entry.test.mjs` | 1 | 1 | 0 | 11/11 pass (`22.19 s`), but Test 10 (`incomplete commands in a terminal`) spiked to `12402 ms` (normal `2.2–2.9 s`). |
| Isolated failing test | `node --test --test-name-pattern="without a terminal" tests/cli/interactive-entry.test.mjs` | 10 | 8 | 2 | **Run 3 FAIL:** `bots status`, `null !== 2` (`15188 ms`). **Run 5 FAIL:** `[]` (empty label), `null !== 2` (`10246 ms`). Passes: Run 1 `14831 ms`, Run 2 `17576 ms`, Run 4 `7011 ms`, Run 6 `4642 ms`, Runs 7–10 `2744–3151 ms`. All 8 passing runs executed bare `publish` twice (`{}` and `CI=1`) with exit `2`. |
| Node `v26.13.1` `spawnSync` timeout probe 1 | `node -e` spawning child with/without `SIGTERM` handler across timeouts `5–100 ms` | 12 cases | — | — | Before handler: `status: null, signal: 'SIGTERM', err: 'ETIMEDOUT'`. After handler (no stdout write): `status: 0, signal: null, err: 'ETIMEDOUT'`. |
| Node `v26.13.1` `spawnSync` timeout + `stdout.write` probe 2 | `node -e` mirroring `evcrate.ts` (`process.once('SIGTERM', ...)` + `process.stdout.write` + `process.exitCode = 2`) | 10 cases | — | — | `timeout: 5–30 ms` -> `status: null, signal: 'SIGTERM', err: 'ETIMEDOUT'`. `timeout: 50–190 ms` -> **`status: 1, signal: null, err: 'ETIMEDOUT', stdout: '', stderr: ''`**. `timeout: 250 ms` -> `status: 2, stdout: 'hello'`. |
| Node `v26.13.1` `EPIPE` causation probe 3 | `node -e` with `uncaughtException` logger, no-write control, `exitCode=2`/`143`, async tick, and `EPIPE` guard | 9 cases | — | — | Confirmed child crash is `UNCAUGHT:EPIPE:write EPIPE`; overrides both `exitCode=2` and `signalCode=143` to exit `1`; removing `stdout.write` or handling `EPIPE` returns `status: 2`. |

---

## 3. Alternatives Ruled Out

1. **Defect in bare `publish` argument parsing or dispatch:** Ruled out. `src/cli/arguments.ts:120` checks `dryRun !== apply` (`false !== false` -> `false`) and falls through to `fail('USAGE_INVALID')` at `:145` before `resolveInvocationContext` or `dispatchInvocation`. `src/errors/control-plane-error.ts:34-36` defines exit codes `{0, 2, 3, 4, 5, 6}` only (never `1`). `grep -rn "process\.exit" src/` and `grep -rn "exitCode\s*=" src/` confirmed no CLI execution path ever sets `1` (`src/adapters/vscode/support.ts` hits are embedded template strings; `src/distribution/target-worker.ts:148` runs only in worker processes).
2. **`publish`-specific failure:** Ruled out empirically. Our 10-run reproduction failed on `bots status` (Run 3) and `[]` (Run 5) — never on `publish` — while every non-timed-out run of `publish` exited `2`. `publish` failed in both tester logs because it is the last argv in the 10-spawn loop (`tests/cli/interactive-entry.test.mjs:146`) and both failures occurred at ~15 s (`~5 s` prior spawns + `10 s` timeout).
3. **Concurrent build or file mutation from another `test:cli` test corrupting compiled outputs (e.g., `MODULE_NOT_FOUND` -> exit `1`):** Ruled out. Grepped `tests/cli/` and `tests/context/` for `spawn|exec|fork|build|npm|writeFileSync|rmSync`: `tests/cli/package-smoke.test.mjs:14,30` passes `--ignore-scripts` (does not trigger `prepack`/`build-typescript.mjs`); `tests/cli/publication.test.mjs:18` builds manifests inside a `mkdtempSync` temp fixture; no CLI or context test writes to workspace build artifacts.
4. **`evcrate.ts` top-level `.catch()` handler returning `1`:** Ruled out. `src/cli/evcrate.ts:49` sets `process.exitCode = signalCode ?? 6` (never `1`).
5. **Phase 2 menu-gate logic triggering on `publish`:** Ruled out. `src/cli/evcrate.ts:29` checks `argv.length === 0 && canOpenMenu(process)`, which short-circuits on `argv.length === 0` for `['publish']` (and without a TTY `canOpenMenu` returns `false` for `[]` too).

---

## 4. Hook Limitations & Verification

- **Blocked by local tool hook (not worked around):** Reading or executing commands naming the build-output directory was denied by the pre-tool hook (confirmed on one `read_file` attempt). Direct standalone `node` probes against the compiled CLI path could not be run; all compiled-CLI observations came from `node --test tests/cli/interactive-entry.test.mjs` and tester logs, complemented by Node `v26.13.1` `spawnSync` reproducers.
- **Verification:** `git status --porcelain` and `git rev-parse HEAD` checked after writing this report to verify no tracked files changed and `HEAD` remains `42e77d55ffd6f97d53bd181f6c28289b0fd06e9b`.

---

## Unresolved Questions

1. Should `src/cli/evcrate.ts` eventually handle `EPIPE` on `process.stdout` (for non-test broken-pipe invocations like `evcrate ... | head -n 0`), or keep current Node default exit `1` behavior as part of frozen CLI contracts?
2. Should `tests/cli/interactive-entry.test.mjs:146` keep 10 sequential cold CLI spawns inside one test (with `timeout: 30_000`), or also reduce redundant `CI=1` spawns for non-empty argvs already covered by `menu-gate` unit tests?
