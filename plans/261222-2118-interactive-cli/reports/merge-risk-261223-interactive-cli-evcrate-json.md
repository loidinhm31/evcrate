# Merge Risk Assessment: Interactive CLI `.evcrate.json` Replaced-Settings Fix

- **Mode:** `--assess-only` (working tree)
- **Base Ref:** `162d4f27c68733041eab801d02c299039d2cb6e3` (verified commit; merge-base = `162d4f27c68733041eab801d02c299039d2cb6e3`)
- **Source:** Working tree at `HEAD` `7e7f9a3bba981fb6a64d440b569517dd52d27e45` (`feat/interactive-cli`)
- **Plan Context:** `plans/261222-2118-interactive-cli/plan.md` (plus settled owner decision for this pre-phase-8 commit)
- **Diff Stat:** `4 files changed, 67 insertions(+), 30 deletions(-)` (`docs/interactive-cli.md`, `docs/upgrade-backup-and-leftover-guidance.md`, `src/cli/interactive/replaced-settings.ts`, `tests/cli/interactive-targets.test.mjs`)
- **Untracked Files Inspected:** `plans/reports/tester-261223-interactive-cli-evcrate-json.md` (independent test report; non-shipping artifact)

## Visual Summary

```mermaid
flowchart LR
  M["Target manifests &amp; .evcrate/source/*"] --> P["publish --dry-run (home | project)"]
  P -- "action === 'update'" --> S["publish-summary.ts:summarizePublish"]
  T["replaced-settings.ts:REPLACED_SETTINGS<br/>(+ .evcrate.json across 6 targets;<br/>codex home excluded, vscode none)"] --> S
  S --> U["Interactive menu step 3 preview<br/>'replaces your settings file &lt;path&gt;'"]
  T <-->|"exact deepEqual test"| G["docs/upgrade-backup-and-leftover-guidance.md"]
  P -. "isPolicy dry-run check<br/>(gap: 6 non-policy files unchecked)" .-> T
  I["docs/interactive-cli.md"] -->|"anchor link"| G
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- Directly implements the settled owner decision and plan A2 (`plans/261222-2118-interactive-cli/plan.md:45`) to name `.evcrate.json` before publish replacement and complete the backup guidance table.
- Scoped strictly to 4 files (`git diff --no-ext-diff --no-textconv --stat 162d4f27c68733041eab801d02c299039d2cb6e3 --`: +67/-30); no drive-bys or frozen interface edits.

**Impact:** small ✅
- Runtime change is confined to a 31-line static path table (`src/cli/interactive/replaced-settings.ts:12-31`) read only to format menu confirmation lines (`src/cli/interactive/publish-summary.ts:39,47,86`).
- Zero changes to publication execution, locking, recovery, CLI flags, exit codes, JSON schemas, auth, permissions, secrets, or dependencies; secret non-leakage asserted at `tests/cli/interactive-targets.test.mjs:469`.

**Verification:** decent 👀
- `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` exited 0; independent `evc-tester` run on `7e7f9a3bba981fb6a64d440b569517dd52d27e45` (`plans/reports/tester-261223-interactive-cli-evcrate-json.md:27-35`) passed `npm run build` (exit 0), `interactive-targets.test.mjs` (32/32 pass, exit 0), and `npm run test:cli` (339/340 pass, 1 Windows-only skip at `tests/context/windows-paths.test.mjs:130`, exit 0).
- Gaps: non-policy settings files (`.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.gemini/config/hooks.json`, `.antigravity/hooks.json`, `.agents/hooks.json`) are excluded by `isPolicy` in the real dry-run test (`tests/cli/interactive-targets.test.mjs:219,228`); Codex project `.codex/.evcrate.json` replacement is verified by dry-run and shared planner inspection (`src/distribution/publication-plan.ts:456-468`), not real project `--apply`; old-table red-phase run was not executed (local hook blocks naming build-output dir; failure statically confirmed from `interactive-targets.test.mjs:214,230,455`).

**Rollback cost:** low ✅
- Pure two-way door across 4 files (`src/cli/interactive/replaced-settings.ts`, 2 docs, 1 test) with no data migrations, manifest/journal format changes, or durable state mutations; single `git revert 7e7f9a3b` restores prior state cleanly.

**Error detection:** decent 👀
- Exhaustive `Readonly<Record<PersistedTarget, ...>>` typing (`src/cli/interactive/replaced-settings.ts:12`), exact bidirectional doc-to-table test (`tests/cli/interactive-targets.test.mjs:206-215`), and real dry-run policy test (`tests/cli/interactive-targets.test.mjs:217-233`) catch doc and policy-file drift.
- Gap: `src/cli/interactive/publish-summary.ts:47` filters silently at runtime (a stale path simply omits the warning), and the 6 non-policy settings files in `REPLACED_SETTINGS` have no build-vs-table drift check; `item.action !== 'preserve'` (`tests/cli/interactive-targets.test.mjs:228`) would also not flag a future `merge-create` policy file.

## Evidence Table

| Category | Evidence Inspected | Status / Gap |
|---|---|---|
| Scope | `git rev-parse --verify 162d4f27^{commit}`, `git merge-base 162d4f27 HEAD`, `git diff --no-ext-diff --no-textconv --stat 162d4f27 --` (exit 0) | 4 tracked files (+67/-30); 1 untracked tester report inspected |
| Alignment | `plans/261222-2118-interactive-cli/plan.md:45`, commit `7e7f9a3b`, owner decision | Matches A2 & settled pre-phase-8 decision; no drive-bys |
| Impact | `src/cli/interactive/replaced-settings.ts:1-31`, `src/cli/interactive/publish-summary.ts:39,47,86`, `.evcrate/targets/*/manifest.json`, `src/distribution/publication-plan.ts:456-468`, `src/distribution/publication-rules.ts:182-218` | Display-only warning table + docs + tests; 100% parity with manifests and build projections |
| Verification | `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` (exit 0); `plans/reports/tester-261223-interactive-cli-evcrate-json.md:27-35` (`npm run build` exit 0, 32/32 single suite, 339/340 CLI suite) | Gaps: 6 non-policy settings unchecked vs real dry-run; Codex project apply dry-run only; old-table red run blocked by local hook (statically verified); Windows suite skipped on Linux |
| Rollback cost | `git diff 162d4f27..7e7f9a3b` | Single reversible commit; no persistent/schema/engine impact |
| Error detection | `src/cli/interactive/publish-summary.ts:47`, `tests/cli/interactive-targets.test.mjs:206-233` | Gaps: runtime miss is silent; 6 non-policy files not checked against real dry-run; `action !== 'preserve'` accepts non-whole-file actions |

## Unresolved Questions

1. Should `tests/cli/interactive-targets.test.mjs:217-233` be tightened before Phase 8 to check all `REPLACED_SETTINGS` entries (including the 6 non-policy settings files) with `action === 'create'`, and should out-of-commit docs (`bots/orca/coordinator/README.md:59-65`, `README.md:252`, `docs/system-architecture.md:523-525`) be updated in a follow-up commit?
