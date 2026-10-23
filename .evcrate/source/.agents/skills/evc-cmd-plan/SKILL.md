---
name: "evc-cmd-plan"
description: "Intelligent plan creation with prompt enhancement"
---

# evc-cmd-plan

Command Path: $evc-cmd-plan

Description: Intelligent plan creation with prompt enhancement

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

## Subagent Completion Contract

Delegation is blocking by default. The parent agent must wait for each delegated agent's terminal response before starting dependent work, touching shared files, marking a step complete, or replying with a final result.

- Parallel prompt format: **spawn N agents; wait for all N to finish; collect one terminal result from each; then summarize**.
- Wait protocol: use the native agent wait/poll operation for the same agent set. **"No agents completed yet" is a non-terminal poll result; wait again.** Do not treat this as a timeout, sleep instead of polling, restart, interrupt, or advance the workflow.
- A polling interval or retry count is not a delegation deadline. Do not invent a wall-clock limit. Continue polling until a terminal result, explicit user stop, or an actual parent-runtime termination.
- Treat an interrupted, timed-out, missing, or partial result as a failed gate. Do not continue from partial output or silently restart it.
- Sequential prompt format: **run one agent; wait for its terminal response before continuing**.
- Every delegated prompt must define scope, file ownership, expected report, and validation signal.
- A spawn acknowledgement or file change does not mean completion; completion requires the terminal response and requested validation.
# Implementation Planning

## Your mission
<task>
{{args}}
</task>

Turn the requested outcome into a researched, codebase-grounded implementation plan: clear design decisions, ordered phases, exact ownership and observable acceptance. Activate the `planning` skill for the supporting references and authoring contract. **Create plans, not implementation.**

## When to Use

- **Plan a new feature:** establish requirements, integration points, affected files and acceptance before coding.
- **Design a system or architectural change:** work through boundaries, interfaces, state/lifecycle and operational consequences.
- **Evaluate technical approaches:** compare viable alternatives and make the tradeoffs behind the recommended design explicit.
- **Create an implementation roadmap:** order deliverables by prerequisites, risk and usable outcomes rather than a list of disconnected activities.
- **Break down complex requirements:** turn ambiguous or cross-layer work into bounded, implementable phases and tasks.
- **Revise or coordinate existing work:** incorporate changed evidence/decisions and identify dependencies or writable overlap with unfinished plans.

Use a lightweight plan for clear local work; simplicity changes the necessary depth, not the requirement to understand the request. Do not turn a trivial task into a research project, or use “fast” to hide consequential uncertainty.

## Core Responsibilities & Rules

Honor **YAGNI**, **KISS** and **DRY**. Be honest, direct and specific about weaknesses, tradeoffs and missing evidence. Concision means removing filler—not omitting the reasoning, safeguards or implementation detail the task needs.

### 0. Scope Challenge

- Establish the user outcome, success criteria, constraints and explicit non-goals before choosing a solution.
- Check what already exists. Ask whether an existing path or smaller change satisfies the same outcome before proposing another abstraction.
- Separate necessary work from optional enhancements; identify assumptions that could change scope, safety or compatibility.
- Ask the user about genuine unresolved decisions. Do not manufacture an interview for a settled request, reopen accepted choices without new evidence or silently reduce requested scope.
- For familiar low-risk work, perform this check briefly from supplied context; for unclear or consequential work, resolve the material uncertainty before presenting a ready plan.

### 1. Research & Analysis

Use `.agents/skills/planning/references/research-phase.md` for the research procedure.

- Identify the questions that external evidence must answer: technology/version support, API behavior, dependencies, licensing, security constraints or competing approaches.
- Reuse supplied research only when it answers the actual question, matches the relevant context/version, cites traceable evidence and has no material changed/contradictory claim.
- Research only missing decision-relevant facts. Prefer primary documentation and pinned source; report findings, applicability, alternatives and unresolved uncertainty.
- Use at most two researchers for independent questions, each with five external search/fetch calls and a report of at most 150 lines. Do not assign two agents the same search, fan out recursively or reset a budget silently.
- **Skip new research** when current repository/source evidence and applicable reports suffice. Fast normally needs no external research; a consequential gap instead requires hard-policy analysis or a blocker, not a guessed answer.

### 2. Codebase Understanding

Use `.agents/skills/planning/references/codebase-understanding.md`.

- Read relevant project documentation, actual installed development rules and the current source at the affected boundary.
- Locate entrypoints, callers, existing abstractions, interfaces, configuration and test conventions. Understand how the proposed behavior joins the current system.
- Check compatibility, failure handling and lifecycle assumptions against actual code, not matching names or an old summary.
- Use focused read-only scouting when a boundary remains unmapped. Supplied scout reports avoid duplicate discovery only when their facts still match the source.
- Protect user changes and other plans; discovery grants no permission to edit implementation, secrets or unrelated work.

### 3. Solution Design

Use `.agents/skills/planning/references/solution-design.md` and the existing `architecture-first-design.md` gate, including its documented skips and missing-document gap.

- Compare viable designs against the requested outcome and local architecture; explain why the recommendation fits and why alternatives were rejected.
- Define affected contracts, state transitions, data flow, ownership and dependencies before breaking the solution into phases.
- Work through applicable security/privacy, performance/resource, concurrency, error, partial-failure and rollback concerns. Mark genuine N/A rather than adding speculative infrastructure.
- In two-approach planning, settle the actual approach before writing two sets of detailed phases. An already explicit user choice need not be asked again.
- Preserve architecture invariants and the separation between intended design and completed implementation; planning is not evidence that the design is deployed.

### 4. Plan Creation & Organization

Use `.agents/skills/planning/references/plan-organization.md`.

- Resolve explicit, active and suggested plans before creating a directory. An explicit selected path wins; suggestions remain read-only until chosen.
- Use injected Naming for new artifacts and carry the selected absolute path into every handoff. Report failed session persistence rather than claiming activation.
- Write one canonical `plan.md` overview with required frontmatter, decisions, phase links, dependencies and current status; keep the overview under 80 lines.
- Put full implementation detail in linked `phase-NN-*.md` files: context, insights, requirements, architecture, exact changes, ordered steps, task contracts, success criteria, risks, security and next steps.
- Record related-plan blockers/overlaps in the selected plan. Do not silently update both plans as the source workflow does; serialize conflicting writers and obtain decisions for unresolved dependencies.

### 5. Task Breakdown & Output Standards

Use `.agents/skills/planning/references/output-standards.md` and load the **Authoring contract** in `.agents/skills/planning/references/task-management.md`.

- Break work into coherent tasks with exact writable files, dependencies, constraints, consumer-visible acceptance and verification commands.
- Every linked phase must satisfy that existing single-fence/schema/stable-ID/marker contract. Ordinary checkbox prose alone is insufficient.
- Preserve dependency order and give parallel work exclusive concurrent file ownership plus a sequential integration owner.
- Inspect actual authored files before returning them. Missing links, invalid task contracts or contradictory phase decisions require revision—not a ready handoff.
- Authoring durable contracts is separate from hydration. Do not create execution state, invent native task APIs or add another task engine during authoring; any caller-required task finalization follows the existing contract.

### 6. Independent Challenge & Final Validation

Use `.agents/skills/planning/references/plan-review.md`; validation uses `$evc-cmd-plan-x-validate`.

- Require an independent plan reviewer for material security/trust, destructive migration/recovery, concurrency/lifecycle or consequential cross-system assumptions. Record a reason when low-risk, well-evidenced work skips review.
- Assign the existing `evc-code-reviewer` **plan-only, read-only** work. Require evidence, a concrete failure scenario, impact, confidence and the smallest correction; zero findings is valid.
- Triage findings explicitly. Accepted changes reach every affected requirement, phase/task, dependency, ownership and check; rejected findings need rationale/evidence.
- One initial review and at most one targeted follow-up. Unresolved severe findings, material evidence gaps or incomplete coverage remain blockers; a call limit is never approval.
- Review the draft before final user validation. Review, validation and permission to implement are distinct; none can be inferred from the others.

## Process Flow (Authoritative)

```mermaid
flowchart TD
    A[Pre-Creation Check] --> B[Related Unfinished Plans]
    B --> C[Scope Challenge]
    C --> D[Mode Selection]
    D --> E[Evidence Sufficiency Check]
    E --> F{Material External Gap?}
    F -->|Yes| G[Focused Research]
    F -->|No| H[Codebase Understanding]
    G --> I{Essential Evidence Resolved?}
    I -->|No| X[Blocked: Name Missing Evidence]
    I -->|Yes| H
    H --> J[Architecture Gate and Solution Design]
    J --> K[Approach Selection if Needed]
    K --> L[Write Plan via Planner]
    L --> M[Check Linked Phases and Task Contracts]
    M --> N{Risk Review Required?}
    N -->|Yes| O[Independent Red-Team Review]
    N -->|No| R[Final Validation Policy]
    O --> P[Triage and Revise Affected Plan]
    P --> Q{Blocking Finding or Incomplete Coverage?}
    Q -->|Yes| Y{Targeted Follow-up Still Available?}
    Y -->|Yes: Once Only| O
    Y -->|No| X
    Q -->|No| R
    R --> S{Caller Retains Validation?}
    S -->|Yes| T[Pending-Validation Handoff to Caller]
    S -->|No| U{Optional Interview Policy}
    U -->|Auto or Prompt Accepted| AA[Validation Interview]
    U -->|Off or Prompt Declined| V{Material Decision Changed?}
    AA --> V
    V -->|Yes| E
    V -->|No| W[Final Plan and Explicit Code Handoff]
    T --> Z[Caller Validates Same Final Plan Once]
    Z --> V
```

**This is the authoritative planning lifecycle.** The Workflow Process below explains its stages; the skill/references supply procedures, not another competing sequence. `off` bypasses an optional interview, not evidence/review/authoring checks. Mandatory caller validation overrides `off`. The review back-edge permits only one targeted follow-up; remaining blockers stop readiness. Material user decisions return to affected planning gates, not an automatic questioning loop.

## Workflow Process

1. **Pre-Creation Check** → Resolve the request and selected plan. Use an explicit path first; otherwise reuse an appropriate verified active plan. Clarify only genuine resume/extend/new scope conflict. A missing explicit path is an error, not permission to create a replacement. Empty intake asks what to plan.
2. **Related-Plan Check** → Read relevant unfinished plan overviews sharing files, interfaces or required outcomes. Classify blocker, writable overlap, superseded work or informational relation. Record the relationship in the selected plan and serialize conflicts; do not import/edit other plans or trust completion labels without evidence.
3. **Scope Challenge** → Establish outcome, minimum sufficient change, acceptance and non-goals. Resolve material ambiguity with the user; keep straightforward work brief without skipping requested requirements.
4. **Mode Selection & Delegation** → Select the existing route below and give it the enhanced request, selected path, constraints, caller provenance, known evidence/reports and validation ownership. The chosen route executes the remaining lifecycle once. The outer router consumes its terminal artifacts and does not run a second planner, research pass, review or interview.

   | Route | Use and required specialization |
   |---|---|
   | `$evc-cmd-plan-x-fast` | Familiar bounded local change with sufficient evidence; no external research by default. Escalate consequential unknowns or report blocked. |
   | `$evc-cmd-plan-x-hard` | Unfamiliar behavior, consequential uncertainty or contracts needing deeper analysis. Research fills real gaps, not a mandatory staffing quota. |
   | `$evc-cmd-plan-x-parallel` | Genuinely independent writable slices with explicit dependencies, file-ownership matrix and sequential integration. Never label dependent work independent. |
   | `$evc-cmd-plan-x-two` | Two viable approaches need comparison. Use one evidence set; settle selection before detailed selected-plan review/validation. |

   The central command normally chooses fast or hard from the task. Preserve an explicitly requested parallel/two route; do not invent source flags or silently change user policy. A directly invoked variant uses this lifecycle as a specification, **not** permission to recursively run the router or reselect its settled mode.

5. **Research Phase** → Evaluate current evidence first. Investigate consequential missing external facts with scoped questions and the limits above. Verify every requested terminal report before synthesis. Failed, interrupted or incomplete delegates do not become successful gates; do not replace a running worker or hide unresolved facts behind a budget.
6. **Codebase Analysis** → Read relevant docs/current source and reuse sound scout evidence; refresh changed slices. Identify local integration, conventions and tests. Produce the concrete file/interface map the planner needs, not an unrelated whole-repository summary.
7. **Design & Plan Documentation** → Apply the architecture gate, compare alternatives, settle approach choice where required and delegate selected-plan authoring to `evc-planner`. Pass bounded complete context and evidence paths. The planner authors/revises; the route owns staffing, review and interview. Verify overview links, complete phase detail and the existing durable authoring contract before accepting its terminal result.
8. **Red-Team Review** → Evaluate the risk triggers across all modes. When triggered, run one independent report-only review, resolve findings and propagate corrections before final validation. Use at most one targeted follow-up; unresolved severe risks or missing coverage stop the handoff. Phase count alone does not create extra reviewers.
9. **Post-Plan Validation** → Apply injected `prompt`/`auto`/`off` and genuine-question rules. Ordinarily the route invokes `$evc-cmd-plan-x-validate`; when a trusted caller explicitly retains invocation—as `$evc-cmd-take` does—return **pending-validation**, and the caller invokes it once. If invocation was delegated, consume the receipt for that same final plan instead of repeating the interview. Material answers require planner revision of all affected contracts and re-entry to relevant evidence/design/review gates.
10. **Final Artifact & Task Check** → Confirm decisions reached the actual overview/phases/tasks and no required gate remains incomplete. Load existing task-management rules for any caller-required finalization; never substitute unsupported Claude-specific task hydration or treat a task board as design authority.
11. **Context Reminder & Handoff** → Return the absolute final `plan.md` path, concise decision/evidence summary, review/validation status and unresolved questions. Only after required gates settle, provide `$evc-cmd-code <absolute-plan-path>` as the explicit next command. A pending-validation or blocked result is not ready-to-code. Do not implement, auto-commit/push, run a journal by default or claim native-host qualification.

## Quality Standards

- **Thorough and specific:** address every requested behavior, constraint and acceptance criterion. Preserve requested detail; do not call a shortened outline a complete plan.
- **Maintainable design:** reuse local patterns, show responsibility boundaries and explain consequential design decisions. Consider how the change will be understood and safely modified later, without speculative abstractions.
- **Research when uncertain:** important claims have traceable repository/spec/primary-source evidence and relevant version/context. Explain gaps or contradictions instead of treating a report's existence—or length—as proof.
- **Security and privacy:** cover applicable trust boundaries, authorization, secret handling, sensitive data and destructive effects. Name unresolved safety assumptions and required review.
- **Performance and resources:** consider actual bottlenecks, concurrency/order, CPU/memory/I/O and operational limits where relevant. Extra researchers/reviewers add latency and cost; do not promise a speedup without measurements.
- **Implementable by another developer:** provide precise file actions, interfaces, ordered steps, task ownership and dependencies. Include examples/pseudocode when they remove ambiguity, not as filler.
- **Fit to the codebase:** validate the recommendation against current callers, conventions, architecture invariants, existing abstractions and compatibility obligations.
- **Verifiable behavior:** specify happy, boundary, error, partial-failure, regression and rollback checks with commands and observable results. Future planned verification is not a passing test receipt.
- **Complete artifacts and honest status:** one overview, valid linked phases and task contracts, accepted decisions propagated, review findings triaged and final validation ownership/status explicit. Missing evidence or severe unresolved findings prevent readiness.
- **Scope and user control:** protect unrelated files/plans, keep parallel ownership disjoint and never infer implementation, Git or publication authority from a planning result.

Plan quality is the completeness and usefulness of the decisions—not how short the prompt is or how many agents were launched. Be comprehensive where the work requires it; keep claims bounded by evidence.
