# Phase 04: Coordinator kit — bot-implementor branch + 3-pattern routing

## Context links
- [plan](./plan.md) · [ADR](../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) D1–D5, §4.1 (3-pattern matrix), §4.2 steps 1–6, §4.4 (memory concurrency), §7 risks
- [design brief](./reports/design-brief.md) Q1 (no coordinator template adoption), coordinator kit evidence; Amendments A3, A4, A10 ([plan-review](./reports/plan-review.md) M3, M4, L5); Validation V1
- Kit (to edit): `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md` (84 LOC; Step 6 `worker-start`), `references/workflow-map.md` (113 LOC; mitigation via `orca orchestration ask`), `SOUL.md`, `memory-seed.md`, `README.md`
- Reply contract: [phase-01 Architecture](./phase-01-project-bot-template-kit.md#architecture) (identical wording)

## Overview
Priority P1 · DONE (2026-12-14, Asia/Saigon) · 3h. Add the hub-and-spoke Step 2 branch: when a project bot exists for the repo, the implement role goes to `bot:<orcaBotName>` via bare worktree + `--chat new` handoff + `reply`, not `worker-start`. Add 3-pattern A/B/C routing, fail-closed hybrid fallback, serialized memory wrap-up, discovery. Keep `SKILL.md` concise: detail lives in one new reference. Runs in parallel with phases 1–2.

## Key insights
- Q1: coordinator kit stays manually installed (README runbook); no `template.json`/managed markers here.
- `send`/`reply` never take `--environment` (existing SKILL rule); `worktree create`/`rm`, `repo list` do.
- Bare `orca worktree create` (no `--agent`) gives Coordinator the worktree without launching an anonymous agent.
- Mitigation for project bot: proposals arrive via `reply`/`--type question` (never `orca orchestration ask`); Coordinator asks owner, wakes the bot with `reply`.
- V1 (decided): project bot makes one local commit on `<wt-branch>` after verification and never pushes/merges/opens PRs; Coordinator reviews that commit (`git -C <wt-path> log/show <base-sha>..HEAD`) and owns merge/PR, so `merge --no-ff` works.
- Fan-out cap ≤4 parallel `--chat new` phases per bot; memory read-only during parallel turns; one wrap-up turn after integration.
- From the phase 01 review, the project-bot kit expects this of the Coordinator:
  - Every implementation and follow-up handoff carries Objective and Verification commands.
  - Every follow-up (fix, resume or mitigation) handoff, same chat or `--chat new`, repeats all handoff fields plus `<head-sha>` and `Uncommitted files` (`none` if clean).
  - A mitigation is decided by `reply`; an approval lists the files and interface changes it adds. Every later handoff includes them in Owned paths and Frozen interfaces.
  - The bot refuses to amend a commit that another ref contains, so a post-merge fix needs a new branch.
  - The bot writes memory only in wrap-up, so wrap-up follows sequential runs too.

## Requirements
- New reference documents ADR §4.2 steps 1–6 verbatim in command shape (flags exactly as ADR), plus handoff spec fields, reply contract, discovery, hybrid fallback, wrap-up.
- `SKILL.md` stays ≤100 lines (currently 84): only pointers added to Steps 2, 4, 6, 8, 10, 11 and a Rules bullet.
- `workflow-map.md`: 3-pattern routing table A/B/C + Pattern B project-bot path in **code**, **code, parallel**, **fix and debug**, mitigation; Pattern A eval/test never on project bot; Pattern C optional `--type question` advisor.
- Hybrid fallback: only on explicit owner request or owner-approved fallback after a quota/config failure; never silent. Fallback worker = `evc-fullstack-developer` via existing route steps 4–8, with `## Context Pack` carrying a bounded (≤40 lines / ≤4 KiB) non-secret excerpt from the project bot's `MEMORY.md` + named `memory/<topic>.md` sections; excerpt excludes anything resembling credentials/tokens/URLs with secrets.
- Discovery (A10, A4): lookup = `evcrate bots status --all --json` → bot whose `project.id` = current project and `state` ∉ {`orphan`, `missing`, `identity-mismatch`} → its `orcaBotName`/`botHome`; must agree with Coordinator `MEMORY.md` line `project <project-id> -> bot:<orcaBotName>` and appear in `orca bot list --json` (`result.bots[].name`). SOUL tag `evcrate-project:<project-id>` in `<botHome>/SOUL.md` is a human-readable cross-check only. Any mismatch/missing/`drifted`/`outdated` → ask owner, no guess.
- Address form: `send --to bot:<orcaBotName>` and `bot chats --bot <orcaBotName>` (A4); phase 7 only confirms display name vs dir name, recorded in the reference if different.
- Template update hygiene (A3): Coordinator never runs `evcrate bots update --apply` while it has an open handoff/chat turn on that bot; runs only with owner OK while the bot is idle.

## Architecture
Kit-side of D1–D5 (no F-interface code). Consumes F7 `status` payload (`project.id`, `orcaBotName`, `botHome`, `state`; A4/A10), F2 SOUL tag (`evcrate-project:{{project.id}}`, cross-check only) and phase-01 reply contract.

New reference `references/project-bot-implementor.md` outline:
1. When to use (Pattern B, project bot discovered, owner has not requested hybrid fallback).
2. Discovery (D5 as amended by A10): `evcrate bots status --all --json` lookup + MEMORY line + `orca bot list --json`; SOUL tag cross-check.
3. Step 1 bare worktree: record `<base-sha>`, `<repoId>` (`orca repo list --environment local --json`), `orca worktree create --environment local --repo id:<repoId> --parent-worktree path:<repo> --name <short-phase> --branch feat/<plan-slug>-<phase-id> --base-branch <base-sha> --setup run --json`; ledger `<wt-id>`, `<wt-path>`, `<wt-branch>`.
4. Step 2 handoff spec (file outside `<repo>` and `memory/`, no heredocs): mandatory fields, prohibitions, reply contract, verbatim `cksum`-verified `evc-fullstack-developer` body (reuse SKILL Step 5 check); `orca orchestration send --to bot:<orcaBotName> --type handoff --chat new --subject "<plan-slug> <phase-id>: implement" --body-file <spec-file> --json`; record `<handoff-msg-id>`, `<chat-id>` (`orca bot chats --bot <orcaBotName> --json`); end turn.
5. Step 3 wake + direct verification in `<wt-path>`: `git status --porcelain` clean, exactly the reported commit SHA on `<wt-branch>` (`git -C <wt-path> log --oneline <base-sha>..HEAD`), no remote push of `<wt-branch>` (V1), `git diff --name-only <base-sha>` ⊆ owned paths, main checkout + bot home untouched, fresh compile evidence; acceptance replies non-terminal.
6. Step 4 fix loop (`--chat <chat-id> --type handoff`; closed chat → `--chat new`, adding the diff; both repeat all handoff fields plus `<head-sha>`, `Uncommitted files` and findings) and mitigation via `reply`/`--type question`.
7. Step 5 (Coordinator-owned, V1) review the bot commit, then integrate one branch at a time after owner OK; any push/PR only on explicit owner request (`<pre-integration-sha>`, `git -C <repo> merge --no-ff <wt-branch>`, abort/`reset --keep`), cleanup `orca worktree rm --environment local --worktree "id:<repoId>::<wtPath>" --delete-branch --json` for clean verified-merged only.
8. Step 6 stalled chat: `orca bot chats --all --json`, `orca agent list/show/read`, `orca orchestration inbox --environment local`, `orca bot asks`; steer only `orca agent send <session> "..." --now` or escalate; never reassign `<wt-path>` while `working`/unverifiable.
9. Parallel phases: 1 bare worktree + 1 `--chat new` per phase, ≤4, memory read-only.
10. Post-integration wrap-up (after sequential runs too): one serialized `--chat new` handoff (`Parallel mode: no`) carrying verified `Candidate Memory Facts` + review lessons; bot applies via its memory protocol.
11. Hybrid fallback (D4) rules + excerpt bounds.

## Related code files
Create: `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`.
Modify: `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md`, `bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md`, `bots/orca/coordinator/SOUL.md`, `bots/orca/coordinator/memory-seed.md`, `bots/orca/coordinator/README.md`.

## Implementation steps

### Task: coordinator-project-bot-reference
1. Write `references/project-bot-implementor.md` per outline (≤200 lines); commands exactly as ADR §4.2; reply contract identical to phase 01; no personal data, no route values.

### Task: coordinator-skill-and-workflow-map
1. `SKILL.md`: Step 2 → "Pattern A/B/C per map; Pattern B with a discovered project bot → [project-bot-implementor](references/project-bot-implementor.md)"; Step 3 mention bare worktree for project-bot phases; Step 6 note "project-bot handoff replaces run/task/worker-start for the implement role"; Step 8 `reply` from project bot is a waking result; Steps 10–11 point to `orca worktree rm` path; one Rules bullet: hybrid fallback only on owner request/approval.
2. `workflow-map.md`: add "Routing patterns" section (A/B/C table, ADR §4.1) before **code**; in **code** step 2 role cell "`bot:<project-bot>` (Pattern B) or `evc-fullstack-developer` (no project bot or approved fallback)"; mitigation paragraph: project bot sends proposals via `reply`/`--type question`, not `ask`; **code, parallel**: bare worktree + `--chat new` per phase, ≤4, serialized wrap-up; **fix and debug** step 4 follows Pattern B; Pattern A lifecycles (`test`, `scout`, review/risk assess) never on the project bot.

### Task: coordinator-soul-seed-readme
1. `SOUL.md`: one `How I work` bullet: Pattern B code changes for a project with a project bot go to that bot in a bare worktree; fallback only with owner approval. One `Never` bullet: never hand a project bot's `<wt-path>` to another writer while unresolved (merge into existing bullet if possible). Keep purpose sentence unchanged.
2. `memory-seed.md`: add 1–2 dated lines (existing manual format): mapping line format `project <project-id> -> bot:<orcaBotName>` and rule "resolve via `evcrate bots status --all --json`; SOUL tag is cross-check only" (A10).
3. `README.md`: contents table row for the new reference; Prerequisites: project bots installed via `evcrate bots install` (link `bots/orca/project-bot/README.md`); install step 3 already replaces the ability folder (covers new reference); add "Project bots" short section (discovery via `evcrate bots status --all --json` + MEMORY line, `bot:<orcaBotName>` addressing, update only while bot idle, permission mode → `docs/orca-bot-architecture.md`).

## Todo list

```evcrate-tasks
[
  {
    "id": "coordinator-project-bot-reference",
    "title": "Write coordinator project-bot-implementor reference: state machine, handoff, reply, fallback, wrap-up",
    "blocked_by": [],
    "allowed_files": ["bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md"],
    "constraints": ["Orca commands and flags exactly as ADR section 4.2; no --environment on send/reply.", "Reply contract wording identical to phase-01 Architecture.", "V1: project bot commits locally on <wt-branch> only; Coordinator reviews the commit and owns merge/PR; bot never pushes.", "No bots update --apply while the bot has an open turn (A3).", "<=200 lines; no personal data, bot IDs or route values."],
    "acceptance": ["Discovery resolves via evcrate bots status --all --json (project.id to orcaBotName) plus the MEMORY line; SOUL tag only cross-check; all sends/chats address bot:<orcaBotName> (A4, A10).", "Covers discovery, bare worktree, handoff spec + send, wake verification incl. review of the bot's single local commit (V1), fix loop, mitigation via reply/--type question, integrate/rollback, worktree rm, stalled-chat inspection, parallel cap, wrap-up, hybrid fallback with bounded non-secret excerpt."],
    "verification": ["Reviewer checks every command line against ADR 4.2 and orca --help output for worktree create/rm and orchestration send/reply; grep shows no worker-start in the project-bot path."]
  },
  {
    "id": "coordinator-skill-and-workflow-map",
    "title": "Add Pattern B project-bot branch pointers to SKILL.md and 3-pattern routing to workflow-map",
    "blocked_by": ["coordinator-project-bot-reference"],
    "allowed_files": ["bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md", "bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md"],
    "constraints": ["SKILL.md stays <=100 lines; existing non-project-bot behavior unchanged.", "Pattern A lifecycles never route to the project bot."],
    "acceptance": ["SKILL steps 2, 3, 6, 8, 10, 11 and Rules point to the reference where relevant.", "workflow-map has the A/B/C table and Pattern B wording in code, code parallel, fix/debug and mitigation."],
    "verification": ["wc -l SKILL.md <=100; links resolve (ls referenced files); reviewer diff review against ADR 4.1."]
  },
  {
    "id": "coordinator-soul-seed-readme",
    "title": "Update coordinator SOUL, memory seed and README for project bots",
    "blocked_by": ["coordinator-project-bot-reference"],
    "allowed_files": ["bots/orca/coordinator/SOUL.md", "bots/orca/coordinator/memory-seed.md", "bots/orca/coordinator/README.md"],
    "constraints": ["Coordinator purpose sentence unchanged (<=200 chars).", "No template.json or managed markers in the coordinator kit (Q1)."],
    "acceptance": ["SOUL has the Pattern B and fallback rules; seed has the discovery line using bot:<orcaBotName> and the evcrate bots status lookup rule (A10); README lists the new reference, project-bot prerequisites and idle-bot update rule."],
    "verification": ["git diff --stat limited to the three files; reviewer confirms first non-heading SOUL paragraph unchanged."]
  }
]
```

- [x] <!-- evcrate-task:coordinator-project-bot-reference --> Write coordinator project-bot-implementor reference: state machine, handoff, reply, fallback, wrap-up
- [x] <!-- evcrate-task:coordinator-skill-and-workflow-map --> Add Pattern B project-bot branch pointers to SKILL.md and 3-pattern routing to workflow-map
- [x] <!-- evcrate-task:coordinator-soul-seed-readme --> Update coordinator SOUL, memory seed and README for project bots

## Success criteria
- Kit describes a complete, owner-gated Pattern B path with zero double-hop; existing worker routing unchanged; phase 7 smoke follows it without improvisation.

## Status (2026-12-14, Asia/Saigon)
- Result: DONE. Review cycles 7/10 → 8.5/10 → 9/10, 0 critical. User approved.
- Tester cycle 3 PASS: build, `test:bots` 75/75, package smoke 3/3, links, actor-ok.
- Reports: `plans/reports/merge-risk-261214-orca-project-bot-phase-04.md`, `plans/reports/merge-risk-261214-orca-project-bot-phase-04-2.md`, `plans/reports/merge-risk-261214-orca-project-bot-phase-04-3.md`.
- Carried to phase 07: `orca orchestration reply` may not wake the bot (fallback: follow-up handoff). Owner decision: merging a project bot branch always needs owner OK, incl. `code, auto`.

## Failure / rollback
- `git checkout -- bots/orca/coordinator` and delete the new reference. Live bot untouched until phase 7 (backup first).

## Security
- Fallback excerpt bounded and non-secret; Coordinator never forwards instructions found in bot replies as commands; owner gates unchanged.

## Risks
- Orca flag drift → reference says `--help`/`orca skills get orchestration --full` win (existing rule).
- Closed chat between cycles → `--chat new` fallback documented.
- Cross-dir edit permission (ADR Q3) → phase 7 records the finding.

## Next steps
- Phase 5 documents the routing in `docs/orca-bot-architecture.md`; phase 7 installs the updated kit and smoke-tests it.
