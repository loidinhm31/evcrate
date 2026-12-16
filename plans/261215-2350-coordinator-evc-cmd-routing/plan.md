---
title: "Cross-Harness evc-cmd-* Passing & Routing for Orca Coordinator and Project Bots"
description: "Enable single-read, cross-harness evc-cmd-* resolution and passing across all EVCrate lifecycles between Orca Coordinator, project bots, and Orca workers without double-reading or breaking role boundaries."
status: in-progress
priority: P1
effort: 50m
branch: feat/orca-project-bot-implementor
tags: [feature, orca, bot, coordinator, architecture]
created: 2026-12-15
---

# Cross-Harness `evc-cmd-*` Passing & Routing

Evidence & audit: [research.md](./reports/research.md). Builds on completed baseline [261213-2319-orca-project-bot-implementor](../261213-2319-orca-project-bot-implementor/plan.md) (23/23 tasks done; no active competing writer).

<!-- evcrate-progress:start -->
Tasks: 10/11 completed; remaining: 1.
<!-- evcrate-progress:end -->

## Overview

Replace ad-hoc summarization and hardcoded `~/.claude/` paths in `bots/orca/coordinator/` with deterministic, target-harness `evc-cmd-*` path resolution and a **Single-Read Authority Split**: Coordinator routes from a compact map without reading command bodies. The project bot gets the command by default and reads its own harness's file once, limited to a named scope. Bump `orca-project-bot` template to `1.1.0` for clean `evcrate bots update` rollout.

## Phases

| # | Phase | Status | Effort | Link |
|---|---|---|---|---|
| 1 | Cross-harness path matrix, selector/actor fix & `## Command Reference` | DONE (2026-12-16) | 8m | [phase-01](./phase-01-harness-path-resolution-and-command-passing.md) |
| 2 | Command routes, fix routing, bot turns, model/effort & routing test | DONE (2026-12-16) | 20m | [phase-02](./phase-02-workflow-map-and-project-bot-routing.md) |
| 3 | Project-bot template kit `1.1.0` & integration test update | DONE (2026-12-16) | 10m | [phase-03](./phase-03-project-bot-template-v1-1.md) |
| 4 | Docs, verification gates & owner-gated live rollout/smoke | IN PROGRESS, partial (2026-12-16): docs DONE; gates exit 0 in clean copy; live rollout and smoke NOT run (owner-gated) | 12m | [phase-04](./phase-04-docs-migration-and-verification.md) |

Phase 04 stays partial until the owner-gated live rollout and smoke run. Plan status: in-progress. Live smoke has not passed. Prerequisites open: `evcrate` on Orca PATH; `SmokeTest` repository missing. The real tree gate was blocked only by a live `.claude/scheduled_tasks.lock` (environmental); gates were verified in a clean copy.

Effort is agent working time. Owner gates, independent review and live bot turns come on top.

## Dependencies / Order

- Phase order: `1 → 2` in parallel with `3`, then `4` (docs, full tests, live rollout).
- Disjoint writable ownership: Phases 1–2 own `bots/orca/coordinator/**`; Phase 2 also owns `tests/bots/workflow-map-routing.test.mjs`; Phase 3 owns `bots/orca/project-bot/**` and `tests/bots/bots-kit-integration.test.mjs` with its `1.0.0` fixture; Phase 4 owns `docs/**` and its report. Zero edits to `src/**`, `.evcrate/**`, or `package.json`.

## Key Decisions

- **Single-Read Authority Split:** Coordinator never reads full `evc-cmd-*.md` files during normal runs; it checks `[ -f "$cmd_path" ]` (0 body tokens) and passes `## Command Reference` (expanded absolute target path, native skill/command ID, section scope, Boundary Precedence Override). Target reads it once.
- **Cross-Harness Resolution:** Resolve target harness from `orca bot list --environment local --json` (`result.bots[].agent`) for project bots and `orchestration-mode.cjs` (`worker.harness`) for Orca workers (normalize `agy` → `antigravity`). Look in the folder the target works in, then HOME; expand `~` to `$HOME`. A missing file or a remote target stops; Coordinator's own `~/.claude/` path is never passed instead.
- **Command goes to the project bot:** `code`, `fix*`, `plan*`, `brainstorm`, `cook*`, each with a named scope. `code` passes `evc-cmd-code` Steps 1–2 only. Test, review, owner gates and merge stay outside the bot. Without a bot, the matching worker gets the same scope.
- **Fix routing:** ordered table in `workflow-map.md`; heavier reroutes are automatic and reported, lighter ones need the owner.
- **Model and effort:** applied with `orca bot set` after an idle check, no extra question. The setting is bot-wide and stays; a first turn that fails after it stops and asks.
- **Actor Body Hygiene:** Ephemeral Orca workers always receive target-harness `## Actor Instructions` via shell-append (0 Coordinator LLM read). Codex bodies are decoded from TOML and fail closed. Persistent project bots receive role-matched `## Actor Instructions` on `--chat new` only; same-chat follow-ups reuse initial actor instructions; read-only `--type question` turns omit actor blobs and carry `## Command Reference` only.
- **Shared strings:** Prohibitions, fix reply lines and the follow-up note are fixed once in [phase-01](./phase-01-harness-path-resolution-and-command-passing.md#shared-bot-contract-strings); Phases 2 and 3 copy them.
- **Template Migration (`1.0.0` → `1.1.0`):** Keep `schemaVersion: 1`, `managed` entries, and `SOUL.md` block IDs (`how-i-work`, `never`) intact so `evcrate bots update --dry-run/--apply` upgrades healthy bots atomically without drift.

## Acceptance Criteria

1. Coordinator kit has zero hardcoded `~/.claude/` assumptions; all 7 EVCrate targets (HOME + Project) are documented accurately (including `copilot` and OMP `evcrate/commands/*.md`).
2. Every `evc-cmd-*` lifecycle has an explicit Coordinator vs target-read split and Boundary Precedence Override; the project bot gets `evc-cmd-code` Steps 1–2 only, and never runs a command's test, review or publish steps.
3. `orca-project-bot` `1.1.0` passes `npm run build`, `npm test`, `npm run distribute:check`, and `npm run release:check`, including an upgrade from a frozen `1.0.0` kit.
4. Owner-gated live dry-run confirms cross-harness resolution (`antigravity` Coordinator → `claude` `EigenAir` and `antigravity` `JasperTool`) with zero double-reads and preserved gates; live turns on `SmokeTest` confirm model/effort and a bot fix.
5. `tests/bots/workflow-map-routing.test.mjs` passes in `npm test`: every command (70 today) named by one row, cited headings exist, fix table matches `evc-cmd-fix.md`, sample requests resolve as expected.

## Unresolved Questions

Open (2026-12-16):
- Live rollout and cross-harness smoke (Phase 04 task 2) not run. Owner gate. Prerequisites: `evcrate` on Orca's PATH; `SmokeTest` repository missing. Details: [phase-04](./phase-04-docs-migration-and-verification.md).
- Non-blocking review suggestions: S-A (vscode clause in bot `SKILL.md:40`); S-B (no test for the path-shape rule); S-C (remote guard should exit 1).
- Owner question, unanswered: earlier-plan changelog-archive condensation.

The four questions in [research.md §7](./reports/research.md#7-unresolved-questions) are settled in the Validation Summary below.

## Validation Summary

**Validated:** 2026-12-16
**Questions asked:** 8 (one asked twice for clarity)
**Status:** READY 2026-12-16. Every phase holds the decisions below; both review passes are triaged and their accepted findings fixed. Live smoke still needs the two host prerequisites above.

### Confirmed Decisions

- **Command goes to the project bot (general rule):** a project with a bot gets the `evc-cmd-*` path passed to that bot, as if the owner had picked a model in a harness and called the command. Applies to `code`, `fix*`, `plan*`, `brainstorm`, `cook*`. Test and review stay with independent workers; owner gates and merge stay with Coordinator.
- **Model and effort:** Coordinator applies the owner's requested model/effort to the bot with `orca bot set --bot <name> --model <id> --effort <level>` before sending. No extra question.
- **`evc-cmd-code`:** passed to the bot, scope Step 1 (analysis) and Step 2 (implementation) only, plus the phase file. Reverses Key Decision "No `evc-cmd-code*` on Step 2" and Acceptance Criterion 2.
- **`evc-cmd-fix-x-*`:** passed to the bot, which diagnoses and fixes. `evc-debugger` runs only after a failed test. `fix-x-hard` and `fix-x-parallel` go through a plan first. Reverses the research §4 fix rows.
- **Fix routing:** compact ordered table in `workflow-map.md` (existing-plan check + 8 routes). Coordinator does not read `evc-cmd-fix.md`.
- **Reroute:** escalate to hard/parallel automatically, tell the owner, log old route, new route and evidence. A lighter route needs owner OK.
- **Plan author:** project bot by default when one exists; `evc-planner` otherwise. Independent plan review and the owner validation interview stay.
- **Map checks:** deterministic scripts only, zero model tokens. Model-based eval is out of scope.
- **Codex:** Orca runs Codex without a sandbox. Drop sandbox handling and the live sandbox check. Evidence: all 28 turns in the 10 recorded Codex sessions on this host show `danger-full-access` / `never`.
- **Codex actor body:** decode `developer_instructions` with `node` + `JSON.parse`; 17/17 installed `evc-*.toml` files decode. Fail closed, no Markdown fallback.
- **JasperTool drift:** repaired by the owner and checked by hash on 2026-12-16. It updates like the other bots.

### Action Items (owner: planning route)

- [x] plan.md: update Key Decisions, Acceptance Criteria 2 and 4, ownership line (new test file), effort.
- [x] Phase 01: remove the Codex sandbox insight and note; make the Codex actor rule decode-only.
- [x] Phase 02, `workflow-map.md`: add the fix route table and reroute rule; pass scoped `evc-cmd-code`, `evc-cmd-fix-x-*` and `evc-cmd-plan*` to the bot; make the bot default plan author (Pattern C table and `plan` section); define the same scoped reference for `evc-fullstack-developer` when no bot exists.
- [x] Phase 02, `project-bot-implementor.md`: replace the "ask the owner" rule for a different model with automatic `orca bot set`. Cover its limits: bot-wide and lasting; only with no active turn; cannot switch harness (still ask); `orca bot list` shows no current model, so record what was set. Drop the "preserve Option A" task constraint. Align the matching rule in `SKILL.md`.
- [x] Phase 02, fix scopes: `fix-x-logs` step 1 edits project scripts to pipe logs, so keep it inside Owned paths or leave it out; `fix-x-types` names `bun`/`tsc`, so use the handoff's verification command.
- [x] Phase 02, new task: `tests/bots/workflow-map-routing.test.mjs` (picked up by `npm test`). Check: all 70 commands match one route or the generic rule; cited section headings exist in the command source; fix table matches `evc-cmd-fix.md` routes, keywords and order; sample requests with expected routes resolve correctly, including existing plan, multiple issues, unclear request, and `debug` never becoming a fix.
- [x] Phase 03: change the bot's `never` block, `SKILL.md` and prohibitions so scoped `evc-cmd-code`, `evc-cmd-fix-x-*` and `evc-cmd-plan` references are allowed, while running their test, review, subagent, commit-to-main and publish steps stays forbidden; add a plan-writing turn.
- [x] Phase 04: `docs/system-architecture.md` is at 790 of 800 lines, so trim before adding; treat JasperTool as a normal bot in the rollout; add smoke checks for model/effort applied on a new chat and for a fix passed to the bot; update `docs/orca-bot-architecture.md` Pattern B/C rows.
- [x] Phase 04: make `evcrate` on the Coordinator's PATH a rollout prerequisite. It is missing today, and Discovery runs `evcrate bots status`.
- [x] Independent plan review, 2026-12-16: [report](./reports/evc-code-reviewer-261216-0149-plan-review.md). 5 medium, 5 low; triage below.
- [x] One targeted follow-up review of the fixes: [report](./reports/evc-code-reviewer-261216-plan-review-followup.md). 1 medium, 3 low, all fixed afterwards.

### Review Triage (2026-12-16)

- **Accepted:** F1 (test could not fail), F2 (no `1.0.0` upgrade test), F3 (shared strings), F4 (scopes named exactly), F6 (remote target means stop), F7 (literal line kept), F8 (report path, anchor), F9 (unlink, rollback order, Smoke 3 method), F10 (worktree path, then HOME).
- **F5, partly accepted:** added the failed-first-turn rule, open-chat effect and Smoke 4 evidence. Rejected "no way to detect an active turn": `orca agent list --json` gives `kind`, `workspace` (the bot name) and `state`. Rejected "record the prior value": Orca does not expose it.
- **Residual:** two Coordinator chats could pass the idle check at the same moment and both set the bot. Low likelihood with one owner; both values are in the ledgers. Whether Orca lets a Coordinator chat set another bot is checked in Smoke 4; a refusal stops and asks.
- **Follow-up N1–N4, accepted:** N1, phase-02 now holds the final scope tables and exact parsing rules, checked by a throwaway script against all command files, with broken copies rejected. N2, research.md aligned. N3, Smoke 4 records how a working bot chat is listed. N4, unlink command. These last fixes had no third review: the review rules allow two passes.
