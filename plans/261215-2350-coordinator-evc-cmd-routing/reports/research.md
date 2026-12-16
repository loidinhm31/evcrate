# Research Report: Cross-Harness `evc-cmd-*` Passing & Routing for Orca Coordinator and Project Bots

**Date:** 2026-12-15 (Asia/Saigon)
**Branch:** `feat/orca-project-bot-implementor` (HEAD `45e48d4ca` + uncommitted edits in `bots/orca/**` and `docs/**`)
**Scope:** Read-only inspection of Coordinator kit (`bots/orca/coordinator/**`), Project-bot kit (`bots/orca/project-bot/**`), EVCrate 7-target projections (`src/distribution/`, `.evcrate/targets/*/manifest.json`, `.evcrate/source/`), `evcrate bots` template engine (`src/bots/`), all 70 canonical `evc-cmd-*` commands, and live host installations (`$HOME`, `~/.orca/bots/*`).

**Revised:** 2026-12-16, after owner validation. Rows below match the decisions in [plan.md](../plan.md#validation-summary).

---

> Evidence for the plan. Where this report differs from a phase file, the phase file wins.

## 1. Executive Findings

1. **Mixed harnesses are already live in production on this host.** `orca bot list --environment local --json` shows `Coordinator` runs on `antigravity`, while project bots span `claude` (`EigenAir`) and `antigravity` (`EigenAirUI`, `JasperTool`, `SmokeTest`), plus `Helper` (`claude`). Any assumption that Coordinator and target bots share `~/.claude/` is already broken in practice.
2. **Coordinator currently hardcodes `~/.claude/` in two critical steps:**
   - `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:18` runs `node ~/.claude/scripts/orchestration-mode.cjs`.
   - `SKILL.md:32` and `references/task-spec-template.md:39` read `src=~/.claude/agents/<role>.md` for EVERY worker and project bot, injecting `.claude/skills/*` and `./.claude/workflows/development-rules.md` into `antigravity`, `omp`, `codex`, and `pi` targets.
3. **Double-read & fidelity risk is substantial:** Canonical `evc-cmd-*` files total `253,244 B` (`4,198` lines) across 70 commands, with core lifecycles at `8–21 KB` each (`evc-cmd-take.md` `21,048 B`, `evc-cmd-plan.md` `17,684 B`, `evc-cmd-code-x-auto.md` `12,457 B`, `evc-cmd-code.md` `12,455 B`, `evc-cmd-brainstorm.md` `11,969 B`, `evc-cmd-code-x-no-test.md` `9,712 B`, `evc-cmd-cook.md` `8,849 B`, `evc-cmd-review-x-risk.md` `8,100 B`). Having Coordinator read and summarize these (especially on lower-rank models) wastes tokens AND degrades fidelity; having Coordinator read AND embed them causes double-reads across harnesses.
4. **All 7 EVCrate targets publish complete `70/70` `evc-cmd-*` projections and byte-identical `orchestration-mode.cjs` (`cksum 3287143132`, `13,723 B`) on this host.** Each projection rewrites tool names, command prefixes, skill names, and workflow paths to match that harness natively (verified via `diff` on `evc-cmd-brainstorm` and `evc-fullstack-developer`).
5. **`harness-invocation.md` has three verified accuracy gaps:**
   - Lists OMP command file as `~/.omp/agent/commands/evc-cmd-code/index.ts` (`266 B` TS wrapper) instead of actual prompt markdown `~/.omp/agent/evcrate/commands/evc-cmd-code.md` (`13,037 B`).
   - Omits `copilot` (`~/.copilot/skills/evc-cmd-<name>/SKILL.md`, `~/.copilot/agents/<role>.agent.md`, `~/.copilot/evcrate/scripts/orchestration-mode.cjs`) from the command/actor table (only present in the owner question tool table).
   - Omits project-scope paths, `orchestration-mode.cjs` paths, and `~` expansion rules (harnesses like Antigravity require absolute paths for `read_file`).
6. **Project-bot kit (`bots/orca/project-bot/`) conflicts with cross-lifecycle `evc-cmd-*` passing and Pattern C delegation:**
   - `SOUL.template.md:30` states `I never run /evc-cmd-code...` without distinguishing forbidden outer orchestrators from Coordinator-scoped `## Command Reference` reads.
   - `project-bot-implementor.md:62,101` hardcodes `# evc-fullstack-developer:` and appends `evc-fullstack-developer.md` even for Pattern C (`brainstorm`) turns, and line 143 re-embeds the full actor body on every same-chat follow-up (`--chat <chat-id>`).
   - `evc-project-implementor/SKILL.md:32,82` requires an embedded actor body on every handoff (including same-chat follow-ups) and has no turn handler for `## Command Reference` or Pattern C report-only handoffs.
7. **Upgrade compatibility hazard identified:** `tests/bots/bots-kit-integration.test.mjs:89` hardcodes `editText(join(copy, 'template.json'), '"1.0.0"', '"1.1.0"')`, which throws if `bots/orca/project-bot/template.json` bumps to `1.1.0` without updating the test. Live bot `jaspertools` was drifted on 2026-12-15; the owner repaired it and it matched its manifest on 2026-12-16.

---

## 2. Live Host & Bot Inventory

Verified via `orca bot list --environment local --json`, `node dist/cli/evcrate.js bots status --all --json`, and `~/.orca/bots/*/bot.json`:

| Bot folder | `bot.json` `name` | `bot.json` `agent` | `evcrate bots status` | Notes |
|---|---|---|---|---|
| `~/.orca/bots/coordinator` | `Coordinator` | `antigravity` | unmanaged (coordinator kit) | Uses `evc-orca-coordinator`; `.claude/skills` and `.agents/skills` symlink to `skills/` |
| `~/.orca/bots/eigenair` | `EigenAir` | `claude` | `current` (`1.0.0`) | Project `/home/loidinh/WS/eigen-air` (has `.claude/`) |
| `~/.orca/bots/eigenairui` | `EigenAirUI` | `antigravity` | `current` (`1.0.0`) | Project `/home/loidinh/WS/eigen-air/eigen-air-ui` (no local harness dirs) |
| `~/.orca/bots/jaspertools` | `JasperTool` | `antigravity` | files match manifest (`1.0.0`) | Repaired by the owner 2026-12-16. Project `jasper-tools` at `/home/loidinh/WS/jasper-tool`, `orcaBotName` `JasperTool`. Checked by hash; `bots status` not rerun |
| `~/.orca/bots/smoketest` | `SmokeTest` | `antigravity` | `current` (`1.0.0`) | Phase 7 smoke bot. Its project root `/home/loidinh/WS/evc-project-bot-smoke` no longer exists (2026-12-16) |
| `~/.orca/bots/helper` | `Helper` | `claude` | unmanaged | General bot |

### Bot Runtime Path Visibility (Verified)
- **Orca bot home symlinks:** Every bot home contains `.agents/skills -> <botHome>/skills` and `.claude/skills -> <botHome>/skills`, exposing bot-local abilities (`evc-orca-coordinator`, `evc-project-implementor`, `skills/<project>-*`).
- **`antigravity` bots/workers:** Natively load HOME skills from `~/.gemini/config/skills/evc-cmd-*/SKILL.md` (verified directly in this Orca Antigravity worker's `<skills>` catalog: all 70 `evc-cmd-*` skills present) and can read absolute paths via `read_file` (note: `read_file` requires absolute paths, not unexpanded `~`).
- **`claude` bots/workers:** Natively load `~/.claude/commands/evc-cmd-*.md`, `~/.claude/skills/*/SKILL.md`, and `~/.claude/agents/*.md`.
- **`codex` workers:** Native skill loader loads `~/.agents/skills/evc-cmd-*/SKILL.md` (`$evc-cmd-<name>`). Orca runs Codex without a sandbox (28 of 28 recorded turns in 10 sessions: `danger-full-access` / `never`), so the resolved path is readable.
- **`omp`, `pi`, `copilot` workers:** All have `70/70` `evc-cmd-*` files installed under `$HOME` (verified on disk; not live-tested in Orca bot role).

---

## 3. Verified 7-Target Cross-Harness Path Matrix

Derived from `.evcrate/targets/*/manifest.json`, `.evcrate/source/` generated projections, and live `$HOME` inspection (`70/70` commands present per target; `orchestration-mode.cjs` verified identical `cksum 3287143132`, `13,723 B` on all 7 targets).

| Target (`--agent` / `bot.json` `agent`) | Scope | `evc-cmd-<name>` prompt file | Actor file (`<role>` = `evc-*`) | Selector (`orchestration-mode.cjs`) | Native invocation form |
|---|---|---|---|---|---|
| `claude` | HOME | `~/.claude/commands/evc-cmd-<name>.md` | `~/.claude/agents/<role>.md` | `~/.claude/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| `claude` | Project | `<root>/.claude/commands/evc-cmd-<name>.md` | `<root>/.claude/agents/<role>.md` | `<root>/.claude/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| `antigravity` (alias `agy`) | HOME | `~/.gemini/config/skills/evc-cmd-<name>/SKILL.md` | `~/.gemini/config/agents/<role>.md` | `~/.gemini/config/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` (`/evc-cmd-<name>`) |
| `antigravity` (alias `agy`) | Project | `<root>/.antigravity/skills/evc-cmd-<name>/SKILL.md` | `<root>/.antigravity/agents/<role>.md` | `<root>/.antigravity/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` (`/evc-cmd-<name>`) |
| `codex` | HOME | `~/.agents/skills/evc-cmd-<name>/SKILL.md` | `~/.codex/agents/<role>.toml` (`developer_instructions`) | `~/.codex/scripts/orchestration-mode.cjs` | `$evc-cmd-<name>` (skill) |
| `codex` | Project | `<root>/.agents/skills/evc-cmd-<name>/SKILL.md` | `<root>/.codex/agents/<role>.toml` (`developer_instructions`) | `<root>/.codex/scripts/orchestration-mode.cjs` | `$evc-cmd-<name>` (skill) |
| `omp` | HOME | `~/.omp/agent/evcrate/commands/evc-cmd-<name>.md` | `~/.omp/agent/agents/<role>.md` | `~/.omp/agent/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` (via `commands/evc-cmd-<name>/index.ts`) |
| `omp` | Project | `<root>/.omp/evcrate/commands/evc-cmd-<name>.md` | `<root>/.omp/agents/<role>.md` | `<root>/.omp/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` (via `commands/evc-cmd-<name>/index.ts`) |
| `pi` | HOME | `~/.pi/agent/evcrate/commands/evc-cmd-<name>.md` | `~/.pi/agent/agents/<role>.md` | `~/.pi/agent/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` (via extension `commands.js`) |
| `pi` | Project | `<root>/.pi/agent/evcrate/commands/evc-cmd-<name>.md` | `<root>/.pi/agent/agents/<role>.md` | `<root>/.pi/agent/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| `copilot` | HOME | `~/.copilot/skills/evc-cmd-<name>/SKILL.md` | `~/.copilot/agents/<role>.agent.md` | `~/.copilot/evcrate/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` |
| `copilot` | Project | `<root>/.copilot/skills/evc-cmd-<name>/SKILL.md` | `<root>/.copilot/agents/<role>.agent.md` | `<root>/.copilot/evcrate/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` |
| `vscode` *(editor only, non-Orca)* | HOME | `~/.evcrate-vscode/skills/cmd-<name>/SKILL.md` | `~/.evcrate-vscode/evcrate/agent-templates/<role>.md` (or `com.github.copilot/agents/<role>.agent.md`) | `~/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs` | `/evc:cmd-<name> <args>` |
| `vscode` *(editor only, non-Orca)* | Project | `<root>/.evcrate-vscode/skills/cmd-<name>/SKILL.md` | `<root>/.evcrate-vscode/evcrate/agent-templates/<role>.md` | `<root>/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs` | `/evc:cmd-<name> <args>` |

### Why Target-Harness Projections Matter (Verified Diffs)
- **`evc-cmd-brainstorm`:**
  - `claude` uses `AskUserQuestion`, `/evc-cmd-scout`, `.claude/...`, `docs-seeker`.
  - `antigravity` wraps with skill frontmatter `name: evc-cmd-brainstorm` and rewrites to AGY paths/tools.
  - `codex` rewrites to `$evc-cmd-scout`, `{{args}}`, and injects the Codex Subagent Completion Contract.
  - `omp` references `@evcrate/workflows/...` and OMP forms.
  - `copilot` rewrites `AskUserQuestion` → `user input` and skill names to `evc-docs-seeker`, `evc-sequential-thinking`.
- **Actor bodies (`evc-fullstack-developer`):**
  - `claude` (`3,537 B`): `.claude/skills/*`, `./.claude/workflows/development-rules.md`.
  - `antigravity` (`3,628 B`): `.antigravity/skills/*`, `./.antigravity/workflows/development-rules.md`.
  - `omp` (`3,652 B`): `.omp/skills/*`, `./.omp/evcrate/workflows/development-rules.md` (fallback `~/.omp/agent/evcrate/workflows/development-rules.md`).
  - `codex` (`5,025 B`): TOML `developer_instructions = "..."` string.
  - `pi` (`3,552 B`), `copilot` (`3,538 B`): target-specific paths/frontmatter.

---

## 4. Audit of All 70 Canonical `evc-cmd-*` Lifecycles & Passing Modes

Every `evc-cmd-*` command falls into one of two delegation modes for each role step:
- **Command-Referenced (`## Command Reference`):** The command file contains domain methodology, schemas, checklists, or output contracts the target specialist needs. Coordinator does **not** read the command file; Coordinator runs a 1-line `[ -f "$path" ]` existence check and passes the expanded absolute target-harness path + exact section scope + Boundary Precedence Override. Target reads it **once**.
- **Coordinator-Owned Outer Router / Role-Only Step:** The command file is a multi-role orchestrator (e.g., `evc-cmd-code` `12.5 KB`, `evc-cmd-code-x-auto` `12.5 KB`, `evc-cmd-code-x-no-test` `9.7 KB`, `evc-cmd-code-x-parallel` `5.2 KB`, `evc-cmd-fix` `1.6 KB`). Coordinator runs the outer state machine from compact `workflow-map.md`; implementation steps get the **plan phase file** + implementor ability/actor body + `evc-cmd-code` scoped to Steps 1–2. Steps 0/3/4/5 stay with Coordinator, and the override blocks their subagent loops and commits.

| Lifecycle / Family | Canonical Size | Pattern | Coordinator Owns (No Command Body Read) | Target Bot / Worker Gets (`## Command Reference` Scope) | Boundary Override |
|---|---|---|---|---|---|
| `code`, `code-x-auto`, `code-x-no-test`, `code-x-parallel` | 5.2–12.5 KB | B | Outer 7-step loop, worktrees, Step 3 (`evc-tester` + `evc-debugger`), Step 4 (`evc-code-reviewer` + risk), owner gates, merge, Step 6 finalize, Step 7 commit | **Steps 1–2:** base `evc-cmd-code` Steps 1–2 for every variant + phase file, to the project bot, or `evc-fullstack-developer` without one. **Step 3:** `evc-cmd-test` (`run`). **Step 4:** `evc-cmd-review-x-risk` (`--assess-only`, Steps 1–3, 6). **Mitigate:** `evc-cmd-review-x-risk` (Steps 1, 3–6). **Step 6:** `evc-cmd-docs-x-update` (Phase 2–4). **Step 7:** `evc-cmd-git-x-cm`. | The implementor never runs the test gate, reviews itself or spawns subagents; mitigation proposes via `reply` (bot) or `ask` (worker), never local prompt |
| `cook`, `cook-x-auto*` | 1.6–8.8 KB | B (split C→B) | Decomposes into `scout` → preflight/research/`plan` → `code`; never implements inside cook | `evc-scout`, then a plan turn for the project bot (else `evc-planner`): `evc-cmd-cook` (`3. Preflight Contract`, `6. Side-Effect Review Checklist`) + the `plan` scope. Coding stage follows `code` above. | No code edits in the plan turn; cook §§7–11 never run by the target |
| `brainstorm` | 12.0 KB | C | Intake, discovery, bare worktree (only when writing approved report), Design Approval Gate relay, Plan Consent Gate relay, Journal dispatch | `bot:<project-bot>` (`--type question` for exploratory turns; `--type handoff --chat new` + `evc-brainstormer` body only when writing report) or `evc-brainstormer`: `evc-cmd-brainstorm` (`Gate Contract`, `Anti-Rationalization`, `Your Approach`, `Your Process` steps 1–8, `Output Requirements`) | Target never calls `AskUserQuestion`/`ask_question`, never invokes `/evc-cmd-plan` or `/evc-cmd-journal`, never implements; returns options/questions/draft via `reply`/`worker_done` |
| `plan`, `plan-x-fast`, `plan-x-hard`, `plan-x-parallel`, `plan-x-two` | 17.7 KB + 1.9–2.4 KB | C | Pre-creation & related-plan check, `evc-researcher` fan-out (max 2), red-team `evc-code-reviewer`, owner validation interview | Project bot by default, `evc-planner` without one: `evc-cmd-plan` (§§2–5, `Quality Standards`) + variant file policy section (`evc-cmd-plan-x-<mode>`). | Target authors plan/phases with `evcrate-tasks` fences; does not invoke recursive router, red-team reviewer, or validation interview; no implementation |
| `plan-x-validate` | 4.7 KB | C | Presents questions via owner question tool, records confirmed decisions, routes material revisions back to planner | Read-only specialist (project bot via `--type question`, or `evc-planner`/`evc-code-reviewer`): `evc-cmd-plan-x-validate` (`Workflow` Steps 1–3, `Important Notes`) to extract genuine technical questions without Coordinator designing solutions inline | Specialist returns structured questions/options only; does not edit phase files or prompt owner directly |
| `fix` (router), `fix-x-hard`, `fix-x-parallel` | 1.6–2.4 KB | B | Route table in `workflow-map.md`, reroute rule, worktrees, `evc-tester` → `evc-code-reviewer` → owner gate | `hard`: `plan-x-hard` then `code`. `parallel`: `plan-x-parallel` then `code-x-parallel`. Both through the project bot, or the fallback workers. | Implementor never self-reviews or pushes; lighter reroute needs the owner |
| `fix-x-fast`, `fix-x-test`, `fix-x-types`, `fix-x-ui`, `fix-x-ci`, `fix-x-logs`, `debug` | 0.3–3.7 KB | A (`debug`) / B (`fix-*`) | Gates, test/review separation (`debug` stops after report; no auto-fix) | `debug`: `evc-debugger` gets `evc-cmd-debug`. `fix-x-*`: the project bot (else `evc-fullstack-developer`) gets `evc-cmd-fix-x-<variant>` diagnosis and repair steps and does both. `evc-debugger` runs only after a failed test. | No automatic repair on `debug`; no test weakening on `fix-x-test` |
| `test`, `test-x-ui` | 0.9–1.5 KB | A (or B only on explicit `create`/authorized repair) | Scope/operation check, gates, never infers product repair | `evc-tester`: `evc-cmd-test` or `evc-cmd-test-x-ui` (full body, preserves operation `run`/`ui`/`create`/`audit`/`optimize` & scope verbatim) | Validation-only (`run`/`ui`) forbids product/test/CI edits; no recursive orchestrator dispatch |
| `review-x-codebase`, `review-x-codebase-x-parallel` | 3.3 KB | A | Scope, parallel slice coordination if large, owner gate | `evc-code-reviewer`: `evc-cmd-review-x-codebase*` (review/edge-case verification sections, read-only) | Read-only + report path only; no code edits, no auto-commit |
| `review-x-risk` | 8.1 KB | A (`--assess-only`) / B (mitigate) | Scope, base SHA, owner approval relay for mitigations | `--assess-only`: `evc-code-reviewer` gets `evc-cmd-review-x-risk` (Steps 1–3, 6). Mitigation: Pattern B project bot / `evc-fullstack-developer` gets Steps 1, 3–6. | Mitigation uses `reply` (bot) or `ask` (worker) for edit approval, never local `AskUserQuestion` |
| `docs-x-init`, `docs-x-update`, `docs-x-summarize` | 0.7–3.7 KB | C | Phase 1 / 1.5 `evc-scout` fan-out when codebase/docs size requires it, review/commit gates | `evc-docs-manager`: `evc-cmd-docs-x-*` (`Phase 2`–`Phase 4` for update; full body for init/summarize) | No code implementation; no subagent fan-out inside docs-manager |
| `scout`, `scout-x-ext` | 1.8–2.6 KB | A | Directory splitting across parallel workers if large, completeness gate | `evc-scout` / `evc-scout-external`: `evc-cmd-scout*` (search + concise report format) | Single bounded slice; no nested fan-out |
| `journal` | 1.0 KB | C | Invokes after brainstorm/incident with verbatim context | `evc-journal-writer`: `evc-cmd-journal` (full body; preserves `Mode: decision-summary` vs default incident mode) | Writes only `./docs/journals/`; no code edits |
| `git-x-cm`, `git-x-cp`, `git-x-merge`, `git-x-pr` | 0.2–4.8 KB | C | Explicit owner authorization gate BEFORE launch (never silent commit/push/merge/PR) | `evc-git-manager`: `evc-cmd-git-x-*` (full body; for `git-x-pr`, Coordinator runs `--assess-only` remote `review-x-risk` step first or scopes it cleanly) | Only authorized git operation; never force-push or skip owner gate |
| `ask` | 3.3 KB | A / C | Intake, relays owner question verbatim | `bot:<project-bot>` (`--type question`, read-only) or `evc-brainstormer`: `evc-cmd-ask` (full body) | Read-only architectural consultation; no code edits or nested `/evc-cmd-scout` |
| `take` | 21.0 KB | A (`compare`) / C→B (`copy`/`improve`/`port`) | Mode parsing, untrusted-source guard, owner gates (`copy` explicit approval, mandatory `plan-x-validate`), routes to `plan` & `code` | `compare`/preflight: specialist (`evc-researcher`/project bot) reads `evc-cmd-take` (`Mission`, `Non-Negotiable Invariants`, `Input Resolution and Preflight`, `Compare`). `plan`/`code` stages reuse `plan` and `code` lifecycles. | Source repo strictly read-only & untrusted; mandatory `plan-x-validate` before coding |
| All other `evc-cmd-*` (`bootstrap*`, `design-x-*`, `content-x-*`, `skill-x-*`, `plan-x-archive`, `plan-x-ci`, `plan-x-cro`, `watzup`, `worktree`, `use-mcp`, future commands) | 0.3–9.4 KB | Classify A / B / C | Intake, worktree (if B or writing files), owner gates, review/test gates (if B) | Target specialist / project bot gets `## Command Reference` pointing to target-harness `evc-cmd-<name>` + scoped sections + Boundary Precedence Override | Same universal boundaries: no nested orchestration, no direct owner prompts on wrong channel, no unauthorized git/external side effects |

---

## 5. Double-Read & Token-Efficiency Analysis

### Current Waste vs. Proposed Single-Read Architecture
1. **Command bodies (`8–21 KB` each):**
   - *Before (risk):* Coordinator reads `evc-cmd-*.md`, paraphrases into spec (lossy on lower-rank model), OR pastes body into spec AND target harness still has its own copy.
   - *After:* Coordinator reads only compact `workflow-map.md` (~5 KB) + `harness-invocation.md` (~3 KB), runs `[ -f "$cmd_path" ]` (0 LLM tokens for file body), and emits a 6–10 line `## Command Reference` block with expanded absolute `$cmd_path`, native skill/command name, exact section scope, and boundary overrides. Target reads `$cmd_path` **once** in its own harness format.
2. **Actor bodies (`3.5–8.5 KB` each):**
   - *Ephemeral Orca workers (`worker-start`):* Keep full `## Actor Instructions` verbatim appended via shell (`SKILL.md` step 5) — **zero Coordinator LLM read** (shell appends bytes directly to spec file and checks `cksum`), preserving full portability from `research-261130-1611-actor-prompt-portability.md`. Change source path from hardcoded `~/.claude/agents/<role>.md` to **target-harness actor file first** (decoding `developer_instructions` for Codex TOML with `node` + `JSON.parse`). A missing or undecodable actor stops the step; no Markdown fallback.
   - *Persistent project bots (`bot:<orcaBotName>`):*
     - `--chat new` handoffs (first Pattern B implement, first Pattern C report handoff, or closed-chat recovery): append **role-matched** target-harness `## Actor Instructions` via shell (`evc-fullstack-developer` for code and fix; `evc-planner` for plan writing; `evc-brainstormer` for a brainstorm report).
     - Same-chat follow-ups (`--chat <chat-id>`): **omit repeated `## Actor Instructions`** (replace with a 1-line pointer `Reuse the actor instructions from the first handoff in this chat.`), saving `3.5–8.5 KB` per fix/resume/mitigation cycle. Only include `## Command Reference` on a follow-up if the turn introduces a **new** command (e.g., mitigation switching to `evc-cmd-review-x-risk`).
     - Read-only `--type question` turns (Pattern C `brainstorm` exploratory turns, `ask`, `plan-x-validate` question extraction, Pattern A context queries): **no worktree, no `## Actor Instructions` blob** — attach only `## Command Reference` (when command-backed) + goal/constraints + read-only reply contract.

---

## 6. Conflicts & Compatibility Audit

| Area | Current State | Required Change | Compatibility / Migration Impact |
|---|---|---|---|
| `SKILL.md` step 4 & 5 | Hardcodes `~/.claude/scripts/orchestration-mode.cjs` and `~/.claude/agents/<role>.md` | Run the first installed HOME selector copy in a fixed order; resolve actor from target harness first | Fixes broken non-Claude hosts; zero schema change to `orchestration.json` |
| `harness-invocation.md` | Missing `copilot`, wrong OMP command path (`index.ts`), no project-scope/selector paths, no `~` expansion or missing/remote fallback rule | Complete 7-target HOME + Project matrix + lookup rule (working folder, then HOME; a missing file or remote target stops and asks the owner) | Pure doc/kit update under `bots/orca/coordinator/` |
| `project-bot-implementor.md` | Hardcodes `# evc-fullstack-developer:`, repeats actor body on every follow-up, does not resolve target bot harness for `## Command Reference` | Record `<bot-harness>` from `orca bot list`; role-matched actor on `--chat new` only; code, fix, plan-writing, report and read-only turns with `## Command Reference`; automatic `orca bot set` for a requested model/effort | Backward-compatible with existing worktree/ledger/merge flow |
| `SOUL.template.md` (`project-bot`) | `never` block says `I never run /evc-cmd-code...` with no mention of scoped `## Command Reference` | Clarify `how-i-work` and `never` managed blocks: allow the cited Execute scope (including `evc-cmd-code` Steps 1–2); keep steps outside it, `worker-start`, subagents, and unauthorized git actions forbidden | Keeps block IDs `how-i-work` and `never`; bumps `templateVersion` `1.0.0` → `1.1.0`; clean `evcrate bots update --apply` |
| `evc-project-implementor/SKILL.md` + `reply-and-handoff.md` | Requires embedded actor body on all handoffs; no `## Command Reference` or Pattern C report-only turn handling | Add `## Command Reference` intake/execution rule, allow omitted actor body on same-chat follow-ups, add Pattern C `--type question` (with command ref) and Pattern C doc/report handoff handling (skip code-build gate when no code modified) | Managed via `replace` mode in `template.json`; clean `evcrate bots update` |
| `tests/bots/bots-kit-integration.test.mjs:89` | Hardcodes `editText(..., '"1.0.0"', '"1.1.0"')` | Derive next minor version dynamically from `template.json` so bumping to `1.1.0` (and future versions) passes without brittle edits | Required so `npm test` stays green |
| Live bots on host (`~/.orca/bots/*`) | `eigenair`/`eigenairui`/`jaspertools`/`smoketest` at `1.0.0` with matching files; `smoketest` project root missing; `coordinator` manually installed | Coordinator: manual kit backup + copy per `bots/orca/coordinator/README.md`. Healthy bots: `evcrate bots update --all --dry-run` → `--apply` while idle. `evcrate` must first be reachable on the Orca process PATH. | Coordinator Discovery halts on `outdated` bots by design (`project-bot-implementor.md:26`), so bot updates must follow template bump before live runs |

---

## 7. Unresolved Questions

None open. Settled by the owner on 2026-12-16:

1. **Codex sandbox:** Orca runs Codex without one. No handling, no live check.
2. **Codex actor decoding:** `node` + `JSON.parse`, fail closed, no Markdown fallback (17 of 17 installed files decode).
3. **Plan author:** project bot by default, `evc-planner` when there is none. Independent review and the owner interview stay.
4. **`jaspertools` drift:** repaired by the owner.
