# Code Review: Phase 09 — Closed Output Pipe (`feat/interactive-cli`, Fix Cycle 1)

**Base SHA:** `3a746a6968fc40f6d0d45ca34da2149c5ca36a1b`
**Previous Head SHA:** `6aa95bec6fe3d0a343a6ed1a69cb2df60b31feab`
**Head SHA:** `3b09fcb8ce5738c59e4b5ee7e2f3895201c67842`
**Plan:** `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-09-closed-output-pipe.md`
**Merge-risk report:** `plans/reports/merge-risk-261223-interactive-cli-phase-09-fix-1.md`
**Score:** 10/10

## Scope & Reviewed Files

Changed in `3a746a69..3b09fcb8` (2 files, +156 lines):
- `src/cli/evcrate.ts` (+10 lines; 60 lines total, under 200-line source limit; unchanged since review 1)
- `tests/cli/closed-output-pipe.test.mjs` (+146 lines; +49/-12 in fix 1 `6aa95bec..3b09fcb8`)

Context inspected (read-only):
- `README.md`, `docs/code-standards.md`, `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-09-closed-output-pipe.md`
- `src/cli/main.ts`, `src/cli/dispatch.ts`, `src/cli/output.ts`, `src/cli/orchestration-mode-seed.ts`, `src/cli/vscode-settings-registration.ts`, `src/cli/vscode-companion-installation.ts`, `src/cli/vscode-editor-launcher.ts`, `src/cli/process-runner.ts`, `src/adapters/vscode/companion-cli-contracts.ts`, `src/context/path-resolution.ts`, `src/cli/interactive/menu-gate.ts`, `src/cli/interactive/menu-terminal.ts`, `src/index.ts`
- `tests/cli/interactive-test-helpers.mjs`, `tests/cli/vscode-settings-registration.test.mjs`
- `plans/reports/tester-261223-interactive-cli-phase-09-fix-1.md`
- `/home/loidinh/WS/evcrate/plans/261222-2118-interactive-cli/reports/evc-code-reviewer-261223-interactive-cli-phase-09.md`

Direct verification on `3b09fcb8`:
- `npm run build` → exit 0
- `node --test tests/cli/closed-output-pipe.test.mjs` → exit 0 (9 pass, 0 fail, 0 skip, 3.4 s; publish test 2.1 s)
- `node --test tests/cli/interactive-entry.test.mjs` → exit 0 (11 pass, 0 fail, 0 skip)
- `git diff --check 3a746a69..3b09fcb8` → exit 0
- `timeout --foreground -s KILL 0.1 sleep 5` → exit 137 (`timeout (GNU coreutils) 9.7`)
- `command -v evcrate` → exit 1 (`evcrate not on PATH`)
- Independent tester report (`plans/reports/tester-261223-interactive-cli-phase-09-fix-1.md`): 5/5 runs of `closed-output-pipe.test.mjs` (9/0/0), `npm run test:cli` exit 0 (260 pass, 0 fail, 1 Windows-only skip).

## Visual Summary (Show Me)

```mermaid
flowchart LR
  S["CLI startup (src/cli/evcrate.ts:21-28)"] --> T{"stream.isTTY? (stdout/stderr)"}
  T -- "yes (TTY / menu)" --> M["No listener; menu handles EIO -> exit 130"]
  T -- "no (pipe / file)" --> L["stream.on('error', ignoreClosedPipe)"]
  L --> E{"error.code === 'EPIPE'?"}
  E -- "yes" --> Q["Return quietly; work finishes & keeps run() exitCode"]
  E -- "no (e.g. ENOSPC)" --> F["Rethrow -> exit 1 + error on stderr"]
```

Fix cycle 1 test delta (`tests/cli/closed-output-pipe.test.mjs`, `6aa95bec..3b09fcb8`):

```diff
 tests/cli/closed-output-pipe.test.mjs
-  assert.deepEqual(result, { code, stdout: '', stderr: '' })  # vacuous stdout check
+  assert.equal(result.code, code); assert.equal(result.stderr, '')
+  test('publish runs to its end when stderr closes')          # real publish + 4 editor calls after stderr EPIPE
-  pidFile + process.kill(-Number(...), 'SIGKILL') in finally  # PGID-0 / ESRCH hazard
+  timeout --foreground -s KILL 60 inside setsid               # bounded orphan; hang -> code=137
```

## Overall Assessment

Production code (`src/cli/evcrate.ts:21-28`) remains minimal, exact, and compliant with phase 9 architecture, owner decisions, and `docs/code-standards.md`: zero dependencies, zero library-import side effects (`src/index.ts` and `src/cli/main.ts` untouched), strict `EPIPE`-only filter on non-TTY streams, persistent `.on` registration, and no `process.exit` / `exitCode` mutation. Fix cycle 1 cleanly resolves Warning 1 and Suggestions 1–2 from the first review with no new security, performance, architecture, or YAGNI/KISS/DRY issues.

## Critical Issues

None.

## Warnings

None.

## Suggestions

None.

## First Review Findings Resolution

| Prior finding | Status | Evidence |
|---|---|---|
| **Warning 1:** `process.kill(-Number(readFileSync(pidFile)), 'SIGKILL')` PGID-0 / `ESRCH` hazard | **Resolved** | `tests/cli/closed-output-pipe.test.mjs:123-146` removes `pidFile`, `process.kill`, and `try/finally`. Line `:127` bounds `evcrate` with `timeout --foreground -s KILL "$1" "$2" "$3"` (`60` s, verified exit `137` on host GNU coreutils `timeout 9.7`), and `:143-144` polls up to `2 * HANG_GUARD_MS` so a hang surfaces cleanly as `code=137\n` against `assert.equal(readCode(), 'code=130\n')`. |
| **Suggestion 1:** Vacuous `stdout: ''` assertions on closed stdout pipes | **Resolved** | `tests/cli/closed-output-pipe.test.mjs:61-62` and `:84-85` replace `assert.deepEqual(result, { code, stdout: '', stderr: '' })` with explicit `result.code` and `result.stderr` assertions while preserving the open-reader `stdout` check at `:82`. |
| **Suggestion 2:** No test proving post-write work completes after closed pipe | **Resolved** | `tests/cli/closed-output-pipe.test.mjs:88-113` runs real `publish --apply --target vscode --orchestration-mode orca --install-vscode-companion --vscode-editor <stand-in> --json` with closed `stderr` under isolated temp `HOME`/`EVCRATE_HOME`/`EVCRATE_STATE_HOME`. `seedPublishedOrchestrationMode` (`src/cli/dispatch.ts:449` → `src/cli/orchestration-mode-seed.ts:52`) writes to closed `stderr` before `coordinateVscodeCompanionInstallation` (`src/cli/dispatch.ts:457`) completes all 4 editor calls (`--version`, `--list-extensions`, `--install-extension`, `--list-extensions`), emits a second stderr notice (`src/cli/vscode-companion-installation.ts:62`), and `main` writes `status: "published"` to stdout (`src/cli/main.ts:57`). |

## Judgment on Reported Context Pack Points

| Reported point | Severity / Disposition | Evidence & reasoning |
|---|---|---|
| Implementer: Warning 1 fixed by dropping pid file & kill; coreutils `timeout` bounds `evcrate` (hang → 137) | **Confirmed (Resolved)** | Verified in `tests/cli/closed-output-pipe.test.mjs:123-146` and direct host test (`timeout --foreground -s KILL 0.1 sleep 5` → exit `137`). Eliminates PGID-0 kill and `ESRCH` error masking. |
| Implementer: new publish test ~2 s, stand-in editor, temp home, 300 s hang guard | **Confirmed (Acceptable)** | Observed `2119 ms` on direct run (`tests/cli/closed-output-pipe.test.mjs:88-113`). `setup(t)` (`:23-33`) isolates `HOME`, `EVCRATE_HOME`, `EVCRATE_STATE_HOME` inside `root` (removed in `t.after`). `LOCAL_MACHINE` (`:18-20`) clears all 5 remote markers from `src/adapters/vscode/companion-cli-contracts.ts:132-134`. Stand-in `/bin/sh` editor drains stdin (`cat >/dev/null`, required by `src/cli/process-runner.ts:173-179,197`) and writes only inside `root`. `5 * HANG_GUARD_MS` (`300_000 ms`) matches hang-guard policy. |
| Implementer: 5 mutations (`process.exit` in listener, `once`, ignore all codes, no TTY check, no listener) each fail ≥1 test | **Confirmed by code inspection** | **`process.exit`**: caught by Test 7 (`:88-113`) — `seedPublishedOrchestrationMode` (`src/cli/orchestration-mode-seed.ts:52`) writes to closed `stderr` synchronously before `coordinateVscodeCompanionInstallation` awaits 4 subprocesses (`src/cli/vscode-companion-installation.ts:297,325,392,408`), so async `EPIPE` triggers `process.exit` mid-flight before `calls` finishes and before `stdout` JSON is written. **`once`**: caught by Test 6 (`:77-86`, `beforeExit` Write #2 after Write #1 consumes `once`) and Test 7 (`:88-113`, companion `emitNotice` Write #2 at `src/cli/vscode-companion-installation.ts:62` after orchestration notice Write #1). **Ignore all codes**: caught by Test 8 (`:115-121`, `/dev/full` `ENOSPC` swallowed → exit 0 instead of 1). **No TTY check**: caught by Test 9 (`:123-146`, `ignoreClosedPipe` registered before `src/cli/interactive/menu-terminal.ts:106` rethrows `EIO` from `writeAndSettle` `:128` → exit 1 instead of `130`). **No listener**: caught by Tests 1–7 (`:58-113`, unhandled `EPIPE` → exit 1 + stack trace). (Not live-mutated per read-only scope; noted in Verification.) |
| Tester: no test asserts `EPIPE` really happened | **Dismissed (Low / non-blocking)** | True literally, but all closed-pipe cases drive real CLI paths whose writes are independently proven: Test 6 (`:82`) proves `version` + `beforeExit` write to stdout with an open reader first; Test 5 (`:71-75`) parses `USAGE_INVALID` from stdout proving the `catch` branch unconditionally hit `process.stderr.write` (`src/cli/main.ts:63`); Test 7 (`:109-112`) asserts `orchestration.json` + 4 editor calls proving both `stderr` writes (`orchestration-mode-seed.ts:52`, `vscode-companion-installation.ts:62`) executed; `child[name].destroy()` (`:47`) closes the parent pipe ~100 ms before Node loads `evcrate.js`. Spying on internal `error` events via `--import` would test implementation detail rather than observable CLI contract (`docs/code-standards.md`). |
| Tester: no test for exit-0 command with stderr closed; `ENOSPC` only other errno tested (review 1 dismissed both) | **Both dismissals still hold** | First point is now **actually tested** in Fix 1: Test 7 (`tests/cli/closed-output-pipe.test.mjs:88-113`) runs exit-0 `publish --apply` with `closed: ['stderr']` and asserts `code === 0`. Second point still holds: `src/cli/evcrate.ts:23` has one branch (`error.code !== 'EPIPE'`), already exercised with real kernel `ENOSPC` via `/dev/full` (`:115-121`); synthetic extra errnos add complexity without new branch coverage (YAGNI/KISS). |
| Tester: `npm run test:cli` writes release markers to real `~/.local/state/evcrate` via `tests/cli/vscode-settings-registration.test.mjs` | **Dismissed for Phase 9 (pre-existing, out of scope)** | Verified `tests/cli/vscode-settings-registration.test.mjs:53-204` (untouched by phase 9) calls `resolveInvocationContext({ ...invocation.options, cwd: tempDir })` without `stateHome` or `env.EVCRATE_STATE_HOME`, falling back to real `~/.local/state/evcrate` (`src/context/path-resolution.ts:116-127`). Phase 9's `tests/cli/closed-output-pipe.test.mjs:29-31` isolates `HOME`, `EVCRATE_HOME`, and `EVCRATE_STATE_HOME` inside temp `root`, and `src/cli/evcrate.ts:21-28` performs no filesystem I/O. Phase 9 does not cause or worsen this defect. |
| Implementer & tester: literal `evcrate version \| true` not run due to local hook | **Verification gap (non-code)** | Confirmed `command -v evcrate` fails (not on `PATH`) and invoking the built entry from bash names the build-output folder blocked by the local hook; not bypassed. Functionally covered by `tests/cli/closed-output-pipe.test.mjs:58-64`. Keeps Merge Risk Verification at `decent 👀`. |

## Merge Risk Summary

Full assessment in `plans/reports/merge-risk-261223-interactive-cli-phase-09-fix-1.md`.

**Merge risk: low**

**Alignment:** good ✅
- Matches `plans/261222-2118-interactive-cli/plan.md` (interface change 5) and `phase-09-closed-output-pipe.md` constraints: `src/cli/evcrate.ts:21-28` ignores only `EPIPE` on non-TTY `stdout`/`stderr` via `.on`, never removes listeners, and leaves `main()` and `src/index.ts` untouched.

**Impact:** small ✅
- 10 lines in one CLI entrypoint (`src/cli/evcrate.ts:21-28`) and 146 lines in an isolated test file (`tests/cli/closed-output-pipe.test.mjs`); no sensitive paths, dependencies, configs, or library exports affected.

**Verification:** decent 👀
- Direct on `3b09fcb8`: `npm run build` (exit 0), `node --test tests/cli/closed-output-pipe.test.mjs` (exit 0, 9/9), `node --test tests/cli/interactive-entry.test.mjs` (exit 0, 11/11), `git diff --check` (exit 0); tester report confirms 5/5 stable runs and `npm run test:cli` (exit 0, 260 pass, 0 fail, 1 Windows-only skip).
- Gaps: literal `evcrate version | true` (`phase-09-closed-output-pipe.md:82`) blocked by local hook (covered indirectly by `tests/cli/closed-output-pipe.test.mjs:58-64`); 5 mutation checks verified by code inspection, not live builds; Windows deferred per plan.

**Rollback cost:** low ✅
- Single-commit two-way door (`3b09fcb8`): removing the 8-line listener in `src/cli/evcrate.ts:21-28` and `tests/cli/closed-output-pipe.test.mjs` cleanly restores prior behavior with no persisted state or schema impact.

**Error detection:** good ✅
- Non-`EPIPE` write errors rethrow immediately (`src/cli/evcrate.ts:23`), preserving exit 1 and stderr diagnostics (`tests/cli/closed-output-pipe.test.mjs:115-121` `/dev/full` `ENOSPC`); TTY `EIO` stays on `menu-terminal.ts:106` (exit 130, `:123-146`).

## Unresolved Questions

1. Does the owner accept `tests/cli/closed-output-pipe.test.mjs:58-64` as sufficient evidence for the `evcrate version | true` Success Criterion while the local tool hook blocks naming the build-output folder, or should it be run in an unhooked shell?
2. Should a separate out-of-scope follow-up isolate `EVCRATE_STATE_HOME` in pre-existing `tests/cli/vscode-settings-registration.test.mjs` and remove the 4 test-created `project-publication/<hash>/` directories under real `~/.local/state/evcrate`?
