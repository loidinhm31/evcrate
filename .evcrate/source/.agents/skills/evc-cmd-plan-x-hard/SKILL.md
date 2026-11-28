---
name: "evc-cmd-plan-x-hard"
description: "Research, analyze, and create an implementation plan"
---

# evc-cmd-plan-x-hard

Command Path: $evc-cmd-plan-x-hard

Description: Research, analyze, and create an implementation plan

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Activate the `planning` skill.

## Your mission
<task>
{{args}}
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
Use `.agents/skills/planning/references/plan-organization.md` and `.agents/skills/planning/references/output-standards.md`: canonical `{plan-dir}/plan.md`, required YAML, overview under 80 lines, linked complete phases. Research/review artifacts belong to the selected plan and remain concise.

Return absolute final plan path, evidence/review/validation status, blockers and unresolved questions. No implementation or automatic Git/journal action.
