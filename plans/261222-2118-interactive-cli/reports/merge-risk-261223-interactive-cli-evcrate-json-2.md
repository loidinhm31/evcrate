# Merge Risk Assessment (Round 2): Interactive CLI `.evcrate.json` Replaced-Settings Commit

- **Mode:** `--assess-only` (working tree)
- **Base Ref:** `162d4f27c68733041eab801d02c299039d2cb6e3` (verified commit; merge-base = `162d4f27c68733041eab801d02c299039d2cb6e3`)
- **Source:** Working tree at `HEAD` `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` (`feat/interactive-cli`)
- **Plan Context:** `plans/261222-2118-interactive-cli/plan.md` (A2 at line 45; plus settled owner decision for this pre-phase-8 commit)
- **Diff Stat:** `7 files changed, 123 insertions(+), 35 deletions(-)` (`README.md`, `bots/orca/coordinator/README.md`, `docs/interactive-cli.md`, `docs/system-architecture.md`, `docs/upgrade-backup-and-leftover-guidance.md`, `src/cli/interactive/replaced-settings.ts`, `tests/cli/interactive-targets.test.mjs`)
- **Untracked Files Inspected:** `plans/reports/tester-261223-interactive-cli-evcrate-json-2.md` (independent test report on `479e452c`; non-shipping artifact)

## Visual Summary

```mermaid
flowchart LR
  M["7 Target Manifests &amp; .evcrate/source/*"] --> P["publish --dry-run (home | project)<br/>2-pass: fresh vs user content"]
  P -- "update | conflict + same intendedHash" --> T["replaced-settings.ts:REPLACED_SETTINGS<br/>(7 targets x home/project)"]
  P -- "merge-update (diff hash)" --> SJ["Exact merged check:<br/>.copilot/settings.json, .pi/agent/settings.json"]
  T --> S["publish-summary.ts:summarizePublish"]
  S --> U["Menu step 3 preview:<br/>'replaces your settings file &lt;path&gt;'"]
  T <-->|"exact deepEqual (both scopes)"| G["docs/upgrade-backup-and-leftover-guidance.md"]
  T <-->|"exact 20-path HOME match"| K["bots/orca/coordinator/README.md"]
  R["README.md / docs/interactive-cli.md /<br/>docs/system-architecture.md"] -->|"anchor link"| G
```

```diff
 src/cli/interactive/replaced-settings.ts   + .evcrate.json across 6 targets (codex home excluded, vscode none)
 docs/upgrade-backup-and-leftover-guidance.md  exact 7-target home/project table + exceptions
 docs/interactive-cli.md                    + .evcrate.json row + OMP/Antigravity HOME folder note + anchor link
 README.md                                  + .evcrate.json + project Antigravity hooks + Codex HOME note + anchor link
 docs/system-architecture.md                "Gemini hooks.json" -> "Antigravity hooks.json" + .evcrate.json + Codex HOME
 bots/orca/coordinator/README.md            4-path backup loop -> all 20 HOME paths + link to backup guidance
 tests/cli/interactive-targets.test.mjs     2-pass real dry-run all-settings guard + Coordinator 20-path check + real codex project apply
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- Directly satisfies the settled owner decision (resolve all 6 Round-1 review items, name `.evcrate.json` before publish replacement, complete backup guidance before phase 8) and plan A2 (`plans/261222-2118-interactive-cli/plan.md:45`).
- Scoped strictly to 7 files (`git diff --no-ext-diff --no-textconv --stat 162d4f27c68733041eab801d02c299039d2cb6e3 --`: +123/-35); zero drive-bys, zero frozen CLI changes, and zero plan edits.

**Impact:** small ✅
- Only runtime file changed is the 31-line static path table (`src/cli/interactive/replaced-settings.ts:1-31`) read solely to format menu confirmation lines (`src/cli/interactive/publish-summary.ts:39,47,86`). The remaining 6 files are 5 docs and 1 test file.
- Zero changes to publication execution, locking, recovery, CLI flags, exit codes, JSON schemas, auth, permissions, secrets, or dependencies; secret non-leakage asserted at `tests/cli/interactive-targets.test.mjs:492`.
- Minor doc-packaging caveat: `bots/orca/coordinator/README.md:59` links to `../../../docs/upgrade-backup-and-leftover-guidance.md`, which is absent from unpacked release archives (`package.json:88-115` excludes `docs/`); lines 62–68 inline all 20 HOME backup paths self-contained.

**Verification:** decent 👀
- `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` exited 0; independent `evc-tester` run on `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` (`plans/reports/tester-261223-interactive-cli-evcrate-json-2.md:19-24,42`) passed `npm run build` (exit 0), `node --test tests/cli/interactive-targets.test.mjs` (35/35 pass, exit 0), `npm run test:cli` (342/343 pass, 1 Windows-only skip at `tests/context/windows-paths.test.mjs:130`, exit 0), `npm run test:bots` (130/130 pass, exit 0), and temp-home backup loop execution (20/20 `.before-publish` copies).
- Round-1 test gaps closed: all settings/policy files across all 7 targets × both scopes are now verified by a 2-pass real dry-run (`tests/cli/interactive-targets.test.mjs:225-248`), and Codex project `.codex/.evcrate.json` replacement is verified by real `runMenu` + `publish --apply` (`tests/cli/interactive-targets.test.mjs:495-513`).
- Residual gaps: mutated old-table red run was not executed (read-only scope and local hook blocking build/dependency folder names; failure statically verified at `interactive-targets.test.mjs:214,243,254,480`); real `--apply` covers `claude`/`codex` home and `codex` project while other 5 targets rely on 2-pass real dry-run; Windows-only suite skipped on Linux (`tests/context/windows-paths.test.mjs:130`).

**Rollback cost:** low ✅
- Pure two-way door across 7 files (1 static table, 5 docs, 1 test) with no data migrations, manifest/journal format changes, or durable state mutations; single `git revert 479e452c` cleanly restores prior state.

**Error detection:** good ✅
- Compile-time exhaustiveness (`Readonly<Record<PersistedTarget, ...>>`, `src/cli/interactive/replaced-settings.ts:12`), exact bidirectional doc-to-table check (`tests/cli/interactive-targets.test.mjs:206-215`), 2-pass real dry-run drift guard covering `settings.json`, `config.toml`, `hooks.json`, `.evcrate.json`, `.evcrateignore` plus exact merged set `['.copilot/settings.json', '.pi/agent/settings.json']` (`:225-248`), and exact Coordinator 20-path HOME backup-loop parity test (`:251-256`) catch table/doc/manifest drift in CI.
- Minor boundary: `src/cli/interactive/publish-summary.ts:47` silently omits unlisted paths at runtime if a future config file used a filename outside `isSettings` (`interactive-targets.test.mjs:230-231`), and `!path.startsWith('.evcrate-vscode/com.github.copilot/')` excludes that directory prefix rather than only `hooks/hooks.json`.

## Evidence Table

| Category | Evidence Inspected | Status / Gap |
|---|---|---|
| Scope | `git rev-parse --verify 162d4f27^{commit}`, `git merge-base 162d4f27 HEAD`, `git rev-parse --verify HEAD`, `git diff --no-ext-diff --no-textconv --stat 162d4f27 --`, `git status --short --untracked-files=all -z` (all exit 0) | 7 tracked files (+123/-35); 1 untracked tester report inspected |
| Alignment | `plans/261222-2118-interactive-cli/plan.md:45`, commit `479e452c`, Round-1 review report, settled owner decision | Matches A2 & settled pre-phase-8 decision; all 6 Round-1 items resolved; no drive-bys |
| Impact | `src/cli/interactive/replaced-settings.ts:1-31`, `src/cli/interactive/publish-summary.ts:39,47,86`, `src/distribution/publication-plan.ts:352-375,456-497`, `.evcrate/targets/*/manifest.json`, `package.json:88-115`, `bots/orca/coordinator/README.md:59-70` | Display-only static table + 5 docs + 1 test; minor note on `../../../docs/` link in unpacked tarballs (`package.json#files` excludes `docs/`) |
| Verification | `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` (exit 0); `plans/reports/tester-261223-interactive-cli-evcrate-json-2.md:19-24,42` (`npm run build` exit 0, 35/35 single suite, 342/343 CLI suite, 130/130 bots suite, 20/20 temp-home backup copy) | Residual gaps: old-table red run not executed (hook/read-only constraint, statically verified); real `--apply` covers `claude`/`codex` home and `codex` project; Windows suite skipped on Linux |
| Rollback cost | `git diff 162d4f27..479e452c` | Single reversible commit; no persistent/schema/engine impact |
| Error detection | `src/cli/interactive/replaced-settings.ts:12`, `src/cli/interactive/publish-summary.ts:47`, `tests/cli/interactive-targets.test.mjs:206-256` | CI catches drift across all 5 config filename patterns, merged files, guidance table, and Coordinator backup loop; minor boundary on unlisted novel filenames and prefix exclusion at `:231` |

## Unresolved Questions

None.
