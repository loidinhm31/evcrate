---
name: "evc-cmd-plan-x-fast"
description: "Plan familiar local work; escalate consequential unknowns"
---

# evc-cmd-plan-x-fast

Command Path: $evc-cmd-plan-x-fast

Description: Plan familiar local work; escalate consequential unknowns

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

## Fast policy
Read the `evc-cmd-plan` command's **Process Flow (Authoritative)** and **Workflow Process** as the lifecycle specification, not a recursive router invocation. Execute it once with this fast policy, including direct invocation. Favor current local evidence and supplied sufficient reports; no external research by default.

- Select/reuse the plan under shared rules; use injected Naming only for new artifacts. Pass the selected path and completed intake to `evc-planner`.
- Keep scope challenge concise. Do not force extra questions or broad discovery when requirements and local patterns suffice.
- Consequential external unknowns require hard-policy analysis or a precise blocker; fast is not permission to assume safety or bypass triggered plan review.
- Delegate authoring only. The route coordinates applicable independent review and final validation; the planner does not repeat them.
- Honor ordinary prompt/auto/off interview policy and trusted caller requirements, including mandatory take validation. Consume existing final-plan validation rather than interview twice.
- Propagate material decisions through the owning planner before readiness, re-entering affected evidence/design/review gates.

## Output
Use `.agents/skills/planning/references/plan-organization.md` and `.agents/skills/planning/references/output-standards.md`: canonical `{plan-dir}/plan.md`, required YAML, overview under 80 lines, linked complete phase files and exact changes/acceptance/verification. No alternate overview filename.

Return final absolute path, evidence/review/validation status and unresolved questions. No implementation, automatic journal or Git action.
