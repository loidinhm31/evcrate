# Merge risk: interactive CLI — phase 01 (terminal and prompt kit)

## Diff scope

- **Scope:** Working tree against explicit verified base `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb` (`git merge-base` = `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb`), source `HEAD` = `d26a3aff558bd4ca5e68aeebdaeab736d2083e8e` (`feat/interactive-cli`).
- **Tracked diff (`git diff --no-ext-diff --no-textconv --stat 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb --`):** 6 new files, +934 / -0 lines (`src/cli/interactive/{line-prompts,list-prompts,menu-terminal,terminal-text}.ts`, `tests/cli/interactive-{prompts.test,test-helpers}.mjs`). Zero existing files modified.
- **Untracked files inspected:** `plans/reports/tester-261222-2331-interactive-cli-phase-01.md` (independent test report, context only).
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-01-terminal-and-prompt-kit.md`.
- **Evidence gap:** Local pre-tool hook blocked one ad-hoc `node -e` probe naming the build-output directory (not worked around); full `npm test` suite and Windows/macOS terminal runs are not part of Phase 1.

## Visual

```text
src/cli/interactive/ (new, unreferenced until Phase 2)
├── menu-terminal.ts   (145L)  raw mode, cursor/autowrap, pause/resume, runPrompt()
├── terminal-text.ts    (47L)  printable(), textWidth(), truncateEnd(), truncateStart()
├── list-prompts.ts    (121L)  ListState, selectOne(), selectMany()
└── line-prompts.ts     (68L)  edited(), askText(), confirm()
tests/cli/
├── interactive-test-helpers.mjs (111L)  FakeScreen, fake terminal/TTY
└── interactive-prompts.test.mjs (442L)  37 tests (unit, fake TTY, child exit, PTY)
```

```mermaid
flowchart LR
  P["selectOne / selectMany / askText / confirm"] --> RP["runPrompt()"]
  RP --> TT["printable() + truncate*()"]
  RP --> MT["createMenuTerminal().prompt()"]
  MT --> ACQ["stdin raw + stderr ?25l/?7l + resume()"]
  MT --> FIN["finally: pause() + setRawMode(wasRaw) + ?7h/?25h"]
  FIN -. "unguarded EIO / sync throw" .-> ERR["Unhandled stderr error"]
  TT -. "NFD combining mark" .-> NFD["'…' + orphan mark"]
```

## Card

**Merge risk: medium**

**Alignment:** 👀 decent
- Matches `plans/261222-2118-interactive-cli/plan.md` (D5: Node built-ins only) and `phase-01-terminal-and-prompt-kit.md` scope (`Modify: none`, `Delete: none`, no Phase 2 wiring).
- `tests/cli/interactive-prompts.test.mjs` is 442 lines vs Task 1's literal `"Each file under 200 lines"` constraint (`phase-01-terminal-and-prompt-kit.md:59`), and `truncateStart` has an NFD combining-mark edge bug (`src/cli/interactive/terminal-text.ts:45`).

**Impact:** ✅ small
- Strictly additive 6-file change (`+934/-0`); zero existing CLI commands, flags, exit codes, manifests, locks, or `src/index.ts` exports touched.
- Zero production dependencies added; `npm run release:check` exits 0; compiled modules remain unreachable from `evcrate` until Phase 2 wires `src/cli/evcrate.ts`.

**Verification:** 👀 decent
- `npm run build` (exit 0), `node --test tests/cli/interactive-prompts.test.mjs` (exit 0, 37/37 pass including 3 `/usr/bin/script` PTY tests and child self-exit test), `npm run release:check` (exit 0), and tester `npm run test:cli` (exit 0, 211 pass / 0 fail / 1 pre-existing Windows skip; `plans/reports/tester-261222-2331-interactive-cli-phase-01.md`).
- Untested gaps: `stderr` `EIO` / `setRawMode(false)` failure during teardown (`src/cli/interactive/menu-terminal.ts:104-106`), keys typed while `stdin` is paused between prompts, prompt-level wide/combining-mark rendering, Windows/macOS terminals, and full `npm test` (deferred to Phase 8).

**Rollback cost:** ✅ low
- Two-way door: single additive commit (`d26a3aff558b`) with no references from existing code; `git revert d26a3aff558b` cleanly removes all 6 files with zero state, manifest, or migration impact.

**Error detection:** 👀 decent
- `input` `end`/`close`/`error` and `AbortSignal` terminate prompts cleanly as `INTERRUPT` (`src/cli/interactive/menu-terminal.ts:54,70,77,91`), and `runPrompt` sanitizes every displayed line (`menu-terminal.ts:131`).
- `output.write` (`process.stderr`) has no `'error'` listener or `try/catch` (`menu-terminal.ts:62,106,141`) and `input.setRawMode(wasRaw)` has no `catch` (`menu-terminal.ts:104`), risking unhandled `EIO` crashes or skipped listener cleanup on hung-up TTYs; `edited()` silently drops multi-character `key.text` containing any `\p{Cc}` (`src/cli/interactive/line-prompts.ts:19`).

## Evidence

| Claim | Evidence |
|---|---|
| Diff scope & zero existing-file edits | `git diff --no-ext-diff --no-textconv --stat 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb --` (6 new files, +934/-0); `HEAD` = `d26a3aff558bd4ca5e68aeebdaeab736d2083e8e` |
| Build & prompt tests | `npm run build` (exit 0); `node --test tests/cli/interactive-prompts.test.mjs` (exit 0, 37/37 pass) |
| Runtime closure & CLI suite | `npm run release:check` (exit 0); `plans/reports/tester-261222-2331-interactive-cli-phase-01.md` (`npm run test:cli` exit 0, 211 pass / 0 fail / 1 skip) |
| Line-count constraint miss | `wc -l tests/cli/interactive-prompts.test.mjs` (442 lines) vs `phase-01-terminal-and-prompt-kit.md:59`; `src/cli/interactive/*.ts` are 47, 68, 121, 145 lines |
| Teardown `EIO` / `setRawMode` gap | `src/cli/interactive/menu-terminal.ts:62,92-110,141` (no `output` `'error'` listener or teardown `try/catch`) |
| NFD combining-mark truncation bug | `src/cli/interactive/terminal-text.ts:23-31,41-46`; reproduced with Node (`truncateStart('abce\u0301fg', 3)` -> `U+2026 U+0301 U+0066 U+0067`) |
| Inter-prompt buffered keys | `src/cli/interactive/menu-terminal.ts:89-102`; reproduced with Node `emitKeypressEvents` + `PassThrough` (`pause()` -> write -> `resume()` delivers buffered key to next prompt) |
| Code review findings | `plans/reports/evc-code-reviewer-261222-interactive-cli-phase-01.md` (0 Critical, 4 Warnings, 4 Suggestions) |

Mode: `--assess-only` (no mitigations proposed or applied).

## Unresolved questions

1. Should keys typed while `stdin` is paused between prompts be preserved as type-ahead or discarded before opening the next prompt?
2. Is the 200-line constraint intended for `src/` files only, or should `tests/cli/interactive-prompts.test.mjs` be split?
3. Should the `stderr` `EIO` teardown guard and `truncateStart` NFD fix land before Phase 2 or in a follow-up patch?
