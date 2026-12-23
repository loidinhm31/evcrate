# Tester report: VS Code settings test vs real evcrate state folder

**Operation:** `run` (evc-cmd-test, code-validation procedure). Read-only validation; no source, test, config or doc edits.
**Base:** 3b09fcb8ce5738c59e4b5ee7e2f3895201c67842. **Head under test:** 2ef3c64057a54762b7841a00899181af8eddb9cb (feat/interactive-cli).
**Diff under test:** `tests/cli/vscode-settings-registration.test.mjs` only, 6 insertions, 1 deletion (import line gains `after`; adds a module-level `mkdtempSync` state home, sets `EVCRATE_STATE_HOME`, and an `after()` cleanup). No assertion, test or expected value changed.
**Environment:** Node v26.13.1. Temp folder `/var/tmp/evc-tester-vMu9ip` (created with mktemp; TMPDIR per run in `single-tmp/` and `cli-tmp/`; deleted at end).
**Loaded:** `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. The command file `~/.claude/commands/evc-cmd-test.md` was read. The checkout has no `.claude/skills/test/`, so the installed copy was used.

## Checklist

- [x] **Commands run on head SHA, with results**
  - `npm run build:all`: exit 0 (compile step; log kept in temp folder, deleted).
  - `TMPDIR=<tmp>/single-tmp node --test tests/cli/vscode-settings-registration.test.mjs`: exit 0. tests 8, pass 8, fail 0, skipped 0. The 8 tests: parse flags; duplicate/conflict rejection; non-publish rejection; target-not-selected rejection; non-interactive skip default; explicit register with `--json` (no prompt); interactive confirm; interactive decline.
  - `TMPDIR=<tmp>/cli-tmp npm run test:cli` (run in parallel with the single file): exit 0. tests 261, pass 260, fail 0, skipped 1, todo 0. Skipped test: "Windows native context and reparse contract suite" (`tests/context/windows-paths.test.mjs`, marked `# Windows-only suite`). No other skips.
  - No failures in either run, so no retry was needed. Both runs were parallel; no load-related failure was seen.
- [x] **No new or changed file in the real state folder from these runs**
  - `~/.local/state/evcrate` listed (path, size, mtime) and sha256-hashed before and after both runs: 169 entries before, 169 after, listing diff empty, hash diff 0 lines.
  - Read-only: nothing written by me. No `release-marker.json` exists under the state folder, so no `destination_root` tie-in was possible; no new entries appeared, so none needed attribution.
- [x] **No test or assertion dropped or weakened**: `git diff` shows only the one import line removed (replaced with `after, test`). All 8 test bodies unchanged.
- [x] **Temp state folder removed; setting cannot reach other files**
  - The test's `evcrate-cli-settings-state-*` folder: zero left under the temp folder after the run (the `after()` hook removed it).
  - Isolation: `node --test` runs each file in its own child process, and `process.env` is set only in that process. Node v26 uses process isolation per file by default. I did not separately run a check that another file's state path is unaffected; the claim rests on Node's per-file process behavior plus the empty real-folder diff for the full `test:cli` set.
  - Temp folder deletion: done at the end (see disposition).
- [x] **Failures quoted, none repaired**: no failures to quote. Nothing was repaired.
- [x] **Tracked files unchanged**: `git status --porcelain` empty before and after; `git diff --stat 2ef3c640` empty. Only this report file is new.

## Disposition

- Single-file run: PASS (8/8).
- `npm run test:cli`: PASS (260 pass, 0 fail, 1 skipped, named above).
- Real state folder: unchanged by my runs (listing and hashes identical).

## Not checked / limits

- I did not reproduce the pre-fix behavior (running the old test would write into the real state folder, which is read-only for me), so the fix's effect is shown only by the unchanged real-folder snapshot, not by a before/after contrast.
- Other sessions may run the same tests from other checkouts; the snapshot shows no concurrent change during my window.
- The Windows-only suite was skipped; Windows behavior is unverified.

## Unresolved questions

- None for this scope. The implementer's claim that no other `test:cli` file writes to the real folder is consistent with this run (no change observed), but it was not verified per file.
