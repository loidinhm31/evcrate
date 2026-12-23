# Code Review Report: Interactive CLI Whole Branch (Round 2)

- **Branch:** `feat/interactive-cli`
- **Fix Commit Reviewed:** `479e452ce41a5dd4bb49d32ef6e49ea0839249b5..1a819f54cbfdd21578d037f73317b7cdf33fb41a` (1 commit, 11 files, +155 / -81)
- **Whole-Branch Scope:** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb..1a819f54cbfdd21578d037f73317b7cdf33fb41a` (12 commits, 80 files, +6217 / -185)
- **Plan:** `plans/261222-2118-interactive-cli/plan.md`
- **Score:** **9.3 / 10**
- **Merge Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-whole-branch-2.md`
- **Execution Boundary:** Static review only; concurrent `evc-tester` runs build, `npm test`, `release:check`, and `distribute:check` on `1a819f54`.

## Overall Assessment

Fix commit `1a819f54` cleanly resolves 6 of the 7 earlier whole-branch findings (both warnings W1–W2 and suggestions S2–S5) and partially resolves S1 without introducing runtime regressions, import cycles, or frozen-contract breaks. All `src/cli/interactive/*.ts` files stay well under 200 LOC (14–177 LOC), all `commandContext` calls are now guarded against `ControlPlaneError`, and regression tests cover both VS Code post-publish prompts, mid-flow missing-build errors, and Linux vs non-Linux Coordinator next steps. One new warning remains: the backup-folder note added to `docs/interactive-cli.md:182` names only project-scope `.evcrate-publish-*` and omits HOME-scope `~/.evcrate/publication/release-*`.

## Visual (`show-me`)

```mermaid
flowchart LR
  subgraph Fix["Fix commit 479e452c..1a819f54 (11 files)"]
    PF["publish-flow.ts<br/>readContext() guards both<br/>commandContext() calls"]
    RF["recover-flow.ts<br/>adds exit 5 / stuck-state warning"]
    TA["targets-area.ts<br/>exports targetsWork()"]
    BIF["bots-install-flow.ts<br/>coordinatorNextSteps() uses<br/>orchestrationModePath + targetsWork"]
    DOCS["docs/interactive-cli.md (W1)<br/>docs/project-roadmap.md<br/>bots/orca/coordinator/README.md"]
    TESTS["interactive-targets/bots/prompts<br/>+ interactive-test-helpers.mjs"]
  end
  BIF -->|"acyclic runtime import (S1)"| TA
  TA -->|"publish / recover / orca flows"| PF
  TA --> RF
```

```text
src/cli/interactive/ runtime import direction (DAG, zero cycles):
  main-menu
    ├── bots-area
    │     ├── bots-update-flow ──► bot-rows, command-bridge, line/list-prompts
    │     └── bots-install-flow ──► bot-rows, bots-update-flow, project-form
    │                               └── targets-area (NEW: targetsWork only; lateral edge, no cycle)
    └── targets-area
          ├── publish-flow ──► orca-mode-flow, publish-summary, recover-flow
          ├── recover-flow ──► command-bridge, line/list-prompts
          └── orca-mode-flow ──► recover-flow (type-only import from bot-rows erased at runtime)
```

## Resolution of the Seven Earlier Findings

| Earlier finding | Status | Evidence (`1a819f54`) |
|---|---|---|
| **W1:** VS Code test wired companion console but asserted only settings prompt (`tests/cli/interactive-targets.test.mjs:438-450` on `479e452c`) | **Resolved** | `tests/cli/interactive-targets.test.mjs:467-507` adds `writeCompanion` (valid `evcrate-vscode-companion-descriptor-v1` + VSIX + SHA-256), injects `vscodeEditorExecutable`, stub `processRunner`, and `writeStderr() {}`, and asserts `asked` is `['settings', 'companion']` in order (`line 505`) and `editorCalls` is `['--version', '--show-versions']` with zero install calls (`line 506`). Verified against `src/cli/vscode-companion-installation.ts:242-377` and `src/cli/vscode-editor-launcher.ts:132-137`. |
| **W2:** Uncaught `commandContext` in `publish-flow.ts:124` bypassed menu error boundary | **Resolved** | `src/cli/interactive/publish-flow.ts:55-64` replaces `readInstalled` with `readContext<T>`, catching `ControlPlaneError` into `endWithError`; used for both `installedPublicationTargets` (`line 145`) and `invocation.packageRoot` (`line 161`). `confirmationLines` (`line 125`) takes `packageRoot: string`. Zero unguarded `commandContext` callers remain in `src/cli/interactive/` (`publish-flow.ts:59`, `orca-mode-flow.ts:46`). Regression tests delete `.evcrate/source` and `.evcrate/targets/manifest.json` mid-flow (`tests/cli/interactive-targets.test.mjs:350-369`). |
| **S1:** Recovery text omitted fail-closed `RECOVERY_FAILED` outcome | **Partially resolved** | `src/cli/interactive/recover-flow.ts:51-53` adds `'It can fail (exit code 5), and evcrate may then be unable to publish or recover there.'` (tested at `tests/cli/interactive-targets.test.mjs:593`). `docs/interactive-cli.md:182` adds failure warning, **but** names only `.evcrate-publish-*` and omits HOME-scope `~/.evcrate/publication/release-*` (tracked as new **W1**). |
| **S2:** Duplicated PTY test helpers and 15 s kill guard in `interactive-prompts.test.mjs` | **Resolved** | `tests/cli/interactive-test-helpers.mjs:157-184` extracts `runProgram` with `HANG_GUARD_MS` (`60_000` ms) returning `{ code, output, stepsLeft, elapsed }` and wraps `runInTerminal`. `tests/cli/interactive-prompts.test.mjs:10-12,227-278` deletes duplicate `runChild`, `quote`, `hasScript`, `inTerminal` and reuses shared helpers. All `interactive-entry.test.mjs` callers remain compatible. |
| **S3:** Broken `../../../docs/` link in unpacked `bots/orca/coordinator/README.md:59` | **Resolved** | `bots/orca/coordinator/README.md:59` replaced link with plain repository path `` `docs/upgrade-backup-and-leftover-guidance.md` of the EVCrate repository `` (matching line 145). `grep -rn "\.\./docs" bots/orca/` is empty; inline 19-file backup loop intact (`lines 62-69`). |
| **S4:** Coordinator next steps hardcoded `~/.evcrate/orchestration.json` and Linux-only Targets | **Resolved** | `src/cli/interactive/bots-install-flow.ts:22-37,72-74` computes `coordinatorNextSteps(context, homeRoot)` using `orchestrationModePath(homeRoot)` on Linux and omitting `Targets`/`orchestration.json` steps outside Linux (`!targetsWork(context)`). `tests/cli/interactive-bots.test.mjs:30,473-502` pins `platform: 'linux'` in `setup(t)` and verifies custom `EVCRATE_HOME` path plus `win32`/`darwin` output. |
| **S5:** `docs/project-roadmap.md:57` still said verification gates open | **Resolved** | `docs/project-roadmap.md:57` updated to `IN PROGRESS (2026-12-23; implemented and documented, final checks passed on \`479e452c\`; the merge waits for the owner's decision)` — accurately reflects verified commit without claiming unrun checks on `1a819f54`. |

## Critical Issues

None.

## Warnings

### W1. Recovery backup-folder note in `docs/interactive-cli.md:182` omits HOME-scope transaction folder
- **Location:** `docs/interactive-cli.md:182` (engine authority: `src/distribution/publication.ts:34,70-72,79`)
- **Issue:** Under `### Recover` (which covers both `Home` and `This project`), line 182 states: `Do not delete the .evcrate-publish-* folder it leaves behind, because it can hold the only copies of files the publish replaced.` In `src/distribution/publication.ts:70-72,79`, `.evcrate-publish-<releaseId>` is only the **project-scope** transaction workspace; **HOME-scope** publications store their transaction workspace and `backups/` directory at `~/.evcrate/publication/release-<releaseId>` (`PUBLICATION_STATE_DIRECTORY = '.evcrate/publication'`).
- **Concrete failure scenario:** A HOME publish is interrupted and `evcrate recover --scope home` fails with `RECOVERY_FAILED` (exit 5). An operator reads `docs/interactive-cli.md:182`, sees no `.evcrate-publish-*` directory in `$HOME`, assumes `~/.evcrate/publication/` contains only disposable state, and deletes it to unblock future publishes—permanently destroying `release-<releaseId>/backups/`, the only copies of replaced HOME settings such as `.claude/settings.json` or `.codex/config.toml`.
- **Fix:** Update the last sentence of `docs/interactive-cli.md:182` to name both locations: `.evcrate-publish-*` (in a project) and `~/.evcrate/publication/release-*` (in your home folder).

## Suggestions

### S1. Lateral runtime import from Bots area to Targets area (`src/cli/interactive/bots-install-flow.ts:15` -> `src/cli/interactive/targets-area.ts:22`)
- **Location:** `src/cli/interactive/bots-install-flow.ts:15`, `src/cli/interactive/targets-area.ts:22`
- **Issue:** `bots-install-flow.ts` imports `targetsWork` from `targets-area.ts`, pulling the entire Targets menu and distribution-publication module subtree into the Bots install module solely for `(runtime.platform ?? process.platform) === 'linux'`.
- **Concrete failure scenario:** No cycle exists today, and `main-menu.ts` loads both areas anyway. However, `orca-mode-flow.ts:7` already references `type { BotStatus }` from `./bot-rows.js`; if a future change in `targets-area.ts`, `publish-flow.ts`, or `orca-mode-flow.ts` adds a runtime import from `bots-area.ts` or `bots-install-flow.ts`, CommonJS module loading will hit a circular dependency where top-level references can evaluate to `undefined`.
- **Fix:** When the Windows follow-up updates `targetsWork`, move that 1-line helper to a shared leaf/shell module (e.g., `menu-gate.ts` or `main-menu.ts`) to keep `bots-*` and `targets-*` decoupled without duplicating the predicate.

### S2. Roadmap row cites pre-fix commit `479e452c` and remains `IN PROGRESS` (`docs/project-roadmap.md:57`)
- **Location:** `docs/project-roadmap.md:57`
- **Concrete failure scenario:** If `feat/interactive-cli` merges into `develop` without updating line 57 at/after merge, `develop`'s roadmap continues to report the merged feature as `IN PROGRESS ... passed on 479e452c; the merge waits for the owner's decision`.
- **Fix:** Flip the status to `DONE` with the merged SHA and `1a819f54` test gate result when closing the merge.

## Judgement of Context Pack Points

1. **Truthfulness of new recovery text (`src/cli/interactive/recover-flow.ts:51-53`, `docs/interactive-cli.md:182`):**
   - `src/cli/interactive/recover-flow.ts:51-53`: **TRUE** for both HOME and project scopes. Confirmed against `tester-261223-interactive-cli-phase-08-3.md` Steps 2–3 (10/20 timed kills fail with `RECOVERY_FAILED`, exit 5; subsequent publish and recover attempts exit 5) and `src/distribution/publication-recovery.ts:1285-1335`.
   - `docs/interactive-cli.md:182`: **First two sentences TRUE** (`RECOVERY_FAILED` exit 5; interrupted publish files can stay; no evcrate command clears that state). **Third sentence TRUE for project scope only, incomplete for HOME scope** (tracked as **W1** above): project backups live in `.evcrate-publish-<id>/backups`, whereas HOME backups live in `~/.evcrate/publication/release-<id>/backups` (`src/distribution/publication.ts:34,70-72,79`).
2. **New import `src/cli/interactive/bots-install-flow.ts:15` -> `src/cli/interactive/targets-area.ts:22`:**
   - **Import cycle:** **NO.** Verified all 18 files in `src/cli/interactive/` via `grep -rn "^import " src/cli/interactive/`: `targets-area.ts` and its transitive runtime dependencies (`list-prompts`, `orca-mode-flow`, `publish-flow`, `recover-flow`, `publish-summary`, `replaced-settings`, `command-bridge`, `line-prompts`, `menu-terminal`, `terminal-text`) never import any `bots-*` module at runtime (`orca-mode-flow.ts:7` uses erased `import type { BotStatus }`). No new type-level cycle is introduced either.
   - **Unwanted cross-area dependency:** **Mild / non-blocking (tracked as S1).** Reusing `targetsWork` keeps the Linux-only predicate DRY for the upcoming Windows follow-up, and `main-menu.ts:2,8` already loads both areas together, so there is no runtime overhead. Still, importing the Targets area entrypoint from a Bots flow creates a lateral area edge worth extracting to a shared helper when Windows support edits it.

## Reviewed Files

- **Fix commit (`479e452c..1a819f54`, 11 files):** `bots/orca/coordinator/README.md`, `docs/interactive-cli.md`, `docs/project-roadmap.md`, `src/cli/interactive/bots-install-flow.ts`, `src/cli/interactive/publish-flow.ts`, `src/cli/interactive/recover-flow.ts`, `src/cli/interactive/targets-area.ts`, `tests/cli/interactive-bots.test.mjs`, `tests/cli/interactive-prompts.test.mjs`, `tests/cli/interactive-targets.test.mjs`, `tests/cli/interactive-test-helpers.mjs`
- **Cross-checked context & engine files (10):** `README.md`, `docs/code-standards.md`, `plans/261222-2118-interactive-cli/plan.md`, `src/cli/interactive/bots-area.ts`, `src/cli/interactive/command-bridge.ts`, `src/cli/interactive/main-menu.ts`, `src/cli/interactive/orca-mode-flow.ts`, `src/cli/vscode-companion-installation.ts`, `src/cli/vscode-editor-launcher.ts`, `src/distribution/publication.ts`, `src/distribution/publication-recovery.ts`, `tests/cli/interactive-entry.test.mjs`, `tests/cli/interactive-menu.test.mjs`
- **Whole-branch scope (`96c0b66d..1a819f54`):** 80 files total (69 files unchanged since round-1 review on `479e452c`, plus the 11 fix-commit files above).

## Merge Risk Summary

**Merge risk: medium**

**Alignment:** good ✅
- Implements all owner decisions (D1–D6, A1–A7, B1–B5, P1, Phase 9) and 5 named interface changes in `plans/261222-2118-interactive-cli/plan.md` with zero drive-bys, zero production dependencies (`package.json`), and intact `src/index.ts` exports (`src/distribution/index.ts:11-17`).

**Impact:** medium 👀
- 80 files (+6217 / -185) across CLI entrypoint (`src/cli/evcrate.ts`), args/dispatch/output, bot manifests (`src/bots/bot-manifest.ts`), and 18 new interactive modules (`src/cli/interactive/`). Touches bare-CLI TTY entry, `bots update --all`, `.evcrate/orchestration.json` creation, and confirmed `--force` overwrites; mitigated by `main()` reuse, default-No `[y/N]` prompts, content snapshots, and zero edits to `publication-recovery.ts`.

**Verification:** poor ⚠️
- Required build/test execution for assessed HEAD `1a819f54` (4 modified runtime `.ts` files, 4 modified test files) is still pending the concurrent `evc-tester` run; this review did not execute build or tests per scope. Pre-fix `479e452c` passed `npm run build`, `release:check`, `distribute:check`, full `npm test` (16 suites, 2 env skips: Windows-only suite, VS Code CLI), and hands-on PTY/recovery tests (`tester-261223-interactive-cli-phase-08*.md`). Upgrades to `decent 👀` once `1a819f54` gates pass (remaining gaps: non-Linux native runtime, live VS Code CLI).

**Rollback cost:** medium 👀
- Code, tests, and docs revert cleanly via Git with zero schema bump or new dependencies, but installing `orca-coordinator` writes `"project": null` in `.evcrate/bot-manifest.json` (`src/bots/bot-manifest.ts:36`), which older `evcrate` releases reject as `VALIDATION_INVALID` (`docs/project-changelog.md:11`).

**Error detection:** good ✅
- All `commandContext` calls in `src/cli/interactive/` are now guarded (`publish-flow.ts:55-64,145-162`, `orca-mode-flow.ts:46`), command/marker errors surface explicitly with exit codes and `--debug` hints (`command-bridge.ts:71-73`), `evcrate.ts:21-28` ignores only non-TTY `EPIPE`, and `recover-flow.ts:52` explicitly warns of fail-closed exit 5.

## Unresolved Questions

1. Should **W1** (`docs/interactive-cli.md:182` adding HOME-scope `~/.evcrate/publication/release-*` beside project-scope `.evcrate-publish-*`) be amended before merging `feat/interactive-cli` into `develop`, or folded into the post-merge recovery fix (item 100)?
2. Confirm the concurrent `evc-tester` run on `1a819f54` exits 0 for `npm run build`, full `npm test`, `release:check`, and `distribute:check` before executing the merge.
