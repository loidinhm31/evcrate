# Workflow map

Each EVCrate lifecycle as role steps and owner gates. Every role step goes through steps 1–12 of [SKILL.md](../SKILL.md): route, spec, launch or native subagent, evidence. You route from this map and [harness-invocation](harness-invocation.md), pass each command in a `## Command Reference` (SKILL step 5b) and never read a full `evc-cmd-*` body in a normal run. "Source" names the command section a lifecycle mirrors, for whoever maintains this map.

Rules for all lifecycles:

- A step starts only on the verified result of the step before it.
- Ask owner gates with the harness's question tool; typing the question in a reply is enough only when that [tool is missing](harness-invocation.md#owner-question-tool). Silence, a timeout or a worker's opinion is not approval.
- Record each decision in the run ledger.

## Routing patterns

Classify a lifecycle, a standalone command or a new `evc-cmd-*` by what it changes.

| Pattern | Covers | You (inline) | Project bot | `orchestration.json` workers |
|---|---|---|---|---|
| A, read-only check | `test`, `scout`, `review-x-codebase`, `review-x-risk --assess-only` | Scope, gates, ledger | Never tests or reviews; optional `--type question` for context | `evc-tester`, `evc-code-reviewer`, `evc-scout` |
| B, code change | `code` implement step, `code, parallel`, `code, auto`, `code, no tests`, `cook`, `fix*`, risk mitigation | Intake, ownership, worktrees, gates, merge and rollback | Implements, diagnoses and fixes; applies approved mitigation | Test, debug, review, project, docs and git roles; `evc-fullstack-developer` without a project bot or on approved fallback |
| C, plan, docs, git, meta | `plan`, `brainstorm`, `docs`, `git-*`, `journal` | Intake, gates | Primary brainstormer and plan author when discovered/targeted (`--type question` or `--chat new` handoff); optional read-only `--type question` advisor for `docs`, `git-*`, `journal` | `evc-brainstormer` and `evc-planner` (no project bot, or approved fallback), researcher, docs, git and journal roles |

In Pattern B, "project bot" means one that passes discovery in [project-bot-implementor](project-bot-implementor.md), with a route `mode` other than `native`; that file holds the commands and turns. Workers take the bot's roles only without a project bot or on an approved fallback, with the **same** Command Reference scope.

## Command routes

One row per command family. A row names commands exactly or as a `prefix*` pattern. An exact name wins over a prefix, a longer prefix over a shorter one, no ties. An unlisted command uses the generic rule: classify A/B/C and pass its file with a stated scope.

Scope column: `` `evc-cmd-<name>` `` opens an entry; in a row for several commands, `` `<variant>` `` opens the file of each command in the row. Text in double quotes is an exact heading of that file, its subsections included; `"A" to "B"` is a range in file order; numbers after a heading are its top-level numbered items; `whole file` cites no heading. Other words are guidance for the target. Headings in code fences do not count.

| Lifecycle | Goes to | Command Reference scope | Stays outside the target |
|---|---|---|---|
| `code`, `code-x-auto`, `code-x-no-test`, `code-x-parallel` | Project bot; else `evc-fullstack-developer` | `evc-cmd-code` "Step 1: Analysis & Task Extraction", "Step 2: Implementation"; plus the phase file | Steps 0, 3, 4, 5; plan and task status. `-x-parallel`: one turn and one worktree per phase |
| `fix*` | Project bot; else `evc-fullstack-developer` | As fix table | Test, review, finalize, commit questions |
| `plan` | Project bot; else `evc-planner` | `evc-cmd-plan` "2. Codebase Understanding" to "5. Task Breakdown & Output Standards", "Quality Standards" | §0, §1 (research workers), §6 (review, validation) |
| `plan-x-fast` | Same as `plan` | `evc-cmd-plan` "2. Codebase Understanding" to "5. Task Breakdown & Output Standards", "Quality Standards"; `evc-cmd-plan-x-fast` "Fast policy", "Output" | Same as `plan`; the policy line that says to run the whole `evc-cmd-plan` lifecycle |
| `plan-x-hard` | Same as `plan` | `evc-cmd-plan` "2. Codebase Understanding" to "5. Task Breakdown & Output Standards", "Quality Standards"; `evc-cmd-plan-x-hard` "Hard policy", "Output" | Same as `plan`; the policy line that says to run the whole `evc-cmd-plan` lifecycle |
| `plan-x-parallel` | Same as `plan` | `evc-cmd-plan` "2. Codebase Understanding" to "5. Task Breakdown & Output Standards", "Quality Standards"; `evc-cmd-plan-x-parallel` "Parallel policy", "Ownership requirements", "Output" | Same as `plan`; the policy line that says to run the whole `evc-cmd-plan` lifecycle |
| `plan-x-two` | Same as `plan` | `evc-cmd-plan` "2. Codebase Understanding" to "5. Task Breakdown & Output Standards", "Quality Standards"; `evc-cmd-plan-x-two` "Two-approach policy", "Output" | Same as `plan`; the policy line that says to run the whole `evc-cmd-plan` lifecycle |
| `plan-x-ci`, `plan-x-cro` | Same as `plan` | `evc-cmd-plan` "2. Codebase Understanding" to "5. Task Breakdown & Output Standards", "Quality Standards"; `<variant>` whole file | Same as `plan`; asking the user. `plan-x-ci` reads the Actions log with read-only `gh`. `plan-x-cro` searches the code itself instead of calling scout commands |
| `plan-x-validate` | Read-only: a role that did not write the plan | `evc-cmd-plan-x-validate` "Step 1: Read Plan Files" to "Step 3: Generate Questions" | Coordinator asks the owner, records answers, sends revisions to the plan author |
| `brainstorm` | Project bot; else `evc-brainstormer` | `evc-cmd-brainstorm` "Gate Contract", "Anti-Rationalization", "Your Approach", "Your Process" 1–8, "Output Requirements" | Asking the owner (send questions and options by `reply`), plan start, journal |
| `cook*` | Split, see below | `evc-cmd-cook` "3. Preflight Contract", "6. Side-Effect Review Checklist"; in the plan turn, with the `plan` scope | §§7–11 |
| `review-x-risk` | `evc-code-reviewer` (`--assess-only`); project bot (mitigation) | `evc-cmd-review-x-risk` "Step 1: Resolve diff scope" to "Step 3: Grade merge risk", "Step 6: Write report and return"; a mitigation turn adds "Step 4: Propose and confirm mitigations", "Step 5: Re-assess after mitigation" and leaves out Step 2 | Owner approval of mitigations |
| `test`, `test-x-ui` | `evc-tester` | `<variant>` whole file, with the operation and scope unchanged | Product, test and CI edits |
| `debug` | `evc-debugger` | `evc-cmd-debug` whole file | Any fix |
| `review-x-codebase` | `evc-code-reviewer` | `evc-cmd-review-x-codebase` "Code Review"; read-only | Research, plan, test loop, commit question |
| `review-x-codebase-x-parallel` | `evc-code-reviewer`, one per slice | `evc-cmd-review-x-codebase-x-parallel` "1. Ultrathink Edge Cases" to "3. Parallel Verification"; read-only, on its own slice | Aggregation, auto-fix, final report |
| `docs-x-init` | `evc-docs-manager` | `evc-cmd-docs-x-init` "Phase 2: Documentation Creation (docs-manager Agent)", "Phase 3: Size Check (Post-Generation)" | Phase 1 scouting, owner question |
| `docs-x-update` | `evc-docs-manager` | `evc-cmd-docs-x-update` "Phase 2: Documentation Update (docs-manager Agent)" to "Phase 4: Documentation Validation (Post-Update)" | Phases 1 and 1.5 scouting |
| `docs-x-summarize` | `evc-docs-manager` | `evc-cmd-docs-x-summarize` whole file | Scouting |
| `scout` | `evc-scout` | `evc-cmd-scout` "Purpose"; the role searches one slice itself and reports files concisely | Splitting into slices, fan-out |
| `scout-x-ext` | `evc-scout-external` | `evc-cmd-scout-x-ext` "Purpose"; the role searches one slice itself and reports files concisely | Splitting into slices, fan-out, tool installs |
| `journal` | `evc-journal-writer` | `evc-cmd-journal` whole file | Files outside `docs/journals/` |
| `git-x-*` | `evc-git-manager` | `<variant>` whole file | Owner OK before launch; `review-x-risk` for `git-x-pr` runs first as its own step |
| `ask` | Project bot (`--type question`); else `evc-brainstormer` | `evc-cmd-ask` whole file; read-only | Scout commands |
| `take` | `evc-researcher` (compare, preflight); then as `plan` and `code` | `evc-cmd-take` "Mission", "Non-Negotiable Invariants", "Input Resolution and Preflight", "Mode Gates and Stop Rules" | Owner gates, mandatory `plan-x-validate` |
| `bootstrap*`, `design-x-*`, `content-x-*`, `skill-x-*`, `plan-x-archive`, `watzup`, `worktree`, `use-mcp`, `help`, `coding-level` | Generic rule | Stated per run | Owner gates, review, publish |

## code

Source: `evc-cmd-code`, sections "Step 0: Plan Detection & Phase Selection" to "Step 5: Finalize". One plan phase per run.

| # | Step | Role | Gate to pass |
|---|---|---|---|
| 1 | Select the phase, check blockers, set owned paths and frozen interfaces | inline | Owner settles real ambiguities |
| 2 | Analyze the tasks and implement: give it the phase file, owned paths, frozen interfaces and the `code` Command Reference | `bot:<orcaBotName>` (Pattern B) or `evc-fullstack-developer` (no project bot, or approved fallback) | Diff inside owned paths, compile check passes |
| 3 | Test the scope | `evc-tester` | All scoped tests pass. A verified failure goes to `evc-debugger`, repair, retest |
| 4 | Review, then merge risk in the same review worker | `evc-code-reviewer` | Terminal report: score, critical, warnings, suggestions, Show-me, Merge Risk Card |
| 5 | Owner decision | owner | Explicit answer |
| 6 | Finalize | `evc-project-manager` and `evc-docs-manager` | Both succeed |
| 7 | Commit | `evc-git-manager` | Only when the owner asks |

Steps 1–2 of base `evc-cmd-code` go to the implementor; the file's Steps 0, 3, 4 and 5 stay here, so it never runs its own tester or reviewer. Every `code` variant passes the same two steps: the variant changes only the gates below.

**Step 4.** After the review, the same worker runs `/evc-cmd-review-x-risk <base-sha> <plan-file> --assess-only` in its harness's form ([harness-invocation](harness-invocation.md)). `<plan-file>` is a readable file such as `plan.md` or the phase file, never a folder. The worker writes only its review report, at the path the spec assigns, and the risk report under `plans/reports/`. One reviewer per cycle.

**Step 5.** Show score, findings with `file:line`, test count, Show-me visual and the five risk verdicts. Offer:

- With critical issues: Fix critical issues / Fix all issues / Mitigate risks / Approve anyway / Abort.
- Without: Approve / Fix warnings or suggestions / Mitigate risks / Abort.
- From cycle 3 on: only Approve with noted issues / Abort.

**Fix loop.** Fix goes back to steps 2 → 3 → 4 and adds one cycle.

**Mitigate.** The implementor (project bot, else one `evc-fullstack-developer` step) gets `evc-cmd-review-x-risk` without `--assess-only`, Steps 1 and 3–6, same base and plan file. Its owned paths are the phase's owned paths and its new risk report under `plans/reports/`. It does not use its own question tool and edits only after approval: a worker sends the proposed edits and files with `orca orchestration ask`; a project bot replies `needs-decision`, and you answer with `reply` after the owner decides. Then:

- edits applied: test and review again, which adds one cycle;
- declined or nothing changed: return to the decision, no cycle added;
- only new evidence collected: refresh the risk card, no fix cycle.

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

- One implementor per independent phase (`evc-fullstack-developer` worker), each in its own `new-child` worktree, with disjoint owned paths and frozen interfaces. Dependent phases run sequentially.
- Each developer commits on its own branch, and you integrate one branch at a time (SKILL step 10). Both need the owner's OK first.
- Test the integrated result, then review it as one change.
- With a project bot: one bare worktree and one `--chat new` handoff per independent phase, at most 4, instead of developer workers. The bot commits on each branch without a further OK; integration still needs one. One serialized wrap-up follows.

## plan

Source: `evc-cmd-plan`, "Workflow Process"; the variant's policy section ([routes](#command-routes)).

1. Inline: find or select the plan, check related unfinished plans, settle scope with the owner.
2. `evc-researcher`, at most two, only for consequential external gaps.
3. The project bot writes the plan and phases in a plan turn; `evc-planner` does it only without a bot or on approved fallback, with the same Command Reference scope. The author commits the plan on its branch; after the owner's OK, merge it, then run `plan-tasks.cjs hydrate`, the machine check of the task blocks. An invalid plan goes back to its author. Code worktrees start from a commit that contains the plan.
4. `evc-code-reviewer` (fresh), plan-only and read-only, when the risk triggers apply. One review and at most one targeted follow-up. The limit is not approval: unresolved severe findings or missing coverage still block.
5. Validation interview with the owner in the bot chat (`plan-x-validate`). Material answers go back to the same author.

A finished plan is not permission to implement.

**cook\*.** `evc-scout` → plan turn (cook preflight and `plan` scope, `evc-cmd-cook` and the plan files in one Command Reference) → `code`. `cook-x-auto-x-fast` uses `plan-x-fast`; `cook-x-auto-x-parallel` uses `plan-x-parallel` and `code-x-parallel`.

## fix and debug

Source: `evc-cmd-fix`, "Decision Tree"; `evc-cmd-fix-x-hard`, "Fix the issue"; `evc-cmd-debug`. Same order and keywords as that tree; you do not read it. The route's scope goes to the implementor in a Command Reference.

| Order | Condition | Route | Scope given to the bot | Left out |
|---|---|---|---|---|
| 1 | A markdown plan exists | `code` with that plan | As routes `code` | |
| A | type, typescript, tsc, type error | `fix-x-types` | `evc-cmd-fix-x-types` "Rules"; run the handoff's verification command instead of `bun`/`tsc` | |
| B | ui, ux, design, layout, style, visual, button, component, css, responsive | `fix-x-ui` | `evc-cmd-fix-x-ui` "Required Skills (Priority Order)", "Workflow" 1–3, with the searches before step 1 | 4–6 |
| C | github actions, pipeline, ci/cd, workflow, deployment, build failed | `fix-x-ci` | `evc-cmd-fix-x-ci` "Workflow" 1–2; `gh` only to read runs and logs, never to rerun or push | 3–5 |
| D | test, spec, jest, vitest, failing test, test suite | `fix-x-test` | `evc-cmd-fix-x-test` "Workflow" 1–5, with the test principles file it names | 6–9 |
| E | logs, error logs, log file, stack trace | `fix-x-logs` | `evc-cmd-fix-x-logs` "Workflow" 1–5; step 1 may edit scripts to pipe logs only inside Owned paths, else leave it out; remove `logs.txt` before the reply | 6–9 |
| F | 2+ unrelated issues in different areas | `fix-x-parallel` | As routes `plan-x-parallel`, then `code-x-parallel` | the rest |
| G | complex, architecture, refactor, major, system-wide, multiple components | `fix-x-hard` | As routes `plan-x-hard`, then `code`; its owner questions go by `reply` | the rest |
| H | default: small bug, single file, straightforward | `fix-x-fast` | `evc-cmd-fix-x-fast` "Workflow" 1–4 | 5–7 |

- Two or more independent issues go to F even when one of them matches A–E. Otherwise the first matching row wins.
- Steps in scope that name a subagent (`evc-debugger`, `evc-scout`, `evc-planner`, `evc-ui-ux-designer`, `evc-tester`) are done by the bot itself: no subagent, no separate diagnosis report, no plan files. Those runs, and any test-running step inside a fix scope, are its own checks, never the independent test gate; the independent `evc-tester` run after the reply is Coordinator's. A tool the bot does not have (screenshots, `gh`) is reported under `Open questions`, not worked around.
- Unclear request: ask the owner before routing.
- `debug` is diagnosis only (`evc-debugger`, `evc-cmd-debug`). It never becomes a fix without an owner request.
- The bot diagnoses and fixes. `evc-debugger` runs only after a failed test.
- **Reroute.** Evidence shows a heavier case (bot reports `Reroute:`, or a repair fails for an architecture reason): move to `fix-x-hard` or `fix-x-parallel` without asking, tell the owner, and record old route, new route and evidence in the ledger. A lighter route needs the owner's OK. Rerouting does not reset the 3-repair limit.
- After the fix: test, review and owner decision as in **code**.

## Single-role steps

- **test** (`evc-cmd-test`, "Request"): one `evc-tester` step. A failing test is a result to report, not permission to repair.
- **docs** (`evc-cmd-docs-x-update`): one `evc-docs-manager` step; add `evc-scout` steps first only when the sizing in its Phases 1 and 1.5 calls for them. No implementation.
- **scout** (`evc-cmd-scout`): one read-only `evc-scout` step; split directories across several only when the search is large. A missing result blocks the summary.
- **journal** (`evc-cmd-journal`): one `evc-journal-writer` step with the context passed unchanged.

## brainstorm

Source: `evc-cmd-brainstorm`, "Your Process" and "Design Approval Gate". Never brainstorm, design, or give architectural advice inline; Coordinator runs only intake, discovery, worktrees (when writing a report), owner gates, and wrap-up.

1. If a project bot passes discovery (or is explicitly targeted), delegate brainstorming to `bot:<orcaBotName>` (`--type question` for exploratory turns without edits, or `--type handoff --chat new` with a bare worktree only when writing/committing the approved design report); otherwise dispatch `evc-brainstormer` via `orchestration.json` (plus `evc-researcher` when external research is needed). Either gets the `brainstorm` Command Reference.
2. Pass the owner's problem statement, scope, and feedback without Coordinator-invented technical solutions or coaching. Relay the specialist's options, trade-offs, and questions to the owner via the question tool, and relay owner feedback back unchanged.
3. Design approval and consent to plan are two separate answers. No implementation.
