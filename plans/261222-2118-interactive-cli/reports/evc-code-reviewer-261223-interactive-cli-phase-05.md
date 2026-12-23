# Code Review: Interactive `evcrate` Menu — Phase 05 (Bot Update and Install)

- **Branch / Head:** `feat/interactive-cli` @ `cbd38c46fe77393db689af598708604c67ce403c`
- **Base SHA:** `353166a5425b30d761b9139c45f9a02186e59682`
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`, `phase-05-bot-update-and-install.md`
- **Tester evidence:** `plans/reports/tester-261223-interactive-cli-phase-05.md` (all run checks pass on head)
- **Score:** **8.0 / 10**

## Scope & Reviewed Files

11 files changed (`+1037 / -29`), all source files under the 200-line limit (49–143 LOC), zero new dependencies, zero edits to frozen CLI commands/flags/exit codes/manifests/kit files:

- `src/bots/bot-candidates.ts` (51 LOC) — read-only, symlink-safe scan of free `~/.orca/bots/` homes
- `src/cli/interactive/bot-rows.ts` (99 LOC) — status-to-row mapping, `sharesName`, `readAnswer`, `fileLines`, `overwriteLines`
- `src/cli/interactive/bots-area.ts` (49 LOC) — wires `Update` and `Install` into `Bots` menu
- `src/cli/interactive/bots-install-flow.ts` (102 LOC) — bot home picker, project/Coordinator install, adoption flow
- `src/cli/interactive/bots-update-flow.ts` (143 LOC) — multi-select preview, per-bot confirm, apply loop, summary
- `src/cli/interactive/project-form.ts` (72 LOC) — project-bot form backed by `resolveProjectRoot` + `resolveProject`
- `tests/bots/bot-candidates.test.mjs` (62 LOC) — candidate listing, corrupt manifest, symlink refusal
- `tests/cli/interactive-bots.test.mjs` (460 LOC) — update, overwrite, project install, Coordinator install/adoption
- `tests/bots/bots-kit-integration.test.mjs` (+19 LOC) — owner-requested `update --all --template orca-coordinator` test
- `tests/cli/orchestration-command.test.mjs` (+10/-8 LOC) — owner-requested project-scope conflict text loop
- `tests/cli/interactive-menu.test.mjs` (+2/-2 LOC) — expected `Bots` menu rows updated

## Visual Summary (Show-Me)

```mermaid
flowchart TD
  Menu["Bots Menu (bots-area.ts)"] --> Status["Status"]
  Menu --> Update["Update (bots-update-flow.ts)"]
  Menu --> Install["Install (bots-install-flow.ts)"]

  Update --> Rows["updateRows (bot-rows.ts): outdated ticked, drifted unticked, unsafe disabled"]
  Rows --> DryRun["Per-bot --dry-run (no --all); drifted+DRIFT_DETECTED+!markers-corrupted -> --dry-run --force"]
  DryRun --> ConfirmU["All confirms before 1st write: normal batch + per-bot overwrite (default No)"]
  ConfirmU --> ReCheck["Overwrite only: repeat planUpdate before --apply --force"]
  ReCheck --> ApplyU["Apply 1-by-1; abort stops loop, marks in-flight interrupted & rest not run"]

  Install --> Scan["listInstallableBotHomes (bot-candidates.ts): no manifest, valid bot.json, no symlinks"]
  Scan --> Kind{"Template"}
  Kind -->|Project bot| Form["askProject (project-form.ts) -> --dry-run -> confirm -> --apply (never --force)"]
  Kind -->|Coordinator| DryC["--dry-run"]
  DryC -->|done| ConfirmC["confirm -> --apply -> next steps"]
  DryC -->|"hasCoordinatorAbility && DRIFT_DETECTED"| Adopt["--dry-run --force -> extra confirm -> --apply --force (no re-check / no orcaBotId bind)"]
```

## Overall Assessment

Clean, disciplined implementation honoring YAGNI/KISS/DRY. Every write routes through `main()` using `--option=value` inline arguments, output passes through `printable()`, private bot contents never leak, and `sharesName` faithfully mirrors `resolveBotByName`. No Critical defects. Two Warnings (Coordinator adoption TOCTOU/identity gap; two missing flow-level safety tests) and five Low suggestions.

## Critical Issues

None.

## Warnings

1. **W1 — Coordinator adoption drops `orcaBotId`, caches stale `hasCoordinatorAbility`, and skips re-check before `--apply --force`**
   - **Location:** `src/bots/bot-candidates.ts:12-18,24-30`; `src/cli/interactive/bots-install-flow.ts:31,51-60,66-69,90-101`
   - **Failure scenario:** User opens Install and sees `boss (The Boss)` (`hasCoordinatorAbility: true` snapshotted at `bots-install-flow.ts:31`, `orcaBotId` discarded at `bot-candidates.ts:28`).
     - *Window A (list → preview):* Before the user selects `Coordinator`, `~/.orca/bots/boss` is recreated in Orca as a different bot (`bot.json` has a new `id`/`name`, custom `SOUL.md`, **no** `skills/evc-orca-coordinator/`). `--dry-run` returns `DRIFT_DETECTED` (from `SOUL.md`); `canAdopt` (`bots-install-flow.ts:66-69`) consults the stale `home.hasCoordinatorAbility` boolean and proceeds to `--dry-run --force` and offers to adopt the unrelated bot.
     - *Window B (confirm → apply):* While `Replace the whole SOUL.md and the ability files of boss?` is open, `bot.json`, `SOUL.md`, or `skills/` changes on disk. Unlike `bots-update-flow.ts:126-135`, `bots-install-flow.ts:59` invokes `--apply --force` without repeating dry-run or verifying `orcaBotId`/`hasCoordinatorAbility`. Because `planInstall` (`src/bots/bot-install-plan.ts:45,70`) has no prior manifest to detect `IDENTITY_MISMATCH` and skips `DRIFT_DETECTED` under `force: true`, it overwrites the wrong bot/changed files and records the new `orcaBotId` in the manifest (mitigated by `applyBotPlans` backup + `MEMORY.md` preservation, so not Critical).
   - **Fix:** Carry `orcaBotId` on `BotCandidate`; re-verify `orcaBotId` and `hasCoordinatorAbility` before `--dry-run --force`, and repeat dry-run + identity/ability check right before `--apply --force`.

2. **W2 — Flow-level coverage gaps on `--force` and Esc-before-write invariants (Tester G1, G4)**
   - **Location:** `tests/cli/interactive-bots.test.mjs:106-126,173-186,261-270`; `src/cli/interactive/bots-update-flow.ts:48,108-109`
   - **Failure scenario:**
     - *(G1)* If a future refactor applied normal updates before asking the extra overwrite question (or treated `Esc` as decline-only), pressing `Yes` on normal updates then `Esc` on the overwrite question would mutate normal bots despite "Esc leaves every bot unchanged." Only `Esc` on the normal prompt is tested (`interactive-bots.test.mjs:176-184`).
     - *(G4)* `canOverwrite(normal.drift)` at `bots-update-flow.ts:48` is never exercised through `updateBotsFlow` for a bot whose `SOUL.md` markers become corrupted after listing (only row-level `updateRows` is tested at `interactive-bots.test.mjs:109`). Removing `canOverwrite(normal.drift)` would pass the suite and allow `--dry-run --force` to run for corrupted markers (though `bot-update-plan.ts:79` still blocks apply).
   - **Fix:** Add two tests in `tests/cli/interactive-bots.test.mjs`: (a) `Yes` on normal updates + `Esc` on overwrite prompt writes nothing; (b) `markers-corrupted` introduced after listing drops the bot with zero `--force` commands.

## Suggestions

1. **S1 — `COORDINATOR_ABILITY` existence check accepts a regular file**
   - **Location:** `src/bots/bot-candidates.ts:20-29`
   - **Failure scenario:** If `skills/evc-orca-coordinator` is a plain file rather than a directory, `exists()` returns `true` and marks `hasCoordinatorAbility: true`. `planInstall` later fails closed with `PATH_UNSAFE` (never reaches `--force`), so impact is minor metadata inaccuracy.
   - **Fix:** Check `lstatSync(...)?.isDirectory() === true` for `COORDINATOR_ABILITY` (keep `!== undefined` for `BOT_MANIFEST_PATH`).

2. **S2 — `listInstallableBotHomes` swallows `PATH_UNSAFE` on `~/.orca` / `~/.orca/bots` as empty list**
   - **Location:** `src/bots/bot-candidates.ts:40-48`; `src/cli/interactive/bots-install-flow.ts:30-37`
   - **Failure scenario:** If `~/.orca` or `~/.orca/bots` is a symlink, `listInstallableBotHomes` catches `ControlPlaneError('PATH_UNSAFE')` and returns `[]`; `installBotFlow` prints *"every bot in ... is already set up, or there is none. Create the bot in Orca first"* instead of diagnosing the symlink. (Separately, `resolveHomeRoot` at `bots-install-flow.ts:30` is unguarded if `EVCRATE_HOME` becomes symlinked mid-session.)
   - **Fix:** Surface `PATH_UNSAFE` on `botsRoot` distinctly in `installBotFlow` while keeping `ENOENT` as the empty-list path.

3. **S3 — `create` and `delete` file verbs in overwrite confirmation untested (Tester G3)**
   - **Location:** `src/cli/interactive/bot-rows.ts:18-20,82-85`; `tests/cli/interactive-bots.test.mjs:166,254-255`
   - **Failure scenario:** Only `update` is asserted in overwrite-confirm output. Compile-time `Record<FileAction['op'], string>` prevents missing keys, so risk is low, but string regressions on `create`/`delete`/`append-seed` would go unnoticed.
   - **Fix:** Add a unit assertion on `fileLines` covering all five `FileAction['op']` values.

4. **S4 — Disappearing `projectRoot` mid-form reported as invalid project id**
   - **Location:** `src/cli/interactive/project-form.ts:37-43`
   - **Failure scenario:** If `projectRoot` is deleted or loses `.git` after step 1 succeeds, `problem({ projectId: value })` fails on `assertRealDirectory(root)` and line 43 replaces the error with `ID_RULE`, trapping the user on the `Project id` prompt until `Esc`.
   - **Fix:** Validate `projectId` via `validateProjectId(value)` directly (already imported/used in `bot-inputs.ts`), keeping `problem` for `projectName`/`branch`/`stack`.

5. **S5 — Aborted `readBots` returns `'back'` instead of `'interrupt'`**
   - **Location:** `src/cli/interactive/bots-update-flow.ts:58`
   - **Failure scenario:** Currently masked because `botsArea.open` (`bots-area.ts:28`) also checks `context.bridge.stopCode() !== undefined`. A future direct caller of `updateBotsFlow` would see `'back'` on an aborted status query.
   - **Fix:** `if (bots === undefined) return bridge.stopCode() === undefined ? 'back' : 'interrupt';`

## Judgments on Context Pack Points

| Source / Point | Verdict | Rationale & Evidence |
|---|---|---|
| **Implementer:** All questions come before first write, so Esc on any leaves every bot unchanged | **Confirmed (coverage gap → W2)** | Code verified at `bots-update-flow.ts:78-81,108-109` and `bots-install-flow.ts:53-59`. Flow test for Esc on overwrite confirm missing (see W2 / G1). |
| **Implementer & Tester (G6):** Update repeats dry runs before `--apply --force`; Coordinator adoption in Install does not | **Warning (W1)** | Confirmed at `bots-install-flow.ts:59` vs `bots-update-flow.ts:126-135`. Combined with dropped `orcaBotId` and stale `hasCoordinatorAbility`, mid-prompt changes or bot replacement overwrite the target (backup still kept). |
| **Implementer:** Bot whose update was running when signal came is shown as `interrupted` | **Dismissed (correct)** | `bots-update-flow.ts:137-140` + `command-bridge.ts:55-58`: signal arrives after synchronous `main()` work may have started/finished; `interrupted, check it with evcrate bots status --name=...` is accurate and safer than `not run`. |
| **Implementer:** Coordinator install names "main menu, Targets", absent until phase 6 | **Dismissed (expected)** | `bots-install-flow.ts:19-25` matches `phase-05-bot-update-and-install.md:54` verbatim; phase 6 adds `Targets` on the same feature branch before merge. |
| **Tester G1:** No test for Esc on extra overwrite confirmation | **Warning (W2)** | `interactive-bots.test.mjs:173-186` covers Esc only on normal confirmation; adding multi-prompt Esc test guards the no-partial-write invariant. |
| **Tester G2:** Signal during planning dry runs ends without summary (and untested); phase asks rest marked `not run` | **Dismissed (benign)** | `bots-update-flow.ts:66` exits 130/143 cleanly with zero writes. Phase-05's "mark the rest `not run`" describes the apply loop ("Update in turn..."), which is tested at `interactive-bots.test.mjs:211-234`. |
| **Tester G3:** `create` and `delete` verbs in extra-confirm list not exercised | **Suggestion (S3)** | `bot-rows.ts:18-20` is statically exhaustive via `Record<FileAction['op'], string>`; low risk, trivial unit test addition. |
| **Tester G4:** Damaged markers, identity mismatch, missing, orphan, error never reaching `--force` tested at row level only | **Warning (W2)** | Identity change post-listing IS flow-tested (`interactive-bots.test.mjs:261-270`), but post-listing `markers-corrupted` (`bots-update-flow.ts:48`) has no flow test. |
| **Tester G5:** Signal during overwrite re-check leaves bot `not run` | **Dismissed (correct)** | `bots-update-flow.ts:127-128` is read-only dry-run; `--apply --force` never started, so `not run` is accurate. |
| **Coordinator question:** Does Install path to `--force` meet limits for damaged markers & changed identity? | **Damaged markers: YES. Changed identity: NO (W1).** | **Damaged markers:** `bot-candidates.ts:27` excludes any home with a manifest (even corrupt), and `bot-install-plan.ts:43` stops on `ALREADY_INSTALLED` (or throws on corrupt manifest) before `force` is checked; for an uninstalled hand-installed Coordinator, replacing whole `SOUL.md` is the explicit B1 spec. **Changed identity:** `bot-candidates.ts:28` drops `orcaBotId`, `bots-install-flow.ts:66-69` reuses stale `hasCoordinatorAbility`, and `bots-install-flow.ts:59` skips dry-run/identity re-check while `bot-install-plan.ts:45` accepts whichever `bot.json` is on disk. |

## Positive Observations

- Crisp modular decomposition: all 6 source files 49–143 LOC, single responsibility per module, zero duplicated validation rules (`resolveProjectRoot`, `resolveProject`, `readOrcaBotIdentity`, `containedPath`).
- Strong terminal & argument safety: `--option=value` prevents flag injection (tested with `--project-name=--force` and shell metacharacters `it's $(date)`), `printable()` strips control/bidi characters, and private bot memory/SOUL text is never echoed.
- `sharesName` (`bot-rows.ts:34-40`) matches `resolveBotByName` (`bot-registry.ts:107-115`) across live/missing/orphan/corrupt-manifest combinations.
- Owner-requested test additions (`bots-kit-integration.test.mjs`, `orchestration-command.test.mjs`) are tight and preserve all existing assertions.

## Merge Risk Summary

Full report: `plans/reports/merge-risk-261223-interactive-cli-phase-05.md` (`--assess-only`).

- **Overall risk:** `medium`
- **Alignment:** `decent 👀`
- **Impact:** `medium 👀`
- **Verification:** `decent 👀`
- **Rollback cost:** `low ✅`
- **Error detection:** `decent 👀`

## Verification Evidence

- `git diff --stat 353166a5425b30d761b9139c45f9a02186e59682 cbd38c46fe77393db689af598708604c67ce403c`: 11 files changed, 1037 insertions(+), 29 deletions(-).
- `npm run build`: exit 0.
- `plans/reports/tester-261223-interactive-cli-phase-05.md` on exact head `cbd38c46fe77393db689af598708604c67ce403c`: `interactive-bots.test.mjs` 21/0/0, `bot-candidates.test.mjs` 5/0/0, `orchestration-command.test.mjs` 14/0/0, `test:bots` 130/0/0, `test:cli` 299/0/1 (Windows-only skip); real `~/.local/state/evcrate` unchanged.
- `git status --porcelain`: no tracked files modified; only report artifacts under `plans/reports/`.

## Unresolved Questions

1. Should W1 (bind `orcaBotId` + re-check `hasCoordinatorAbility` and repeat dry run before Coordinator adoption `--apply --force`) be fixed before Phase 06 or deferred as acceptable given backup preservation?
2. Should W2 (flow tests for Esc on extra overwrite confirmation and post-listing `markers-corrupted`) be added now before closing Phase 05?
