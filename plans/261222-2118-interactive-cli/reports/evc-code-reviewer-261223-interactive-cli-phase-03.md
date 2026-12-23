# Code Review: Interactive CLI Phase 03 (Coordinator Kit & Library Support)

**Base SHA:** `2ef3c64057a54762b7841a00899181af8eddb9cb`
**Head SHA:** `248e33e886435892e143cf087b38aba67e61c481` (`feat/interactive-cli`)
**Plan / Phase:** `plans/261222-2118-interactive-cli/plan.md`, `phase-03-coordinator-kit-and-library.md`
**Merge-risk report:** `plans/reports/merge-risk-261223-interactive-cli-phase-03.md`

## Scope

- **Reviewed files (12 changed, +263/-24):**
  - Kit: `bots/orca/coordinator/template.json` (new), `bots/orca/coordinator/SOUL.md`, `bots/orca/coordinator/memory-seed.md`, `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`
  - Source (482 total lines across 5 files): `src/bots/bot-manifest.ts` (125), `src/bots/bot-soul-renderer.ts` (53), `src/bots/bot-install-plan.ts` (85), `src/bots/bot-update-plan.ts` (123), `src/bots/bot-inventory.ts` (96)
  - Tests: `tests/bots/coordinator-kit.test.mjs` (new, 170), `tests/bots/bot-manifest.test.mjs` (77), `tests/bots/bot-soul-renderer.test.mjs` (46)
- **Cross-checked unchanged boundaries:** `src/bots/bot-template-loader.ts`, `src/bots/bot-template-registry.ts`, `src/bots/bot-operations.ts`, `src/bots/bot-change-plan.ts`, `src/bots/bot-memory-seed.ts`, `src/bots/bot-memory-write.ts`, `src/bots/bot-apply-transaction.ts`, `src/bots/bot-registry.ts`, `src/bots/bot-drift.ts`, `src/bots/bot-inputs.ts`, `src/protocol/validation.ts`, `src/cli/output.ts`, `src/cli/interactive/bots-area.ts`, `bots/orca/coordinator/README.md`, `bots/orca/project-bot/template.json`, `package.json`.
- **Read-only scope:** No edits to code, tests, kit, docs, or plan files.

## Overall Assessment

**Score: 9/10**

Surgical, idiomatic implementation of both Phase 3 tasks (`coordinator-template-kit`, `bots-without-project`). All frozen interfaces, `schemaVersion: 1`, project-bot byte-identity, path/symlink containment, and the 200-line source limit hold. Zero critical or warning defects. Clean handoff into Phase 4 (`InstallRequest.project` is nullable; CLI still rejects `orca-coordinator` via `UNBUNDLED_TEMPLATES`).

## Critical Issues

None.

## Warnings

None.

## Suggestions

1. **`tests/bots/coordinator-kit.test.mjs:108` & `tests/bots/coordinator-kit.test.mjs:125` (Low — test mutant gap for `isProjectSkill`):**
   - **Observation:** The update test adds an *untracked* owner skill `skills/null-notes/SKILL.md`, which is never in `manifest.managedFiles`, so it passes even if `src/bots/bot-update-plan.ts:47` (`if (projectId === null) return false;`) were deleted.
   - **Concrete failure scenario:** If a future refactor removed the `projectId === null` guard, `${projectId}-` would evaluate to `'null-'`, and a Coordinator template that shipped and later removed `skills/null-*` would silently fail to prune it without this test catching the regression.
   - **Recommendation:** Optional low-priority test addition: verify a previously tracked `skills/null-*` file is pruned on update when `project: null`.

2. **`tests/bots/coordinator-kit.test.mjs:30` & `tests/bots/coordinator-kit.test.mjs:92` (Low — inactive `availableTemplate` lookup in Phase 3):**
   - **Observation:** `coordinatorHome()` copies `kitRoot` into `env.packageRoot/bots/orca/coordinator`, and line 92 asserts `status.state === 'current'`, but `orca-coordinator` stays in `UNBUNDLED_TEMPLATES` (`src/bots/bot-template-registry.ts:10`), so `availableTemplate()` (`src/bots/bot-inventory.ts:62-67`) returns `null` (`status.availableVersion === null`) and skips `templateHash` comparison.
   - **Concrete failure scenario:** Someone reading the test could assume `botsStatus` already compares the Coordinator's `templateHash` against `packageRoot`, whereas `outdated` detection is dormant until Phase 4 registers the template.
   - **Recommendation:** In Phase 4 (`coordinator-bots-commands` / `coordinator-kit-integration`), assert `status.availableVersion === '1.0.0'` and verify `'outdated'` transitions once `orca-coordinator` is registered.

3. **`bots/orca/coordinator/README.md:67` (Low — temporary doc mismatch, owned by Phase 4):**
   - **Observation:** Step 5 still instructs manual installers to replace `YYYY-MM-DD`, while `bots/orca/coordinator/memory-seed.md:5-11` now uses `[seed:<id>]`.
   - **Concrete failure scenario:** A human manually installing the kit from this commit before Phase 4 lands sees outdated instructions in `README.md:67` (partially mitigated by `memory-seed.md:3`).
   - **Recommendation:** Leave untouched in Phase 3 (out of `allowed_files`); already scheduled for rewrite in Phase 4 (`coordinator-kit-integration`).

4. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md:20` & `:26` (Low — redundant `missing` wording):**
   - **Observation:** Line 20 drops every `payload.bots[]` entry with `project: null` regardless of `state`, while line 26 still lists `missing` as a failure case alongside `"a memory line without an entry"`. Because `inspectBot` (`src/bots/bot-inventory.ts:21,75-81`) always sets `project: null` whenever `state === 'missing'`, no `missing` entry survives line 20.
   - **Concrete failure scenario:** A project bot whose manifest is corrupted (`state: 'missing'`, `project: null`) is dropped by line 20; if `MEMORY.md` has its mapping line, `"a memory line without an entry"` catches it, and if `MEMORY.md` has no line, there is no `project.root` to associate it with `<repo>` anyway. Keeping `missing` is harmless/defensive, just slightly redundant.

5. **`src/bots/bot-soul-renderer.ts:31` (Low — error detail wording for missing `'bot.name'`):**
   - **Observation:** `else if (rendered.includes(\`{{${name}}}\`)) invalid(\`template needs a project for {{${name}}}\`);` assumes any missing key in `values` is a `project.*` key.
   - **Concrete failure scenario:** An untyped JS caller passing `{}` (violating TS `PlaceholderValues`) with `{{bot.name}}` receives `"template needs a project for {{bot.name}}"` (still fails closed with `VALIDATION_INVALID`). Unreachable from typed internal callers (`placeholderValues` always sets `'bot.name'`).

## Judgment of Reported Context Pack Points

| Source | Reported point | Judgment & Severity | Evidence / Rationale |
|---|---|---|---|
| Implementer | Discovery text also adds `"a memory line without an entry"` (unrequested in plan) because unreadable project-bot manifests also emit `project: null`. | **Dismiss (justified defensive safeguard)** | `src/bots/bot-inventory.ts:21,75-81` sets `project: null` when `manifest` is `null` (`state: 'missing'`). Without `"a memory line without an entry"` (`project-bot-implementor.md:26`), dropping `project: null` entries on line 20 would silently mask a broken project bot as "no bot". |
| Implementer | Intro line of `memory-seed.md` changed (previously told readers to replace `YYYY-MM-DD`). | **Dismiss (necessary consistency fix)** | All 7 bullets now use `[seed:<id>]` (`bots/orca/coordinator/memory-seed.md:5-11`); keeping `YYYY-MM-DD` in line 3 would contradict the file. `parseMemorySeed` (`src/bots/bot-memory-seed.ts:25`) ignores non-seed lines; all 7 seed texts remain byte-identical to base `2ef3c640`. |
| Implementer | With `--force`, a hand-made `SOUL.md` is replaced whole; owner text survives only in the backup. | **Dismiss (matches owner decision B1)** | `plans/261222-2118-interactive-cli/plan.md:45` (B1) explicitly specifies whole `SOUL.md` replacement with backup on `--force`. Matches existing `planInstall` (`src/bots/bot-install-plan.ts:64-71`) and `backupPlan` (`src/bots/bot-apply-transaction.ts:57-74`). |
| Implementer | `bots/orca/coordinator/README.md` step 5 still mentions `YYYY-MM-DD` (Phase 4 owns it). | **Low / Suggestion (deferred to Phase 4)** | Verified at `bots/orca/coordinator/README.md:67`. Outside Phase 3 `allowed_files`; owned by Phase 4 (`phase-04-coordinator-commands.md:60,82`). Mitigated in the interim by `memory-seed.md:3`. |
| Tester G1 | Discovery-text rule checked only by regex. | **Dismiss (appropriate oracle)** | `project-bot-implementor.md` is non-executable markdown guidance read by the Coordinator bot. Targeted regex assertions (`tests/bots/coordinator-kit.test.mjs:65-70`) are the right automated regression guard. |
| Tester G2 | Project-bot manifest literal not compared against base runtime output. | **Dismiss (verified by diff inspection)** | Diff `2ef3c640..248e33e8` makes zero changes to `serializeBotManifest`, `canonicalJsonBytes`, `bots/orca/project-bot/`, `bots-test-helpers.mjs`, or any non-null `project` path. The literal in `tests/bots/bot-manifest.test.mjs:17-31` accurately pins unchanged base output. |
| Tester G3 | Older evcrate behavior on `project: null` manifest untested. | **Dismiss (verified statically on base; changelog in Phase 7)** | Base `src/bots/bot-manifest.ts:85` calls `assertExactKeys(project, ...)` unconditionally; `isPlainObject(null)` is `false` (`src/protocol/validation.ts:34`), deterministically throwing `VALIDATION_INVALID`. `discoverBots` (`src/bots/bot-registry.ts:72-75`) flags `state: 'missing'` and `updateBots` (`src/bots/bot-operations.ts:81-83`) aborts without mutation. Changelog note belongs to Phase 7 (`phase-03-coordinator-kit-and-library.md:83`). |

## Show-Me Visual

```text
bots/orca/coordinator/                     # Kit -> loadable template (orca-coordinator 1.0.0)
├── + template.json                        # replace skills/, managed-blocks SOUL.md, seed-append MEMORY.md
├── ~ SOUL.md                              # +4 marker lines (how-i-work, never); wording byte-identical
├── ~ memory-seed.md                       # YYYY-MM-DD -> [seed:<id>] (7 ids); seed texts byte-identical
└── ~ skills/.../project-bot-implementor.md  # drop project:null entries; escalate memory line without entry

src/bots/                                  # Nullable project support (schemaVersion 1; CLI still blocks)
├── ~ bot-manifest.ts                      # project: BotProject | null; checkProject() when non-null
├── ~ bot-soul-renderer.ts                 # PlaceholderValues partial project.*; missing -> VALIDATION_INVALID
├── ~ bot-install-plan.ts                  # InstallRequest.project nullable; placeholderValues(name, null)
├── ~ bot-update-plan.ts                   # isProjectSkill(path, null, ...) -> false
└── ~ bot-inventory.ts                     # identityFields(): manifest?.project ?? null

tests/bots/
├── + coordinator-kit.test.mjs             # 8 tests: load, discovery, install, repeat, update, drift, force, placeholder
├── ~ bot-manifest.test.mjs                # + project-bot byte-identity pin + project:null & partial-project checks
└── ~ bot-soul-renderer.test.mjs           # + bot.name-only render + project.* refusal
```

```mermaid
flowchart LR
  Kit["bots/orca/coordinator/<br/>template.json + SOUL.md + memory-seed.md"] --> Loader["loadBotTemplate()"]
  Loader --> Install["planInstall(project: null)"]
  Loader --> Update["planUpdate(manifest.project: null)"]
  Install --> Render["renderSoulTemplate()<br/>project.* -> VALIDATION_INVALID"]
  Update --> Render
  Update --> Prune["isProjectSkill(path, null)<br/>-> false"]
  Install --> Manifest["bot-manifest.json<br/>schemaVersion: 1, project: null"]
  Manifest --> Inv["listBots / botsStatus<br/>project: null"]
  Inv --> Disc["Coordinator Discovery<br/>drops project:null; escalates orphan memory line"]
```

## Merge Risk Summary

**Merge risk: low** — see `plans/reports/merge-risk-261223-interactive-cli-phase-03.md` for full scope, visual, and evidence table.

- **Alignment:** good ✅
- **Impact:** small ✅
- **Verification:** good ✅
- **Rollback cost:** low ✅
- **Error detection:** good ✅

## Positive Observations

- Tight, disciplined diff (+41 lines across 5 source files); zero speculative abstractions or drive-by edits.
- All 5 modified source files stay well below the 200-line cap (53–125 lines).
- Proactive defensive catches: `isProjectSkill` guarding against `projectId === null` (`'null-'` prefix trap) and discovery wording adding `"a memory line without an entry"` for unreadable project-bot manifests.
- `tests/bots/bot-manifest.test.mjs:33-48` thoroughly validates boundary inputs (`undefined`, `{}`, partial keys, extra keys, array, primitives) and pins project-bot manifest bytes (`:17-31`).

## Verification & Metrics

- **Reviewer checks on head `248e33e8`:**
  - `npx tsc --noEmit`: exit 0
  - `git diff --check 2ef3c640..248e33e8`: exit 0
  - Programmatic `git show` check: `SOUL.md` (minus 4 markers) byte-identical to base (`SOUL_MATCH: true`); all 7 `memory-seed.md` texts byte-identical to base (`SEEDS_COUNT: 7 7`, `SEEDS_MATCH: true`)
  - Line counts (`wc -l`): `bot-manifest.ts` 125, `bot-soul-renderer.ts` 53, `bot-install-plan.ts` 85, `bot-update-plan.ts` 123, `bot-inventory.ts` 96 (all <= 200)
  - `git status --porcelain`: no tracked changes
- **Independent tester evidence (`plans/reports/tester-261223-interactive-cli-phase-03.md`, same head `248e33e8`):**
  - `npm run build` (exit 0)
  - `node --test tests/bots/coordinator-kit.test.mjs` (exit 0, 8/8 pass)
  - `node --test tests/bots/workflow-map-routing.test.mjs` (exit 0, 29/29 pass)
  - `npm run test:bots` (exit 0, 118/118 pass)
  - `npm run test:cli` (exit 0, 260/260 pass, 1 skipped Windows-only suite)
- **Task completeness:** Both `coordinator-template-kit` and `bots-without-project` meet all acceptance criteria and constraints; no TODO comments added. (Plan file not edited per read-only review ownership.)

## Unresolved Questions

None.
