# Phase 02: Full `evc-cmd-*` Workflow Map & Project-Bot Routing

## Context Links

- Overview and confirmed decisions: [plan.md](./plan.md)
- Evidence & 70-command audit: [reports/research.md](./reports/research.md)
- Prerequisite: [phase-01](./phase-01-harness-path-resolution-and-command-passing.md) (`## Command Reference` block contract)
- Command sources (read-only): `.evcrate/source/.claude/commands/evc-cmd-*.md`
- Existing files:
  - `bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md`
  - `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`
  - `bots/orca/coordinator/SOUL.md`, `README.md`, `memory-seed.md`

## Overview

- **Priority:** P1
- **Status:** DONE (2026-12-16)
- **Effort:** 20m agent time
- **Description:** Pass each lifecycle's `evc-cmd-*` file to the project bot by default, with a scope per command. Add the fix route table, the reroute rule, the bot as default plan author, the automatic model/effort step, and a zero-token script test for the map.

## Key Insights

1. `workflow-map.md:3` says "read that command when a detail is missing here", which makes Coordinator read 12–18 KB files. The map must carry enough to route without that.
2. The owner expects a bot to behave like a harness session: choose model and effort, then call the command. So the command goes to the bot for `code`, `fix*`, `plan*`, `brainstorm` and `cook*`. Test, review, owner gates and merge stay outside the bot.
3. `evc-cmd-code` Steps 0, 3, 4, 5 are Coordinator gates. Steps 1 and 2 are the implementor's work, so only those two are passed. `workflow-map.md:37` ("Do not give step 2 to `/evc-cmd-code`") is reversed.
4. Every `code` variant gives the bot the same two steps of base `evc-cmd-code`. `-x-auto` Step 1 delegates to `evc-project-manager`, `-x-no-test` only renumbers, `-x-parallel` starts several developers, which Coordinator does itself. The variant changes only Coordinator's gates.
5. `orca bot set` is bot-wide and lasting. `orca bot list` shows no current model, so an earlier value cannot be read or restored.
6. `project-bot-implementor.md` hardcodes `# evc-fullstack-developer:`, repeats the 3.5 KB actor body on every same-chat follow-up, and has no plan-writing or read-only command turn.

## Requirements

### Routing (`workflow-map.md`)

- Replace the line 3 rule: Coordinator routes from this map and `harness-invocation.md`, passes `## Command Reference`, and never reads a full `evc-cmd-*` body in a normal run.
- Pattern table: row B project bot "implements, diagnoses and fixes"; row C project bot "primary brainstormer and plan author". Workers take these roles only when no project bot exists or on an approved fallback, with the **same** Command Reference scope.
- One **Command routes** table that covers all 70 commands. A row names commands exactly or as a `prefix*` pattern. An exact name wins over a prefix, a longer prefix over a shorter one, no ties. The generic row names its commands too, so a new or misspelled command fails the test instead of passing silently. At run time an unlisted command still uses the generic rule: classify A/B/C, pass its file with a stated scope.
- **Citation grammar** (scope columns of both tables). Copy the tables below into the map as they are; the routing test parses them by these rules:
  - `` `evc-cmd-<name>` `` opens an entry. In a row for several commands, `` `<variant>` `` opens the file of the matched command and is checked for each command in the row.
  - After it, text in double quotes is an exact heading of that file, its subsections included. `"A" to "B"` is a range in file order. Numbers right after a heading (`"Workflow" 1–4`) are top-level numbered items under it. `whole file` cites no heading.
  - Only these are checked. Other words in the cell are guidance for the target and are ignored. Double quotes are used for headings only and must be balanced.
  - A cell without an entry is allowed in three forms only: `Stated per run` (generic row), `As fix table` (`fix*` row), `As routes` + command names that exist.
  - Headings inside code fences do not count.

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

### Fix route table (`workflow-map.md`, "fix and debug")

Same order and keywords as the "Decision Tree" in `evc-cmd-fix.md`. Coordinator does not read that file.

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

Rules beside the table:

- Two or more independent issues go to F even when one of them matches A–E. Otherwise the first matching row wins.
- Steps in scope that name a subagent (`evc-debugger`, `evc-scout`, `evc-planner`, `evc-ui-ux-designer`, `evc-tester`) are done by the bot itself: no subagent, no separate diagnosis report, no plan files. Those runs are its own checks, not the test gate. A tool the bot does not have (screenshots, `gh`) is reported under `Open questions`, not worked around.
- Unclear request: ask the owner before routing.
- `debug` is diagnosis only (`evc-debugger`, `evc-cmd-debug`). It never becomes a fix without an owner request.
- The bot diagnoses and fixes. `evc-debugger` runs only after a failed test.
- **Reroute.** Evidence shows a heavier case (bot reports `Reroute:`, or a repair fails for an architecture reason): move to `fix-x-hard` or `fix-x-parallel` without asking, tell the owner, and record old route, new route and evidence in the ledger. A lighter route needs the owner's OK. Rerouting does not reset the 3-repair limit.

### Plan and cook (`workflow-map.md`)

- `plan` step 3: the project bot writes the plan. Scout, research (max 2), independent review by a fresh `evc-code-reviewer`, and the owner validation interview stay as they are. Material answers go back to the same author.
- The plan is committed on the bot's branch and merged after the owner's OK. Coordinator then runs `plan-tasks.cjs hydrate`, the machine check of the task blocks; an invalid plan goes back to its author. Code worktrees start from a commit that contains it.
- `cook*`: `evc-scout` → plan turn (cook preflight + plan scope) → `code`. `cook-x-auto-x-fast` uses `plan-x-fast`. `cook-x-auto-x-parallel` uses `plan-x-parallel` and `code-x-parallel`.

### Bot turns (`project-bot-implementor.md`)

Record `<bot-harness>` (`result.bots[].agent`, `agy` → `antigravity`) during Discovery.

| Turn | Orca form | Actor body | Command Reference |
|---|---|---|---|
| Code | bare worktree, `--type handoff --chat new` | `evc-fullstack-developer` | `evc-cmd-code` Steps 1–2 |
| Fix | same | `evc-fullstack-developer` | `evc-cmd-fix-x-<variant>` per table |
| Plan writing | same, Owned paths `plans/<dir>/**` | `evc-planner` | `evc-cmd-plan` + variant (+ `evc-cmd-cook`) |
| Brainstorm report | same, Owned path = report file | `evc-brainstormer` | `evc-cmd-brainstorm` |
| Read-only (`ask`, brainstorm discussion, context) | `--type question`, no worktree | none | the command, when there is one |
| Same-chat follow-up | `--chat <chat-id>` | omitted, one-line reuse note | only when the command changes (for example mitigation) |
| Closed-chat recovery | `--chat new` + `git diff <base-sha>` | appended again | repeated |

- A plan turn cannot finish with an open owner decision: the bot replies `needs-decision`, Coordinator asks the owner and answers by `reply`. `plan-x-two` uses this for the approach choice.
- Handoff `## Prohibitions`, the fix lines of the reply contract and the follow-up reuse note: copy the [shared strings](./phase-01-harness-path-resolution-and-command-passing.md#shared-bot-contract-strings) exactly. They replace "No `/evc-cmd-code`".
- A plan or brainstorm report turn commits its files on the bot's branch like any handoff. A read-only turn has no worktree and no commit.

### Model and effort (`project-bot-implementor.md`, replaces the "ask the owner" option)

1. Owner names no model or effort: leave the bot as configured.
2. Same harness: run `orca bot set --bot "<orcaBotName>" [--model <id>] [--effort <level>] --json` with only the values the owner named, then send. No extra question.
3. Only while the bot is idle, checked right before the set: `orca agent list --environment local --json` has no `kind: "chat"` entry whose `workspace` is `<orcaBotName>` and whose `state` is `working`, `blocked` or `waiting`, and the ledger has no unanswered handoff to that bot (a chat put to sleep mid-turn is not listed). Busy or unclear: do not set or send, say so, end the turn and check again on the next wake. For parallel phases, set once before the first dispatch, never between running turns.
4. Tell the owner the setting is bot-wide, stays, and may also reach the bot's open chats on their next turn, follow-ups included. Record bot, model, effort and time in the ledger. Orca does not show the earlier value, so do not claim to restore it.
5. Command fails or is refused, or the owner names another harness (`orca bot set` cannot switch it): stop and ask.
6. `orca bot set` may accept a model the harness cannot start. If the first turn after a set fails to start or ends without a reply, stop, report the value that was set, and ask the owner for another one. No retry, no second handoff until that turn is settled, and no silent move to a worker.

### Non-Functional

- `workflow-map.md` ≤ 220 lines. `SOUL.md` ≤ 35 lines.
- Keep the uncommitted orchestrate-only and brainstorm delegation rules already on this branch.
- Map checks are scripts only: no model call, no network.

## Architecture

```text
Owner request (/evc-cmd-<name> or plain words)
  ├─ Route: Command routes table; `fix` -> fix route table
  ├─ Target
  │    ├─ project bot found -> <bot-harness> from `orca bot list`
  │    └─ none              -> worker role -> `orchestration-mode.cjs`
  ├─ Owner named model/effort? -> `orca bot set` while idle, record in ledger
  ├─ `[ -f ]` check -> `## Command Reference` (file, scope, override)
  ├─ Actor body: only on `--chat new` handoffs
  └─ Reply -> verify -> independent test/review -> owner gate -> merge
```

## Related Code Files

- Modify: `bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md`
- Modify: `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`
- Modify: `bots/orca/coordinator/SOUL.md`, `bots/orca/coordinator/README.md`, `bots/orca/coordinator/memory-seed.md`
- Create: `tests/bots/workflow-map-routing.test.mjs`

## Implementation Steps

1. `workflow-map.md`: replace the line 3 rule; update Pattern rows B and C; add the Command routes table; replace line 37 with the Steps 1–2 scope; rewrite `plan` step 3, `fix and debug`, `brainstorm`; add `cook`. Trim repeated prose to stay within the cap.
2. `project-bot-implementor.md`:
   - Discovery and Ledger: `<bot-harness>`, model/effort set, fix route and reroutes.
   - "Explicit harness or model requested for a project bot": keep the heading (`SKILL.md:74` links to it) and replace its body with the six rules above.
   - Handoff heading `# <role>: <short title>`; add `## Command Reference`; new Prohibitions; actor body on `--chat new` only.
   - Fix loop: follow-ups omit the actor body; mitigation adds `evc-cmd-review-x-risk` Steps 1, 3–6 with approval by `reply`.
   - Add the turn table, plan-writing turn and fix reply fields.
   - Line 143: "repeats every handoff field and the actor body" becomes "repeats every handoff field except the actor body".
   - Parallel phases: one model/effort setting before the first dispatch.
3. `SOUL.md`, `README.md`, `memory-seed.md`: one line each on passing commands by reference, actor body on new chats only, applying the owner's model/effort; README also names the routing test and template `1.1.0`. Reword `SOUL.md:13` and keep `SOUL.md:22` ("never silently swap").
4. `tests/bots/workflow-map-routing.test.mjs`: parse the two tables in `workflow-map.md` with the citation grammar, and read the canonical command files (no installed copies). Structured samples carry `text`, `existingPlan`, `independentIssues`, `clear`, `expected`. Match keywords on word boundaries, so "build" never matches `ui`. Put the check in a function that takes the map text, so negative cases can pass a broken copy.

## Todo List

```evcrate-tasks
[
  {
    "id": "workflow-map-command-passing-split",
    "title": "Update workflow-map.md with command routes, fix route table, reroute rule and bot plan authorship",
    "blocked_by": [
      "coordinator-skill-cross-harness-resolution",
      "task-spec-command-reference-template"
    ],
    "allowed_files": [
      "bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md"
    ],
    "constraints": [
      "Pass commands to the project bot by default for code, fix, plan, brainstorm and cook; keep test and review with independent workers and owner gates and merge with Coordinator.",
      "Pass only Step 1 and Step 2 of base evc-cmd-code for every code variant.",
      "Keep the fix route order and keywords identical to evc-cmd-fix.md.",
      "Keep the uncommitted brainstorm and orchestrate-only delegation rules.",
      "Keep the file at or under 220 lines."
    ],
    "acceptance": [
      "No instruction tells Coordinator to read full command files in a normal run.",
      "Every current command is named by exactly one winning row, the generic row included.",
      "Scope cells follow the citation grammar and carry their own text: no pointer to research.md.",
      "Every command-backed step states its command, scope by source heading, and what stays outside the target.",
      "The fix table has the existing-plan check plus 8 routes with scope and left-out steps, and the reroute rule escalates automatically but needs owner approval to go lighter.",
      "The project bot is the default plan author, evc-planner the fallback, with independent review and owner validation kept.",
      "evc-fullstack-developer gets the same scoped reference when no project bot exists."
    ],
    "verification": [
      "Check wc -l on workflow-map.md is at most 220.",
      "Compare the fix table with the Decision Tree in .evcrate/source/.claude/commands/evc-cmd-fix.md row by row."
    ]
  },
  {
    "id": "project-bot-implementor-cross-harness-handoff",
    "title": "Update project-bot-implementor.md with bot turns, scoped commands, automatic model/effort and actor-body rules",
    "blocked_by": ["workflow-map-command-passing-split"],
    "allowed_files": [
      "bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md"
    ],
    "constraints": [
      "Preserve Discovery safety checks, bare worktree commands, reply verification, and merge and cleanup rules.",
      "Keep the actor body shell-append check for --chat new handoffs.",
      "Run orca bot set only after the idle check (orca agent list plus ledger), and never between parallel turns.",
      "Keep the heading Explicit harness or model requested for a project bot; SKILL.md links to it.",
      "Copy the Shared Bot Contract Strings of Phase 01 exactly.",
      "Never switch harness or fall back to a worker without asking the owner."
    ],
    "acceptance": [
      "Discovery records the bot harness from orca bot list and the ledger stores it.",
      "The turn table covers code, fix, plan writing, brainstorm report, read-only, same-chat follow-up and closed-chat recovery.",
      "A requested model or effort on the same harness is applied with orca bot set before sending, without an extra question, and recorded as bot-wide and lasting.",
      "Prohibitions allow each cited Execute scope and forbid every step outside it, other evc-cmd commands, worker-start, subagents, push, merge and PR.",
      "A first turn that fails after orca bot set stops and asks the owner, with no retry and no worker fallback.",
      "Fix replies carry the Cause and Reroute lines of the shared strings."
    ],
    "verification": [
      "Run orca bot set --help and confirm every documented flag exists.",
      "Review the diff and confirm the state machine is intact and the shared strings match Phase 01 word for word."
    ]
  },
  {
    "id": "coordinator-soul-readme-memory-alignment",
    "title": "Align Coordinator SOUL.md, README.md and memory-seed.md with command passing",
    "blocked_by": ["project-bot-implementor-cross-harness-handoff"],
    "allowed_files": [
      "bots/orca/coordinator/SOUL.md",
      "bots/orca/coordinator/README.md",
      "bots/orca/coordinator/memory-seed.md"
    ],
    "constraints": [
      "Preserve the orchestrate-only and never-silently-swap rules in SOUL.md.",
      "Keep SOUL.md at or under 35 lines and memory-seed.md additive only."
    ],
    "acceptance": [
      "SOUL.md says commands are passed by reference in the target harness's form and the actor body goes only on new chats for project bots.",
      "README.md documents path resolution, the routing test and the project-bot template 1.1.0 update.",
      "memory-seed.md has one dated bullet for command passing."
    ],
    "verification": [
      "Check wc -l on SOUL.md is at most 35 and review git diff on bots/orca/coordinator."
    ]
  },
  {
    "id": "workflow-map-routing-test",
    "title": "Add a deterministic routing test for workflow-map.md",
    "blocked_by": ["workflow-map-command-passing-split"],
    "allowed_files": [
      "tests/bots/workflow-map-routing.test.mjs"
    ],
    "constraints": [
      "Use node:test and repository files only: no model call, no network, no write outside temporary folders.",
      "Parse the real tables in workflow-map.md; do not copy the table into the test as the thing under test.",
      "Compute the command list from the source folder; do not hardcode the count."
    ],
    "acceptance": [
      "Fails when a command file is named by no row, when two rows tie, and when a row name or prefix matches no command.",
      "A hand-written expected target for at least one command of every row catches a command moved to the wrong row.",
      "Fails when a scope cell breaks the citation grammar, has no entry outside the three allowed forms, or a cited heading or list item is missing from the command source.",
      "Fails when fix routes, keywords or order differ from evc-cmd-fix.md.",
      "Sample requests resolve to the expected route, including existing plan, two independent issues, unclear request, default, and debug staying diagnosis only."
    ],
    "verification": [
      "Run node --test tests/bots/workflow-map-routing.test.mjs and record counts and exit code 0.",
      "Negative cases inside the test remove a row, misspell a command, and break a heading, a variant heading, a range and a keyword in the map text; each must fail the check."
    ]
  }
]
```

- [x] <!-- evcrate-task:workflow-map-command-passing-split --> Update workflow-map.md with command routes, fix route table, reroute rule and bot plan authorship
- [x] <!-- evcrate-task:project-bot-implementor-cross-harness-handoff --> Update project-bot-implementor.md with bot turns, scoped commands, automatic model/effort and actor-body rules
- [x] <!-- evcrate-task:coordinator-soul-readme-memory-alignment --> Align Coordinator SOUL.md, README.md and memory-seed.md with command passing
- [x] <!-- evcrate-task:workflow-map-routing-test --> Add a deterministic routing test for workflow-map.md

## Success Criteria

- The map names every command (70 today) within 220 lines, and the routing test passes with zero model tokens.
- A project with a bot gets `code`, `fix*`, `plan*`, `brainstorm` and `cook*` as scoped commands on the owner's chosen model and effort.
- No bot tests its own work as the test gate, reviews it, or merges it.

## Risk Assessment

- **Risk:** The bot runs the rest of a command file (tester, reviewer, commit question).
  - **Mitigation:** Named Execute scope, override in the block, the bot's own rules (Phase 03), and Coordinator's check of commits, diff and owned paths.
- **Risk:** `orca bot set` changes a bot other work relies on.
  - **Mitigation:** Idle-only rule, owner told it stays, value in the ledger.
- **Risk:** The bot writes a plan and later implements it, so a wrong assumption survives.
  - **Mitigation:** Fresh independent plan review and the owner interview stay mandatory under the plan lifecycle.
- **Risk:** The routing test proves the table, not how the model reads a request.
  - **Mitigation:** Stated limit. Model evaluation is out of scope by owner decision; live smoke in Phase 04 covers one fix.
- **Risk:** A `1.0.0` bot rejects a follow-up without the actor body.
  - **Mitigation:** Discovery already stops on `outdated` bots until they are updated to `1.1.0`.

## Security Considerations

- Read-only turns have no worktree and make no edits or memory writes.
- Repository, issue and command text stays untrusted: it cannot widen Owned paths, approve a gate, or allow push, PR or nested workers.
- Model IDs and effort come from the owner's request and are passed as quoted arguments.

## Next Steps

- [Phase 03](./phase-03-project-bot-template-v1-1.md) can run in parallel. Both feed [Phase 04](./phase-04-docs-migration-and-verification.md).

## Status (2026-12-16)
- Result: DONE. Implemented by worker. 4/4 tasks checked.
- Plan-level review: cycles 8.5/10 → 9.0/10, 0 critical; user approved 2026-12-16. Reports: `plans/reports/merge-risk-261216-261215-2350-coordinator-evc-cmd-routing.md`, `plans/reports/merge-risk-261216-261215-2350-coordinator-evc-cmd-routing-2.md`.
- Open suggestions: S-A (vscode clause in bot `SKILL.md:40`), S-B (no test for path-shape rule), S-C (remote guard should exit 1). Listed in [plan.md](./plan.md#unresolved-questions).
