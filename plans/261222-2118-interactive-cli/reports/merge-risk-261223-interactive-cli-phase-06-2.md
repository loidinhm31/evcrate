# Merge Risk Report: Interactive CLI Phase 06 (After Fixes)

- **Date:** 2026-12-23
- **Mode:** `--assess-only`
- **Scope:** Working tree against verified merge base `61953b73acb58ce93cea85e3108a35c901f74fdd` (HEAD `f891e9497e187573ceb05b01fc13bebfd17b812c`, branch `feat/interactive-cli`; fixes since prior review `90495fd210ecceea99c0b0641f30ff6b50c153e9`)
- **Diff stats (`61953b73..f891e949`):** 15 files changed, 1,423 insertions(+), 12 deletions(-) (tracked working tree clean)
- **Fixes diff (`90495fd2..f891e949`):** 2 files changed, 135 insertions(+), 18 deletions(-)
- **Untracked files inspected:** `plans/reports/tester-261223-interactive-cli-phase-06-2.md` (regular file, read in full)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`

## Visual Summary

```mermaid
flowchart TD
    Main["main-menu.ts (Bots | Targets | Quit)"] --> Targets["targets-area.ts (Linux check)"]
    Targets -->|"non-Linux"| Disabled["Publish / Recover / Orca mode disabled"]
    Targets -->|"Publish"| Scope["chooseDestination (Home / Project, checkout disabled)"]
    Targets -->|"Recover"| RecFlow["recover-flow.ts -> confirm -> recover"]
    Targets -->|"Orca mode"| ModeCheck["modeFileReason (lstatSync -> PATH_UNSAFE)"]
    ModeCheck -->|"ok & installed"| OrcaEntry["orca-mode-flow.ts -> confirm -> orchestration set"]
    ModeCheck -->|"error / exists"| OrcaDisabled["Orca mode disabled"]

    Scope --> Installed["publication-installed-targets.ts (read-only marker/journal)"]
    Installed -->|"RECOVERY_FAILED"| RecFlow
    Installed --> Check["checkHarnesses: 7-target dry-run -> per-harness fallback"]
    Check -->|"RECOVERY_FAILED"| RecFlow
    Check --> Pick["selectMany (preselect installed + changes)"]
    Pick --> Preview["previewSelection: dry-run selected -> settings, deletions, leftovers"]
    Preview -->|"conflict / error"| Abort["Stop: Nothing was published"]
    Preview --> OrcaQ["askOrcaMode (home + modeFileReason===undefined + Coordinator)"]
    OrcaQ --> Confirm["confirm default No -> publish --apply [--orchestration-mode orca]"]
```

```diff
 src/
 ├── distribution/
 │   ├── index.ts                          # explicit re-exports from publication.ts (API unchanged)
 │   ├── publication.ts                    # +export on 5 existing functions only
+│   └── publication-installed-targets.ts  # read-only installed-harness reader
 └── cli/interactive/
     ├── main-menu.ts                      # +targetsArea
+    ├── targets-area.ts                   # Targets submenu + non-Linux guard
+    ├── publish-flow.ts                   # dry-run, fallback, preview, confirm, apply
+    ├── publish-summary.ts                # counts, preselection, replaced settings, leftovers
+    ├── replaced-settings.ts              # home/project whole-file replaced settings table
+    ├── recover-flow.ts                   # destination picker + confirm -> recover
+    └── orca-mode-flow.ts                 # publish question + standalone orchestration set (ENOTDIR/EACCES handled)
 tests/
 ├── distribution/
+│   └── publication-installed-targets.test.mjs  # 20 reader + frozen-export tests
 └── cli/
     ├── interactive-bots.test.mjs         # +1 owner-requested test
     ├── interactive-entry.test.mjs        # +1 Down key for Targets row
     ├── interactive-menu.test.mjs         # Targets row added to menu assertions
+    └── interactive-targets.test.mjs      # 31 unit/menu/2-harness-real-publish/Esc+Ctrl-C/unusable-.evcrate tests
```

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Implements all four Phase 6 tasks (`installed-harness-reader`, `publish-selected-harnesses`, `targets-area-and-recovery`, `orca-mode-menu`) within allowed paths (`plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`).
- Preserves frozen package entry-point exports (`src/distribution/index.ts:11-17`), limits `src/distribution/publication.ts` changes to 5 `export` keywords (`publication.ts:90,286,296,722,725`), keeps every source file under 200 lines (max 173 in `publish-flow.ts`; `orca-mode-flow.ts` is 95), resolves all three owner-selected review-1 fixes, and respects Phase-8 deferral of real project publish and real recovery.

**Impact:** medium 👀
- Zero blast radius for non-TTY CLI invocations, flags, exit codes, and package entry-point consumers (`src/distribution/index.ts:11-17`, `src/cli/interactive/main-menu.ts:8,25`); the prior `ENOTDIR`/`EACCES` crash in `src/cli/interactive/orca-mode-flow.ts:21-39,72` is fixed.
- Interactive flows drive HOME and project `publish --apply` (whole-file replacement of user settings such as `.claude/settings.json` and `.codex/config.toml`), `recover`, and `orchestration set` (`src/cli/interactive/publish-flow.ts:163-169`, `recover-flow.ts:55`, `orca-mode-flow.ts:91`), guarded by default-No confirmations and engine-level locking/rollback.

**Verification:** decent 👀
- Directly observed on head `f891e949`: `npm run build` (exit 0) and `node --test tests/distribution/publication-installed-targets.test.mjs tests/cli/interactive-targets.test.mjs tests/cli/interactive-bots.test.mjs tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 109/109 pass, 0 fail, 0 skipped), including real-engine two-harness home publish (`claude` + `codex`), Esc/Ctrl-C on all secondary confirmations, and 4 `.evcrate` file/unreadable tests.
- Independent tester evidence on head `f891e949` (`plans/reports/tester-261223-interactive-cli-phase-06-2.md`): `npm run test:cli` exit 0 (338/338, 1 Windows-only skip), `npm run test:publication` exit 0 (148/148).
- Gaps: menu-driven project publish and recovery still use `fakeEngine` (`tests/cli/interactive-targets.test.mjs:369-388,463-521`, owner-deferred to Phase 8); Windows/macOS behavior is verified only via `platform` override (`interactive-targets.test.mjs:453-466`; native Windows suite skipped on Linux); project refusal in the installed package folder itself is inferred from the shared manifest check (`publish-flow.ts:140`, `package.json:89`).

**Rollback cost:** low ✅
- Additive interactive/reader modules plus a 2-line menu registration (`src/cli/interactive/main-menu.ts:8,25`), 5 `export` keywords (`src/distribution/publication.ts`), and explicit barrel re-exports (`src/distribution/index.ts:11-17`); no persisted state schema, marker format, wire protocol, or dependency changes. Clean two-way revert.

**Error detection:** decent 👀
- Control-plane failures surface with error codes and `DEBUG_HINT` (`src/cli/interactive/publish-flow.ts:43-51,61`, `src/cli/interactive/command-bridge.ts:74`), `RECOVERY_FAILED` routes directly to Recover, and `src/cli/interactive/orca-mode-flow.ts:21-39,43-44` now surfaces `error PATH_UNSAFE` in Targets when `~/.evcrate` is a file or unreadable.
- Remaining minor gaps: `orca-mode-flow.ts:21-34` lacks `assertNoSymlinkAncestors` (reporting `already set` on a symlinked `~/.evcrate` with a mode file instead of `error PATH_UNSAFE`), `orca-mode-flow.ts:72` silently skips the Orca question on mid-flow mode-file errors, `orca-mode-flow.ts:61-62` silently ignores `bots status --all` failures, and on-record W2 (`src/distribution/publication-installed-targets.ts:39-50`) returns `[]` on an `in_progress` legacy Python v1 marker instead of failing like `publishDryRun`.

## Evidence Table

| Category | Verdict | Evidence |
|---|---|---|
| Alignment | good ✅ | `plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`; `git diff --no-ext-diff --no-textconv --stat 61953b73acb58ce93cea85e3108a35c901f74fdd --`; `git diff 90495fd2..f891e949`; `git show 61953b73:src/distribution/publication.ts` vs `src/distribution/index.ts:11-17`; `wc -l` max 173 lines |
| Impact | medium 👀 | `src/cli/interactive/orca-mode-flow.ts:21-39,72,91`, `src/cli/interactive/publish-flow.ts:163-169`, `src/cli/interactive/recover-flow.ts:47-59`, `src/distribution/index.ts:11-17` |
| Verification | decent 👀 | `npm run build` (exit 0); focused `node --test` 109/109 pass (exit 0); `plans/reports/tester-261223-interactive-cli-phase-06-2.md` (`test:cli` 338/338, `test:publication` 148/148); fake-engine gaps at `tests/cli/interactive-targets.test.mjs:369-388,463-521` (Phase 8 deferral) |
| Rollback cost | low ✅ | `git diff --stat 61953b73..f891e949` (15 files, additive TypeScript/test files, no schema/marker/wire/dependency changes) |
| Error detection | decent 👀 | `src/cli/interactive/publish-flow.ts:43-63,74-89`, `src/cli/interactive/orca-mode-flow.ts:21-44,61-72`, `src/cli/orchestration-mode-seed.ts:21,30`, `src/distribution/publication-installed-targets.ts:39-50` |

## Unresolved Questions

None.
