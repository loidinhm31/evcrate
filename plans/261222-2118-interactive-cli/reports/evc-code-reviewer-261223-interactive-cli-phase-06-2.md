# Code Review (Second Review After Fixes): Interactive CLI Phase 06

**Score: 9.0 / 10**

- **Base SHA:** `61953b73acb58ce93cea85e3108a35c901f74fdd`
- **Previous Review SHA:** `90495fd210ecceea99c0b0641f30ff6b50c153e9`
- **Head SHA:** `f891e9497e187573ceb05b01fc13bebfd17b812c` (branch `feat/interactive-cli`)
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`, `plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`
- **Full Diff (`61953b73..f891e949`):** 15 files changed, 1,423 insertions(+), 12 deletions(-)
- **Fixes Diff (`90495fd2..f891e949`):** 2 files changed, 135 insertions(+), 18 deletions(-)
- **Merge Risk:** **medium** (full card below and in `plans/reports/merge-risk-261223-interactive-cli-phase-06-2.md`)

## Scope & Reviewed Files

Files changed in full Phase 6 diff (`61953b73..f891e949`; `*` = modified in fix commit `90495fd2..f891e949`):
1. `src/distribution/publication.ts` (+5/-5 — `export` added to 5 existing functions only)
2. `src/distribution/index.ts` (29 lines, +7/-1 — explicit re-exports freezing package entry point)
3. `src/distribution/publication-installed-targets.ts` (62 lines)
4. `src/cli/interactive/replaced-settings.ts` (25 lines)
5. `src/cli/interactive/publish-summary.ts` (92 lines)
6. `src/cli/interactive/publish-flow.ts` (173 lines)
7. `src/cli/interactive/recover-flow.ts` (64 lines)
8. `src/cli/interactive/targets-area.ts` (36 lines)
9. `*` `src/cli/interactive/orca-mode-flow.ts` (95 lines; +23/-5 in fix)
10. `src/cli/interactive/main-menu.ts` (51 lines, +2/-1)
11. `tests/distribution/publication-installed-targets.test.mjs` (191 lines)
12. `*` `tests/cli/interactive-targets.test.mjs` (652 lines; +112/-13 in fix)
13. `tests/cli/interactive-bots.test.mjs` (+14 — owner-requested outdated-bot file-list test)
14. `tests/cli/interactive-entry.test.mjs` (+1/-1 — extra Down key for `Targets` row)
15. `tests/cli/interactive-menu.test.mjs` (+4/-4 — `Targets` row in menu assertions)

Cross-checked context files: `src/cli/orchestration-mode-seed.ts`, `src/cli/orchestration-command.ts`, `src/distribution/publication-recovery.ts`, `src/filesystem/paths.ts`, `src/context/invocation-context.ts`, `src/errors/control-plane-error.ts`, `package.json`, `docs/code-standards.md`, `docs/upgrade-backup-and-leftover-guidance.md`, `plans/reports/tester-261223-interactive-cli-phase-06-2.md`, first review and first merge-risk reports.

## Show-Me Visual

```mermaid
flowchart TD
    Main["main-menu.ts (Bots | Targets | Quit)"] --> Targets["targets-area.ts (Linux guard)"]
    Targets -->|"non-Linux"| Disabled["All 3 entries disabled: supported on Linux only"]
    Targets -->|"Publish"| Scope["chooseDestination (Home / Project, checkout disabled)"]
    Targets -->|"Recover"| RecFlow["recover-flow.ts -> confirm -> recover"]
    Targets -->|"Orca mode"| ModeCheck["modeFileReason (lstatSync -> PATH_UNSAFE on ENOTDIR/EACCES)"]
    ModeCheck -->|"ok & harness installed"| OrcaEntry["orca-mode-flow.ts -> confirm -> orchestration set"]
    ModeCheck -->|"error / exists"| DisabledOrca["Orca mode disabled (error PATH_UNSAFE | already set)"]

    Scope --> Installed["publication-installed-targets.ts (read-only)"]
    Installed -->|"RECOVERY_FAILED"| RecFlow
    Installed --> Check["checkHarnesses: 7-target dry-run -> per-harness fallback"]
    Check -->|"RECOVERY_FAILED"| RecFlow
    Check --> Pick["selectMany (installed+changes ticked; conflicts/errors disabled)"]
    Pick --> Preview["previewSelection: dry-run selected -> settings, deletions, leftovers"]
    Preview -->|"conflict / error"| Abort["Stop: Nothing was published"]
    Preview --> OrcaQ["askOrcaMode (home + modeFileReason===undefined + Coordinator)"]
    OrcaQ --> Confirm["confirm default No -> publish --apply [--orchestration-mode orca]"]
```

```diff
 fixes (90495fd2..f891e949)
 ├── src/cli/interactive/orca-mode-flow.ts
-│   ├── exists(path)                  # raw lstatSync -> uncaught ENOTDIR/EACCES
+│   ├── exists(path)                  # wraps lstatSync errors in ControlPlaneError('PATH_UNSAFE')
+│   ├── modeFileReason(context)       # maps ControlPlaneError -> 'error <code>'
 │   ├── orcaModeReason(context)       # checks modeFileReason() before installedPublicationTargets()
 │   └── askOrcaMode(context, dest)    # checks modeFileReason(context) !== undefined (no crash)
 └── tests/cli/interactive-targets.test.mjs
-    ├── 1-harness real publish (claude)
+    ├── 2-harness real publish (claude + codex, settings replacement + secret non-leak check)
+    ├── Esc/Ctrl-C tests for Recover, Orca publish question, and Orca mode entry
+    └── 4 tests for .evcrate as file (ENOTDIR) and mode 000 (EACCES, non-root)
```

## Overall Assessment

All three items selected for fixing from the first review (W1 crash, W3 two-harness real publish, S1 Esc/Ctrl-C tests) are cleanly resolved, with zero new regressions, zero critical issues, and zero new warnings. All source files remain well below the 200-line cap (max 173 in `publish-flow.ts`; `orca-mode-flow.ts` is 95 lines), frozen entry-point exports are intact, and 109/109 focused tests pass directly alongside the tester's full CLI (338/338) and publication (148/148) suites. First-review Warning 2 and Suggestions 2–4 remain untouched on record and are not re-listed here.

## First Review Fix Verification

| First-Review Item | Status | Evidence |
|---|---|---|
| **Warning 1** (`Targets` & Orca mode question crashed menu when `~/.evcrate` is a file or unreadable) | **Resolved** (crash fixed; residual symlink label tracked as S1) | `src/cli/interactive/orca-mode-flow.ts:21-39,43-44,72` catches `lstatSync` errors into `ControlPlaneError('PATH_UNSAFE', { cause })` and surfaces `error PATH_UNSAFE` in `modeFileReason`. Verified by 4 new passing tests (`tests/cli/interactive-targets.test.mjs:606-652`) covering file (`ENOTDIR`) and `0o000` directory (`EACCES`) on both Targets/project-publish and mid-flow `askOrcaMode`. |
| **Warning 3, part 1** (Two harnesses published through menu with real engine) | **Resolved** (real project publish & real recovery deferred to Phase 8 per owner) | `tests/cli/interactive-targets.test.mjs:409-449` runs the real publication handler for `claude` + `codex` into a temp home with pre-existing `.claude/settings.json` and `.codex/config.toml`; verifies pre-confirm non-mutation, exact replaced-settings listing before `Publish 2 harness(es)?`, exact apply command, second-visit `installed, up to date` rows, untouched `.omp`/`.pi` snapshots, absent `.copilot`/`.evcrate-vscode`/`.gemini`, and no `secret-token` leakage. Passes in 7.8s. |
| **Suggestion 1** (Esc and Ctrl-C tests on three secondary confirmations) | **Resolved** | `tests/cli/interactive-targets.test.mjs:491-501` (Recover), `545-560` (Orca publish question), and `585-595` (Orca mode entry) verify Esc exits 0 and Ctrl-C exits 130 with no apply/recover/orchestration commands executed and no mode file written. All 3 pass. |

## Critical Issues

None.

## Warnings

None. (First-review Warning 2 stays on record unchanged and was not worsened by the fixes.)

## Suggestions

### S1. Symlinked `~/.evcrate` with existing `orchestration.json` shows `already set` instead of `error PATH_UNSAFE`
- **Location:** `src/cli/interactive/orca-mode-flow.ts:21-39` (compare `src/cli/orchestration-mode-seed.ts:21,30` and `src/distribution/publication-recovery.ts:562`)
- **Failure scenario:** `exists()` calls `lstatSync(path, { throwIfNoEntry: false })` without `assertNoSymlinkAncestors(dirname(path))`. Because `lstatSync` follows symlinks in parent directory segments, if `~/.evcrate` is a symlink pointing to a directory containing `orchestration.json`, `orcaModeReason` returns `already set, edit <home>/.evcrate/orchestration.json to change it` instead of `error PATH_UNSAFE`—even though `evcrate orchestration set` (`seedOrchestrationMode:21`) refuses symlinked `~/.evcrate` with `PATH_UNSAFE`, and removing `orchestration.json` under the same symlink flips the row to `error PATH_UNSAFE` (via `installedPublicationTargets`). Similarly, if `orchestration.json` itself is a symlink or directory, `exists()` reports `already set` while `seedOrchestrationMode:30` rejects `!existing.isFile()` with `PATH_UNSAFE`. No write bypass exists because the entry remains disabled and the engine fails closed.
- **Recommended fix:** Call `assertNoSymlinkAncestors(dirname(path))` before `lstatSync` in `exists()`, and throw `ControlPlaneError('PATH_UNSAFE')` when `stat !== undefined && !stat.isFile()`.

### S2. Unreadable-folder tests silently disappear under root instead of reporting skipped
- **Location:** `tests/cli/interactive-targets.test.mjs:606-611`
- **Failure scenario:** On Linux, `root` (`CAP_DAC_OVERRIDE`) can traverse `0o000` folders, so skipping the `cannot be read` tests when `process.getuid?.() === 0` prevents false failures. However, conditionally omitting keys from `UNUSABLE` silently drops 2 tests from the runner's total count (`29 pass, 0 skip`) instead of registering them with `{ skip: 'root bypasses 000 folder permissions' }` (`29 pass, 2 skip`), hiding the coverage gap in root CI containers.
- **Recommended fix:** Keep both entries in `UNUSABLE` and pass `{ skip: problem === 'cannot be read' && process.getuid?.() === 0 ? 'root can read 000 folders' : false }` to `test(...)`.

## Context Pack Points Judged

| Source & Point | Judgment | Evidence & Rationale |
|---|---|---|
| **Implementer:** Uncheckable mode file path counts as `PATH_UNSAFE`; Orca mode entry disabled with that code; home publish skips Orca mode question silently | **Dismissed (acceptable trade-off)** | `src/cli/interactive/orca-mode-flow.ts:21-39,43-44,72`. `PATH_UNSAFE` matches repository error semantics for non-directory/inaccessible path components (`src/filesystem/paths.ts:14`, `src/context/invocation-context.ts:81`). Silently skipping `askOrcaMode` only triggers in a narrow mid-flow TOCTOU window (since `readInstalled` and `checkHarnesses` already accessed `~/.evcrate/publication`), and the subsequent home `publish --apply` fails closed on `~/.evcrate/publication` anyway. |
| **Implementer:** When `~/.evcrate` is a regular file, existing publish dry run reports `RECOVERY_FAILED`, so menu offers Recover (from publication engine, outside this fix) | **Dismissed for Phase 6 (out-of-scope pre-existing engine behavior)** | Confirmed: `src/filesystem/paths.ts:13` returns `null` for `ENOTDIR`, so `readPublicationJournal` (`src/distribution/publication-recovery.ts:563-571`) catches `ENOTDIR` on `lstatSync(root)` and throws default `fail()` (`RECOVERY_FAILED`); `src/cli/interactive/publish-flow.ts:45-48` routes `RECOVERY_FAILED` to `recoverDestination`. Safe (asks default-No confirmation; `recover` fails closed without touching `~/.evcrate`), and `publication-recovery.ts` is outside Phase 6's allowed files. |
| **Implementer:** Symlinked `~/.evcrate` with mode file behind it shows `"already set"`, while `orchestration set` refuses with `PATH_UNSAFE` | **Suggestion (S1)** | Confirmed at `src/cli/interactive/orca-mode-flow.ts:21-34` vs `src/cli/orchestration-mode-seed.ts:21,30`. No security bypass (entry disabled, CLI fails closed), only misleading/inconsistent disabled text. |
| **Implementer:** Two unreadable-folder tests are not created when running as root | **Suggestion (S2)** | Confirmed at `tests/cli/interactive-targets.test.mjs:606-611`. Necessary under Linux root and all 4 tests execute on non-root hosts (uid 1000 verified); using `test(..., { skip })` would make the root skip explicit. |
| **Tester:** Refusal of project scope in the package's own folder is not tested | **Dismissed (low risk)** | `src/cli/interactive/publish-flow.ts:140` checks `existsSync(join(currentFolder(context), '.evcrate', 'targets', 'manifest.json'))`—the exact predicate of `defaultPackageRoot` (`src/context/invocation-context.ts:70`). `package.json:89` guarantees the installed package ships `.evcrate/targets/manifest.json`, and `tests/cli/interactive-targets.test.mjs:390-398` directly tests this predicate. |

## Verification Evidence

Directly observed on head `f891e9497e187573ceb05b01fc13bebfd17b812c`:
- `git diff --stat 61953b73acb58ce93cea85e3108a35c901f74fdd f891e9497e187573ceb05b01fc13bebfd17b812c` -> 15 files changed, 1,423 insertions(+), 12 deletions(-)
- `git diff --stat 90495fd210ecceea99c0b0641f30ff6b50c153e9 f891e9497e187573ceb05b01fc13bebfd17b812c` -> 2 files changed, 135 insertions(+), 18 deletions(-)
- `git status --porcelain` -> clean tracked tree (untracked: `plans/reports/tester-261223-interactive-cli-phase-06-2.md` before writing review reports)
- `npm run build` -> exit 0
- `node --test tests/distribution/publication-installed-targets.test.mjs tests/cli/interactive-targets.test.mjs tests/cli/interactive-bots.test.mjs tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` -> exit 0 (109/109 pass, 0 fail, 0 skipped; uid 1000 so both unreadable-folder tests ran)
- `wc -l` across all 9 modified/created source files -> max 173 lines (`publish-flow.ts`), `orca-mode-flow.ts` 95 lines (all < 200)
- `git show 61953b73acb58ce93cea85e3108a35c901f74fdd:src/distribution/publication.ts | grep '^export '` vs `src/distribution/index.ts:11-17` -> identical 8 runtime + 5 type exports
- Independent tester report (`plans/reports/tester-261223-interactive-cli-phase-06-2.md`, head `f891e949`): `npm run test:cli` exit 0 (338/338, 1 Windows-only skip), `npm run test:publication` exit 0 (148/148).

## Merge Risk Summary

**Merge risk: medium**

**Alignment:** good ✅
- Implements all four Phase 6 tasks within allowed paths (`plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`), preserves frozen entry-point exports (`src/distribution/index.ts:11-17`), limits `src/distribution/publication.ts` changes to 5 `export` keywords, keeps all source files under 200 lines (max 173), and addresses all three owner-selected review-1 fixes while respecting Phase-8 deferral of real project publish and real recovery.

**Impact:** medium 👀
- Zero blast radius for non-TTY CLI invocations and package consumers (`src/distribution/index.ts:11-17`, `src/cli/interactive/main-menu.ts:8,25`), and the `ENOTDIR`/`EACCES` menu crash in `src/cli/interactive/orca-mode-flow.ts:21-39,72` is resolved.
- Interactive flows drive sensitive HOME/project `publish --apply` (whole-file config replacement) and `recover` operations plus `orchestration set` (`src/cli/interactive/publish-flow.ts:163-169`, `recover-flow.ts:55`, `orca-mode-flow.ts:91`), mitigated by default-No confirmations and engine-level locking/rollback.

**Verification:** decent 👀
- Directly observed on head `f891e949`: `npm run build` (exit 0) and 109/109 focused tests (exit 0), including real-engine two-harness home publish (`claude` + `codex` with settings replacement and secret check), Esc/Ctrl-C on all secondary confirmations, and 4 `.evcrate` file/unreadable tests; plus tester evidence (`plans/reports/tester-261223-interactive-cli-phase-06-2.md`: `npm run test:cli` 338/338, `npm run test:publication` 148/148).
- Remaining gaps: menu-driven project publish and recovery use `fakeEngine` (`tests/cli/interactive-targets.test.mjs:369-388,463-521`, owner-deferred to Phase 8), and Windows/macOS behavior is verified only via the `platform` override (`interactive-targets.test.mjs:453-466`; native Windows suite skipped on Linux).

**Rollback cost:** low ✅
- Purely additive interactive/reader modules, 2-line menu registration (`src/cli/interactive/main-menu.ts:8,25`), 5 `export` keywords (`src/distribution/publication.ts`), and explicit barrel re-exports (`src/distribution/index.ts:11-17`); no persisted schema, marker, protocol, or dependency changes.

**Error detection:** decent 👀
- Control-plane failures surface with codes and `DEBUG_HINT` (`src/cli/interactive/publish-flow.ts:43-51,61`, `command-bridge.ts:74`), `RECOVERY_FAILED` routes to Recover, and `orca-mode-flow.ts:21-39,43-44` now surfaces `error PATH_UNSAFE` when `~/.evcrate` is a file or unreadable.
- Minor gaps: `orca-mode-flow.ts:21-34` omits `assertNoSymlinkAncestors` (showing `already set` on a symlinked `~/.evcrate` with a mode file instead of `error PATH_UNSAFE`), `orca-mode-flow.ts:72` silently skips the Orca question on mid-flow mode-file errors, `orca-mode-flow.ts:61-62` silently ignores `bots status --all` failures, and on-record W2 (`src/distribution/publication-installed-targets.ts:39-50`) returns `[]` on an `in_progress` legacy Python v1 marker.

## Unresolved Questions

None.
