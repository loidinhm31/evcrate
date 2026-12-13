# Design brief: Orca project-bot implementor + `evcrate bots` CLI

Coordinator synthesis for planning. Design authority: [ADR rev 2](../../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) (D1–D8). This brief adds codebase evidence, owner decisions from planning, and frozen interfaces. Branch: `feat/orca-project-bot-implementor` (from `develop` @ `19924b82`).

## Owner decisions (planning, 2026-12-13)

- **Q1 (ADR open Q1):** Coordinator template parity → **follow-up plan**. This plan ships only `orca-project-bot`. CLI is template-generic, but `--template orca-coordinator` returns `CAPABILITY_UNSUPPORTED` (detail: "template not bundled"). Coordinator kit receives only Step 2 bot-implementor / bare worktree / hybrid fallback / wrap-up edits.
- **Q2 (ADR open Q2):** `install` strictly requires an Orca-created `<bot-home>/bot.json` with string `id`. No `--scaffold-only`.
- ADR open Q3 (Orca permission mode for cross-dir edits) stays a live-smoke discovery item (phase 7), documented after smoke.

## Codebase evidence (file:line)

- CLI parser: `src/cli/arguments.ts` — closed `CliCommand` union (`:11-19`), `VALUE_OPTIONS` allowlist (`:57-61`), `--dry-run`/`--apply` mutually exclusive (`:146-152`), positional routing `commandFromPositionals` (`:94-125`). Existing reused options: `--home`, `--state-home`, `--project-id` (validated by `validateProjectId`, `src/protocol/validation.ts:100`), `--project-root`, `--json`.
- Dispatch: `src/cli/dispatch.ts:383-433` switch on `command.kind`; post-hooks only for `evcrate-resource-control` results (`:436`), so a non-resource result bypasses them safely.
- Labels: `src/cli/main.ts:17-29` `commandLabel` switch must cover new kind (TS exhaustiveness).
- Output: `src/cli/output.ts:8-17` — `CliResult = ResourceResult | CliErrorResult`; `evcrate-cli` protocol only has `status:'error'`; `exitCodeForResult` (`:92-98`) assumes `evcrate-cli` ⇒ error; `status:'conflict'` ⇒ exit 4 for resource results.
- Errors: `src/errors/control-plane-error.ts:5-9` closed code set, asserted by `tests/protocol/contracts.test.mjs`. **No new code**; `DRIFT_DETECTED` is a result payload code (see below).
- Resource protocol: `src/protocol/resource-control.ts:12-18` `RESOURCE_OPERATIONS` closed. **Bots stay outside the resource-control/request-file protocol** (YAGNI; avoids protocol contract churn).
- Context: `src/context/invocation-context.ts:160-210` gives `homeRoot`, `stateRoot` (`resolveStateRoot`, `src/context/path-resolution.ts:117-129`), `packageRoot`, `projectRoot`, `projectId`.
- Filesystem primitives to reuse (no new ones): `withLock(stateRoot, name, cb)` `src/filesystem/locking.ts:122`; `writeAtomicFile` `src/filesystem/atomic.ts:114`; `removePath` `:48`; `hashBytes`/`hashFile`/`readBoundedFile`/`canonicalJsonBytes` `src/filesystem/hashing.ts`; `assertNoSymlinkAncestors`, `containedPath`, `assertRegularFile`, `assertRealDirectory`, `isContained` `src/filesystem/paths.ts`.
- Packaging: `package.json#files` (`:79-108`) has no `bots/**`; prior plan 261212 D7 said "kit not in npm files" — **superseded by ADR D6** for `bots/orca/**`. `tests/cli/package-smoke.test.mjs:38-50` asserts pack contents (add `bots/orca/project-bot/template.json` expectation). `scripts/release/path-policy.cjs` has no root allowlist blocking `bots/`. `npm run release:check` = JS runtime closure only (`scripts/release/runtime-closure.cjs:193`).
- Test scripts: `package.json` `test` chain; add `test:bots` (`node --test tests/bots/*.test.mjs`) into `test`.
- Docs: `docs/system-architecture.md` 786 LOC (cap 800) → only a ≤3-line link. `README.md` has CLI sections.
- Live Orca (read-only check 2026-12-13): `~/.orca/bots/coordinator/` holds `bot.json` (`{id,name,agent,avatar…,members}`), `SOUL.md`, `MEMORY.md` (header "One line per fact, **newest first**"), `memory/`, `skills/<real dirs>`, `.claude/skills` and `.agents/skills` → symlinks to `skills/`. Dir name `coordinator` vs display name `Coordinator`. `orca bot list --json` → `result.bots[].{id,name,agent}`.
- Coordinator kit: `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md` (84 LOC, 12 steps; Step 6 launch via `worker-start`), `references/workflow-map.md` (113 LOC; mitigation uses `orca orchestration ask` — project-bot path uses `reply`/`--type question` per ADR §4.2 step 4), `README.md` manual install runbook.

## Frozen interfaces

### F1 Template kit layout + `template.json` (schemaVersion 1)

```
bots/orca/project-bot/
  template.json  README.md  SOUL.template.md  memory-seed.md
  skills/evc-project-implementor/SKILL.md
  skills/evc-project-implementor/references/{reply-and-handoff.md,verification-checklist.md,memory-protocol.md}
```

```json
{
  "schemaVersion": 1,
  "templateId": "orca-project-bot",
  "templateVersion": "1.0.0",
  "managed": [
    { "mode": "replace", "source": "skills/evc-project-implementor", "target": "skills/evc-project-implementor" },
    { "mode": "managed-blocks", "source": "SOUL.template.md", "target": "SOUL.md", "blocks": ["how-i-work", "never"] },
    { "mode": "seed-append", "source": "memory-seed.md", "target": "MEMORY.md" }
  ]
}
```

- Exact keys; unknown keys → `VALIDATION_INVALID`. `templateVersion` semver `MAJOR.MINOR.PATCH`. `templateId` `^[a-z0-9][a-z0-9-]{0,63}$`.
- Built-in template registry (code constant): `orca-project-bot` → `<packageRoot>/bots/orca/project-bot`. `--template-dir <path>` overrides the directory (dev/testing); its `template.json.templateId` must equal `--template` (or the manifest's id on update).
- `templateHash` = `sha256` of canonical JSON array of `[relativePosixPath, sha256(bytes)]` for every file under `managed[].source`, sorted with `compareCanonicalPaths`. `README.md` and `template.json` excluded.
- Template loader rejects symlinks, dot-prefixed entries, non-regular files, files > 256 KiB, > 64 files.

### F2 `SOUL.template.md` rendering

Placeholders `{{bot.name}}`, `{{project.id}}`, `{{project.name}}`, `{{project.root}}`, `{{project.defaultBranch}}`, `{{project.stack}}`. Exact text, no expressions. Leftover `{{` after render → `VALIDATION_INVALID`. Values: single line, no `<!--`/`-->`/`{{`/`}}`, control chars rejected; `--project-name` ≤ 60 chars, `--stack` ≤ 120 chars.

Required structure (order fixed):
```
# {{bot.name}}

I implement {{project.name}} changes in worktrees the Coordinator assigns and keep this project's practices and memory.

## Project Identity
- Project: {{project.name}} (`{{project.id}}`) · tag `evcrate-project:{{project.id}}`
- Repo: `{{project.root}}` · default branch `{{project.defaultBranch}}`
- Stack: {{project.stack}}
- Canonical docs: `{{project.root}}/docs/`, `{{project.root}}/AGENTS.md` (read, never copy)

## Project Practices
- (owner adds project-specific practices here)

<!-- evcrate:managed:start id="how-i-work" -->
## How I work
...
<!-- evcrate:managed:end id="how-i-work" -->

<!-- evcrate:managed:start id="never" -->
## Never
...
<!-- evcrate:managed:end id="never" -->
```
- Purpose sentence (first non-heading paragraph) rendered ≤ 200 chars and contains no `<!--`. Test helper re-implements "first non-heading, non-empty paragraph" and asserts it.
- Marker grammar: start/end lines must match exactly `<!-- evcrate:managed:start id="<id>" -->` / `<!-- evcrate:managed:end id="<id>" -->` on their own line; each declared id exactly once, properly ordered, non-nested; undeclared ids → corrupted.
- **Install** writes the full rendered SOUL. **Update** replaces only marker interiors; bytes outside markers untouched byte-for-byte.
- Block hash = sha256 of interior bytes (between the start-line newline and the end-line start).

### F3 `memory-seed.md` + seed-append

Lines: `- [seed:<seed-id>] <text>` (seed-id `^[a-z0-9][a-z0-9-]{0,63}$`, unique; text single line, placeholders allowed). Other lines ignored (header prose). Apply: for each seed id not in `appliedMemorySeedIds`, render `- <YYYY-MM-DD> <text>` (local date from injected clock) and **insert after the header block, before the first existing `- ` line** (MEMORY.md is newest-first); if none, append. If `MEMORY.md` missing, create with Orca-style header `# Memory\n\nOne line per fact, newest first. Longer notes go in memory/<topic>.md.\n`. Skip a seed whose rendered text (sans date) already appears in a line → record id as applied, no write. Never delete/rewrite existing lines. Projected MEMORY.md line count > 200 (`BOT_MEMORY_INDEX_LINE_CAP`) → fail `VALIDATION_INVALID` (detail) before write.

### F4 Manifest `<bot-home>/.evcrate/bot-manifest.json` (schemaVersion 1)

```json
{
  "schemaVersion": 1,
  "templateId": "orca-project-bot",
  "templateVersion": "1.0.0",
  "templateHash": "sha256:<hex>",
  "installedAt": "<ISO-8601>", "updatedAt": "<ISO-8601>",
  "bot": { "name": "projector-a", "orcaBotId": "<bot.json id>" },
  "project": { "id": "...", "name": "...", "root": "/abs", "defaultBranch": "main", "stack": "...", "docsPointers": ["docs/", "AGENTS.md"] },
  "managedFiles": {
    "skills/evc-project-implementor/SKILL.md": { "mode": "replace", "sha256": "<hex>" },
    "SOUL.md": { "mode": "managed-blocks", "blocks": { "how-i-work": "<hex>", "never": "<hex>" } }
  },
  "appliedMemorySeedIds": ["..."]
}
```
Exact keys; written with `canonicalJsonBytes` + `writeAtomicFile`; ≤ 64 KiB. Dot dir is skipped by Orca skill admission. Project root/name are user data written only to the user's own bot home and state home (no secrets; never logged elsewhere).

### F5 Registry `<state-home>/orca-bots.json`

`{ "schemaVersion": 1, "bots": [ { "name", "botHome", "templateId" } ] }` sorted by name; atomic write under `withLock(stateRoot, 'orca-bots', …)`. Discovery = registry ∪ scan `<home>/.orca/bots/*/.evcrate/bot-manifest.json` (skip `*.bak-*` dirs? — no: skip any dir whose manifest `bot.name` ≠ dir basename, report as `orphan`), dedupe by realpath of botHome; registry entry with missing manifest → `status: missing`.

### F6 CLI grammar + parse rules

```
evcrate bots list    [--template <id>] [--json]
evcrate bots status  (--name <n> | --all) [--json]
evcrate bots install --template <id> --name <n> --project-id <id> --project-name <text> --project-root <abs>
                     [--bot-home <abs>] [--branch <ref>] [--stack <text>] [--template-dir <path>]
                     (--dry-run | --apply) [--json]
evcrate bots update  (--name <n> | --all) [--template <id>] [--template-dir <path>] [--force]
                     (--dry-run | --apply) [--json]
```
- New `CliCommand`: `{ kind: 'bots'; action: 'list' | 'status' | 'install' | 'update' }`.
- New VALUE options: `--template`, `--name`, `--project-name`, `--bot-home`, `--branch`, `--stack`, `--template-dir`. New flags: `--all`, `--force`. All rejected (`USAGE_INVALID`) on non-`bots` commands and on bots actions that do not accept them.
- install/update require exactly one of `--dry-run`/`--apply`; list/status reject both.
- `--name`: `^[a-z0-9][a-z0-9-]{0,62}$`, equals bot-home basename. Default bot-home `<homeRoot>/.orca/bots/<name>`; explicit `--bot-home` must be absolute, real dir, no symlink ancestors.
- `--project-root` must be passed explicitly for install (context default=cwd is not accepted), absolute, real dir containing `.git` (file or dir).
- `--branch` default: read `<project-root>/.git/HEAD` `ref: refs/heads/<b>` → `<b>`; detached/worktree `.git` file/unreadable → `VALIDATION_INVALID` with detail "pass --branch". No git subprocess.

### F7 Result envelope (non-resource)

```ts
interface CliBotsResult { protocol: 'evcrate-cli'; protocolVersion: 1; requestId: string; command: `bots ${action}`;
  status: 'ok' | 'preview' | 'applied' | 'conflict'; payload: JsonValue }
```
- `CliResult = ResourceResult | CliErrorResult | CliBotsResult`. `exitCodeForResult`: evcrate-cli + `status:'error'` → category code; `ok|preview|applied` → 0; `conflict` → 4. Text render: `status` + one summary line per bot.
- Drift: `status:'conflict'`, `payload.code:'DRIFT_DETECTED'`, `payload.drift:[{bot, path, kind:'modified'|'missing'|'markers-corrupted'}]`, nothing written. Same for install when a manifest already exists (`payload.code:'ALREADY_INSTALLED'` → use update).
- Concurrent change detected between plan and write (MEMORY.md/SOUL.md hash re-check) → `CAS_CONFLICT` error, rollback from backup.
- Payload per bot: `{ name, botHome, templateId, fromVersion, toVersion, actions:[{path, op:'create'|'update'|'delete'|'append-seed'|'unchanged'}], backup }` (backup path only for apply).

### F8 Apply transaction (install/update `--apply`)

1. `withLock(stateRoot, 'orca-bots')`. 2. Validate inputs, load template, read bot home (bot.json `id` required; `AGENTS.md`, `CLAUDE.md`, `bot.json`, `memory/` never in write set — assert). 3. Compute full plan in memory (+ drift check unless `--force`). 4. Backup every path in the write set that exists to `<stateRoot>/bot-backups/<name>-<YYYYMMDDTHHMMSSZ>/` preserving relative paths (+ `backup.json` listing paths, pre-hashes, absent paths). 5. Re-hash SOUL.md/MEMORY.md/manifest vs step 2 → mismatch `CAS_CONFLICT`. 6. Write files via `writeAtomicFile`; delete pruned tracked files via `removePath` (only paths listed in previous manifest `replace` entries, never `skills/<project>-*`). Manifest written last. 7. Registry upsert. On any error in 6–7: restore backed-up paths, delete paths that were absent, rethrow (`ROLLBACK_FAILED` if restore fails, with backup path in detail). `--force` overwrites drifted managed content (still backed up). Dry-run performs 1–3 only (lock read-only not required) and returns `preview`.

## Phase order (proposed)

1. Template kit `bots/orca/project-bot/` (F1–F3 content). 2. `src/bots/` library + `tests/bots/` (F1–F5, F8). 3. CLI wiring + output + packaging (F6–F7). 4. Coordinator kit edits. 5. Docs (`docs/orca-bot-architecture.md` + links, README CLI section, codebase-summary, changelog). 6. Full verification gates. 7. Owner-gated live install + Orca smoke (a–d) on scratch branch.
Phases 1, 2 and 4 have disjoint files: 1 ∥ 4; 2 may start after F1–F3 (frozen here) using a test fixture template under `tests/fixtures/bots/`; final integration test against the real kit in phase 3.

## Non-goals

Coordinator template adoption (follow-up plan); `--scaffold-only`; editing `.evcrate/source/.claude/**`, `orchestration.json` schema or `scripts/orchestration-mode.cjs`; Orca changes; resource-control/request-file support for bots; Windows-specific bot-home paths beyond `homeRoot` join; version bump/release; publish.

## Amendments after plan review (2026-12-13, all 12 findings accepted — [plan-review](./plan-review.md))

Supersede conflicting text above.

- **A1 (M1):** `bots-cli-arguments` also owns `src/cli/main.ts` (`commandLabel` case `bots`) and a `src/cli/dispatch.ts` stub `case 'bots'` that throws `CAPABILITY_UNSUPPORTED` until `bots-cli-dispatch-output` replaces it. Build stays green per task.
- **A2 (M2, F6):** `install` accepts `--force`. Without a manifest, install returns `conflict`/`DRIFT_DETECTED` (kind `modified`) when (a) `SOUL.md` exists and is not Orca's placeholder (exact two-paragraph form `# <title>\n\nDescribe <title> here: …`, trailing whitespace tolerant), or (b) any **tracked target file** of a `replace` entry already exists. `--force` overrides (backup still taken). Resolves planner open question 2.
- **A3 (M3, F8):** Per-file CAS: immediately before writing `SOUL.md`/`MEMORY.md`, re-read and re-hash; build the new text from **that** read (seed insert / block replace) and fail `CAS_CONFLICT` only if the managed-block region or seed-insert anchor changed shape. Rollback restores `SOUL.md`/`MEMORY.md` only if current hash equals the hash this run wrote; otherwise leave the file, report `ROLLBACK_FAILED` with backup path in detail. Docs/README/phase 7: run `--apply` only while the bot is idle (no running chat turn; pause the bot in Orca when possible). Tests use injectable `afterBackup` and `beforeWrite` hooks.
- **A4 (M4, F4/F7):** Manifest `bot` gains `orcaBotName` (verbatim `bot.json.name`): `bot: { name, orcaBotId, orcaBotName }`. `list`/`status` payload per bot includes `orcaBotName`, `orcaBotId`, `botHome`, `project:{id,name,root}`. Coordinator discovery/handoff uses `bot:<orcaBotName>` as resolved in `orca bot list --json`; phase 7 only confirms the address form (display name vs dir name).
- **A5 (M5, F8):** `backup.json` records created directories; rollback removes files it created, then created directories deepest-first if empty. Existence checks are on tracked files, never directories. Test: injected failure during install → rollback → second install succeeds.
- **A6 (L1):** Template id is `orca-project-bot` everywhere (phase 7 commands).
- **A7 (L2):** `bots-manifest-registry` and `bots-content-renderers` are `blocked_by: ["bots-template-loading"]` (shared `tests/bots/bots-test-helpers.mjs`).
- **A8 (L3, F1):** `templateHash` input = canonical JSON `{ managed: <template.json managed array>, files: [[path, sha256]…] }`. Loader validates every `managed[].target` against an allowlist: `SOUL.md`, `MEMORY.md`, or `skills/<name>` where `<name>` is the source skill dir basename and does not match `^\.`; targets under `.evcrate/`, `memory/`, `AGENTS.md`, `CLAUDE.md`, `bot.json` rejected.
- **A9 (L4, F5):** Orphans (manifest `bot.name` ≠ dir basename, e.g. `<bot>.bak-*` copies) are listed with `state:'orphan'`, excluded from `update --all`, and never resolved by `--name`. `bot.json.id` ≠ manifest `orcaBotId` → `status` reports `identity-mismatch`; `update` fails closed (`conflict`, `payload.code:'IDENTITY_MISMATCH'`) unless `--force`.
- **A10 (L5):** Coordinator resolves project→bot via `evcrate bots status --all --json` (`project.id` → `orcaBotName`) plus its `MEMORY.md` line; the SOUL tag is a human-readable cross-check, not the lookup.
- **A11 (L6, F8):** Backup set includes files to be pruned. Backup dir created exclusively (`mkdirSync` without `recursive` on the leaf); on `EEXIST` append `-2`, `-3`, … Phase 1 README and docs give a manual restore recipe from `backup.json`.
- **A12 (L7):** Phase 7 acceptance adds: Orca admits `evc-project-implementor` (listed by the bot; `.claude/skills`/`.agents/skills` links resolve — if absent, owner restarts the bot and records it); seed lines still present after one bot turn; smoke (c) hashes `MEMORY.md` **and** `memory/*` before/after parallel turns. If phase 7 reopens code tasks, phase 6 gates re-run. After `record-orca-permission-mode` (docs-only), re-run the docs LOC check and `git diff --check`. Phase 6 diff base = `develop` (`19924b82`; `main` is `7292b6e5`, different).

## Validation decisions (2026-12-14, mode=prompt)

- **V1:** Project bot makes a local commit on `<wt-branch>` after verification; never push/merge/PR. Coordinator reviews the commit and owns merge/PR.
- **V2:** Phase 7 smoke target = a **separate throwaway git repo** created only for smoke (tiny project with a runnable test command), outside this repository; removed after smoke. No scratch worktree/branch of evcrate.
- **V3:** Archive is already 799/800 lines. Phase 5: (1) condense the oldest entries in `docs/project-changelog-archive.md` (merge per-release bullet lists into one-line summaries; keep version, date and key change; no release removed entirely) to free room; (2) move the oldest `docs/project-changelog.md` entries verbatim into the archive so both files are ≤800 lines after (3) adding a short entry for this feature. Owner accepts loss of historical detail in condensed entries.
- **V4:** `bot.json` without string `name` (or `id`) → install `VALIDATION_INVALID` (fail closed). Confirms planner Q6.
