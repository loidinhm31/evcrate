---
name: "evc-cmd-plan-x-two"
description: "Research & create an implementation plan with 2 approaches"
---

# evc-cmd-plan-x-two

Command Path: $evc-cmd-plan-x-two

Description: Research & create an implementation plan with 2 approaches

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
