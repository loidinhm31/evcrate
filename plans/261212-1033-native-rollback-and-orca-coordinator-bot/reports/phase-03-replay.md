# Phase 03 replay report

- Date: 2026-12-12. Baseline `B=3614318cf~1`. Edits limited to `.evcrate/source/.claude/**`; no projection rebuild (phase 05).

## Bucket A pre-check

- Orca range (`B..8ce399a6`) = 65 canonical files: 15 agents, 41 bucket A, 5 bucket B, 3 bucket C, 1 added selector.
- Kept non-Orca hunks: agent `description:` frontmatter; hook payload guard (`hooks/dev-rules-reminder.cjs`, the only bucket A file differing from `B`).
- All other removed hunks are Orca delegation text.
- `evc-copywriter`, `evc-database-admin`, `evc-journal-writer`, `evc-researcher`: the only Orca-range change is `description:`, so they equal HEAD (no diff).

## Merge method

- Bucket B: per-file `git merge-file` (ours=`B`, base=`8ce399a6`, theirs=`c74b053f`). One conflict: `evc-cmd-code.md` review completion gate (resolved: baseline wait-loop wording + merge-risk ordering).
- Bucket C: same method with `c5ca330e~1` / `c5ca330e`; no conflicts.

## Behavior checklist

| File | Items | Status |
|---|---|---|
| `evc-cmd-code.md` | assess-only + plan arg, scope error, Show-me/card rows, cycle>=3, Mitigate, mitigation flow, tester + cycle++, Fix warnings flow, base reuse, gate order | [x] |
| `evc-cmd-code-x-auto.md` | Merge Risk Gate, High prompt, mitigation -> tester -> re-review, manual fix restart, approve-with-issues -> gate, scope error, still-High choices, no answer = stop, status lines, validation, Step 5 precondition | [x] |
| `evc-cmd-code-x-no-test.md` | assess-only, fix-critical reassess without tests, single-pass mitigation, weak Verification note | [x] |
| `evc-cmd-code-x-parallel.md` | 7-step Step 4 (assess, display, cap, decision, mitigation, tester + cycle++) | [x] |
| `evc-cmd-cook.md` | `/evc-cmd-review-x-risk` bullet | [x] |

## Hunk map (`git show c74b053f`)

80 non-blank `+` lines: 65 verbatim, 14 reworded via wording table, 1 manual merge (gate). Unmapped: 0. Line numbers refer to the result files.

| File | c74b053f hunk | Verbatim at | Reworded at |
|---|---|---|---|
| `evc-cmd-code-x-auto.md` | `-93,16 +93,17` | L109 | L99, L106 |
| `evc-cmd-code-x-auto.md` | `-112,22 +113,37` | L119-120, L123, L126, L128-132, L134, L136-137, L139, L144-145, L147, L149 | L133, L135 |
| `evc-cmd-code-x-auto.md` | `-144,7 +160,7` | L166 | - |
| `evc-cmd-code-x-auto.md` | `-187,7 +203,7` | L209 | - |
| `evc-cmd-code-x-no-test.md` | `-74,12 +74,18` | L87-89, L91 | L80, L85 |
| `evc-cmd-code-x-no-test.md` | `-92,16 +98,24` | L104-105, L108, L110-111, L119-121 | - |
| `evc-cmd-code-x-parallel.md` | `-41,14 +41,19` | L51-52, L54 | L42, L49 |
| `evc-cmd-code-x-parallel.md` | `-58,32 +63,32` | L64-65, L68-69, L71, L73-75, L78, L80, L83-86 | L88-89 |
| `evc-cmd-code.md` | `-89,16 +89,19` | L108-109, L111 | L106 L99 (manual merge) |
| `evc-cmd-code.md` | `-111,22 +114,31` | L124-125, L128-129, L131, L135, L144-145, L147 | L140, L146, L148 |
| `evc-cmd-cook.md` | `-118,6 +118,7` | L121 | - |

## Reworded lines (c74b053f -> result)

- `evc-cmd-code-x-auto.md` L99
  - was: Verify the reviewer's terminal result before assessment or advancement. Propagate orchestration blockers unchanged; do not replace a missing or failed reviewer.
  - now: Wait for the reviewer's terminal result before assessment or advancement. A missing or failed reviewer is an incomplete gate: stop and report; do not replace it.
- `evc-cmd-code-x-auto.md` L106
  - was: 1. Run preflight and evc-code-reviewer → verify terminal result; get score, critical_count, warnings, suggestions
  - now: 1. Run `evc-code-reviewer` subagent → wait for its terminal result; get score, critical_count, warnings, suggestions
- `evc-cmd-code-x-auto.md` L133
  - was: - If files changed, run preflight and scoped `evc-tester`; require a verified passing terminal result. Invalidate the prior review approval and return to the Step 4 reviewer loop without resetting its auto-fix counter. After review resolves again, run `/evc-cmd-review-x-risk --assess-only` with the same scope and display the refreshed brief before deciding whether to proceed.
  - now: - If files changed, re-run `evc-tester` subagent (scoped); require a passing terminal result. Invalidate the prior review approval and return to the Step 4 reviewer loop without resetting its auto-fix counter. After review resolves again, run `/evc-cmd-review-x-risk --assess-only` with the same scope and display the refreshed brief before deciding whether to proceed.
- `evc-cmd-code-x-auto.md` L135
  - was: - Propagate orchestration blockers unchanged; stop on failed verification or unresolved reassessment. Low/Medium after reassessment can proceed; if still High after the mitigation attempt, offer only **Proceed to commit anyway** or **Abort workflow**. Do not reuse review or mitigation approval.
  - now: - Stop on failed or incomplete verification or unresolved reassessment. Low/Medium after reassessment can proceed; if still High after the mitigation attempt, offer only **Proceed to commit anyway** or **Abort workflow**. Do not reuse review or mitigation approval.
- `evc-cmd-code-x-no-test.md` L80
  - was: Verify the reviewer's terminal result before assessment or approval. Propagate orchestration blockers unchanged; do not replace a missing or failed reviewer.
  - now: Wait for the reviewer's terminal result before assessment or approval. A missing or failed reviewer is an incomplete gate: stop and report; do not replace it.
- `evc-cmd-code-x-no-test.md` L85
  - was: 1. Run preflight and evc-code-reviewer → verify terminal result; get score, critical_count, warnings, suggestions
  - now: 1. Run `evc-code-reviewer` subagent → wait for its terminal result; get score, critical_count, warnings, suggestions
- `evc-cmd-code-x-parallel.md` L42
  - was: Verify the reviewer's terminal result before assessment or approval. Propagate orchestration blockers unchanged; do not replace a missing or failed reviewer.
  - now: Wait for the reviewer's terminal result before assessment or approval. A missing or failed reviewer is an incomplete gate: stop and report; do not replace it.
- `evc-cmd-code-x-parallel.md` L49
  - was: 1. Run preflight and evc-code-reviewer → verify terminal result; get score, critical_count, warnings, suggestions
  - now: 1. Run `evc-code-reviewer` subagent → wait for its terminal result; get score, critical_count, warnings, suggestions
- `evc-cmd-code-x-parallel.md` L88
  - was: 7. Run preflight and scoped evc-tester → require a verified passing terminal result, then cycle++ and GOTO LOOP for fresh review and assessment.
  - now: 7. Re-run `evc-tester` subagent (scoped) → require a passing terminal result, then cycle++ and GOTO LOOP for fresh review and assessment.
- `evc-cmd-code-x-parallel.md` L89
  - was: → Propagate orchestration blockers unchanged; stop on failed verification.
  - now: → Stop on failed or incomplete verification.
- `evc-cmd-code.md` L106
  - was: 1. Run preflight and evc-code-reviewer → verify terminal result; get score, critical_count, warnings, suggestions
  - now: 1. Run `evc-code-reviewer` subagent → wait for its terminal result; get score, critical_count, warnings, suggestions
- `evc-cmd-code.md` L140
  - was: - "Fix warnings/suggestions" → implement fixes, run preflight and scoped evc-tester, require a verified passing terminal result, cycle++, GOTO LOOP. Stop on failure; propagate orchestration blockers unchanged.
  - now: - "Fix warnings/suggestions" → implement fixes, re-run `evc-tester` subagent (scoped), require a passing terminal result, cycle++, GOTO LOOP. Stop on failed or incomplete verification.
- `evc-cmd-code.md` L146
  - was: → If applied, run preflight and scoped evc-tester, require a verified passing terminal result, then cycle++ and GOTO LOOP for fresh review and assessment.
  - now: → If applied, re-run `evc-tester` subagent (scoped), require a passing terminal result, then cycle++ and GOTO LOOP for fresh review and assessment.
- `evc-cmd-code.md` L148
  - was: → Propagate orchestration blockers unchanged; stop on failed verification.
  - now: → Stop on failed or incomplete verification.
- `evc-cmd-code.md` L99
  - was: Verify the assigned reviewer's terminal result before running risk assessment, ...
  - now: **Review completion gate:** Stay in the wait loop for the same reviewer until its terminal result arrives before running risk assessment, displaying findings, or asking for approval. A terminal failure, interruption, cancellation, or parent-runtime termination fails the gate; do not invent a score or silently launch a replacement. If the user says to keep waiting, continue polling the same reviewer identity.

## Bucket D rewording

- `evc-cmd-review-x-risk.md` L8, L38; `evc-cmd-git-x-pr.md` L41. `skills/merge-risk/SKILL.md` L33 (plan preflight contract) kept.

## Gate results (implementer run; tester verifies independently)

- `git grep -il orca` in canonical: 6 baseline files + selector (7).
- Orca wording grep vs `B`: no difference. `preflight` grep vs `B`: only `skills/merge-risk/SKILL.md:33` added.
- `orchestration-protocol.md`, `AGENTS.md` equal `B`; "Subagent Completion Contract" present; selector unchanged; no canonical reference to the selector.

## Unresolved questions

- None.
