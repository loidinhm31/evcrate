# Code Review (Pass 2): Interactive CLI Phase 02 (Menu Shell, Entry Point, Bot Status)

**Date:** 2026-12-23
**Branch:** `feat/interactive-cli`
**Base SHA:** `d754d69535e4a1b159cfb9287b3dc046bca48182` (approved Phase 1)
**Previous Review SHA:** `7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e`
**Head SHA:** `23e2758be4cd95a64371693b0e30b381174ced4a`
**Plan:** `plans/261222-2118-interactive-cli/plan.md` / `phase-02-menu-shell-and-entry.md`
**Merge Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-phase-02-fix-2.md`
**Score:** 9/10

## Scope

- **Reviewed diff files (`d754d695..23e2758b`, 8 files, +729 / -2):**
  - `src/cli/evcrate.ts` (50 LOC, +8/-2)
  - `src/cli/interactive/menu-gate.ts` (14 LOC, new)
  - `src/cli/interactive/command-bridge.ts` (87 LOC, new; +3/-1 since pass 1)
  - `src/cli/interactive/main-menu.ts` (50 LOC, new)
  - `src/cli/interactive/bots-area.ts` (51 LOC, new; +1/-1 since pass 1)
  - `tests/cli/interactive-entry.test.mjs` (159 LOC, new; +41/-6 since pass 1)
  - `tests/cli/interactive-menu.test.mjs` (313 LOC, new; +58 since pass 1)
  - `tests/cli/interactive-test-helpers.mjs` (182 LOC, +47; +13/-5 since pass 1)
- **Context files inspected:** `src/cli/main.ts`, `src/cli/output.ts`, `src/cli/types.ts`, `src/cli/dispatch.ts`, `src/cli/bots-command.ts`, `src/cli/vscode-companion-installation.ts`, `src/cli/interactive/menu-terminal.ts`, `src/cli/interactive/terminal-text.ts`, `src/bots/bot-inventory.ts`, `src/index.ts`, `README.md`, `docs/code-standards.md`, `plans/261222-2118-interactive-cli/{plan,phase-02-menu-shell-and-entry,phase-03-coordinator-kit-and-library}.md`, `plans/reports/tester-261223-interactive-cli-phase-02-fix-2.md`, and pass-1 review, merge-risk, and debugger reports.
- **Plan/code edits:** None (out of scope).

## Overall Assessment

Phase 2 production code is clean, minimal, and ready for Phase 3. All 5 source files are well under the 200-line source-file limit (14–87 LOC). Frozen CLI interfaces remain untouched (`src/cli/main.ts`, `src/cli/dispatch.ts`, `src/index.ts` unchanged; bare non-TTY / CI / `TERM=dumb` and all invocations with arguments keep existing behavior and exit codes). Fixes since pass 1 cleanly resolved Suggestions 1b, 2, 3, and 4, stabilized the entry test with stricter hang diagnostics (`HANG_GUARD_MS`), and added deterministic real-PTY mid-command Ctrl-C coverage. One residual Medium warning remains on that new Ctrl-C test's oracle, plus one Low defensive suggestion (unreachable today).

## Visual Summary (Show-Me)

```mermaid
flowchart LR
    Bin["src/cli/evcrate.ts<br/>argv.length === 0 &amp;&amp; canOpenMenu(process)<br/>live signalCode getter + SIGINT/SIGTERM"]
    Gate["menu-gate.ts<br/>3 TTYs, !CI, TERM != dumb"]
    Main["src/cli/main.ts<br/>existing CLI (unchanged)"]
    Menu["main-menu.ts<br/>version check -&gt; area loop"]
    Bots["bots-area.ts<br/>Bots &gt; Status + stopCode() check"]
    Bridge["command-bridge.ts<br/>show / query(--json dedup, live signalCode) / run<br/>+ 2-turn signal drain"]

    Bin -->|checks| Gate
    Bin -->|false| Main
    Bin -->|true| Menu
    Menu -->|startup version| Bridge
    Menu -->|Bots| Bots
    Bots -->|bots status --all| Bridge
    Bridge -->|in-process| Main
```

## Status of Earlier Findings (from Pass 1 on `7861b526`)

| Earlier Finding | Status | Evidence |
|---|---|---|
| **Warning 1:** Untested real Ctrl-C (`SIGINT`) during an in-flight menu command | **Partially resolved** | Real-PTY test added at `tests/cli/interactive-entry.test.mjs:79-109` using deterministic `--require` `Atomics.wait` synchronization. However, `trap : INT` + `echo code=$?` has a weak oracle that still passes if `src/cli/evcrate.ts:18` (`process.once('SIGINT', onInterrupt)`) is deleted (see Warning 1 below). |
| **Suggestion 1a:** Guard raw `JSON.parse(text)` in `query()` | **Unresolved (deferred by implementer)** | `src/cli/interactive/command-bridge.ts:69` unchanged. Implementer's claim verified in source: no current command routed via `main()` can emit non-JSON to `quiet.output` (`isTTY: false`). Kept as Low defensive suggestion only. |
| **Suggestion 1b:** Deduplicate `--json` in `query()` | **Resolved** | `src/cli/interactive/command-bridge.ts:68` checks `argv.includes('--json')`; covered at `tests/cli/interactive-menu.test.mjs:103-107`. |
| **Suggestion 2:** Spread in `query()` snapshots `runtime.signalCode` getter | **Resolved** | `src/cli/interactive/command-bridge.ts:67` defines `get signalCode() { return runtime.signalCode; }`; covered at `tests/cli/interactive-menu.test.mjs:109-124`. |
| **Suggestion 3:** Check `bridge.stopCode()` after area action | **Resolved** | `src/cli/interactive/bots-area.ts:23` returns `'interrupt'` immediately when `stopCode() !== undefined`; covered at `tests/cli/interactive-menu.test.mjs:288-303`. |
| **Suggestion 4:** Test `platformHome` forwarding without `EVCRATE_HOME` | **Resolved** | `tests/cli/interactive-menu.test.mjs:126-142` runs with `env: {}`, `platformHome: context.env.homeRoot`, and `HOME`/`USERPROFILE` pointed to a fallback directory. |

## Critical Issues

None.

## Warnings

1. **Weak oracle in mid-command Ctrl-C PTY test leaves `evcrate.ts` `SIGINT` registration unguarded** — `tests/cli/interactive-entry.test.mjs:93-109`, `src/cli/evcrate.ts:18`
   - **Failure scenario:** The test pauses `bots status` in cooked mode (where `menu-terminal.ts:125` has already restored `icanon`, `echo`, cursor, and autowrap), sends `CTRL_C`, and checks `code=130`, `stty`, cursor/wrap, `!afterSignal.includes(HELP)`, and `!afterSignal.includes('No bots found.')`. Because the wrapper shell runs `trap : INT; node ...; echo code=$?`, deleting `process.once('SIGINT', onInterrupt)` at `src/cli/evcrate.ts:18` causes the kernel to kill `node` with `SIG_DFL` (`SIGINT`), the shell still prints `code=130`, the terminal is already cooked, and neither `HELP` nor `No bots found.` prints — so the entire test suite remains green. (`grep -rn SIGINT tests/` confirms no other test exercises `evcrate.ts:18`.) While read-only Phase 2 commands are unaffected by abrupt signal death, Phase 5/6 mutating commands (`bots update`, `publish`) rely on `evcrate.ts:18` for graceful `AbortController` cancellation and cleanup.
   - **Note on what the test *does* cover:** When `evcrate.ts:18` is present, the test still catches regressions in `command-bridge.ts:54-56` (signal drain / `stopCode()`), `bots-area.ts:23`, and `main-menu.ts:47` (redraw or leaked status output).
   - **Fix:** In `holdStatus` (`tests/cli/interactive-entry.test.mjs:80-91`), add `process.on('exit', (code) => fs.writeSync(2, 'evcrate-exit=' + code + '\\n'));` and assert `assert.match(output, /evcrate-exit=130\r?\n/u)` in the test. Node's `'exit'` event fires only on clean JS exit via `process.exitCode`, never on default kernel `SIGINT` termination.

## Suggestions

1. **Optional defensive `JSON.parse` catch in `query()`** — `src/cli/interactive/command-bridge.ts:69`
   - **Failure scenario:** Unreachable with current `src/cli/main.ts:58,68` and `src/cli/output.ts:127-138` (`isTTY: false` forces canonical JSON on every `try` and `catch` path, and grep confirms no other file in `src/cli/` writes to `runtime.output`). Only if a future refactor writes twice to `runtime.output` or returns from `main()` without calling `writeResult()` would raw `JSON.parse(text)` throw an uncaught `SyntaxError` to `src/cli/evcrate.ts:38-47`, printing a raw stack trace to stderr and exiting 6.
   - **Fix (optional / deferrable under YAGNI):** Wrap `JSON.parse(text)` in `try/catch` and synthesize a sanitized `CliErrorResult` (`INTERNAL_ERROR`) on parse failure.

2. **Redundant type intersection on `BotStatus`** — `src/cli/interactive/bots-area.ts:6`
   - **Failure scenario:** None (compile-time nit only). `ReturnType<typeof botsStatus>['payload']['bots'][number]` already includes `error?: string` (`src/bots/bot-inventory.ts:37,77,86`), making `& { readonly error?: string }` redundant.

## Judgment of Reported Context Pack Points

| # | Reported Point | Judgment | Evidence & Reasoning |
|---|---|---|---|
| 1 | **Tester:** New Ctrl-C test (`tests/cli/interactive-entry.test.mjs:93-109`) still passes if `evcrate.ts`'s `SIGINT` handler is removed because the wrapper shell reports `130` either way. | **Warning (Medium)** | Confirmed. `src/cli/evcrate.ts:18` is the only `SIGINT` listener in the CLI and no other test exercises kernel `SIGINT` (raw-mode prompt Ctrl-C tests send byte `\x03`). Because cooked mode is already restored before `bots status` runs, `SIG_DFL` termination satisfies every assertion in `interactive-entry.test.mjs:93-109`. See Warning 1 above. |
| 2 | **Implementer vs Tester:** Non-JSON guard in `query()` (`command-bridge.ts:69`) left unchanged because no command can produce non-JSON; tester marks it an open gap. | **Suggestion (Low, deferrable)** | Implementer's factual claim is verified in source: `grep -rn "\.output\b" src/cli/` shows only `src/cli/main.ts:58,68` write to `runtime.output`; `command-bridge.ts:65` passes `isTTY: false`, so `renderResult` (`src/cli/output.ts:127-129`) always emits one `canonicalJson(result)` on both `try` and `catch` paths (even if `parseArguments` fails before `--json` is parsed). Not a live bug; defensive hardening only. |
| 3 | **Implementer:** Flaky entry test failed from its 10 s timeout on a loaded host; replaced with 60 s `HANG_GUARD_MS` (shared with `runInTerminal`) and explicit check that the command was not stopped. | **Dismiss (sound improvement)** | Still catches every real fault and improves diagnostics. `tests/cli/interactive-entry.test.mjs:153-156` checks `result.error === undefined`, `stderr === ''`, `status === 2`, and JSON error parity with `main([])`; `tests/cli/interactive-test-helpers.mjs:177-180` replaces the old silent 20 s kill with `assert.equal(signal, null, ...)` so hangs fail loudly with output. The 5 s post-Quit/Ctrl-C exit SLA at `interactive-entry.test.mjs:46` is untouched. |
| 4 | **Debugger:** Early-closed stdout pipe can exit 1 via unhandled `EPIPE` (reported as pre-existing at base commit). | **The same (Dismiss as Phase 2 issue)** | Confirmed identical to base `d754d695`: `src/cli/main.ts` and `src/cli/output.ts` are unchanged, `src/cli/evcrate.ts` had no `process.stdout` `EPIPE` listener at base, and piped stdout always closes `canOpenMenu(process)` (`menu-gate.ts:13`), bypassing the menu entirely. Phase 2 makes `EPIPE` neither better nor worse; changing broken-pipe exit semantics would exceed Phase 2 scope and frozen interfaces. |

## Security, Performance, Architecture & YAGNI/KISS/DRY

- **Security:** Sound. Commands run in-process via `main(argv, runtime)` (printed POSIX line is never executed by a shell); `commandLine()` round-trips through `/bin/sh` + `parseArguments` across metacharacters (`$(id)`, `` `id` ``, `$HOME`, quotes, `\`, `*`, `~`, leading `--`, Unicode); `writeLines()` sanitizes control/BiDi characters with `printable()`; `argv.length === 0 && canOpenMenu(process)` (`evcrate.ts:29`) leaves stdin untouched for all non-menu invocations.
- **Performance:** Lightweight. Zero new production dependencies (`npm run release:check` exit 0); two `setImmediate` turns in `command-bridge.ts:54-55` add <1 ms per command; no `process.exit` calls or lingering handles (`evcrate.ts:31,49` use `process.exitCode`, `finally` removes signal listeners); all 29 interactive tests complete in ~5.4 s.
- **Architecture & YAGNI/KISS/DRY:** Clean module boundaries (`menu-gate`, `command-bridge`, `main-menu`, `bots-area`); zero duplication of CLI parsing, dispatch, or locking; `AREAS` and `ACTIONS` arrays cleanly accommodate Phases 5–6; `bots-area.ts:46` handles `project: null` for Phase 3 Coordinator bots; `menu-gate.ts:12` matches `vscode-companion-installation.ts:219-220` CI normalization.

## Merge Risk Summary

**Merge risk: low**

**Alignment:** good ✅
- All 8 changed files match `plans/261222-2118-interactive-cli/phase-02-menu-shell-and-entry.md:56-85` `allowed_files`; `src/cli/main.ts`, `src/cli/dispatch.ts`, and `src/index.ts` are untouched; all 5 source files are under 200 LOC (`menu-gate.ts` 14, `evcrate.ts` 50, `main-menu.ts` 50, `bots-area.ts` 51, `command-bridge.ts` 87).

**Impact:** small ✅
- Restricted to bare `evcrate` (`argv.length === 0`) when all 3 streams are TTYs, outside CI, and `TERM !== 'dumb'` (`src/cli/evcrate.ts:29-30`, `src/cli/interactive/menu-gate.ts:11-14`); Phase 2 actions are read-only (`version`, `bots status --all`); zero dependency, schema, config, auth, or non-TTY CLI changes (`npm run release:check` exit 0).

**Verification:** decent 👀
- Directly observed on `23e2758b`: `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 29/29 pass), `npm run release:check` (exit 0), `npm run typecheck:omp-runtime` (exit 0); independent tester report (`plans/reports/tester-261223-interactive-cli-phase-02-fix-2.md`) verified 5/5 stable entry runs (11/11), prompts (48/48), and `npm run test:cli` (exit 0, 251 pass, 0 fail, 1 Windows-only skip).
- Gap: weak oracle in `tests/cli/interactive-entry.test.mjs:93-109` would still pass if `src/cli/evcrate.ts:18`'s `SIGINT` handler were removed; Windows-only suite skipped on Linux.

**Rollback cost:** low ✅
- Two-way door: 10 changed lines in `src/cli/evcrate.ts` plus additive interactive modules and tests; no persisted format, state, or dependency changes; single-commit revert.

**Error detection:** good ✅
- Startup `version` failure (`src/cli/interactive/main-menu.ts:34-37`), `bots status` failure (`src/cli/interactive/bots-area.ts:31-35`), `run()` failure (`src/cli/interactive/command-bridge.ts:71-75`), and mid-action signals (`src/cli/interactive/bots-area.ts:23`, `src/cli/interactive/command-bridge.ts:56,67`) fail closed and surface sanitized errors/exit codes cleanly; no swallowed errors.

## Verification Evidence

- `git rev-parse HEAD` → `23e2758be4cd95a64371693b0e30b381174ced4a`
- `git diff --stat d754d69535e4a1b159cfb9287b3dc046bca48182..23e2758be4cd95a64371693b0e30b381174ced4a` → 8 files changed, 729 insertions(+), 2 deletions(-)
- `npm run build` → exit 0
- `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` → exit 0 (29 pass, 0 fail, 0 skip)
- `npm run release:check` → exit 0
- `npm run typecheck:omp-runtime` → exit 0
- Independent tester report (`plans/reports/tester-261223-interactive-cli-phase-02-fix-2.md`) → `npm run test:cli` exit 0 (251 pass, 0 fail, 1 Windows-only skip); 5/5 entry runs pass

## Unresolved Questions

1. Should the 2-line `process.on('exit', ...)` oracle assertion be added to `tests/cli/interactive-entry.test.mjs:79-109` before merging Phase 2, or folded into Phase 5 when mutating commands rely on `evcrate.ts:18`?
