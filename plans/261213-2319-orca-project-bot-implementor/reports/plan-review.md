# Plan review: Orca project-bot implementor + `evcrate bots` CLI

Reviewer: evc-code-reviewer (plan-only, read-only). Date 2026-12-13. Verdict: **plan sound, implementable; 0 critical, 0 high, 5 medium, 7 low.** No owner decision (Q1/Q2) reopened.

## Status / coverage
- Status: **complete** for assigned scope.
- Inspected in full: `plan.md` 1-72; phases 01-07 (1-119, 1-158, 1-138, 1-114, 1-91, 1-83, 1-121); `reports/design-brief.md` 1-158; ADR `brainstorm-261213-1802-...md` 1-148.
- Source verified: `src/cli/main.ts` 1-70, `src/cli/output.ts` 1-98, `src/cli/arguments.ts` 1-70/90-200, `src/cli/dispatch.ts` 375-445, `src/cli/types.ts` 1-40, `src/filesystem/locking.ts` 1-160, `src/filesystem/paths.ts` 1-140, `src/filesystem/atomic.ts` 30-175, `src/errors/control-plane-error.ts` 1-40, `src/context/invocation-context.ts` 140-215, `src/context/path-resolution.ts` 117-150, `src/distribution/publication.ts` 315-345, `package.json` scripts/files, `tests/cli/package-smoke.test.mjs` 30-60, `tests/cli/dispatch.test.mjs` 20-35, `scripts/release/{pack-inventory,path-policy}.cjs` (partial), `bots/orca/coordinator/README.md` 1-80.
- Live read-only: `~/.orca/bots/{coordinator,helper}` (layout, `bot.json`, `SOUL.md`, `MEMORY.md`), `orca ... --help` for `worktree create|rm`, `orchestration send|reply|inbox`, `bot list|chats|set|asks`, `orca bot list --json`.
- Exclusions: no builds/tests/git; `src/protocol/validation.ts` beyond `validateProjectId`, `scripts/release/runtime-closure.cjs` traversal body, `tests/distribution/private-release-artifacts.test.mjs` content, Orca source (not on disk) not inspected.

## Verified OK (no finding)
- Orca flags in phase 04/07 match live `--help`: `worktree create --repo/--parent-worktree/--base-branch/--branch/--setup/--environment`, `worktree rm --worktree/--delete-branch`, `send --to bot:<n> --type handoff --chat new --body-file`, `reply --id --body-file`, `bot chats --bot/--all`, `inbox`, `asks`.
- `exitCodeForResult` change is safe if `status:'error'` branch stays first: `tests/cli/dispatch.test.mjs:27` calls it with `{status:'conflict'}` (no `protocol`) and expects 4. `evcrate.ts:36` fallback error envelope unaffected.
- `withLock` (`locking.ts:122`) is sync, non-waiting; live holder -> `PUBLICATION_FAILED`; lock name `orca-bots` and `bot-backups/` do not collide with `cleanupReleases` (`publication.ts:325` only reads `release-*`).
- Packaging: release inventory derives from `npm pack` (`pack-inventory.cjs:15-30`), so `bots/orca/**` in `files` flows to release tarballs. `path-policy.cjs` has no `bots/` block.
- No new error code needed: `CAS_CONFLICT`, `PATH_UNSAFE`, `CAPABILITY_UNSUPPORTED`, `ROLLBACK_FAILED` exist (`control-plane-error.ts:8-10`).
- ADR §6 gates 1-5 each map to a phase task (gate1 ph5, gate2/3 ph2+ph3 tests, gate4 ph6, gate5 ph7 a-d). F1-F8 each have an owning task. No commit/push anywhere without owner request (plan.md:63, phase-07:10,65).
- Never-touch set (`AGENTS.md`, `CLAUDE.md`, `bot.json`, `memory/*`) asserted in planner + transaction and tested with byte+mtime (phase-02:83, phase-03:71). Live `.claude/skills`, `.agents/skills` are absolute symlinks to `skills/`; writing into real `skills/` is compatible.

## Findings

### M1 (medium, conf high): `bots-cli-arguments` cannot pass its own `npm run build` verification
- Plan: phase-03:83-86 (allowed_files = `arguments.ts`, `bots-arguments.ts`, test; verification `npm run build && node --test ...`); `main.ts` edit lives in the later task (phase-03:92).
- Source: `src/cli/main.ts:16-29` `commandLabel(): string` is an exhaustive switch with no default; `dispatch.ts:402-433` same shape in `DispatchOutcome` IIFE; `tsconfig.json` `strict: true`.
- Failure: adding `{kind:'bots'}` to `CliCommand` makes `commandLabel`/dispatch lack a return path (TS2366) -> build red -> task 1 verification cannot be met; worker must edit `main.ts`/`dispatch.ts` outside `allowed_files` (plan says escalate) or stub.
- Impact: workflow stall/rule violation, no runtime harm. Fix: move the `main.ts` `commandLabel` case + a `dispatch.ts` stub `case 'bots'` into `bots-cli-arguments` allowed_files, or merge the two CLI tasks.

### M2 (medium, conf medium-high): install silently replaces an owner-customised `SOUL.md`
- Plan: phase-02:42 (only existing `skills/evc-project-implementor/` -> conflict); design-brief F2:87 "Install writes the full rendered SOUL"; F8:149 backs up but no guard. ADR §6 gate 2/3 promise no clobbering of project customisations.
- Evidence: fresh Orca bot `SOUL.md` is a placeholder (`~/.orca/bots/helper/SOUL.md`: "Describe Helper here..."), so an existing SOUL with real content is a signal.
- Failure: owner already wrote project practices into the Orca-created bot's `SOUL.md`; `--apply` overwrites it (recoverable only by hand from `bot-backups/`). Dry-run lists an `update` op but nothing blocks it.
- Fix: install -> `conflict` (`DRIFT_DETECTED`, kind `modified`, path `SOUL.md`) when `SOUL.md` exists, has no manifest and is not Orca's placeholder (`# <n>\n\nDescribe <n> here`), unless an explicit override (add `--force` to install in F6, or documented manual merge). Add test.

### M3 (medium, conf medium): CAS window and rollback can clobber concurrent Orca writes to `MEMORY.md`/`SOUL.md`
- Plan: design-brief F8 steps 5-6 (single re-hash after backup, then write; rollback restores backed-up bytes); phase-02:38,83; phase-07:40-42 and phase-01 README have no "bot idle" precondition.
- Evidence: live `MEMORY.md` shows Orca/other-agent appended lines ("from: another agent"); ADR §2 `endBotTurnMemory` rewrites it at turn end; `orca bot list --json` exposes `paused`. `writeAtomicFile` (`atomic.ts:114`) is whole-file replace.
- Failure A: Orca appends a line between step-5 hash and the `MEMORY.md` write; seed-append output built from step-2 bytes drops it (lost update). Failure B: later step (manifest/registry) fails -> rollback restores backup `MEMORY.md`, discarding Orca lines written since backup.
- Fix: (1) re-read+re-hash `MEMORY.md`/`SOUL.md` immediately before each write and build `nextText` from that read; (2) on rollback, restore `MEMORY.md`/`SOUL.md` only if current hash equals the hash we wrote, else report `ROLLBACK_FAILED` with backup path; (3) phase 7/README: require bot idle/paused before `--apply`; (4) test with the existing `afterBackup` hook plus a `beforeWrite` hook.

### M4 (medium, conf medium): Orca display name vs `--name`/`bot:<name>` is deferred to the live phase but the schema that would fix it is frozen
- Plan: plan.md:70 (Q4 "verify in phase 7"); design-brief F4:104 (manifest `bot.{name, orcaBotId}` only); F6:132 (`--name` lowercase regex = dir basename); phase-04:25 (discovery line `bot:<bot-name>` verified against `orca bot list --json` `name`).
- Evidence: live `bot.json` `"name":"Coordinator"` vs dir `coordinator`; `orca bot list --json` returns display names; `--name` regex forbids uppercase/spaces.
- Failure: bot created as "Projector A" -> dir/`--name` `projector-a`; Coordinator MEMORY line and `send --to bot:projector-a` may not resolve, or `bot list` match fails. Found in phase 7 -> F4/F7 change reopens phases 2, 3, 5 after they are "done".
- Fix: decide now: read `bot.json.name` on install, store as additive `orcaBotName` in manifest + `list/status` payload, and make the discovery line use it (or require case-insensitive equality). Phase 7 then only confirms the address form.

### M5 (medium-low, conf medium): rolled-back install leaves directories; Q2 rule may self-block retry
- Plan: plan.md:68 + phase-02:42,74 ("existing `skills/evc-project-implementor/` without manifest -> DRIFT"); F8 rollback "delete paths that were absent" (files).
- Source: `writeAtomicFile` -> `ensureParent` (`atomic.ts:~95`) `mkdirSync(recursive)`; `removePath` removes files only here.
- Failure: install fails at manifest/registry write, rollback deletes created files but leaves `skills/evc-project-implementor/references/` and `.evcrate/`; if the Q2 check is directory-existence, retry returns `DRIFT_DETECTED` forever.
- Fix: define the check on tracked file existence/hash, and have rollback remove directories it created (record created dirs in `backup.json`). Add test "failed install then install succeeds".

### L1 (low, conf high): phase 7 uses wrong template id
- phase-07:21 `--template project-bot`; F1/F6 id is `orca-project-bot` (design-brief:41,121). CLI returns `CAPABILITY_UNSUPPORTED`. Fail-closed, but the step is meant to be run verbatim. Fix: `orca-project-bot`.

### L2 (low, conf medium): phase-02 leaf `bots-manifest-registry` depends on a helper owned by a sibling task
- phase-02:93 (`bots-test-helpers.mjs` owned by `bots-template-loading`), phase-02:111 (`bots-manifest-registry` `blocked_by: []`, tests need `makeTempHome`). Concurrent run -> missing import. Fix: add `blocked_by: ["bots-template-loading"]` or make helpers a tiny first task.

### L3 (low, conf medium): template hash/targets weak against template mistakes
- design-brief:53 hash excludes `template.json`, so changing `managed[]` (mode/target/blocks) with identical source bytes and same version is a silent no-op update. design-brief:149/phase-02:121 protect via 4-name denylist; `--template-dir` templates can set `target` to e.g. `skills/<project>-x` (replace + prune) or `.evcrate/...`.
- Fix: include canonical `managed` array in `templateHash`; validate every `target` against allowlist (`skills/<templateId-skill>/**`, `SOUL.md`, `MEMORY.md`) in loader.

### L4 (low, conf medium): orphan/backup-copy handling undefined for `status`/`update`
- design-brief:116 only says "report as orphan". Live `~/.orca/bots/` already holds `coordinator.bak-*` copies (README runbook creates them); phase-07:40 will create `<bot>.bak-*` containing a manifest whose `bot.name` != basename. `update --all`/`--name` behaviour on orphans (skip? error? ambiguous name) is unspecified. Fix: orphans excluded from `update --all`; `--name` resolves only non-orphan; also treat `bot.json.id != manifest.orcaBotId` as `drifted` in status.

### L5 (low, conf medium): discovery check by SOUL tag is not reachable from `orca bot list`; payload lacks project id
- phase-04:25 verifies `evcrate-project:<id>` in the bot's `SOUL.md`; live `bot list --json` only gives first-paragraph `specialty` (truncated) not the tag in "Project Identity"; F7 status payload (phase-02:45) has no `project.id`. Coordinator must guess the home path. Fix: include `project:{id,root}` and `botHome` in `status`/`list` payload, and point Coordinator at `evcrate bots status --all --json` (or state the path rule).

### L6 (low, conf medium): backup completeness / crash recovery
- design-brief:149 step 4 says "every path in the write set"; deletes (prune) must be explicitly included, otherwise a pruned tracked file is unrecoverable on rollback. Backup dir name uses second resolution (`<name>-<YYYYMMDDTHHMMSSZ>`): `install` then `update --force` with a fixed test clock, or two applies in one second, collide - use exclusive create/suffix. Hard kill mid-apply leaves no journal; recovery is manual (phase-01 README "uninstall") - add a one-line manual restore recipe using `backup.json`.

### L7 (low, conf medium): phase 6/7 verification gaps
- phase-07:22-26,75: acceptance lacks (i) Orca actually admitting the skill (fresh bot may have no `skills/` or `.claude/skills` link; `helper` has none), (ii) seed lines surviving a bot turn (Orca "restores deleted lines" logic), (iii) hashing `memory/*` as well as `MEMORY.md` in smoke (c). phase-07 failure path reopens tasks but never reruns phase 6 gates; `record-orca-permission-mode` edits docs/README after gates. phase-06:24 diffs against `main` while design-brief:3 says branch from `develop` - if `develop` != `main`, forbidden-path check (`.evcrate/source/.claude/**`) may false-fail.

## Checks performed vs not performed
- Performed: plan/ADR/brief cross-read; allowed_files vs steps for all 23 tasks (only M1, L2 gaps; `bot-change-plan.ts` split relies on escalation, phase-02:155); dependency DAG order; CLI exhaustiveness/exit-code reasoning against source; lock/atomic/path primitives behaviour; packaging path; Orca CLI flags live `--help`; live bot-home layout; commit/push gating.
- Not performed (by constraint): build, tests, packaging dry-run, git history/merge-base, any Orca mutation, live concurrency reproduction. M3 and M5 are reasoned from source and live files, not reproduced.

## Unresolved questions
1. Does Orca's `endBotTurnMemory` strip or rewrite externally inserted `MEMORY.md` seed lines? (affects M3, L7)
2. Which Orca-side name does `send --to bot:<name>` accept: display name, dir basename, or either, case-insensitively? (M4)
3. Does Orca recreate `.claude/skills`/`.agents/skills` links for a bot that had no `skills/` at creation? (L7)
4. Is `develop` identical to `main` at `19924b82`? (phase-06 diff base)
5. Should install on a customised `SOUL.md` get its own override flag (M2), or must the owner clear it manually?
