# Tester report: phase 5 retest (bot update and install), head 61953b73

**Overall: PARTIAL.** Build and all five test commands pass on head with the counts the implementer claimed. Every acceptance item and state-table row maps to a passing test, and the three fixes are exercised. Gaps G2, G3 and G5 are still open, G4 is only partly closed, and two branches have no test (see section 8).

## 1. Request and authority
- Operation `run`, scope: phase 5 at head 61953b73 (base 353166a5), fixes since cbd38c46.
- Procedure loaded: `test-principles.md`, `code-validation.md` (home skill installation); command file `evc-cmd-test.md` read once.
- Edits: none to tracked files, product code, tests, kit or plans. Only this report written.
- Environment: Linux, Node via npm scripts. Each run had its own TMPDIR inside `/var/tmp/evc-tester-SEhY3d` (deleted at the end). No real Orca home touched; no `orchestration set`; no manual CLI run.

## 2. Execution (head 61953b73)
| Check | Command | Exit | Pass | Fail | Skip |
|---|---|---|---|---|---|
| Build | `npm run build` | 0 | - | - | - |
| Interactive bots | `node --test tests/cli/interactive-bots.test.mjs` | 0 | 28 | 0 | 0 |
| Bot candidates | `node --test tests/bots/bot-candidates.test.mjs` | 0 | 5 | 0 | 0 |
| Orchestration command | `node --test tests/cli/orchestration-command.test.mjs` | 0 | 14 | 0 | 0 |
| Bots suite | `npm run test:bots` | 0 | 130 | 0 | 0 |
| CLI suite | `npm run test:cli` | 0 | 306 | 0 | 1 |

- Skipped (not run here, Linux host): "Windows native context and reparse contract suite", `tests/context/windows-paths.test.mjs:130` (`Windows-only suite`).
- Commands ran in parallel, each with its own TMPDIR and log. No failure, no retry, no ENOSPC, so no first-failure history.
- State folder `~/.local/state/evcrate`: read-only listing with SHA-256 of every file, taken before and after the runs. Identical.
- `git status --porcelain`: empty before and after.

## 3. Fixes
1. **Adoption of a hand-made Coordinator** (`interactive-bots` 503, 520): 503 changes the home after the list (another bot takes the id; ability folder removed) and expects no `--apply`, home unchanged. 520 makes six changes while the question is open (id takeover, ability removed, SOUL.md appended, SOUL.md removed, ability rewritten, SOUL.md turned into a symlink). Each shows the stop text, no `--apply`, snapshot equal. **PASS** (real commands, temp homes).
2. **Esc after Yes to normal updates** (262): Yes to `Update 1 bot(s)?`, Esc on the overwrite question. Expects `Nothing was changed.`, no `--apply`, both bot homes unchanged. **PASS.** **Markers damaged after the list** (275): dropped at the dry run, only the dry-run command runs, no `--force`, file unchanged. **PASS.**
3. **Second edit while the overwrite question is open** (317): two variants (ability file; SOUL.md block). Expects `its files changed after the question; try again`, no `--apply` for `a`, `a` unchanged, `b` updated. **PASS.** Gap: the `its files cannot be read` branch (`bots-update-flow.ts:59`) has no test.

## 4. Acceptance items (per task)
**bots-update-flow**
- Every bot listed with state and versions, outdated preselected: 107 (labels, preselection), 145. PASS.
- Nothing written before confirmation, default No: 174 (No and Esc), 145 (states unchanged before Yes). PASS.
- Conflict in one of three; other two updated; summary names all three: 189. PASS.
- Abort during second of three leaves third `not run`, exit 130/143: 212 (signal simulated through `abortSignal`, not a real process signal). PASS.
- Backup copy does not disable live bot: 237, 129. PASS.

**bots-overwrite-edits**
- Drifted selectable, not preselected, changed files shown: 107, 145. PASS.
- Extra confirmation lists create, overwrite, delete: 254, 392, 487 check only the `update` verb. **Create and delete untested (G3).** PARTIAL.
- Identity changed after list: dropped, no `--force`: 287 (dry run only), 298. PASS.
- Without the extra Yes, bot unchanged, others update: 247. PASS.
- With Yes, overwritten, backup folder named: 145, 342. PASS.
- Printed apply has `--force` only for the confirmed bot: 145 (one `--apply --force`), 247 (none for declined). PASS.

**bots-install-flow**
- Only homes without a manifest offered: 374, bot-candidates 10. PASS.
- Trailing slash accepted; symlinked parent refused in the form: 397. PASS.
- Linked worktree passes folder step; branch asked when unreadable: 397 (`The branch cannot be read`). PASS.
- Invalid id shows allowed characters, asks again: 397. PASS.
- Customised SOUL.md gives conflict, home unchanged: 438. PASS.

**coordinator-install-flow**
- New home: selecting and confirming only: 459. PASS.
- Hand-made Coordinator adopted only after extra Yes, backup, memory kept: 481, 550. PASS.
- Confirmation says whole SOUL.md replaced, defaults No: 481 (text; Enter = No). PASS.
- `ALREADY_INSTALLED` never offers overwrite: 560. PASS.
- Next steps shown; Coordinator then appears in Update: 459. PASS.

## 5. State table (Update rows)
| State | Test |
|---|---|
| outdated | 107 (selectable, preselected), 145 |
| current | 107 (disabled, `up to date`), 459 |
| drifted, readable | 107 (label, not preselected), 145 |
| drifted, markers-corrupted | 107 (disabled, reason, dry-run command), 275 (flow) |
| error | 107 (disabled, reason, dry-run command) |
| identity-mismatch | 107 (row); 287 (flow, after list) |
| missing | 107 (row only) |
| orphan | 107, 129 (row only) |
| name used twice | 129 |

Success criteria (four bots: outdated Coordinator, outdated project bot, current, drifted): 145. PASS.

## 6. Every path that can reach `--force`
1. `planUpdate`, dry run with `--force` (read-only): only for a bot listed `drifted` whose plain dry run returns DRIFT_DETECTED without markers. Used: 145. Not used: 189 (outdated bot drifted after list is left out), 275, 287.
2. `applyPlans`, re-check dry run with `--force`: 145, 298, 317, 342.
3. `applyPlans`, `--apply --force`: only for a plan confirmed with Yes. Used: 145, 342. Not used: 247 (No), 262 (Esc), 298 and 317 (changed).
4. Install dry run with `--force` (read-only): only Coordinator, ability folder present, DRIFT_DETECTED. Used: 481, 520. Not used: 503, 560, 374, 438.
5. Install `--apply --force`: 481 (after extra Yes only). Not used: 459, 374, 438, 560.
- Missing, orphan, error bots never reach a force path only by disabled row (107, 129). No flow test (G4 partial).

## 7. Other requirements, constraints, success criteria
- Update runs `--name` once per bot, never `--all`: 189 asserts no `--all` in commands. PASS.
- Duplicate names follow `resolveBotByName`: 129. PASS.
- Tests use temp homes only: every test uses `makeTempHome`/`makeBotHome`. PASS.
- Listing read-only, no symlink follow: bot-candidates 42, 60 and snapshot checks in 10. PASS.
- Project-bot install never `--force`: 374, 438 (`doesNotMatch --force`). PASS.
- Coordinator install asks no project details: 459 (commands only). PASS.
- Source files under 200 lines (owner decision: source only): bot-candidates 82, bot-rows 99, bots-update-flow 151, bots-install-flow 118, project-form 72, bots-area 49. PASS.
- Summary lists updated, overwritten (backup), failed, declined, not run: 189, 247, 145, 342. PASS.
- **Gap:** an outdated bot's file list (`bots-update-flow.ts:82`) is printed but no test asserts it.
- Security: only names, states, paths shown. 438 checks file contents are not printed. PASS.

## 8. Gaps G1 to G5 (first report)
- **G1** Esc on the extra question: **closed** by 262.
- **G2** Abort during planning dry runs (no summary): **open**. Only apply-phase aborts tested (212).
- **G3** create and delete verbs in the extra list: **open**.
- **G4** Flow tests that markers, identity, missing, orphan and error bots never reach `--force`: **partly closed**. Markers (275) and identity (287) now flow-tested; missing, orphan and error are row-only.
- **G5** Interrupt during the re-check leaves the bot `not run` rather than `interrupted`: **open**. No test; `applyPlans` returns early (`bots-update-flow.ts:137`).
- Untested branch: `its files cannot be read` (`bots-update-flow.ts:59`), confirmed by grep.

## 9. Owner-requested tests
- `tests/bots/bots-kit-integration.test.mjs`, `update --all --template orca-coordinator`: unfiltered `--all --apply` exits 4; filtered dry run lists only the Coordinator; filtered apply moves 0.9.0 to current; project bot snapshot unchanged. **Does what was asked.** Limit: the project bot is only in the drifted state, not outdated or current, so "whatever state" is tested once.
- `tests/cli/orchestration-command.test.mjs`, project scope: loops over home and project with the same assertions; the project conflict text (`project <path> native`) is checked. **Does what was asked.** Home assertions unchanged.

## 10. No assertion dropped or weakened (from `git diff`)
- `interactive-menu.test.mjs`: Bots menu gains `Update` and `Install` rows; screen-slice counts changed (3→5, 4→6). Structure kept.
- `orchestration-command.test.mjs`: home assertions kept verbatim inside the loop; project added.
- `bots-kit-integration.test.mjs`: additions only.
- `bot-candidates.test.mjs`: expected objects gained `orcaBotId`; no assertion removed.
- `interactive-bots.test.mjs`, `bot-candidates.test.mjs` (new file): no prior assertions.

## 11. Changes and artifacts
- No tracked file changed. Report written at `plans/reports/tester-261223-interactive-cli-phase-05-2.md` (untracked).
- Temp folder `/var/tmp/evc-tester-SEhY3d` removed at the end; key output quoted above.

## 12. Could not check
- Real terminal behaviour: all flows run on the fake terminal.
- The Windows-only suite (skipped).
- Real process signals: abort simulated through `abortSignal`.
- Mutation spot-checks: not requested or authorised.
- Edit in the window between last check and apply: not testable here. Code: update content writes are unguarded (`src/bots/bot-update-plan.ts:92`, `guarded: false`); only SOUL.md is guarded (`:42`). The apply step does not re-check ability files, so the menu's re-check narrows the window but does not close it. The phase risk note says the apply step checks hashes; that holds only for SOUL.md and MEMORY.md.
- No manual CLI runs against built output: the spec limited runs to npm scripts and test files.

## 13. Unresolved questions
1. Should G2, G3, G5, the `cannot be read` branch and the outdated-bot file list get permanent tests (owner decision)?
2. Coordinator adoption does not look at markers. The install plan never reports `markers-corrupted`, so a hand-made Coordinator with damaged SOUL.md markers is offered overwrite. The spec is silent; is that intended?
3. Should update content writes be guarded (`guarded: true`) so apply re-checks them? Out of this phase's scope.
