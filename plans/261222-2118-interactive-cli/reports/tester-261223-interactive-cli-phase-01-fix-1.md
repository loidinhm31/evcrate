# Tester report: interactive CLI phase 01 fix 1

## 1. Request and authority

- Operation: `run` (validation only), scope: phase 01 acceptance items and in-scope review findings W1, W2, W3, W4, S2, S3, S4.
- Head under test: `d754d69535e4a1b159cfb9287b3dc046bca48182` (`feat/interactive-cli`), base `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb`.
- Review report read: `/home/loidinh/WS/evcrate/plans/261222-2118-interactive-cli/reports/evc-code-reviewer-261222-interactive-cli-phase-01.md`. It reviewed SHA `d26a3aff`, an earlier state (review: 37 tests, test file 442 lines). Findings were mapped against the current code (48 tests, test file 590 lines).
- Procedure loaded: `/home/loidinh/.claude/skills/test/references/test-principles.md` and `code-validation.md`. The command file `/home/loidinh/.claude/commands/evc-cmd-test.md` was read.
- Allowed changes: none. No product, test, config, plan or doc edits. No commit, no push.
- Environment: Linux, Node via npm scripts, `/usr/bin/script` from util-linux present (PTY tests ran, none skipped).

## 2. Risk map and selection

Seven-question gate applied at the level of prompt kit behaviour: terminal restore on every exit path, key handling per prompt, inter-prompt type-ahead, display sanitising, width handling, process exit. Lowest reliable layer: fake TTY streams for lifecycle, fake screen for rendering, real child process and `/usr/bin/script` PTY for process exit and raw-mode restore.

Required checks (from the Result Contract):
- `npm run build`
- `node --test tests/cli/interactive-prompts.test.mjs`
- `npm run test:cli`
- `git status --porcelain`

No project coverage threshold was read for this change. No coverage was measured. Not run: `npm run release:check` (not in this contract), macOS, Windows, and a real interactive human terminal.

## 3. Execution

| Check | Command | Exit | Result |
|---|---|---|---|
| Build | `npm run build` | 0 | Clean strict TypeScript compile. |
| Prompt tests | `node --test tests/cli/interactive-prompts.test.mjs` | 0 | tests 48, pass 48, fail 0, skipped 0, cancelled 0. |
| CLI suite | `npm run test:cli` | 0 | tests 223, pass 222, fail 0, skipped 1, cancelled 0. |
| Tracked tree | `git status --porcelain` | 0 | Empty before this report was written. |

Skipped tests:
- `test:cli`: `Windows native context and reparse contract suite` (`# Windows-only suite`). Pre-existing, not part of this change.
- Prompt tests: none skipped. The 4 PTY tests (`in a pseudo-terminal ...`) ran on this Linux host with util-linux `script`. They would silently skip (not fail) on hosts without util-linux `script`, such as macOS.

Retries and first failure: none. Every run passed on the first attempt.

Hook note: one Bash command was denied by the local pre-tool hook because its text named the build-output folder. I did not work around it. The test script was then rerun on its own and passed.

## 4. Phase 01 acceptance items mapped to tests

Test names refer to `tests/cli/interactive-prompts.test.mjs`.

Task `menu-terminal-and-text`:
- Raw mode, cursor and autowrap restored after success, error, abort, end of input: L74 (answer), L92 (error), L98 (abort), L113 (end of input). `assertReleased` checks `rawModes` is `[true, false]`, cursor shown, autowrap on. **Covered.**
- No keypress or data listener left, stdin paused: `assertLetGo` (L66), used on every exit path. The `keypress` listener sits on a per-prompt decoder stream, which is not asserted directly. **Covered.**
- Child process exits by itself within 2 s, no `process.exit`: L260, with stdin held open; elapsed is measured from the last write to close. PTY variants at L276-288. **Covered.**
- Control and bidirectional characters never reach the terminal from displayed values: L27 (`printable`), L341 (all prompts, bidi and line separators checked on screen and raw output). **Covered.**

Task `menu-list-prompts`:
- Arrow keys, Space, a, Enter, Esc, Ctrl-D, Ctrl-C as listed: L368 (arrows, both ends), L401 (Space), L414 (a), L330 (Esc, Ctrl-D, Ctrl-C, closed input, frame cleared, for all four prompts). **Covered.**
- 50-row list on a 10-row terminal: L438, both `selectOne` and `selectMany`. **Covered.**
- Enter with nothing selected shows a hint and stays open: L431. **Covered.**
- Disabled rows never returned, reason shown: L378, L423, L387. **Covered.**

Task `menu-line-prompts`:
- Enter on confirm returns No: L571 (empty line gives false). **Covered.**
- Rejected value shows the validator message and keeps the prompt open: L523. **Covered.**
- Backspace and pasted text work: L489 (Backspace), L510 (multi-character key with ESC, tab, CR LF), L200 (real key bytes through the real menu terminal with a multi-character chunk). **Partly covered.** No PTY paste test; the paste is simulated through key objects and one multi-byte write.
- 200-character path in 40 columns: cursor end shown while typing and whole value returned: L536. **Covered.**
- Ctrl-D back on empty line, nothing on filled line: L564. **Covered.**

Phase success criterion "tests cover every key, scrolling, disabled rows, abort, terminal restore and process exit": met on Linux with util-linux `script`.

## 5. In-scope review findings mapped to tests

- **W1, teardown EIO and unguarded writes or mode changes.** Covered for the reported failure modes: L133 (hang-up on the next redraw, on the answer, on end of input, and on destroy), L152 (terminal gone before the prompt opens). Each asserts `INTERRUPT`, no listeners left, and a later prompt that still returns. An unhandled `error` event would fail these tests as uncaught. **Gap:** a synchronous throw from `setRawMode` (on `wasRaw` restore or on `setRawMode(true)`). The fake emits `error` instead of throwing, so this path is untested. By reading `menu-terminal.ts`, a sync throw from the restore rethrows out of `prompt` instead of returning `INTERRUPT`. Not exercised here.
- **W2, `truncateStart` orphaning a combining mark.** Covered: L47 (`'…fg'` and `'…e\u0301fg'` for decomposed input). By reading, the pre-fix code-point logic would keep a lone `\u0301` after the `…`, so these assertions reject it. Prompt level: L548 (NFD text in 12 columns).
- **W3, keys typed between prompts bleed into the next prompt.** Covered in process: L159 (in-process, keys before the question shows are dropped), L290 (real PTY: keys typed while a command runs do not reach the next confirm; the expected `answers=true,false` distinguishes a leak). **Gap:** the two timing margins the implementer added are not proven necessary by any test: the second quiet event-loop turn before the question shows (`menu-terminal.ts`, `quietTurns < 2`), and the extra `setImmediate` turn before the output `error` listener is removed (`writeAndSettle`). No mutation was run (no authority to edit product code).
- **W4, `edited()` dropping a whole multi-character chunk that holds a control character.** Covered for `askText`: L510. `confirm` uses the same `edited()` but has no test of a multi-character control-bearing chunk.
- **S1, 200-line limit on the test file.** Owner decision: not a failure. Source files: `menu-terminal.ts` 176, `list-prompts.ts` 122, `line-prompts.ts` 70, `terminal-text.ts` 50 (all under 200). Helper 135. Test file 590.
- **S2, `confirm` horizontal scroll.** Covered: L583.
- **S3, misleading `selectMany` hint on empty or all-disabled list.** Covered: L478 (both cases show `Nothing to choose. Esc goes back.`).
- **S4, missing tests for teardown EIO, wide and combining rendering, and `setRawMode(false)` throwing.** Partly covered. EIO on teardown: L133. Wide and combining rendering in prompts: L465 and L548. **Gaps:** `setRawMode` throwing (see W1). The fake screen treats only Han and Emoji_Presentation as double width (`tests/cli/interactive-test-helpers.mjs:27`), so Hiragana, Katakana and Hangul widths are not exercised.

Observation, not a finding under the fix scope: `edited()` backspace removes one code point (`[...line].slice(0, -1)`). The test name "Backspace removing whole characters" (L489) covers only a single-code-point emoji. A base letter plus combining mark is not tested.

## 6. Changes and artifacts

- Tracked file edits: none. `git status --porcelain` is empty.
- Output files: `npm run build` and the test runs write only ignored build output and temporary files in the scratchpad.
- Cleanup: none needed. One temporary file written outside the worktree was removed.

## 7. Disposition

- Commands: all four required checks pass on the head SHA. `test:cli` has one pre-existing Windows-only skip.
- Phase acceptance items: all mapped and covered. One is partly covered (paste through a real PTY is not tested).
- In-scope review findings: W2, W3 (behavioural), W4 (for `askText`), S2, S3 are covered. W1 is covered for write and input failures, with a gap for synchronous `setRawMode` throws. S4 is partial. The two W3 timing margins are unproven by tests.
- Overall: commands PASS; review coverage PARTIAL, with the gaps above.

## Unresolved questions

1. Should a test be added for a synchronous `setRawMode` throw (W1), and should the fake TTY be changed to throw as well as emit? This needs `create` authority.
2. Are the two timing margins (quiet turn count and the extra turn before the error listener is removed) meant to stay? If yes, a mutation check or a targeted test would prove them.
3. Should the PTY tests also run on macOS (BSD `script`) and Windows? They skip on hosts without util-linux `script`.
4. Should `confirm` get a control-character paste test, and should Backspace remove whole grapheme clusters?
