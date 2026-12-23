# Code Review: Interactive CLI — Phase 01 (Terminal and Prompt Kit)

- **Reviewer:** `evc-code-reviewer`
- **Base SHA:** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb`
- **Head SHA:** `d26a3aff558bd4ca5e68aeebdaeab736d2083e8e` (`feat/interactive-cli`)
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-01-terminal-and-prompt-kit.md`
- **Merge-risk report:** `plans/reports/merge-risk-261223-interactive-cli-phase-01.md`
- **Score:** **8 / 10**

## Scope

### Files Reviewed (6 files, +934 / -0 lines)

| File | Lines | Role |
|---|---:|---|
| `src/cli/interactive/menu-terminal.ts` | 145 | `MenuTerminal`, TTY raw-mode lifecycle, `runPrompt` redraw loop |
| `src/cli/interactive/terminal-text.ts` | 47 | `printable`, `textWidth`, `truncateEnd`, `truncateStart` |
| `src/cli/interactive/list-prompts.ts` | 121 | `ListState`, `selectOne`, `selectMany` |
| `src/cli/interactive/line-prompts.ts` | 68 | `edited`, `askText`, `confirm` |
| `tests/cli/interactive-test-helpers.mjs` | 111 | `FakeScreen`, `createFakeTerminal`, `createFakeTty`, key helpers |
| `tests/cli/interactive-prompts.test.mjs` | 442 | 37 unit, fake-TTY, child-process, and `/usr/bin/script` PTY tests |

Read-only context checked: `README.md`, `docs/code-standards.md`, `src/cli/output.ts`, `src/cli/vscode-settings-prompt.ts`, `src/cli/evcrate.ts`, `src/index.ts`, `package.json`, `plans/261222-2118-interactive-cli/phase-02-menu-shell-and-entry.md`, `plans/reports/tester-261222-2331-interactive-cli-phase-01.md`.
Updated plans: none (out of scope per task ownership).

## Overall Assessment

Clean, minimal, zero-dependency prompt kit (381 LOC across 4 cohesive modules) that matches Phase 1 architecture and prepares a solid boundary for Phase 2 (`evcrate.ts`, `main-menu.ts`, `bots-area.ts`). Terminal escape/bidi sanitization (`printable`) and raw-mode/pause cleanup on normal, error, abort, and EOF exits are well designed and verified by 37 passing tests including real PTY runs.

Zero critical/blocking security or breaking issues. Four warnings warrant follow-up—most notably unguarded `stderr` `EIO` and `setRawMode(wasRaw)` throws during terminal hang-up teardown, an NFD combining-mark truncation bug in `truncateStart`, and inter-prompt buffered keystroke bleed.

## Show-Me Visual

```text
src/cli/interactive/
├── menu-terminal.ts   (145L)  createMenuTerminal() ──► raw mode / hide cursor / autowrap off / stdin.resume()
│                              runPrompt()          ──► printable() + truncateEnd() + redraw in place
│                              [W1] finally: output.write & setRawMode(wasRaw) unguarded on TTY hang-up
│                              [W3] pause()/resume() leaves inter-prompt bytes buffered for next prompt
├── terminal-text.ts    (47L)  printable(), textWidth(), truncateEnd(), truncateStart()
│                              [W2] truncateStart() can orphan combining mark onto leading '…'
├── list-prompts.ts    (121L)  ListState ──► selectOne(), selectMany()
└── line-prompts.ts     (68L)  edited()  ──► askText(), confirm()
                               [W4] edited() drops entire multi-char key.text if any \p{Cc} present
```

```mermaid
flowchart LR
  Caller["Phase 2 Caller (future)"] --> LP["list-prompts / line-prompts"]
  LP --> RP["runPrompt()"]
  RP --> TT["terminal-text (printable + truncate)"]
  RP --> MT["createMenuTerminal().prompt()"]
  MT -->|acquire| TTY["stdin raw + stderr ?25l/?7l"]
  MT -->|finally| RST["pause + setRawMode(wasRaw) + ?7h/?25h"]
  RST -. "W1: EIO / sync throw unguarded" .-> Crash["Unhandled error / skipped off()"]
  TTY -. "W3: bytes while paused" .-> Next["Leaked into next prompt"]
  TT -. "W2: NFD combining mark" .-> Ellipsis["'…' + combining mark"]
```

## Critical Issues

None. No frozen CLI command, flag, output format, exit code, or public library export (`src/index.ts`) changed; no security vulnerability or data-loss path found.

## Warnings

1. **W1 — Unhandled `EIO` on `stderr` write and unguarded `setRawMode(wasRaw)` in teardown (`src/cli/interactive/menu-terminal.ts:62,92-110,141`)**
   - **Failure scenario:** Terminal window/SSH session closes mid-prompt and the process survives `SIGHUP` (or `input` emits `end`/`close`/`error` while the PTY fd is gone). `runPrompt` writes `draw([])` (`menu-terminal.ts:141`) and `prompt`'s `finally` writes `AUTOWRAP_ON + SHOW_CURSOR` (`menu-terminal.ts:106`) to `process.stderr` without an `'error'` listener or `try/catch`. Node emits an unhandled `'error'` (`EIO`/`EPIPE`) crashing the CLI with a raw stack trace instead of returning `{ kind: 'interrupt' }`; if `write` throws synchronously, `menu-terminal.ts:108` never detaches `INPUT_END_EVENTS` listeners. Similarly, if `input.setRawMode?.(wasRaw)` (`menu-terminal.ts:104`) throws synchronously on a dead fd, it rejects and masks `INTERRUPT` (and if `setRawMode(true)` at line 92 fails, `finally` still attempts restoration/writes that were never applied).
   - **Fix:** Attach a temporary `output.on('error', onEnd)` during `prompt` (removed in outer `finally`), track whether raw/cursor modes were entered, and wrap teardown `setRawMode(wasRaw)` and cleanup `write` in `try/catch` (detaching `INPUT_END_EVENTS` unconditionally).

2. **W2 — `truncateStart` orphans combining marks onto the leading ellipsis (`src/cli/interactive/terminal-text.ts:23-31,41-46`)**
   - **Failure scenario:** In `askText`, typing a long path with decomposed Unicode characters (e.g., NFD Vietnamese/accented paths `abce\u0301fg` at width 3) causes `takeWithin([...value].reverse(), width - 1)` to keep zero-width `\u0301` even after its base `'e'` exceeds `width - 1`, returning `'…\u0301fg'` (`U+2026 U+0301 ...`) which attaches the accent onto `'…'` and garbles the cropped edge. (`truncateEnd` can similarly leave a dangling ZWJ `U+200D` before `'…'` on ZWJ emoji.)
   - **Fix:** Drop leading zero-width characters (`ZERO_WIDTH`) from the kept suffix in `truncateStart` (or iterate grapheme clusters via `Intl.Segmenter`, built into Node >=22).

3. **W3 — Keystrokes typed while `stdin` is paused between prompts bleed into the next prompt (`src/cli/interactive/menu-terminal.ts:89-102`)**
   - **Failure scenario:** In Phase 2+, while a slow command (`bots status`, `publish`) runs between prompts with `stdin` paused and `emitKeypressEvents` already attached, an impatient user presses `Enter` or `Space`. Those bytes remain buffered in `stdin`; when the next prompt calls `input.resume()` (`menu-terminal.ts:94`), `emitKeypressEvents` immediately emits those buffered keys (reproduced with Node `emitKeypressEvents` + `PassThrough`), activating the first menu choice or dismissing a prompt before the user sees it.
   - **Fix:** Decide expected type-ahead policy before Phase 2; if unwanted, drain stale buffered input before opening menu/confirm prompts (or add a test locking in intentional type-ahead if kept).

4. **W4 — `edited()` silently drops an entire multi-character `key.text` chunk if it contains any control character (`src/cli/interactive/line-prompts.ts:17-20`)**
   - **Failure scenario:** If a custom `MenuTerminal` or IME delivers a multi-character `key.text` containing a tab or newline (e.g., `"my-bot\t"`), `!CONTROL.test(key.text)` rejects the whole string and inserts nothing instead of keeping `"my-bot"`. (Standard Node `emitKeypressEvents` splits chunks into 1-char events, so standard TTY pastes are unaffected today.)
   - **Fix:** Strip control characters (`key.text.replace(/\p{Cc}/gu, '')`) before appending, and add a unit test for multi-character `key.text`.

## Suggestions

1. **S1 — Test file exceeds literal 200-line task constraint (`tests/cli/interactive-prompts.test.mjs:1-442`, `plans/261222-2118-interactive-cli/phase-01-terminal-and-prompt-kit.md:57-59`)**
   - **Scenario:** Task 1 says `"Each file under 200 lines"` and lists `tests/cli/interactive-prompts.test.mjs` in `allowed_files`, while all three tasks share that one test file. All four source files (47–145L) and the helper (111L) are well under 200 lines; repo precedent has 4 CLI test files >200 lines (up to 971L). Accept the exception for the combined test file or split into `interactive-terminal.test.mjs` + `interactive-prompts.test.mjs`.

2. **S2 — `confirm` does not horizontally scroll long typed input (`src/cli/interactive/line-prompts.ts:59`, `src/cli/interactive/menu-terminal.ts:131`)**
   - **Scenario:** Accidental long paste into `confirm` gets right-truncated by `runPrompt`'s `truncateEnd` (`[y/N] aaaa…`), hiding newly typed text and Backspace feedback, unlike `askText`. Apply `truncateStart(printable(typed), width)` or bound `confirm` buffer length.

3. **S3 — Misleading `selectMany` Enter hint on empty/all-disabled list (`src/cli/interactive/list-prompts.ts:112-115`)**
   - **Scenario:** Pressing Enter when `enabled.length === 0` shows `"Nothing selected. Space ticks a row."` even though no row can be ticked. Prefer `"Nothing to choose. Esc goes back."` (matching `selectOne` at `list-prompts.ts:46`).

4. **S4 — Missing test cases for teardown `EIO`, wide/combining rendering in prompts, and `FakeScreen` width (`tests/cli/interactive-test-helpers.mjs:53-54`, `tests/cli/interactive-prompts.test.mjs:109-115,350-359`)**
   - **Scenario:** `FakeScreen.#put` counts 1 column per code point; prompt-level tests do not assert CJK/combining-mark rendering, `output` `EIO` during teardown, or `setRawMode(false)` throwing. Add focused tests once W1/W2 are fixed.

## Context Pack Points Judged

| Reported Point | Judgment | Reasoning & Evidence |
|---|---|---|
| **Implementer:** Unhandled `EIO` writing to `stderr` if terminal closes and process survives `SIGHUP` | **Warning (W1)** | Confirmed at `src/cli/interactive/menu-terminal.ts:62,106,141`. No `output` `'error'` listener or `try/catch`; crashes with raw error instead of clean `INTERRUPT`, and sync throw skips line 108 listener detachment. |
| **Implementer:** `MenuTerminal.write` prints text as is; callers must sanitize outside values | **Dismissed (by design)** | `menu-terminal.ts:26-27,62,131`. `write()` must emit raw ANSI sequences for cursor/redraw control; contract is documented in JSDoc; `runPrompt` sanitizes every displayed line via `printable()`. Enforce `printable()` on any direct `terminal.write()` calls added in Phase 2+. |
| **Tester:** `tests/cli/interactive-prompts.test.mjs` is 442 lines vs Task 1 `"Each file under 200 lines"` | **Suggestion (S1)** | Confirmed literal miss (`tests/cli/interactive-prompts.test.mjs:1-442`), but caused by plan assigning all 3 tasks to one test file. All source files (47–145L) and helper (111L) pass; repo allows >200L test suites. |
| **Tester:** Missing tests for (a) wide-char width, (b) multi-char paste key, (c) inter-prompt keys | **(a) Warning (W2) + Suggestion (S4); (b) Warning (W4); (c) Warning (W3)** | (a) Unit tests cover CJK/combining `textWidth`/`truncate*`, and `AUTOWRAP_OFF` prevents redraw corruption, but review uncovered NFD combining-mark bug in `truncateStart` (`terminal-text.ts:45`). (b) Node `emitKeypressEvents` splits real pastes into 1-char events (tested at `interactive-prompts.test.mjs:136`), but `edited()` mishandles multi-char `key.text` with `\p{Cc}` (`line-prompts.ts:19`). (c) Confirmed inter-prompt buffered keys fire on next `resume()` (`menu-terminal.ts:94,101`). |

## Positive Observations

- Strict adherence to YAGNI/KISS/DRY: 381 lines total, Node built-ins only (`node:readline`, `node:stream`), zero coupling to `evcrate` internals.
- `runPrompt` (`menu-terminal.ts:126-144`) guarantees every rendered line passes through `printable()` and `truncateEnd()`, preventing both ANSI/OSC/bidi injection and newline-induced redraw corruption.
- Lazy stream access inside `createMenuTerminal()` preserves side-effect-free imports (verified by subprocess `process.stdin` getter test).
- Strong test design: real child-process self-exit test (27 ms, stdin open, no `process.exit`) and `/usr/bin/script` PTY tests asserting `stty` `icanon`/`echo` and escape sequence order.

## Merge Risk Summary (`--assess-only`)

Full assessment saved at `plans/reports/merge-risk-261223-interactive-cli-phase-01.md`.

**Merge risk: medium**

- **Alignment:** 👀 decent — Matches Phase 1 architecture/D5; literal 200-line constraint miss on combined test file (`tests/cli/interactive-prompts.test.mjs:1-442`) and NFD bug in `truncateStart` (`terminal-text.ts:45`).
- **Impact:** ✅ small — 6 additive, unreferenced files (`+934/-0`); zero existing CLI/library files or sensitive paths modified; `npm run release:check` exit 0.
- **Verification:** 👀 decent — `npm run build` (0), `node --test tests/cli/interactive-prompts.test.mjs` (37/37, exit 0), `npm run test:cli` via tester (211 pass / 0 fail / 1 pre-existing Windows skip); gaps for teardown `EIO`, inter-prompt buffered keys, NFD truncation, and Windows/macOS runs.
- **Rollback cost:** ✅ low — Single additive commit (`d26a3aff558b`); trivial `git revert` with zero schema/manifest/config side effects.
- **Error detection:** 👀 decent — Input `end`/`close`/`error` and `AbortSignal` handled cleanly, but `output` `EIO` and `setRawMode(wasRaw)` throws are unguarded (`menu-terminal.ts:62,104-106,141`) and `edited()` silently drops multi-char chunks with `\p{Cc}` (`line-prompts.ts:19`).

## Verification Evidence

| Check | Result | Notes |
|---|---|---|
| `git diff --stat 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb..d26a3aff558bd4ca5e68aeebdaeab736d2083e8e` | Exit 0 | 6 new files, +934 lines |
| `npm run build` | Exit 0 | Clean strict TypeScript compile |
| `node --test tests/cli/interactive-prompts.test.mjs` | Exit 0 | 37/37 pass, 0 fail, 0 skip (includes 3 PTY tests) |
| `npm run release:check` | Exit 0 | Runtime closure valid |
| `npm run test:cli` (from `tester-261222-2331-interactive-cli-phase-01.md`) | Exit 0 | 211 pass, 0 fail, 1 pre-existing Windows-only skip |
| Ad-hoc runtime probe referencing build-output folder | Blocked | Denied by local pre-tool hook; not worked around per rules. Pure Node probes verified `emitKeypressEvents` chunking/pause buffering and `truncateStart` NFD bug. |

## Recommended Actions

1. Guard `output` `'error'` (`EIO`/`EPIPE`) and teardown `setRawMode(wasRaw)` / `write()` in `src/cli/interactive/menu-terminal.ts:62-110` (W1) and add a fake-TTY `EIO` teardown test.
2. Fix `truncateStart` combining-mark orphaning in `src/cli/interactive/terminal-text.ts:41-46` (W2) and add an NFD regression test.
3. Decide inter-prompt type-ahead policy for `menu-terminal.ts:94,101` (W3) before Phase 2 wires slow commands between prompts.
4. Optional polish: strip `\p{Cc}` in `edited()` (W4), align `confirm` truncation (S2) and empty `selectMany` hint (S3), and resolve the 200-line test-file rule (S1).

## Unresolved Questions

1. Should keys typed while `stdin` is paused between prompts (during a running command in Phase 2+) be preserved as type-ahead or discarded before the next prompt opens?
2. Should `tests/cli/interactive-prompts.test.mjs` (442 lines) be split to satisfy the literal 200-line constraint, or is that constraint scoped to `src/` files only?
3. Should W1 (`stderr` `EIO` teardown guard) and W2 (`truncateStart` NFD combining mark) be fixed before starting Phase 2, or folded into a follow-up cleanup commit?
