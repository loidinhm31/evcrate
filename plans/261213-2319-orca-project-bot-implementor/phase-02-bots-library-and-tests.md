# Phase 02: `src/bots/` library + unit tests

## Context links
- [plan](./plan.md) · [ADR](../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) D6–D8, §4.3
- [design brief](./reports/design-brief.md) F1–F5, F7 payload shapes, F8 transaction, filesystem primitives list; **Amendments A2–A5, A7–A9, A11 supersede**; Validation V4 ([plan-review](./reports/plan-review.md) M2–M5, L2–L4, L6)
- Reuse (read-only): `src/filesystem/atomic.ts` (`writeAtomicFile` :114, `removePath` :48), `src/filesystem/locking.ts` (`withLock` :122), `src/filesystem/hashing.ts` (`hashBytes` :38, `hashFile` :42, `readBoundedFile` :86, `canonicalJsonBytes` :34, `compareCanonicalPaths` :113), `src/filesystem/paths.ts` (`assertNoSymlinkAncestors` :22, `containedPath` :45, `assertRegularFile` :62, `assertRealDirectory` :68, `isContained` :87), `src/errors/control-plane-error.ts`, `src/protocol/validation.ts` (`validateProjectId` :100)

## Overview
Priority P1 · DONE (2026-12-14 02:35, Asia/Saigon) · 8h. Pure library: template loading, SOUL rendering + managed blocks, seed-append, manifest, registry/discovery, change planning with drift, apply transaction. No CLI parsing here. Tests run against `dist/bots/*.js` with a fixture template under `tests/fixtures/bots/`.

## Key insights
- No new filesystem primitives and no new error codes (`DRIFT_DETECTED`/`ALREADY_INSTALLED`/`IDENTITY_MISMATCH` are `conflict` payload codes).
- Orca rewrites `MEMORY.md` at turn end and other agents append to it (review M3): CAS is per file, immediately before each write, and rollback never overwrites bytes this run did not write.
- `writeAtomicFile` creates parent dirs recursively (review M5): backup records created dirs; existence checks use tracked files only, never directories.
- `writeAtomicFile` creates parents, refuses symlink destinations, throws `PUBLICATION_FAILED` on IO failure (exit 5); transaction rethrows the original error after rollback, `ROLLBACK_FAILED` if restore fails.
- All operations synchronous (`withLock` takes a sync callback). Clock injected as `now: () => number` (CLI passes `runtime.now ?? Date.now`).
- Tests import from `dist/` → `npm run build` before `node --test`. Whole-repo build: after `bots-template-loading`, the two concurrent tasks (`bots-content-renderers`, `bots-manifest-registry`; A7) only in separate worktrees, else serial.
- Files <200 LOC each (dev rules); kebab-case names prefixed `bot-`.

## Requirements
- F1 loader: exact keys, semver, id regex, limits (no symlink/dot/non-regular, ≤256 KiB/file, ≤64 files); `templateHash` = `sha256:` of canonical JSON `{managed: <template.json managed array>, files: [[path, sha256]…]}` (A8); every `managed[].target` in allowlist `SOUL.md` | `MEMORY.md` | `skills/<name>` (`<name>` = source skill dir basename, not `^\.`); `.evcrate/**`, `memory/**`, `AGENTS.md`, `CLAUDE.md`, `bot.json`, anything else → `VALIDATION_INVALID` (A8).
- F2 renderer + marker grammar; F3 seed-append; F4 manifest exact keys ≤64 KiB with `bot: {name, orcaBotId, orcaBotName}` (A4); F5 registry + discovery with orphan rules (A9); F7 payload; F8 transaction with per-file CAS (A3), created-dir tracking (A5), prune backup + exclusive backup dir (A11).
- Write set never contains `AGENTS.md`, `CLAUDE.md`, `bot.json`, `memory/**` (assert in planner and transaction).
- Prune deletes only paths in previous manifest `replace` entries; `skills/<project>-*` untouched.

## Architecture
Module split (`src/bots/`, each <200 LOC target):

| Module | Responsibility | Frozen interface |
|---|---|---|
| `bot-template-registry.ts` | Built-in map `orca-project-bot` → `<packageRoot>/bots/orca/project-bot`; `orca-coordinator` → `CAPABILITY_UNSUPPORTED` ("template not bundled"); unknown id → `CAPABILITY_UNSUPPORTED`; `--template-dir` override (real dir, no symlink ancestors) requires `template.json.templateId` equal to requested/manifest id else `VALIDATION_INVALID` | F1 |
| `bot-template-loader.ts` | Parse/validate `template.json` incl. `managed[].target` allowlist (A8); enumerate `managed[].source` files with limits; return `{definition, files: Map<relPosix, bytes>, templateHash}` (hash covers `managed` array + files, A8) | F1 |
| `bot-soul-renderer.ts` | `assertPlaceholderValue`, `renderSoulTemplate(text, values)`, leftover `{{` → `VALIDATION_INVALID`, `extractPurposeSentence` (first non-heading non-empty paragraph) ≤200, no `<!--` | F2 |
| `bot-managed-blocks.ts` | `parseManagedBlocks(text, declaredIds)` strict grammar → `{blocks:[{id,start,end,interior}]}` or corrupted; `hashBlockInterior`; `replaceBlockInteriors(text, Map)` byte-preserving outside markers | F2 |
| `bot-memory-seed.ts` | `parseMemorySeed(text)`; `planSeedAppend({memoryText|null, seeds, applied, values, localDate})` → `{nextText|null, newlyApplied[], skipped[]}`; 200-line cap check | F3 |
| `bot-manifest.ts` | `readBotManifest(botHome)` (null if absent; strict schema incl. `bot.orcaBotName`, A4), `serializeBotManifest` (`canonicalJsonBytes`, ≤64 KiB) | F4 |
| `bot-registry.ts` | `readRegistry`, `upsertRegistryEntry` (sorted, atomic, caller holds lock), `discoverBots({homeRoot, stateRoot})` = registry ∪ scan, dedupe by realpath, `orphan`/`missing` states; `resolveBotByName` never returns an orphan (A9) | F5 |
| `bot-inputs.ts` | Validate `--name` regex + equals bot-home basename, bot-home default `<homeRoot>/.orca/bots/<name>` / explicit absolute real dir, `--project-root` absolute real dir with `.git`, `--branch` default from `.git/HEAD` (`ref: refs/heads/<b>`; else `VALIDATION_INVALID` "pass --branch"), name ≤60 / stack ≤120 via `assertPlaceholderValue`; read `bot.json` (string `id` and string `name` required else `VALIDATION_INVALID`, fail closed — decided V4; `name` → `orcaBotName` verbatim, A4) | F2, F6 values |
| `bot-change-plan.ts` | `planInstall` / `planUpdate` → `{writes, deletes, actions, drift, manifestNext, casHashes}`; drift kinds `modified`/`missing`/`markers-corrupted` (block paths as `SOUL.md#<id>`); install pre-existing-content check (A2); identity check `bot.json.id` vs `orcaBotId` (A9); protected-path assertion | F3, F7, F8 steps 2–3 |
| `bot-apply-transaction.ts` | F8 steps 4–7: backup dir `<stateRoot>/bot-backups/<name>-<YYYYMMDDTHHMMSSZ>/` created exclusively (leaf `mkdirSync` non-recursive; `EEXIST` → suffix `-2`, `-3`, …; A11) + `backup.json` (backed-up files **incl. files to prune**, absent files, created dirs; A5/A11); per-file CAS: re-read + re-hash `SOUL.md`/`MEMORY.md` immediately before each write, rebuild next text from that read, `CAS_CONFLICT` only if block region / seed anchor changed shape (A3); manifest CAS; writes, prunes, manifest last, registry upsert; rollback (A3/A5 rules below); test seams `hooks?: {afterBackup?(): void; beforeWrite?(path): void; write?(path, bytes): void}` | F8 |
| `bot-operations.ts` | `listBots`, `botsStatus`, `installBot`, `updateBots` → `{status:'ok'|'preview'|'applied'|'conflict', payload}`; `withLock(stateRoot,'orca-bots')` for apply | F7, F8 |

Decisions inside frozen bounds:
- Install (A2): manifest present → `conflict` `ALREADY_INSTALLED` (`--force` does not override). Without manifest → `conflict` `DRIFT_DETECTED` kind `modified` when (a) `SOUL.md` exists and is not Orca's placeholder (exact two-paragraph form `# <title>\n\nDescribe <title> here: …`, trailing whitespace tolerant) or (b) any tracked target **file** of a `replace` entry exists. `--force` overrides (backup still taken).
- Identity (A9): `bot.json.id` ≠ manifest `orcaBotId` → `status` state `identity-mismatch`; `update` → `conflict` `IDENTITY_MISMATCH` unless `--force` (then `orcaBotId`/`orcaBotName` refreshed from `bot.json`).
- Orphans (A9): manifest `bot.name` ≠ dir basename (e.g. `<bot>.bak-*`) → listed `state:'orphan'`, excluded from `update --all`, never resolved by `--name` (`--name` of an orphan-only match → `VALIDATION_INVALID`).
- Rollback (A3/A5): restore backed-up files (incl. pruned); `SOUL.md`/`MEMORY.md` restored only if current hash equals the hash this run wrote, else left in place and `ROLLBACK_FAILED` with backup path in detail; delete files this run created; then remove created dirs deepest-first if empty; rethrow original error.
- Update no-op (same hash, no seeds pending, identity matches): nothing written, no backup, all actions `unchanged`, status `applied` (`--apply`) or `preview`.
- `update --all --apply`: all non-orphan bots planned and drift/identity-checked first (any → `conflict`, nothing written); then one transaction across bots in name order; failure restores every touched bot.
- `status` payload per bot (A4): `{name, orcaBotName, orcaBotId, botHome, project:{id,name,root}, templateId, installedVersion, availableVersion, state:'current'|'outdated'|'drifted'|'identity-mismatch'|'missing'|'orphan', drift}`; status always `ok`. `list` payload: `{bots:[{name, orcaBotName, orcaBotId, botHome, project:{id,name,root}, templateId, templateVersion|null, source:'registry'|'scan'|'both', state:'ok'|'missing'|'orphan'}]}` (fields from manifest; `null` when manifest absent).
- Update re-renders blocks and seeds with `manifest.project` values; manifest `updatedAt` refreshed only when something was written.

## Related code files
Create (src): `src/bots/bot-template-registry.ts`, `src/bots/bot-template-loader.ts`, `src/bots/bot-soul-renderer.ts`, `src/bots/bot-managed-blocks.ts`, `src/bots/bot-memory-seed.ts`, `src/bots/bot-manifest.ts`, `src/bots/bot-registry.ts`, `src/bots/bot-inputs.ts`, `src/bots/bot-change-plan.ts`, `src/bots/bot-apply-transaction.ts`, `src/bots/bot-operations.ts`.
Create (tests): `tests/bots/bots-test-helpers.mjs`, `tests/fixtures/bots/project-bot-template/` (F1-shaped mini kit: `template.json`, `SOUL.template.md`, `memory-seed.md`, `skills/evc-project-implementor/SKILL.md`, `skills/evc-project-implementor/references/a.md`), `tests/bots/bot-template-loader.test.mjs`, `tests/bots/bot-soul-renderer.test.mjs`, `tests/bots/bot-managed-blocks.test.mjs`, `tests/bots/bot-memory-seed.test.mjs`, `tests/bots/bot-manifest.test.mjs`, `tests/bots/bot-registry.test.mjs`, `tests/bots/bot-change-plan.test.mjs`, `tests/bots/bot-apply-transaction.test.mjs`, `tests/bots/bot-operations.test.mjs`.
Modify: none (`package.json` `test:bots` lands in phase 3).

## Implementation steps

### Task: bots-template-loading
1. Registry constant + resolver; loader per F1 (exact keys, `schemaVersion` 1, semver `^\d+\.\d+\.\d+$`, id regex, `mode` ∈ 3 modes, `blocks` only on managed-blocks, `source`/`target` via `normalizeRelativePath`).
2. Enumerate sources (file or dir) with `lstat`; reject symlink/dot/non-regular, >256 KiB, >64 files → `VALIDATION_INVALID` (symlink → `PATH_UNSAFE`).
3. `templateHash = 'sha256:' + hashBytes(canonicalJsonBytes({managed: definition.managed, files: sorted [[path, sha256]]}))`; file list excludes `README.md`, `template.json` (A8). Target allowlist check (A8).
4. Fixture kit + `bots-test-helpers.mjs` (`makeTempHome`, `makeBotHome(name,{id, orcaName, soul?})` writing `bot.json {id,name}` and Orca placeholder `SOUL.md` by default, `copyFixtureTemplate`, `fixedClock`, `snapshotProtected(botHome)`).
5. Tests: valid load + stable hash; changing only `managed[]` (same files, same version) changes `templateHash` (A8); target `.evcrate/x`, `memory/x`, `AGENTS.md`, `CLAUDE.md`, `bot.json`, `skills/other-name`, `skills/.hidden` → `VALIDATION_INVALID` (A8); unknown key; bad semver; symlinked file and symlinked dir rejected; dot entry rejected; size/count limits; `orca-coordinator` → `CAPABILITY_UNSUPPORTED`; `--template-dir` id mismatch → `VALIDATION_INVALID`.

### Task: bots-content-renderers
1. Renderer: exact-text replace of 6 placeholders; value rules (single line, no control chars, no `<!--`/`-->`/`{{`/`}}`); leftover `{{` → `VALIDATION_INVALID`.
2. Managed blocks: line-based parser; start/end lines exact; each declared id once, ordered, non-nested; undeclared id or stray marker → corrupted; interior = bytes after start-line newline up to end-line start; `replaceBlockInteriors` leaves all other bytes identical.
3. Seed: parse `- [seed:<id>] <text>`; plan per F3 (insert after header before first `- ` line, else append; create Orca header when missing; skip if rendered text already present → still mark applied; never delete/rewrite; projected >200 lines → `VALIDATION_INVALID`).
4. Tests: purpose ≤200 with 60-char name and no comment artifacts; leftover placeholder; forbidden values; marker corruption cases (missing end, duplicate id, swapped order, nested, undeclared id, marker with extra spaces); byte-identical outside markers; seed idempotence (second run no change); retired line (id in applied, text absent) not re-added; already-present text skip; header-insert position; 200-line cap.

### Task: bots-manifest-registry
1. Manifest strict reader/writer per F4 + A4 (exact keys incl. `bot.orcaBotName`, `sha256:` prefix on `templateHash`, hex hashes, ISO timestamps, ≤64 KiB).
2. Registry per F5 (sorted, `writeAtomicFile`); `discoverBots`: scan `<homeRoot>/.orca/bots/*/.evcrate/bot-manifest.json`, skip non-dirs/symlinks, `bot.name` ≠ basename → `orphan`; registry entry without manifest → `missing`; dedupe by realpath; `resolveBotByName` skips orphans (A9).
3. Tests: round-trip; missing `orcaBotName` / unknown key / oversize rejected; registry ∪ scan (registry-only, scan-only, both, orphan, missing, dedupe); `<bot>.bak-x` copy with same manifest → orphan, not resolved by `--name <bot>` (A9).

### Task: bots-change-planning
1. `bot-inputs.ts` validators (F6 values) + `bot.json` read (`id`, `name` strings; A4).
2. `planInstall`: inputs → render SOUL, copy replace files, seed plan, manifest (`orcaBotName` = `bot.json.name`); conflicts per decisions above: `ALREADY_INSTALLED`; A2 placeholder/tracked-file check with `force` override (check is file-based, never directory-based; A5).
3. `planUpdate`: identity check (A9); compare current bytes with manifest hashes → drift; with `--force` drift ignored (still listed in payload); compute replace adds/updates/prunes (prune only previous-manifest paths absent from new template); block interior updates; seed appends; `casHashes` of SOUL.md/MEMORY.md/manifest at read time; prunes listed in backup set (A11).
4. Protected-path assertion over writes/deletes.
5. Tests: drift detection (edited skill → `modified`, deleted skill file → `missing`, broken marker → `markers-corrupted`, edited block → `SOUL.md#never`); `--force` plan; prune tracked-only (`skills/acme-deploy/` and untracked file untouched); bot-home symlink ancestor → `PATH_UNSAFE`; V4 table: missing `bot.json`, invalid JSON, `id` absent/non-string, `name` absent/non-string/empty → each `VALIDATION_INVALID` with nothing written; `.git/HEAD` branch default and detached → `VALIDATION_INVALID`; already-installed conflict; install over customised `SOUL.md` → `DRIFT_DETECTED` `modified` `SOUL.md`, over Orca placeholder (incl. trailing whitespace) → ok, `force` → ok (A2); install with existing tracked replace file → `DRIFT_DETECTED`, with only an empty leftover `skills/evc-project-implementor/references/` dir → ok (A2/A5); `bot.json.id` changed → status `identity-mismatch`, update `IDENTITY_MISMATCH`, `force` refreshes identity (A9); orphan excluded from `--all` plan (A9).

### Task: bots-apply-and-operations
1. Transaction per F8 steps 4–7: exclusive backup dir with suffix (A11); `backup.json` lists backed-up files incl. prunes, absent files, created dirs (A5/A11); per-file CAS before each `SOUL.md`/`MEMORY.md` write (A3); rollback per decisions above (A3/A5).
2. Operations wiring + lock + registry upsert + payload (F7 shape, `backup` only on apply).
3. Tests: install apply → files, manifest, registry, backup absent for fresh paths listed in `backup.json`; update apply propagates new template version (blocks + skills) while project sections, `skills/<project>-*`, `memory/*` unchanged; protected files (`AGENTS.md`, `CLAUDE.md`, `bot.json`, `memory/*`) byte- and mtime-identical across install/update/force; injected `write` failure mid-apply → all paths restored, no manifest change; injected failure during **install** → rollback removes created files + empty created dirs, then second install succeeds (A5); `afterBackup`/`beforeWrite` hook appends a line below the MEMORY header → write keeps that line + seeds (A3); hook breaks a managed-block marker or seed anchor → `CAS_CONFLICT`, nothing written (A3); hook mutates `MEMORY.md` after our write then a later write fails → rollback leaves `MEMORY.md`, `ROLLBACK_FAILED` detail has backup path (A3); prune then failure → pruned file restored (A11); two applies with same fixed clock → distinct backup dirs `-2` suffix (A11); dry-run writes nothing; `--all` multi-bot rollback; list/status payload has `orcaBotName`, `orcaBotId`, `botHome`, `project` (A4).

## Todo list

```evcrate-tasks
[
  {
    "id": "bots-template-loading",
    "title": "Implement template registry/loader with templateHash, fixture kit and loader tests",
    "blocked_by": [],
    "allowed_files": ["src/bots/bot-template-registry.ts", "src/bots/bot-template-loader.ts", "tests/bots/bots-test-helpers.mjs", "tests/bots/bot-template-loader.test.mjs", "tests/fixtures/bots/project-bot-template"],
    "constraints": ["Implements F1 exactly; reuse src/filesystem primitives, no new primitives or error codes.", "Each module <200 LOC; node: builtins only.", "Owns tests/bots/bots-test-helpers.mjs; downstream renderers and manifest-registry tasks wait on this task (A7)."],
    "acceptance": ["Valid fixture loads with deterministic sha256: templateHash over the managed array plus files excluding README.md and template.json; a managed-only change changes the hash (A8).", "managed[].target outside SOUL.md, MEMORY.md, skills/<source-basename> is rejected VALIDATION_INVALID (A8).", "Symlink, dot entry, non-regular, >256 KiB, >64 files and unknown keys are rejected with the specified codes.", "orca-coordinator and unknown ids return CAPABILITY_UNSUPPORTED; --template-dir id mismatch returns VALIDATION_INVALID."],
    "verification": ["npm run build && node --test tests/bots/bot-template-loader.test.mjs; record exact pass counts."]
  },
  {
    "id": "bots-content-renderers",
    "title": "Implement SOUL renderer, managed-block parser and memory seed-append with tests",
    "blocked_by": ["bots-template-loading"],
    "allowed_files": ["src/bots/bot-soul-renderer.ts", "src/bots/bot-managed-blocks.ts", "src/bots/bot-memory-seed.ts", "tests/bots/bot-soul-renderer.test.mjs", "tests/bots/bot-managed-blocks.test.mjs", "tests/bots/bot-memory-seed.test.mjs"],
    "constraints": ["Implements F2 and F3 exactly; pure functions, no filesystem writes.", "Uses tests/bots/bots-test-helpers.mjs read-only (owned by bots-template-loading, A7).", "Bytes outside markers must be preserved byte-for-byte.", "Each module <200 LOC."],
    "acceptance": ["Purpose sentence <=200 chars with no comment artifacts for max-length inputs.", "All marker corruption cases detected; interior replacement byte-preserving.", "Seed-append idempotent, never re-adds retired lines, inserts newest-first after header, enforces 200-line cap."],
    "verification": ["npm run build && node --test tests/bots/bot-soul-renderer.test.mjs tests/bots/bot-managed-blocks.test.mjs tests/bots/bot-memory-seed.test.mjs; record exact pass counts."]
  },
  {
    "id": "bots-manifest-registry",
    "title": "Implement bot manifest schema I/O and registry with discovery tests",
    "blocked_by": ["bots-template-loading"],
    "allowed_files": ["src/bots/bot-manifest.ts", "src/bots/bot-registry.ts", "tests/bots/bot-manifest.test.mjs", "tests/bots/bot-registry.test.mjs"],
    "constraints": ["Implements F4 (+ A4 orcaBotName) and F5 (+ A9 orphan rules) exactly; canonicalJsonBytes + writeAtomicFile; manifest <=64 KiB.", "Uses tests/bots/bots-test-helpers.mjs read-only (owned by bots-template-loading, A7).", "Registry writes assume caller holds withLock(stateRoot, 'orca-bots')."],
    "acceptance": ["Manifest round-trips with bot.orcaBotName; missing orcaBotName, unknown keys and oversize rejected.", "Discovery returns registry union scan with orphan and missing states and realpath dedupe; name resolution never returns an orphan (A9)."],
    "verification": ["npm run build && node --test tests/bots/bot-manifest.test.mjs tests/bots/bot-registry.test.mjs; record exact pass counts."]
  },
  {
    "id": "bots-change-planning",
    "title": "Implement input validation and install/update change planning with drift detection",
    "blocked_by": ["bots-template-loading", "bots-content-renderers", "bots-manifest-registry"],
    "allowed_files": ["src/bots/bot-inputs.ts", "src/bots/bot-change-plan.ts", "tests/bots/bot-change-plan.test.mjs"],
    "constraints": ["F6 value rules, F7 drift kinds, F8 steps 2-3; no writes in planning.", "Write set must never contain AGENTS.md, CLAUDE.md, bot.json or memory/** (assert).", "Prune only previous-manifest replace paths; never skills/<project>-*.", "No git subprocess; branch from .git/HEAD only.", "Install pre-existing-content check is tracked-file based, never directory based (A2/A5)."],
    "acceptance": ["Drift kinds modified, missing, markers-corrupted detected with SOUL.md#<id> paths; --force plan proceeds.", "Prune limited to tracked paths; project skills and untracked files untouched.", "Symlinked bot-home ancestor PATH_UNSAFE; missing bot.json or absent/non-string id or name VALIDATION_INVALID with nothing written (V4, each case tested); manifest present ALREADY_INSTALLED conflict.", "Install over non-placeholder SOUL.md or existing tracked replace file returns DRIFT_DETECTED modified unless force (A2).", "bot.json id mismatch yields identity-mismatch status and IDENTITY_MISMATCH update conflict unless force; orphans excluded from --all (A9)."],
    "verification": ["npm run build && node --test tests/bots/bot-change-plan.test.mjs; record exact pass counts."]
  },
  {
    "id": "bots-apply-and-operations",
    "title": "Implement apply transaction with backup/CAS/rollback and list/status/install/update operations",
    "blocked_by": ["bots-change-planning"],
    "allowed_files": ["src/bots/bot-apply-transaction.ts", "src/bots/bot-operations.ts", "tests/bots/bot-apply-transaction.test.mjs", "tests/bots/bot-operations.test.mjs"],
    "constraints": ["F8 order exactly: lock, validate, plan, backup, CAS re-hash, write (manifest last), registry upsert, rollback on error; per-file CAS immediately before each SOUL.md/MEMORY.md write (A3).", "Rollback never overwrites SOUL.md/MEMORY.md bytes this run did not write (A3); created dirs removed deepest-first if empty (A5); backup dir exclusive with numeric suffix, prunes backed up (A11).", "Test seams only via optional hooks parameter (afterBackup, beforeWrite, write); default path uses writeAtomicFile/removePath.", "Integration owner for phase 02: run all tests/bots/*.test.mjs after build."],
    "acceptance": ["Injected write failure restores every path and leaves manifest unchanged; failed install then second install succeeds (A5).", "Concurrent MEMORY.md append before write is preserved; shape change of block region or seed anchor yields CAS_CONFLICT with nothing written; foreign post-write change survives rollback with ROLLBACK_FAILED (A3).", "Pruned files restored on rollback; same-second double apply gets distinct backup dirs (A11).", "list/status payloads include orcaBotName, orcaBotId, botHome and project (A4).", "Protected files byte- and mtime-identical across install, update and --force.", "Update propagates new template version to blocks and skills while project-owned SOUL sections, skills/<project>-* and memory/* stay unchanged."],
    "verification": ["npm run build && node --test tests/bots/*.test.mjs; record exact pass/fail counts.", "npm run build exit 0 (typecheck); wc -l on each src/bots module <200 or size justified in the task report."]
  }
]
```

- [x] <!-- evcrate-task:bots-template-loading --> Implement template registry/loader with templateHash, fixture kit and loader tests
- [x] <!-- evcrate-task:bots-content-renderers --> Implement SOUL renderer, managed-block parser and memory seed-append with tests
- [x] <!-- evcrate-task:bots-manifest-registry --> Implement bot manifest schema I/O and registry with discovery tests
- [x] <!-- evcrate-task:bots-change-planning --> Implement input validation and install/update change planning with drift detection
- [x] <!-- evcrate-task:bots-apply-and-operations --> Implement apply transaction with backup/CAS/rollback and list/status/install/update operations

## Success criteria
- `node --test tests/bots/*.test.mjs` green after build; every listed scenario covered; no edits outside `src/bots/`, `tests/bots/`, `tests/fixtures/bots/`. Evidence: build pass; `node --test tests/bots/*.test.mjs` 70/70 pass. Scoped test:cli 157 pass, 1 Windows skip. Review cycles 7/10 → 8/10 → 9/10, no critical.

## Status (2026-12-14 02:35, Asia/Saigon)
- Result: DONE. User approved with noted issues. Latest merge-risk report: `plans/reports/merge-risk-261214-orca-project-bot-phase-02-3.md`.
- Library not wired to CLI yet (phase 3). Phase 3 also owns `test:bots` script.

### Deviations (accepted)
- Extra modules: `bot-drift`, `bot-inventory`, `bot-install-plan`, `bot-update-plan`, `bot-memory-write`.
- Extra test: `tests/bots/bot-update-safety.test.mjs`.
- Kit `bots/orca/project-bot/README.md` edited (outside src/tests-only criterion).
- Template authoring rule: a managed `target` path must not change file<->folder.

### Open warnings
1. `bots/orca/project-bot/README.md:81` recovery advice "delete SOUL.md" loses owner notes. Fix: rename to `SOUL.md.old` instead.
2. Identity-mismatch gives no reason when `bot.json` is corrupt (`src/bots/bot-inventory.ts:70-72`).

### Behavior notes
- `--force` never rewrites `SOUL.md` with unreadable markers.

### Suggestions for phase 3
- Unknown `templateId` shows `current`.
- Some `update --all` errors do not name the bot.
- `--template` can skip a bot with corrupt manifest and no registry entry.

### Unresolved
- Orca rename with same ID leaves status `current` with old name until `update --apply`.
- Broken `.bak-*` copy blocks `update --all` (fails closed).

## Failure / rollback
- New files only; delete them to roll back. Failing upstream task blocks `bots-change-planning`; do not stub around it.

## Security
- Path containment via `containedPath`/`assertNoSymlinkAncestors`; bounded reads; no secrets logged; project root/name written only to the user's bot home and state home.

## Risks
- Rollback correctness under partial writes → injected-failure tests per step; foreign writes to `MEMORY.md` during apply → per-file CAS + our-hash-only restore (A3); runbooks require idle bot.
- Lock not held for dry-run → dry-run is read-only by design (F8).
- Module size creep in `bot-change-plan.ts` → split install/update planners into two files if >200 LOC (same task, add path via escalation).

## Next steps
- Phase 3 wires `bot-operations.ts` into the CLI and adds `test:bots`.
