# Code Review: Interactive CLI Phase 06 (Publish, Recovery, Orca Mode)

**Score: 8.0 / 10**

- **Base SHA:** `61953b73acb58ce93cea85e3108a35c901f74fdd`
- **Head SHA:** `90495fd210ecceea99c0b0641f30ff6b50c153e9` (branch `feat/interactive-cli`)
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`
- **Diff:** 15 files changed, 1,306 insertions(+), 12 deletions(-)
- **Merge Risk:** **medium** (full card below and in `plans/reports/merge-risk-261223-interactive-cli-phase-06.md`)

## Scope & Reviewed Files

Modified/created files in diff (`61953b73..90495fd2`):
1. `src/distribution/publication.ts` (+5/-5 — `export` keyword added to 5 existing functions only)
2. `src/distribution/index.ts` (+7/-1 — explicit re-exports preserving identical entry-point surface)
3. `src/distribution/publication-installed-targets.ts` (62 lines)
4. `src/cli/interactive/replaced-settings.ts` (25 lines)
5. `src/cli/interactive/publish-summary.ts` (92 lines)
6. `src/cli/interactive/publish-flow.ts` (173 lines)
7. `src/cli/interactive/recover-flow.ts` (64 lines)
8. `src/cli/interactive/targets-area.ts` (36 lines)
9. `src/cli/interactive/orca-mode-flow.ts` (77 lines)
10. `src/cli/interactive/main-menu.ts` (+2/-1, 51 lines)
11. `tests/distribution/publication-installed-targets.test.mjs` (191 lines)
12. `tests/cli/interactive-targets.test.mjs` (553 lines)
13. `tests/cli/interactive-bots.test.mjs` (+14 — owner-requested outdated-bot file-list test)
14. `tests/cli/interactive-entry.test.mjs` (+1/-1 — extra Down key for new `Targets` row)
15. `tests/cli/interactive-menu.test.mjs` (+4/-4 — `Targets` row in menu assertions)

Cross-checked context files: `src/distribution/publication-inventory.ts`, `src/distribution/publication-plan.ts`, `src/distribution/publication-recovery.ts`, `src/distribution/managed-json.ts`, `src/distribution/pi-settings.ts`, `src/distribution/shared-json.ts`, `src/protocol/publication-payloads.ts`, `src/cli/dispatch.ts`, `src/cli/arguments.ts`, `src/cli/orchestration-mode-seed.ts`, `src/cli/orchestration-command.ts`, `src/cli/vscode-settings-registration.ts`, `src/cli/vscode-settings-prompt.ts`, `src/cli/interactive/command-bridge.ts`, `src/cli/interactive/list-prompts.ts`, `src/cli/interactive/line-prompts.ts`, `src/cli/interactive/menu-terminal.ts`, `src/bots/bot-inventory.ts`, `.evcrate/targets/*/manifest.json`, `package.json`, `docs/upgrade-backup-and-leftover-guidance.md`, `docs/code-standards.md`, `plans/reports/tester-261223-interactive-cli-phase-06.md`.

## Show-Me Visual

```mermaid
flowchart TD
    Main["main-menu.ts (Bots | Targets | Quit)"] --> Targets["targets-area.ts (Linux check)"]
    Targets -->|"non-Linux"| Disabled["All 3 entries disabled: supported on Linux only"]
    Targets -->|"Publish"| Scope["chooseDestination (Home / Project, checkout disabled)"]
    Targets -->|"Recover"| RecFlow["recover-flow.ts -> confirm -> recover"]
    Targets -->|"Orca mode"| OrcaEntry["orca-mode-flow.ts -> confirm -> orchestration set"]

    Scope --> Installed["publication-installed-targets.ts (read-only marker/journal)"]
    Installed -->|"RECOVERY_FAILED"| RecFlow
    Installed --> Check["checkHarnesses: 7-target dry-run -> per-harness fallback"]
    Check -->|"RECOVERY_FAILED"| RecFlow
    Check --> Pick["selectMany (preselect installed + changes; disable conflicts/errors)"]
    Pick --> Preview["previewSelection: dry-run selected -> replaced settings, deletions, leftovers"]
    Preview -->|"conflict / error"| Abort["Stop: Nothing was published"]
    Preview --> OrcaQ["askOrcaMode (home + Coordinator + no mode file)"]
    OrcaQ --> Confirm["confirm default No -> publish --apply [--orchestration-mode orca]"]
```

```diff
 src/
 ├── distribution/
 │   ├── index.ts                          # explicit re-exports from publication.ts (frozen API)
 │   ├── publication.ts                    # +export on 5 existing helper functions only
+│   └── publication-installed-targets.ts  # read-only installed-harness reader (v1/v2/v3 markers)
 └── cli/interactive/
     ├── main-menu.ts                      # +targetsArea in AREAS
+    ├── targets-area.ts                   # Targets submenu + non-Linux disable guard
+    ├── publish-flow.ts                   # dry-run, fallback, preview, confirm, apply
+    ├── publish-summary.ts                # counts, preselection, replaced settings, leftovers
+    ├── replaced-settings.ts              # home/project whole-file replaced settings table
+    ├── recover-flow.ts                   # destination picker + confirm -> recover
+    └── orca-mode-flow.ts                 # publish question + standalone orchestration set entry
```

## Overall Assessment

Well-structured, concise phase implementation adhering cleanly to YAGNI/KISS/DRY, the 200-line source cap (max 173 lines in `publish-flow.ts`), frozen package entry-point exports, non-destructive default-No confirmations, and command-bridge reuse. No critical security, data-loss, or compatibility defects found. Two edge-case correctness/error-handling warnings (`lstatSync` crash on non-directory/unreadable `~/.evcrate`, legacy Python v1 marker divergence) and one test-coverage warning (real-engine menu coverage stops at 1 harness) should be reviewed before sign-off.

## Critical Issues

None.

## Warnings

### W1. Unhandled `lstatSync` error (`ENOTDIR`/`EACCES`) in `orcaModeReason` and `askOrcaMode` crashes Targets menu
- **Location:** `src/cli/interactive/orca-mode-flow.ts:19-34`, `src/cli/interactive/orca-mode-flow.ts:53`, `src/cli/interactive/targets-area.ts:27`
- **Failure scenario:** `exists(path)` calls `lstatSync(path, { throwIfNoEntry: false })`, which suppresses only `ENOENT`. If `~/.evcrate` is a regular file (`ENOTDIR`, verified via `node -e "fs.lstatSync('/dev/null/child', { throwIfNoEntry: false })"`) or lacks traverse permission (`EACCES`), `lstatSync` throws a raw `NodeJS.ErrnoException`. `orcaModeReason` catches only `ControlPlaneError` (`orca-mode-flow.ts:31`) and rethrows; because `targetsArea.open` runs `action.disabledReason?.(context)` before drawing the submenu (`targets-area.ts:27`), opening **Targets** crashes the entire interactive CLI (blocking even project-scope Publish and Recover). `askOrcaMode` (`orca-mode-flow.ts:53`) calls `exists(modeFile(...))` without any `try/catch`, crashing home publish right before confirmation. In addition, `exists()` does not call `assertNoSymlinkAncestors(dirname(path))`: if `~/.evcrate` is a symlink containing `orchestration.json`, `orcaModeReason` reports `"already set, edit ..."` instead of `"error PATH_UNSAFE"` (no write bypass since `orchestration set` still fails closed).
- **Recommended fix:** Validate `assertNoSymlinkAncestors(dirname(path))` before `lstatSync` and translate non-`ENOENT` `ErrnoException` (`ENOTDIR`, `EACCES`, etc.) into `ControlPlaneError('PATH_UNSAFE')` inside a small helper used by both `orcaModeReason` and `askOrcaMode`.

### W2. Legacy Python v1 HOME release markers diverge between `installedPublicationTargets` and `publishDryRun`
- **Location:** `src/distribution/publication-installed-targets.ts:39-50` vs `src/distribution/publication.ts:286-295,826-840` and `src/distribution/publication-plan.ts:250-289`
- **Failure scenario:** `readOptionalPublicationMarker` still accepts legacy Python v1 markers (`schema_version: 1`, `transaction_type: undefined`, `src/distribution/publication-inventory.ts:394`). When such a marker has `status: 'in_progress'`, `publishDryRun` -> `createPublicationPlan` -> `legacyOwnership` throws `PUBLICATION_FAILED`, whereas `homeOwnership` skips both branches (`hasPhases` and `transaction_type === 'target-publication'`) and `homePriorOwnership` returns `{}`. Consequently, `orcaModeReason` (`orca-mode-flow.ts:28`) reports `"publish a harness first"` instead of `"error PUBLICATION_FAILED"`. For a `status: 'complete'` Python v1 marker with `managed_paths`, `installedPublicationTargets` returns `[]` (listing installed harnesses as `not installed`), while `publishDryRun` treats their files as prior owned paths.
- **Recommended fix:** Handle `marker !== null && marker.schema_version === 1 && marker.transaction_type === undefined` in `homeOwnership`: reject `status !== 'complete' && status !== 'recovered' && status !== 'none'` with `PUBLICATION_FAILED` (matching `publishDryRun`), and either map `managed_paths` via target home bindings or document/reject unsupported legacy markers consistently.

### W3. Real-engine menu tests omit two-harness publish (Success Criterion 1), project-scope publish, and recovery
- **Location:** `tests/cli/interactive-targets.test.mjs:238-271`, `tests/cli/interactive-targets.test.mjs:369-388`, `tests/cli/interactive-targets.test.mjs:414-443`, `tests/cli/interactive-targets.test.mjs:463-496`
- **Failure scenario:** Phase 06 Success Criterion 1 requires publishing two chosen harnesses from `evcrate` alone in a temporary home, seeing replaced settings files first. `interactive-targets.test.mjs:414-443` runs the real engine only for one harness (`claude`); two-harness (`claude,pi`), project-scope, and `recover` menu paths all use `fakeEngine`. A regression in real multi-target summary/settings formatting, project-scope CLI output formatting, or real `recover` execution inside the menu loop would bypass `interactive-targets.test.mjs` (partially mitigated by `npm run test:publication` and tester manual CLI checks).
- **Recommended fix:** Extend the real-engine menu test (or add one) to publish two harnesses (e.g. `claude` + `codex` with pre-existing `.claude/settings.json` and `.codex/config.toml`) to a temp home; consider a real project publish + real interrupted-journal recovery smoke test here or in Phase 8.

## Suggestions

### S1. Add Esc / Ctrl-C tests for secondary confirmation prompts
- **Location:** `tests/cli/interactive-targets.test.mjs:463-553` (code at `src/cli/interactive/publish-flow.ts:154-155`, `src/cli/interactive/recover-flow.ts:53-56`, `src/cli/interactive/orca-mode-flow.ts:65-70`)
- **Failure scenario:** If a future refactor drops `answer.kind === 'interrupt'` or `'back'` checks on `askOrcaMode`, `recoverDestination`, or `orcaModeFlow`, Esc/Ctrl-C could accidentally proceed or hang instead of aborting cleanly. Current code handles all three correctly via shared `confirm()`, so risk is low, but direct test coverage would lock it in.

### S2. Concurrent `orchestration.json` creation causes misleading roles hint after `publish --apply`
- **Location:** `src/cli/interactive/publish-flow.ts:163-168` + `src/cli/orchestration-mode-seed.ts:59-62`
- **Failure scenario:** If `~/.evcrate/orchestration.json` is created with `{"mode":"native"}` while `Publish N harness(es)?` is open, `seedPublishedOrchestrationMode` preserves the file, writes a notice to stderr, and returns `undefined` (exit 0). `publish-flow.ts:168` sees `exitCode === 0 && orcaMode.value` and prints `Orca mode still needs workers.roles: set it in ...` even though Orca mode was not activated. Narrow TOCTOU race; low priority.

### S3. `hasCoordinator` treats `identity-mismatch` Coordinator as installed
- **Location:** `src/cli/interactive/orca-mode-flow.ts:45-47` (states defined in `src/bots/bot-inventory.ts:17`)
- **Failure scenario:** If a Coordinator bot folder was taken over by another Orca bot (`state === 'identity-mismatch'`), `bot.state !== 'missing' && bot.state !== 'orphan'` still returns `true`, prompting the user to turn on Orca mode for a broken/replaced Coordinator. Excluding `identity-mismatch` matches `bot-rows.ts:45`.

### S4. Minor duplicate context/marker reads and comment/wording precision
- **Location:** `src/cli/interactive/publish-flow.ts:35-40,58,101,127,140-141`, `src/cli/interactive/publish-summary.ts:47`
- **Failure scenario:** (a) `publishFlow` resolves `commandContext` twice (`publish-flow.ts:58,127`) and `listNotes` re-reads the HOME marker via `orcaModeReason` (`publish-flow.ts:101`) right after `readInstalled` read it; minor wasted I/O. (b) `publish-flow.ts:38-39` (`readPreview`) assumes `result` is defined whenever `exitCode === 0`; adding `|| result === undefined` guards against future bridge changes. (c) `publish-summary.ts:47` comment mentions only `merge-update`, whereas Copilot's `managed-json-v1` emits `update` while merging keys — mentioning that prevents accidental addition of `.copilot/settings.json` to `REPLACED_SETTINGS`. (d) `publish-flow.ts:141` reason `'this is an evcrate checkout'` also fires inside an unpacked installed package folder; `'this is an evcrate checkout or package'` is exact.

## Context Pack Points Judged

| Source & Point | Judgment | Evidence & Rationale |
|---|---|---|
| **Implementer:** Only real publish in menu tests is `claude` to temp home; real project publish & real recovery through menu not covered E2E | **Warning (W3)** | Confirmed at `tests/cli/interactive-targets.test.mjs:414-443` vs `fakeEngine` in `238-271, 369-388, 463-496`. Narrow seam since `bridge.run` invokes `main()` and `npm run test:publication` tests the engine, but leaves Phase 6 Success Criterion 1 (two real harnesses from menu) untested E2E. |
| **Implementer:** `.copilot/settings.json` shows `update` in dry run, but only evcrate keys are merged so not in `REPLACED_SETTINGS` | **Dismissed (working as designed)** | `planManagedJson` (`src/distribution/managed-json.ts:95,132`) emits `action: 'update'` while preserving non-managed keys; `docs/upgrade-backup-and-leftover-guidance.md:29` explicitly exempts Copilot `settings.json`. Omitting it from `src/cli/interactive/replaced-settings.ts:23` avoids false-positive replacement warnings. |
| **Tester:** Real 2-harness & project publish work at CLI level; through menu they (and recovery) use a stand-in handler | **Warning (W3)** | Same root gap as Implementer #1. Confirmed against `interactive-targets.test.mjs:238-271,369-388,463-496` and tester report §9. |
| **Tester:** Esc and Ctrl-C not tested on Orca publish question, Recover question, or Orca entry question | **Suggestion (S1)** | Inspected `publish-flow.ts:154-155`, `recover-flow.ts:53-56`, `orca-mode-flow.ts:65-70`: all handle `back` and `interrupt` identically via shared `confirm()` (`line-prompts.ts:57-70`), which is tested on `publishFlow` confirm (`interactive-targets.test.mjs:273-284`). Low risk; easy regression tests to add. |
| **Tester:** Settings table matched against fake payloads; real `update` of an existing settings file not exercised | **Dismissed (partially inaccurate; remaining harnesses Low)** | `tests/cli/interactive-targets.test.mjs:417,429` DOES exercise a real `update` of pre-existing `.claude/settings.json` through the real engine and asserts `replaces your settings file .claude/settings.json`. The other 6 harnesses are validated against `validatePublishDryRunResultPayload` (`184-200`) and verified on fresh `create` payloads in tester §9; `actionForFile` (`publication-plan.ts:346`) deterministically yields `update` for any differing existing file. |
| **Tester:** Refusal of project scope in package's own folder inferred from manifest check, not tested directly | **Dismissed (low risk)** | `publish-flow.ts:140` checks `.evcrate/targets/manifest.json` (same predicate as `defaultPackageRoot` in `invocation-context.ts:70`). `package.json:103` ships `.evcrate/targets/manifest.json` in `files`, so an unpacked package root structurally satisfies the check already tested at `interactive-targets.test.mjs:390-398`. |
| **Tester (question):** Should menu-driven 2-harness publish, project publish, and recovery run E2E before accepting phase 6? | **Owner decision; risk view below** | **Low-to-medium residual risk.** Recommend adding the **2-harness real-engine home publish** (e.g., `claude` + `codex` with existing settings files, ~2-3s runtime) to satisfy Success Criterion 1 directly. Real project publish and real recovery through the menu are lower risk because `publish-flow.ts` and `recover-flow.ts` are thin argv builders over `main()` already covered by `npm run test:publication` (148/148) and tester manual CLI runs; they can either be added now or deferred to Phase 8. |

## Positive Observations

- Exact API preservation: `src/distribution/index.ts:11-17` freezes the exact 8 runtime + 5 type exports of `publication.ts` (verified against `git show 61953b73:src/distribution/publication.ts`), and `publication.ts` diff adds only `export` to 5 existing functions.
- Strong security hygiene: `--project-root=<folder>` prevents option injection (`recover-flow.ts:34`), all terminal output runs through `printable()` (`command-bridge.ts:39`, `menu-terminal.ts:163`), file contents never enter `HarnessSummary` (verified with `secret-token` assertion at `interactive-targets.test.mjs:442`), and every destructive/mutating prompt defaults to No.
- Clean recovery integration: `RECOVERY_FAILED` from either the marker/journal reader (`publish-flow.ts:61`) or dry-run (`publish-flow.ts:77,85,117`) routes seamlessly to `recoverDestination`, which still requires explicit user confirmation.
- Per-harness fallback in `checkHarnesses` (`publish-flow.ts:74-89`) cleanly isolates a single failing harness (or 2 MiB aggregate payload failure) without blocking healthy harnesses.
- Owner's Phase 5 follow-up test in `tests/cli/interactive-bots.test.mjs:189-201` verifies exact file actions ordered before `Update 1 bot(s)?` against the real dry-run payload.

## Verification Evidence

Directly observed on head `90495fd210ecceea99c0b0641f30ff6b50c153e9`:
- `npm run build` -> exit 0 (clean)
- `node --test tests/distribution/publication-installed-targets.test.mjs tests/cli/interactive-targets.test.mjs tests/cli/interactive-bots.test.mjs tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` -> exit 0 (102/102 pass, 0 fail, 0 skipped)
- `node -e "const fs=require('node:fs'); ... lstatSync('/dev/null/child', { throwIfNoEntry: false })"` -> reproduced `THREW: ENOTDIR` (confirms W1)
- `git show 61953b73:src/distribution/publication.ts | grep '^export '` vs `src/distribution/index.ts:11-17` -> identical 8 runtime + 5 type exports
- `wc -l` on all 9 modified/created source files -> max 173 lines (`publish-flow.ts`), all < 200 lines
- Independent tester report (`plans/reports/tester-261223-interactive-cli-phase-06.md`, same head `90495fd2`): `npm run test:cli` 331/331 (1 Windows-only skip), `npm run test:publication` 148/148.

## Merge Risk Summary

**Merge risk: medium**

**Alignment:** good ✅
- Implements all four Phase 6 tasks within allowed paths (`phase-06-publish-and-recovery.md`), preserves frozen entry-point exports (`src/distribution/index.ts:11-17`), limits `src/distribution/publication.ts` edits to 5 `export` keywords, keeps all source files under 200 lines (max 173), and includes the owner-approved test updates (`tests/cli/interactive-bots.test.mjs:189-201`, `interactive-entry.test.mjs:51`, `interactive-menu.test.mjs:230,253,263-265`).

**Impact:** medium 👀
- Isolated to the TTY interactive menu (`src/cli/interactive/`) and an internal read-only reader (`src/distribution/publication-installed-targets.ts`); zero blast radius for non-TTY CLI invocations or package consumers.
- Drives HOME/project `publish --apply` (whole-file config replacement) and `recover` via `CommandBridge`, and contains an unhandled `ENOTDIR`/`EACCES` crash path when entering `Targets` if `~/.evcrate` is not a directory (`src/cli/interactive/orca-mode-flow.ts:20,27`, `targets-area.ts:27`).

**Verification:** decent 👀
- Directly verified `npm run build` (exit 0) and 102/102 focused tests (`publication-installed-targets`, `interactive-targets`, `interactive-bots`, `interactive-menu`, `interactive-entry`, exit 0), plus tester evidence at head `90495fd2` (`npm run test:cli` 331/331, `npm run test:publication` 148/148).
- Gaps: menu-driven two-harness publish (Success Criterion 1), project-scope publish, and recovery use `fakeEngine` instead of the real publication engine (`tests/cli/interactive-targets.test.mjs:238-271,369-388,463-496`), and Esc/Ctrl-C on the three secondary confirmations plus non-directory `~/.evcrate` are untested.

**Rollback cost:** low ✅
- Purely additive interactive/reader modules, 2-line menu registration (`src/cli/interactive/main-menu.ts:8,25`), 5 `export` keywords (`src/distribution/publication.ts`), and explicit barrel re-exports (`src/distribution/index.ts:11-17`); no schema, marker, protocol, or dependency changes (clean `git revert 90495fd2`).

**Error detection:** decent 👀
- Control-plane errors surface with error codes and `DEBUG_HINT` (`publish-flow.ts:43-51,61`, `command-bridge.ts:74`), and `RECOVERY_FAILED` routes to Recover.
- Gaps: `orca-mode-flow.ts:20,53` lets non-`ENOENT` `lstatSync` errors crash the menu uncaught; `orca-mode-flow.ts:42-43` silently ignores `bots status --all` failures; `publication-installed-targets.ts:39-50` silently returns `[]` on an `in_progress` legacy Python v1 marker instead of failing like `publishDryRun`.

## Unresolved Questions

1. **Owner decision (Tester question):** Should a real-engine menu-driven two-harness publish (Success Criterion 1), project-scope publish, and interrupted-journal recovery be added to `tests/cli/interactive-targets.test.mjs` before accepting Phase 6, or deferred to Phase 8? (Reviewer recommends adding the two-harness real-engine test now and fixing W1 before Phase 6 acceptance.)
2. **Owner decision (W2):** Are legacy Python v1 HOME release markers (`schema_version: 1`, no `transaction_type`) still expected in live upgrades, or can they remain out-of-scope for `installedPublicationTargets`?
