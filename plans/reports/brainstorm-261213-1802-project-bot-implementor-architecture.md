# Design: Hub-and-Spoke Project-Bot Implementor Architecture & `evcrate bots` Template Lifecycle

**Status:** approved, revision 2 (2026-12-13, owner) · **Branch:** `develop` · **Type:** brainstorm decision record (ADR)

## 1. Problem & Final Artifact

Owner built the Orca `Coordinator` bot (`bots/orca/coordinator/`, plan `261212-1033`) to run EVCrate lifecycles as role steps routed by `orchestration.json` while keeping EVCrate workflows native-only. Next goal: run one persistent Orca bot per project (e.g., `projector-A` or any custom name) to retain project practices and memory, where delegating Project A work from `Coordinator` runs `projector-A` **directly as implementor** (zero `Coordinator → projector-A → second implementor worker` double-hop), while preserving:
1. Rule-based extensibility documented in `./docs/` for standalone and future `evc-cmd-*` commands (e.g., `/evc-cmd-review-x-risk`).
2. Parallel implementation phases on Project A in isolated git worktrees.
3. Hybrid fallback to `orchestration.json` `evc-fullstack-developer` workers when quota-limited or explicitly requested.
4. A CLI install command parameterized by project ID and name, plus durable template identity so future template updates propagate safely to all existing derived bots without clobbering project customizations or memory.

**Final artifact (this brainstorm):** This approved Architecture Decision Record (`plans/reports/brainstorm-261213-1802-project-bot-implementor-architecture.md`). No code, kit, doc, or config changes executed here.

## 2. Scope, Constraints & Future Touchpoints

- **In scope (ADR):** Option 1 Hub-and-Spoke workflow; 3-pattern extensible command routing + `docs/orca-bot-architecture.md` spec; exact Orca CLI state machine; `evcrate bots` CLI (`install`, `update`, `status`, `list`); `.evcrate/bot-manifest.json` identity + 3-mode update semantics; `bots/orca/project-bot/` template blueprint & memory hygiene; acceptance & smoke gates.
- **Out of scope:** Implementing kits/CLI/docs in this command; modifying `.evcrate/source/.claude/` canonical workflows or `.evcrate/orchestration.json` schema (`scripts/orchestration-mode.cjs`); modifying Orca itself.
- **Verified hard constraints:**
  - EVCrate workflows remain **native-only** (`orchestration.json` consumed only by `Coordinator`).
  - An Orca bot runs on **one fixed agent** (`bot.json`) with CWD `~/.orca/bots/<name>/` (never the project checkout).
  - Bot-to-bot delegation uses `orca orchestration send --to bot:<name> --type handoff --chat new` + `orca orchestration reply` (no `worker-start`, `worker_done`, `worker-stop`, or `worker-release`).
  - Orca `writeBotHome` overwrites `AGENTS.md`, `CLAUDE.md`, `bot.json` → **template identity must NEVER live in `bot.json`**.
  - Orca `endBotTurnMemory` restores manually deleted `MEMORY.md` lines (`orca bot memory forget` only), caps `MEMORY.md` index load at `200` lines (`BOT_MEMORY_INDEX_LINE_CAP`), watches ≤`100` `memory/*.md` files (≤`20 KB` each), and disables turn topic ownership during overlapping turns (`besideTurn`/`alone()`).
  - Orca `admittedSkill` requires real directories and real `SKILL.md` files (no symlinks) and skips dot-prefixed directories at bot-home root.
  - Orca creates bots via UI acceptance (`orca bot create --offer` proposes a chat card and writes `bot.json.id`); CLI install targets an Orca-created bot home.
  - `docs/system-architecture.md` is at `786/800` LOC (`docs.maxLoc: 800`), requiring a dedicated architecture doc.
  - Fail-closed policy (`bots/orca/coordinator/SOUL.md`): never silently swap harness/model, never reassign an unresolved writer's files, never self-approve owner gates.
- **Future implementation touchpoints (if planned later):**
  - Docs: new `docs/orca-bot-architecture.md`, linked from `README.md` and `docs/system-architecture.md`.
  - Templates: new `bots/orca/project-bot/` kit (`template.json`, `README.md`, `SOUL.template.md`, `memory-seed.md`, `skills/evc-project-implementor/{SKILL.md, references/*}`); update `bots/orca/coordinator/` (Step 2 bot-implementor branch, bare worktrees, wrap-up memory feed, optional `templateId: "orca-coordinator"` parity).
  - CLI & packaging: `src/cli/arguments.ts`, `src/cli/dispatch.ts`, new `src/bots/` modules (manifest, renderer, managed-block updater, registry), `package.json#files` (`bots/orca/**`) + `scripts/release/runtime-closure.cjs` verification, `tests/cli/` + `tests/bots/`.

## 3. Decisions & Option Rationale

| # | Decision | Rejected Alternative & Why |
|---|---|---|
| D1 | **Option 1: Hub-and-Spoke.** `Coordinator` owns lifecycles, worktrees, run ledger, owner gates, and integration; `bot:projector-<slug>` is default Step 2 implementor (direct edits, zero nested workers). | **Option 2 (Autonomous Per-Project Bot):** breaks hybrid quota fallback (throttled project bot cannot coordinate fallback workers), double-bounces owner gates through `Coordinator`, duplicates coordination skill across N bots, and forces self-handoffs or nested implementors on parallel phases. **Option 3 (Ephemeral Workers Only):** loses Orca native per-bot `MEMORY.md` & nightly upkeep (retained as owner-approved hybrid fallback). |
| D2 | **Rule-based 3-pattern command routing** (A: Read-only eval/test → `orchestration.json` worker; B: Code-mutating impl/fix/mitigation → project bot default / hybrid fallback; C: Plan/docs/git/meta → `Coordinator` + specialist workers), permanently documented in `docs/orca-bot-architecture.md`. | Hardcoded closed command list: breaks on standalone `/evc-cmd-review-x-risk` and future `evc-cmd-*` additions. Putting inside `docs/system-architecture.md`: breaches `docs.maxLoc: 800` (already 786 LOC). |
| D3 | **Bare worktrees + `--chat new` handoff + `reply` contract** for Step 2, including parallel phases (1 bare worktree + 1 `--chat new` per phase; serialized post-integration memory wrap-up). | Single checkout edits: breaks parallel phases. `worker-start`: launches anonymous agent without project bot SOUL/memory. |
| D4 | **Fail-closed hybrid fallback** to `orchestration.json` `evc-fullstack-developer` worker only on explicit owner request or owner-approved fallback, injecting a bounded non-secret excerpt of project-bot memory into `## Context Pack`. | Silent fallback: violates Coordinator `SOUL.md` fail-closed rule and hides quota/config failures. |
| D5 | **Project→bot discovery via Coordinator `MEMORY.md` + live `orca bot list --json` + short repo tag in `SOUL.md` (A+C).** | Extending `.evcrate/orchestration.json`: blocked by strict allowlist in `scripts/orchestration-mode.cjs:239-268`, couples git-tracked repo config to local bot names (deferred, YAGNI). |
| D6 | **`evcrate bots` CLI (`list`, `status`, `install`, `update`)** following EVCrate plural-resource conventions (`--dry-run`/`--apply`, `--json`, `--project-id`, `--project-name`, `--project-root`, `--name`). | Manual copy runbook only: error-prone across N projects and cannot propagate template updates reliably. |
| D7 | **Template identity in `<bot-home>/.evcrate/bot-manifest.json`** (`templateId`, `templateVersion`, `templateHash`, `orcaBotId`, `project` params, `managedFiles` SHA-256s, `appliedMemorySeedIds`) + `<state-home>/orca-bots.json` discovery index (merged with bot-home scan). | Identity in `bot.json` (overwritten by Orca `writeBotHome`) or `MEMORY.md` (live memory managed by `endBotTurnMemory` + nightly tidy-up). |
| D8 | **3-mode template update (`replace` skills, `managed-blocks` in `SOUL.md`, `seed-append` in `MEMORY.md`)** with SHA-256 drift detection (fail closed unless `--force`) and pre-apply backup. | Overwriting full `SOUL.md` (destroys project identity/practices); leaving `SOUL.md` unupdatable (manual gate drift across N bots); symlinking skills from central repo (rejected by Orca `admittedSkill`). |

## 4. Workflow & Interface Behavior

### 4.1 3-Pattern Extensible Lifecycle Matrix (`docs/orca-bot-architecture.md`)

| Pattern | Lifecycles / Commands | `Coordinator` Inline | `bot:<project-bot>` | `orchestration.json` Workers |
|---|---|---|---|---|
| **A (Read-only eval/test)** | `evc-cmd-review-x-risk --assess-only`, `test`, `review-x-codebase`, `scout`, future audit cmds | Scope/gates, ledger | Never executes eval/test (independence); optional `--type question` context only | `evc-code-reviewer`, `evc-tester`, `evc-scout` |
| **B (Code-mutating)** | `code` Step 2, `code-x-parallel` Step 2A, `code-x-auto`, `code-x-no-test`, `cook`, `fix` edits, `evc-cmd-review-x-risk` mitigation, future coding cmds | Intake, DAG/ownership lock, bare worktrees, owner gates, sequential merge & rollback | Default implementor (`--type handoff --chat new`), fix-loop repairs, authorized mitigation edits | `evc-tester`, `evc-debugger`, `evc-code-reviewer`, `evc-project-manager`, `evc-docs-manager`, `evc-git-manager`; `evc-fullstack-developer` on hybrid override only |
| **C (Plan/docs/git/meta)** | `plan`, `brainstorm`, `docs`, `git-x-*`, `journal`, future meta cmds | Intake, validation/approval gates | Optional read-only `--type question` advisor for project invariants/gotchas | `evc-researcher`, `evc-planner`, `evc-docs-manager`, `evc-git-manager`, `evc-journal-writer` |

`docs/orca-bot-architecture.md` also documents a 4-step **"Adding a New `evc-cmd-*` Lifecycle"** procedure: (1) classify A/B/C, (2) add concise `workflow-map.md` entry citing canonical command section, (3) declare owner gates, (4) verify with dry-run + smoke test.

### 4.2 Step 2 Bot-Implementor Orca CLI State Machine
1. **Bare worktree (no `--agent`):** Record `<base-sha>` (`git -C <repo> rev-parse HEAD`) and `<repoId>` (`orca repo list --environment local --json`). For isolated or parallel phases:
   ```bash
   orca worktree create --environment local \
     --repo id:<repoId> --parent-worktree path:<repo> \
     --name <short-phase> --branch feat/<plan-slug>-<phase-id> \
     --base-branch <base-sha> --setup run --json
   ```
   Record `<wt-id>`, `<wt-path>`, `<wt-branch>` in `orca-run-ledger.md`.
2. **Handoff:** Write spec file outside `<repo>` and `memory/` (no heredocs) with mandatory `<wt-path>`, `<wt-branch>`, `<base-sha>`, `Owned paths`, `Out of scope`, `Frozen interfaces`, `Parallel mode: yes|no`, prohibitions (no bot-home/main-checkout edits, no `/evc-cmd-code`, no `worker-start`), reply contract, and verbatim `cksum`-verified `evc-fullstack-developer` body. Send without `--environment`:
   ```bash
   orca orchestration send --to bot:<bot-name> \
     --type handoff --chat new \
     --subject "<plan-slug> <phase-id>: implement" \
     --body-file <spec-file> --json
   ```
   Record `<handoff-msg-id>` and `<chat-id>` (`orca bot chats --bot <bot-name> --json`) in ledger; end turn.
3. **Wake & direct repo verification:** Treat acceptance replies as non-terminal. Project bot reports completion via `orca orchestration reply --id <handoff-msg-id> --body-file <report>` (never `--type status` or `worker_done`). `Coordinator` verifies directly in `<wt-path>`: `git status --porcelain`, `git diff --name-only <base-sha>` strictly within `Owned paths`, main checkout and bot home untouched, fresh compile/typecheck evidence present.
4. **Fix loop & mitigation:** Re-target `--chat <chat-id> --type handoff` on the same `<wt-path>`; if Orca closed `<chat-id>`, fall back to `--chat new` carrying `<wt-path>`, `<base-sha>`, diff, and findings. For mitigation (`workflow-map.md:37`), project bot sends proposed edits via `reply` / `--type question` (never `orca orchestration ask`); `Coordinator` asks owner and wakes project bot via `reply`.
5. **Integrate, rollback & cleanup:** After owner OK, record `<pre-integration-sha>`, merge one branch at a time (`git -C <repo> merge --no-ff <wt-branch>`), run post-merge checks (`git merge --abort` on conflict; `git reset --keep <pre-integration-sha>` + keep failed worktree on check failure). Clean up only clean, verified-merged worktrees:
   ```bash
   orca worktree rm --environment local --worktree "id:<repoId>::<wtPath>" --delete-branch --json
   ```
6. **Stalled-chat inspection:** Inspect via `orca bot chats --all --json`, `orca agent list/show/read`, `orca orchestration inbox`, `orca bot asks`. Steer only via `orca agent send <session> "..." --now` or escalate to owner; **never reassign `<wt-path>`/owned files while `working` or unverifiable**.

### 4.3 `evcrate bots` CLI & Template Identity / Update Contract

```text
evcrate bots list    [--template <id>] [--json]
evcrate bots status  [--name <bot-name> | --all] [--json]
evcrate bots install --template <orca-project-bot|orca-coordinator> \
                     --name <bot-name> \
                     --project-id <id> --project-name "<display-name>" \
                     --project-root <abs-path> \
                     [--bot-home <abs-path>] [--branch <ref>] [--stack "<text>"] \
                     [--template-dir <path>] [--dry-run | --apply] [--json]
evcrate bots update  [--name <bot-name> | --all] [--template <id>] \
                     [--template-dir <path>] [--force] [--dry-run | --apply] [--json]
```

- **Install (`--apply`):** Requires existing Orca-created `<bot-home>/bot.json` (fails closed otherwise); creates timestamped backup under `<state-home>/bot-backups/`; installs shared skills as real files/dirs; renders `SOUL.md` (project-owned top + `<!-- evcrate:managed:start id="..." -->` shared blocks); appends missing dated `memory-seed.md` lines to `MEMORY.md`; writes `<bot-home>/.evcrate/bot-manifest.json`; registers in `<state-home>/orca-bots.json`. Never touches `AGENTS.md`, `CLAUDE.md`, `bot.json`, or `memory/*`.
- **Manifest (`.evcrate/bot-manifest.json`):** `schemaVersion: 1`, `templateId`, `templateVersion`, `templateHash`, `installedAt`, `updatedAt`, `bot: { name, orcaBotId }`, `project: { id, name, root, defaultBranch, stack, docsPointers }`, `managedFiles` (`replace` | `managed-blocks` + SHA-256), `appliedMemorySeedIds`.
- **Update (`--all` or `--name`):** Discovers bots from `<state-home>/orca-bots.json` merged with `<home>/.orca/bots/*/.evcrate/bot-manifest.json` scan. Backs up before apply.
  - `replace` (`skills/evc-project-implementor/**`): verifies hashes; updates/adds/prunes tracked paths only (untouched: `skills/<project>-*/`); fails closed with `DRIFT_DETECTED` on local edits unless `--force`.
  - `managed-blocks` (`SOUL.md`): verifies block hashes and updates **only** marker interiors (`id="how-i-work"`, `id="never"`), preserving `# <bot-name>`, 1-sentence ≤200-char purpose, `## Project Identity`, and `## Project Practices`; fails closed on missing/corrupted markers or local drift unless `--force`.
  - `seed-append` (`MEMORY.md`): appends only `seedId`s absent from `appliedMemorySeedIds` (never re-adds lines retired via `orca bot memory forget`).

### 4.4 Reusable Project-Bot Template (`bots/orca/project-bot/`) & Memory Hygiene
- **Layout:** `template.json`, `README.md`, `SOUL.template.md`, `memory-seed.md`, `skills/evc-project-implementor/{SKILL.md (≤150 lines, name+description frontmatter only), references/{reply-and-handoff.md, verification-checklist.md, memory-protocol.md}}`.
- **Project skills:** Orca UI `skillProjects` for local Claude/Codex/Pi repo skills (`.agents/skills/`); copied `<bot-home>/skills/<project>-*/` for bot-only workflows, remote hosts, Share Bot portability, or `antigravity` bots (`BOT_AGENTS_LISTING_LINKED_SKILLS`).
- **Memory taxonomy & concurrency:** Repo `docs/`/`AGENTS.md` = canonical code docs (linked from `SOUL.md`, not duplicated); `MEMORY.md` (`<150`/200 lines) = dated 1-line decisions/preferences; 5 `memory/<topic>.md` files (`≤20 KB` each: `architecture-invariants`, `coding-practices`, `pitfalls-and-gotchas`, `test-and-build-env`, `review-lessons`). Parallel `--chat new` turns treat `MEMORY.md` and `memory/` as **read-only** and emit `## Candidate Memory Facts` (`[ADD]`/`[FORGET]`/`[TOPIC:<slug>]`); `Coordinator` triggers one serialized post-integration wrap-up turn (`alone() === true`) to apply verified updates + review lessons.

## 5. Feasibility & Stakeholder Impact

- **Feasibility:** Verified against live Orca CLI (`worktree create/rm`, `orchestration send/reply`, `bot list/chats/set`, `agent list/show/read/send`), Orca bot runtime source (`bot-home.ts`, `bot-own-skills.ts`, `bot-skill-projects.ts`, `bot-turn-end-memory.ts`, `bot-memory-lines.ts`, `bot-package.ts`), and EVCrate CLI (`src/cli/arguments.ts`, `src/cli/dispatch.ts`, `package.json`). Live 2-bot behaviors listed in §7 remain unverified until smoke-tested.
- **Stakeholders:** Owner gains persistent per-project memory and single-command template rollout/upgrades across N bots while keeping single-chat owner gates and quota control in `Coordinator`. EVCrate maintainers keep canonical workflows 100% native-only and `orchestration.json` schema untouched.

## 6. Acceptance Criteria & Validation

**ADR completeness (met now):**
- All 4 core constraints + 3 revision requirements addressed with cited CLI/source evidence; unverified live behaviors isolated.

**Future implementation gates:**
1. `docs/orca-bot-architecture.md` created (`≤800` LOC), linked from `README.md` and `docs/system-architecture.md`, documenting the 3-pattern rule, `/evc-cmd-review-x-risk`, and "Adding a New `evc-cmd-*` Lifecycle".
2. `evcrate bots install --dry-run|--apply --json` validates `bot.json`, backs up, renders `SOUL.md` (`soulDescription` ≤200 chars, valid managed markers), copies real skill files, seeds `MEMORY.md`, writes `.evcrate/bot-manifest.json`, and registers in `<state-home>/orca-bots.json`.
3. `evcrate bots update --all --apply --json` propagates skill & `SOUL.md` managed-block updates to all matching bots regardless of custom name, preserves project-owned `SOUL.md` sections, `skills/<project>-*/`, `memory/*`, and retired `MEMORY.md` lines, fails closed with `DRIFT_DETECTED` on managed drift unless `--force`, and never touches `AGENTS.md`/`CLAUDE.md`/`bot.json`.
4. `npm run build`, `npm test`, `npm run release:check`, and `npm run distribute:check` pass (including `package.json#files` runtime-closure validation).
5. Live Orca smoke suite passes: (a) bare worktree + no double-hop + CWD lock (0 edits in main checkout/bot home, 0 `worker-start`); (b) independent `evc-tester`/`evc-code-reviewer` + fix/mitigation loop + `orca worktree rm --delete-branch`; (c) 2 parallel `--chat new` phases with read-only memory + serialized wrap-up; (d) fail-closed hybrid fallback carrying bounded non-secret project memory.

## 7. Risks, Dependencies & Unresolved Questions

| Risk / Unverified Live Behavior | Mitigation |
|---|---|
| Cross-dir edit permissions when project bot (CWD = bot home) edits external `<wt-path>` | Verify in live smoke #1; document required Orca bot permission mode explicitly |
| Orca auto-closing `--chat <id>` between implement and fix cycle | Inspect via `orca bot chats --all --json`; fall back cleanly to `--chat new` with diff + findings |
| Parallel `--chat new` concurrency vs serialization on one bot | Enforce read-only memory during parallel turns (`alone()` guard) + fan-out cap (`≤4`); verify in smoke #3 |
| Bare `orca worktree create --parent-worktree path:<repo>` from Coordinator home & bot-to-bot mitigation `question`/`reply` | Verify both flows in live smoke #1–#2 before production rollout |
| HTML comment markers (`<!-- evcrate:managed:... -->`) vs `soulDescription()` | Keep markers below first non-heading paragraph; add unit test asserting `soulDescription` output ≤200 chars with zero comment artifacts |
| Bundling `bots/orca/**` in `package.json#files` | Validate against `scripts/release/runtime-closure.cjs` (`npm run release:check`) and installer tests |

**Unresolved questions (for planning / smoke phase):**
1. Should `bots/orca/coordinator/` adopt `template.json` + `templateId: "orca-coordinator"` in the same implementation plan as `bots/orca/project-bot/`, or in a follow-up phase?
2. Should `evcrate bots install` strictly require an existing Orca-created `bot.json` (recommended), or also offer a `--scaffold-only` flag for pre-seeding before Orca bot creation?
3. What Orca permission setting (`Accept edits` vs `Full access` / allowed paths) does a project bot require to edit external worktrees without blocking on interactive prompts?

## 8. Evidence

- Repo files: `README.md`, `package.json`, `docs/system-architecture.md`, `src/cli/arguments.ts`, `src/cli/dispatch.ts`, `.evcrate/source/.claude/scripts/orchestration-mode.cjs`, `.evcrate/source/.claude/commands/evc-cmd-{code,code-x-parallel,code-x-auto,code-x-no-test,fix,fix-x-hard,debug,plan,docs-x-update,test,brainstorm}.md`, `bots/orca/coordinator/{README.md,SOUL.md,skills/evc-orca-coordinator/SKILL.md,references/*}`, `plans/261212-1033-native-rollback-and-orca-coordinator-bot/{plan.md,research/researcher-01-coordinator-design.md,research/researcher-02-orca-bot-authoring.md}`, `plans/reports/brainstorm-261212-1024-orca-rollback-and-coordinator-bot-kit.md`.
- Live Orca CLI: `orca bot {list,create,set,chats} --help`, `orca bot list --json`, `orca worktree {create,rm} --help`, `orca orchestration {send,worker-start} --help`, `orca skills get orca-cli --reference bots`, `orca skills get orchestration --full`.
- Research subagents: Workflow & Orca Researcher (`7d046685-69b1-4214-8c11-c756c0940031`), Project-Bot Template Researcher (`e6e80808-2f9c-4506-9c47-f3e5753d5cd6`).
