# Tester report: replaced settings files, `.evcrate.json` included (round 2)

**Status: PARTIAL.** Build and all suites pass on head `479e452c`. Not proven: that the new tests fail against the old table (not run), and the summary text for all 7 harnesses.

## 1. Request / authority
- Operation `run`, scope: head `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` against base `162d4f27c68733041eab801d02c299039d2cb6e3`, branch `feat/interactive-cli`.
- Loaded: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. Command file `~/.claude/commands/evc-cmd-test.md` read once. Spec "Read" paths under `.claude/skills/test/` do not exist in the worktree; resolved from `~/.claude/skills/test/references/`.
- Environment: Linux, Node via npm scripts. TMPDIR per run inside `mktemp -d /var/tmp/evc-tester-XXXXXX` (deleted at end). No product, test, config, doc or plan edits. No `--apply` of my own. No bot update. No commits.
- Real state folder `~/.local/state/evcrate`: read only.

## 2. Risk map and selection
Risk: the menu table, the guidance table, the backup commands and real publish drift apart for a settings file, or a guard gets weakened.
- Layers: dry run through real `main` (`publish --dry-run --json`, both scopes, 7 targets); real `publish --apply` into temp homes/projects (existing tests); text parse of guidance table and Coordinator kit.
- Oracle for replacement: a file counts as replaced when the dry run shows `update`/`conflict` for it with user content present and the same `intendedHash` as the fresh run. Independent of the table.

## 3. Execution (head SHA)

| # | Check | Command | Exit | Result |
|---|---|---|---|---|
| 1 | Build | `npm run build` | 0 | clean |
| 2 | Single file | `node --test tests/cli/interactive-targets.test.mjs` (own TMPDIR) | 0 | tests 35, pass 35, fail 0, skipped 0 |
| 3 | CLI suite | `npm run test:cli` (own TMPDIR) | 0 | tests 343, pass 342, fail 0, skipped 1 |
| 4 | Bots | `npm run test:bots` (own TMPDIR) | 0 | tests 130, pass 130, fail 0, skipped 0 |

- 2, 3, 4 ran in parallel, each with own TMPDIR and log. No failure, so no load rerun.
- Skipped in 3: `Windows native context and reparse contract suite` (`tests/context/windows-paths.test.mjs:130`, `skip: process.platform !== 'win32'`, "Windows-only suite"). Not run on Linux.
- No failures occurred; nothing quoted as failed, nothing repaired.

## 4. Checklist evidence

- [x] **Every command run on head, with counts.** Table above. One skip named.

- [~] **Menu table, guidance table, dry run agree for all 7 harnesses, both scopes.**
  - Guidance vs menu table: "the upgrade guidance lists exactly the paths of the table, for every harness and scope" (`deepEqual` against `REPLACED_SETTINGS`, both scopes, parsed from the 7 backticked rows). Passes.
  - Menu table vs real dry run, all settings and policy files: "the home table / the project table holds exactly the settings files that a publish of this build replaces". Passes, all 7 targets, both scopes.
  - Backup commands vs home table: "the backup commands of the Coordinator kit copy every settings file…". Passes.
  - Not covered by any test: the summary text for all 7 harnesses (only the codex-project and two-harness home questions are asserted); `docs/interactive-cli.md` summary row ("Every harness except VS Code") is not machine-checked; dry run is not a real apply for every settings file (real apply covers claude and codex home and codex project only).

- [x] **Codex project publish names and replaces an existing `.codex/.evcrate.json`, by a real publish.** "a real project publish of codex names and replaces an .evcrate.json that was there before" (`runMenu`, asserts the menu question names `.codex/.evcrate.json`, nothing replaced before answer, file equals the source after apply). Passes.

- [x] **Home publish keeps Codex `.evcrate.json`, by a real publish.** "two chosen harnesses are really published to a temp home…": `.codex/.evcrate.json` written with `secret-token`, `publish --apply --scope home --target claude --target codex` run, then `the home publish keeps the .evcrate.json of Codex` asserts unchanged content. Passes. The same test shows `.claude/.evcrate.json` replaced.

- [x] **No test or assertion dropped or weakened (from diff).** Removed only: the one-way test "the home table holds every path that the upgrade guidance lists" (subset check, home only, `listed.length >= 7` guard); replaced by the two-way `deepEqual` (both scopes), which subsumes it. Two-harness test: expected list grew from 2 to 3 entries (sorted), `settings[1]` toml write moved to `settings[2]` with the same content, and the kept-file assertion was added. No `.skip`, `.only`, `todo` added. Diff touched only the listed files.

- [x] **Backup commands copy every file of the home table.** Run in a temp home (`$TMP/home2`), without the publish line, using the list parsed from `bots/orca/coordinator/README.md`: 20 files listed, 20 `.before-publish` copies made, none missing. The home table has 20 paths (claude 3, codex 3, antigravity 3, pi 3, omp 3, copilot 3, vscode 2).

- [x] **No new or changed file in the real state folder from my runs.** Listing with size, mtime and sha256 before and after: 262 lines each, `cmp` identical. No `evc-tester` entries.

- [x] **Failures quoted, none repaired.** No failures occurred.

- [x] **Tracked files unchanged after run.** `git status --porcelain` empty after build and all runs; HEAD still `479e452c`. Only this report file is new.

## 5. Gaps of the first report, judged

| First-report gap | Status |
|---|---|
| Old table fails the new tests ("not run") | **Still open.** Not run. A mutant needs a rebuild with changed source, which needs the build-output and dependency folders; the hook denies those, so not reached another way. Reasoning only: the guidance, backup and dry-run tests compare against `REPLACED_SETTINGS` and would fail if `.evcrate.json` were missing; the two-harness test would fail. The implementer's "two paths removed → home, project, backup tests fail" claim is unverified here. |
| Codex project replacement by dry run only | **Closed** by "a real project publish of codex names and replaces…". |
| Non-policy settings (`settings.json`, `config.toml`, `hooks.json`) not compared to a real dry run | **Closed** by "the home / project table holds exactly the settings files…", both scopes, all 7 targets, using the publish's own actions and user content. |
| Summary text generated from the table only | **Partly closed.** Asserted for codex project and the two-harness home run. Not for all 7 harnesses. |
| Dry-run `noop`/`conflict` counted as replaced | **Partly closed.** `conflict` now counts as replaced in the new test, and no case shows a conflict. Unverified. |
| Codex home dry run for `.evcrate.json` not shown as `preserve` | **Closed** by the real home publish test (content kept). |

## 6. Remaining risks
- Dry run is the basis for "replaced" for every settings file. Only claude/codex home and codex project are proven by a real apply.
- Windows-only suite not run on Linux.
- `docs/interactive-cli.md` summary row not machine-checked.

## 7. Artifacts and cleanup
- Logs in `mktemp -d /var/tmp/evc-tester-XXXXXX` (build, single, cli, bots, hash listings, backup home). Folder deleted at end. Quoted lines are in this report.
- No other paths created or deleted.

## Unresolved questions
1. Should a run against an old-table build be authorized, in a disposable worktree with its own dependencies, so the "fails against the old table" claim can be checked?
2. Should the summary text be asserted for all 7 harnesses, and should `docs/interactive-cli.md` be checked against the table?
