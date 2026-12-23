# Tester report: interactive CLI phase 01 (terminal and prompt kit)

## 1. Request and authority

- Operation: `run` (code-validation). Scope: phase 01 acceptance items and success criteria.
- Head SHA under test: d26a3aff558bd4ca5e68aeebdaeab736d2083e8e (feat/interactive-cli). Base 96c0b66d.
- Working tree: clean before and after the run (`git status --porcelain` empty).
- Procedure loaded: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. The worktree has no `.claude/skills/test` folder; the installed copy was used.
- Authority: validation only. No test, source, config or plan edits. No commits, pushes or workers.
- Env: Linux, Node from the project toolchain; `/usr/bin/script` (util-linux) present, so the pseudo-terminal tests executed.

## 2. Execution

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `npm run build` | 0 | Build completed, no errors. Log: `/tmp/claude-1000/evc-build.log` |
| 2 | `node --test tests/cli/interactive-prompts.test.mjs` | 0 | tests 37, pass 37, fail 0, skipped 0, todo 0. Log in scratchpad: `prompts.log` |
| 3 | `npm run test:cli` | 0 | tests 212, pass 211, fail 0, skipped 1, duration about 36 s. Log in scratchpad: `testcli.log` |
| 4 | `git status --porcelain` | 0 | empty (no tracked or untracked changes) |

Skipped tests: `test:cli` has one skip, "Windows native context and reparse contract suite" (`# Windows-only suite`). It is pre-existing and outside phase 01. The prompt file has no skips. The pseudo-terminal tests ran here and did not skip.

First failure: none. No retries were needed.

Tool note: the local hook denied one Bash command that named the build folder. I did not work around it; `npm run build` ran through the npm script and passed. One earlier command failed on a bad redirect path before npm ran; it had no effect.

## 3. Acceptance mapping

Task `menu-terminal-and-text`:

- [x] Raw mode, cursor and autowrap restored after success, error, abort, end of input. Tests: "held during a prompt and restored after an answer", "restored after an error", "restored after an abort", "restored after end of input", "failing input stream interrupts". `assertReleased` checks `rawModes [true,false]`, cursor shown, autowrap on. Pty tests check the escape sequences and `stty` after exit. PASS.
- [x] No keypress listener remains; stdin paused. `assertReleased` checks `keypress` listener count 0, paused or destroyed, and abort listeners removed. PASS.
- [x] Child process exits by itself within 2 s, no `process.exit`. Test "a process that showed one prompt exits by itself" (26 ms, pipe stdin, still open). Pty tests for answer, Ctrl-C and Esc, each with `code=0`, `icanon`/`echo` restored. The child script never calls `process.exit`. PASS.
- [x] Control and bidi characters never reach the terminal from displayed values. "printable replaces control, bidirectional and line-separator characters" covers U+061C, U+200E/F, U+2028–202E, U+2066–2069, C0, DEL and C1. "displayed values cannot send escape sequences" covers labels, messages, defaults and the validator. PASS.

Task `menu-list-prompts`:

- [x] Arrows, Space, a, Enter, Esc, Ctrl-D, Ctrl-C behave as listed. "selectOne moves with the arrow keys", "selectMany toggles with Space", "a ticks every enabled row", and the `everyPrompt` loop for Esc, Ctrl-D, Ctrl-C and closed input. PASS.
- [x] 50-row list on a 10-row terminal. "a 50-row list scrolls on a 10-row terminal" (both selectOne and selectMany, frame kept at 9 lines). PASS.
- [x] Enter with nothing selected shows hint and stays open. "selectMany with nothing selected shows a hint". PASS.
- Also covered: disabled rows never returned (selectOne and selectMany), long rows cut to width.

Task `menu-line-prompts`:

- [x] Enter on confirm returns No. "confirm returns Yes only for y or yes" (empty input gives false). PASS.
- [x] Rejected value shows validator message and keeps prompt open. "askText shows the validator message, keeps the text and asks again". PASS.
- [x] Backspace and pasted text work. Backspace is covered ("askText returns typed text, with Backspace removing whole characters"). Pasted text is covered only as one key per character. GAP: a single multi-character key (true paste chunk) is not tested. See section 5.
- [x] 200-character path in 40 columns shows cursor end and returns complete. "askText shows the end of a 200-character path in 40 columns". The test checks `column < 40` and the full value. PASS, ASCII only (see gaps).
- [x] Ctrl-D back on empty line, nothing on filled line. Test "Ctrl-D does nothing on a filled line and goes back once it is empty". PASS.

Success criteria: build passes (exit 0); prompt tests cover every key, scrolling, disabled rows, abort, terminal restore and process exit. Met with the gaps below.

## 4. Constraint check (from the task blocks)

- Node built-ins only: PASS (imports are `node:*` plus local dist).
- Importing a module does not touch stdin: PASS (test "importing the prompt modules leaves stdin alone").
- Each file under 200 lines (task 1 constraint; task 2/3 "keep the file under 200 lines"):
  - `src/cli/interactive/menu-terminal.ts` 145, `terminal-text.ts` 47, `list-prompts.ts` 121, `line-prompts.ts` 68: PASS.
  - `tests/cli/interactive-test-helpers.mjs` 111: PASS.
  - `tests/cli/interactive-prompts.test.mjs` 442: FAIL against the literal task 1 constraint "Each file under 200 lines", since that file is listed in its `allowed_files`. Not repaired (out of scope). Needs a decision: split the test file or accept the exception.

## 5. Gaps and observations (not exercised, or only partly)

1. Wide characters: `FakeScreen` counts every code point as one column and does not model double-width glyphs. The "wide characters misalign rows" risk (phase 01 risk list) is not exercised against real width. `terminal-text.ts` width is an estimate.
2. Pasted multi-character key: `edited()` accepts a multi-character `text` key, but no test sends one. Unexercised.
3. Keypresses that arrive between prompts (stdin paused) are not tested. Unexercised hypothesis.
4. Pty tests need `/usr/bin/script` from util-linux. They are skipped with a reason elsewhere (e.g. macOS, Windows). Not run on those platforms here.
5. No Windows or macOS run; terminal behaviour verified only on Linux.

Checks not run: none of the required commands were skipped. Only the gaps above are untested.

## 6. Changes

- Product code, tests, config, plans, docs: none changed by the tester.
- Artifacts: this report. Logs in the scratchpad (`prompts.log`, `testcli.log`) and `/tmp/claude-1000/evc-build.log`.
- Cleanup: nothing created in the worktree except the build output, which is git-ignored.

## 7. Disposition

- Verification commands: build PASS (exit 0); prompt file PASS (37/37, exit 0); `test:cli` PASS (211 pass, 0 fail, 1 pre-existing Windows-only skip, exit 0); `git status` clean.
- Acceptance items: all 11 mapped to passing tests. Two partial items noted in section 5 (paste chunk, wide-width rendering).
- Constraint miss: test file length (442 lines vs 200).
- Overall: PASS for the verified scope, with one constraint FAIL (test file length) and listed coverage gaps. No full-suite claim beyond `test:cli`; `npm test` was not run.

## Unresolved questions

1. Should `tests/cli/interactive-prompts.test.mjs` be split to meet the 200-line constraint, or is the constraint meant for source files only?
2. Is a wide-character (CJK/emoji) rendering test needed for phase 01, or is it deferred to a real terminal check?
3. Should a multi-character paste-chunk test be added to phase 01?
