# Tester report: publish recovery, phase 6 (texts and docs)

- Task: `task_2c26f3cab0ed`, dispatch `ctx_142859c12ab4`
- Branch: `feat/publish-recovery`, base `029fe6d5f7428d6a633cacf22dc8cab449c02187`, head `f2cfd7798b13aa0db94e945a0e0ee7a0d1702306` (HEAD matches)
- Mode: read-only. No product, test, config, kit, plan or doc edits. No commits. No publish or recover against real home or this repo. No bot install. `npm run test:publication` not run.

## Verdict

**Not accepted as is.** Code and tests match the owner decisions. One doc claim is wrong: the guide's refusal table does not match what a damaged `release-marker.json` produces.

## Checklist

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | Build | Pass | `npm run build` exit 0 (`/var/tmp/evc-tester-o6Yl5d/build.log`) |
| 2 | CLI tests | Pass | `npm run test:cli`: 346 run, 345 pass, 0 fail, 1 skipped (Windows-only suite). Changed menu tests pass: "Recover asks first, for the home and for the project", "an interrupted publish leads to Recover, which has its own question" |
| 3 | Primitives | Pass | `npm run test:primitives`: 42 pass, 0 fail, 0 skipped. Includes empty-lock 60 s test |
| 4 | Kill suites | Pass | person 553/0/0; stuck 109/0/0; home 93/0/0; publication-recovery 33/0/0 (pass/fail/skip) |
| 5 | Menu text | Pass | `src/cli/interactive/recover-flow.ts:53-57` shows the four owner-required lines: `recovered` folder named, do-not-commit warning, changed files stay, deleted files stay missing, stop agents first. Folder name matches `setAsideFolder` (`src/distribution/publication-set-aside.ts:31-37`) |
| 6 | Command output unchanged | Pass | Diff touches only the menu, docs, changelog, and one test assertion (`tests/cli/interactive-targets.test.mjs:593-605`). No `src/cli` output path changed beyond `recover-flow.ts` |
| 7 | Guide: `recovered` folder | Pass | `docs/interactive-cli.md:191-205`: table of `at-recovery/` and `before-publish/`, "Do not commit this folder" |
| 8 | Guide: empty folders only documented | Pass | `docs/interactive-cli.md:210` ("Empty folders ... You can delete them."). No code deletes them (no new code in diff) |
| 9 | Guide: known limit | Pass | `docs/interactive-cli.md:228` "One loss is not reported" (older evcrate, old version deleted from `backups/`, `recover` succeeds). Test `publication-kill-stuck.test.mjs:189` covers the "no backup" case, not this exact limit |
| 10 | No promised conflict on next publish | Pass | 0 added lines contain "conflict" in the diff. Guide line 188: a deleted file "stays missing until the next publish" |
| 11 | Refusal table vs code | **Fail** | `docs/interactive-cli.md:215` says a refused `recover` ends with `RECOVERY_FAILED` (exit 5) or `PATH_UNSAFE` (exit 3). Damaged `release-marker.json` gave **PUBLICATION_FAILED (exit 5)**. The table at line 219 does not name the code per cause. Fix: add `PUBLICATION_FAILED` to line 215, or name the code per cause |
| 12 | Refusal table, other rows | Pass (manual) | Folder at path, file over 16 MiB, changed backup, lost backup, deleted working folder, damaged journal: each refused with RECOVERY_FAILED (exit 5). Each cleared by the advice in the table and then `recover` exit 0. v1 home cases: refused RECOVERY_FAILED; after the advice, exit 0 |
| 13 | Architecture doc | Pass | `docs/system-architecture.md:547` ("progress before replacement") matches `src/distribution/publication.ts:650`. Lines 573-578 match code. Link `./interactive-cli.md#the-recovered-folder` resolves |
| 14 | Changelog | Pass | `docs/project-changelog.md:8-13` 2026-12-24 entry. Matches behavior; the exit-code note in bullet 2 is correct for the cases it names |
| 15 | Old wording removed | Pass | No "cannot be recovered" / "may be unable to publish or recover" text in docs, README, src, bots, tests, kit. Remaining hits are generic (`docs/code-standards.md:243`, README 121-122). Root `CHANGELOG.md` has no match |
| 16 | Kit texts | Pass | `.evcrate/source/.claude/...` has no conflicting text |
| 17 | Line limits | Pass | `system-architecture.md` 798 (limit 800); `project-changelog.md` 795 (limit 800); `interactive-cli.md` 297; `recover-flow.ts` 69 (limit 200) |
| 18 | Anchors | Pass | `#recover` and `#the-recovered-folder` resolve |
| 19 | Whitespace | Pass | `git diff --check 029fe6d5..f2cfd779`: exit 0 |
| 20 | Worktree clean | Pass | `git status --porcelain`: empty. Changed files: the five listed above |
| 21 | Real home state untouched | Pass | `~/.local/state/evcrate`: 93 sha256 lines before and after, identical (`state-before.txt`, `state-after.txt`). Refusal runs used scratch `HOME` and `EVCRATE_STATE_HOME` |

## Not tested live (judged from code)

- "Another program keeps changing a file": from `isChangedFile` and test `publication-kill-person.test.mjs:688`.
- Empty-lock wait: from `locking.ts:88,145-151` plus primitives test. Not run as a real kill.
- `recover --scope project` without `--project-root` default: from `resolveProjectRoot`. Not run.
- 1.x wording: not checked live.
- The "one loss" limit (guide 228): not reproduced. Only the code path is confirmed.

## Gaps and blockers

- The local hook blocks Bash commands that name the build-output or dependency folder. Searches were rerun without those names, so searches of those folders were not made. Coverage of kit and generated folders is therefore partial.
- ENOSPC: none seen.
- No test run was over the cap of 4 at once. No failure looked like load, so no reruns were needed.

## Unresolved questions

1. Should `docs/interactive-cli.md:215` list `PUBLICATION_FAILED` (exit 5) for a damaged `release-marker.json`, or should the code map it to `RECOVERY_FAILED`? The fix is a doc edit or a code change, and I did not make either.
