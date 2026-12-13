# Research: Multi-Agent Software Coordinator Design

## Status
- **Status:** Complete (all 8 questions + plan procedure audit answered).
- **External calls used:** 10/10 web searches (hard cap reached; no remaining external budget). Local files read: 7 (free).

## Sources
- **[S1]** Anthropic, *Building Effective Agents* — https://www.anthropic.com/engineering/building-effective-agents
- **[S2]** Anthropic, *How We Built Our Multi-Agent Research System* — https://www.anthropic.com/engineering/multi-agent-research-system
- **[S3]** Anthropic, *Claude Code Subagents Docs* — https://code.claude.com/docs/en/sub-agents
- **[S4]** Cognition (Walden Yan), *Don't Build Multi-Agents* — https://www.cognition.ai/blog/dont-build-multi-agents
- **[S5]** OpenAI, *Agents SDK (Python): Manager Pattern, Handoffs & HITL* — https://openai.github.io/openai-agents-python/
- **[S6]** LangChain/LangGraph, *Multi-Agent Supervisor, Handoffs & `interrupt()` Docs* — https://langchain-ai.github.io/langgraph/ (verified via `langchain.com` grounding)
- **[S7]** Anthropic, *Effective Context Engineering for AI Agents* (Sep 2025) & *Effective Harnesses for Long-Running Agents* (Nov 2025) — `anthropic.com` engineering
- **[S8]** Cemri et al. (UC Berkeley), *Why Do Multi-Agent LLM Systems Fail? (MAST)* — https://arxiv.org/abs/2503.13657
- **[S9]** Anthropic, *Harness Design for Long-Running Application Development* — `anthropic.com` engineering
- **[L1]** `plans/reports/brainstorm-261212-1024-orca-rollback-and-coordinator-bot-kit.md`
- **[L2]** `plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md`
- **[L3]** `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-02-coordinator-bot-kit.md`
- **[L4]** `<installed-workflows>/orchestration-protocol.md` (current Orca-mode protocol)
- **[L5]** `.evcrate/orchestration.json` (workspace route config)
- **[L6]** `<bot-home>/SOUL.md` (simple reference bot SOUL)
- **[L7]** `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/red-team-review.md`

## Findings

### 1. Delegate vs Inline & Work Sizing (Q1)
- **Start single-threaded; delegate only when justified** (`[S1]`, `[S4]`, `[S3]`, High). Multi-agent orchestration costs ~15× chat tokens (`[S2]`) and introduces coordination fragility (`[S4]`). Do read-only scoping, quick inspections, and trivial single-file lookups inline; delegate bounded execution, heavy noisy searches/tests (context isolation), or genuinely independent workstreams (`[S1]`, `[S3]`).
- **Sequential default; parallelize only disjoint contracts** (`[S4]`, `[S9]`, `[L4:21]`, High). Cognition's Principle 2 warns parallel writers make conflicting implicit decisions (naming, types, error semantics) even on separate files (`[S4]`). Parallelize only when file ownership AND shared interfaces are explicitly locked before launch, using isolated child worktrees from a clean committed baseline (`[L4:21]`).
- **Single integration owner** (`[S5]`, `[L4:21]`, High). Hub-and-spoke manager/supervisor beats decentralized peer handoffs for code delivery because one coordinator owns sequencing, merge order, and final sign-off (`[S5]`, `[S6]`).

### 2. Worker Task Spec Contract (Q2)
- **Blank-slate self-containment** (`[S3]`, `[S2]`, High). Workers share zero parent chat history (`[S3]`). Every spec must state: (1) localized objective, (2) in-scope & explicit **out-of-scope** boundaries, (3) owned files/worktree + baseline commit SHA, (4) frozen interface/convention constraints, (5) tool/permission limits, (6) structured output contract, (7) verifiable done/test signal (`[S2]`, `[L4:28]`).
- **Context to leave out** (`[S2]`, `[S7]`, High). Omit raw coordinator chat logs, unrelated phases, and uncurated dumps; bloated specs cause "context rot" and instruction clobbering (`[S4]`, `[S7]`).
- **Actor payload delivery** (`[L4:25-31]`, High). For role breakouts, embed full decoded actor instructions (body after frontmatter) inline—never just a role name or pointer; never treat prompt text as a security sandbox (`[L4:20,31]`).

### 3. Routing, Cost vs Quality & Fallbacks (Q3)
- **Tiered model routing by task risk** (`[S3]`, `[S2]`, `[L5:1-72]`, High). Cheap/fast models fit bounded mechanical work (scout, test runs, git/docs); mid-tier coding models fit phase implementation; frontier models fit planning, architecture, hard blockers, and independent code review (`[S3]`, `[L4:44-49]`, `[L5:8-69]`).
- **Explicit precedence & fail-closed, no silent fallback** (`[L4:35-39]`, High). Resolve `explicit owner override > role > work-class > default` from one complete config file (no cross-file merging) (`[L4:6,35-36]`). If a selected harness/model is unavailable, block and escalate—silent downgrade violates quality guarantees (`[L4:37]`).

### 4. Completion & Independent Verification (Q4)
- **Default-FAIL; never trust worker self-reports** (`[S8]`, `[S9]`, `[L4:63-68]`, High). MAST attributes ~21–23% of multi-agent failures to premature termination and false verification (`[S8]`). Require concrete evidence: launch receipt (`mode=terminal`, real terminal ID, requested=effective harness/model), exact Run/Task/Dispatch match on `worker_done`, actual git diff within owned paths, and fresh command/test outputs (`[L4:39,51-63]`, `[S9]`).
- **Fresh-context independent evaluator** (`[S1]`, `[S9]`, High). Generator-evaluator separation eliminates self-evaluation bias: review diffs in a fresh, read-only context (breakout reviewer) before gating dependent work or integration (`[S9]`, `[L1:82]`).
- **Reused-conversation evidence trap** (`[L4:53-57]`, High). Reused terminals can report `model: null`; never backfill or waive model-critical checks. Start a fresh worker for model-critical tasks, and track any auto-created follow-up Dispatch caused by late mail (`[L4:55-56]`).

### 5. Failure Handling, Retries & Rollback (Q5)
- **Reconcile before acting; no blind retries** (`[L4:15,64]`, `[S8]`, High). On missing, partial, or uncertain outcomes, inspect runtime state (task/worker/inbox) for original IDs; never silently retry, switch backends, or reassign an unresolved writer's files (`[L4:64]`).
- **Bounded repair loops & escalation** (`[S1]`, `[S9]`, `[L1:120]`, High). Only verified failures from settled workers enter repair (e.g., debugger breakout). Cap fix-review loops (≤3 cycles); escalate persistent failures with evidence rather than burning tokens (`[L1:120]`, `[S2]`).
- **Git-anchored rollback** (`[S9]`, High). Anchor pre-integration HEAD SHA before merging worker branches; on conflict or post-integration regression, roll back cleanly and keep failed worktrees intact for forensics (`[S9]`).

### 6. Context Management & Long-Running Memory (Q6)
- **Workers as compressors** (`[S2]`, `[S3]`, High). Keep noisy search/test/build output inside worker contexts; return concise structured summaries + report file paths to the coordinator (`[S2]`, `[S3]`).
- **Externalized coordination state** (`[S7]`, `[S9]`, High). Long-running coordinators suffer context rot and "shift-change amnesia" across turns/restarts (`[S7]`). Persist Run/Task/Dispatch IDs, baseline SHAs, file ownership, receipt/verification status, and pending approvals in a structured external ledger file rather than chat memory (`[S7]`, `[S9]`).

### 7. Human-in-the-Loop & Approval Routing (Q7)
- **Pause-and-resume interruption boundary** (`[S5]`, `[S6]`, High). Production frameworks serialize paused state on sensitive actions (`needs_approval` / `interrupt()`) and resume deterministically with the human decision (`[S5]`, `[S6]`).
- **Split coordinator-answerable vs owner-only gates** (`[L6:3-7]`, `[L3:37]`, High). Coordinator may answer spec clarifications grounded in plan/repo; owner approval is mandatory for API/schema/prod changes, PR/merge actions, ambiguous requirements, merge-risk overrides, and unbudgeted route overrides (`[L6:3-7]`, `[L3:37]`).
- **Prompt-override fragility** (`[L7:81]`, Med). Native worker workflows hardcode local interactive prompts; instructing workers in prose to reroute via `orca orchestration ask` is unverified until smoke-tested (`[L7:81]`).

### 8. Known Multi-Agent Failure Modes & Mitigations (Q8)
- **MAST empirical breakdown** (`[S8]`, High): ~41–44% system design/specification flaws (ambiguous specs/roles), ~32–37% inter-agent misalignment (context collapse, conflicting assumptions, drift), ~21–23% task verification/termination failures (premature sign-off, bad validation).
- **Mitigations** (`[S2]`, `[S4]`, `[S7]`, `[S9]`, High): lock specs + negative scope + interfaces upfront (`[S2]`, `[S4]`); serialize coupled writes (`[S4]`); isolate workers as compressors with external state (`[S2]`, `[S7]`); enforce default-FAIL evidence + fresh-context evaluator (`[S9]`).

### 9. Audit of Plan Procedure (`intake → map → spec → launch → receipt → wake → review → integrate → cleanup → report`)
Inspecting `[L3:46-72]` against `[S1]`–`[S9]`, `[L2:69]`, `[L4]`, `[L7]` (Confidence: High): **core skeleton is sound, but 7 concrete gaps exist:**
1. **Stale `routes.md` vs kept `orchestration.json`:** `[L3:56-61,91]` copies routes to markdown and bans `orchestration.json`, directly contradicting owner revision `[L2:69]` ("keep the orchestration.json system").
2. **No Delegate-vs-Inline / Sizing Gate:** `[L3:47-48]` sends every phase to a worker with no coupling/cost check (`[S1]`, `[S2]`, `[S4]`).
3. **No Baseline & Interface Contract Lock before Launch:** `[L3:48-50]` never verifies clean committed base SHA or locks shared interfaces for parallel child worktrees (`[S4]`, `[S9]`, `[L4:21]`).
4. **Incomplete Spec Template:** `[L3:62-64]` lacks explicit out-of-scope boundaries, frozen conventions, baseline SHA, and machine-checkable evidence commands (`[S2]`, `[S8]`, `[S9]`).
5. **Dropped Reused-Conversation & Follow-Up Race Rules:** `[L3:51-52]` omits `[L4:53-57]` (null model on reused terminals, late-mail auto-follow-ups).
6. **Missing Failure/Stall Reconciliation, Loop Cap, Post-Merge Verification & Rollback:** `[L3:53-54]` is happy-path only; lacks reconciliation on uncertain state (`[L4:64]`), repair cycle cap (`[L1:120]`), post-integration test run across merged tree (`[S4]`), and rollback/forensic preservation (`[S9]`).
7. **No External Run Ledger or HITL Triage:** `[L3:50]` relies on chat memory for IDs (`[S7]`); `[L3:37]` doesn't separate coordinator-answerable questions from owner-only pauses or persist pending `message_id` state (`[S5]`, `[S6]`).

## Recommendations for the Coordinator Kit
Concrete, testable rules tagged by owner file:

1. **`[SOUL.md]` Layering & Precedence:** State coordinator chat delegates code/verification to Orca workers (never native subagents) while native rules govern inside workers. *Test:* dry-run logs 0 native subagent spawns.
2. **`[SOUL.md]` Delegate-vs-Inline Gate:** Handle read-only lookups/scouting inline; default to 1 sequential worker; allow parallel writers only with documented disjoint file ownership + locked interfaces. *Test:* coupled two-file prompt routes sequentially, not parallel.
3. **`[SOUL.md]` HITL Authority Boundary:** Define two tables—*Coordinator answers* (plan/repo facts) vs *Owner approves* (review/risk gates, schema/API/config/PR changes, route substitution, cap-exceeded failures); forbid self-approval. *Test:* worker `ask` on merge-risk pauses and surfaces to owner.
4. **`[SOUL.md]` Fail-Closed Policy:** Forbid silent harness/model fallback, blind retries, or reassigning an unresolved writer's files. *Test:* invalid model in config halts dispatch with blocker report.
5. **`[orchestration.json]` Single Routing Source:** Keep workspace `.evcrate/orchestration.json` > HOME fallback (complete file, no merge) as sole harness/model source; validate JSON + required fields before dispatch (`[L4:6]`). *Test:* malformed JSON blocks dispatch; valid file drives exact `--agent`/`--model`.
6. **`[orchestration.json]` Phase-Worker & Breakout Metadata:** Add optional per-role `breakout: true|false` + `phase_worker` fallback (`evc-fullstack-developer` → `coding` → `default`), OR keep routing strictly in JSON and breakout flags in one minimal `[references]` table. *Test:* schema check confirms zero duplicated harness/model entries across files.
7. **`[ability SKILL.md]` 12-Step State Machine:** Require `intake → size/delegate gate → baseline & contract lock → route resolution → spec → launch → receipt check → wake & evidence verify → independent review → integrate & post-merge verify (or rollback) → cleanup → report`. *Test:* skill checklist includes all 12 steps and blocks launch on dirty base worktree.
8. **`[ability SKILL.md]` External Run Ledger:** Persist a per-Run JSON/MD ledger (Run/Task/Dispatch IDs, base SHA, owned paths, receipt evidence, cycle count, pending HITL `message_id`, verdict) updated at launch, wake, review, and integration. *Test:* after coordinator restart, bot resumes exact IDs from ledger without re-launching.
9. **`[ability SKILL.md]` Reused-Terminal & Race Guard:** Require fresh `worker-start` for model-critical tasks; never backfill `model: null`; track any late-mail auto-follow-up Dispatch with its own receipt/completion gate. *Test:* reused-terminal `model: null` blocks acceptance on a model-critical role.
10. **`[ability SKILL.md]` Bounded Repair & Escalation:** Allow debugger/fix breakout only after a settled worker's verified failure; enforce hard cap of 3 repair/review cycles, then escalate with diff + failing output. *Test:* simulated 3rd failing cycle stops and escalates to owner.
11. **`[ability SKILL.md]` Post-Integration Gate & Rollback:** Record pre-integration `HEAD` SHA; run project checks on merged target tree; on failure, reset/revert to pre-integration SHA and keep failed worktree intact. *Test:* conflicting/failing merge leaves target at pre-integration SHA and child worktree preserved.
12. **`[references]` Hardened `task-spec-template.md`:** Require 6 sections: `Assignment` (objective + base SHA), `Scope & Ownership` (owned paths + explicit Out-of-Scope + frozen interfaces), `Context Pack` (minimal facts/refs; no raw logs/chat history), `Execution Constraints` (native workflow, no nested Orca workers, HITL via `orca orchestration ask`), `Result Contract` (artifact path + exact verification commands + default-FAIL checklist), `Actor Instructions` (full decoded body when breakout). *Test:* lint check confirms all 6 headings exist with no empty placeholders.
13. **`[references]` `harness-invocation.md`:** Maintain verified/unverified invocation table per harness plus each harness's non-interactive/approval behavior. *Test:* every harness row states `verified` or `unverified` and CLI syntax.
14. **`[references]` `antigravity-cli-surface.md`:** Keep generic terminal-surface workaround; purge all selector references, personal data, and session history. *Test:* grep for legacy selector terms and personal identifiers returns 0 hits.
15. **`[install procedure]` Verification & Smoke Suite:** Require 4 post-install smoke checks: (a) ability listed & `SOUL.md` overrides HOME native delegation, (b) `orchestration.json` route + verified receipt + negative test (unavailable model blocks), (c) one worker approval routed via `orca orchestration ask` → owner → `reply`, (d) post-merge verification + clean worktree cleanup. *Test:* all 4 smoke checks recorded as PASS before sign-off.

## Rejected or Contested Ideas
- **Replacing `orchestration.json` with static `references/routes.md`:** Rejected — violates owner decision `[L2:69]`, creates prose drift, and breaks machine validation.
- **Silent harness/model fallback on error:** Rejected — masks broken installs and silently degrades review/coding quality (`[L4:37]`).
- **Decentralized worker-to-worker handoffs:** Rejected — removes single integration owner and breaks auditability (`[S5]`, `[L4:21]`).
- **Blind auto-retries on failed/missing `worker_done`:** Rejected — risks duplicate edits, token blowup (`[S2]`), and clobbered worktrees (`[L4:64]`).
- **Duplicate review (phase-internal native reviewer + breakout opus reviewer):** Contested (`[L1:143]`) — doubles review token cost/latency; defensible for high-risk phases, wasteful for trivial phases. Consider letting phase workers skip internal review when breakout review is active, or triggering breakout review only on high-risk/cross-phase diffs.

## Unresolved Questions
1. **Breakout config home:** Should `breakout: boolean` extend `orchestration.json` schema, or live in kit `references/breakout-policy.md` so `orchestration.json` stays routing-only?
2. **Route reader mechanism:** With EVCrate's `orchestration-mode.cjs` removed, should the kit ship a tiny standalone read-only route resolver script or instruct the coordinator to parse `orchestration.json` directly via `jq`/Node?
3. **Interactive prompt rerouting (`[L7:81]`):** Will native EVCrate commands inside workers reliably obey task-spec prose to replace `AskUserQuestion` with `orca orchestration ask`, or is an explicit harness/command flag needed?
4. **Runtime precedence & namespace (`[L7:82-83]`):** Does Orca's bot runtime prioritize `<bot-home>/SOUL.md` over `<home>/.claude/rules/AGENTS.md`, and is `<bot-home>/skills/evc-orca-coordinator` immune to EVCrate's `evc-` stale-file cleanup?
5. **Duplicate review policy:** Should phase workers suppress internal code review when a breakout opus reviewer is scheduled?
