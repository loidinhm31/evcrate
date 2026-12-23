# Merge Risk Assessment: Interactive CLI Whole Branch

- **Date:** 2026-12-23
- **Mode:** `--assess-only` (Steps 1–3, 6)
- **Scope:** Working tree vs merge base (`git diff --no-ext-diff --no-textconv 96c0b66d8484ef71946a3b6386fb4e25c77cc7eb --`)
- **Verified base commit:** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb` (local `develop`)
- **Merge base (`BASE`):** `96c0b66d8484ef71946a3b6386fb4e25c77cc7eb`
- **Source (`HEAD`):** `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` (`feat/interactive-cli`, clean working tree, 0 untracked files before report writes)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` (and phase files 01–09)
- **Diff size:** 80 files changed, 6143 insertions(+), 185 deletions(-) across 11 commits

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
Changed surface (80 files):
├── bots/orca/coordinator/   (5 files: template.json, SOUL markers, seeds, discovery, README)
├── docs/ & README.md       (10 files: interactive-cli.md + 9 doc updates)
├── plans/261222-2118-.../   (5 files: phase-09 added + plan cross-links)
├── src/bots/                (8 files: bot-candidates.ts + nullable project/coordinator support)
├── src/cli/                 (9 files: evcrate.ts, orchestration-command.ts, args/dispatch/output)
├── src/cli/interactive/    (18 files: terminal/prompts, bridge, main/bots/targets/publish/recover/orca flows)
├── src/distribution/        (3 files: publication-installed-targets.ts, explicit index.ts re-exports, 5 exports)
└── tests/                  (22 files: prompts, menu, entry, pipe, bots, targets, orchestration, installed-targets)
```

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- All owner decisions (D1–D6, A1–A7, B1–B5, P1, Phase 9 closed output pipe) and all 5 named interface changes in `plans/261222-2118-interactive-cli/plan.md` are implemented faithfully with zero unrelated drive-bys and zero production dependencies (`package.json`).
- Public `src/index.ts` export surface is preserved bit-for-bit (`src/distribution/index.ts:11-17`, verified by `tests/distribution/publication-installed-targets.test.mjs:179-191`).

**Impact:** medium 👀
- Broad additive change (80 files, +6143 / -185) touching CLI entrypoint (`src/cli/evcrate.ts`), argument/dispatch/output (`src/cli/arguments.ts`, `bots-arguments.ts`, `dispatch.ts`, `output.ts`), bot manifest parsing (`src/bots/bot-manifest.ts`), and 18 new interactive modules (`src/cli/interactive/`).
- Touches user-facing and state-mutating boundaries: bare `evcrate` in TTY opens menu (was exit 2), `bots update --all` now includes Coordinators, `orchestration set` creates `.evcrate/orchestration.json`, and menu flows offer confirmed `--force` overwrites for drifted bots and hand-installed Coordinators. Mitigated by `main()` reuse (`src/cli/interactive/command-bridge.ts:51-76`), `[y/N]` default-No confirmations, pre/post-question content snapshots (`src/bots/bot-candidates.ts:64-82`), and zero edits to publication promotion/recovery logic (`src/distribution/publication-recovery.ts` untouched).

**Verification:** decent 👀
- On `479e452c`: `npm run build`, `npm run release:check`, and `npm run distribute:check` all exited 0 (`tester-261223-interactive-cli-phase-08.md`), and full `npm test` exited 0 across all 16 suites with `TMPDIR` under `/tmp` (`tester-261223-interactive-cli-phase-08-2.md`: `cli` 342/343 with 1 Windows-only skip, `bots` 130/130, `publication` 148/148, `adapters` 247/247, `integration` 51/52 with 1 VS Code CLI skip). Hands-on PTY tests in temporary homes verified Coordinator install (exit 0), bot update/overwrite, home & project publish, Orca mode without publish, default-No declines, Esc/Quit/Ctrl-D/Ctrl-C (exit 130 + `stty` restored), and real home unchanged.
- Remaining evidence gaps: non-Linux (`win32`/`darwin`) disabling is tested only via injected `runtime.platform` (`tests/cli/interactive-targets.test.mjs:464-478`, native Windows is separate follow-up work); VS Code companion post-publish prompt is not exercised end-to-end (`tests/cli/interactive-targets.test.mjs:386-397` asserts `'settings'` only; live VS Code CLI test skipped); literal `evcrate version | true` blocked by local hook (covered by `tests/cli/closed-output-pipe.test.mjs`); mid-rename SIGKILL recovery hit pre-existing `src/distribution/publication-recovery.ts:1301-1308` bug (follow-up check in progress separately).

**Rollback cost:** medium 👀
- Code, tests, and docs are cleanly reversible via `git revert` with zero schema-version bump, zero data migrations, and zero dependency changes.
- Operational caveat once used: installing `orca-coordinator` writes `"project": null` to `.evcrate/bot-manifest.json` (`src/bots/bot-manifest.ts:36`), which older `evcrate` releases reject as invalid (`VALIDATION_INVALID`, documented in `plans/261222-2118-interactive-cli/plan.md` Interface change 3 and `docs/project-changelog.md:11`). Confirmed `--force` overwrites rely on `<state-home>/bot-backups/` for manual file restoration.

**Error detection:** good ✅
- All command failures surface exit code and `--debug` guidance (`src/cli/interactive/command-bridge.ts:71-73`); marker/path errors surface explicitly as `error <CODE>` rather than defaulting to "not installed" (`src/distribution/publication-installed-targets.ts:16-48`, `src/cli/interactive/orca-mode-flow.ts:32-52`).
- `src/cli/evcrate.ts:21-28` suppresses only `EPIPE` on non-TTY streams while keeping `ENOSPC` (exit 1) and terminal-loss `EIO` (exit 130) fatal (`tests/cli/closed-output-pipe.test.mjs:115-146`). Narrow uncaught `commandContext` throw at `src/cli/interactive/publish-flow.ts:124` still reports exit 6 visibly through `src/cli/evcrate.ts:47` (not swallowed).

## Evidence Table

| Category | Evidence | Location / Report |
|---|---|---|
| Alignment | Plan decisions D1–D6, A1–A7, B1–B5, P1, Phase 9, IC1–IC5 matched; 0 prod deps; 54/54 new doc links valid | `plans/261222-2118-interactive-cli/plan.md`, `package.json`, `docs/interactive-cli.md`, `tests/distribution/publication-installed-targets.test.mjs:179-191` |
| Impact | `git diff --stat 96c0b66d..479e452c` (80 files, +6143/-185); `publication-recovery.ts` 0 diff; `publication.ts` 5 `export` keywords only | `src/cli/evcrate.ts:21-42`, `src/cli/interactive/command-bridge.ts:51-76`, `src/bots/bot-candidates.ts:64-82`, `src/distribution/index.ts:11-17` |
| Verification | `build`/`release:check`/`distribute:check` exit 0; full `npm test` exit 0 (16 suites, 2 env skips); hands-on PTY passes; companion & non-Linux gaps noted | `/home/loidinh/WS/evcrate/plans/261222-2118-interactive-cli/reports/tester-261223-interactive-cli-phase-08.md`, `tester-261223-interactive-cli-phase-08-2.md`, `tests/cli/interactive-targets.test.mjs:386-397,464-478` |
| Rollback cost | `schemaVersion: 1` kept; `project: null` incompatible with older `evcrate`; backups stored before `--force` writes | `src/bots/bot-manifest.ts:36,71-93`, `docs/project-changelog.md:11`, `docs/interactive-cli.md:141` |
| Error detection | Explicit `error <CODE>` handling, `EPIPE`-only filter, `ENOSPC` exit 1, lost-TTY exit 130, `publish-flow.ts:124` catch gap noted | `src/cli/evcrate.ts:21-28,47-59`, `src/cli/interactive/command-bridge.ts:71-73`, `src/cli/interactive/orca-mode-flow.ts:32-52`, `src/cli/interactive/publish-flow.ts:124` |

## Unresolved Questions

1. Parallel Phase 8 round 3 check on the pre-existing mid-rename SIGKILL recovery behavior (`src/distribution/publication-recovery.ts:1301-1308`) is still running; confirm whether it is tracked separately from this merge.
2. Confirm whether `tests/cli/interactive-targets.test.mjs:386-397` (companion prompt oracle) and `src/cli/interactive/publish-flow.ts:124` (uncaught `commandContext` call) should be addressed before merging into `develop` or tracked as follow-up.
