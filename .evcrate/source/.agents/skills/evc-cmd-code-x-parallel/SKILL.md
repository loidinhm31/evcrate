---
name: "evc-cmd-code-x-parallel"
description: "Execute parallel or sequential phases based on plan structure"
---

# evc-cmd-code-x-parallel

Command Path: $evc-cmd-code-x-parallel

Description: Execute parallel or sequential phases based on plan structure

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
Execute plan: <plan>{{args}}<$evc-cmd-plan>

**IMPORTANT:** Activate needed skills. Ensure token efficiency. Sacrifice grammar for concision.

## Workflow

### 1. Plan Analysis
- Read `plan.md` from given path
- **Check for:** Dependency graph, Execution strategy, Parallelization Info, File Ownership matrix
- **Decision:** IF parallel-executable → Step 2A, ELSE → Step 2B

### 2A. Parallel Execution
1. Parse execution strategy (which phases concurrent/sequential, file ownership)
2. Launch multiple `evc-fullstack-developer` agents simultaneously for parallel phases
   - Pass: phase file path, environment info, file ownership boundaries
3. Wait for parallel group completion, verify no conflicts
4. Execute sequential phases (one agent per phase after dependencies)
5. Proceed to Step 3

### 2B. Sequential Execution
Follow `./.codex/workflows/primary-workflow.md`:
1. Use main agent step by step
2. Read `plan.md`, implement phases one by one
3. Use `evc-project-manager` for progress updates
4. Use `evc-ui-ux-designer` for frontend
5. Run type checking after each phase
6. Proceed to Step 3

### 3. Testing
- Use `evc-tester` for full suite (NO fake data/mocks)
- If fail: `evc-debugger` → fix → repeat

### 4. Code Review (Interactive Cycle)

Call `evc-code-reviewer` subagent: "Review all changes from parallel/sequential execution. Check security, performance, architecture, YAGNI/KISS/DRY. Return score (X/10), critical issues list, warnings list, suggestions list."

Wait for the reviewer's terminal result before assessment or approval. A missing or failed reviewer is an incomplete gate: stop and report; do not replace it.

**Interactive Review-Fix Cycle (max 3 cycles):**

```
cycle = 0
LOOP:
  1. Run `evc-code-reviewer` subagent → wait for its terminal result; get score, critical_count, warnings, suggestions

  2. Run $evc-cmd-review-x-risk --assess-only inline. To pass the active plan, resolve a readable regular file inside the workspace and use $evc-cmd-review-x-risk "" "<plan-path>" --assess-only; never pass a plan directory or raw arguments.
     → On scope error, report it and obtain a valid base ref or abort; do not fabricate a card or advance without one. Reuse a supplied base throughout this cycle.

  3. DISPLAY FULL FINDINGS + SUMMARY TO USER:
     ┌─────────────────────────────────────────┐
     │ Code Review Results: [score]/10         │
     ├─────────────────────────────────────────┤
     │ Critical Issues ([N]): MUST FIX         │
     │  - [issue] at [file:line]               │
     │ Warnings ([N]): SHOULD FIX              │
     │  - [issue] at [file:line]               │
     │ Suggestions ([N]): NICE TO HAVE         │
     │  - [suggestion]                         │
     │ Show-me: [compact visual]              │
     │ Merge Risk Card: [five verdicts]       │
     └─────────────────────────────────────────┘

  4. If cycle >= 3, output "⚠ 3 review cycles completed. Final decision required."
     → request_user_input: "Approve with noted issues" → Step 5; "Abort workflow" → stop. Offer no further fixes or mitigation.

  5. Otherwise use request_user_input (header: "Review"):
     IF critical_count > 0:
       - "Fix critical issues" / "Fix all issues" → implement requested fixes, then step 7
       - "Mitigate risks" → follow step 6
       - "Approve anyway" → proceed to Step 5 with noted issues
       - "Abort" → stop workflow
     ELSE:
       - "Fix warnings/suggestions" → implement selected fixes, then step 7
       - "Mitigate risks" → follow step 6
       - "Approve" → proceed to Step 5
       - "Abort" → stop workflow

  6. Mitigation: run $evc-cmd-review-x-risk inline without --assess-only, with the same base and plan scope. Require explicit confirmation before edits.
     → If declined or no mitigation applied and no new evidence, return to the decision prompt without claiming a change.
     → If only new verification evidence was collected, refresh the assessment and decision prompt without another fix cycle.
     → If mitigation applied, follow step 7.

  7. Re-run `evc-tester` subagent (scoped) → require a passing terminal result, then cycle++ and GOTO LOOP for fresh review and assessment.
     → Stop on failed or incomplete verification.
```

### 5. Project Management & Docs
- If approved: `evc-project-manager` + `evc-docs-manager` in parallel (update plans, docs, roadmap)
- If rejected: fix → repeat

### 6. Onboarding
- Guide user step by step (1 question at a time)

### 7. Final Report
- Summary, guide, next steps
- Ask to commit (use `evc-git-manager` if yes)

**Examples:**
- Parallel: "Phases 1-3 parallel, then 4" → Launch 3 agents → Wait → Launch 1 agent
- Sequential: "Phase 1 → 2 → 3" → Main agent implements each phase
