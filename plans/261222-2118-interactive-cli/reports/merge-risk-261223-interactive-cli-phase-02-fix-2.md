# Merge Risk Assessment (Pass 2): Interactive CLI Phase 02

**Date:** 2026-12-23
**Mode:** `--assess-only`
**Scope:** Working tree vs verified base `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Merge Base:** `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Source:** Working tree at `HEAD` `23e2758be4cd95a64371693b0e30b381174ced4a` (`feat/interactive-cli`), 0 tracked working-tree modifications; untracked files outside code diff: `plans/reports/tester-261223-interactive-cli-phase-02-fix-2.md` (inspected test report; review report `plans/reports/evc-code-reviewer-261223-interactive-cli-phase-02-fix-2.md` written alongside this report)
**Alignment Context:** `plans/261222-2118-interactive-cli/plan.md` (Phase 02: `phase-02-menu-shell-and-entry.md`)

## Diff Scope

```text
 src/cli/evcrate.ts                     |  10 +-
 src/cli/interactive/bots-area.ts       |  51 ++++++
 src/cli/interactive/command-bridge.ts  |  87 +++++++++
 src/cli/interactive/main-menu.ts       |  50 ++++++
 src/cli/interactive/menu-gate.ts       |  14 ++
 tests/cli/interactive-entry.test.mjs   | 159 +++++++++++++++++
 tests/cli/interactive-menu.test.mjs    | 313 +++++++++++++++++++++++++++++++++
 tests/cli/interactive-test-helpers.mjs |  47 +++++
 8 files changed, 729 insertions(+), 2 deletions(-)
```

## Visual Summary

```mermaid
flowchart LR
    Entry["src/cli/evcrate.ts<br/>argv.length === 0 &amp;&amp; canOpenMenu(process)<br/>live signalCode getter + SIGINT/SIGTERM"]
    Gate["menu-gate.ts<br/>stdin/stdout/stderr TTY, !CI, TERM != dumb"]
    Cli["src/cli/main.ts<br/>unchanged CLI path"]
    Menu["main-menu.ts<br/>query version -&gt; area loop"]
    Bots["bots-area.ts<br/>Bots &gt; Status + stopCode() guard"]
    Bridge["command-bridge.ts<br/>show / query(--json dedup, live signalCode) / run<br/>+ 2-turn signal yield"]

    Entry --> Gate
    Entry -->|closed or args present| Cli
    Entry -->|open with 0 args| Menu
    Menu --> Bridge
    Menu --> Bots
    Bots --> Bridge
    Bridge -->|in-process| Cli
```

```diff
 src/cli/
 ├── evcrate.ts                        # live signalCode getter; gate bare CLI into runMainMenu
 └── interactive/
+    ├── menu-gate.ts                  # TTY + CI + TERM=dumb predicate (14 LOC)
+    ├── command-bridge.ts             # POSIX shell quoting + main() query/run bridge (87 LOC)
+    ├── main-menu.ts                  # startup version check + main area loop (50 LOC)
+    └── bots-area.ts                  # Bots > Status view + post-action stopCode() check (51 LOC)
 tests/cli/
+├── interactive-entry.test.mjs        # PTY entry, mid-command Ctrl-C, signals, redirects, non-TTY regression
+├── interactive-menu.test.mjs         # gate, bridge, live signalCode, platformHome, quoting, menu loop, bot status
 └── interactive-test-helpers.mjs      # /usr/bin/script PTY runner with HANG_GUARD_MS + shellQuote
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- All 8 changed files match `plans/261222-2118-interactive-cli/phase-02-menu-shell-and-entry.md:56-85` `allowed_files`; `src/cli/main.ts`, `src/cli/dispatch.ts`, and `src/index.ts` are untouched; every source file stays well below the 200-line owner limit (`menu-gate.ts` 14, `evcrate.ts` 50, `main-menu.ts` 50, `bots-area.ts` 51, `command-bridge.ts` 87; owner settled limit is source-only).
- Matches owner decisions (D1, D3, D4, A4, A6) and Phase 3 compatibility (`bots-area.ts:46` handles `project: null`).

**Impact:** small ✅
- New interactive path triggers only for bare `evcrate` (`argv.length === 0`) when stdin, stdout, and stderr are TTYs, outside CI, and `TERM` is not `dumb` (`src/cli/evcrate.ts:29-30`, `src/cli/interactive/menu-gate.ts:11-14`).
- Phase 2 actions are strictly read-only (`version`, `bots status --all`); zero dependency, schema, manifest, auth, or non-TTY CLI contract changes (`npm run release:check` exit 0); pre-existing piped-stdout `EPIPE` behavior is unchanged from base `d754d695`.

**Verification:** decent 👀
- Directly observed on `23e2758b`: `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 29/29 pass including 11 `/usr/bin/script` PTY tests), `npm run release:check` (exit 0), `npm run typecheck:omp-runtime` (exit 0).
- Independent tester report (`plans/reports/tester-261223-interactive-cli-phase-02-fix-2.md`) observed 5/5 stable runs of `interactive-entry.test.mjs` (11/11), `interactive-menu.test.mjs` (18/18), `interactive-prompts.test.mjs` (48/48), and `npm run test:cli` (exit 0, 251 pass, 0 fail, 1 pre-existing Windows-only skip).
- Evidence gaps: (1) `tests/cli/interactive-entry.test.mjs:93-109` has a weak oracle (`trap : INT` + `echo code=$?` still prints `code=130` if `src/cli/evcrate.ts:18`'s `SIGINT` handler is deleted); (2) Windows-only suite is skipped on this Linux host (per `plan.md` Linux scope).

**Rollback cost:** low ✅
- Pure two-way door: 10 changed lines in `src/cli/evcrate.ts` plus additive interactive modules and tests; no persisted manifest, state, lock, schema, or dependency changes; single-commit revert.

**Error detection:** good ✅
- Startup `version` failure (`src/cli/interactive/main-menu.ts:34-37`), `bots status` failure (`src/cli/interactive/bots-area.ts:31-35`), `run()` failure (`src/cli/interactive/command-bridge.ts:71-75`), and mid-action signals (`src/cli/interactive/bots-area.ts:23`, `src/cli/interactive/command-bridge.ts:56,67`) fail closed and surface sanitized errors/exit codes with `--debug` guidance; terminal output is sanitized with `printable()` (`command-bridge.ts:38-39`).
- Verified in source (`src/cli/main.ts:58,68`, `src/cli/output.ts:127-138`): no current command routed through `main()` can emit non-JSON to `query()`'s `isTTY: false` collector.

## Evidence Table

| Category | Verdict | Cited Evidence |
|---|---|---|
| Alignment | good ✅ | `plans/261222-2118-interactive-cli/plan.md`, `phase-02-menu-shell-and-entry.md:56-85`, `git diff --stat d754d695..23e2758b` (8 allowed files only), `wc -l` (max source file 87 LOC) |
| Impact | small ✅ | `src/cli/evcrate.ts:20-35`, `src/cli/interactive/menu-gate.ts:11-14`, `src/cli/interactive/bots-area.ts:27-38`, `src/index.ts` (unchanged), `npm run release:check` (exit 0) |
| Verification | decent 👀 | `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 29/29), `npm run typecheck:omp-runtime` (exit 0), `plans/reports/tester-261223-interactive-cli-phase-02-fix-2.md` (`npm run test:cli` exit 0, 251 pass / 1 Windows skip, 5/5 entry runs); gap at `tests/cli/interactive-entry.test.mjs:93-109` vs `src/cli/evcrate.ts:18` |
| Rollback cost | low ✅ | `git diff --stat d754d695..23e2758b` (no state/manifest/schema/dependency mutations; additive modules + 10-line bin entry change) |
| Error detection | good ✅ | `src/cli/interactive/main-menu.ts:33-38`, `src/cli/interactive/bots-area.ts:23,31-35`, `src/cli/interactive/command-bridge.ts:38-39,56,65-75`, `src/cli/main.ts:58,68`, `src/cli/output.ts:127-138` |

## Unresolved Questions

1. Should `tests/cli/interactive-entry.test.mjs:79-109` add a `process.on('exit', ...)` assertion to prove clean JS exit 130 (closing the `evcrate.ts:18` weak-oracle gap) now or in Phase 5?
