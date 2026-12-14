# Phase 07: Live install + Orca smoke suite (owner-gated)

## Context links
- [plan](./plan.md) · [ADR](../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) §6 gate 5 (smoke a–d), §7 risks, unresolved Q3 (permission mode)
- [design brief](./reports/design-brief.md) Q2 (Orca creates the bot first), F4–F8 (install/update/backup); Amendments A3, A4, A6, A9, A12 ([plan-review](./reports/plan-review.md) M3, M4, L1, L4, L7); Validation V1 (bot local commit only), V2 (separate throwaway smoke repo)
- Runbooks: `bots/orca/project-bot/README.md` (phase 1), `bots/orca/coordinator/README.md` (phase 4), coordinator reference `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`
- Evidence inputs: `plans/261213-2319-orca-project-bot-implementor/reports/phase-06-*.md`

## Overview
Priority P1 · Pending · 3h. Live, owner-gated. Create a separate throwaway smoke git repo outside this repository (V2), install a project bot for it via `evcrate bots install --project-root <smoke-repo>`, update the live Coordinator kit, run smoke suite (a)–(d) on worktrees of the smoke repo, record Q3 permission mode, remove the smoke repo and its worktrees. Every live mutation needs explicit owner OK at the step; nothing in this repository is committed or pushed without explicit owner request (bot commits stay local in `<smoke-repo>`, V1).

## Key insights
- Q2: owner creates the bot in the Orca UI/CLI first (Orca writes `bot.json`, `AGENTS.md`, `CLAUDE.md`); EVCrate never creates bot identity.
- Coordinator kit is manual (Q1): back up its home, then follow its README install steps.
- V2 (decided): smoke target = separate throwaway git repo `<smoke-repo>` created only for smoke, outside this repository (e.g. under the session scratchpad or a `$HOME` scratch dir; exact path chosen at run time and recorded in the report). Tiny Node project: `package.json` with `"test": "node --test"`, one source file + one test, initial commit on `main`. No evcrate scratch worktree/branch; this repository is never a smoke target.
- Owner registers `<smoke-repo>` in Orca (`orca repo list --environment local --json` shows its `repoId`) so bare `orca worktree create --repo id:<repoId>` works; scratch plans live outside both repos.
- V1: project bot commits locally on `<wt-branch>` in smoke worktrees; never pushes; Coordinator reviews and merges into `<smoke-repo>` `main` only.
- Live 2-bot behaviors (cross-dir edit permission, bare worktree from Coordinator home, parallel `--chat new`, bot-to-bot `reply`/`question`) are unverified until here (ADR §7).
- Use built CLI `node dist/cli/evcrate.js` from this branch (no global install).
- Every `--apply` runs only while the bot is idle: no running chat turn; pause in Orca when possible (A3); record `paused` from `orca bot list --json`.
- Backup copies `<bot>.bak-*` under `~/.orca/bots/` show as `orphan` in `bots list` and are never updated (A9); this is expected.

## Requirements
- Smoke repo (V2): `<smoke-repo>` exists outside this repository, `npm test` passes at its initial commit, path recorded.
- Live install: `bots install --template orca-project-bot --name <bot-name> --project-id <smoke-project-id> --project-name <name> --project-root <smoke-repo> --dry-run` reviewed by owner → `--apply`; `bots status --name <bot-name>` = `current` with `orcaBotName` = Orca display name (A4); `.evcrate/bot-manifest.json` present; Orca-owned files byte-identical to pre-install backup.
- Orca admission (A12): bot lists `evc-project-implementor` among its skills; `.claude/skills`/`.agents/skills` links resolve to `skills/` (if absent: owner restarts the bot, record it). Seed lines still present in `MEMORY.md` after one bot turn (A12).
- Address form (A4): confirm `send --to bot:<orcaBotName>` resolves (display name vs dir basename); record result; mismatch reopens `coordinator-project-bot-reference`.
- Coordinator: backup home, install phase-4 kit per README, add discovery line `project <project-id> -> bot:<orcaBotName>`; `evcrate bots status --all --json` resolves the same bot (A10).
- Smoke (ADR §6 gate 5):
  - (a) bare worktree of `<smoke-repo>` + handoff `--chat new`; 0 edits in `<smoke-repo>` main checkout/bot home; 0 `worker-start`; bot edits only `<wt-path>`; exactly one local commit on `<wt-branch>`, nothing pushed (V1); reply contract complete.
  - (b) Coordinator-run independent `evc-tester` + `evc-code-reviewer`; one fix cycle via `--chat <chat-id>`; one mitigation proposal via `reply`/`--type question` answered by owner; Coordinator reviews the bot's local commit (V1), owner-approved merge into `<smoke-repo>` `main` only; `orca worktree rm --delete-branch`.
  - (c) 2 parallel phases (2 bare worktrees, 2 `--chat new`); `MEMORY.md` **and** `memory/*` hashes unchanged across parallel turns (A12); one serialized wrap-up writes Candidate Memory Facts.
  - (d) owner-approved hybrid fallback: `evc-fullstack-developer` worker receives ≤40-line/≤4 KiB non-secret memory excerpt; no silent fallback.
- Record Q3: exact Orca permission mode/allowed paths needed for project bot to edit external `<wt-path>` without interactive blocking.
- If any phase-1–5 task is reopened here, phase 6 gates re-run before smoke resumes (A12). After `record-orca-permission-mode`: docs LOC check + `git diff --check` (A12).
- Cleanup (V2): `orca worktree rm` every smoke worktree; delete `<smoke-repo>` (after owner OK) and its Orca repo registration; scratch plans removed; Coordinator smoke discovery line removed; owner decides whether to delete or keep the smoke project bot (manifest points to a removed root). In this repository: delete any `scratch/project-bot-smoke` branch if present; `git status`/`git worktree list` same as before the phase.

## Architecture
Exercises F2–F8 live plus phase-4 state machine (ADR §4.2 steps 1–6). No code changes.

## Related code files
Create (reports only): `plans/261213-2319-orca-project-bot-implementor/reports/phase-07-live-install.md`, `plans/261213-2319-orca-project-bot-implementor/reports/phase-07-smoke-a-b.md`, `plans/261213-2319-orca-project-bot-implementor/reports/phase-07-smoke-c-d.md`.
Modify: `docs/orca-bot-architecture.md` (permission-mode subsection), `bots/orca/project-bot/README.md` (permission prerequisite; README excluded from `templateHash`, so installed bots stay `current`).

## Implementation steps

### Task: live-install-project-bot
0. Create `<smoke-repo>` (V2): pick path outside this repository, `git init -b main`, add tiny Node project (`package.json` test script, one source, one `node --test` file), initial commit, `npm test` exit 0; owner adds it to Orca; record path and `repoId`.
1. Owner confirms Orca bot (for the smoke project) created and idle/paused (A3); `orca bot list --json` shows it (record display name); copy bot home + Coordinator home to timestamped backups outside the repo (record paths, hashes of `bot.json`/`AGENTS.md`/`CLAUDE.md`).
2. `npm run build`; `node dist/cli/evcrate.js bots install --template orca-project-bot … --dry-run` (A6) → owner reviews change list → `--apply`; `bots status --name <bot-name> --json` (`orcaBotName`, `project.id`; A4) / `bots list` (backup copy `orphan`, A9); verify rendered SOUL purpose ≤200 chars and `orca bot list --json` still parses the bot.
3. Unpause; check skill admission + `.claude/skills`/`.agents/skills` links; after one trivial bot turn confirm seed lines still in `MEMORY.md` (A12); confirm `bot:<orcaBotName>` address form (A4).
4. Coordinator kit install per its README; add discovery line `project <smoke-project-id> -> bot:<orcaBotName>`; Orca reloads (owner confirms).

### Task: live-smoke-implementor-fix-loop
1. Tiny scratch plan for `<smoke-repo>` (one phase, one-file change + test) stored outside both repos.
2. Run smoke (a) then (b) through Coordinator (worktrees from `<smoke-repo>`, V2); capture command lines, msg/chat IDs, bot commit SHA + `git log <base-sha>..HEAD` (V1), `git diff --name-only`, bot home + `<smoke-repo>` main checkout `git status` before/after, `git ls-remote`/no upstream for `<wt-branch>`; record any permission prompt (Q3 evidence).

### Task: live-smoke-parallel-and-fallback
1. Smoke (c): 2-phase scratch plan on `<smoke-repo>`; hash `MEMORY.md` and every `memory/*` file before/after parallel turns (A12); wrap-up turn result.
2. Smoke (d): owner requests fallback; verify Context Pack excerpt bounds + no secrets; worker result.
3. Cleanup per V2: remove smoke worktrees, `<smoke-repo>` and its Orca registration (owner OK), scratch plans, Coordinator smoke discovery line; delete any evcrate `scratch/project-bot-smoke` branch; final `git status`/`git worktree list` in this repository; record owner decision on the smoke bot.

### Task: record-orca-permission-mode
1. Fill `docs/orca-bot-architecture.md` permission-mode subsection with the verified setting and evidence pointer (+ confirmed address form, A4); add matching prerequisite to `bots/orca/project-bot/README.md`.
2. `wc -l docs/orca-bot-architecture.md` ≤800 and `git diff --check` clean (A12).

## Todo list

```evcrate-tasks
[
  {
    "id": "live-install-project-bot",
    "title": "Owner-gated live install of the project bot and updated coordinator kit with backups",
    "blocked_by": ["verify-release-and-pack"],
    "allowed_files": ["plans/261213-2319-orca-project-bot-implementor/reports/phase-07-live-install.md"],
    "constraints": ["Explicit owner OK before every --apply and coordinator home change; backups first; bot idle/paused during --apply (A3).", "Template id orca-project-bot (A6).", "V2: --project-root is the throwaway <smoke-repo> outside this repository; this repository is never the smoke target.", "Owner creates the bot in Orca first (Q2); never create bot.json.", "No commit or push without explicit owner request; no personal data or bot IDs in the report beyond placeholders the owner approves."],
    "acceptance": ["<smoke-repo> created outside this repository with passing npm test; path and repoId recorded (V2).", "bots status reports current with orcaBotName equal to the Orca display name and project.root = <smoke-repo>; manifest present; Orca-owned files byte-identical to backup.", "Orca admits evc-project-implementor and .claude/skills/.agents/skills links resolve (or owner restart recorded); seed lines survive one bot turn (A12).", "bot:<orcaBotName> address form confirmed and recorded (A4); evcrate bots status --all --json resolves the project to the bot (A10).", "Coordinator home has the phase-4 kit and discovery line; Orca lists both bots."],
    "verification": ["Report records <smoke-repo> path, its npm test exit code, dry-run output, apply result JSON, status JSON, backup paths and before/after hashes of bot.json, AGENTS.md, CLAUDE.md."]
  },
  {
    "id": "live-smoke-implementor-fix-loop",
    "title": "Smoke (a) bare worktree handoff without double-hop and (b) independent verify, fix and mitigation loop",
    "blocked_by": ["live-install-project-bot"],
    "allowed_files": ["plans/261213-2319-orca-project-bot-implementor/reports/phase-07-smoke-a-b.md"],
    "constraints": ["Worktrees only from <smoke-repo> (V2); scratch plan outside both repos; no evcrate scratch worktree or branch.", "Bot commits locally on <wt-branch> only, never pushes (V1); Coordinator reviews the commit and merges into <smoke-repo> main only.", "Owner approves merge and cleanup; no commit/push of real branches."],
    "acceptance": ["(a) 0 edits in <smoke-repo> main checkout and bot home, 0 worker-start, bot edits only <wt-path>, exactly one local commit on <wt-branch> with nothing pushed (V1), complete reply contract.", "(b) independent tester/reviewer run by Coordinator; one fix cycle and one mitigation via reply/--type question; worktree removed with --delete-branch."],
    "verification": ["Report records command lines, message/chat IDs (redacted as needed), git status and diff --name-only evidence, permission prompts observed."]
  },
  {
    "id": "live-smoke-parallel-and-fallback",
    "title": "Smoke (c) parallel chats with read-only memory and serialized wrap-up and (d) fail-closed hybrid fallback",
    "blocked_by": ["live-smoke-implementor-fix-loop"],
    "allowed_files": ["plans/261213-2319-orca-project-bot-implementor/reports/phase-07-smoke-c-d.md"],
    "constraints": ["Fan-out <=4; fallback only on explicit owner request; excerpt <=40 lines / <=4 KiB and non-secret.", "If a code/test/kit task is reopened, phase 6 gates re-run before smoke resumes (A12).", "V2 cleanup: remove smoke worktrees, <smoke-repo> and its Orca registration, scratch plans and the Coordinator smoke discovery line; delete any evcrate scratch/project-bot-smoke branch."],
    "acceptance": ["(c) MEMORY.md and memory/* hashes unchanged during parallel turns; one wrap-up applies Candidate Memory Facts (A12).", "(d) fallback worker receives bounded non-secret excerpt; no silent fallback.", "This repository git status and git worktree list match pre-phase state; no scratch/project-bot-smoke branch; <smoke-repo> path no longer exists (V2)."],
    "verification": ["Report records MEMORY.md and memory/* hashes before/after, wrap-up result, Context Pack excerpt size, cleanup command output."]
  },
  {
    "id": "record-orca-permission-mode",
    "title": "Record the verified Orca permission mode for project bots in docs and kit README",
    "blocked_by": ["live-smoke-parallel-and-fallback"],
    "allowed_files": ["docs/orca-bot-architecture.md", "bots/orca/project-bot/README.md"],
    "constraints": ["State only what smoke evidence shows; cite the phase-07 report.", "README only (excluded from templateHash); no template.json version bump."],
    "acceptance": ["Permission-mode subsection filled with setting and scope; README prerequisite matches.", "bots status for the live bot still current."],
    "verification": ["git diff --stat limited to the two files; git diff --check clean; wc -l docs/orca-bot-architecture.md <=800 (A12); npm run test:bots still green; bots status --name <bot-name> --json shows current."]
  }
]
```

- [ ] <!-- evcrate-task:live-install-project-bot --> Owner-gated live install of the project bot and updated coordinator kit with backups
- [ ] <!-- evcrate-task:live-smoke-implementor-fix-loop --> Smoke (a) bare worktree handoff without double-hop and (b) independent verify, fix and mitigation loop
- [ ] <!-- evcrate-task:live-smoke-parallel-and-fallback --> Smoke (c) parallel chats with read-only memory and serialized wrap-up and (d) fail-closed hybrid fallback
- [ ] <!-- evcrate-task:record-orca-permission-mode --> Record the verified Orca permission mode for project bots in docs and kit README

## Notes (carried from phase 04, 2026-12-14)
- Unverified: `orca orchestration reply` may not wake the project bot. If so, use a follow-up handoff (`--chat <chat-id> --type handoff`) as the wake path; record the outcome in the smoke (a)/(b) report.
- Owner decision: merging a project bot branch always needs owner OK, including `code, auto` mode.

## Success criteria
- ADR §6 gate 5 passes with evidence; Q3 answered in docs; environment cleaned.

## Failure / rollback
- Install issue: restore bot home from backup or via the `backup.json` manual restore recipe (A11; or `bots update --force` after fix); Coordinator: restore home backup.
- Reopened code/test/kit task → fix, rerun phase 6 gates (A12), then resume here.
- Smoke failure: stop, record, reopen owning phase-1/3/4 task; remove smoke worktrees (`orca worktree rm`); keep or delete `<smoke-repo>` per owner (V2); never fall back to this repository as target.
- Permission blocking: record mode tried; owner decides setting; never grant broader access silently.

## Security
- Backups contain bot memory: keep outside repo, never commit. Reports redact tokens/IDs the owner marks private. Permission widening only by owner.

## Risks
- Orca behavior differs from ADR assumptions (bare worktree from Coordinator home, bot-to-bot reply) → record, reopen phase 4.
- Bot edits outside `<wt-path>` → (a) catches via before/after status; restore from backup.
- Live session cost/time → smoke repo and scratch plan kept trivial (V2).
- Smoke repo not registered in Orca → `worktree create` fails; owner registers before smoke (V2).

## Next steps
- Owner decides merge/PR of the feature branch (separate explicit request); archive plan.
