# Code Review: Phase 09 — Closed Output Pipe (`feat/interactive-cli`)

**Base SHA:** `3a746a6968fc40f6d0d45ca34da2149c5ca36a1b`
**Head SHA:** `6aa95bec6fe3d0a343a6ed1a69cb2df60b31feab`
**Plan:** `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-09-closed-output-pipe.md`
**Merge-risk report:** `plans/reports/merge-risk-261223-interactive-cli-phase-09.md`
**Score:** 9/10

## Scope & Reviewed Files

Changed in `3a746a69..6aa95bec` (2 files, +119 lines):
- `src/cli/evcrate.ts` (+10 lines; 60 lines total, under 200-line source limit)
- `tests/cli/closed-output-pipe.test.mjs` (+109 lines; new file)

Context inspected (read-only):
- `src/cli/main.ts`, `src/cli/output.ts`, `src/index.ts`, `src/cli/interactive/menu-gate.ts`, `src/cli/interactive/menu-terminal.ts`, `src/cli/interactive/main-menu.ts`, `tests/cli/interactive-entry.test.mjs`, `tests/cli/interactive-test-helpers.mjs`, `docs/code-standards.md`, `plans/reports/tester-261223-interactive-cli-phase-09.md`

Verification run directly on `6aa95bec`:
- `npm run build` → exit 0
- `node --test tests/cli/closed-output-pipe.test.mjs` → exit 0 (8 pass, 0 fail, 0 skip)
- `node --test tests/cli/interactive-entry.test.mjs` → exit 0 (11 pass, 0 fail, 0 skip)
- `git diff --check 3a746a69..6aa95bec` → exit 0
- `git status --porcelain` → clean tracked tree (untracked: tester report + reviewer/merge-risk reports)

## Visual Summary (Show Me)

```mermaid
flowchart LR
  S["CLI startup (src/cli/evcrate.ts:22-28)"] --> T{"stream.isTTY? (stdout/stderr)"}
  T -- "yes (TTY / menu)" --> M["No listener; menu handles EIO -> exit 130"]
  T -- "no (pipe / file)" --> L["stream.on('error', ignoreClosedPipe)"]
  L --> E{"error.code === 'EPIPE'?"}
  E -- "yes" --> Q["Return quietly; keep run() exitCode"]
  E -- "no (e.g. ENOSPC)" --> F["Rethrow -> exit 1 + error on stderr"]
```

## Overall Assessment

Production change (`src/cli/evcrate.ts:21-28`) is minimal, exact, and aligned with phase 9 architecture, owner decisions, and `docs/code-standards.md`. It isolates `EPIPE` handling to the CLI entrypoint (`src/index.ts` stays side-effect free), preserves TTY `EIO` handling for the interactive menu, retains non-`EPIPE` write failures, and leaves `main()` and all other modules unchanged. Security, performance, and YAGNI/KISS/DRY are clean. One warning exists in the new test file's `finally` cleanup (`process.kill(-0, 'SIGKILL')` hazard), plus two low-priority test suggestions and one unexecuted literal Success Criterion.

## Critical Issues

None.

## Warnings

1. **Test cleanup can SIGKILL test runner's own process group or mask failures** — `tests/cli/closed-output-pipe.test.mjs:107`
   - Code: `if (readCode() === '' && existsSync(pidFile)) process.kill(-Number(readFileSync(pidFile, 'utf8')), 'SIGKILL');`
   - Failure scenario: Shell redirection `echo $$ >"$1"` (`:87`) creates an empty `pidFile` before writing the PID. If `terminal` fails/exits or `assert.match(output, /Esc: back/u)` throws while `pidFile` is empty, `Number('')` is `0`, `-0` is `0`, and POSIX `process.kill(0, 'SIGKILL')` sends `SIGKILL` to the test runner's entire process group, killing `node --test` abruptly. Also, if `sh` exits between `readCode() === ''` and `process.kill(...)`, `ESRCH` thrown from `finally` masks the original assertion error.
   - Fix: Parse with `Number.parseInt(readFileSync(pidFile, 'utf8').trim(), 10)`, require `Number.isInteger(pid) && pid > 0`, and swallow `ESRCH`.

## Suggestions

1. **Vacuous `stdout: ''` assertion on closed stdout pipes** — `tests/cli/closed-output-pipe.test.mjs:51`, `tests/cli/closed-output-pipe.test.mjs:73`
   - Failure scenario: When `closed` contains `'stdout'`, `runEvcrate` (`:37-39`) destroys `child.stdout` without attaching a `'data'` listener, so `result.stdout` is unconditionally `''` regardless of child behavior. Both `assert.deepEqual(result, { code, stdout: '', stderr: '' })` (`:51`) and `assert.deepEqual(result, { code: 0, stdout: '', stderr: '' })` (`:73`) cannot fail on `stdout`. Exit code and `stderr: ''` still guard the behavior, so destructure `{ code, stderr }` (as `:56` and `:79` already do) for honest assertions.
2. **No test asserting post-write work completes after reader closes** — `tests/cli/closed-output-pipe.test.mjs:48-74`
   - Failure scenario: `phase-09-closed-output-pipe.md:34` requires that a closed pipe does not cancel command work. Tested commands (`version`, `publish`) produce no durable side effect. Today `src/cli/main.ts:53-57` finishes `dispatchInvocation` before writing stdout and `src/cli/evcrate.ts:22-24` has no `process.exit()`, but a future regression calling `process.exit(process.exitCode ?? 0)` inside `ignoreClosedPipe` would skip work occurring after an early write (e.g., `beforeExit` or work after a stderr warning) without failing Tests 1–5. Writing a marker file in Test 6's `beforeExit` or running a temp-scoped mutating command closes this gap.

## Judgment on Reported Context Pack Points

| Reported point | Judgment | Evidence & reasoning |
|---|---|---|
| Tester: no test for a successful command with only stderr closed | **Dismissed** | Ordinary exit-0 commands (`version`, `bots status`) never write to `stderr`, so closing `stderr` would never trigger `EPIPE`. `src/cli/evcrate.ts:25-28` attaches the identical exit-code-agnostic `ignoreClosedPipe` to both streams; `tests/cli/closed-output-pipe.test.mjs:60-64` already proves `stderr` `EPIPE` suppression while preserving `stdout` and exit code. |
| Tester: `ENOSPC` is the only other write error tested | **Dismissed** | `src/cli/evcrate.ts:23` uses a single strict check (`error.code !== 'EPIPE'`), so all non-`EPIPE` errors share one rethrow path. `tests/cli/closed-output-pipe.test.mjs:76-82` exercises it with real kernel `ENOSPC` via `/dev/full`; extra synthetic errno cases add complexity without covering new branches (YAGNI/KISS). |
| Tester: no test that command work completes after reader closes | **Suggestion (Low)** | Confirmed gap against `phase-09-closed-output-pipe.md:34` (see Suggestion 2). Low risk given `src/cli/main.ts:53-57` and no `process.exit` in `ignoreClosedPipe`. |
| Tester: one assertion that stdout is empty cannot fail | **Suggestion (Low)** | Confirmed — occurs in **two** places (`tests/cli/closed-output-pipe.test.mjs:51` and `:73`, 4 test cases). Functional `code` and `stderr: ''` checks still work (see Suggestion 1). |
| Tester: unverified claims — unchanged source fails closed-pipe tests; 4 mistakes (`once`, `finally` removal, no TTY check, ignore all codes) each fail a test | **Confirmed by code inspection** | **Base (`3a746a69`)**: All 6 closed-pipe tests (`:48-74`) fail with unhandled `EPIPE` (exit 1 + stderr trace); minor caveat that `child[name].destroy()` (`:38`) relies on Node startup (~100 ms) outlasting local pipe close. **`once`**: Caught by Test 6 (`:66-74`) — `beforeExit` fires only after Write #1's async `EPIPE` settles and consumes `once`, so Write #2 triggers unhandled `EPIPE` (exit 1). **`finally` removal**: Caught by Test 6 (`:66-74`) and Tests 1–5 (`:48-64`) — `run()`'s `finally` (`evcrate.ts:42-45`) executes on the microtask turn before libuv delivers Write #1's async `EPIPE`, and before `beforeExit`. **No TTY check**: Caught by Test 8 (`:84-109`) — `ignoreClosedPipe` registered before `menu-terminal.ts:106` rethrows `EIO` from `writeAndSettle` (`menu-terminal.ts:128`), turning `code=130` into `code=1`. **Ignore all codes**: Caught by Test 7 (`:76-82`) on `/dev/full`, swallowing `ENOSPC` into exit 0 / empty stderr. |
| Implementer & tester: literal `evcrate version \| true` not run due to local hook | **Verification gap (non-code)** | Confirmed `evcrate` is not on `$PATH` (`command -v evcrate` exited non-zero) and invoking the compiled entry in bash names the build-output folder denied by the local hook; not bypassed. Covered indirectly by `tests/cli/closed-output-pipe.test.mjs:48-53`. Caps Merge Risk Verification at `decent 👀`. |

## Merge Risk Summary

Full assessment in `plans/reports/merge-risk-261223-interactive-cli-phase-09.md`.

**Merge risk: low**
- **Alignment:** good ✅
- **Impact:** small ✅
- **Verification:** decent 👀
- **Rollback cost:** low ✅
- **Error detection:** good ✅

## Positive Observations

- Exact adherence to phase 9 constraints: 8 lines of logic in `src/cli/evcrate.ts:22-28`, zero dependencies, zero library-import side effects (`src/index.ts` untouched), strict `EPIPE`-only filter, `!stream.isTTY` guard keeps menu `EIO` handling intact.
- Clever, dependency-free `beforeExit` test (`tests/cli/closed-output-pipe.test.mjs:66-74`) first proves the late write reaches an open reader before asserting closed-pipe behavior, reliably catching both `once` and `finally`-removal regressions.

## Unresolved Questions

1. Does the owner want `tests/cli/closed-output-pipe.test.mjs:107` hardened against empty `pidFile` / `ESRCH` before phase 3, or deferred?
2. Does the owner accept `tests/cli/closed-output-pipe.test.mjs:48-53` as sufficient for the `evcrate version | true` Success Criterion while the local hook blocks direct shell invocation, or should the literal bash `PIPESTATUS[0]` pipeline be run outside the hook (or inside the test file via `bash -c`)?
