---
name: "evc-cmd-plan-x-hard"
description: "Research, analyze, and create an implementation plan"
argument-hint: "[task]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-plan-x-hard`. Do not split, normalize, or discard it; arguments are ordinary task data.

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

## Hard policy
Read the `evc-cmd-plan` command's **Process Flow (Authoritative)** and **Workflow Process** as the lifecycle specification, not a recursive router invocation. Execute it once with this hard policy, including direct invocation. Deepen analysis for unfamiliar or consequential contracts; hard does not mandate new research when evidence is already sufficient.

- Select/reuse the plan under shared rules; pass its explicit path, constraints and caller provenance to every delegate.
- Read relevant repository conventions and actual source. Reuse sufficient current reports; refresh only unsupported/changed facts, not every report older than three days.
- Apply `research-phase.md`: consequential external gaps only, minimum investigation, maximum two independent researchers per invocation, five external search/fetch calls each, <=150-line reports. Verify all requested terminal artifacts before synthesis.
- Give `evc-planner` bounded complete context and report paths to author the plan, not duplicate discovery/interviews.
- The route records review/skip under `plan-review.md`, coordinates one independent plan reviewer when triggered, and resolves findings before final user validation.
- Apply shared validation policy and mandatory trusted caller requirements (including take), once for the final plan. Material answers return to the planner and affected gates before readiness.

## Output
Use `.copilot/skills/evc-planning/references/plan-organization.md` and `.copilot/skills/evc-planning/references/output-standards.md`: canonical `{plan-dir}/plan.md`, required YAML, overview under 80 lines, linked complete phases. Research/review artifacts belong to the selected plan and remain concise.

Return absolute final plan path, evidence/review/validation status, blockers and unresolved questions. No implementation or automatic Git/journal action.
