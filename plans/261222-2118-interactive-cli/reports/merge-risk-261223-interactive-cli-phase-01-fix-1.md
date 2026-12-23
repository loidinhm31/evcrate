# Merge risk: interactive CLI — phase 01 fix 1 (terminal and prompt kit)

## Diff scope

- **Scope:** Working tree against explicit verified base `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb` (`git merge-base` = `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb`), source `HEAD` = `d754d69535e4a1b159cfb9287b3dc046bca48182` (`feat/interactive-cli`).
- **Tracked diff (`git diff --no-ext-diff --no-textconv --stat 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb --`):** 6 new files, +1143 / -0 lines (`src/cli/interactive/{line-prompts,list-prompts,menu-terminal,terminal-text}.ts`, `tests/cli/interactive-{prompts.test,test-helpers}.mjs`). Zero existing files modified or deleted.
- **Untracked files inspected:** `plans/reports/tester-261223-interactive-cli-phase-01-fix-1.md` (independent test report on `d754d69535e4`, context only).
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-01-terminal-and-prompt-kit.md`, plus settled owner decisions (pre-prompt keys ignored; 200-line limit applies to source files only).
- **Evidence gap:** Full `npm test` is deferred to Phase 8 per plan; Windows/macOS terminal runs are outside this Linux-scoped plan (Windows is follow-up work in `plan.md`).

## Visual

```text
src/cli/interactive/ (new, 418L across 4 files, unreferenced until Phase 2)
├── menu-terminal.ts   (176L)  raw mode, 2 quiet-turn drain, per-prompt PassThrough decoder, writeAndSettle teardown, runPrompt()
├── terminal-text.ts    (50L)  printable(), textWidth(), Intl.Segmenter truncateEnd()/truncateStart()
├── list-prompts.ts    (122L)  ListState, shared empty-list hint, selectOne(), selectMany()
└── line-prompts.ts     (70L)  edited() (\p{Cc} strip), shared inputLine() scroll, askText(), confirm()
tests/cli/
├── interactive-test-helpers.mjs (135L)  FakeScreen (wide/combining cells), fake terminal/TTY with hangUp()
└── interactive-prompts.test.mjs (590L)  48 tests (unit, fake TTY, hang-up EIO, child exit, 4 PTY tests)
```

```mermaid
flowchart LR
  P["selectOne / selectMany / askText / confirm"] --> RP["runPrompt()"]
  RP --> TT["printable() + Intl.Segmenter truncate*()"]
  RP --> MT["createMenuTerminal().prompt()"]
  MT --> DR["stdin raw + resume -> drop data for 2 quiet turns"]
  DR --> DEC["per-prompt PassThrough + emitKeypressEvents"]
  DEC --> FIN["finally: off(data) + pause + setRawMode(wasRaw)"]
  FIN --> WS["inner finally: writeAndSettle(reset) + off(error/end/close)"]
  WS --> RET["lost() ? INTERRUPT : outcome"]
```

## Card

**Merge risk: low**

**Alignment:** ✅ good
- Matches `plans/261222-2118-interactive-cli/plan.md` (D5: Node built-ins only) and `phase-01-terminal-and-prompt-kit.md` (`Modify: none`, `Delete: none`, no Phase 2 wiring).
- All four source files are under 200 lines (`menu-terminal.ts` 176L, `list-prompts.ts` 122L, `line-prompts.ts` 70L, `terminal-text.ts` 50L) per settled owner decision; pre-prompt keys are ignored (`menu-terminal.ts:95-115`), and all prior review findings W1–W4 and S2–S4 are resolved.

**Impact:** ✅ small
- Strictly additive 6-file change (`+1143/-0`); zero existing CLI commands, flags, exit codes, manifests, locks, configs, or `src/index.ts` exports touched.
- Zero production dependencies added (`package.json` unchanged); `npm run release:check` exits 0; compiled modules remain unreferenced until Phase 2 wires `src/cli/evcrate.ts`.

**Verification:** 👀 decent
- Directly verified: `npm run build` (exit 0), `node --test tests/cli/interactive-prompts.test.mjs` (exit 0, 48/48 pass, 0 fail, 0 skip, including 4 `/usr/bin/script` PTY tests, 5 hang-up `EIO` tests, and child self-exit test), `npm run release:check` (exit 0), and tester report `plans/reports/tester-261223-interactive-cli-phase-01-fix-1.md` (`npm run test:cli` exit 0, 222 pass / 0 fail / 1 pre-existing Windows-only skip).
- Remaining gaps: no PTY test opening a prompt from an I/O `poll` callback to lock in `quietTurns < 2` (`src/cli/interactive/menu-terminal.ts:108`, verified separately via ad-hoc PTY probe), no PTY paste test, `FakeScreen` omits Hiragana/Katakana/Hangul double-width classes (`tests/cli/interactive-test-helpers.mjs:27`), and full `npm test` / non-Linux terminals are deferred outside Phase 1.

**Rollback cost:** ✅ low
- Two-way door: single additive commit (`d754d69535e4`) with zero references from existing code; `git revert d754d69535e4` cleanly removes all 6 files with zero state, manifest, or migration impact.

**Error detection:** ✅ good
- `input` `end`/`close`/`error`, `output` `'error'`, and `AbortSignal` cleanly interrupt prompts, flush teardown via `writeAndSettle`, and detach all listeners in `finally` (`src/cli/interactive/menu-terminal.ts:75-76,101-103,120-139`), while `run()` exceptions propagate after terminal restore (`tests/cli/interactive-prompts.test.mjs:92-95`).
- Verified Node's `tty.ReadStream.prototype.setRawMode(boolean)` emits `'error'` rather than throwing synchronously on OS failure; `runPrompt` sanitizes every rendered line (`menu-terminal.ts:157`) and `edited()` strips `\p{Cc}` without dropping surrounding characters (`src/cli/interactive/line-prompts.ts:18`).

## Evidence

| Claim | Evidence |
|---|---|
| Diff scope & zero existing-file edits | `git diff --no-ext-diff --no-textconv --stat 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb --` (6 new files, +1143/-0); `HEAD` = `d754d69535e4a1b159cfb9287b3dc046bca48182` |
| Source line counts under 200 | `wc -l src/cli/interactive/*.ts` (`line-prompts.ts` 70, `list-prompts.ts` 122, `menu-terminal.ts` 176, `terminal-text.ts` 50) |
| Build & prompt tests | `npm run build` (exit 0); `node --test tests/cli/interactive-prompts.test.mjs` (exit 0, 48/48 pass, 0 skip) |
| Runtime closure & CLI suite | `npm run release:check` (exit 0); `plans/reports/tester-261223-interactive-cli-phase-01-fix-1.md` (`npm run test:cli` exit 0, 222 pass / 0 fail / 1 Windows skip) |
| Hang-up `EIO` & teardown safety | `src/cli/interactive/menu-terminal.ts:101-104,120-139`; `tests/cli/interactive-prompts.test.mjs:131-156`; Node `tty.ReadStream.prototype.setRawMode` emits `'error'` on OS failure |
| Pre-prompt key drain (`quietTurns < 2`) | `src/cli/interactive/menu-terminal.ts:88-115`; `tests/cli/interactive-prompts.test.mjs:159-180,290-303`; PTY probe after `fs.readFile` confirmed buffered bytes arrive on turn 2 |
| Grapheme-safe truncation & control stripping | `src/cli/interactive/terminal-text.ts:7-8,27-49`; `src/cli/interactive/line-prompts.ts:13,18,21-24,63`; `tests/cli/interactive-prompts.test.mjs:46-53,510-513,548-561,583-590` |
| Commitlint validity | `git show -s --format="%B" d754d69535e4a1b159cfb9287b3dc046bca48182 \| npx --no-install commitlint` (exit 0) |
| Code review findings | `plans/reports/evc-code-reviewer-261223-interactive-cli-phase-01-fix-1.md` (9/10; 0 Critical, 0 Warnings, 4 Suggestions) |

Mode: `--assess-only` (no mitigations proposed or applied).

## Unresolved questions

None.
