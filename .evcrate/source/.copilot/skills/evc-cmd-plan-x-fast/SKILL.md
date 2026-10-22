---
name: "evc-cmd-plan-x-fast"
description: "Plan familiar local work; escalate consequential unknowns"
argument-hint: "[task]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-plan-x-fast`. Do not split, normalize, or discard it; arguments are ordinary task data.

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

## Fast policy
Read the `evc-cmd-plan` command's **Process Flow (Authoritative)** and **Workflow Process** as the lifecycle specification, not a recursive router invocation. Execute it once with this fast policy, including direct invocation. Favor current local evidence and supplied sufficient reports; no external research by default.

- Select/reuse the plan under shared rules; use injected Naming only for new artifacts. Pass the selected path and completed intake to `evc-planner`.
- Keep scope challenge concise. Do not force extra questions or broad discovery when requirements and local patterns suffice.
- Consequential external unknowns require hard-policy analysis or a precise blocker; fast is not permission to assume safety or bypass triggered plan review.
- Delegate authoring only. The route coordinates applicable independent review and final validation; the planner does not repeat them.
- Honor ordinary prompt/auto/off interview policy and trusted caller requirements, including mandatory take validation. Consume existing final-plan validation rather than interview twice.
- Propagate material decisions through the owning planner before readiness, re-entering affected evidence/design/review gates.

## Output
Use `.copilot/skills/evc-planning/references/plan-organization.md` and `.copilot/skills/evc-planning/references/output-standards.md`: canonical `{plan-dir}/plan.md`, required YAML, overview under 80 lines, linked complete phase files and exact changes/acceptance/verification. No alternate overview filename.

Return final absolute path, evidence/review/validation status and unresolved questions. No implementation, automatic journal or Git action.
