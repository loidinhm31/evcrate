# Tester report: replaced settings files, `.evcrate.json` included

**Status: PARTIAL.** Build and all suites pass. Two claims are not fully proven: the old-table failure claim was not run, and Codex project replacement is proven only by dry-run.

## 1. Request / authority
- Operation `run`, scope: head SHA `7e7f9a3bba981fb6a64d440b569517dd52d27e45` against base `162d4f27c68733041eab801d02c299039d2cb6e3`, branch `feat/interactive-cli`.
- Procedure loaded: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. Command file `~/.claude/commands/evc-cmd-test.md` read once.
- Environment: Linux, Node via npm scripts. TMPDIR per run inside `/var/tmp/evc-tester-S4n16y` (deleted at end). No product, test, config, doc or plan edits. No `--apply` of my own. No bot update.
- Real state folder `~/.local/state/evcrate`: read only (hash listing before and after).

## 2. Risk map and selection
Risk: the menu table, the guidance table and real publish behavior drift apart for a settings file, or a test that guards this gets weakened.

Seven-question gate, condensed:
- Changed behavior: `REPLACED_SETTINGS` gains `.evcrate.json` for claude, antigravity, omp, pi, copilot (both scopes where applicable); codex project gains it; codex home excludes it; vscode excludes it.
- Existing evidence before the diff: guidance test was one-directional (guidance ⊆ home table), home scope only.
- Layer: dry-run through the real `main` (`publish --dry-run --scope home|project --json`) for all 7 `PERSISTED_TARGETS`, plus a real `publish --apply` into a temp home for claude and codex.
- Gaps listed in section 5.

## 3. Execution (run on head SHA)

| # | Check | Command | Exit | Result |
|---|---|---|---|---|
| 1 | Build | `npm run build` | 0 | clean |
| 2 | Single file | `node --test tests/cli/interactive-targets.test.mjs` (TMPDIR=`.../tmp-file`) | 0 | tests 32, pass 32, fail 0, skipped 0 |
| 3 | CLI suite | `npm run test:cli` (TMPDIR=`.../tmp-cli`) | 0 | tests 340, pass 339, fail 0, skipped 1 |

- 2 and 3 ran in parallel, each with own TMPDIR and log. No failure, so no load rerun needed.
- Skipped in check 3: `Windows native context and reparse contract suite` (`tests/context/windows-paths.test.mjs:130`, `skip: process.platform !== 'win32'`, reason "Windows-only suite"). Not run on this Linux host.
- Implementer's counts (32/32; 340 with 339 pass and 1 skipped) confirmed.

## 4. Checklist evidence

- [x] **Every command run on head SHA, with counts.** Checks 1–3 above. Skipped test named. Health: no test failed, nothing repaired.

- [~] **Menu table, guidance table and dry run agree for all 7 harnesses in both scopes.**
  - Menu table vs guidance table: `interactive-targets.test.mjs` "the upgrade guidance lists exactly the paths of the table, for every harness and scope". Parses the 7 `| \`target\` |` rows of the guidance table, compares home and project to `REPLACED_SETTINGS` with `deepEqual`. Passes. Covers all paths, both scopes, all 7 targets. The parser requires backticked target names, so a reformatted table fails instead of passing empty.
  - Menu table vs real dry run, policy files only: "the table holds every .evcrate.json and .evcrateignore that a publish of this build replaces". Runs `publish --dry-run --json` for home and project; for each of 7 targets, changes with `action !== 'preserve'` and path ending `.evcrate.json` / `.evcrateignore` must equal the table's policy entries. Passes.
  - Non-policy entries (`settings.json`, `config.toml`, `hooks.json`) vs real dry run: not tested against a real dry run. Only the synthetic test "settings files are matched by the paths..." covers them, and its payload is built from the table itself, so it is circular for that comparison.
  - Summary text ("names each of these files"): synthetic payload only, same circularity.
  - Not covered: dry-run filter counts `noop` and `conflict` actions as replaced. Not exercised by any test.

- [x] **Home publish keeps Codex `.evcrate.json`, shown by a real publish.** "two chosen harnesses are really published to a temp home..." writes `.codex/.evcrate.json` with `secret-token` content, runs `publish --apply --scope home --target claude --target codex` into a temp home, then asserts the content is unchanged (`the home publish keeps the .evcrate.json of Codex`). Passes. Same test shows `.claude/.evcrate.json` really replaced (no `secret-token` left).
  - Codex project replacement: proven by dry-run only (policy test, project scope, action not `preserve`). No real project apply in any test. Gap.

- [x] **No test or assertion dropped or weakened (from the diff).**
  - Removed: old "the home table holds every path that the upgrade guidance lists as replaced" (one-directional subset, home only, `listed.length >= 7` guard). Replaced by the exact `deepEqual` in both scopes. The `>= 7` guard is subsumed: a 7-key object must match.
  - Changed, two-harness test: expected question list now `['.claude/.evcrate.json', '.claude/settings.json', '.codex/config.toml']`, sorted. Codex `config.toml` keeps its TOML content. Claude `settings.json` gets JSON content. Added `.claude/.evcrate.json` (replaced) and `.codex/.evcrate.json` (kept, asserted).
  - Added: no `.skip`, `.only` or `todo` in the diff. Diff touches only the 4 listed files.

- [x] **No new or changed file in the real state folder from my runs.** Listing before: 93 files. After: 93. `sha256sum` lists identical (`diff` empty). Grep of the state folder for my TMPDIR path: no hits. No `release-marker.json` tie needed.

- [x] **Failures quoted, none repaired.** No failures occurred. The only non-pass is the platform skip above.

- [x] **Tracked files unchanged after run.** `git status --porcelain` is empty after build and both test runs. HEAD unchanged.

## 5. Not verified (be explicit)
- **"New and changed tests fail against the old table": NOT RUN.** Checking it needs either an edit to `src/` or a copy of the built output folder, and the hook denies commands that name that folder. Reasoning from the code only: the guidance test and the dry-run policy test compare against `REPLACED_SETTINGS`, which lacks `.evcrate.json` in the old table, so both would fail. The two-harness test lists `.claude/.evcrate.json` as replaced, so it would also fail. The `.codex/.evcrate.json` kept-content assertion would pass on the old table too, since preservation happens regardless of the table.
- Codex project publish replacing `.evcrate.json`: dry-run only, no real project apply.
- Non-policy settings files vs a real dry run: not tested (section 4).
- Windows-only suite (`windows-paths.test.mjs`): not run on Linux.
- Dry-run `noop`/`conflict` treated as "replaced": not covered.
- Dry-run for Codex home does not show its `.evcrate.json` as `preserve`; the test only shows it is not replaced. Preservation is proven by the real-publish test.

## 6. Artifacts and cleanup
- Logs in `/var/tmp/evc-tester-S4n16y` (build, single, cli, hash lists). Folder is deleted at end of run, as the spec requires; key lines are quoted above.
- No other paths created or deleted.

## Unresolved questions
1. Should the owner accept the untested old-table failure claim, or should a run against an old-table build be authorized (a separate build in a disposable worktree)?
2. Is a real project-scope Codex apply test wanted before phase 8?
