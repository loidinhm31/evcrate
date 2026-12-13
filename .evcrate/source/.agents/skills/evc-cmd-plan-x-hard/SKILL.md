---
name: "evc-cmd-plan-x-hard"
description: "Research, analyze, and create an implementation plan"
---

# evc-cmd-plan-x-hard

Command Path: $evc-cmd-plan-x-hard

Description: Research, analyze, and create an implementation plan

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
