# Code Review (Round 2): Interactive CLI `.evcrate.json` Replaced-Settings Warning & Backup Guidance

- **Base SHA:** `162d4f27c68733041eab801d02c299039d2cb6e3` (approved Phase 7)
- **Prior Reviewed SHA:** `7e7f9a3bba981fb6a64d440b569517dd52d27e45` (Round 1)
- **Head SHA:** `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` (`feat/interactive-cli`)
- **Plan Context:** `plans/261222-2118-interactive-cli/plan.md` (owner-settled pre-phase-8 commit; plan untouched per scope)
- **Score:** **9.5 / 10**
- **Merge Risk:** **low** (full brief: `plans/reports/merge-risk-261223-interactive-cli-evcrate-json-2.md`)

## Scope & Files Reviewed

Commit diff (`7 files changed, 123 insertions(+), 35 deletions(-)` from `162d4f27..479e452c`; `5 files changed, 70 insertions(+), 19 deletions(-)` since Round 1 `7e7f9a3b..479e452c`):
- `src/cli/interactive/replaced-settings.ts` (31 LOC; unchanged since Round 1)
- `docs/upgrade-backup-and-leftover-guidance.md` (122 LOC; lines 15–35; unchanged since Round 1)
- `docs/interactive-cli.md` (249 LOC; lines 153–165)
- `README.md` (298 LOC; line 252)
- `docs/system-architecture.md` (792 LOC; lines 523–525)
- `bots/orca/coordinator/README.md` (171 LOC; lines 59–70)
- `tests/cli/interactive-targets.test.mjs` (719 LOC; lines 206–257, 455–513)

Context & cross-check files inspected (read-only):
- `src/cli/interactive/publish-summary.ts`
- `src/distribution/publication-plan.ts`, `src/distribution/publication-rules.ts`, `src/distribution/shared-json.ts`, `src/distribution/legacy-leftovers.ts`
- `.evcrate/targets/{claude,codex,antigravity,omp,pi,copilot,vscode}/manifest.json`, `.evcrate/source/.evcrate-vscode/com.github.copilot/hooks/hooks.json`
- `package.json`, `scripts/prepare-release-assets.cjs`, `scripts/release/pack-inventory.cjs`, `scripts/release/runtime-closure.cjs`
- `bots/orca/coordinator/template.json`, `bots/orca/project-bot/README.md`, `docs/code-standards.md`
- `plans/261222-2118-interactive-cli/plan.md`, `plans/reports/tester-261223-interactive-cli-evcrate-json-2.md`
- Round 1 reports: `/home/loidinh/WS/evcrate/plans/261222-2118-interactive-cli/reports/evc-code-reviewer-261223-interactive-cli-evcrate-json.md`, `merge-risk-261223-interactive-cli-evcrate-json.md`

## Overall Assessment

All six findings from Round 1 (three warnings, three suggestions) are resolved cleanly. The 7-file commit keeps production code minimal (31-line static `REPLACED_SETTINGS` table), aligns all five docs against real publication manifests and rules, and replaces the Round-1 policy-only check with an independent two-pass dry-run oracle covering every settings/policy file across all 7 harnesses and both scopes plus a real Codex project `publish --apply` test and Coordinator backup-loop parity test. TypeScript strict typecheck passes (`exit 0`), frozen CLI contracts are untouched, and YAGNI/KISS/DRY hold. Only two low-severity suggestions remain (no critical issues, no warnings).

## Show-Me Visual

```mermaid
flowchart LR
  M["7 Target Manifests &amp; .evcrate/source/*"] --> P["publish --dry-run (home | project)<br/>2-pass: fresh vs user content"]
  P -- "update | conflict + same intendedHash" --> T["replaced-settings.ts:REPLACED_SETTINGS<br/>(7 targets x home/project)"]
  P -- "merge-update (diff hash)" --> SJ["Exact merged check:<br/>.copilot/settings.json, .pi/agent/settings.json"]
  T --> S["publish-summary.ts:summarizePublish"]
  S --> U["Menu step 3: 'replaces your settings file &lt;path&gt;'"]
  T <-->|"exact deepEqual (both scopes)"| G["docs/upgrade-backup-and-leftover-guidance.md"]
  T <-->|"exact 20-path HOME match"| K["bots/orca/coordinator/README.md<br/>(link to ../../../docs/ missing in release tarball)"]
  R["README.md:252 / docs/interactive-cli.md:153-163 /<br/>docs/system-architecture.md:523-525"] -->|"anchor link"| G
```

```diff
 Changes since Round 1 (7e7f9a3b..479e452c):
   tests/cli/interactive-targets.test.mjs
-    isPolicy (.evcrate.json/.evcrateignore only, action !== 'preserve')
+    isSettings (settings.json, config.toml, hooks.json, .evcrate.json, .evcrateignore)
+      2-pass real dry-run (fresh vs '{"mine":"kept"}') across 7 targets x home/project
+      asserts exact replaced set + exact merged set (.copilot/settings.json, .pi/agent/settings.json)
+    Coordinator README backup loop === REPLACED_SETTINGS[*].home (20 paths)
+    Real project runMenu + publish --apply for codex replacing existing .codex/.evcrate.json
   bots/orca/coordinator/README.md   4-path loop -> all 20 HOME paths + link to backup guidance
   README.md                         adds .evcrate.json, project Antigravity hooks, Codex HOME note
   docs/system-architecture.md       "Gemini hooks.json" -> "Antigravity hooks.json", adds .evcrate.json + Codex HOME
   docs/interactive-cli.md           adds OMP (.omp/agent) & Antigravity (.gemini/config) HOME folder note
```

## Resolution of First-Review Findings (6 / 6 Resolved)

| # | First-Review Finding | Status | Evidence |
|---|---|---|---|
| W1 | Real dry-run drift guard skipped non-policy settings files and used `action !== 'preserve'` | **Resolved** | `tests/cli/interactive-targets.test.mjs:225-248` now filters `settings.json`, `config.toml`, `hooks.json`, `.evcrate.json`, `.evcrateignore` across all 7 targets × `home`/`project`, runs fresh vs user-edited dry-runs, requires `['update', 'conflict']` with matching `intendedHash` against `REPLACED_SETTINGS`, and asserts exact `merged` set `['.copilot/settings.json', '.pi/agent/settings.json']`. Passed 35/35 in tester run. |
| W2 | Coordinator kit copy-paste backup loop omitted `.evcrate.json`/`.evcrateignore` and link | **Resolved** | `bots/orca/coordinator/README.md:59-70` now copies all 20 HOME replaced settings files across 7 targets and links to backup guidance. Enforced by `tests/cli/interactive-targets.test.mjs:251-256` and verified in temp home (20/20 `.before-publish` copies, `tester-261223-interactive-cli-evcrate-json-2.md:42`). (See Suggestion 1 for packaged tarball link note.) |
| W3 | `README.md:252` omitted `.evcrate.json` and project Antigravity hooks | **Resolved** | `README.md:252` now explicitly names `.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, Antigravity hooks (`.gemini/config/hooks.json` in HOME; `.antigravity/hooks.json` and `.agents/hooks.json` in project), `.evcrate.json` and `.evcrateignore`, notes `.codex/.evcrate.json` is kept in HOME, and links `#whole-file-config-replacement-no-merge`. |
| S1 | No real project `publish --apply` test for Codex `.codex/.evcrate.json` | **Resolved** | `tests/cli/interactive-targets.test.mjs:495-513` runs full `runMenu` `PUBLISH_PROJECT` for `codex` over pre-existing `.codex/.evcrate.json` (`{"mine":"secret-token"}`), asserts untouched before confirmation, menu prints `replaces your settings file .codex/.evcrate.json`, real `--apply` runs, and output matches canonical `.evcrate/source/.claude/.evcrate.json`. |
| S2 | `docs/system-architecture.md:523-525` omitted `.evcrate.json` and said "Gemini `hooks.json`" | **Resolved** | `docs/system-architecture.md:523-525` now lists `(Claude settings.json, Codex config.toml/hooks.json, Antigravity hooks.json, .evcrate.json, .evcrateignore)` and adds `HOME preserves .codex/.evcrate.json.` |
| S3 | `docs/interactive-cli.md:156` phrasing unclear on OMP HOME folder | **Resolved** | `docs/interactive-cli.md:159` adds `In the home folder, the folder of OMP is .omp/agent and that of Antigravity is .gemini/config.` right under the table, with anchor link at line 163. |

## Findings

### Critical Issues

None.

### Warnings (Medium)

None.

### Suggestions (Low)

1. **Coordinator kit relative link points outside `package.json#files` in unpacked release archives** — `bots/orca/coordinator/README.md:59` (cross-checked with `package.json:88-115` and `scripts/release/pack-inventory.cjs:18-48`)
   - **Problem:** Line 59 links `[backup guidance](../../../docs/upgrade-backup-and-leftover-guidance.md#whole-file-config-replacement-no-merge)`. This resolves in a Git checkout and on GitHub (`docs/upgrade-backup-and-leftover-guidance.md:15`), and `README.md` is never copied into `<bot-home>` (`bots/orca/coordinator/template.json:5-9`). However, `package.json:88-115` packs `"bots/orca/**"` and `"README.md"` without `"docs/**"`, so inside an installed release package (`~/.local/share/evcrate/versions/<snapshot>/bots/orca/coordinator/README.md` or Windows equivalent) or a standalone `--template-dir` copy, `../../../docs/upgrade-backup-and-leftover-guidance.md` does not exist.
   - **Concrete failure scenario:** Operator installed EVCrate from a release tarball (no repo checkout), opens `<install-root>/bots/orca/coordinator/README.md`, and clicks the backup-guidance link to check project-scope paths or merge exceptions; the relative target fails to open locally (backup safety itself is unaffected because lines 62–68 inline all 20 HOME files; root `README.md` in the same package already has `./docs/...` links).
   - **Fix (optional):** Either format as an inline repo path like `bots/orca/coordinator/README.md:148` and `bots/orca/project-bot/README.md:110` (`docs/upgrade-backup-and-leftover-guidance.md`), or include `docs/upgrade-backup-and-leftover-guidance.md` in `package.json#files` if offline in-package navigation is desired.

2. **VS Code bundle hook exclusion in dry-run test uses directory prefix rather than exact file path** — `tests/cli/interactive-targets.test.mjs:231`
   - **Problem:** `!path.startsWith('.evcrate-vscode/com.github.copilot/')` excludes any future settings-named file placed anywhere under `.evcrate-vscode/com.github.copilot/`, whereas the comment refers specifically to `.evcrate-vscode/com.github.copilot/hooks/hooks.json` (currently the only other file there is `rules/bootstrap.instructions.md`).
   - **Concrete failure scenario:** If a future VS Code projection placed a user-customizable `.evcrateignore` or `.evcrate.json` under `.evcrate-vscode/com.github.copilot/`, the prefix filter would silently exclude it from the drift guard.
   - **Fix (optional):** Narrow to `path !== '.evcrate-vscode/com.github.copilot/hooks/hooks.json'`.

## Judgment of Reported Points (Context Pack)

| Source & Reported Point | Verdict / Severity | Evidence & Reasoning |
|---|---|---|
| **Implementer:** A file counts as replaced in the dry-run test when its action is `update` or `conflict` and its planned content is the same with and without a user file | **Dismiss (valid oracle)** | Verified in `src/distribution/publication-plan.ts:352-375,456-470,490-497`. On an unpublished temp root (`prior` empty), targets with `reject_unmanaged_collisions: true` (`antigravity`, `copilot`, `vscode`) and migrated doc `.agents/hooks.json` emit `action: 'conflict'` with `intendedHash = hashBytes(content)` (same as `fresh`), and transition to `action: 'update'` with identical `intendedHash` once managed. Meanwhile `shared_json` merges (`.copilot/settings.json`, `.pi/agent/settings.json`) emit `merge-update` with a different `intendedHash` (or `intendedHash: null` on conflict at `:416,423`), and `preserve_paths` emits `preserve`. Cleanly separates whole-file replacement from merge and preservation. |
| **Implementer:** `hooks.json` inside the VS Code plugin bundle is left out of that test by name, as part of the bundle and not a user setting | **Dismiss design; Suggestion (Low) on prefix match** | `.evcrate/source/.evcrate-vscode/com.github.copilot/hooks/hooks.json` is an internal Agent Plugins 1.0 bundle manifest inside EVCrate's isolated `.evcrate-vscode/` directory, not a shared host hook file like `.codex/hooks.json` or `.gemini/config/hooks.json`. Excluding it from `REPLACED_SETTINGS.vscode` is right; only minor tightening to exact path (`interactive-targets.test.mjs:231`) is suggested above. |
| **Implementer:** With two paths taken out of the table, the home, project and backup-command tests failed (tester did not reproduce) | **Dismiss (not a code defect)** | Statically provable from `tests/cli/interactive-targets.test.mjs`: home/project dry-run tests (`:225-248`) derive `replaced(target)` from real `publish --dry-run` independent of `REPLACED_SETTINGS` and `deepEqual` at `:243`; Coordinator backup test (`:251-256`) parses `bots/orca/coordinator/README.md:62-68` and `deepEqual`s `REPLACED_SETTINGS[*].home` at `:254`; guidance test (`:206-215`) `deepEqual`s `docs/upgrade-backup-and-leftover-guidance.md` at `:214`. Removing any paths deterministically fails those assertions. Tester could not run a mutated build only due to read-only scope and local build/dependency hook. |
| **Tester:** Summary text of the menu for all 7 harnesses, and the table in `docs/interactive-cli.md`, are not checked by a test | **Dismiss (YAGNI / KISS)** | `src/cli/interactive/publish-summary.ts:39,47,86` is target-agnostic (`REPLACED_SETTINGS[target][payload.scope]` + `.map()`), already unit-tested across all 7 targets × both scopes (`interactive-targets.test.mjs:188-204`), `previewLines` tested at `:258-274`, and real `runMenu` + `--apply` exercised for `claude`/`codex` home (`:452-493`) and `codex` project (`:495-513`). `docs/interactive-cli.md:150-159` is a prose summary that delegates exact paths (`:163`) to `docs/upgrade-backup-and-leftover-guidance.md`, which IS machine-verified by `deepEqual` (`:206-215`). Machine-parsing prose sentences or running 14 real menu applies adds brittle overhead without realistic bug capture. |
| **Coordinator:** Coordinator kit README now links to a document outside the kit folder; judge whether the link works wherever that README is read | **Suggestion (Low)** | `bots/orca/coordinator/README.md:59` (`../../../docs/upgrade-backup-and-leftover-guidance.md#whole-file-config-replacement-no-merge`) works in Git checkouts and GitHub, is absent from `<bot-home>` (`template.json` does not install `README.md`), and **breaks** inside installed release packages (`package.json:88-115` excludes `docs/`) or standalone kit copies. Kept Low because lines 62–68 inline all 20 HOME backup paths self-contained and root `README.md` in the same package already uses `./docs/...` links. |

## Verification & Metrics

- `node scripts/build-typescript.mjs -p tsconfig.json --noEmit`: exit 0 (strict TS typecheck clean).
- `git diff --stat 162d4f27c68733041eab801d02c299039d2cb6e3 479e452ce41a5dd4bb49d32ef6e49ea0839249b5`: 7 files changed, 123 insertions(+), 35 deletions(-).
- Tester evidence on head `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` (`plans/reports/tester-261223-interactive-cli-evcrate-json-2.md:19-24,42`): `npm run build` exit 0; `interactive-targets.test.mjs` 35/35 pass; `npm run test:cli` 342/343 pass (1 Windows-only skip at `tests/context/windows-paths.test.mjs:130`); `npm run test:bots` 130/130 pass; temp-home backup loop copied 20/20 files; real state folder unchanged.
- Local hook constraint: no shell commands naming build-output or dependency folders were executed; mutated old-table red run remains unexecuted (statically verified above).

## Merge Risk Summary (`--assess-only`)

**Merge risk: low**

**Alignment:** good ✅
- Matches settled owner decision (all 6 first-review findings resolved, menu names `.evcrate.json`, backup docs completed before phase 8) and plan A2 (`plans/261222-2118-interactive-cli/plan.md:45`); diff touches only the 7 intended files (`+123/-35`) with zero drive-bys or frozen CLI changes.

**Impact:** small ✅
- Only runtime file is the 31-line static lookup table (`src/cli/interactive/replaced-settings.ts:1-31`) consumed solely for display warnings at `src/cli/interactive/publish-summary.ts:39,47,86`; other 6 files are 5 docs and 1 test. Zero changes to publication execution, locking, recovery, schemas, auth, secrets, or dependencies (`tests/cli/interactive-targets.test.mjs:492` asserts no secret leakage).

**Verification:** decent 👀
- `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` exit 0; independent `evc-tester` run on `479e452c` passed `npm run build` (exit 0), `interactive-targets.test.mjs` (35/35), `npm run test:cli` (342/343, 1 Windows skip at `tests/context/windows-paths.test.mjs:130`), `npm run test:bots` (130/130), and temp-home 20/20 Coordinator backup copy (`plans/reports/tester-261223-interactive-cli-evcrate-json-2.md:19-24,42`).
- Residual gaps: mutated old-table red run not executed (read-only/hook constraint; statically verified at `interactive-targets.test.mjs:214,243,254,480`), real `--apply` covers `claude`/`codex` home and `codex` project (other 5 targets verified by 2-pass real dry-run), and Windows-only suite skipped on Linux.

**Rollback cost:** low ✅
- Pure two-way door across 7 files (1 static table, 5 docs, 1 test) with no schema, manifest, lock, or persisted-state changes; single `git revert 479e452c` cleanly restores prior behavior.

**Error detection:** good ✅
- Compile-time exhaustiveness (`Readonly<Record<PersistedTarget, ...>>`, `src/cli/interactive/replaced-settings.ts:12`), exact bidirectional doc-table test (`tests/cli/interactive-targets.test.mjs:206-215`), 2-pass real dry-run guard across all settings/policy files and exact merged set (`:225-248`), and exact Coordinator backup-loop parity test (`:251-256`) catch drift in CI before release. (Minor boundary: `publish-summary.ts:47` silently omits unlisted paths at runtime if a brand-new filename outside `isSettings` were added.)

## Unresolved Questions

None.
