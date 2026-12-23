# Merge Risk Report: Interactive CLI Phase 06

- **Date:** 2026-12-23
- **Mode:** `--assess-only`
- **Scope:** Working tree against merge base `61953b73acb58ce93cea85e3108a35c901f74fdd` (HEAD `90495fd210ecceea99c0b0641f30ff6b50c153e9`, branch `feat/interactive-cli`)
- **Diff stats:** 15 files changed, 1,306 insertions(+), 12 deletions(-) (tracked working tree clean)
- **Untracked files inspected:** `plans/reports/tester-261223-interactive-cli-phase-06.md` (regular file, read in full)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`

## Visual Summary

```mermaid
flowchart TD
    Main["main-menu.ts (Bots | Targets | Quit)"] --> Targets["targets-area.ts (Linux check)"]
    Targets -->|"non-Linux"| Disabled["Publish / Recover / Orca mode disabled"]
    Targets -->|"Publish"| Scope["chooseDestination (Home / Project, checkout disabled)"]
    Targets -->|"Recover"| RecFlow["recover-flow.ts -> confirm -> recover"]
    Targets -->|"Orca mode"| OrcaEntry["orca-mode-flow.ts -> confirm -> orchestration set"]

    Scope --> Installed["publication-installed-targets.ts (read-only marker/journal)"]
    Installed -->|"RECOVERY_FAILED"| RecFlow
    Installed --> Check["checkHarnesses: 7-target dry-run -> per-harness fallback"]
    Check -->|"RECOVERY_FAILED"| RecFlow
    Check --> Pick["selectMany (preselect installed + changes)"]
    Pick --> Preview["previewSelection: dry-run selected -> settings, deletions, leftovers"]
    Preview -->|"conflict / error"| Abort["Stop: Nothing was published"]
    Preview --> OrcaQ["askOrcaMode (home + Coordinator + no mode file)"]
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
+    └── orca-mode-flow.ts                 # publish question + standalone orchestration set entry
 tests/
 ├── distribution/
+│   └── publication-installed-targets.test.mjs
 └── cli/
     ├── interactive-bots.test.mjs         # +1 owner-requested test
     ├── interactive-entry.test.mjs        # +1 Down key for Targets row
     ├── interactive-menu.test.mjs         # Targets row added to menu assertions
+    └── interactive-targets.test.mjs      # 24 unit/menu/real-publish tests
```

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Implements all four Phase 6 tasks (`installed-harness-reader`, `publish-selected-harnesses`, `targets-area-and-recovery`, `orca-mode-menu`) within allowed paths (`plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`).
- Preserves frozen package entry-point exports (`src/distribution/index.ts:11-17`), limits `src/distribution/publication.ts` changes to 5 `export` keywords (`publication.ts:90,286,296,722,725`), keeps every source file under 200 lines (max 173 in `publish-flow.ts`), and includes only settled owner-approved updates in `tests/cli/interactive-bots.test.mjs:189-201`, `interactive-entry.test.mjs:51`, and `interactive-menu.test.mjs:230,253,263-265`.

**Impact:** medium 👀
- Non-TTY CLI commands, flags, exit codes, and package entry-point exports have zero blast radius (`src/distribution/index.ts:11-17`, `src/cli/interactive/main-menu.ts:8,25`).
- Interactive flows drive HOME and project `publish --apply` (whole-file config replacement) and `recover` via `CommandBridge`, and `src/cli/interactive/orca-mode-flow.ts:20,27,53` has an unhandled `ENOTDIR`/`EACCES` crash path when `~/.evcrate` is a regular file or unreadable (`targets-area.ts:27` runs `orcaModeReason` before displaying the Targets menu).

**Verification:** decent 👀
- Directly observed: `npm run build` (exit 0) and `node --test tests/distribution/publication-installed-targets.test.mjs tests/cli/interactive-targets.test.mjs tests/cli/interactive-bots.test.mjs tests/cli/interactive-menu.test.mjs tests/cli/interactive-entry.test.mjs` (exit 0, 102/102 pass, 0 fail, 0 skipped).
- Independent tester evidence on head `90495fd2` (`plans/reports/tester-261223-interactive-cli-phase-06.md`): `npm run test:cli` exit 0 (331/331, 1 Windows-only skip), `npm run test:publication` exit 0 (148/148), plus manual real-engine CLI runs for 2-harness home and project publish.
- Gaps: menu-driven two-harness publish (Success Criterion 1), project-scope publish, and recovery use `fakeEngine` (`tests/cli/interactive-targets.test.mjs:238-271,369-388,463-496`), and Esc/Ctrl-C on the three secondary confirmations plus non-directory `~/.evcrate` are untested.

**Rollback cost:** low ✅
- Additive modules plus a 2-line menu registration, 5 `export` keywords, and explicit re-exports; no persisted state schema, marker format, protocol, or dependency changes. Clean two-way revert via `git revert 90495fd2`.

**Error detection:** decent 👀
- Control-plane failures surface with codes and `DEBUG_HINT` (`src/cli/interactive/publish-flow.ts:43-51,61`, `src/cli/interactive/command-bridge.ts:74`), and `RECOVERY_FAILED` routes directly to Recover.
- Gaps: non-`ENOENT` `lstatSync` errors (`ENOTDIR`/`EACCES`) crash Targets uncaught (`src/cli/interactive/orca-mode-flow.ts:20,53`); `hasCoordinator` (`orca-mode-flow.ts:42-43`) silently swallows `bots status --all` failures; `homeOwnership` (`src/distribution/publication-installed-targets.ts:39-50`) silently returns `[]` on an `in_progress` legacy Python v1 marker rather than failing like `publishDryRun`.

## Evidence Table

| Category | Verdict | Evidence |
|---|---|---|
| Alignment | good ✅ | `plans/261222-2118-interactive-cli/phase-06-publish-and-recovery.md`; `git diff --no-ext-diff --no-textconv --stat 61953b73acb58ce93cea85e3108a35c901f74fdd --`; `git show 61953b73:src/distribution/publication.ts` vs `src/distribution/index.ts:11-17`; `wc -l` max 173 lines |
| Impact | medium 👀 | `src/cli/interactive/targets-area.ts:27`, `src/cli/interactive/orca-mode-flow.ts:20,27,53` (reproduced `ENOTDIR` via `node -e "fs.lstatSync('/dev/null/child', { throwIfNoEntry: false })"`), `src/cli/interactive/publish-flow.ts:163-169`, `src/cli/interactive/recover-flow.ts:47-59` |
| Verification | decent 👀 | `npm run build` (exit 0); focused `node --test` 102/102 pass (exit 0); `plans/reports/tester-261223-interactive-cli-phase-06.md` (`test:cli` 331/331, `test:publication` 148/148); fake-engine gaps at `tests/cli/interactive-targets.test.mjs:238-271,369-388,463-496` |
| Rollback cost | low ✅ | `git diff --stat 61953b73..90495fd2` (15 files, additive TypeScript/test files, no schema/marker/wire/dependency changes) |
| Error detection | decent 👀 | `src/cli/interactive/publish-flow.ts:43-63,74-89`, `src/cli/interactive/orca-mode-flow.ts:19-34,41-53`, `src/distribution/publication-installed-targets.ts:39-50` vs `src/distribution/publication-plan.ts:250-289` |

## Unresolved Questions

- Should the `ENOTDIR`/`EACCES` crash in `orca-mode-flow.ts:20,53` and a real-engine two-harness menu publish test be addressed before accepting Phase 6, or tracked for follow-up before final branch merge?
