# Merge Risk Assessment (Pass 3): Interactive CLI Phase 02

**Date:** 2026-12-23
**Mode:** `--assess-only`
**Scope:** Working tree vs verified base `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Merge Base:** `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Source:** Working tree at `HEAD` `79665d2829fb4580a8d42ed823ae95fb61a865e7` (`feat/interactive-cli`), 0 tracked working-tree modifications; untracked files outside code diff: `plans/reports/tester-261223-interactive-cli-phase-02-fix-3.md` (inspected test report; review report `plans/reports/evc-code-reviewer-261223-interactive-cli-phase-02-fix-3.md` written alongside this report)
**Alignment Context:** `plans/261222-2118-interactive-cli/plan.md` (Phase 02: `phase-02-menu-shell-and-entry.md`)

## Diff Scope

```text
 src/cli/evcrate.ts                     |  10 +-
 src/cli/interactive/bots-area.ts       |  51 ++++++
 src/cli/interactive/command-bridge.ts  |  87 +++++++++
 src/cli/interactive/main-menu.ts       |  50 ++++++
 src/cli/interactive/menu-gate.ts       |  14 ++
 tests/cli/interactive-entry.test.mjs   | 165 +++++++++++++++++
 tests/cli/interactive-menu.test.mjs    | 313 +++++++++++++++++++++++++++++++++
 tests/cli/interactive-test-helpers.mjs |  47 +++++
 8 files changed, 735 insertions(+), 2 deletions(-)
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
    Oracle["interactive-entry.test.mjs<br/>holdStatus process.on('exit') oracle"]

    Entry --> Gate
    Entry -->|closed or args present| Cli
    Entry -->|open with 0 args| Menu
    Menu --> Bridge
    Menu --> Bots
    Bots --> Bridge
    Bridge -->|in-process| Cli
    Oracle -.->|proves clean SIGINT exit 130| Entry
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
+├── interactive-entry.test.mjs        # PTY entry, mid-command Ctrl-C + exit-event oracle, signals, non-TTY regression
+├── interactive-menu.test.mjs         # gate, bridge, live signalCode, platformHome, quoting, menu loop, bot status
 └── interactive-test-helpers.mjs      # /usr/bin/script PTY runner with HANG_GUARD_MS + shellQuote
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- All 8 changed files match `plans/261222-2118-interactive-cli/phase-02-menu-shell-and-entry.md:56-85` `allowed_files`; `src/cli/main.ts`, `src/cli/dispatch.ts`, and `src/index.ts` are untouched; all 5 source files are well below the 200-line owner limit (`menu-gate.ts` 14, `evcrate.ts` 50, `main-menu.ts` 50, `bots-area.ts` 51, `command-bridge.ts` 87; owner settled source-only).
- Matches owner decisions (D1, D3, D4, A4, A6) and Phase 3 compatibility (`bots-area.ts:46` handles `project: null`).

**Impact:** small ✅
- Interactive path triggers only for bare `evcrate` (`argv.length === 0`) when stdin, stdout, and stderr are TTYs, outside CI, and `TERM !== 'dumb'` (`src/cli/evcrate.ts:29-30`, `src/cli/interactive/menu-gate.ts:11-14`).
- Phase 2 actions are strictly read-only (`version`, `bots status --all`); zero dependency, schema, manifest, auth, or non-TTY CLI contract changes (`npm run release:check` exit 0); pre-existing piped-stdout `EPIPE` behavior is unchanged and handled separately by owner decision.

**Verification:** good ✅
- Directly observed on `79665d28`: `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 29/29 pass including 11 `/usr/bin/script` PTY tests), `npm run release:check` (exit 0), `npm run typecheck:omp-runtime` (exit 0).
- Independent tester report (`plans/reports/tester-261223-interactive-cli-phase-02-fix-3.md`) observed 5/5 stable runs of `interactive-entry.test.mjs` (11/11), `interactive-menu.test.mjs` (18/18), `interactive-prompts.test.mjs` (48/48), and `npm run test:cli` (exit 0, 251 pass, 0 fail, 1 pre-existing Windows-only skip — Windows is separate scope per `plan.md`).
- Pass 2 weak-oracle gap closed and mutant-verified: `tests/cli/interactive-entry.test.mjs:94,111` proves clean JS exit 130 via `process.on('exit')`; removing `src/cli/evcrate.ts:18` fails the test in a disposable copy.

**Rollback cost:** low ✅
- Pure two-way door: 10 changed lines in `src/cli/evcrate.ts` plus additive interactive modules and tests; zero persisted manifest, state, lock, schema, or dependency changes; single-commit revert.

**Error detection:** good ✅
- Startup `version` failure (`src/cli/interactive/main-menu.ts:34-37`), `bots status` failure (`src/cli/interactive/bots-area.ts:31-35`), `run()` failure (`src/cli/interactive/command-bridge.ts:71-75`), and mid-action signals (`src/cli/interactive/bots-area.ts:23`, `src/cli/interactive/command-bridge.ts:56,67`) fail closed with sanitized errors, exit codes, and `--debug` guidance; terminal output is sanitized via `printable()` (`command-bridge.ts:38-39`).
- Verified in source (`src/cli/main.ts:58,68`, `src/cli/output.ts:127-138`): no current command routed through `main()` can emit non-JSON to `query()`'s `isTTY: false` collector.

## Evidence Table

| Category | Verdict | Cited Evidence |
|---|---|---|
| Alignment | good ✅ | `plans/261222-2118-interactive-cli/plan.md`, `phase-02-menu-shell-and-entry.md:56-85`, `git diff --stat d754d695..79665d28` (8 allowed files only), `wc -l` (max source file 87 LOC) |
| Impact | small ✅ | `src/cli/evcrate.ts:20-35`, `src/cli/interactive/menu-gate.ts:11-14`, `src/cli/interactive/bots-area.ts:27-38`, `src/index.ts` (unchanged), `npm run release:check` (exit 0) |
| Verification | good ✅ | `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 29/29), `npm run typecheck:omp-runtime` (exit 0), `plans/reports/tester-261223-interactive-cli-phase-02-fix-3.md` (`npm run test:cli` exit 0, 251 pass / 1 Windows skip; 5/5 entry runs; mutant failure when `src/cli/evcrate.ts:18` removed) |
| Rollback cost | low ✅ | `git diff --stat d754d695..79665d28` (no state/manifest/schema/dependency mutations; additive modules + 10-line bin entry change) |
| Error detection | good ✅ | `src/cli/interactive/main-menu.ts:33-38`, `src/cli/interactive/bots-area.ts:23,31-35`, `src/cli/interactive/command-bridge.ts:38-39,56,65-75`, `src/cli/main.ts:58,68`, `src/cli/output.ts:127-138` |

## Unresolved Questions

None.
