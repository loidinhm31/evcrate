# Merge Risk Assessment: Interactive CLI Phase 02

**Date:** 2026-12-23
**Mode:** `--assess-only`
**Scope:** Working tree vs verified base `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Merge Base:** `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Source:** Working tree at `HEAD` `7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e` (`feat/interactive-cli`), 0 tracked working-tree modifications; untracked files outside code diff: `plans/reports/tester-261223-interactive-cli-phase-02.md` (inspected test report; review report `plans/reports/evc-code-reviewer-261223-interactive-cli-phase-02.md` written alongside this report)
**Alignment Context:** `plans/261222-2118-interactive-cli/plan.md` (Phase 02: `phase-02-menu-shell-and-entry.md`)

## Diff Scope

```text
 src/cli/evcrate.ts                     |  10 +-
 src/cli/interactive/bots-area.ts       |  51 +++++++
 src/cli/interactive/command-bridge.ts  |  85 +++++++++++
 src/cli/interactive/main-menu.ts       |  50 +++++++
 src/cli/interactive/menu-gate.ts       |  14 ++
 tests/cli/interactive-entry.test.mjs   | 124 ++++++++++++++++
 tests/cli/interactive-menu.test.mjs    | 255 +++++++++++++++++++++++++++++++++
 tests/cli/interactive-test-helpers.mjs |  37 +++++
 8 files changed, 624 insertions(+), 2 deletions(-)
```

## Visual Summary

```mermaid
flowchart LR
    Entry["src/cli/evcrate.ts<br/>argv.length === 0 &amp;&amp; canOpenMenu(process)"]
    Gate["menu-gate.ts<br/>stdin/stdout/stderr TTY, !CI, TERM != dumb"]
    Cli["src/cli/main.ts<br/>unchanged CLI path"]
    Menu["main-menu.ts<br/>query version -&gt; area loop"]
    Bots["bots-area.ts<br/>Bots &gt; Status"]
    Bridge["command-bridge.ts<br/>show / query(--json) / run + 2-turn signal yield"]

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
+    ├── command-bridge.ts             # POSIX shell quoting + in-process main() query/run bridge (85 LOC)
+    ├── main-menu.ts                  # startup version check + main area loop (50 LOC)
+    └── bots-area.ts                  # Bots > Status view via bots status --all (51 LOC)
 tests/cli/
+├── interactive-entry.test.mjs        # real PTY entry, signals, redirects, regression tests
+├── interactive-menu.test.mjs         # gate, bridge, quoting, menu loop, bot status tests
 └── interactive-test-helpers.mjs      # /usr/bin/script PTY runner + shellQuote
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- All 8 changed files match `plans/261222-2118-interactive-cli/phase-02-menu-shell-and-entry.md:56-85` `allowed_files`; `src/cli/main.ts`, `src/cli/dispatch.ts`, and `src/index.ts` are unchanged; every source file stays under the 200-line owner limit (`evcrate.ts` 50, `menu-gate.ts` 14, `command-bridge.ts` 85, `main-menu.ts` 50, `bots-area.ts` 51).
- Documented implementation choices align with plan intent: two `setImmediate` turns (`command-bridge.ts:54-55`) ensure signal delivery after I/O callbacks; `bots status` prints its command line per `plan.md` A4; Esc/Ctrl-D at top level exit 0.

**Impact:** small ✅
- New behavior executes only for bare `evcrate` (`argv.length === 0`) when stdin, stdout, and stderr are TTYs, outside CI, and `TERM` is not `dumb` (`src/cli/evcrate.ts:29-30`, `src/cli/interactive/menu-gate.ts:11-14`).
- Phase 2 menu actions are strictly read-only (`version`, `bots status --all`); no auth, permissions, secrets, migrations, dependencies (`npm run release:check` exit 0), or non-TTY CLI contracts are modified. Accepted behavioral shift per `plan.md` D1: scripts invoking bare `evcrate` with an attached TTY now open the menu.

**Verification:** decent 👀
- Directly observed on `7861b526`: `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 24/24 pass including 10 `/usr/bin/script` PTY tests), `npm run release:check` (exit 0).
- Independent `evc-tester` report (`plans/reports/tester-261223-interactive-cli-phase-02.md`) observed `node --test tests/cli/interactive-prompts.test.mjs` (exit 0, 48/48 pass) and `npm run test:cli` (exit 0, 246 pass, 0 fail, 1 pre-existing Windows-only skip).
- Evidence gaps: real Ctrl-C (`SIGINT`) during an in-flight menu command is not tested in a PTY (only simulated via `AbortController` in `tests/cli/interactive-menu.test.mjs:128-145` and `SIGTERM` on an idle prompt in `tests/cli/interactive-entry.test.mjs:70-74`); Windows behavior is not executed on this Linux host.

**Rollback cost:** low ✅
- Pure two-way door: 10 changed lines in `src/cli/evcrate.ts` plus additive interactive modules and tests; no persisted manifest, state, lock, or schema changes; trivially revertible with a single commit revert.

**Error detection:** decent 👀
- Startup `version` failure (`src/cli/interactive/main-menu.ts:34-37`), `bots status` failure (`src/cli/interactive/bots-area.ts:32-34`), and `run()` failure (`src/cli/interactive/command-bridge.ts:70-72`) fail closed with sanitized error messages, exit codes, and `--debug` guidance; terminal output is sanitized with `printable()` (`command-bridge.ts:38-39`).
- Gaps: unguarded `JSON.parse(text)` in `src/cli/interactive/command-bridge.ts:65` would throw an uncaught `SyntaxError` to `evcrate.ts:38-47` (raw stack trace on stderr) if a future command ever produced non-JSON output; `src/cli/interactive/bots-area.ts:22-23` relies on the next prompt's terminal abort signal rather than checking `bridge.stopCode()` directly.

## Evidence Table

| Category | Verdict | Cited Evidence |
|---|---|---|
| Alignment | good ✅ | `plans/261222-2118-interactive-cli/plan.md`, `phase-02-menu-shell-and-entry.md:56-85`, `git diff --stat d754d695..7861b526` (8 allowed files only), `wc -l` (max source file 85 LOC) |
| Impact | small ✅ | `src/cli/evcrate.ts:20-35`, `src/cli/interactive/menu-gate.ts:11-14`, `src/cli/interactive/bots-area.ts:27-38`, `src/index.ts` (unchanged), `npm run release:check` (exit 0) |
| Verification | decent 👀 | `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 24/24), `plans/reports/tester-261223-interactive-cli-phase-02.md` (`npm run test:cli` exit 0, 246 pass / 1 Windows skip); gap in `tests/cli/interactive-entry.test.mjs:48-74` (no PTY mid-command `SIGINT`) |
| Rollback cost | low ✅ | `git diff --stat d754d695..7861b526` (no state/manifest/schema/dependency mutations; additive modules + 10-line bin entry change) |
| Error detection | decent 👀 | `src/cli/interactive/main-menu.ts:33-38`, `src/cli/interactive/bots-area.ts:22-23,31-35`, `src/cli/interactive/command-bridge.ts:38-39,62-73`, `src/cli/evcrate.ts:38-49` |

## Unresolved Questions

1. Should a real-PTY Ctrl-C-during-command test be added before merging Phase 2, or deferred to Phase 5/6 when slow mutating menu commands (`bots update`, `publish`) land?
