# Code Review: Interactive CLI Phase 04 (Coordinator Commands & Orca Mode Command)

- **Branch:** `feat/interactive-cli`
- **Base SHA:** `248e33e886435892e143cf087b38aba67e61c481`
- **Head SHA:** `353166a5425b30d761b9139c45f9a02186e59682`
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-04-coordinator-commands.md`
- **Merge-Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-phase-04.md`
- **Score:** **9.0 / 10**

## Scope & Reviewed Files

Diff verified via `git diff --stat 248e33e886435892e143cf087b38aba67e61c481 353166a5425b30d761b9139c45f9a02186e59682` (20 files, +689 / -76 lines; 1,422 total LOC across the 10 touched `src/` files; no plan files modified per scope boundary):

- **Source (10):**
  - `src/bots/bot-template-registry.ts` (43 LOC)
  - `src/bots/bot-operations.ts` (110 LOC)
  - `src/cli/arguments.ts` (317 LOC; pre-existing >200 LOC, +7 lines; owner-settled)
  - `src/cli/bots-arguments.ts` (45 LOC)
  - `src/cli/bots-command.ts` (64 LOC)
  - `src/cli/dispatch.ts` (474 LOC; pre-existing >200 LOC, +5 lines; owner-settled)
  - `src/cli/main.ts` (72 LOC)
  - `src/cli/orchestration-command.ts` (54 LOC, new)
  - `src/cli/orchestration-mode-seed.ts` (70 LOC)
  - `src/cli/output.ts` (173 LOC)
- **Kit Docs (1):**
  - `bots/orca/coordinator/README.md`
- **Tests (9):**
  - `tests/bots/bot-operations.test.mjs`
  - `tests/bots/bot-template-loader.test.mjs`
  - `tests/bots/bots-kit-integration.test.mjs`
  - `tests/bots/bots-test-helpers.mjs`
  - `tests/cli/arguments.test.mjs`
  - `tests/cli/bots-arguments.test.mjs`
  - `tests/cli/bots-cli.test.mjs`
  - `tests/cli/orchestration-command.test.mjs` (new)
  - `tests/cli/package-smoke.test.mjs`
- **Supporting context inspected (unchanged):** `bots/orca/coordinator/{template.json,SOUL.md,memory-seed.md}`, `.evcrate/source/.claude/scripts/orchestration-mode.cjs`, `src/bots/{bot-install-plan,bot-inventory,bot-update-plan,bot-manifest}.ts`, `src/context/{invocation-context,path-resolution,target-registry}.ts`, `src/filesystem/{hashing,paths}.ts`, `src/protocol/json.ts`, `src/errors/control-plane-error.ts`, `src/scopes/identity.ts`, `tests/bots/bot-change-plan.test.mjs`, `plans/reports/tester-261223-interactive-cli-phase-04.md`.

## Show-Me Visual

```mermaid
flowchart LR
  CLI["parseArguments (src/cli/arguments.ts)"]
  CLI -->|bots install/list/status/update| BA["validateBotsOptions (bots-arguments.ts)"]
  CLI -->|orchestration set| OA["validateOrchestrationOptions (orchestration-command.ts)"]
  BA -->|templateNeedsProject| REG["BOT_TEMPLATES (bot-template-registry.ts)"]
  BA --> BC["runBotsCommand (bots-command.ts)"]
  BC --> BO["installBot / updateBots (bot-operations.ts)"]
  BO -->|needsProject vs project:null| REG
  OA --> DISP["dispatchInvocation (dispatch.ts)"]
  DISP --> OC["runOrchestrationCommand (orchestration-command.ts)"]
  OC -->|reuse atomic hard-link seed| SEED["seedOrchestrationMode (orchestration-mode-seed.ts)"]
  OC -->|preserved -> bounded UTF-8/JSON read| RM["readMode (16 KiB, no BOM)"]
  OC --> OUT["orchestrationText / JSON (output.ts)"]
```

```diff
 src/bots/
   bot-template-registry.ts   # register orca-coordinator (needsProject: false); drop UNBUNDLED_TEMPLATES
   bot-operations.ts          # InstallOptions.project: ProjectInputs | null; guard mismatch
 src/cli/
   bots-arguments.ts          # require/forbid project options via templateNeedsProject(template)
   bots-command.ts            # build nullable project input from options
+  orchestration-command.ts   # evcrate orchestration set (validate, seed, readMode, result)
   orchestration-mode-seed.ts # export orchestrationModeRoot/Path + seedOrchestrationMode
   arguments.ts / dispatch.ts / main.ts / output.ts  # wire orchestration set & text rendering
 bots/orca/coordinator/README.md  # rewrite Install/Update around evcrate bots + orchestration set
```

## Overall Assessment

Clean, minimal, security-conscious implementation matching phase-04 requirements and `plan.md` interface changes 2, 3, and 4. Frozen interfaces (`publish --orchestration-mode`, `orca-project-bot` manifests/hashes/outputs, manifest `schemaVersion: 1`, existing flags/exit codes) remain intact. TypeScript typecheck (`npx tsc --noEmit -p tsconfig.json`, exit 0) and `git diff --check` (exit 0) pass cleanly alongside independent tester results (`npm run build` exit 0, `orchestration-command.test.mjs` 14/14, `test:bots` 124/124, `test:cli` 278/278 + 1 Windows-only skip, `orchestration-mode.test.mjs` 15/15). Zero critical or high defects found; two medium warnings and three low suggestions noted below.

## Critical Issues

None.

## Warnings (Medium)

1. **`readMode` accepts invalid `orchestration.json` schemas that `orchestration-mode.cjs` rejects** — `src/cli/orchestration-command.ts:22-37` (vs `.evcrate/source/.claude/scripts/orchestration-mode.cjs:203-239`)
   - `readMode` enforces 16 KiB cap, fatal UTF-8 without BOM, valid JSON without duplicate keys, plain object root, and `mode` in `{"native","orca"}`. It does not validate unknown top-level keys, depth `<= 4`, or the `workers` route schema (`default`, `classes`, `roles`, string-only values).
   - **Failure scenario:** User edits `~/.evcrate/orchestration.json` with a typo key or invalid worker value (e.g., `{"mode":"orca","worker":{"roles":{}}}` or `"model": 123`) and runs `evcrate orchestration set --orchestration-mode orca`. CLI exits `0` (`ok`), giving false confidence while `orchestration-mode.cjs` fails closed with `CONFIG_INVALID` (exit 1) when the Coordinator dispatches a role.
   - **Note:** Matches phase-04's mode table wording ("Not valid JSON, or no valid mode"); still worth tightening or sharing schema validation if future phases rely on `orchestration set` as a config health check.

2. **Direct CLI coverage missing for `bots update --template orca-coordinator`** — `src/cli/bots-command.ts:24-27,41-44`, `src/bots/bot-operations.ts:79-86`, `tests/bots/bots-kit-integration.test.mjs:276-364`
   - `plan.md` Interface change 2 specifies `bots install|update|list --template orca-coordinator` works. Tests execute `bots list --template orca-coordinator`, `bots update --all`, and `bots update --name`, plus `bots update --all --template nope`, but never `bots update --all --template orca-coordinator` (or `--name <bot> --template orca-coordinator`).
   - **Failure scenario:** A regression in `bots-command.ts:25` or `selectBots` (`src/bots/bot-operations.ts:84`) that mis-filters `orca-coordinator` (e.g., failing to skip a drifted `orca-project-bot` when updating only `--template orca-coordinator`) would not be caught by `test:bots` or `test:cli`. Code inspection confirms current logic is sound.

## Suggestions (Low)

1. **`--project-root` silently ignored when `--scope` defaults to `home`** — `src/cli/orchestration-command.ts:10-12`, `src/cli/orchestration-mode-seed.ts:12-14`
   - **Failure scenario:** Operator intending to configure a workspace runs `evcrate orchestration set --orchestration-mode orca --project-root /srv/acme` forgetting `--scope project`; command exits `0` (`applied`) and silently writes `~/.evcrate/orchestration.json` instead of `/srv/acme/.evcrate/orchestration.json`. Behavior intentionally matches `publish`; document `--scope project` pairing clearly in phase 7 docs.

2. **Small test gaps: project-scope conflict TTY text & unbuilt-package proof** — `tests/cli/orchestration-command.test.mjs:96-105,158-167,178-200`, `src/cli/output.ts:112-118`, `src/context/invocation-context.ts:154-198`
   - **Failure scenario:** (a) A scope-specific refactor in `orchestrationText` (`output.ts:112-118`) altering project-scope conflict text would pass tests since TTY conflict text is only asserted for `home`; (b) a future change in `resolveInvocationContext` eagerly reading `.evcrate/build-manifest*.json` would break `orchestration set` in unbuilt checkouts without `orchestration-command.test.mjs` detecting it (since `run()` uses the built `repositoryRoot`).

3. **Minor `O_NONBLOCK` parity gap in `readBoundedFile`** — `src/cli/orchestration-command.ts:27`, `src/filesystem/hashing.ts:86-95`
   - **Failure scenario:** Under a narrow local TOCTOU race replacing a regular `orchestration.json` with a FIFO between `assertRegularFile` (`lstatSync`) and `openSync`, `readBoundedFile` could block (whereas `orchestration-mode.cjs:142` passes `O_NONBLOCK`). Reusing `readBoundedFile` is sound DRY; no change needed unless hardening `readBoundedFile` globally.

## Context Pack Points Judged

| # | Reported Point | Verdict | Rationale & Citation |
|---|---|---|---|
| 1 | Implementer: `orchestration set` accepts `--state-home`, `--timeout`, `--protocol-version`, `--debug` | **Dismiss** | Matches existing global CLI flags (`src/cli/bots-arguments.ts:14`, `src/cli/arguments.ts:171-180`); adds no new flag; `--debug` surfaces validation detail (`src/cli/orchestration-command.ts:30,34`). |
| 2 | Implementer: `--project-root` with home scope accepted without effect, as for publish | **Suggestion (Low)** | Matches `publish` (`src/cli/dispatch.ts:244,428`) and shared test harnesses, but creates UX footgun if user forgets `--scope project` (`src/cli/orchestration-mode-seed.ts:12-14`). |
| 3 | Implementer: in a project, command creates missing `.evcrate` folder | **Dismiss** | Required to write `<project-root>/.evcrate/orchestration.json`; reuses `seedOrchestrationMode` (`src/cli/orchestration-mode-seed.ts:20-26`) with `assertNoSymlinkAncestors` + `assertRealDirectory` before/after `mkdirSync(0o700)`. |
| 4 | Implementer: BOM, duplicate key, invalid UTF-8, or >16 KiB is `VALIDATION_INVALID` | **Dismiss** | Exact match to `orchestration-mode.cjs:10,178-198`, phase-04 mode table, and `docs/code-standards.md`; OS I/O errors (`syscall !== undefined`) and `PATH_UNSAFE` are preserved (`src/cli/orchestration-command.ts:29`). |
| 5 | Implementer: `installBot` rejects template/project mismatch with `VALIDATION_INVALID` | **Dismiss** | Required by phase-04 Architecture (`src/bots/bot-operations.ts:67-71`); runs after `loadRegisteredTemplate` so unknown IDs keep `CAPABILITY_UNSUPPORTED`. |
| 6 | Tester: conflict text asserted for home scope only; project asserts JSON only | **Suggestion (Low)** | `orchestrationText` (`src/cli/output.ts:112-118`) is scope-agnostic and project `payload.path` is verified (`tests/cli/orchestration-command.test.mjs:96-105`), so risk is low; 2-line TTY assertion closes gap. |
| 7 | Tester: `bots update --template orca-coordinator` not run directly; only `--all` and `--name` | **Warning (Medium)** | Direct requirement of `plan.md` Interface change 2; implementation is correct (`src/cli/bots-command.ts:25`, `src/bots/bot-operations.ts:84`), but missing direct integration test. |
| 8 | Tester: reads no build and takes no lock shown by diff reading only | **Suggestion (Low)** | Partially empirical: `existsSync(env.state) === false` (`tests/cli/orchestration-command.test.mjs:78`) proves no state/lock created and `failingHandler` proves no publish call; `resolveInvocationContext` reads only `.evcrate/targets/manifest.json`, not `build-manifest*.json`, though an unbuilt-`packageRoot` test would lock this in. |
| 9 | Tester: publish backup warning in `bots/orca/coordinator/README.md` not compared with earlier wording | **Dismiss** | Verified byte-for-byte identical via `git diff 248e33e8..353166a5 -- bots/orca/coordinator/README.md:57-65`; only step numbering (4 -> 3) and splitting out `orchestration set` (step 4) changed per plan. |

## Positive Observations

- Single source of truth: `templateNeedsProject` (`src/bots/bot-template-registry.ts:24-26`) drives both CLI parsing (`src/cli/bots-arguments.ts:38`) and library validation (`src/bots/bot-operations.ts:67`), using `Object.hasOwn` against prototype keys (`__proto__`).
- Zero duplication on mode-file writes: `orchestration-command.ts` reuses `seedOrchestrationMode` (`mkdtempSync` + `wx` + atomic `linkSync` + `syncDirectory`) directly from `src/cli/orchestration-mode-seed.ts`.
- Terminal safety: `orchestrationText` (`src/cli/output.ts:112-118`) strips control chars via `printable()` on all lines including `payload.path`.
- Modular sizing: all newly created and phase-touched source files (other than pre-existing `arguments.ts`/`dispatch.ts`, owner-settled) stay well under 200 LOC.
- Thorough error classification: `readMode` (`src/cli/orchestration-command.ts:29`) cleanly separates `PATH_UNSAFE`, `VALIDATION_INVALID`, and raw OS I/O errors (`syscall !== undefined` -> `INTERNAL_ERROR`).

## Merge Risk Summary (`--assess-only`)

Full report: `plans/reports/merge-risk-261223-interactive-cli-phase-04.md`.

**Merge risk: low**

**Alignment:** good ✅
- All 20 changed files stay within phase-04 task `allowed_files` (`plans/261222-2118-interactive-cli/phase-04-coordinator-commands.md:83-107`) and implement `plan.md` Interface changes 2, 3, and 4 without touching frozen interfaces or phases 5–8; `bots/orca/coordinator/README.md:57-65` retains the publish backup warning verbatim.

**Impact:** small ✅
- Scoped to CLI arg/dispatch/output wiring (`src/cli/`), bot template registry/install validation (`src/bots/`), kit README, and focused tests (`20 files, +689/-76`); zero dependency changes (`package.json` untouched), no auth/secrets/publication-lock/schema changes.
- `bots update --all` now includes installed Coordinator bots (`src/bots/bot-operations.ts:79-86`), so local edits in a Coordinator halt `--all` with `DRIFT_DETECTED` before any writes (documented in phase-04 Risk Assessment).

**Verification:** decent 👀
- Direct checks: `npx tsc --noEmit -p tsconfig.json` (exit 0), `git diff --check` (exit 0). Independent tester (`plans/reports/tester-261223-interactive-cli-phase-04.md` on `353166a5`): `npm run build` (exit 0), `orchestration-command.test.mjs` (14/14), `npm run test:bots` (124/124), `npm run test:cli` (278/278, 1 Windows-only skip), `orchestration-mode.test.mjs` (15/15).
- Gaps: `bots update --template orca-coordinator` not directly tested; project-scope conflict TTY text not asserted; full `npm test` / `release:check` / `distribute:check` deferred to phase 8; direct bin check blocked by local build-folder hook.

**Rollback cost:** low ✅
- Clean two-way door on `feat/interactive-cli` (single commit `353166a5`); no data migration, no manifest `schemaVersion` bump, `orchestration set` never overwrites existing `orchestration.json` (`src/cli/orchestration-mode-seed.ts:29-46`), and `bots install --force` writes backups before replacing files. (An older binary rejects `project: null` manifests if rolled back after installing a Coordinator, per `plan.md` Interface change 3.)

**Error detection:** decent 👀
- Fail-closed error handling across symlinks (`PATH_UNSAFE`), malformed JSON/BOM/duplicate keys/oversized files (`VALIDATION_INVALID`), mode conflicts (`conflict`, exit 4), and OS I/O errors (`INTERNAL_ERROR`) with no swallowed exceptions (`src/cli/orchestration-command.ts:22-37`).
- Gap: `readMode` (`src/cli/orchestration-command.ts:22-37`) checks only `mode` on valid JSON objects and does not validate unknown top-level keys or `workers` routes enforced by `.evcrate/source/.claude/scripts/orchestration-mode.cjs:203-239`, so malformed `workers` configs pass `orchestration set` (`ok`) and fail only at Coordinator dispatch time; `--project-root` with default `home` scope writes HOME silently.

## Verification & Metrics

- `git diff --stat 248e33e886435892e143cf087b38aba67e61c481 353166a5425b30d761b9139c45f9a02186e59682`: 20 files changed, 689 insertions(+), 76 deletions(-).
- `git diff --check 248e33e886435892e143cf087b38aba67e61c481 353166a5425b30d761b9139c45f9a02186e59682`: exit 0.
- `npx tsc --noEmit -p tsconfig.json`: exit 0 (0 type errors).
- `npm run lint`: echo-only in this repo (`docs/code-standards.md`).
- Could not check directly: built CLI bin exit codes (naming build-output folder in shell is denied by local hook; `tests/bots/bots-kit-integration.test.mjs:403-410` exercises the built CLI in-process via `spawnSync` during `npm run test:bots`).

## Unresolved Questions

- Should `readMode` (`src/cli/orchestration-command.ts:22-37`) remain mode-only per phase-04's table, or also validate unknown top-level keys and `workers` routes to match `orchestration-mode.cjs`?
- Should a test for `bots update --all --template orca-coordinator` (and project-scope conflict TTY text) be added now or bundled into phase 5/8?
