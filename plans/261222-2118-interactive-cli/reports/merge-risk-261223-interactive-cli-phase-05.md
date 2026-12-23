# Merge Risk Report: Interactive CLI — Phase 05 (Bot Update and Install)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Base commit:** `353166a5425b30d761b9139c45f9a02186e59682` (merge base with `HEAD`)
- **Source:** Working tree at `HEAD` `cbd38c46fe77393db689af598708604c67ce403c` (`feat/interactive-cli`)
- **Tracked diff:** 11 files changed, 1037 insertions(+), 29 deletions(-) (`src/bots/bot-candidates.ts`, `src/cli/interactive/{bot-rows,bots-area,bots-install-flow,bots-update-flow,project-form}.ts`, `tests/bots/{bot-candidates,bots-kit-integration}.test.mjs`, `tests/cli/{interactive-bots,interactive-menu,orchestration-command}.test.mjs`)
- **Untracked files inspected:** `plans/reports/tester-261223-interactive-cli-phase-05.md` (regular file, read in full)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-05-bot-update-and-install.md`

## Visual Summary

```mermaid
flowchart LR
  BotsArea["bots-area.ts (+Update, +Install)"] --> UpdateFlow["bots-update-flow.ts + bot-rows.ts"]
  BotsArea --> InstallFlow["bots-install-flow.ts + project-form.ts + bot-candidates.ts"]
  UpdateFlow -->|"per-bot --dry-run / --apply [--force after re-check]"| MainCLI["existing main() (unchanged)"]
  InstallFlow -->|"project: --dry-run / --apply; coordinator: adopt with --force (no re-check)"| MainCLI
```

## Risk Card

**Merge risk: medium**

**Alignment:** decent 👀
- Implements all four Phase 05 tasks (`bots-update-flow`, `bots-overwrite-edits`, `bots-install-flow`, `coordinator-install-flow`) and both owner-requested test additions (`tests/bots/bots-kit-integration.test.mjs:345-362`, `tests/cli/orchestration-command.test.mjs:158-167`), keeping every source file under 200 lines (max 143 LOC in `src/cli/interactive/bots-update-flow.ts`).
- Coordinator adoption (`src/cli/interactive/bots-install-flow.ts:31,59,66-69`) caches `hasCoordinatorAbility` from initial listing, discards `orcaBotId` (`src/bots/bot-candidates.ts:28`), and skips re-checking before `--apply --force`, leaving a narrow identity/file TOCTOU gap.
- `COORDINATOR_NEXT_STEPS` (`src/cli/interactive/bots-install-flow.ts:21-22`) references `main menu, Targets` per `phase-05-bot-update-and-install.md:54`, which ships in Phase 06 on the same branch.

**Impact:** medium 👀
- Strictly additive to the interactive `Bots` menu (`src/cli/interactive/bots-area.ts:14-37`) with zero edits to existing CLI commands, flags, exit codes, manifests, bot engine, kit files, or production dependencies.
- Introduces interactive `--apply --force` mutation paths over user bot homes (which hold private `SOUL.md`/`MEMORY.md`); mitigated by default-No confirmations, `applyBotPlans` backups (`src/bots/bot-apply-transaction.ts:47-80`), `MEMORY.md` preservation, and symlink/option-injection guards (`src/bots/bot-candidates.ts:20-48`, `src/cli/interactive/bot-rows.ts:23-25`).
- Coordinator adoption lacks the pre-apply dry-run and identity re-check present in Update (`src/cli/interactive/bots-install-flow.ts:59` vs `src/cli/interactive/bots-update-flow.ts:126-135`).

**Verification:** decent 👀
- Direct build verified: `npm run build` exited 0 on `cbd38c46fe77393db689af598708604c67ce403c`.
- Independent `evc-tester` run on exact head (`plans/reports/tester-261223-interactive-cli-phase-05.md`): `interactive-bots.test.mjs` 21/0/0 (exit 0), `bot-candidates.test.mjs` 5/0/0 (exit 0), `orchestration-command.test.mjs` 14/0/0 (exit 0), `npm run test:bots` 130/0/0 (exit 0), `npm run test:cli` 299/0/1 (exit 0; Windows-only suite skipped), `~/.local/state/evcrate` unchanged.
- Gaps: no live-terminal manual run (fake terminal only), no flow-level test for `Esc` on the extra overwrite confirmation (`tests/cli/interactive-bots.test.mjs:173-186`) or post-listing `markers-corrupted` (`src/cli/interactive/bots-update-flow.ts:48`), `create`/`delete` verb rendering untested (`src/cli/interactive/bot-rows.ts:18-20`), and no mutation spot-checks.

**Rollback cost:** low ✅
- Purely additive code/test commit on feature branch `feat/interactive-cli` with no schema, manifest, lock, or persisted state format changes (`git revert cbd38c46` is a clean two-way door).
- Runtime bot overwrites write timestamped backups under `stateRoot/bot-backups/` and preserve existing `MEMORY.md` lines (`src/bots/bot-apply-transaction.ts:47-80`, `src/bots/bot-install-plan.ts:72-75`).

**Error detection:** decent 👀
- Update reports per-bot outcomes (`updated`, `overwritten` + backup path, `failed`, `declined`, `interrupted` + status command, `not run`) and `DEBUG_HINT` (`src/cli/interactive/bots-update-flow.ts:82-83,137-142`); Install surfaces `DRIFT_DETECTED` files and dry-run command (`src/cli/interactive/bots-install-flow.ts:72-79`).
- Silent/masked edge diagnostics: `src/bots/bot-candidates.ts:46` swallows `PATH_UNSAFE` on symlinked `~/.orca`/`~/.orca/bots` as an empty bot list; `src/cli/interactive/project-form.ts:43` masks any non-id `resolveProject` error on step 2 as `ID_RULE`; `src/cli/interactive/bots-install-flow.ts:59` does not detect mid-prompt identity or file changes before `--apply --force`.

## Evidence Table

| Category | Evidence | Location / Command |
|---|---|---|
| Scope | 11 files, +1037/-29; base `353166a5`, head `cbd38c46` | `git diff --no-ext-diff --no-textconv --stat 353166a5425b30d761b9139c45f9a02186e59682 --` (exit 0) |
| Line budget | Source files: 51, 99, 49, 102, 143, 72 LOC (all ≤ 200) | `wc -l src/bots/bot-candidates.ts src/cli/interactive/*.ts` (exit 0) |
| Build | TypeScript compile clean | `npm run build` (exit 0) |
| Test suites | 21/0/0, 5/0/0, 14/0/0, 130/0/0, 299/0/1 (Windows skip) | `plans/reports/tester-261223-interactive-cli-phase-05.md` (exact head `cbd38c46`) |
| `--force` Update guard | Non-force dry run + `canOverwrite` + per-bot confirm + re-check before apply | `src/cli/interactive/bots-update-flow.ts:41-52,96-114,126-135` |
| `--force` Install gap | `orcaBotId` dropped; stale `hasCoordinatorAbility`; no re-check before `--apply --force` | `src/bots/bot-candidates.ts:12-18,28`; `src/cli/interactive/bots-install-flow.ts:31,59,66-69` |
| Error masking | `PATH_UNSAFE` → `[]`; non-id error → `ID_RULE` | `src/bots/bot-candidates.ts:46`; `src/cli/interactive/project-form.ts:43` |

## Unresolved Questions

1. Should Coordinator adoption bind `orcaBotId` and repeat its dry run + ability check before `--apply --force` before moving to Phase 06?
2. Should the missing flow tests (`Esc` on overwrite confirmation, post-listing `markers-corrupted`, `create`/`delete` verbs) be added in a quick Phase 05 follow-up?
