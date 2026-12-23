# Code Review: Interactive CLI Phase 02 (Menu Shell, Entry Point, Bot Status)

**Date:** 2026-12-23
**Branch:** `feat/interactive-cli`
**Base SHA:** `d754d69535e4a1b159cfb9287b3dc046bca48182`
**Head SHA:** `7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e`
**Plan:** `plans/261222-2118-interactive-cli/plan.md` / `phase-02-menu-shell-and-entry.md`
**Merge Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-phase-02.md`
**Score:** 9/10

## Scope

- **Reviewed diff files (8 files, +624 / -2):**
  - `src/cli/evcrate.ts` (50 LOC, +8/-2)
  - `src/cli/interactive/menu-gate.ts` (14 LOC, new)
  - `src/cli/interactive/command-bridge.ts` (85 LOC, new)
  - `src/cli/interactive/main-menu.ts` (50 LOC, new)
  - `src/cli/interactive/bots-area.ts` (51 LOC, new)
  - `tests/cli/interactive-entry.test.mjs` (124 LOC, new)
  - `tests/cli/interactive-menu.test.mjs` (255 LOC, new)
  - `tests/cli/interactive-test-helpers.mjs` (172 LOC, +37)
- **Context files inspected:** `src/cli/main.ts`, `src/cli/types.ts`, `src/cli/output.ts`, `src/cli/arguments.ts`, `src/cli/dispatch.ts`, `src/cli/bots-command.ts`, `src/cli/vscode-companion-installation.ts`, `src/cli/interactive/{menu-terminal,list-prompts,terminal-text}.ts`, `src/bots/bot-inventory.ts`, `src/index.ts`, `package.json`, `docs/code-standards.md`, `plans/261222-2118-interactive-cli/{plan,phase-02-menu-shell-and-entry,phase-03-coordinator-kit-and-library,phase-05-bot-update-and-install,phase-06-publish-and-recovery}.md`, `plans/reports/tester-261223-interactive-cli-phase-02.md`.
- **Plan edits:** None (out of scope per assignment).

## Overall Assessment

Clean, tight implementation matching Phase 2 architecture and `docs/code-standards.md`. Every source file is well below the 200-line limit (`menu-gate.ts` 14, `main-menu.ts` 50, `evcrate.ts` 50, `bots-area.ts` 51, `command-bridge.ts` 85). Commands execute in-process through `main(argv, runtime)` without duplicating argument parsing, dispatch, locks, or adding `process.exit` or runtime dependencies. Frozen interfaces remain intact (`src/cli/main.ts`, `src/cli/dispatch.ts`, `src/index.ts` untouched; bare `evcrate` without TTY/in CI/`TERM=dumb` and all commands with args keep exit 2 / existing behavior). Phase 3 readiness is already built in (`bots-area.ts:46` handles `project: null`). No critical defects found; 1 medium verification warning and 4 low defensive/hardening suggestions.

## Visual Summary (Show-Me)

```mermaid
flowchart LR
    Bin["src/cli/evcrate.ts<br/>argv.length === 0 &amp;&amp; canOpenMenu(process)"]
    Gate["menu-gate.ts<br/>3 TTYs, !CI, TERM != dumb"]
    Main["src/cli/main.ts<br/>existing CLI (unchanged)"]
    Menu["main-menu.ts<br/>version check + area loop"]
    Bots["bots-area.ts<br/>Bots &gt; Status"]
    Bridge["command-bridge.ts<br/>show / query(--json) / run + 2-turn signal yield"]

    Bin -->|checks| Gate
    Bin -->|false| Main
    Bin -->|true| Menu
    Menu -->|startup version| Bridge
    Menu -->|Bots| Bots
    Bots -->|bots status --all| Bridge
    Bridge -->|in-process| Main
```

## Critical Issues

None.

## Warnings

1. **Untested real Ctrl-C (`SIGINT`) during an in-flight menu command** — `tests/cli/interactive-entry.test.mjs:48-74`, `tests/cli/interactive-menu.test.mjs:128-145`
   - **Failure scenario:** While a prompt is open, stdin is in raw mode (`menu-terminal.ts:107`) so Ctrl-C delivers byte `\x03`; once an action starts, `menu-terminal.ts:125` restores cooked mode so Ctrl-C sends kernel `SIGINT`. Existing PTY tests cover Ctrl-C on an idle prompt (`interactive-entry.test.mjs:51-52`) and `SIGTERM` on an idle prompt (`interactive-entry.test.mjs:70-74`), while mid-command abort is only simulated with `AbortController` (`interactive-menu.test.mjs:128-145`). If cooked-mode `SIGINT` delivery, the two-turn `setImmediate` drain (`command-bridge.ts:54-55`), or prompt-loop exit (`bots-area.ts:20-23`) regresses during a slower command (such as Phase 5 `bots update` or Phase 6 `publish`), the menu could redraw or exit with the command's code instead of 130 with a clean terminal.
   - **Recommendation:** Add one PTY test (or carry into Phase 5/6 when slower write commands exist) that sends real `SIGINT` while an in-flight menu command is executing and asserts exit 130 + restored terminal state.

## Suggestions

1. **Guard `JSON.parse(text)` and duplicate `--json` in `query()`** — `src/cli/interactive/command-bridge.ts:62-66`
   - **Failure scenario:** Under current `main.ts:58,68` + `output.ts:127-129`, `main()` always writes one canonical JSON document when `output.isTTY === false`, so this is not live-triggerable today. However: (a) if any future handler/command leaves `text` empty or emits non-JSON while `stopCode() === undefined`, raw `JSON.parse(text)` throws an uncaught `SyntaxError` to `evcrate.ts:38-47`, printing a raw stack trace to `stderr` and exiting 6 (violating `docs/code-standards.md` sanitized-error boundary); (b) if a future caller passes `argv` already containing `--json`, `[...argv, '--json']` triggers duplicate-flag `USAGE_INVALID` (exit 2) in `src/cli/arguments.ts:165-166`.
   - **Fix:** Deduplicate `--json` (`argv.includes('--json') ? argv : [...argv, '--json']`) and catch JSON parse failure to return a sanitized `CliErrorResult` (do not return `result: undefined`, which `bots-area.ts:31` treats as silent signal abort).

2. **Object spread in `query()` snapshots `runtime.signalCode` getter** — `src/cli/interactive/command-bridge.ts:64`
   - **Failure scenario:** `evcrate.ts:23` defines `signalCode` as a live getter, but `{ ...runtime, output }` eagerly evaluates it to `undefined` on the cloned object passed to `main()`. If a signal arrives mid-`query()`, `main.ts:59,69` reads stale `undefined` instead of `130`/`143`. Currently masked because `execute()` (`command-bridge.ts:56`) returns `stopCode() ?? exitCode` from the original `runtime`, but any future getter on `CliRuntime` or `main()` check on `runtime.signalCode` during `query()` would read stale state.
   - **Fix:** Preserve property descriptors (e.g., `Object.create(runtime, { output: { value: output, enumerable: true } })` or `Object.defineProperties({ ...runtime, output }, Object.getOwnPropertyDescriptors(runtime))` with `output` overridden after).

3. **Explicitly check `bridge.stopCode()` after running an area action** — `src/cli/interactive/bots-area.ts:22-23`
   - **Failure scenario:** `botsArea.open()` relies on the next `selectOne` call checking `terminal`'s `abortSignal` (`menu-terminal.ts:74`) to break out after a signal. If `runMainMenu(runtime, terminal)` is called with a `MenuTerminal` that does not bind `runtime.abortSignal` (e.g., `createFakeTerminal` in unit tests), a signal during `choice.value.run(context)` reopens the `Bots` prompt instead of immediately returning `'interrupt'`.
   - **Fix:** Add `if (context.bridge.stopCode() !== undefined) return 'interrupt';` right after `await choice.value.run(context);`.

4. **Exercise `platformHome` forwarding independently in menu tests** — `tests/cli/interactive-menu.test.mjs:23-29,100-115`
   - **Failure scenario:** `setup(t)` always sets `env: { EVCRATE_HOME, EVCRATE_STATE_HOME }` alongside `platformHome`. Because `EVCRATE_HOME` takes precedence over `platformHome`, if `command-bridge.ts` stopped forwarding `platformHome` while keeping `env`, all tests would pass while callers without `EVCRATE_HOME` would fall back to real `os.homedir()`.
   - **Fix:** Add a brief case with `env: {}` and a temp `platformHome` (avoiding brittle assertions on real `$HOME`).

## Judgment of Reported Context Pack Points

| # | Reported point | Judgment | Evidence & reasoning |
|---|---|---|---|
| 1 | `runtime.signalCode` getter in `src/cli/evcrate.ts` changes `main()` return value after a signal during a non-menu command (process exit unchanged) | **Dismiss** (no regression) | `src/cli/evcrate.ts` is the unexported bin wrapper (`src/index.ts` does not export it). `src/cli/main.ts` is untouched and already reads `runtime.signalCode ?? ...` (`main.ts:59,69`). Inside `evcrate.ts:30-31`, `main()`'s return is immediately folded into `process.exitCode = signalCode ?? exitCode`, so CLI exit code/stdout/stderr are unchanged. (See Suggestion 2 for the `query()` spread nuance.) |
| 2 | Bridge waits two event-loop turns after a command instead of plan's one | **Dismiss** (justified) | In libuv, one `setImmediate` from an I/O (`poll`) callback runs in the current turn's `check` phase before the next `poll` drains pending signal watchers; two `nextTurn()` calls (`command-bridge.ts:54-55`) cross one `poll` cycle at <1 ms cost and match `menu-terminal.ts:110-114`. |
| 3 | Real Ctrl-C while a menu command is running is untested (simulated only) | **Warning (Medium)** | Real PTY verification gap for `phase-02` Risk Assessment ("signal during a command"); see Warning 1 above. |
| 4 | `query()` parses whatever the command wrote; no JSON would throw | **Suggestion (Low)** | Not triggerable under current `main.ts:58,68` + `output.ts:127-129` (`isTTY: false` always emits canonical JSON), so not a live bug; worth defensive catch + `--json` dedup (see Suggestion 1). |
| 5 | Injected-home test does not assert real home is untouched | **Suggestion (Low)** | `EVCRATE_HOME` forwarding is genuinely proven (`bots install` needs `bot.json` in temp `homeRoot` and verifies manifest there at `interactive-menu.test.mjs:100-115`), and asserting on live `$HOME` is flaky; independently testing `platformHome` with `env: {}` is the right improvement (see Suggestion 4). |
| 6 | Bot status prints its command line although it only reads | **Dismiss** (matches spec) | Directly satisfies `plan.md` owner decision A4 ("Each action prints the equivalent full command") and makes `bots-area.ts:33`'s `DEBUG_HINT` actionable on failure. |
| 7 | Esc and Ctrl-D on the main menu exit 0 | **Dismiss** (idiomatic) | Consistent with `phase-02` ("Esc goes one level up", "Quit exits 0, Ctrl-C 130, SIGTERM 143") and standard TUI behavior; locked by `interactive-menu.test.mjs:225` and `interactive-entry.test.mjs:50`. |
| 8 | If `version` fails, the menu prints the error and returns its exit code | **Dismiss** (good design) | Fail-closed (`main-menu.ts:33-38`) per `code-standards.md`; avoids opening a broken menu when context resolution fails and stays silent when aborted (`version.result === undefined`). |
| 9 | Control characters print as `?` in the printed command line | **Dismiss** (security control) | `writeLines()` applies `printable()` (`command-bridge.ts:38-39`, `terminal-text.ts:12-14`) to block terminal escape / BiDi injection from disk values while keeping `commandLine()` pure POSIX quoting. |

## Security, Performance, Architecture & YAGNI/KISS/DRY

- **Security:** Strong. In-process `main(argv, runtime)` dispatch (no shell execution of `commandLine`); POSIX single-quoting in `commandLine()` verified with `/bin/sh` round-trip across shell metacharacters (`$(id)`, `` `id` ``, `$HOME`, quotes, backslash, `*`, `~`, leading `--`, Unicode); terminal output sanitized via `printable()` in `writeLines()`; short-circuit `argv.length === 0 && canOpenMenu(process)` (`evcrate.ts:29`) avoids touching `process.stdin` for normal CLI commands.
- **Performance:** Lightweight. Zero new production dependencies (`npm run release:check` exit 0); two `setImmediate` yields add <1 ms per command; no background listeners or daemons; PTY tests complete in ~4.5 s total and every interactive session terminates cleanly without `process.exit`.
- **Architecture & YAGNI/KISS/DRY:** Clean separation (`menu-gate`, `command-bridge`, `main-menu`, `bots-area`); extensible `AREAS` and `ACTIONS` arrays ready for Phases 5–6; `bots-area.ts:46` already supports `project: null` for Phase 3 Coordinator bots. Minor nit: `bots-area.ts:6` redundantly intersects `& { readonly error?: string }` onto `ReturnType<typeof botsStatus>['payload']['bots'][number]`, which already includes `error?: string`.

## Merge Risk Summary

**Merge risk: low**

**Alignment:** good ✅
- All 8 changed files match `phase-02-menu-shell-and-entry.md:56-85` `allowed_files`; `src/cli/main.ts`, `src/cli/dispatch.ts`, and `src/index.ts` are untouched; all source files are under 200 lines (`evcrate.ts` 50, `menu-gate.ts` 14, `command-bridge.ts` 85, `main-menu.ts` 50, `bots-area.ts` 51).

**Impact:** small ✅
- Restricted to bare `evcrate` (`argv.length === 0`) when all 3 streams are TTYs, outside CI, and `TERM !== 'dumb'` (`src/cli/evcrate.ts:29-30`, `src/cli/interactive/menu-gate.ts:11-14`); read-only actions only (`version`, `bots status --all`); zero dependency, schema, config, or auth changes.

**Verification:** decent 👀
- Directly verified on `7861b526`: `npm run build` (exit 0), `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 24/24 pass including 10 `/usr/bin/script` PTY tests), `npm run release:check` (exit 0); independent `evc-tester` report (`plans/reports/tester-261223-interactive-cli-phase-02.md`) verified `npm run test:cli` (exit 0, 246 pass, 0 fail, 1 pre-existing Windows-only skip).
- Gap: real Ctrl-C (`SIGINT`) during an in-flight menu command is untested in a PTY (`tests/cli/interactive-entry.test.mjs:48-74`), and Windows suite is skipped on Linux.

**Rollback cost:** low ✅
- Two-way door: 10 changed lines in `src/cli/evcrate.ts` plus additive interactive modules and tests; no persisted format or state changes; single-commit revert.

**Error detection:** decent 👀
- Startup `version` failure (`main-menu.ts:34-37`), `bots status` failure (`bots-area.ts:32-34`), and `run()` failure (`command-bridge.ts:70-72`) surface sanitized errors and exit codes cleanly.
- Gap: unguarded `JSON.parse(text)` in `command-bridge.ts:65` would leak a raw stack trace via `evcrate.ts:38-47` if a command ever wrote non-JSON, and `bots-area.ts:22-23` does not check `bridge.stopCode()` directly after an action.

## Verification Evidence

- `git rev-parse HEAD` → `7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e`
- `git diff --stat d754d69535e4a1b159cfb9287b3dc046bca48182..7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e` → 8 files changed, 624 insertions(+), 2 deletions(-)
- `npm run build` → exit 0
- `node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` → exit 0 (24 pass, 0 fail, 0 skip)
- `npm run release:check` → exit 0

## Unresolved Questions

1. Should a real-PTY Ctrl-C-during-command test be added now in Phase 2 (e.g., via a test hook) or deferred to Phase 5/6 when slow write commands (`bots update`, `publish`) exist?
