# Code Review: Interactive CLI `.evcrate.json` Replaced-Settings Warning & Backup Guidance

- **Base SHA:** `162d4f27c68733041eab801d02c299039d2cb6e3`
- **Head SHA:** `7e7f9a3bba981fb6a64d440b569517dd52d27e45` (`feat/interactive-cli`)
- **Plan Context:** `plans/261222-2118-interactive-cli/plan.md` (owner-settled pre-phase-8 fix; plan file untouched per scope)
- **Score:** **8.5 / 10**
- **Merge Risk:** **low** (full brief: `plans/reports/merge-risk-261223-interactive-cli-evcrate-json.md`)

## Scope & Files Reviewed

Commit diff (`4 files changed, 67 insertions(+), 30 deletions(-)`):
- `src/cli/interactive/replaced-settings.ts` (31 LOC)
- `docs/interactive-cli.md` (247 LOC; lines 153-163 changed)
- `docs/upgrade-backup-and-leftover-guidance.md` (122 LOC; lines 15-35 changed)
- `tests/cli/interactive-targets.test.mjs` (676 LOC; lines 206-233, 429-470 changed)

Context & cross-check files inspected (read-only):
- `src/cli/interactive/publish-summary.ts`
- `src/cli/interactive/publish-flow.ts`
- `src/distribution/publication-plan.ts`, `src/distribution/publication-rules.ts`, `src/distribution/publication.ts`
- `.evcrate/targets/{claude,codex,antigravity,omp,pi,copilot,vscode}/manifest.json`, `.evcrate/build-manifest.json`, `.evcrate/source/` config projections
- `README.md:252`, `docs/system-architecture.md:523-525`, `docs/code-standards.md:28-30`, `bots/orca/coordinator/README.md:59-66`
- `plans/261222-2118-interactive-cli/plan.md`, `plans/reports/tester-261223-interactive-cli-evcrate-json.md`

## Overall Assessment

Production code and both updated docs accurately reflect actual 7-target home/project publication behavior: every `.evcrate.json` and `.evcrateignore` path, Codex HOME preservation (`preserve_paths`), Codex project replacement (`materialization === 'home'` guard in `src/distribution/publication-plan.ts:456`), OMP `agent/` home prefix (`src/distribution/publication-rules.ts:190`), Antigravity `.gemini/config` home mapping + `.agents/hooks.json` project doc, and VS Code absence of `.evcrate.json` match the real build and manifests. Architecture adheres to YAGNI/KISS/DRY (31-line static lookup table + bidirectional doc equality test + real dry-run policy guard), typecheck passes (`node scripts/build-typescript.mjs -p tsconfig.json --noEmit` exit 0), and frozen CLI interfaces are untouched.

Main gaps: the new real dry-run guard only checks `.evcrate.json`/`.evcrateignore` (not the 6 non-policy settings files in `REPLACED_SETTINGS`) and uses `action !== 'preserve'` instead of checking whole-file write actions; outside this commit, `bots/orca/coordinator/README.md:59-65` and `README.md:252` still give incomplete backup lists.

## Show-Me Visual

```mermaid
flowchart LR
  M["Target manifests &amp; .evcrate/source/*"] --> P["publish --dry-run (home | project)"]
  P -- "changes (action === 'update')" --> S["publish-summary.ts:summarizePublish"]
  T["replaced-settings.ts:REPLACED_SETTINGS<br/>(7 targets x home/project)"] --> S
  S --> U["Menu step 3: 'replaces your settings file &lt;path&gt;'"]
  T <-->|"exact deepEqual test<br/>(interactive-targets.test.mjs:206-215)"| G["docs/upgrade-backup-and-leftover-guidance.md"]
  P -. "isPolicy real dry-run test<br/>(interactive-targets.test.mjs:217-233)<br/>[gap: non-policy settings not checked]" .-> T
  I["docs/interactive-cli.md:153-163"] -->|"links #whole-file-config-replacement-no-merge"| G
```

```diff
 src/cli/interactive/replaced-settings.ts
   claude:      + .claude/.evcrate.json (home & project)
   codex:       home unchanged (.codex/.evcrate.json preserved via preserve_paths)
                project + .codex/.evcrate.json
   antigravity: home + .gemini/config/.evcrate.json | project + .antigravity/.evcrate.json
   omp:         home + .omp/agent/.evcrate.json     | project + .omp/.evcrate.json
   pi:          + .pi/.evcrate.json (home & project)
   copilot:     + .copilot/.evcrate.json (home & project)
   vscode:      unchanged (no .evcrate.json projected)
```

## Findings

### Critical Issues

None.

### Warnings (Medium)

1. **In-commit test gap: real dry-run drift guard skips non-policy settings files and accepts non-replacement actions** — `tests/cli/interactive-targets.test.mjs:217-233`
   - **Problem:** `isPolicy` (`line 219`) filters both dry-run output and `REPLACED_SETTINGS` to `.evcrate.json`/`.evcrateignore`, leaving `.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.gemini/config/hooks.json`, `.antigravity/hooks.json`, and `.agents/hooks.json` unchecked against real build output (`interactive-targets.test.mjs:188-204` builds synthetic payloads from `REPLACED_SETTINGS` itself). Additionally, `item.action !== 'preserve'` (`line 228`) treats `merge-create`/`noop`/`conflict` as replaced.
   - **Concrete failure scenario:** If a future adapter change moves `.antigravity/hooks.json` or converts `.claude/settings.json` / `.evcrate.json` to `shared_json` (`merge-create`), every test in `interactive-targets.test.mjs` stays green while `publish-summary.ts:47` silently stops warning users (or warns inaccurately) and `docs/upgrade-backup-and-leftover-guidance.md` drifts from real publish output.
   - **Fix (follow-up):** Inside the same loop (empty temp roots), also assert every path in `REPLACED_SETTINGS[target][scope]` exists in `changes` for `target` with `action === 'create'` (whole-file non-merge write), and filter `replaced` by `item.action === 'create'` instead of `item.action !== 'preserve'`.

2. **Out-of-commit doc defect: Coordinator kit copy-paste backup loop omits `.evcrate.json` and `.evcrateignore` with no link to full guidance** — `bots/orca/coordinator/README.md:59-65`
   - **Problem:** Step 3 gives an actionable `for f in .claude/settings.json .codex/config.toml .codex/hooks.json .gemini/config/hooks.json` backup loop immediately before untargeted `evcrate publish --apply` (which publishes all 7 harnesses to HOME), without mentioning `.evcrate.json` or `.evcrateignore` or linking to `docs/upgrade-backup-and-leftover-guidance.md`.
   - **Concrete failure scenario:** Operator follows step 3 verbatim before upgrading and silently loses local `.evcrate.json` customizations (`codingLevel`, `privacyBlock`, `docs.maxLoc`, `plan`, `locale`, `trust`, `assertions`) across Claude, Antigravity, Pi, OMP, and Copilot plus local `.evcrateignore` rules across all 7 targets.

3. **Out-of-commit doc defect: README pre-upgrade warning reads as an exhaustive list while omitting `.evcrate.json` and project Antigravity hooks** — `README.md:252`
   - **Problem:** States `` `publish --apply` replaces, not merges, `.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.gemini/config/hooks.json`, and the `.evcrateignore` files `` without "for example", omitting `.evcrate.json` (6 targets) and project `.antigravity/hooks.json`/`.agents/hooks.json`.
   - **Concrete failure scenario:** User trusts the README warning list without clicking through to `docs/upgrade-backup-and-leftover-guidance.md`, runs `evcrate publish --apply`, and loses custom `.evcrate.json` settings (and project Antigravity hooks on updates).

### Suggestions (Low)

1. **No real project-scope `publish --apply` test for Codex `.codex/.evcrate.json` replacement** — `tests/cli/interactive-targets.test.mjs:217-233,429-470`
   - **Problem:** Codex HOME preservation is proven by a real `--apply` (`line 468`), while Codex project `.codex/.evcrate.json` replacement is proven only via dry-run (`lines 217-233`) on an empty temp project (`create`, not `update`).
   - **Concrete failure scenario:** If a future engine edit applies `preserve_paths` to project scope or marks `.codex/.evcrate.json` as `conflict` on pre-existing files during apply, dry-run on an empty project dir would not catch a pre-existing-file apply regression (though `publishDryRun` and `publishApply` currently share `directoryBinding`/`actionForFile` at `src/distribution/publication-plan.ts:456-468` and `src/distribution/publication.ts:615-619`).

2. **Out-of-commit doc polish: `docs/system-architecture.md:523-525` omits `.evcrate.json` and names "Gemini `hooks.json`"** — `docs/system-architecture.md:523-525`
   - **Problem:** Parenthetical `(Claude settings.json, Codex config.toml/hooks.json, Gemini hooks.json, .evcrateignore)` omits `.evcrate.json` (and Codex HOME `preserve_paths` exception) and says "Gemini `hooks.json`" immediately after noting Antigravity maps to `.gemini/config` (standalone Gemini is retired).
   - **Concrete failure scenario:** Reader treating that parenthetical as a HOME backup inventory skips `.evcrate.json` across 5 HOME targets and loses local EVCrate config.

3. **Minor phrasing clarity for OMP HOME folder** — `docs/interactive-cli.md:156`
   - **Problem:** Row says `The .evcrate.json in its folder, but not for Codex`; for OMP HOME the file lives in `~/.omp/agent/.evcrate.json` rather than `~/.omp/.evcrate.json`.
   - **Concrete failure scenario:** User backing up `~/.omp/.evcrate.json` manually without clicking the linked backup guidance misses `~/.omp/agent/.evcrate.json` (mitigated because step 3 prints the exact path and line 161 links directly to `#whole-file-config-replacement-no-merge`).

## Judgment of Reported Points (Context Pack)

| Source & Reported Point | Verdict / Severity | Reasoning & Concrete Risk |
|---|---|---|
| **Tester:** Implementer's claim that new/changed tests fail against the old table was not reproduced | **Dismiss (not a code defect)** | Failure against base `162d4f27` `REPLACED_SETTINGS` is statically provable: `interactive-targets.test.mjs:214` (`deepEqual` against updated guidance), `:230` (real dry-run policy paths vs old table missing `.evcrate.json`), and `:455` (expected `.claude/.evcrate.json` in menu output) all deterministically fail on the old table. Line `:468` (`.codex/.evcrate.json` preserved) guards engine preservation rather than the table, as intended. Tester could not execute it only due to read-only scope and local build-dir hook. |
| **Tester:** Replaced `.evcrate.json` of Codex project publish is shown by dry-run only, not real publish | **Suggestion (Low)** | `publishDryRun` and `publishApply` share the exact same `directoryBinding`/`actionForFile` planner (`src/distribution/publication-plan.ts:456-468`, `src/distribution/publication.ts:615-619`), where `preserve` is gated by `materialization === 'home'`, and this commit does not touch `src/distribution/`. Sufficient for this commit; a real project `--apply` over an existing `.codex/.evcrate.json` is a useful low-priority hardening test. |
| **Tester:** Settings files other than `.evcrate.json` and `.evcrateignore` in the table are not checked against real dry-run | **Warning (Medium)** | Valid test-oracle gap (`tests/cli/interactive-targets.test.mjs:217-233`). Synthetic test `:188-204` is circular against `REPLACED_SETTINGS`, so renaming/moving any of the 6 non-policy settings files (or converting one to `shared_json`) would go undetected. |
| **Coordinator:** `README.md:252` | **Wrong — Warning (Medium, out of commit)** | Not marked illustrative; reads as closed list and omits `.evcrate.json` (6 targets) and project `.antigravity/hooks.json`/`.agents/hooks.json`. User following it without opening the linked doc loses `.evcrate.json` settings (`codingLevel`, `privacyBlock`, `plan`, `locale`, `trust`, `assertions`) and project Antigravity hooks. |
| **Coordinator:** `docs/system-architecture.md:524` | **Shorter + minor inaccuracy — Suggestion (Low, out of commit)** | Architectural summary under HOME bindings linking to `./upgrade-backup-and-leftover-guidance.md`, but parenthetical omits `.evcrate.json` (and Codex HOME `preserve_paths`) and calls `.gemini/config/hooks.json` "Gemini `hooks.json`". User treating it as a HOME checklist loses `.evcrate.json` customizations across 5 targets. |
| **Coordinator:** `docs/code-standards.md:29` | **Only shorter — Dismiss** | Explicitly says `(for example Claude settings.json, Codex config.toml)` to illustrate the ownership rule, not a backup checklist. Accurate; user following it as written loses nothing. |
| **Coordinator:** `bots/orca/coordinator/README.md:59-62` | **Wrong — Warning (Medium, out of commit)** | Provides a copy-paste backup loop (`lines 61-65`) directly before untargeted `evcrate publish --apply` with no link to full backup guidance, omitting `.evcrate.json` and `.evcrateignore`. User following it verbatim loses custom `.evcrate.json` across 5 HOME targets and custom `.evcrateignore` rules across all 7 HOME targets. |

## Verification & Metrics

- `node scripts/build-typescript.mjs -p tsconfig.json --noEmit`: exit 0 (strict TS typecheck clean).
- `git diff --stat 162d4f27c68733041eab801d02c299039d2cb6e3 7e7f9a3bba981fb6a64d440b569517dd52d27e45`: 4 files, +67/-30.
- Tester evidence on head `7e7f9a3bba981fb6a64d440b569517dd52d27e45` (`plans/reports/tester-261223-interactive-cli-evcrate-json.md:27-35`): `npm run build` exit 0; `interactive-targets.test.mjs` 32/32 pass; `npm run test:cli` 339/340 pass, 1 skipped (Windows-only `tests/context/windows-paths.test.mjs:130`).
- Local hook constraint: no shell commands naming the build-output or dependency folder were run; old-table red-phase execution remains unrun (statically verified above).

## Merge Risk Summary (`--assess-only`)

**Merge risk: low**

**Alignment:** good ✅
- Matches settled owner decision and plan A2 (`plans/261222-2118-interactive-cli/plan.md:45`); diff touches only the 4 intended files (`git diff --stat 162d4f27..7e7f9a3b`: +67/-30) with zero drive-bys.

**Impact:** small ✅
- Display-only static table (`src/cli/interactive/replaced-settings.ts:12-31` consumed at `src/cli/interactive/publish-summary.ts:39,47,86`), two docs, and one test; zero publication-engine, lock, schema, auth, secret, or frozen-CLI changes.

**Verification:** decent 👀
- `tsc --noEmit` exit 0; independent `evc-tester` run on head `7e7f9a3b` passed build, 32/32 `interactive-targets.test.mjs`, and 339/340 `test:cli` (`plans/reports/tester-261223-interactive-cli-evcrate-json.md:27-35`).
- Gaps: non-policy settings files not verified against real dry-run (`tests/cli/interactive-targets.test.mjs:219,228`); Codex project `.evcrate.json` replacement dry-run only; old-table red run not executed; Windows suite skipped on Linux (`tests/context/windows-paths.test.mjs:130`).

**Rollback cost:** low ✅
- Pure two-way door: 4-file commit with no schema, manifest, lock, or persisted-state changes; `git revert 7e7f9a3b` cleanly restores prior behavior.

**Error detection:** decent 👀
- Compile-time exhaustiveness (`Readonly<Record<PersistedTarget, ...>>`) and exact doc-to-table plus policy-to-dry-run tests (`tests/cli/interactive-targets.test.mjs:206-233`) catch doc/policy drift.
- Gap: `publish-summary.ts:47` silently omits non-matching paths at runtime, and the 6 non-policy settings files lack a build-vs-table drift check (`interactive-targets.test.mjs:219`).

## Unresolved Questions

1. Should the follow-up tightening of `tests/cli/interactive-targets.test.mjs:217-233` (checking all `REPLACED_SETTINGS` entries against real dry-run with `action === 'create'`) and the out-of-commit doc fixes (`bots/orca/coordinator/README.md:59-65`, `README.md:252`, `docs/system-architecture.md:523-525`) be folded in before Phase 8 or tracked as post-branch follow-up?
