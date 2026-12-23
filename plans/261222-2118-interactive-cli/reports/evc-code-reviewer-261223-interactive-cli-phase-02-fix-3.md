# Code Review (Pass 3): Interactive CLI Phase 02 (Menu Shell, Entry Point, Bot Status)

**Date:** 2026-12-23
**Branch:** `feat/interactive-cli`
**Base SHA:** `d754d69535e4a1b159cfb9287b3dc046bca48182` (approved Phase 1)
**Pass 1 SHA:** `7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e`
**Pass 2 SHA:** `23e2758be4cd95a64371693b0e30b381174ced4a`
**Head SHA:** `79665d2829fb4580a8d42ed823ae95fb61a865e7`
**Plan:** `plans/261222-2118-interactive-cli/plan.md` / `phase-02-menu-shell-and-entry.md`
**Merge Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-phase-02-fix-3.md`
**Score:** 9.5/10

## Scope

- **Reviewed files (`d754d695..79665d28`, 8 files, +735 / -2):**
  - `src/cli/evcrate.ts` (50 LOC, +8/-2)
  - `src/cli/interactive/menu-gate.ts` (14 LOC, new)
  - `src/cli/interactive/command-bridge.ts` (87 LOC, new)
  - `src/cli/interactive/main-menu.ts` (50 LOC, new)
  - `src/cli/interactive/bots-area.ts` (51 LOC, new)
  - `tests/cli/interactive-entry.test.mjs` (165 LOC, new; +7/-1 in fix 3)
  - `tests/cli/interactive-menu.test.mjs` (313 LOC, new)
  - `tests/cli/interactive-test-helpers.mjs` (182 LOC, +47)
- **Context files inspected:** `src/cli/main.ts`, `src/cli/output.ts`, `src/cli/types.ts`, `src/cli/vscode-companion-installation.ts`, `src/cli/interactive/menu-terminal.ts`, `src/cli/interactive/terminal-text.ts`, `src/bots/bot-inventory.ts`, `README.md`, `docs/code-standards.md`, `plans/261222-2118-interactive-cli/{plan,phase-02-menu-shell-and-entry,phase-03-coordinator-kit-and-library}.md`, `plans/reports/tester-261223-interactive-cli-phase-02-fix-3.md`, and pass-1/pass-2 review, merge-risk, and debugger reports.
- **Plan/code edits:** None (out of scope).

## Overall Assessment

Phase 2 is complete, clean, and ready for Phase 3. Fix 3 (`23e2758b..79665d28`) closes Pass 2 Warning 1 with a minimal, discriminating `'exit'`-event oracle in `tests/cli/interactive-entry.test.mjs:94,111`. All 5 source files stay well below the 200-line owner limit (14–87 LOC; owner settled source-files-only), all 8 changed files match `phase-02` `allowed_files`, and frozen CLI interfaces (`src/cli/main.ts`, `src/cli/dispatch.ts`, `src/index.ts`, non-TTY/CI/`TERM=dumb`/arg invocations) are untouched. Zero critical issues, zero warnings, and two low deferrable suggestions remain.

## Visual Summary (Show-Me)

```mermaid
flowchart LR
    Bin["src/cli/evcrate.ts<br/>argv.length === 0 &amp;&amp; canOpenMenu(process)<br/>live signalCode getter + SIGINT/SIGTERM"]
    Gate["menu-gate.ts<br/>3 TTYs, !CI, TERM != dumb"]
    Main["src/cli/main.ts<br/>existing CLI (unchanged)"]
    Menu["main-menu.ts<br/>version check -&gt; area loop"]
    Bots["bots-area.ts<br/>Bots &gt; Status + stopCode() check"]
    Bridge["command-bridge.ts<br/>show / query(--json dedup, live signalCode) / run<br/>+ 2-turn signal drain"]
    Pty["interactive-entry.test.mjs<br/>holdStatus process.on('exit') -&gt; 'evcrate ended by itself with 130'"]

    Bin -->|checks| Gate
    Bin -->|false| Main
    Bin -->|true| Menu
    Menu -->|startup version| Bridge
    Menu -->|Bots| Bots
    Bots -->|bots status --all| Bridge
    Bridge -->|in-process| Main
    Pty -.->|guards SIGINT handler| Bin
```

## Status of Earlier Findings (Pass 1 on `7861b526` & Pass 2 on `23e2758b`)

| Earlier Finding | Status | Evidence |
|---|---|---|
| **Pass 1 Warning 1:** Untested real Ctrl-C (`SIGINT`) during an in-flight menu command | **Resolved** | Deterministic real-PTY test at `tests/cli/interactive-entry.test.mjs:79-115` with `Atomics.wait` hold and `'exit'`-event oracle (`:94,:111`). |
| **Pass 2 Warning 1:** Weak oracle in mid-command Ctrl-C PTY test left `src/cli/evcrate.ts:18` `SIGINT` handler unguarded | **Resolved** | `tests/cli/interactive-entry.test.mjs:94` writes `evcrate ended by itself with <code>` via `fs.writeSync(2, ...)` inside `process.on('exit')`; `:111` asserts `/evcrate ended by itself with 130\r?\n/u`. Node's `'exit'` event never fires on default kernel `SIGINT` death; confirmed by `evc-tester` disposable-copy mutant (`plans/reports/tester-261223-interactive-cli-phase-02-fix-3.md` §3). |
| **Pass 1 Suggestion 1a / Pass 2 Suggestion 1:** Guard raw `JSON.parse(text)` in `query()` | **Unresolved (deferred, still Low)** | `src/cli/interactive/command-bridge.ts:69` unchanged. Verified unreachable under current `src/cli/main.ts:58,68` and `src/cli/output.ts:127-129`. |
| **Pass 1 Suggestion 1b:** Deduplicate `--json` in `query()` | **Resolved** | `src/cli/interactive/command-bridge.ts:68` (`argv.includes('--json')`); tested at `tests/cli/interactive-menu.test.mjs:103-107`. |
| **Pass 1 Suggestion 2:** Spread in `query()` snapshots `runtime.signalCode` getter | **Resolved** | `src/cli/interactive/command-bridge.ts:67` (`get signalCode() { return runtime.signalCode; }`); tested at `tests/cli/interactive-menu.test.mjs:109-124` (mutant-verified by tester). |
| **Pass 1 Suggestion 3:** Check `bridge.stopCode()` after area action | **Resolved** | `src/cli/interactive/bots-area.ts:23`; tested at `tests/cli/interactive-menu.test.mjs:288-303` (mutant-verified by tester). |
| **Pass 1 Suggestion 4:** Test `platformHome` forwarding without `EVCRATE_HOME` | **Resolved** | `tests/cli/interactive-menu.test.mjs:126-142` (`env: {}`, `platformHome: context.env.homeRoot`, fallback `HOME`/`USERPROFILE`). |
| **Pass 2 Suggestion 2:** Redundant type intersection on `BotStatus` | **Unresolved (deferred, still Low)** | `src/cli/interactive/bots-area.ts:6` unchanged; still redundant against `src/bots/bot-inventory.ts:37,77,86`. |

## Critical Issues

None.

## Warnings

None.

## Suggestions

1. **Optional defensive `JSON.parse` catch in `query()` (Low, deferrable)** — `src/cli/interactive/command-bridge.ts:69`
   - **Concrete failure scenario:** Unreachable with current `src/cli/main.ts:58,68` and `src/cli/output.ts:127-138` (`isTTY: false` forces one canonical JSON payload on every `try` and `catch` path, and grep confirms no other file in `src/cli/` writes to `runtime.output`). If a future change to `main()` or a command handler writes twice to `runtime.output` or skips `writeResult()`, raw `JSON.parse(text)` throws an uncaught `SyntaxError` to `src/cli/evcrate.ts:38-47`, printing a raw stack trace to stderr and exiting 6 instead of a sanitized `INTERNAL_ERROR`.
   - **Recommendation:** Optional under YAGNI; if hardened later, wrap `JSON.parse(text)` in `try/catch` and return a sanitized `CliErrorResult` (`INTERNAL_ERROR`).

2. **Redundant type intersection on `BotStatus` (Low, deferrable)** — `src/cli/interactive/bots-area.ts:6`
   - **Concrete failure scenario:** Compile-time maintenance nit only (zero runtime failure today). `ReturnType<typeof botsStatus>['payload']['bots'][number]` already includes `error?: string` (`src/bots/bot-inventory.ts:37,77,86`). If `botsStatus` later renames or removes `error`, the manual `& { readonly error?: string }` intersection keeps `bot.error` compiling as `undefined` instead of failing typecheck at `bots-area.ts:48`.
   - **Recommendation:** Drop `& { readonly error?: string }` when `bots-area.ts` is next edited in Phase 5.

## Judgment of Reported Context Pack Points

| # | Reported Point | Judgment | Evidence & Reasoning |
|---|---|---|---|
| 1 | **Implementer (confirmed by tester):** Ctrl-C test now requires an `'exit'`-event line printed by evcrate's process, failing when `src/cli/evcrate.ts:18`'s `SIGINT` handler is removed. | **Resolved (Pass 2 Warning 1 closed)** | Verified at `tests/cli/interactive-entry.test.mjs:94,111`. `process.on('exit', ...)` fires only on graceful JS termination via `process.exitCode`, never on kernel `SIG_DFL` `SIGINT`, and `fs.writeSync(2, ...)` flushes synchronously before exit. No `process.exit(` call exists in `src/cli/evcrate.ts` or `src/cli/interactive/`. Tester confirmed deleting `evcrate.ts:18` fails the test (`AssertionError` on `/evcrate ended by itself with 130\r?\n/u`) while head `79665d28` passes 5/5 runs. |
| 2 | **Second review, two low suggestions** (`query()` non-JSON guard at `command-bridge.ts:69`, redundant type at `bots-area.ts:6`), deliberately omitted from fix 3. | **Still Low (deferrable)** | Both verified on `79665d28`: `command-bridge.ts:69` cannot trigger under current `main.ts:58,68` + `output.ts:127-129` (`grep -rn "\.output\b" src/cli/` confirms `main.ts` is the sole writer); `bots-area.ts:6` is compile-time redundancy only. Neither justifies blocking Phase 2. |
| 3 | **Closed output pipe (`EPIPE`)** handled as separate work by owner decision; not a finding of this phase. | **Dismissed (out of scope / owner-settled)** | Pre-existing at base `d754d695`; `src/cli/main.ts` and `src/cli/output.ts` are untouched; piped stdout always closes `canOpenMenu` (`src/cli/interactive/menu-gate.ts:13`). Not a Phase 2 defect. |

## Security, Performance, Architecture & YAGNI/KISS/DRY

- **Security:** Strong. In-process `main(argv, runtime)` dispatch (printed POSIX line is never shell-executed); `commandLine()` POSIX single-quoting round-trips through `/bin/sh` + `parseArguments` across metacharacters (`$(id)`, `` `id` ``, `$HOME`, quotes, `\`, `*`, `~`, leading `--`, Unicode); `writeLines()` sanitizes control/BiDi characters with `printable()` (`command-bridge.ts:38-39`, `terminal-text.ts:12-14`); `argv.length === 0 && canOpenMenu(process)` (`evcrate.ts:29`) leaves stdin untouched for all non-menu commands.
- **Performance:** Lightweight. Zero new production dependencies (`npm run release:check` exit 0); two `setImmediate` turns (`command-bridge.ts:54-55`) add <1 ms per command; no `process.exit` calls or lingering handles (`evcrate.ts:31,49` set `process.exitCode`, `finally` removes signal listeners); all 29 interactive tests finish in ~4.7 s.
- **Architecture & YAGNI/KISS/DRY:** Clean single-purpose modules (`menu-gate`, `command-bridge`, `main-menu`, `bots-area`, 14–87 LOC each); zero duplication of parsing, dispatch, or locking; extensible `AREAS` and `ACTIONS` arrays ready for Phases 5–6; `bots-area.ts:46` handles `project: null` for Phase 3 Coordinator bots; `menu-gate.ts:12` matches `vscode-companion-installation.ts:219-220` CI normalization.

## Merge Risk Summary

**Merge risk: low**

**Alignment:** good ✅
- All 8 changed files match `plans/261222-2118-interactive-cli/phase-02-menu-shell-and-entry.md:56-85` `allowed_files`; `src/cli/main.ts`, `src/cli/dispatch.ts`, and `src/index.ts` are unchanged; all 5 source files are well under the 200-line owner limit (max 87 LOC); Phase 3 `project: null` compatibility is in place (`src/cli/interactive/bots-area.ts:46`).

**Impact:** small ✅
- Restricted to bare `evcrate` (`argv.length === 0`) when stdin, stdout, and stderr are TTYs, outside CI, and `TERM !== 'dumb'` (`src/cli/evcrate.ts:29-30`, `src/cli/interactive/menu-gate.ts:11-14`); Phase 2 actions are read-only (`version`, `bots status --all`); zero dependency, schema, manifest, auth, or non-TTY CLI changes (`npm run release:check` exit 0).

**Verification:** good ✅
- Directly observed on `79665d28`: `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 29/29 pass including 11 `/usr/bin/script` PTY tests), `npm run release:check` (exit 0), `npm run typecheck:omp-runtime` (exit 0).
- Independent `evc-tester` report (`plans/reports/tester-261223-interactive-cli-phase-02-fix-3.md`): 5/5 stable entry runs (11/11), menu (18/18), prompts (48/48), `npm run test:cli` (exit 0, 251 pass, 0 fail, 1 pre-existing Windows-only skip — Windows is separate scope per `plan.md`), plus disposable-copy mutant proof that removing `src/cli/evcrate.ts:18` fails `tests/cli/interactive-entry.test.mjs:111`.

**Rollback cost:** low ✅
- Two-way door: 10 changed lines in `src/cli/evcrate.ts` plus additive interactive modules and tests; zero persisted format, state, lock, schema, or dependency changes; single-commit revert.

**Error detection:** good ✅
- Startup `version` failure (`src/cli/interactive/main-menu.ts:34-37`), `bots status` failure (`src/cli/interactive/bots-area.ts:31-35`), `run()` failure (`src/cli/interactive/command-bridge.ts:71-75`), and mid-action signals (`src/cli/interactive/bots-area.ts:23`, `src/cli/interactive/command-bridge.ts:56,67`) fail closed with sanitized errors, exit codes, and `--debug` guidance; no swallowed errors.

## Verification Evidence

- `git rev-parse HEAD` → `79665d2829fb4580a8d42ed823ae95fb61a865e7`
- `git diff --stat d754d69535e4a1b159cfb9287b3dc046bca48182..79665d2829fb4580a8d42ed823ae95fb61a865e7` → 8 files changed, 735 insertions(+), 2 deletions(-)
- `npm run build` → exit 0
- `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` → exit 0 (29 pass, 0 fail, 0 skip)
- `npm run release:check` → exit 0
- `npm run typecheck:omp-runtime` → exit 0
- Independent tester report (`plans/reports/tester-261223-interactive-cli-phase-02-fix-3.md`) → `npm run test:cli` exit 0 (251 pass, 0 fail, 1 Windows-only skip); 5/5 entry runs pass; mutant proof for `src/cli/evcrate.ts:18`

## Unresolved Questions

None.
