---
name: "evc-cmd-fix-x-test"
description: "Run test suite and fix issues"
---

# evc-cmd-fix-x-test

Command Path: $evc-cmd-fix-x-test

Description: Run test suite and fix issues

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
Analyze the skills catalog and activate the skills that are needed for the task during the process.

## Reported Issues:
<issues>{{args}}</issues>

## Workflow
Read `.agents/skills/test/references/test-principles.md` from the active installation before testing. This command requests repair of the reported issues; it does not authorize unrelated changes or weaker test gates. Tester invocations remain bounded validation workers, not product implementers.

Each delegated step is blocking: receive its terminal response and verify the requested evidence before starting dependent work. Missing or partial evidence does not satisfy a gate.

1. Delegate project compilation/typecheck diagnosis to `evc-tester` with operation `run`, reported scope, no source/test/CI edits, project gates, and evidence requirements. Have it report syntax/type errors, commands, and results; it must not repair them.
2. Delegate the relevant project tests to `evc-tester` under the same read-only authority. Preserve compilation blockers and first failures; checks that cannot run remain blocked, not passed.
3. If compilation or tests reveal issues, delegate root-cause investigation to `evc-debugger`; collect its terminal report before choosing repairs.
4. Delegate to `evc-planner` to plan scoped repairs using the diagnosis and test reports; collect its terminal plan.
5. Have the main agent implement that plan within the reported repair scope. Test changes must reflect a justified contract, not merely obtain a passing result; apply the shared principles.
6. Delegate retesting to `evc-tester` with the repaired scope, required regression gates, and read-only `run` authority; collect fresh evidence without erasing earlier failures.
7. Delegate to `evc-code-reviewer` and collect the review of the changes and requirements.
8. For remaining failures, return to diagnosis and the scoped repair pipeline. If prerequisites or authorization block repair, report that limit instead of weakening checks or claiming success.
9. Summarize actual changes, first failures and retests, per-check outcomes, remaining risks, and relevant next steps.
