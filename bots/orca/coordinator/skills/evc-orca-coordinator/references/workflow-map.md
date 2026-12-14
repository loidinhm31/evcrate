# Workflow map

Each EVCrate lifecycle as role steps and owner gates. Every role step goes through steps 1–12 of [SKILL.md](../SKILL.md): route, spec, launch or native subagent, evidence. "Source" names the command section a lifecycle mirrors; read that command when a detail is missing here.

Rules for all lifecycles:

- A step starts only on the verified result of the step before it.
- Ask owner gates with the harness's question tool; typing the question in a reply is enough only when that [tool is missing](harness-invocation.md#owner-question-tool). Silence, a timeout or a worker's opinion is not approval.
- Record each decision in the run ledger.

## Routing patterns

Classify a lifecycle, a standalone command or a new `evc-cmd-*` by what it changes.

| Pattern | Covers | You (inline) | Project bot | `orchestration.json` workers |
|---|---|---|---|---|
| A, read-only check | `test`, `scout`, `review-x-codebase`, `review-x-risk --assess-only` | Scope, gates, ledger | Never tests or reviews; optional `--type question` for context | `evc-tester`, `evc-code-reviewer`, `evc-scout` |
| B, code change | `code` implement step, `code, parallel`, `code, auto`, `code, no tests`, `cook`, fix edits, risk mitigation | Intake, ownership, worktrees, gates, merge and rollback | Implements, repairs, applies approved mitigation | Test, debug, review, project, docs and git roles; `evc-fullstack-developer` without a project bot or on approved fallback |
| C, plan, docs, git, meta | `plan`, `brainstorm`, `docs`, `git-*`, `journal` | Intake, gates | Optional read-only `--type question` advisor | Researcher, planner, docs, git and journal roles |

In Pattern B, "project bot" means one that passes discovery in [project-bot-implementor](project-bot-implementor.md), with a route `mode` other than `native`; that file holds the commands.

## code

Source: `evc-cmd-code`, sections "Step 0: Plan Detection & Phase Selection" to "Step 5: Finalize". One plan phase per run.

| # | Step | Role | Gate to pass |
|---|---|---|---|
| 1 | Select the phase, extract tasks, list blockers | inline | Owner settles real ambiguities |
| 2 | Implement: give it the phase file, owned paths and frozen interfaces | `bot:<orcaBotName>` (Pattern B) or `evc-fullstack-developer` (no project bot, or approved fallback) | Diff inside owned paths, compile check passes |
| 3 | Test the scope | `evc-tester` | All scoped tests pass. A verified failure goes to `evc-debugger`, repair, retest |
| 4 | Review, then merge risk in the same review worker | `evc-code-reviewer` | Terminal report: score, critical, warnings, suggestions, Show-me, Merge Risk Card |
| 5 | Owner decision | owner | Explicit answer |
| 6 | Finalize | `evc-project-manager` and `evc-docs-manager` | Both succeed |
| 7 | Commit | `evc-git-manager` | Only when the owner asks |

Do not give step 2 to `/evc-cmd-code`: it would run its own tester and reviewer.

**Step 4.** After the review, the same worker runs `/evc-cmd-review-x-risk <base-sha> <plan-file> --assess-only` in its harness's form ([harness-invocation](harness-invocation.md)). `<plan-file>` is a readable file such as `plan.md` or the phase file, never a folder. The worker writes only its review report, at the path the spec assigns, and the risk report under `plans/reports/`. One reviewer per cycle.

**Step 5.** Show score, findings with `file:line`, test count, Show-me visual and the five risk verdicts. Offer:

- With critical issues: Fix critical issues / Fix all issues / Mitigate risks / Approve anyway / Abort.
- Without: Approve / Fix warnings or suggestions / Mitigate risks / Abort.
- From cycle 3 on: only Approve with noted issues / Abort.

**Fix loop.** Fix goes back to steps 2 → 3 → 4 and adds one cycle.

**Mitigate.** One `evc-fullstack-developer` step runs `/evc-cmd-review-x-risk` without `--assess-only`, same base and plan file. Its owned paths are the phase's owned paths and its new risk report under `plans/reports/`. Its spec says: do not use your own question tool; send the proposed edits and their files with `orca orchestration ask`, and edit only after a `reply` that approves them. You get that approval from the owner in the bot chat. Then:

- edits applied: test and review again, which adds one cycle;
- declined or nothing changed: return to the decision, no cycle added;
- only new evidence collected: refresh the risk card, no fix cycle.

With a project bot, the mitigation step goes to it instead: it proposes edits by `reply`, never `orca orchestration ask`, and you answer with `reply` after the owner decides.

**Step 6.** The two run in parallel on separate files: project manager owns plan status and roadmap, docs manager owns the other docs. Then report onboarding needs (keys, environment variables, configuration).

Unlike the native command, nothing is committed until the owner asks, apart from a project bot's own worktree commit.

**With a project bot**, its branch is merged after the step 5 approval and before step 6, so finalize sees the code. The step 5 question says that approving merges the branch. That approval covers the bot's commit and the `merge --no-ff` commit; nothing is pushed.

## code, no tests

Source: `evc-cmd-code-x-no-test`, "Step 3: Code Review & Approval" and "Step 4: Finalize". Only when the owner asks. Differences from **code**:

- No tester and no delegated verification. The risk card states the missing test evidence.
- With critical issues: Fix critical + approve / Mitigate risks / Approve anyway / Abort. Without: Approve / Mitigate risks / Abort.
- "Fix critical + approve" applies only the reviewed critical fixes, refreshes the risk card, then finalizes.
- Mitigation runs once, followed by a last Approve (or Approve anyway) / Abort. No loop.

## code, auto

Source: `evc-cmd-code-x-auto`, "Step 4: Code Review (Smart Auto-Handling)" and "Step 5: Finalize". Only when the owner asks for it; that request is the approval for the gates it names. Differences from **code**:

- Review is auto-approved with no critical issues. Critical issues are auto-fixed, retested and reviewed again, at most 3 cycles. Then the owner decides: Fix remaining manually (restarts the count) / Approve with noted issues / Abort.
- Merge risk Low or Medium proceeds. High waits for the owner: Mitigate risks (once per phase) / Proceed to commit anyway / Abort. Review approval never overrides High. No explicit answer stops the run.
- Mitigation that changes files voids the review approval: retest, review again (same cycle count), then reassess. If risk is still High, offer only Proceed to commit anyway / Abort.
- After finalize, `evc-git-manager` commits locally without a further question. Do not push.
- With all phases selected, continue to the next phase; stop on any open gate.
- With a project bot, the auto request does not cover the merge: once the risk gate clears, ask the owner to OK it, then merge and finalize.

## code, parallel

Source: `evc-cmd-code-x-parallel`, sections "1. Plan Analysis" to "7. Final Report". Differences from **code**:

- One `evc-fullstack-developer` per independent phase, each in its own `new-child` worktree, with disjoint owned paths and frozen interfaces. Dependent phases run sequentially.
- Each developer commits on its own branch, and you integrate one branch at a time (SKILL step 10). Both need the owner's OK first.
- Test the integrated result, then review it as one change.
- With a project bot: one bare worktree and one `--chat new` handoff per independent phase, at most 4, instead of developer workers. The bot commits on each branch without a further OK; integration still needs one. One serialized wrap-up follows.

## plan

Source: `evc-cmd-plan`, "Workflow Process"; `evc-cmd-plan-x-hard`, "Hard policy".

1. Inline: find or select the plan, check related unfinished plans, settle scope with the owner.
2. `evc-researcher`, at most two, only for consequential external gaps.
3. `evc-planner` writes the plan and phases.
4. `evc-code-reviewer`, plan-only and read-only, when the risk triggers apply. One review and at most one targeted follow-up. The limit is not approval: unresolved severe findings or missing coverage still block.
5. Validation interview with the owner in the bot chat. Material answers go back to the planner.

A finished plan is not permission to implement.

## fix and debug

Source: `evc-cmd-fix`, "Decision Tree"; `evc-cmd-fix-x-hard`, "Fix the issue"; `evc-cmd-debug`.

1. `evc-debugger` finds the root cause with evidence.
2. Debug only: report and stop. No fix without the owner's request.
3. Hard issue: go through **plan** first.
4. Implement → test → review and owner decision, as in **code**: a project bot implements and repairs.

## test

Source: `evc-cmd-test`, "Request". One `evc-tester` step. A failing test is a result to report, not permission to repair.

## docs

Source: `evc-cmd-docs-x-update`, "Phase 2: Documentation Update". One `evc-docs-manager` step; add `evc-scout` steps first only when the sizing in its Phases 1 and 1.5 calls for them. No implementation.

## scout

Source: `evc-cmd-scout`, "Workflow". One read-only `evc-scout` step; split directories across several only when the search is large. A missing result blocks the summary.

## journal

Source: `evc-cmd-journal`, "Invocation Context". One `evc-journal-writer` step with the context passed unchanged.

## brainstorm

Source: `evc-cmd-brainstorm`, "Your Process" and "Design Approval Gate". Run it inline with the owner; give research to `evc-researcher` steps. Design approval and consent to plan are two separate answers. No implementation.
