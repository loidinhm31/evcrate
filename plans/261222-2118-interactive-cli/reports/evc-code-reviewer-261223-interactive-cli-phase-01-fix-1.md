# Code Review: Interactive CLI — Phase 01 Fix 1 (Terminal and Prompt Kit)

- **Reviewer:** `evc-code-reviewer`
- **Base SHA:** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb`
- **Head SHA:** `d754d69535e4a1b159cfb9287b3dc046bca48182` (`feat/interactive-cli`)
- **Prior reviewed head:** `d26a3aff558bd4ca5e68aeebdaeab736d2083e8e`
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-01-terminal-and-prompt-kit.md`
- **Merge-risk report:** `plans/reports/merge-risk-261223-interactive-cli-phase-01-fix-1.md`
- **Score:** **9 / 10**

## Scope

### Files Reviewed (6 files, +1143 / -0 lines from base; +268 / -59 since `d26a3aff`)

| File | Lines | Role |
|---|---:|---|
| `src/cli/interactive/menu-terminal.ts` | 176 | `MenuTerminal`, TTY raw-mode lifecycle, pre-prompt drain, `writeAndSettle`, `runPrompt` |
| `src/cli/interactive/terminal-text.ts` | 50 | `printable`, `textWidth`, `Intl.Segmenter` grapheme-safe `truncateEnd`/`truncateStart` |
| `src/cli/interactive/list-prompts.ts` | 122 | `ListState`, `selectOne`, `selectMany` |
| `src/cli/interactive/line-prompts.ts` | 70 | `edited`, `inputLine`, `askText`, `confirm` |
| `tests/cli/interactive-test-helpers.mjs` | 135 | `FakeScreen` (wide/combining cells), `createFakeTerminal`, `createFakeTty` (with `hangUp()`), `opened` |
| `tests/cli/interactive-prompts.test.mjs` | 590 | 48 unit, fake-TTY, hang-up, child-process, and `/usr/bin/script` PTY tests |

Read-only context checked: `README.md`, `docs/code-standards.md`, `package.json`, `.husky/commit-msg`, `src/cli/output.ts`, `src/cli/evcrate.ts`, `plans/261222-2118-interactive-cli/phase-02-menu-shell-and-entry.md`, `plans/reports/tester-261223-interactive-cli-phase-01-fix-1.md`, prior review & merge-risk reports on `d26a3aff`.
Updated plans: none (out of scope per task ownership).

## Overall Assessment

Clean, minimal, zero-dependency Phase 1 prompt kit (418 LOC across 4 source files, all under 200 lines; Node built-ins only). Every earlier warning (W1–W4) and suggestion (S1–S4, with S1 settled by owner) is cleanly resolved with strong test coverage (48/48 passing, including 5 hang-up scenarios and 4 real PTY tests). Zero critical issues and zero warnings remain; only four low-impact optional suggestions are noted. Ready for Phase 2 (`evcrate.ts`, `main-menu.ts`, `bots-area.ts`).

## Show-Me Visual

```text
src/cli/interactive/ (418L total, all files < 200L, Node built-ins only)
├── menu-terminal.ts   (176L)  per-prompt PassThrough decoder + 2 quiet-turn drain (W3 fixed)
│                              output 'error' + writeAndSettle() teardown guard (W1 fixed)
│                              runPrompt() -> printable() + truncateEnd() redraw in place
├── terminal-text.ts    (50L)  Intl.Segmenter grapheme-safe truncateEnd()/truncateStart() (W2 fixed)
├── list-prompts.ts    (122L)  ListState, shared NOTHING_TO_CHOOSE hint (S3 fixed), selectOne/selectMany
└── line-prompts.ts     (70L)  edited() strips \p{Cc} (W4 fixed); shared inputLine() for askText & confirm (S2 fixed)
```

```mermaid
flowchart LR
  Caller["Phase 2 Caller (future)"] --> Prompts["list-prompts / line-prompts"]
  Prompts --> RP["runPrompt()"]
  RP --> TT["terminal-text: printable + Intl.Segmenter truncate"]
  RP --> MT["createMenuTerminal().prompt()"]
  MT --> Drain["input raw + resume -> drop data until 2 quiet turns"]
  Drain --> Decode["per-prompt PassThrough + emitKeypressEvents"]
  Decode --> Fin["finally: off(data) + pause + setRawMode(wasRaw)"]
  Fin --> Settle["inner finally: writeAndSettle(reset) + off(error/end/close)"]
  Settle --> Out["lost() ? INTERRUPT : outcome"]
```

## Earlier Findings Status (vs `d26a3aff`)

| ID | Prior Finding | Status | Verification Evidence |
|---|---|---|---|
| **W1** | Unhandled `stderr` `EIO` & unguarded `setRawMode(wasRaw)` in teardown | **Resolved** | `menu-terminal.ts:101-104,124-131,137-139`: `output.on('error', onEnd)` and `input.on('error', onEnd)` wrap `setRawMode` and `await writeAndSettle(output, AUTOWRAP_ON + SHOW_CURSOR)`, detached last in inner `finally`. Verified Node's `tty.ReadStream.prototype.setRawMode(boolean)` emits `'error'` (never throws sync on OS errors). Covered by 5 hang-up tests (`interactive-prompts.test.mjs:131-156`). |
| **W2** | `truncateStart` orphaned combining marks onto leading `'…'` | **Resolved** | `terminal-text.ts:7-8,27-49`: uses built-in `Intl.Segmenter` (`visibleCharacters`) for both `truncateEnd` and `truncateStart`. Covered by unit (`interactive-prompts.test.mjs:46-53`) and prompt-level NFD/ZWJ tests (`interactive-prompts.test.mjs:548-561`). |
| **W3** | Inter-prompt buffered keys bled into next prompt | **Resolved** | Owner settled: keys before next prompt shows are ignored. `menu-terminal.ts:88-115` uses per-prompt `PassThrough` decoder and discards `data` until `quietTurns >= 2` before `open = true`. Covered in-process with 600ms Esc check (`interactive-prompts.test.mjs:159-180`) and in real PTY (`interactive-prompts.test.mjs:290-303`). |
| **W4** | `edited()` dropped entire multi-char chunk containing any `\p{Cc}` | **Resolved** | `line-prompts.ts:13,18`: `key.text.replace(CONTROLS, '')` with `/\p{Cc}/gu`. Covered by `interactive-prompts.test.mjs:510-513`. |
| **S1** | Test file exceeded literal 200-line task constraint | **Resolved (owner decision)** | Settled: 200-line limit applies to source files only; test file stays whole (590L). All 4 source files pass (50, 70, 122, 176L). |
| **S2** | `confirm` lacked horizontal scroll on long input | **Resolved** | `line-prompts.ts:21-24,63`: shared `inputLine()` scrolls both `askText` and `confirm`. Covered by `interactive-prompts.test.mjs:583-590`. |
| **S3** | Misleading `selectMany` hint on empty/all-disabled list | **Resolved** | `list-prompts.ts:23,48,116`: shared `NOTHING_TO_CHOOSE` (`"Nothing to choose. Esc goes back."`). Covered by `interactive-prompts.test.mjs:478-485`. |
| **S4** | Missing tests for teardown `EIO`, wide/combining rendering, `setRawMode` | **Resolved** | Added 5 hang-up `EIO` tests (`interactive-prompts.test.mjs:131-156`), wide/combining `FakeScreen` cells (`interactive-test-helpers.mjs:26-27,62-68`), and prompt-level tests (`interactive-prompts.test.mjs:465-476,548-561`). Minor follow-up kept as S4 below. |

## Critical Issues

None. No frozen CLI command, flag, output format, exit code, or public export (`src/index.ts`) changed; no security vulnerability, injection path, or resource leak found.

## Warnings

None.

## Suggestions

1. **S1 — Guard synchronous `setRawMode` throws from custom injected inputs (`src/cli/interactive/menu-terminal.ts:104,125`)**
   - **Failure scenario:** Real Node `tty.ReadStream.prototype.setRawMode(boolean)` emits `'error'` on OS failure (never throws sync — verified against Node runtime), so production `process.stdin` is safe. However, if a custom `MenuTerminalOptions.input` mock or non-Node stream throws synchronously from `setRawMode(true)` or `setRawMode(wasRaw)`, `prompt()` rejects instead of returning `INTERRUPT` (listeners are still cleaned up by the inner `finally` at `menu-terminal.ts:124-131`).
   - **Fix (optional):** Wrap `input.setRawMode?.(...)` calls in `try/catch` that call `onEnd()` when a non-Node stream throws.

2. **S2 — Add a PTY regression test proving `quietTurns < 2` from an I/O `poll` callback (`src/cli/interactive/menu-terminal.ts:108-111`, `tests/cli/interactive-prompts.test.mjs:290-303`)**
   - **Failure scenario:** The existing PTY test (`interactive-prompts.test.mjs:290-303`) calls `confirm` after `setTimeout` (libuv `timers` phase, which runs before `poll`, so buffered PTY data arrives on turn 1). If someone later "simplifies" `quietTurns < 2` to `quietTurns < 1`, that test still passes, yet buffered keys typed while a Phase 2 command finishes on an I/O `poll` callback (e.g., `fs.readFile`) arrive on turn 2 (reproduced via `/usr/bin/script` PTY probe: `[{"turn":2,"data":"abc\n"}]`) and would leak into the next prompt.
   - **Fix (optional):** Keep `quietTurns < 2` and start the second PTY prompt after an I/O callback (e.g., `fs.readFile('/dev/null', ...)`) to lock in the 2-turn invariant.

3. **S3 — Grapheme-cluster Backspace for NFD combining marks and ZWJ emoji (`src/cli/interactive/line-prompts.ts:17`)**
   - **Failure scenario:** `[...line].slice(0, -1).join('')` removes one code point. On NFC text (e.g. Linux UTF-8 `Dự án`) and single-code-point emoji (`🚀`), Backspace removes the full character; on NFD text (`e\u0301`) or ZWJ emoji (`👨‍👩‍👧`), Backspace requires multiple presses and can transiently leave a trailing ZWJ (`\u200d`) until the next press.
   - **Fix (optional):** Export `visibleCharacters` from `terminal-text.ts` and slice by grapheme cluster if whole-cluster Backspace is preferred over POSIX per-code-point Backspace.

4. **S4 — Sync `FakeScreen` double-width and zero-width classes with `terminal-text.ts` (`tests/cli/interactive-test-helpers.mjs:26-27`)**
   - **Failure scenario:** Production `terminal-text.ts:3-4` treats `Hiragana`, `Katakana`, `Hangul`, and CJK/fullwidth ranges as double-width (and `\p{Me}`/`\p{Cf}` as zero-width), while `FakeScreen` (`interactive-test-helpers.mjs:26-27`) only lists `Han` and `Emoji_Presentation` (`\p{Mn}\u200d` for zero-width). A future regression in Hiragana/Katakana/Hangul truncation would not be caught by `FakeScreen` assertions.
   - **Fix (optional):** Align `FakeScreen`'s regexes with `terminal-text.ts:3-4` and add a Hiragana/Katakana/Hangul width assertion.

## Context Pack Points Judged

| Reported Point | Judgment | Reasoning & Evidence |
|---|---|---|
| **Implementer & Tester:** `setRawMode` emits `'error'` on dead terminal in Node; sync throw is untested and would reject `prompt` instead of returning `INTERRUPT`. | **Suggestion (S1)** | Confirmed Node's `tty.ReadStream.prototype.setRawMode` source emits `'error'` for OS failures on boolean modes (never throws sync), so real TTYs are covered by `menu-terminal.ts:101,130`. Only custom injected `input` mocks throwing synchronously at `menu-terminal.ts:104,125` would reject `prompt()` (listeners still clean up in `finally`). |
| **Implementer:** Two timing margins in `menu-terminal.ts` kept without tests proving necessity: (a) second quiet turn (`quietTurns < 2`) and (b) extra `setImmediate` turn in `writeAndSettle`. | **(a) Keep + Suggestion (S2); (b) Dismissed** | **(a)** Empirically proven necessary: a `/usr/bin/script` PTY probe resuming `stdin` inside an `fs.readFile` I/O `poll` callback received buffered PTY bytes on **turn 2** (`[{"turn":2,"data":"abc\n"}]`). Keep `quietTurns < 2` (`menu-terminal.ts:108`); optionally lock with an I/O-callback PTY test. **(b)** In Node `Writable`, write callbacks run before `'error'` emission (`['cb', 'error-event']`); keeping `setImmediate(resolve)` (`menu-terminal.ts:138`) costs 11 chars / <0.1 ms and defends against streams deferring `'error'` across ticks. |
| **Implementer:** Commitlint hook did not run because `.husky/commit-msg` is not executable. | **Dismissed (out of Phase 1 scope)** | `git ls-files --stage .husky/` confirms `100644` is pre-existing at base `96c0b66d`, untouched by Phase 1. Verified `git show -s --format="%B" d754d69535e4a1b159cfb9287b3dc046bca48182 \| npx --no-install commitlint` exits `0`. Fixing `.husky/commit-msg` mode is separate repo hygiene. |
| **Tester:** `confirm` has no test for a multi-character chunk holding a control character. | **Dismissed** | `confirm` (`line-prompts.ts:66`) delegates directly to shared `edited()` (`line-prompts.ts:16-19`), already tested for multi-character chunks with `\u001b`, `\t`, `\r\n` at `interactive-prompts.test.mjs:510-513`. Duplicating the helper test on `confirm` adds negligible defect sensitivity. |
| **Tester:** Backspace removes one code point, so base letter + combining mark takes two presses; untested. | **Suggestion (S3)** | Confirmed at `line-prompts.ts:17`. Affects NFD combining marks and ZWJ emoji (not NFC Linux UTF-8 or single-code-point emoji). Low impact; optional grapheme-cluster deletion via `terminal-text.ts`'s `Intl.Segmenter`. |
| **Tester:** `FakeScreen` omits Hiragana/Katakana/Hangul double-width; PTY tests skip without util-linux `script`. | **FakeScreen: Suggestion (S4); PTY skip: Dismissed** | `FakeScreen` (`interactive-test-helpers.mjs:27`) narrows double-width compared to production `terminal-text.ts:4` (low test-helper polish). PTY skip (`interactive-prompts.test.mjs:270-272`) is **dismissed**: `plan.md` scopes this plan to Linux (Windows is follow-up), `phase-02-menu-shell-and-entry.md:40` explicitly specifies `/usr/bin/script` with a skip reason, and all 4 PTY tests ran and passed on this host. |

## Positive Observations

- Disciplined fixes: every warning addressed at root cause without bloat (`+37` net source lines, keeping `menu-terminal.ts` at 176L and all 4 source files under 200L).
- `Intl.Segmenter` in `terminal-text.ts:7-8` cleanly solves both NFD combining marks and ZWJ emoji boundaries with zero dependencies and fast-path bypass when strings fit.
- Per-prompt `PassThrough` decoder (`menu-terminal.ts:89-93`) prevents partial escape sequences from leaking across prompts, verified with a 600ms lone-Esc test.
- Shared `inputLine()` (`line-prompts.ts:21-24`) and `NOTHING_TO_CHOOSE` (`list-prompts.ts:23`) keep the code DRY and consistent across prompts.

## Merge Risk Summary (`--assess-only`)

Full assessment saved at `plans/reports/merge-risk-261223-interactive-cli-phase-01-fix-1.md`.

**Merge risk: low**

- **Alignment:** ✅ good — Matches Phase 1 architecture, D5, and settled owner decisions (200-line limit for source files, pre-prompt keys ignored); all W1–W4 and S2–S4 resolved.
- **Impact:** ✅ small — Strictly additive 6-file change (`+1143/-0`); zero existing CLI, library, manifest, lock, or dependency files touched; `npm run release:check` exits 0.
- **Verification:** 👀 decent — `npm run build` (0), `node --test tests/cli/interactive-prompts.test.mjs` (48/48 pass, 0 skip, exit 0), `npm run release:check` (0), tester `npm run test:cli` (222 pass, 0 fail, 1 pre-existing Windows skip, exit 0); minor gaps remain for I/O-poll PTY drain test, PTY paste test, `FakeScreen` Hiragana/Katakana/Hangul parity, and Phase 8 full `npm test`.
- **Rollback cost:** ✅ low — Single additive commit (`d754d69535e4`) with zero external references; clean `git revert` with no state or migration impact.
- **Error detection:** ✅ good — Input `end`/`close`/`error`, output `error` via `writeAndSettle`, and `AbortSignal` cleanly interrupt and detach all listeners (`menu-terminal.ts:75-139`), while `run()` exceptions propagate after restore (`interactive-prompts.test.mjs:92-95`).

## Verification Evidence

| Check | Result | Notes |
|---|---|---|
| `git diff --stat 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb..d754d69535e4a1b159cfb9287b3dc046bca48182` | Exit 0 | 6 new files, +1143 / -0 lines |
| `npm run build` | Exit 0 | Clean strict TypeScript compile |
| `node --test tests/cli/interactive-prompts.test.mjs` | Exit 0 | 48/48 pass, 0 fail, 0 skip (includes 4 PTY tests) |
| `npm run release:check` | Exit 0 | Runtime closure valid |
| `npm run test:cli` (`plans/reports/tester-261223-interactive-cli-phase-01-fix-1.md`) | Exit 0 | 222 pass, 0 fail, 1 pre-existing Windows-only skip |
| `git show -s --format="%B" d754d69535e4a1b159cfb9287b3dc046bca48182 \| npx --no-install commitlint` | Exit 0 | Commit message valid |
| Read-only Node runtime probes | Exit 0 | Confirmed `tty.ReadStream.prototype.setRawMode` emits `'error'` (no sync throw on OS errors); confirmed PTY buffered input after `fs.readFile` I/O `poll` arrives on `turn 2`; confirmed `Writable` fires `cb` before `'error'` event |

## Recommended Actions

None required before proceeding to Phase 2. Optional low-priority follow-ups (S1–S4) may be folded in if convenient.

## Unresolved Questions

None.
