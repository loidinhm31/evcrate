# Merge Risk Assessment: Interactive CLI Phase 04

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Explicit Base Ref:** `248e33e886435892e143cf087b38aba67e61c481` (verified commit)
- **Merge Base:** `248e33e886435892e143cf087b38aba67e61c481`
- **Source:** Working tree at `HEAD` `353166a5425b30d761b9139c45f9a02186e59682` (`feat/interactive-cli`), zero tracked uncommitted diffs
- **Untracked Files Inspected:** `plans/reports/tester-261223-interactive-cli-phase-04.md` (read in full; regular file)
- **Diff Stat:** 20 files changed, 689 insertions(+), 76 deletions(-)
- **Alignment Context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-04-coordinator-commands.md`
- **Evidence Gap:** Process-level packaged bin invocation was not run directly because a local hook forbids shell commands naming the build-output folder; full release suites (`npm test`, `release:check`, `distribute:check`) are deferred to phase 8.

## Visual Summary

```mermaid
flowchart LR
  Args["parseArguments (src/cli/arguments.ts)"]
  Args -->|bots *| BotsArgs["validateBotsOptions (bots-arguments.ts)"]
  Args -->|orchestration set| OrchArgs["validateOrchestrationOptions (orchestration-command.ts)"]
  BotsArgs -->|templateNeedsProject| Reg["BOT_TEMPLATES (bot-template-registry.ts)"]
  BotsArgs --> BotsCmd["runBotsCommand (bots-command.ts)"]
  BotsCmd --> BotsOps["installBot / updateBots (bot-operations.ts)"]
  BotsOps -->|project: null guard| Reg
  OrchArgs --> Dispatch["dispatchInvocation (dispatch.ts)"]
  Dispatch --> OrchCmd["runOrchestrationCommand (orchestration-command.ts)"]
  OrchCmd --> Seed["seedOrchestrationMode (orchestration-mode-seed.ts)"]
  OrchCmd --> Read["readMode (16 KiB, fatal UTF-8, no BOM)"]
  OrchCmd --> Output["orchestrationText / JSON (output.ts)"]
```

```diff
 bots/orca/coordinator/README.md       # Install/Update rewritten for evcrate bots + orchestration set
 src/bots/bot-template-registry.ts     # add orca-coordinator (needsProject: false); drop UNBUNDLED_TEMPLATES
 src/bots/bot-operations.ts            # InstallOptions.project nullable; validate mismatch
 src/cli/bots-arguments.ts             # project options gated by templateNeedsProject(template)
 src/cli/bots-command.ts               # construct nullable project input
+src/cli/orchestration-command.ts      # new `evcrate orchestration set` command
 src/cli/orchestration-mode-seed.ts    # export root/path/seed helpers for reuse
 src/cli/{arguments,dispatch,main,output}.ts  # wire command + text rendering
 tests/{bots,cli}/* (9 files)          # coordinator CLI/kit tests + orchestration-command suite
```

## Risk Card

**Merge risk: low**

**Alignment:** good ✅
- All 20 changed files stay within phase-04 `allowed_files` (`plans/261222-2118-interactive-cli/phase-04-coordinator-commands.md:83-107`) and deliver `plan.md` Interface changes 2, 3, and 4 without modifying frozen interfaces or phases 5–8.
- `bots/orca/coordinator/README.md:57-65` retains the publish backup warning and loop verbatim from `248e33e8`.
- Behavior assumption documented: `orchestration set` accepts global CLI flags (`--state-home`, `--timeout`, `--protocol-version`, `--debug`) and ignores `--project-root` under `home` scope, matching `publish`.

**Impact:** small ✅
- Contained blast radius (`20 files, +689/-76`) limited to CLI option parsing/dispatch/rendering, bot template registration/install validation, kit README, and tests; zero changes to `package.json`, auth, secrets, publication locks, or manifest schema versions.
- Existing `publish --orchestration-mode` and `orca-project-bot` flows verified unchanged (`tests/integration/orchestration-mode.test.mjs` 15/15; `tests/bots/bots-kit-integration.test.mjs` project-bot snapshot checks).
- Expected operational shift (documented in phase-04 Risk Assessment): `evcrate bots update --all` now includes evcrate-installed Coordinator bots (`src/bots/bot-operations.ts:79-86`), halting the run with `DRIFT_DETECTED` if a Coordinator has local edits.

**Verification:** decent 👀
- Direct checks on `353166a5`: `npx tsc --noEmit -p tsconfig.json` (exit 0) and `git diff --check 248e33e8..353166a5` (exit 0).
- Independent tester (`plans/reports/tester-261223-interactive-cli-phase-04.md` on `353166a5`): `npm run build` (exit 0), `node --test tests/cli/orchestration-command.test.mjs` (14/14), `npm run test:bots` (124/124), `npm run test:cli` (278/278, 1 Windows-only skip), `node --test tests/integration/orchestration-mode.test.mjs` (15/15).
- Gaps capping verdict: `bots update --template orca-coordinator` is not run directly (only `--all` and `--name`); project-scope conflict TTY text is not asserted (`tests/cli/orchestration-command.test.mjs:96-105,158-167`); full `npm test` / `release:check` / `distribute:check` deferred to phase 8; direct bin invocation blocked by local build-folder hook.

**Rollback cost:** low ✅
- Two-way door on `feat/interactive-cli`: reverting `353166a5` cleanly restores prior CLI and README behavior with no migrations or schema-version bumps.
- Runtime writes are non-destructive: `seedOrchestrationMode` (`src/cli/orchestration-mode-seed.ts:29-46`) never overwrites an existing `orchestration.json`, and `bots install --force` backs up replaced files under `<state-home>/bot-backups/`. Note: an older `evcrate` binary rejects `project: null` manifests if rolled back after installing a Coordinator (`plan.md` Interface change 3).

**Error detection:** decent 👀
- Fail-closed handling with no swallowed errors: symlinks/non-regular files -> `PATH_UNSAFE` (exit 3), invalid JSON/BOM/duplicate keys/oversized files -> `VALIDATION_INVALID` (exit 3), mode mismatch -> `conflict` (exit 4), OS I/O errors (`syscall !== undefined`) -> `INTERNAL_ERROR` (exit 6) (`src/cli/orchestration-command.ts:22-37`, `src/cli/orchestration-mode-seed.ts:19-49`).
- Gaps: `readMode` (`src/cli/orchestration-command.ts:22-37`) validates only `mode` on valid JSON objects and does not enforce the strict `workers` / unknown-key schema of `.evcrate/source/.claude/scripts/orchestration-mode.cjs:203-239`, so invalid `workers` entries pass `orchestration set` (`ok`) and fail later at Coordinator dispatch; passing `--project-root` without `--scope project` silently writes to HOME (`src/cli/orchestration-mode-seed.ts:12-14`).

## Evidence Table

| Category | Verdict | Evidence Cited |
|---|---|---|
| Alignment | good ✅ | `git diff --stat 248e33e8..353166a5` (20 files); `phase-04-coordinator-commands.md:83-107`; `plan.md` Interface changes 2–4; `bots/orca/coordinator/README.md:57-65` |
| Impact | small ✅ | `src/bots/{bot-template-registry,bot-operations}.ts`; `src/cli/{arguments,bots-arguments,bots-command,dispatch,main,orchestration-command,orchestration-mode-seed,output}.ts`; `package.json` unchanged |
| Verification | decent 👀 | `npx tsc --noEmit -p tsconfig.json` (exit 0); `git diff --check` (exit 0); `plans/reports/tester-261223-interactive-cli-phase-04.md` (`build` 0, `orchestration-command` 14/14, `test:bots` 124/124, `test:cli` 278/278 + 1 skip, `orchestration-mode` 15/15); gaps in `bots-cli.test.mjs`, `orchestration-command.test.mjs` |
| Rollback cost | low ✅ | Single commit `353166a5`; `src/cli/orchestration-mode-seed.ts:29-46` (hard-link create-only); `src/bots/bot-manifest.ts` unchanged (`schemaVersion: 1`) |
| Error detection | decent 👀 | `src/cli/orchestration-command.ts:22-37`; `src/cli/output.ts:112-118`; `.evcrate/source/.claude/scripts/orchestration-mode.cjs:203-239`; `src/cli/orchestration-mode-seed.ts:12-14` |

## Unresolved Questions

- Should `readMode` (`src/cli/orchestration-command.ts:22-37`) also validate unknown top-level keys and `workers` routes to match `orchestration-mode.cjs`?
- Should direct test coverage for `bots update --all --template orca-coordinator` and project-scope conflict TTY text be added before phase 5 or during phase 8?
