# Code Review (Round 2): Interactive `evcrate` Menu — Phase 05 (Bot Update and Install)

- **Branch / Head:** `feat/interactive-cli` @ `61953b73acb58ce93cea85e3108a35c901f74fdd`
- **Base SHA:** `353166a5425b30d761b9139c45f9a02186e59682` (prior review head: `cbd38c46fe77393db689af598708604c67ce403c`)
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`, `phase-05-bot-update-and-install.md`
- **Tester evidence:** `plans/reports/tester-261223-interactive-cli-phase-05-2.md` (all 5 test suites pass on head `61953b73`)
- **Score:** **9.2 / 10**

## Scope & Reviewed Files

11 files changed against base (`+1213 / -29`); fixes since round 1 touch 5 files (`+190 / -14`). All 6 source files stay under the 200-line limit (49–151 LOC), zero new production dependencies, zero edits to frozen CLI commands, flags, exit codes, manifests, bot engine, or kit files:

- `src/bots/bot-candidates.ts` (82 LOC; fixed) — read-only symlink-safe scan of free `~/.orca/bots/` homes, `orcaBotId`, `contentSnapshot`, `coordinatorSnapshot`
- `src/cli/interactive/bot-rows.ts` (99 LOC) — status-to-row mapping, `sharesName`, `readAnswer`, `fileLines`, `overwriteLines`
- `src/cli/interactive/bots-area.ts` (49 LOC) — wires `Update` and `Install` into `Bots` menu
- `src/cli/interactive/bots-install-flow.ts` (118 LOC; fixed) — bot home picker, project/Coordinator install, guarded adoption flow
- `src/cli/interactive/bots-update-flow.ts` (151 LOC; fixed) — multi-select preview, per-bot confirm, content-hashed overwrite re-check, apply loop, summary
- `src/cli/interactive/project-form.ts` (72 LOC) — project-bot form backed by `resolveProjectRoot` + `resolveProject`
- `tests/bots/bot-candidates.test.mjs` (62 LOC; fixed) — candidate listing with `orcaBotId`, corrupt manifest, symlink refusal
- `tests/cli/interactive-bots.test.mjs` (581 LOC; fixed) — update, overwrite, second-edit guard, Esc-before-write, post-list marker damage, project install, Coordinator install & guarded adoption
- `tests/bots/bots-kit-integration.test.mjs` (+19 LOC) — owner-requested `update --all --template orca-coordinator` test
- `tests/cli/orchestration-command.test.mjs` (+10 / -8 LOC) — owner-requested project-scope conflict text loop
- `tests/cli/interactive-menu.test.mjs` (+2 / -2 LOC) — expected `Bots` menu rows updated

## Visual Summary (Show-Me)

```mermaid
flowchart TD
  Menu["Bots Menu (bots-area.ts)"] --> Update["Update (bots-update-flow.ts)"]
  Menu --> Install["Install (bots-install-flow.ts)"]

  Update --> PlanU["planUpdate: --dry-run; drifted+!markers-corrupted -> --dry-run --force + contentSnapshot(non-MEMORY)"]
  PlanU --> ConfirmU["Confirm batch + per-bot overwrite (Esc on any = 0 writes)"]
  ConfirmU --> ReCheckU["Overwrite: repeat planUpdate + compare drift/actions/content hashes"]
  ReCheckU -->|match| ApplyU["--apply [--force] 1-by-1; abort marks rest not run"]
  ReCheckU -->|changed/unreadable| StopU["Skip bot, fail closed, continue others"]

  Install --> Scan["listInstallableBotHomes (bot-candidates.ts): retains orcaBotId + hasCoordinatorAbility"]
  Scan --> Kind{"Template"}
  Kind -->|Project bot| Form["askProject -> --dry-run -> confirm -> --apply (never --force)"]
  Kind -->|Coordinator| DryC["--dry-run"]
  DryC -->|done| ConfirmC["confirm -> --apply -> next steps"]
  DryC -->|"hasCoordinatorAbility && DRIFT_DETECTED"| PreCheck["coordinatorSnapshot(home, []) check before --dry-run --force"]
  PreCheck -->|ok| SnapBefore["--dry-run --force -> before = coordinatorSnapshot(home, non-MEMORY)"]
  SnapBefore --> ConfirmAdopt["Extra confirm (default No): whole SOUL.md + ability replaced"]
  ConfirmAdopt -->|Yes| SnapAfter["now = coordinatorSnapshot(home, non-MEMORY); require now === before"]
  SnapAfter -->|match| ApplyC["--apply --force -> next steps"]
  SnapAfter -->|mismatch/unreadable| StopC["Nothing was changed (0 writes)"]
```

## Resolution of First Review Warnings & Update Gap

1. **First Review W1 (Coordinator adoption identity & pre-apply re-check): RESOLVED**
   - `src/bots/bot-candidates.ts:16,38,65-82`: `BotCandidate` now keeps `orcaBotId`; `coordinatorSnapshot` re-validates no manifest, symlink-free ancestry, `bot.json` identity (`orcaBotId === listed.orcaBotId`), `hasCoordinatorAbility`, and SHA-256 hashes of all planned non-`MEMORY.md` paths via `readTarget` + `hashBytes`.
   - `src/cli/interactive/bots-install-flow.ts:101-116`: `approveAdoption` runs `coordinatorSnapshot(homeRoot, home, [])` before `--dry-run --force` (closes Window A), hashes `before` before prompting, and re-checks `now === before` after `Yes` (closes Window B).
   - `tests/cli/interactive-bots.test.mjs:503-558`: exercises Window A (takeover, ability removed) and Window B (6 mutations: takeover, ability removed, `SOUL.md` appended/removed/symlinked, ability rewritten) plus concurrent `MEMORY.md` append preserved.
2. **First Review W2 (Flow tests for Esc on overwrite prompt & post-list `markers-corrupted`): RESOLVED**
   - `tests/cli/interactive-bots.test.mjs:262-273`: tests `Yes` on normal updates + `Esc` on overwrite prompt (`Nothing was changed.`, 0 `--apply` calls, both bot homes unchanged).
   - `tests/cli/interactive-bots.test.mjs:275-285`: tests `markers-corrupted` introduced after listing (`a: failed, DRIFT_DETECTED: ... SOUL.md markers-corrupted`, only `--dry-run` ran, 0 `--force`, snapshot unchanged).
3. **Update gap (second edit to an already-edited file while overwrite prompt is open): RESOLVED**
   - `src/cli/interactive/bots-update-flow.ts:56-60,136-142`: `planUpdate` stores `content = contentSnapshot(bot.botHome, paths)` (excluding `MEMORY.md`); `applyPlans` repeats `planUpdate` and compares `JSON.stringify(now) !== JSON.stringify(plan)`, aborting that bot with `its files changed after the question; try again` while continuing other bots.
   - `tests/cli/interactive-bots.test.mjs:317-349`: covers second edits to both an already-edited ability file and an already-edited `SOUL.md` block (0 `--apply --force` for `a`, `b` still updated), plus concurrent `MEMORY.md` append allowed.

*Note:* Suggestions S1–S5 from the first review stay on record; none were made worse by the fixes (S1 remains fail-closed at `--dry-run --force` and in `contentSnapshot` if mutated mid-prompt) and are not re-listed.

## Overall Assessment

All blocking and warning-level issues from Round 1 are cleanly resolved. `contentSnapshot` is reused across both Update and Coordinator adoption (good DRY), symlink/size/regular-file bounds remain enforced via `readTarget` and `containedPath`, no new defects were introduced, and all 6 source modules stay compact and readable. Zero Critical issues, zero Warnings, two minor Suggestions.

## Critical Issues

None.

## Warnings

None.

## Suggestions

1. **S1 (new) — Exported `coordinatorSnapshot` does not validate `listed.name` against `BOT_NAME_PATTERN`**
   - **Location:** `src/bots/bot-candidates.ts:78-82`
   - **Failure scenario:** Safe for current caller `bots-install-flow.ts` (names come from `listInstallableBotHomes`, which filters by `BOT_NAME_PATTERN`), but `coordinatorSnapshot` is an exported helper. A future caller passing a crafted `BotCandidate` with `name: '../other'` would pass `join(botsRoot, '../other')` into `candidate()`, where `containedPath` checks containment relative to `botHome` rather than `botsRoot`, reading outside `~/.orca/bots/`.
   - **Fix:** Add `if (!BOT_NAME_PATTERN.test(listed.name)) return undefined;` at the start of `coordinatorSnapshot` (or `candidate`).

2. **S2 (new) — Preview file list for an outdated bot is not asserted in tests**
   - **Location:** `src/cli/interactive/bots-update-flow.ts:82`; `tests/cli/interactive-bots.test.mjs:145-169`
   - **Failure scenario:** Phase 5 requires showing the files an `outdated` bot would change before confirmation. Because no test asserts the printed `fileLines(plan.actions)` block for normal updates, accidentally removing line 82 in a refactor would pass the entire suite undetected.
   - **Fix:** Assert the normal-update preview lines (e.g. `worker:\r\n  update ...`) in `tests/cli/interactive-bots.test.mjs`.

## Judgments on Context Pack Points

| Source / Point | Verdict | Rationale & Evidence |
|---|---|---|
| **Implementer:** Content hashes of files an overwrite would change are taken with plan and again before apply; `MEMORY.md` left out because bot writes it anytime and update only adds to it | **Dismissed (correct design)** | `bots-update-flow.ts:56-59,136-142`, `bots-install-flow.ts:106-116`, `bot-candidates.ts:65-75`. `memorySeedWrite` only appends missing seed lines (`guarded: true`) and never overwrites user lines; skipping `MEMORY.md` prevents false aborts while preserving live appends (`interactive-bots.test.mjs:342-349,550-558`). |
| **Implementer:** `SOUL.md` is hashed whole, so an edit outside managed blocks also stops the overwrite | **Dismissed (safe fail-closed)** | `bot-candidates.ts:67-70`, `bots-update-flow.ts:57-58`. Although `mergeSoul` preserves unmanaged text, stopping with "try again" when `SOUL.md` is being edited concurrently honors "The bot must be idle" with zero data loss; worst case is a retry. |
| **Implementer & Tester:** Edit between last check and apply's own read is not noticed; `src/bots/bot-update-plan.ts:92` writes ability files with `guarded: false` (outside phase; backup keeps old content) | **Dismissed for Phase 5 (accepted residual window)** | `bot-update-plan.ts:92`, `bot-install-plan.ts:61`, `bot-apply-transaction.ts:63-74,96`. Note: `guarded` governs *rollback* CAS, not pre-write CAS (closing the micro-window would require `exactWrite` + a new CLI hash flag, outside frozen Phase 5 scope). Inside `orca-bots` lock, `backupPlan` copies the live on-disk bytes before writing, so no data is lost. |
| **Tester:** No test for `"its files cannot be read"` in Update (`bots-update-flow.ts:59`) | **Dismissed (race-only guard; helper covered)** | `bots-update-flow.ts:58-59`, `bot-candidates.ts:65-75`. Line 59 only triggers if a file becomes unreadable/symlinked in the microsecond after `--dry-run --force` already read it via `readTarget` (no menu seam to inject mid-call). Underlying `contentSnapshot` returning `undefined` on symlink is exercised via `coordinatorSnapshot` (`interactive-bots.test.mjs:531-534`). |
| **Tester:** File list shown for an outdated bot is not asserted | **Suggestion (new S2)** | `bots-update-flow.ts:82`, `interactive-bots.test.mjs:145-169`. Cheap assertion guards a stated Phase 5 requirement. |
| **Tester G2:** Signal during planning dry runs ends without summary; untested | **Dismissed (benign)** | `bots-update-flow.ts:74-75`. Zero writes have happened during planning, so exiting 130/143 cleanly without a summary is sensible. Phase 5's `not run` summary requirement governs the apply loop (`interactive-bots.test.mjs:212-235`). |
| **Tester G3:** `create` and `delete` in extra confirmation's file list not exercised | **Low (prior S3; unchanged)** | `bot-rows.ts:18-20,82-85`. `FILE_VERBS` is compile-time exhaustive (`Record<FileAction['op'], string>`); trivial optional unit test. |
| **Tester G4:** `missing`, `orphan`, `error` bots never reaching `--force` tested for rows only | **Dismissed (sufficient defense-in-depth)** | `bot-rows.ts:43-50`, `bots-update-flow.ts:51-52`, `interactive-bots.test.mjs:107-141,275-296`. Disabled rows cannot be picked by `selectMany`, and `planUpdate` gates `--force` on `bot.state === 'drifted' && DRIFT_DETECTED && canOverwrite(drift)`. Both live post-list degradation paths (`markers-corrupted`, `identity-mismatch`) are flow-tested. |
| **Tester G5:** Signal during repeated check before overwrite leaves bot `not run`; untested | **Dismissed (correct)** | `bots-update-flow.ts:136-137`. Re-check is read-only `--dry-run`; `--apply --force` never started, so `not run` is accurate. |
| **Tester (question):** Hand-made Coordinator with damaged `SOUL.md` markers is offered overwrite in Install — does that meet Phase 5's `--force` limits? | **Yes — meets limits (Dismissed as intended)** | `plan.md:45` (B1), `phase-05-bot-update-and-install.md:53,108`, `bot-candidates.ts:37`, `bot-install-plan.ts:43,66-70`, `bots-install-flow.ts:109-112`. The `markers-corrupted` ban applies to Update (block-merging cannot separate owner text from broken markers). A hand-made Coordinator has no manifest (any home with a manifest, even corrupt, is excluded by `bot-candidates.ts:37` and stopped by `planInstall` before `force`). Adoption replaces the **whole** `SOUL.md` with backup, keeps `MEMORY.md`, and explicitly tells the user so before a default-No prompt. |

## Positive Observations

- Clean shared snapshot design: `contentSnapshot` in `src/bots/bot-candidates.ts` serves both `bots-update-flow.ts` and `bots-install-flow.ts` using existing `readTarget` + `hashBytes`, preserving zero-byte vs absent distinction (`null` vs SHA-256) and failing closed on symlinks/oversized files.
- Thorough Round 2 regression suite in `tests/cli/interactive-bots.test.mjs` (+121 LOC) covering Window A/B adoption mutations, Esc across multi-prompt flows, post-listing marker corruption, second edits to drifted files, and concurrent `MEMORY.md` appends.
- All source files remain well within 200 LOC (49–151 LOC), zero TODOs, zero frozen-interface drift.

## Merge Risk Summary

Full report: `plans/reports/merge-risk-261223-interactive-cli-phase-05-2.md` (`--assess-only`).

- **Overall risk:** `medium`
- **Alignment:** `good ✅`
- **Impact:** `medium 👀`
- **Verification:** `decent 👀`
- **Rollback cost:** `low ✅`
- **Error detection:** `decent 👀`

## Verification Evidence

- `git diff --stat 353166a5425b30d761b9139c45f9a02186e59682 61953b73acb58ce93cea85e3108a35c901f74fdd`: 11 files changed, 1213 insertions(+), 29 deletions(-).
- `git diff --stat cbd38c46fe77393db689af598708604c67ce403c..61953b73acb58ce93cea85e3108a35c901f74fdd`: 5 files changed, 190 insertions(+), 14 deletions(-).
- `wc -l src/bots/bot-candidates.ts src/cli/interactive/{bot-rows,bots-area,bots-install-flow,bots-update-flow,project-form}.ts`: 82, 99, 49, 118, 151, 72 LOC (all ≤ 200).
- `npm run build`: exit 0 on `61953b73acb58ce93cea85e3108a35c901f74fdd`.
- `plans/reports/tester-261223-interactive-cli-phase-05-2.md` (exact head `61953b73`): `interactive-bots.test.mjs` 28/0/0 (exit 0), `bot-candidates.test.mjs` 5/0/0 (exit 0), `orchestration-command.test.mjs` 14/0/0 (exit 0), `npm run test:bots` 130/0/0 (exit 0), `npm run test:cli` 306/0/1 (exit 0; Windows-only skip); `~/.local/state/evcrate` unchanged.
- `git status --porcelain`: no tracked files modified; only report files under `plans/reports/`.

## Unresolved Questions

None.
