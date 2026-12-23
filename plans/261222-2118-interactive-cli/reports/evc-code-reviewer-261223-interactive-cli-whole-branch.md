# Code Review Report: Interactive CLI Whole Branch

- **Branch:** `feat/interactive-cli`
- **Base SHA:** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb` (local `develop`)
- **Head SHA:** `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` (11 commits, 80 files, +6143 / -185)
- **Plan:** `plans/261222-2118-interactive-cli/plan.md` (phases 1, 2, 9, 3–8)
- **Score:** **9.0 / 10**
- **Merge Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-whole-branch.md`

## Overall Assessment

Cohesive, well-modularized implementation across all 9 phases with zero production dependencies, clean `main()` reuse, strict file-size discipline (all new source modules 14–176 LOC), intact frozen CLI/API contracts, and full gate passage on `479e452c`. Zero critical defects; two warnings (incomplete VS Code companion prompt test oracle; uncaught `commandContext` call in `publish-flow.ts:124`) and five low suggestions. No previously accepted ledger point compounds into a worse cross-phase issue.

## Architecture Visual (`show-me`)

```mermaid
flowchart LR
  Entry["src/cli/evcrate.ts<br/>EPIPE guard + TTY gate"] -->|"argv=[] & TTY & !CI & !dumb"| Menu["main-menu.ts<br/>Bots | Targets | Quit"]
  Entry -->|"args or non-TTY"| Main["src/cli/main.ts<br/>parse -> context -> dispatch -> output"]
  Menu --> Bridge["command-bridge.ts<br/>query(--json) / run()"]
  Bridge --> Main
  Menu --> Bots["bots-area.ts<br/>Status / Update / Install"]
  Menu --> Targets["targets-area.ts<br/>Publish / Recover / Orca mode<br/>(Linux only)"]
  Bots --> Cand["src/bots/bot-candidates.ts<br/>listInstallableBotHomes + snapshots"]
  Targets --> Inst["src/distribution/publication-installed-targets.ts<br/>read-only marker ownership"]
  Main --> BotCmd["bots-command.ts<br/>orca-project-bot & orca-coordinator"]
  Main --> OrchCmd["orchestration-command.ts<br/>orchestration set (no publish)"]
  Main --> Pub["publication.ts / recovery<br/>(unchanged logic)"]
```

## Plan Acceptance & Decisions Verification

| Plan item | Status | Evidence |
|---|---|---|
| D1: Bare `evcrate` opens menu in terminal; incomplete commands keep exit 2 | **MET** | `src/cli/evcrate.ts:39-40`, `src/cli/interactive/main-menu.ts:24-26`, `tests/cli/interactive-entry.test.mjs:49-56,133-164` |
| D2: Publish writes everything as today; menu selects harnesses | **MET** | `src/cli/interactive/publish-flow.ts:29-31,147-166`, `tests/cli/interactive-targets.test.mjs:399-437` |
| D3: Menu builds argv lists and calls `main()` | **MET** | `src/cli/interactive/command-bridge.ts:51-76` (`query`/`run`); direct library calls are read-only queries/snapshots |
| D4: TTY-only gate (stdin/stdout/stderr, `!CI`, `TERM != dumb`); `main([])` unchanged | **MET** | `src/cli/interactive/menu-gate.ts:11-14`, `tests/cli/interactive-menu.test.mjs:62-73`, `tests/cli/interactive-entry.test.mjs:115-164` |
| D5: Zero production dependencies | **MET** | `package.json` (`dependencies: undefined`); `tests/cli/package-smoke.test.mjs` pass |
| D6 / IC2 / IC3: `orca-coordinator` kit, CLI (`project: null`, project opts exit 2, `--all` includes it) & menu | **MET** | `bots/orca/coordinator/template.json`, `src/bots/bot-template-registry.ts:13-16`, `src/bots/bot-manifest.ts:36,71-93`, `src/cli/bots-arguments.ts:39-44`, `tests/bots/coordinator-kit.test.mjs`, `tests/bots/bots-kit-integration.test.mjs:282-360`, Phase 8 round 2 Check 2 (exit 0) |
| A1: Bot update lists all bots, outdated preselected, preview -> confirm -> one-by-one isolation | **MET** | `src/cli/interactive/bot-rows.ts:51-62`, `src/cli/interactive/bots-update-flow.ts:62-151`, `tests/cli/interactive-bots.test.mjs:139-227`, Phase 8 round 1 (`s15`) |
| A2: Publish scope, harness picker (installed+changes preselected), replaced-settings preview, confirm | **MET** | `src/cli/interactive/publish-flow.ts`, `publish-summary.ts`, `replaced-settings.ts`, `tests/cli/interactive-targets.test.mjs:193-460`, Phase 8 round 1 (`s18,s21,s22`) |
| A3: Status, install, recovery in menu; `resources/imports/scopes/changes/distribute` command-only | **MET** | `src/cli/interactive/bots-area.ts:14-18`, `targets-area.ts:15-19`, `main-menu.ts:25` |
| A4: Every action prints equivalent POSIX-quoted full command | **MET** | `src/cli/interactive/command-bridge.ts:28-35,45,69`, `tests/cli/interactive-menu.test.mjs:184-200` |
| A5: Overwrite bot with local edits after extra confirmation (`--force`, backup, TOCTOU check) | **MET** | `src/cli/interactive/bots-update-flow.ts:43-58,108-145`, `tests/cli/interactive-bots.test.mjs:160-169,264-360`, Phase 8 round 1 (`s15`) |
| A6: Menu loops until Quit / top-level Esc or Ctrl-D | **MET** | `src/cli/interactive/main-menu.ts:45-50`, `bots-area.ts:24-29`, `targets-area.ts:25-34`, `tests/cli/interactive-menu.test.mjs:251-265` |
| A7: Publish uses installed package build; no rebuild from menu | **MET** | `src/cli/interactive/publish-flow.ts` never calls build; `docs/interactive-cli.md:178` |
| B1: Hand-installed Coordinator adoption (`--force`, full `SOUL.md`+ability replaced, backup, memory kept) | **MET** | `src/cli/interactive/bots-install-flow.ts:68-118`, `tests/bots/coordinator-kit.test.mjs:136-159`, `tests/cli/interactive-bots.test.mjs:465-595` |
| B2: Non-Linux disables Publish/Recover/Orca mode; Bots works; commands unchanged | **MET** | `src/cli/interactive/targets-area.ts:24-30`, `tests/cli/interactive-targets.test.mjs:464-478` (verified via injected `runtime.platform`) |
| B3: Project publish disabled in evcrate checkout; home publish names checkout build | **MET** | `src/cli/interactive/publish-flow.ts:126-127,138-139`, `tests/cli/interactive-targets.test.mjs:297-310,375-384` |
| B4 / B5 / P1 / IC4: `orchestration set` without publish, never mutates existing file (`conflict` exit 4), menu prompt & entry | **MET** | `src/cli/orchestration-command.ts`, `orchestration-mode-seed.ts`, `src/cli/interactive/orca-mode-flow.ts`, `tests/cli/orchestration-command.test.mjs`, `tests/cli/interactive-targets.test.mjs:520-650`, Phase 8 round 1 (`s19,s20`) |
| Phase 9 / IC5: Closed output pipe exits with command's own code, no stack trace; `ENOSPC` exit 1; lost TTY 130 | **MET** | `src/cli/evcrate.ts:21-28`, `tests/cli/closed-output-pipe.test.mjs:1-146` (literal `version \| true` blocked by local hook, covered by child-process tests) |
| Plan Acceptance 1: Update bots, install Coordinator, publish harnesses from `evcrate` alone | **MET** | `tests/cli/interactive-bots.test.mjs`, `interactive-targets.test.mjs`, Phase 8 rounds 1 & 2 |
| Plan Acceptance 2: Nothing written before confirmation defaulting to No | **MET** | `src/cli/interactive/line-prompts.ts:55-69`, verified across all mutating flows & Phase 8 (`s09,s18,s19,s21,s30`, round 2 Check 1) |
| Plan Acceptance 3: Ctrl-C exits 130 with terminal restored | **MET** | `src/cli/interactive/menu-terminal.ts:124-137,151`, `tests/cli/interactive-entry.test.mjs:49-56,94-113`, Phase 8 (`s27,s29` `stty` echo/icanon) |
| Plan Acceptance 4: `npm run build`, `npm test`, `npm run release:check`, `npm run distribute:check` pass | **MET** | Phase 8 round 1 (`build`, `release:check`, `distribute:check` exit 0) & round 2 (full `npm test` exit 0 under `/tmp`, 2 env skips: Windows-only suite, VS Code CLI not on PATH) |
| Phase 7 Docs checks: line limits, zero "one-shot", zero unsupported Coordinator text, links | **MET** | `README.md` 298 (<300), `docs/system-architecture.md` 792 (<800), `docs/project-changelog.md` 788 (<800); both greps empty; 54/54 new/changed markdown links & anchors resolve in repo |

## Critical Issues

None.

## Warnings

### W1. VS Code post-publish test wires companion console but asserts only settings prompt (`tests/cli/interactive-targets.test.mjs:386-397`)
- **Location:** `tests/cli/interactive-targets.test.mjs:386-397`
- **Issue:** Test `'the questions about VS Code still come after a publish of that harness'` injects both `vscodeSettingsConsole: console('settings')` and `vscodeCompanionConsole: console('companion')`, yet only checks `assert.ok(asked.includes('settings'))` (line 396). Because `fakeEngine` emits no companion VSIX descriptor on disk, `coordinateVscodeCompanionInstallation` never prompts.
- **Concrete failure scenario:** A regression in TTY/stdin handoff or exit-code handling between the settings prompt and the second (`readline/promises`) companion prompt—or an early return before companion coordination—passes this test while breaking interactive VS Code companion installs. Coupled with the live VS Code CLI skip in `test:integration`, the companion prompt inside the menu remains unverified at runtime.
- **Fix:** Add a fixture descriptor + stub editor test asserting both `'settings'` and `'companion'` prompts run in order, or narrow the test title to match the single settings assertion.

### W2. Uncaught `commandContext` call in `publish-flow.ts:124` bypasses menu error boundary (`src/cli/interactive/publish-flow.ts:122-128`)
- **Location:** `src/cli/interactive/publish-flow.ts:122-128`
- **Issue:** `readInstalled` (`publish-flow.ts:53-62`) catches `ControlPlaneError` from `commandContext(context, scope)`. `confirmationLines` (`publish-flow.ts:124`) calls `commandContext(context, scope)` again—re-reading `.evcrate/targets/manifest.json` and all 7 target manifests—without a `try/catch`.
- **Concrete failure scenario:** If `cwd`, `packageRoot`, or a target manifest is removed, becomes unreadable, or is replaced by a symlink while the harness list or Orca-mode prompt is open, `confirmationLines` throws `ControlPlaneError` uncaught out of `runMainMenu`, crashing the whole menu via `src/cli/evcrate.ts:47` with exit 6 (`INTERNAL_ERROR`) and a stack trace instead of displaying `error <CODE>` and returning to `Targets`.
- **Fix:** Return `packageRoot` from `readInstalled` (already computed at line 57) and pass it into `confirmationLines`.

## Suggestions

### S1. Recovery text omits fail-closed `RECOVERY_FAILED` outcome (`src/cli/interactive/recover-flow.ts:50`, `docs/interactive-cli.md:187`)
- **Location:** `src/cli/interactive/recover-flow.ts:50`, `docs/interactive-cli.md:187`
- **Failure scenario:** An operator hits `RECOVERY_FAILED` (exit 5)—for example after a mid-rename SIGKILL (Context Pack Point #1)—after reading `"Finishes or undoes a publish that was interrupted"`, with no note in the Recover section that recovery fails closed on unexpected state and requires rerunning with `--debug` to resolve manually.
- **Fix:** Add one sentence in `docs/interactive-cli.md:187` explaining fail-closed exit 5 and `--debug` inspection.

### S2. Cross-phase duplicated PTY test helpers and shorter kill guard (`tests/cli/interactive-prompts.test.mjs:221,238-241`)
- **Location:** `tests/cli/interactive-prompts.test.mjs:221,238-241` vs `tests/cli/interactive-test-helpers.mjs:140-151`
- **Failure scenario:** `quote`, `hasScript`, and `inTerminal` were duplicated when Phase 2 extracted `interactive-test-helpers.mjs`, and `runChild` retains a hardcoded `15_000` ms SIGKILL guard instead of `HANG_GUARD_MS` (`60_000` ms). Under heavy machine load (as seen in Phase 2), the 15 s guard can flake.
- **Fix:** Reuse `shellQuote`, `inTerminal`, and `HANG_GUARD_MS` from `./interactive-test-helpers.mjs`.

### S3. Coordinator kit README link to `docs/` breaks in unpacked release packages (`bots/orca/coordinator/README.md:59`)
- **Location:** `bots/orca/coordinator/README.md:59` (Context Pack Point #3)
- **Failure scenario:** `package.json#files` ships `bots/orca/**` and `README.md` without `docs/`. Opening `../../../docs/upgrade-backup-and-leftover-guidance.md` from an installed tarball fails with ENOENT. Mitigated because lines 62–69 list all 19 replaced HOME files inline (tested by `interactive-targets.test.mjs:247`).
- **Fix:** Reference `docs/upgrade-backup-and-leftover-guidance.md` as plain text (like line 145) or note it is repository-only.

### S4. Post-install Coordinator next steps hardcode `~/.evcrate/orchestration.json` and Linux-only Targets (`src/cli/interactive/bots-install-flow.ts:19-25`)
- **Location:** `src/cli/interactive/bots-install-flow.ts:19-25`
- **Failure scenario:** A user with custom `EVCRATE_HOME` edits `~/.evcrate/orchestration.json` instead of `$EVCRATE_HOME/.evcrate/orchestration.json`, or a Windows/macOS user follows steps 1–2 into `Targets` where Publish and Orca mode are disabled.
- **Fix:** Format step 3 using `orchestrationModePath(homeRoot)` (already resolved at line 29) and note Linux-only on non-Linux platforms.

### S5. Roadmap entry still says verification gates open (`docs/project-roadmap.md:57`)
- **Location:** `docs/project-roadmap.md:57`
- **Failure scenario:** After merge into `develop`, roadmap readers see `IN PROGRESS (... final verification gates open)` despite Phase 8 completion.
- **Fix:** Update status line when closing the branch/merge.

## Judgement of Context Pack Reported Points

1. **Interrupted publish killed between rename and progress record (`src/distribution/publication-recovery.ts:1301-1308`, `src/distribution/publication.ts:620-640`):**
   - **Verdict:** Engine defect **dismissed as pre-existing / out-of-branch** (track separately as high-priority engine fix); copy nuance recorded as **S1 (Low)**.
   - **Evidence:** `git diff 96c0b66d..479e452c` has zero edits to `publication-recovery.ts` and only adds `export` to 5 existing helpers in `publication.ts` (`markerPath`, `homePriorOwnership`, `projectPriorOwnership`, `projectStateRoot`, `assertProjectMarkerBinding`). The menu does **not** make the bug worse: `publish-flow.ts:44-49,168` and `recover-flow.ts:48-57` always require `[y/N]` confirmation, invoke `evcrate recover` once via `main()`, never retry automatically, surface exit 5 + `--debug`, and return cleanly to the menu. What `recover-flow.ts:50` and `docs/interactive-cli.md:187` say is accurate for recoverable interrupts (e.g., Phase 8 round 2 Interrupt C), but could be clearer that recovery fails closed on unexpected state (S1).
2. **Three Esc presses 0.4 s apart in Bots menu count as one:**
   - **Verdict:** **Dismissed (not a defect).**
   - **Evidence:** Directly reproduced with `node -e` against `node:readline`'s `emitKeypressEvents` on a bare `PassThrough`: three `\x1b` bytes at 0 ms, 400 ms, 800 ms produce a single `keypress` event at 801 ms (`{"sequence":"\u001b\u001b\u001b","name":"escape","ctrl":false,"meta":true,"shift":false}`) because Node's default `escapeCodeTimeout` is 500 ms (`> 400 ms`). At 1.2 s gaps each Esc times out individually; at top menu one Esc exits. Already documented in `phase-01-terminal-and-prompt-kit.md:14` and `tests/cli/interactive-prompts.test.mjs:155`. `Ctrl-D` gives immediate back navigation without timeout.
3. **Link in `bots/orca/coordinator/README.md:59` to `docs/` breaks in unpacked release package:**
   - **Verdict:** **Low / Suggestion (S3)** — confirmed via `package.json#files` (`docs/` excluded, same pattern as `README.md`); non-blocking because inline backup loop at lines 62–69 already covers all 19 HOME replaced files.

## Cross-Phase & Ledger Check

- **Public exports & frozen interfaces:** `src/distribution/index.ts:11-17` preserves exact `src/index.ts` export set (`tests/distribution/publication-installed-targets.test.mjs:179-191`). `src/bots/` is internal (not re-exported by `src/index.ts`). Zero changes to existing commands, flags, output formats, or exit codes outside the 5 plan-named interface changes.
- **Dead/unused code:** Checked all exports across 22 new/changed runtime modules; zero dead runtime exports.
- **Security:** No shell execution of user strings (in-process `main(argv)`, `--option=value` prevents leading-dash flag injection); terminal escape/bidi sanitization on all displayed strings (`terminal-text.ts`); symlink/traversal checks across `bot-candidates.ts`, `publication-installed-targets.ts`, `orchestration-mode-seed.ts`, `project-form.ts`; pre/post-confirmation content snapshots guard every `--force` write; no file contents leaked to terminal.
- **Ledger items on record:** Phase 1 S1–S4, Phase 2 S1–S2, State-leak W1–W2/S1–S2, Phase 3 S1/S4/S5, Phase 4 W1/S1–S3, Phase 5 S1, Phase 6 W2/S1–S2/regular-file `~/.evcrate`, Extra Commit S1–S2 — verified none compound into worse cross-phase behavior (notably, a symlinked `~/.evcrate` without `orchestration.json` is still rejected with `PATH_UNSAFE` by `installedPublicationTargets` before `Orca mode` or `askOrcaMode` can proceed).

## Reviewed Files (80)

- **Docs & README (10):** `README.md`, `docs/code-standards.md`, `docs/codebase-summary.md`, `docs/interactive-cli.md`, `docs/orca-bot-architecture.md`, `docs/project-changelog.md`, `docs/project-overview-pdr.md`, `docs/project-roadmap.md`, `docs/system-architecture.md`, `docs/upgrade-backup-and-leftover-guidance.md`
- **Coordinator kit (5):** `bots/orca/coordinator/README.md`, `bots/orca/coordinator/SOUL.md`, `bots/orca/coordinator/memory-seed.md`, `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`, `bots/orca/coordinator/template.json`
- **Plans (5):** `plans/261222-2118-interactive-cli/plan.md`, `phase-02-menu-shell-and-entry.md`, `phase-03-coordinator-kit-and-library.md`, `phase-07-docs.md`, `phase-09-closed-output-pipe.md`
- **Source — Bots (8):** `src/bots/bot-candidates.ts`, `bot-install-plan.ts`, `bot-inventory.ts`, `bot-manifest.ts`, `bot-operations.ts`, `bot-soul-renderer.ts`, `bot-template-registry.ts`, `bot-update-plan.ts`
- **Source — CLI core (8):** `src/cli/arguments.ts`, `bots-arguments.ts`, `bots-command.ts`, `dispatch.ts`, `evcrate.ts`, `main.ts`, `orchestration-command.ts`, `orchestration-mode-seed.ts`, `output.ts` (9 files)
- **Source — CLI interactive (18):** `src/cli/interactive/bot-rows.ts`, `bots-area.ts`, `bots-install-flow.ts`, `bots-update-flow.ts`, `command-bridge.ts`, `line-prompts.ts`, `list-prompts.ts`, `main-menu.ts`, `menu-gate.ts`, `menu-terminal.ts`, `orca-mode-flow.ts`, `project-form.ts`, `publish-flow.ts`, `publish-summary.ts`, `recover-flow.ts`, `replaced-settings.ts`, `targets-area.ts`, `terminal-text.ts`
- **Source — Distribution (3):** `src/distribution/index.ts`, `publication-installed-targets.ts`, `publication.ts`
- **Tests (22):** `tests/bots/bot-candidates.test.mjs`, `bot-manifest.test.mjs`, `bot-operations.test.mjs`, `bot-soul-renderer.test.mjs`, `bot-template-loader.test.mjs`, `bots-kit-integration.test.mjs`, `bots-test-helpers.mjs`, `coordinator-kit.test.mjs`; `tests/cli/arguments.test.mjs`, `bots-arguments.test.mjs`, `bots-cli.test.mjs`, `closed-output-pipe.test.mjs`, `interactive-bots.test.mjs`, `interactive-entry.test.mjs`, `interactive-menu.test.mjs`, `interactive-prompts.test.mjs`, `interactive-targets.test.mjs`, `interactive-test-helpers.mjs`, `orchestration-command.test.mjs`, `package-smoke.test.mjs`, `vscode-settings-registration.test.mjs`; `tests/distribution/publication-installed-targets.test.mjs`

## Merge Risk Summary

**Merge risk: medium**

**Alignment:** good ✅
- Implements all owner decisions (D1–D6, A1–A7, B1–B5, P1, Phase 9) and 5 named interface changes in `plans/261222-2118-interactive-cli/plan.md` with zero drive-bys, zero production dependencies, and intact `src/index.ts` exports (`tests/distribution/publication-installed-targets.test.mjs:179-191`).

**Impact:** medium 👀
- 80 files (+6143 / -185) across CLI entry (`src/cli/evcrate.ts`), argument/dispatch/output (`src/cli/arguments.ts`, `dispatch.ts`, `output.ts`), bot manifests (`src/bots/bot-manifest.ts`), and new interactive menu flows (`src/cli/interactive/`). Touches bare-CLI TTY behavior, `bots update --all` scope, `.evcrate/orchestration.json` creation, and `--force` overwrite flows; mitigated by `main()` reuse, `[y/N]` confirmations, and pre/post-question content snapshots.

**Verification:** decent 👀
- On `479e452c`: `npm run build`, `npm run release:check`, `npm run distribute:check` exit 0 (Phase 8 round 1) and full `npm test` exit 0 across 16 suites under `/tmp` (Phase 8 round 2; 2 skips: Windows-only suite, VS Code CLI not on PATH), plus hands-on PTY tests in temp homes. Gaps: non-Linux (`win32`/`darwin`) verified only via injected `runtime.platform`; VS Code companion post-publish prompt untested in `tests/cli/interactive-targets.test.mjs:386-397`; mid-rename SIGKILL recovery exposes pre-existing `publication-recovery.ts:1301-1308` bug (frequency check pending separately).

**Rollback cost:** medium 👀
- Code and docs revert cleanly via Git with zero schema bump or dependencies, but any Coordinator installed with this release writes `project: null` in `.evcrate/bot-manifest.json` (`src/bots/bot-manifest.ts:36`), which older `evcrate` releases reject as `VALIDATION_INVALID` (`docs/project-changelog.md:11`).

**Error detection:** good ✅
- Fail-closed error surfacing across `command-bridge.ts:71-73`, `publication-installed-targets.ts:16-48`, `orca-mode-flow.ts:32-52`, and `evcrate.ts:21-28` (ignores `EPIPE` only on non-TTY streams; `ENOSPC` exits 1, lost TTY exits 130). Narrow uncaught `commandContext` throw at `publish-flow.ts:124` still surfaces exit 6 visibly rather than failing silently.

## Unresolved Questions

1. Results of the parallel Phase 8 round 3 check (frequency of mid-rename SIGKILL `RECOVERY_FAILED`, kill after progress record, manual recovery path) are still pending; decide whether to track the pre-existing `publication-recovery.ts:1301-1308` bug in a separate issue/plan before or after merging `feat/interactive-cli`.
2. Should W1 (`tests/cli/interactive-targets.test.mjs:386-397`) and W2 (`src/cli/interactive/publish-flow.ts:124`) be fixed on this branch before merge or accepted as follow-up?
