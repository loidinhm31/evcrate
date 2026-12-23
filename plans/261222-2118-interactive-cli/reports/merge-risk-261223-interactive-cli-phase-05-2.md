# Merge Risk Report (Round 2): Interactive CLI — Phase 05 (Bot Update and Install)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Base commit:** `353166a5425b30d761b9139c45f9a02186e59682` (verified commit and merge base with `HEAD`)
- **Source:** Working tree at `HEAD` `61953b73acb58ce93cea85e3108a35c901f74fdd` (`feat/interactive-cli`)
- **Tracked diff:** 11 files changed, 1213 insertions(+), 29 deletions(-) (`src/bots/bot-candidates.ts`, `src/cli/interactive/{bot-rows,bots-area,bots-install-flow,bots-update-flow,project-form}.ts`, `tests/bots/{bot-candidates,bots-kit-integration}.test.mjs`, `tests/cli/{interactive-bots,interactive-menu,orchestration-command}.test.mjs`)
- **Untracked files inspected:** `plans/reports/tester-261223-interactive-cli-phase-05-2.md` (regular file, read in full)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-05-bot-update-and-install.md`

## Visual Summary

```mermaid
flowchart LR
  BotsArea["bots-area.ts (+Update, +Install)"] --> UpdateFlow["bots-update-flow.ts + bot-rows.ts"]
  BotsArea --> InstallFlow["bots-install-flow.ts + project-form.ts + bot-candidates.ts"]
  UpdateFlow -->|"per-bot --dry-run; overwrite re-checks plan + contentSnapshot"| MainCLI["existing main() (unchanged)"]
  InstallFlow -->|"project: --dry-run/--apply; coordinator adopt: coordinatorSnapshot pre/post confirm"| MainCLI
```

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Implements all four Phase 5 tasks (`bots-update-flow`, `bots-overwrite-edits`, `bots-install-flow`, `coordinator-install-flow`), both owner-requested test additions (`tests/bots/bots-kit-integration.test.mjs:345-362`, `tests/cli/orchestration-command.test.mjs:158-167`), and all Round 1 review fixes (`src/bots/bot-candidates.ts:16,65-82`, `src/cli/interactive/bots-install-flow.ts:101-116`, `src/cli/interactive/bots-update-flow.ts:56-60,136-142`).
- Every source file stays under the 200-line limit (49–151 LOC; max 151 LOC in `src/cli/interactive/bots-update-flow.ts`), and `COORDINATOR_NEXT_STEPS` (`src/cli/interactive/bots-install-flow.ts:19-25`) matches `phase-05-bot-update-and-install.md:54` (`Targets` lands in Phase 6 on this same branch).

**Impact:** medium 👀
- Strictly additive to the interactive `Bots` menu (`src/cli/interactive/bots-area.ts:14-37`) with zero edits to frozen CLI commands, flags, exit codes, manifests, bot engine, kit files, or production dependencies.
- Introduces interactive `--apply --force` overwrite flows over private user bot homes (`SOUL.md`, `MEMORY.md`, `skills/`); well-mitigated by default-No prompts, pre-/post-confirm `orcaBotId` + `hasCoordinatorAbility` + SHA-256 `contentSnapshot` checks (`src/bots/bot-candidates.ts:65-82`), symlink/option-injection guards, `MEMORY.md` preservation, and in-lock `backupPlan` backups (`src/bots/bot-apply-transaction.ts:63-80`), leaving only an accepted residual micro-window between `contentSnapshot` and `--apply --force` (covered by the backup).

**Verification:** decent 👀
- Direct build verified: `npm run build` exited 0 on `61953b73acb58ce93cea85e3108a35c901f74fdd`.
- Independent `evc-tester` run on exact head (`plans/reports/tester-261223-interactive-cli-phase-05-2.md`): `interactive-bots.test.mjs` 28/0/0 (exit 0), `bot-candidates.test.mjs` 5/0/0 (exit 0), `orchestration-command.test.mjs` 14/0/0 (exit 0), `npm run test:bots` 130/0/0 (exit 0), `npm run test:cli` 306/0/1 (exit 0; Windows-only suite skipped), and `~/.local/state/evcrate` SHA-256 identical before/after.
- Gaps: interactive flows ran only against `createFakeTerminal` with simulated `abortSignal` (no live TTY manual run or real OS signal), Windows-only suite skipped on Linux, and minor assertion gaps remain (`bots-update-flow.ts:82` normal-update file list; `bot-rows.ts:18-20` `create`/`delete` verbs; G2/G5/line-59 edge branches).

**Rollback cost:** low ✅
- Purely additive commit on feature branch `feat/interactive-cli` with zero schema, manifest, lock, or persisted state format changes (`git revert 61953b73` is a clean two-way door).
- Runtime overwrites write timestamped backups under `stateRoot/bot-backups/` before mutating files and preserve existing `MEMORY.md` lines (`src/bots/bot-apply-transaction.ts:47-80`, `src/bots/bot-install-plan.ts:72-75`).

**Error detection:** decent 👀
- Update reports per-bot outcomes (`updated`, `overwritten` + backup path, `failed`, `declined`, `interrupted` + status command, `not run`) and `DEBUG_HINT` (`src/cli/interactive/bots-update-flow.ts:82-83,144-149`); Install surfaces `DRIFT_DETECTED` files, dry-run command, and explicit mid-prompt bot-identity or file-change refusals (`src/cli/interactive/bots-install-flow.ts:74-81,100-116`).
- Two low-impact diagnostic masking paths remain from Round 1: `src/bots/bot-candidates.ts:55` maps `PATH_UNSAFE` on symlinked `~/.orca`/`~/.orca/bots` to an empty list, and `src/cli/interactive/project-form.ts:43` reports non-id `resolveProject` errors on step 2 as `ID_RULE`.

## Evidence Table

| Category | Evidence | Location / Command |
|---|---|---|
| Scope | 11 files, +1213/-29; base `353166a5`, head `61953b73` | `git diff --no-ext-diff --no-textconv --stat 353166a5425b30d761b9139c45f9a02186e59682 --` (exit 0) |
| Line budget | Source files: 82, 99, 49, 118, 151, 72 LOC (all ≤ 200) | `wc -l src/bots/bot-candidates.ts src/cli/interactive/{bot-rows,bots-area,bots-install-flow,bots-update-flow,project-form}.ts` (exit 0) |
| Build | TypeScript compile clean | `npm run build` (exit 0) |
| Test suites | 28/0/0, 5/0/0, 14/0/0, 130/0/0, 306/0/1 (Windows skip) | `plans/reports/tester-261223-interactive-cli-phase-05-2.md` (exact head `61953b73`) |
| `--force` Update guard | Non-force dry run + `canOverwrite` + per-bot confirm + re-check with `contentSnapshot` | `src/cli/interactive/bots-update-flow.ts:47-60,96-123,134-142` |
| `--force` Install guard | `orcaBotId` retained; `coordinatorSnapshot` before `--dry-run --force`, before confirm, and after Yes | `src/bots/bot-candidates.ts:16,65-82`; `src/cli/interactive/bots-install-flow.ts:101-116` |
| Residual masking | `PATH_UNSAFE` → `[]`; non-id error → `ID_RULE` | `src/bots/bot-candidates.ts:55`; `src/cli/interactive/project-form.ts:43` |

## Unresolved Questions

None.
