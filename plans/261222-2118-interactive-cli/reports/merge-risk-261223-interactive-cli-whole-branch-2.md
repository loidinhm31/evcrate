# Merge Risk Assessment: Interactive CLI Whole Branch (Round 2)

- **Date:** 2026-12-23
- **Mode:** `--assess-only` (Steps 1–3, 6)
- **Scope:** Working tree vs merge base (`git diff --no-ext-diff --no-textconv 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb --`)
- **Verified base commit:** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb` (local `develop`)
- **Merge base (`BASE`):** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb`
- **Source (`HEAD`):** `1a819f54cbfdd21578d037f73317b7cdf33fb41a` (`feat/interactive-cli`, clean working tree, 0 untracked files before report writes)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` (and phase files 01–09)
- **Diff size:** 80 files changed, 6217 insertions(+), 185 deletions(-) across 12 commits (latest commit `479e452c..1a819f54`: 11 files, +155 / -81)

## Visual Summary (`show-me`)

```mermaid
flowchart TD
  CLI["src/cli/evcrate.ts<br/>EPIPE non-TTY guard + TTY gate"]
  CLI -->|"bare + TTY + !CI + !dumb"| Shell["src/cli/interactive/ (18 files)<br/>prompts, bridge, Bots & Targets menus"]
  CLI -->|"args or non-TTY"| Main["src/cli/main.ts -> arguments.ts -> dispatch.ts -> output.ts"]
  Shell -->|"query(--json) & run() via argv[]"| Main
  Shell -->|"read-only candidates & snapshots"| BotsCand["src/bots/bot-candidates.ts"]
  Shell -->|"read-only marker ownership"| DistInst["src/distribution/publication-installed-targets.ts"]
  Main --> Bots["src/bots/ (7 modified)<br/>nullable project, orca-coordinator template"]
  Main --> Orch["src/cli/orchestration-command.ts<br/>orchestration set (no publish)"]
  Bots --> Kit["bots/orca/coordinator/<br/>template.json, SOUL markers, seed ids, README"]
  DistInst --> Pub["src/distribution/publication.ts<br/>(5 existing helpers exported; index.ts parity kept)"]
```

```text
Whole-branch surface (80 files; * = updated in fix commit 1a819f54):
├── bots/orca/coordinator/   (5 files; *README.md repo path wording)
├── docs/ & README.md       (10 files; *interactive-cli.md recovery note, *project-roadmap.md status)
├── plans/261222-2118-.../   (5 files: phase-09 + plan cross-links)
├── src/bots/                (8 files: bot-candidates.ts + nullable project/coordinator support)
├── src/cli/                 (9 files: evcrate.ts, orchestration-command.ts, args/dispatch/output)
├── src/cli/interactive/    (18 files; *publish-flow.ts readContext, *recover-flow.ts exit-5 warning,
│                            *targets-area.ts targetsWork, *bots-install-flow.ts next steps)
├── src/distribution/        (3 files: publication-installed-targets.ts, explicit index.ts, 5 exports)
└── tests/                  (22 files; *interactive-targets/bots/prompts + *interactive-test-helpers.mjs)
```

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- All owner decisions (D1–D6, A1–A7, B1–B5, P1, Phase 9 closed output pipe) and all 5 named interface changes in `plans/261222-2118-interactive-cli/plan.md` are implemented with zero unrelated drive-bys and zero production dependencies (`package.json`).
- Public `src/index.ts` export surface is preserved bit-for-bit (`src/distribution/index.ts:11-17`, asserted in `tests/distribution/publication-installed-targets.test.mjs:179-191`); fix commit `1a819f54` touches only the 11 files needed for round-1 review findings.

**Impact:** medium 👀
- Broad additive change (80 files, +6217 / -185) touching CLI entrypoint (`src/cli/evcrate.ts`), argument/dispatch/output (`src/cli/arguments.ts`, `bots-arguments.ts`, `dispatch.ts`, `output.ts`), bot manifest parsing (`src/bots/bot-manifest.ts`), and 18 new interactive modules (`src/cli/interactive/`).
- Touches user-facing and state-mutating boundaries: bare `evcrate` in TTY opens menu (was exit 2), `bots update --all` includes Coordinators, `orchestration set` creates `.evcrate/orchestration.json`, and menu flows offer confirmed `--force` overwrites. Mitigated by `main()` reuse (`src/cli/interactive/command-bridge.ts:51-76`), default-No `[y/N]` confirmations, pre/post-question content snapshots (`src/bots/bot-candidates.ts:64-82`), guarded `readContext` in `src/cli/interactive/publish-flow.ts:55-64,145-162`, and zero edits to `src/distribution/publication-recovery.ts`.
- Minor doc risk in `docs/interactive-cli.md:182`: recovery backup warning names project-scope `.evcrate-publish-*` only and omits HOME-scope `~/.evcrate/publication/release-*` (`src/distribution/publication.ts:34,70-72,79`).

**Verification:** poor ⚠️
- Required build/test verification for the assessed HEAD `1a819f54` (which modifies 4 runtime `.ts` files and 4 test files) has not yet completed: a concurrent `evc-tester` (`task_f8f82904e6d0`) is running `npm run build`, full `npm test`, `release:check`, and `distribute:check` in this worktree, and this assessor did not run build or test commands per scope.
- Prior commit `479e452c` (69 unchanged branch files) passed `npm run build`, `npm run release:check`, `npm run distribute:check`, and full `npm test` (16 suites under `/tmp`, 2 env skips: Windows-only suite, VS Code CLI not on PATH), plus hands-on PTY and recovery-interrupt testing (`tester-261223-interactive-cli-phase-08.md`, `-08-2.md`, `-08-3.md`). Once the concurrent tester confirms exit 0 on `1a819f54` (including the new dual VS Code prompt test at `tests/cli/interactive-targets.test.mjs:484-507`), Verification improves to `decent 👀` with remaining gaps limited to native non-Linux runtime (follow-up work) and live VS Code CLI.

**Rollback cost:** medium 👀
- Code, tests, and docs revert cleanly via `git revert` with zero schema-version bump, zero data migrations, and zero new dependencies.
- Operational caveat once used: installing `orca-coordinator` writes `"project": null` in `.evcrate/bot-manifest.json` (`src/bots/bot-manifest.ts:36`), which older `evcrate` releases reject as `VALIDATION_INVALID` (`plans/261222-2118-interactive-cli/plan.md` Interface change 3, `docs/project-changelog.md:11`). Confirmed `--force` overwrites rely on `<state-home>/bot-backups/` for manual restoration.

**Error detection:** good ✅
- All `commandContext` calls in `src/cli/interactive/` are now wrapped against `ControlPlaneError` (`src/cli/interactive/publish-flow.ts:55-64,145-162`, `src/cli/interactive/orca-mode-flow.ts:46`), surfacing `error <CODE>` and returning cleanly to `Targets` instead of crashing the menu.
- Command failures surface exit code and `--debug` guidance (`src/cli/interactive/command-bridge.ts:71-73`), marker/path errors surface explicitly (`src/distribution/publication-installed-targets.ts:16-48`), `src/cli/evcrate.ts:21-28` suppresses only non-TTY `EPIPE` (keeping `ENOSPC` exit 1 and lost-TTY exit 130 fatal), and `src/cli/interactive/recover-flow.ts:52` warns explicitly about fail-closed exit 5.

## Evidence Table

| Category | Evidence | Location / Report |
|---|---|---|
| Alignment | Plan decisions D1–D6, A1–A7, B1–B5, P1, Phase 9, IC1–IC5 matched; 0 prod deps; `src/index.ts` parity kept; fix commit limited to 11 owned files | `plans/261222-2118-interactive-cli/plan.md`, `package.json`, `src/distribution/index.ts:11-17`, `git diff --stat 479e452c 1a819f54` |
| Impact | `git diff --stat 96c0b66d 1a819f54` (80 files, +6217/-185); `publication-recovery.ts` 0 diff; `bots-install-flow.ts:15` -> `targets-area.ts:22` acyclic; `docs/interactive-cli.md:182` omits HOME `release-*` backup path | `src/cli/evcrate.ts:21-42`, `src/cli/interactive/publish-flow.ts:55-64,145-162`, `src/distribution/publication.ts:34,70-72,79`, `docs/interactive-cli.md:182` |
| Verification | Assessed HEAD `1a819f54` build/test/release/distribute gates running concurrently (not yet complete on disk); `479e452c` passed all gates (16 suites, 2 env skips) + PTY/interrupt checks | `/home/loidinh/WS/evcrate/plans/261222-2118-interactive-cli/reports/tester-261223-interactive-cli-phase-08.md`, `-08-2.md`, `-08-3.md`, `tests/cli/interactive-targets.test.mjs:350-369,484-507` |
| Rollback cost | `schemaVersion: 1` kept; `project: null` incompatible with older `evcrate`; backups stored before `--force` writes | `src/bots/bot-manifest.ts:36,71-93`, `docs/project-changelog.md:11`, `docs/interactive-cli.md:155` |
| Error detection | Guarded `readContext` (`publish-flow.ts:55-64,161`), explicit `error <CODE>` handling, `EPIPE`-only filter, `ENOSPC` exit 1, lost-TTY exit 130, exit-5 recovery warning | `src/cli/evcrate.ts:21-28,47-59`, `src/cli/interactive/command-bridge.ts:71-73`, `src/cli/interactive/publish-flow.ts:55-64,145-162`, `src/cli/interactive/recover-flow.ts:52` |

## Unresolved Questions

1. Wait for the concurrent `evc-tester` (`task_f8f82904e6d0`) report on `1a819f54` confirming `npm run build`, full `npm test`, `release:check`, and `distribute:check` exit 0 before merging.
2. Decide whether to amend `docs/interactive-cli.md:182` to include HOME-scope `~/.evcrate/publication/release-*` alongside `.evcrate-publish-*` before merge or fold it into the post-merge recovery fix (item 100).
