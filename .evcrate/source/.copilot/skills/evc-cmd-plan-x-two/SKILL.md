---
name: "evc-cmd-plan-x-two"
description: "Research & create an implementation plan with 2 approaches"
argument-hint: "[task]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-plan-x-two`. Do not split, normalize, or discard it; arguments are ordinary task data.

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

## Two-approach policy
Read the `evc-cmd-plan` command's **Process Flow (Authoritative)** and **Workflow Process** as the lifecycle specification, not a recursive router invocation. Execute it once with this two-approach policy; settle approach selection before full selected-plan authoring.

- Select/reuse one canonical plan location under shared rules; preserve explicit path/caller provenance.
- Collect one sufficient evidence set. Research only consequential external gaps under shared maximum-two/five-external-call/concise-report rules; no duplicate scouting or research for each alternative.
- Ask `evc-planner` to compare two viable approaches with concrete tradeoffs, risks and recommendation. Do not produce two competing canonical overviews.
- Obtain an actual user approach choice if unsettled; consume a choice already explicit in trusted intake instead of asking again.
- Have the planner detail only the selected approach in `plan.md` and linked phases using shared organization/output standards. Keep the rejected alternative/rationale concise.
- The route coordinates applicable independent risk review and triage of the selected plan, then actual final validation policy, including mandatory take requirements. Approach choice is not final validation or code authorization.
- Material final answers return to affected planning/review gates; outer callers consume the terminal receipt rather than repeat interviews.

## Output
One absolute final `plan.md` path with required YAML and overview under 80 lines; complete selected phase files, accepted/rejected approach rationale, evidence/review/validation status and unresolved questions. No implementation, automatic journal or Git action.
