---
name: "evc-cmd-code-x-parallel"
description: "Execute parallel or sequential phases based on plan structure"
argument-hint: "[plan-path]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-code-x-parallel`. Do not split, normalize, or discard it; arguments are ordinary task data.

Read the mandatory documentation ownership policy at `@evcrate/workflows/documentation-management.md`. The workflow list below is navigation, not a preload instruction. Follow the canonical command's read conditions.

## Available workflow assets

- `@evcrate/workflows/development-rules.md`
- `@evcrate/workflows/documentation-management.md`
- `@evcrate/workflows/orchestration-protocol.md`
- `@evcrate/workflows/primary-workflow.md`

Execute plan: <plan>$ARGUMENTS</evc-cmd-plan>

**IMPORTANT:** Activate needed skills. Ensure token efficiency. Sacrifice grammar for concision.

Run the active installed orchestration protocol's preflight before each wave and all follow-on roles. Return orchestration blockers with the original evidence and IDs; do not retry or dispatch dependents.

## Workflow

### 1. Plan Analysis
- Read `plan.md` from given path
- **Check for:** Dependency graph, Execution strategy, Parallelization Info, File Ownership matrix
- **Decision:** IF parallel-executable → Step 2A, ELSE → Step 2B

### 2A. Parallel Execution
1. Parse execution strategy (which phases concurrent/sequential, file ownership)
2. Assign the `evc-fullstack-developer` role to each independent phase through the selected backend.
   - Pass: phase file path, environment info, file ownership boundaries
3. Wait for parallel group completion, verify no conflicts
4. Execute sequential phases (one agent per phase after dependencies)
5. Proceed to Step 3

### 2B. Sequential Execution
Follow `./.copilot/evcrate/workflows/primary-workflow.md`:
1. Use main agent step by step
2. Read `plan.md`, implement phases one by one
3. Use `evc-project-manager` for progress updates
4. Use `evc-ui-ux-designer` for frontend
5. Run type checking after each phase
6. Proceed to Step 3

### 3. Testing
- Use `evc-tester` for full suite (NO fake data/mocks)
- Only verified test failures from a completed `evc-tester` result enter `evc-debugger` → fix → retest.

### 4. Code Review (Interactive Cycle)

Call `evc-code-reviewer` subagent: "Review all changes from parallel/sequential execution. Check security, performance, architecture, YAGNI/KISS/DRY. Return score (X/10), critical issues list, warnings list, suggestions list."

Verify the reviewer's terminal result before assessment or approval. Propagate orchestration blockers unchanged; do not replace a missing or failed reviewer.

**Interactive Review-Fix Cycle (max 3 cycles):**

```
cycle = 0
LOOP:
  1. Run preflight and evc-code-reviewer → verify terminal result; get score, critical_count, warnings, suggestions

  2. Run /evc-cmd-review-x-risk --assess-only inline. To pass the active plan, resolve a readable regular file inside the workspace and use /evc-cmd-review-x-risk "" "<plan-path>" --assess-only; never pass a plan directory or raw arguments.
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
     → user input: "Approve with noted issues" → Step 5; "Abort workflow" → stop. Offer no further fixes or mitigation.

  5. Otherwise use user input (header: "Review"):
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

  6. Mitigation: run /evc-cmd-review-x-risk inline without --assess-only, with the same base and plan scope. Require explicit confirmation before edits.
     → If declined or no mitigation applied and no new evidence, return to the decision prompt without claiming a change.
     → If only new verification evidence was collected, refresh the assessment and decision prompt without another fix cycle.
     → If mitigation applied, follow step 7.

  7. Run preflight and scoped evc-tester → require a verified passing terminal result, then cycle++ and GOTO LOOP for fresh review and assessment.
     → Propagate orchestration blockers unchanged; stop on failed verification.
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
