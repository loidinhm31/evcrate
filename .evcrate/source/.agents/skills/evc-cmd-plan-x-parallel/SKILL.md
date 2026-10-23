---
name: "evc-cmd-plan-x-parallel"
description: "Create detailed plan with parallel-executable phases"
---

# evc-cmd-plan-x-parallel

Command Path: $evc-cmd-plan-x-parallel

Description: Create detailed plan with parallel-executable phases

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
Activate the `planning` skill.

## Your mission
<task>
{{args}}
</task>

## Parallel policy
Read the `evc-cmd-plan` command's **Process Flow (Authoritative)** and **Workflow Process** as the lifecycle specification, not a recursive router invocation. Execute it once with this parallel policy. Parallel is an ownership/dependency design, not an instruction to inflate research or split dependent work artificially.

- Select/reuse the plan under shared rules; pass its path, constraints, evidence and caller provenance to each delegate.
- Reuse sufficient local/scout/research evidence. Investigate only material external gaps under the shared maximum-two/five-external-call/concise-report policy; collect all requested terminal results before synthesis.
- Give `evc-planner` one evidence set and explicit architecture/interface constraints. Author actual disjoint concurrent slices and their sequential prerequisites/integration.
- The route coordinates risk-triggered independent plan review, triage and final validation under shared policy, including mandatory take requirements. No duplicated nested interviews/research/review.

## Ownership requirements
- Exact writable files and acceptance per phase; concurrent phases must have no writable overlap.
- A dependency graph and ownership matrix identify prerequisites, eligible parallel groups and one integration owner.
- Shared contracts are settled before concurrent implementation. Dependencies and integration remain sequential; do not label a backend independent of an unfinished required schema.
- Sequential phases may reuse a file only with explicit ordering and ownership transfer. If useful independent work cannot be proven, return a sequential plan rather than fictional parallelism.

## Output
Use shared plan organization/output standards: canonical `{plan-dir}/plan.md`, required YAML and overview under 80 lines. Link complete phase files, each with parallelization info, related files, explicit ownership, conflict prevention, implementation steps, acceptance and checks.

Overview includes dependency graph, execution groups and ownership matrix. Preserve exact local contracts; no new runtime/scheduler/flags. Return final absolute path, evidence/review/validation status and unresolved questions. **Do not implement.**
