---
name: "evc-cmd-plan-x-parallel"
description: "Create detailed plan with parallel-executable phases"
argument-hint: "[task]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-plan-x-parallel`. Do not split, normalize, or discard it; arguments are ordinary task data.

Read the mandatory documentation ownership policy at `@evcrate/workflows/documentation-management.md`. The workflow list below is navigation, not a preload instruction. Follow the canonical command's read conditions.

## Available workflow assets

- `@evcrate/workflows/development-rules.md`
- `@evcrate/workflows/documentation-management.md`
- `@evcrate/workflows/orchestration-protocol.md`
- `@evcrate/workflows/primary-workflow.md`

Activate the `evc-planning` skill.

## Your mission
<task>
$ARGUMENTS
</task>

## Parallel policy

Run the active installed orchestration protocol's preflight for each delegated role. Return orchestration blockers unchanged; do not retry or start dependent work.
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
