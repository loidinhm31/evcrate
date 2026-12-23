# Tester report: interactive evcrate menu, phase 5 (bot update and install)

**Status: PARTIAL.** Every command passed on the head SHA. Acceptance and state-table rows map to passing tests, with the gaps listed in section 3. No manual CLI run, no mutation spot-check, no real bot home touched.

## 1. Request and authority
- Operation `run`, scope: phase 5 at head `cbd38c46fe77393db689af598708604c67ce403c` against base `353166a5425b30d761b9139c45f9a02186e59682`.
- Loaded: `/home/loidinh/.claude/commands/evc-cmd-test.md`, `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`.
- Repo-local `.claude/skills/test/references/` is absent; the test skill resolved from `~/.claude/skills/test/references/`.
- Temp folder: `/var/tmp/evc-tester-VIRDXO` (deleted at end). All test runs used `TMPDIR` inside it.
- No edits to product code, tests, config, kit, plans or docs. `git status --porcelain` empty before and after the runs (the only new file is this report).

## 2. Execution

| Check | Command | Exit | Pass / fail / skip |
|---|---|---|---|
| Build | `npm run build` | 0 | n/a |
| Menu bots tests | `node --test tests/cli/interactive-bots.test.mjs` | 0 | 21 / 0 / 0 |
| Candidates | `node --test tests/bots/bot-candidates.test.mjs` | 0 | 5 / 0 / 0 |
| Orchestration | `node --test tests/cli/orchestration-command.test.mjs` | 0 | 14 / 0 / 0 |
| Bots suite | `npm run test:bots` | 0 | 130 / 0 / 0 |
| CLI suite | `npm run test:cli` | 0 | 299 / 0 / 1 |

- Skipped: `Windows native context and reparse contract suite` (Windows-only suite, `﹣` in log). Not run here.
- Claims from the implementer matched all counts.
- Runs were in parallel, each with its own `TMPDIR`. No failure occurred, so no rerun was needed.
- Not executed: `npm run build` output was not inspected beyond exit 0; no manual CLI run.

**State folder** `~/.local/state/evcrate`: 93 files, sha256 list and `ls -laR` taken before and after the runs. Both identical.

## 3. Checklist evidence

- **Commands run on head SHA:** PASS, table above.
- **Acceptance items → tests** (test names from `tests/cli/interactive-bots.test.mjs` unless noted):
  - bots-update-flow:
    - All bots listed, outdated preselected: `each state gives its own row…` (l.106), `Enter and one Yes…` (l.144, incl. Coordinator row `0.9.0 -> …`).
    - Nothing written before confirm, default No: `the confirmation defaults to No…` (l.173, snapshot unchanged, `applied=[]`).
    - Conflict in one of three, others updated, summary names all three: `a conflict in one of three…` (l.188).
    - Abort during second of three, third `not run`, 130/143: `a signal during the second…` (l.211, loops 130 and 143).
    - Backup copy does not disable live bot: `a backup copy…` (l.236); row-level in l.128.
  - bots-overwrite-edits:
    - Drifted selectable, not preselected, files shown: l.106, l.144 (`[ ] helper`, `local edits: overwrite …`).
    - Extra confirm lists files: l.166 (`update SKILL.md`), l.254-255 (regex on the list). Only `update` verb exercised; `create`/`delete` rendering untested (gap G3).
    - Identity changed after list: `an edited bot whose identity changes…` (l.261), dropped, no `--force`.
    - Without Yes, home unchanged, others update: l.246.
    - With Yes, overwritten, backup named: l.144 (`overwritten, backup in …`), `printed apply ⊃ --force only for confirmed bot`: l.167.
    - Change while overwrite question open stops it: l.272 (`IDENTITY_MISMATCH` and `its files changed`).
  - bots-install-flow:
    - Only homes without manifest offered: l.312 (`taken` excluded), candidates tests.
    - Trailing slash accepted, symlinked parent refused in form: l.335 (`${worktree}/` accepted; `symlink` message at form step 1).
    - Linked worktree passes folder, branch asked: l.335 (`The branch cannot be read…`, then `trunk`).
    - Invalid id shows allowed characters and asks again: l.335 (`Use letters, digits…`).
    - Customised SOUL.md conflict, home unchanged: l.376.
  - coordinator-install-flow:
    - New home, select and confirm only, then appears in Update: l.397 (row `[-] boss current … (up to date)`).
    - Hand-installed adopted only after extra Yes, backup, memory kept: l.419.
    - Extra confirm says whole SOUL.md replaced, default No: l.419 (regex; Enter = No).
    - ALREADY_INSTALLED never offers overwrite: l.439 (second part).
    - Remaining steps shown: l.397, l.419.
- **State table rows → tests:**
  - `outdated`, selectable/preselected: l.106.
  - `current`, disabled "up to date": l.106, l.397.
  - `drifted` readable: selectable, not preselected, "local edits: overwrite": l.106, l.144.
  - `drifted` + `markers-corrupted` or `error`: disabled with reason and dry-run command: l.106 (regexes l.120-121).
  - `identity-mismatch`, `missing`, `orphan`: disabled with reason: l.106 (l.123-125).
  - Name ambiguous: "name used twice": l.128.
  - Coverage of row-level only for markers-corrupted and error; no flow-level test that such a bot never gets `--force` (G4).
- **Every path to `--force`:**
  1. Update apply after extra Yes, only for a plan that came from a forced dry run: l.144, l.167, l.272, l.290 (none without Yes: l.246).
  2. Update `--dry-run --force` only when state is `drifted`, normal dry run returned `DRIFT_DETECTED` without `markers-corrupted`: code `updateBotsFlow` `planUpdate`; tests l.144, l.246 (forced dry run present), l.188 and l.202 (outdated bot with edits → no `--force`, asserted l.198).
  3. Update re-check before apply: changed identity or files stops the overwrite: l.272 (both reasons), `applied()` empty.
  4. Coordinator adoption `--dry-run --force` and `--apply --force`: only when Coordinator, ability folder present and preview `DRIFT_DETECTED`: l.419 (declined: no apply; yes: `--apply --force`), l.439 (no offer for other conflict or ALREADY_INSTALLED).
  5. Project bot install: never `--force`: l.312, l.376 (`commands.length === 1`, no `--force` in text).
  6. `markers-corrupted` / identity / orphan / missing bots: no `--force` path reached in flow tests (row-level only, G4).
- **Other Requirements, constraints, Success Criteria:**
  - Success criteria (four bots, Enter and one Yes, drifted only after extra Yes): l.144 (plus l.246).
  - "Run `--name` once per bot, never `--all`": code uses `updateArguments` only; l.198 asserts no `--all`. Code evidence, no test asserting every command.
  - Duplicate names rule: l.128.
  - Tests use temp homes only: `makeTempHome`, state folder unchanged (section 2).
  - Listing read-only, no symlink follow: `symlinks are not followed` (bot-candidates), `a home without…`; l.312 snapshot unchanged.
  - Validation via `resolveProjectRoot` and `resolveProject` (no second rule set): code `project-form.ts` (`resolveSafePath` refuses symlinked parent). Test l.335.
  - Files under 200 lines (source only, owner decision): largest new source file `bots-update-flow.ts` 143 lines; all new files ≤143.
  - Abort marks rest `not run`: l.211.
- **Owner test 1** (`bots update --all --template orca-coordinator`, `tests/bots/bots-kit-integration.test.mjs` l.345): passes in `test:bots` (line 94 of log). It fails the unfiltered run (exit 4) with a project-bot local edit, then checks the filtered dry run lists only the Coordinator, both homes unchanged, apply gives `0.9.0` fromVersion, Coordinator `current`, project bot unchanged. Does what was asked.
- **Owner test 2** (project-scope conflict text, `tests/cli/orchestration-command.test.mjs` l.157): loop over `home` and `project`, same expected strings for `home` as before. Passes. Does what was asked.
- **Interactive-menu test change** (`tests/cli/interactive-menu.test.mjs`): only `look(n)` counts and Bots-menu rows changed (`Update`, `Install` added). No assertion removed.
- **Assertions dropped or weakened (from diff):** none. The orchestration test's `home` strings are identical; its body moved into a loop. The menu test only adds rows. `bots-kit-integration` only added one test.
- **Real state folder:** unchanged (identical sha256 and listing).
- **Could not check:**
  - Real `~/.orca` bot homes were not inspected or touched (none used).
  - No manual CLI or real-terminal run; keys were driven by the fake terminal in tests.
  - No mutation spot-check run.
  - Windows-only suite skipped.
- **Failures:** none. Nothing repaired.
- **Tracked files unchanged after run:** yes, `git status --porcelain` empty before runs; only this report is new.

## 4. Gaps (no test; code reviewed only)
- **G1.** Esc on the extra overwrite confirmation (`askApproval` returns before apply) has no test; Esc on the normal question is tested.
- **G2.** Abort during the planning dry runs returns `interrupt` without the summary; tests only abort in the apply phase, so "other bots not run" is not shown on screen in that phase.
- **G3.** `create` and `delete` file verbs in the extra-confirm list are not exercised.
- **G4.** No flow-level test that `markers-corrupted`, identity-mismatch, missing, orphan or error bots never reach `--force`; covered only by disabled-row tests.
- **G5.** Interrupt during the re-check before an overwrite leaves that bot `not run` rather than `interrupted`. Code observation, minor.
- **G6.** Coordinator adoption applies `--apply --force` without repeating the dry run first (the update flow does). The phase text does not require it for install; observation only.
- **G7.** Project-form stack and name checks use the placeholder branch `main`, not the typed branch. The branch step itself validates the typed branch, so no functional gap found. Observation only.

## 5. Disposition and risks
- All run commands pass on head. Gaps G1–G4 concern untested branches; code paths for them read correct but are unexercised.
- Mutation spot-checks not run; they would be needed to show the tests reject plausible wrong behaviour in `planUpdate` and the re-check.

## 6. Unresolved questions
- Should G1–G4 get permanent tests in a follow-up (owner decision)?
- Should Coordinator adoption repeat its dry run before `--apply --force` (G6)?
