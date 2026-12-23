# Merge Risk Assessment: Interactive CLI Phase 03 (Coordinator Kit & Library Support)

**Mode:** `--assess-only`
**Scope:** Working tree against verified base commit
**Base ref / Merge base:** `2ef3c64057a54762b7841a00899181af8eddb9cb`
**Head commit:** `248e33e886435892e143cf087b38aba67e61c481` (`feat/interactive-cli`)
**Alignment context:** `plans/261222-2118-interactive-cli/plan.md` & `plans/261222-2118-interactive-cli/phase-03-coordinator-kit-and-library.md`
**Diff stat:** 12 files changed, 263 insertions(+), 24 deletions(-)
**Untracked files inspected:** `plans/reports/tester-261223-interactive-cli-phase-03.md` (independent test report; excluded from product diff)

## Visual Summary

```text
bots/orca/coordinator/                     # Kit -> loadable template (orca-coordinator 1.0.0)
├── + template.json                        # replace skills/, managed-blocks SOUL.md, seed-append MEMORY.md
├── ~ SOUL.md                              # +4 marker lines (how-i-work, never); wording unchanged
├── ~ memory-seed.md                       # YYYY-MM-DD -> [seed:<id>] (7 ids); seed texts unchanged
└── ~ skills/.../project-bot-implementor.md  # drop project:null; escalate memory line without entry

src/bots/                                  # Nullable project support (schemaVersion 1; CLI still blocks)
├── ~ bot-manifest.ts                      # project: BotProject | null; checkProject() when non-null
├── ~ bot-soul-renderer.ts                 # PlaceholderValues partial project.*; missing -> VALIDATION_INVALID
├── ~ bot-install-plan.ts                  # InstallRequest.project nullable; placeholderValues(name, null)
├── ~ bot-update-plan.ts                   # isProjectSkill(path, null, ...) -> false
└── ~ bot-inventory.ts                     # identityFields(): manifest?.project ?? null

tests/bots/
├── + coordinator-kit.test.mjs             # 8 tests covering kit load, install, update, drift, force, placeholders
├── ~ bot-manifest.test.mjs                # + project-bot byte-identity pin + project:null & partial checks
└── ~ bot-soul-renderer.test.mjs           # + bot.name-only render + project.* refusal
```

```mermaid
flowchart LR
  Kit["Coordinator Kit<br/>template.json / SOUL.md / memory-seed.md"] --> Engine["Bot Plan Engine<br/>install / update / render (project: null)"]
  Engine --> Manifest["bot-manifest.json<br/>schemaVersion: 1, project: null"]
  Manifest --> Inventory["bot-inventory.ts<br/>listBots / botsStatus -> project: null"]
  Inventory --> Discovery["project-bot-implementor.md<br/>ignores project:null; escalates orphan memory line"]
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- All 12 changed files match `plans/261222-2118-interactive-cli/phase-03-coordinator-kit-and-library.md` tasks `coordinator-template-kit` and `bots-without-project` and `plan.md` (D6, B1).
- `schemaVersion` stays 1 (`src/bots/bot-manifest.ts:27,84`), `SOUL.md` adds only 4 marker lines (`bots/orca/coordinator/SOUL.md:5,18,20,30`), `memory-seed.md` preserves all 7 seed texts (`bots/orca/coordinator/memory-seed.md:5-11`), and CLI still blocks `orca-coordinator` (`src/bots/bot-template-registry.ts:10`).
- Two small clarifications are justified: `"a memory line without an entry"` (`project-bot-implementor.md:26`) guards against unreadable project-bot manifests (`bot-inventory.ts:21,75-81`), and `memory-seed.md:3` removes the stale `YYYY-MM-DD` note; `README.md:67` stays deferred to Phase 4 by ownership.

**Impact:** small ✅
- Contained 12-file diff (`+263/-24`; only `+41` lines in `src/bots/`), zero changes to CLI commands, flags, exit codes, publication, locking, or `bots/orca/project-bot/`.
- `orca-coordinator` remains in `UNBUNDLED_TEMPLATES` (`src/bots/bot-template-registry.ts:10`), so no live CLI path can yet emit `project: null`.
- Non-null `project` paths are unchanged (`bot-manifest.ts:93`, `bot-install-plan.ts:26-27,47`, `bot-update-plan.ts:47,96`, `bot-inventory.ts:21,27`), keeping project-bot manifests byte-identical (`tests/bots/bot-manifest.test.mjs:17-31`) and preserving path/symlink containment.

**Verification:** good ✅
- `evc-tester` on head `248e33e8` (`plans/reports/tester-261223-interactive-cli-phase-03.md`): `npm run build` (exit 0), `coordinator-kit.test.mjs` (exit 0, 8/8), `workflow-map-routing.test.mjs` (exit 0, 29/29), `npm run test:bots` (exit 0, 118/118), `npm run test:cli` (exit 0, 260/260, 1 Windows-only skip).
- Reviewer checks on head `248e33e8`: `npx tsc --noEmit` (exit 0), `git diff --check` (exit 0), `wc -l` all 5 source files <= 200 lines (53–125), programmatic `git show` confirms base byte-identity for `SOUL.md` wording and all 7 `memory-seed.md` texts.
- Minor non-blocking gaps: `coordinator-kit.test.mjs:108` checks an untracked `skills/null-notes/SKILL.md` rather than pruning a tracked `skills/null-*` file; `botsStatus` `outdated` detection for `orca-coordinator` activates in Phase 4; full `npm test` runs in Phase 8.

**Rollback cost:** low ✅
- Single-commit (`248e33e8`) reversible two-way door: additive template metadata and nullable `project` library support, with no state migration, no publish, and CLI registration still closed until Phase 4.
- Future post-Phase-4 downgrade caveat is static and fail-closed: base `src/bots/bot-manifest.ts:85` rejects `project: null` via `assertExactKeys` -> `isPlainObject(null) === false` (`src/protocol/validation.ts:34`) with `VALIDATION_INVALID` and zero writes (changelog note scheduled for Phase 7).

**Error detection:** good ✅
- Fail-closed `ControlPlaneError` paths cover malformed non-null `project` or omitted `project` key (`src/bots/bot-manifest.ts:71-76,82-83,93`), `{{project.*}}` placeholders without a project (`src/bots/bot-soul-renderer.ts:31`), and hand-installed file collisions without `--force` (`src/bots/bot-install-plan.ts:59,67,71`).
- Discovery guidance escalates `"a memory line without an entry"` (`project-bot-implementor.md:26`), preventing a broken project-bot manifest (`state: 'missing'`, `project: null`) from silently dropping to the normal route.
- Caveat: `botsStatus` cannot yet report `'outdated'` for `orca-coordinator` while it stays in `UNBUNDLED_TEMPLATES` (`src/bots/bot-inventory.ts:62-67`, `src/bots/bot-template-registry.ts:10`); Phase 4 closes this on registration.

## Evidence Table

| Category | Verdict | Directly observed evidence | Qualifications / Gaps |
|---|---|---|---|
| Alignment | good ✅ | `git diff --stat 2ef3c640..248e33e8` (12 files, all within `phase-03` `allowed_files`); `plan.md:45` (B1); `bot-manifest.ts:27,84`; `SOUL.md:5,18,20,30`; `memory-seed.md:3-11`; `bot-template-registry.ts:10` | `README.md:67` still cites `YYYY-MM-DD` (owned by Phase 4); `project-bot-implementor.md:26` adds defensive `"a memory line without an entry"` |
| Impact | small ✅ | `git diff 2ef3c640..248e33e8` (`+41` lines in 5 `src/bots/` files); `bot-template-registry.ts:10` blocks CLI exposure; `bot-manifest.test.mjs:17-31` pins project-bot bytes | None |
| Verification | good ✅ | `plans/reports/tester-261223-interactive-cli-phase-03.md` (`build` exit 0, `coordinator-kit` 8/8, `workflow-map-routing` 29/29, `test:bots` 118/118, `test:cli` 260/260 + 1 Win skip); `npx tsc --noEmit` exit 0; `git diff --check` exit 0; `git show` byte comparison (`SOUL_MATCH: true`, `SEEDS_MATCH: true`) | Untracked `skills/null-notes` doesn't kill `isProjectSkill` null-prune mutant; Windows suite skipped on Linux; full `npm test` deferred to Phase 8 |
| Rollback cost | low ✅ | Single commit `248e33e8`; no CLI exposure (`bot-template-registry.ts:10`); base `bot-manifest.ts:85` + `src/protocol/validation.ts:34` fail closed on `project: null` | Changelog downgrade note deferred to Phase 7 (`phase-03:83`) |
| Error detection | good ✅ | `bot-manifest.ts:71-76,82-83,93`; `bot-soul-renderer.ts:31`; `bot-install-plan.ts:59,67,71`; `project-bot-implementor.md:26`; `bot-inventory.ts:21,75-81` | `botsStatus` `outdated` check for `orca-coordinator` dormant until Phase 4 template registration (`bot-inventory.ts:62-67`) |

## Unresolved Questions

None.
