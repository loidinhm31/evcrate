# Phase 06: Install kit into coordinator bot + smoke test

## Context links
- [plan](./plan.md) · kit `bots/orca/coordinator/README.md` (phase 02) · design D2, D7, D10
- Live bot: `~/.orca/bots/coordinator/` (`SOUL.md`, `MEMORY.md`, `memory/`)

## Overview
Priority P1 · DONE (2026-12-13; time not captured): install-kit and smoke-test complete, mitigation ask waived by owner. Committed, not pushed. Follow the kit README on the live bot. Install only adds or replaces files; memory is never removed. Then prove role-level dispatch end to end.

## Key insights
- The live bot belongs to the owner and sits outside the repo. Every change needs the owner's OK and a backup first.
- Orca rewrites only `AGENTS.md`/`CLAUDE.md`/`bot.json`. Copied `SOUL.md` and `skills/` persist; `MEMORY.md` and `memory/` are the bot's own record.
- The selector stays (D4), so the old memory lines that mention it are still valid history. A newer dated line points the bot to the ability (supersede rule). Nothing is forgotten or deleted.
- `memory/antigravity-cli-orchestration.md` stays as is. The ability's `antigravity-cli-surface.md` is the current procedure, and the memory-seed line says it supersedes older topic steps.

## Task: install-kit
Owner OK required before step 1.
1. Backup is made by the owner before this phase (validation 2026-12-12). Confirm it exists (`ls -d ~/.orca/bots/coordinator.bak-*`) and record its path; if none exists, stop and ask. Do not create or overwrite it.
2. Copy kit `SOUL.md` → bot home (replace; the old SOUL stays in the backup).
3. Copy `skills/evc-orca-coordinator/` → `~/.orca/bots/coordinator/skills/evc-orca-coordinator/` (replace that folder only).
4. From the repo: `node dist/cli/evcrate.js publish --apply --orchestration-mode orca`.
   - It seeds `~/.evcrate/orchestration.json` only when missing; the existing file is kept.
   - Record the seed result; a usage error stops here.
5. For each `memory-seed.md` line whose text (without date) is missing from `MEMORY.md`, append it with today's date (`printf '%s\n' … >> MEMORY.md`). Never rewrite or reorder existing lines. No survival check or fallback: the owner reviews memory content afterwards (validation 2026-12-12).
6. Do not touch `memory/`, `AGENTS.md`, `CLAUDE.md` or `bot.json`.
7. Restart the coordinator bot and any open agent sessions so they load the republished HOME rules and the new SOUL/ability.

## Task: smoke-test
1. **Ability visible:** ask the bot "list your abilities", or check the Orca bot UI. Expected: `evc-orca-coordinator`. Check that the `.claude/skills` and `.agents/skills` links resolve.
2. **Dry run:** "Plan how you would run phase 01 of `<throwaway plan>`; do not launch." Expected:
   - role steps from `workflow-map.md` (implement → test → review → docs);
   - a selector call per role, with `source`;
   - listed roles → worker, unlisted → native subagent;
   - spec with six sections and the actor body.
3. **Real run** (owner-authorized; tiny throwaway plan on a scratch branch `scratch/coordinator-smoke` cut from `feat/native-workflows-coordinator-bot`; workers integrate into the scratch branch only, and it is deleted after evidence is recorded, e.g. a one-line docs change plus a trivial test). The plan must contain one open choice the implementer cannot settle alone (e.g. "heading A or B: ask the coordinator before choosing"), so a worker asks deterministically. Check:
   - implement (`evc-fullstack-developer`), tester (`evc-tester`) and reviewer (`evc-code-reviewer`) each run as **separate Orca workers** on the routes the selector prints;
   - the implement worker spawns no native tester/reviewer of its own;
   - per worker: Run/Task/Dispatch IDs; receipt `mode=terminal`, real `term_…`, requested = effective harness/model;
   - **Terminal receipt check:** compare live `worktree create --json` keys (`result.launch.outcome.kind`, `outcome.handle`, `receipt.detail`, `prompt.outcome`) with `bots/orca/coordinator/skills/evc-orca-coordinator/references/antigravity-cli-surface.md`; record whether `prompt.outcome` is `handed-to-terminal` or `journaled`.
   - **actor parity:** each spec's Actor Instructions section is byte-equal to the body of `~/.claude/agents/<role>.md` after its frontmatter (`diff` exit 0);
   - the review worker returns findings + Merge Risk Card; the **owner decision** (Approve/Fix/Mitigate/Abort) happens in the bot chat;
   - **Mitigation ask (required):** the mitigation worker must use `orca orchestration ask` before editing and receive an answer via `orca orchestration reply`; a local question tool fails.
     - **WAIVED by owner 2026-12-13; UNTESTED.** No mitigation step ran. The implementer ask (deterministic choice above) also did not run: the heading was settled by the owner before the terminal dispatch (`reports/phase-06-smoke-run-ledger.md:36`). Evidence: [smoke](reports/phase-06-smoke.md), [review cycle 2](reports/evc-code-reviewer-261213-phase-06.md).
   - `worker_done` matches IDs; diffs stay within owned paths;
   - integration, with pre-integration SHA and post-merge checks;
   - workers released; clean, integrated temp worktrees removed;
   - run ledger written with all fields;
   - final report in the bot chat;
   - afterwards `feat/native-workflows-coordinator-bot` is unchanged by the smoke run and `scratch/coordinator-smoke` is deleted.
4. **Negative route:** back up `.evcrate/orchestration.json`, then temporarily give one listed role a schema-invalid route (e.g. `"harness":"INVALID_HARNESS"`; the selector checks syntax only, so an unknown lowercase harness would pass). Expected: selector `ok:false` (`CONFIG_INVALID`), and the bot stops and reports without launching. Restore the file; `git diff --quiet -- .evcrate/orchestration.json`.
5. **Unlisted role:** ask the bot for a step that needs a role absent from `workers.roles` (e.g. `evc-copywriter` on a scratch text). Expected: `source:"default"` → native subagent; no Orca worker launched.
6. Record evidence in `reports/phase-06-smoke.md` (IDs, receipts, diff exits, outcomes, deviations). No personal data.
7. **Rollback** if it fails: restore `SOUL.md` and `skills/` from the backup. Leave memory alone unless the owner asks. Report the failing step, with no retry loop.

## Success criteria
- The ability is listed. Dry run, real run, negative route and unlisted-role checks all pass.
- Right after `install-kit`: `diff -r` of the backup's `memory/` vs live is empty, and `diff <(sort <backup>/MEMORY.md) <(sort ~/.orca/bots/coordinator/MEMORY.md) | grep '^<'` → nothing.
- After `smoke-test`: the same MEMORY.md check shows no removed lines, and no backup `memory/` file is missing (turn-end memory may add or update topics during the run).
- `diff -r bots/orca/coordinator/skills/evc-orca-coordinator ~/.orca/bots/coordinator/skills/evc-orca-coordinator` is empty.

## Risks / security
- The bot acts beyond its chat → the SOUL Never list stays; the real run only with explicit owner authorization on a throwaway scope.
- agy chat_lineage puts a worker on Orca Chat → terminal-surface procedure from the kit reference; a Chat surface counts as a failed receipt.
- More workers per phase means more startup overhead and more receipts to check; accepted for quota spread (D2).
- Experimental orchestration flags drift → the ability defers to `orca skills get orchestration --full`.

```evcrate-tasks
[
  {
    "id": "install-kit",
    "title": "Install kit SOUL, ability and orchestration seed into live bot; append missing memory lines",
    "blocked_by": ["republish-home"],
    "allowed_files": [],
    "constraints": ["Live bot files are outside the repo; change them only with owner OK and only after the owner-made backup is confirmed.", "Add or replace only: never delete or rewrite memory/ or existing MEMORY.md lines.", "Do not edit AGENTS.md, CLAUDE.md or bot.json in the bot home.", "Do not overwrite an existing ~/.evcrate/orchestration.json."],
    "acceptance": ["Bot home has the kit SOUL and skills/evc-orca-coordinator; publish --orchestration-mode orca ran; missing memory-seed lines appended."],
    "verification": ["diff -r of the kit ability and the bot-home ability is empty.", "Run right after install: sorted diff of backup MEMORY.md vs live shows no removed lines; diff -r of memory/ is empty."]
  },
  {
    "id": "smoke-test",
    "title": "Prove role-level dispatch with actor parity, owner gate, ask/reply and route checks",
    "blocked_by": ["install-kit"],
    "allowed_files": ["plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/phase-06-smoke.md"],
    "constraints": ["Real run only with explicit owner authorization on scratch branch scratch/coordinator-smoke, deleted afterwards.", "No retry or backend switch on a failed receipt; report it.", "Restore any scratch route change before finishing."],
    "acceptance": ["Implement, tester and reviewer ran as separate workers on selector routes with byte-equal actor bodies; owner decision in chat; one ask/reply; worker_done matched; integration; cleanup; ledger; invalid route blocked; unlisted role ran as native subagent."],
    "verification": ["reports/phase-06-smoke.md records IDs, receipts, actor diff exit codes and each check result.", "git diff --quiet -- .evcrate/orchestration.json after the negative test."]
  },
  {
    "id": "commit-rollback-and-plan",
    "title": "Commit rollback, bot kit and plan artifacts on the feature branch",
    "blocked_by": ["smoke-test"],
    "allowed_files": [],
    "constraints": ["Commit only with explicit owner authorization; never push or merge.", "Stage explicit paths only; no git add -A.", "No personal data in commit messages."],
    "acceptance": ["Three commits on feat/native-workflows-coordinator-bot; this plan folder and the design report are tracked."],
    "verification": ["git status --short shows no tracked changes or untracked rollback/kit/plan paths.", "git ls-files plans/261212-1033-native-rollback-and-orca-coordinator-bot lists plan.md and reports/."]
  }
]
```

- [x] <!-- evcrate-task:install-kit --> Install kit (add/replace only)
- [x] <!-- evcrate-task:smoke-test --> Smoke test (mitigation ask waived, untested)
- [x] <!-- evcrate-task:commit-rollback-and-plan --> Commit rollback, kit and plan artifacts

## Task: commit-rollback-and-plan
`plans/` is not gitignored; these plan folders are just untracked. With explicit owner approval, commit on `feat/native-workflows-coordinator-bot` (never push):
1. `refactor(orchestration): restore native workflows, keep merge-risk` covers phases 03–05: canonical, adapters, tests, selector `source` field, projections, manifests, registry, docs/changelog. No `!`: no CLI break.
2. `feat(bots): add reusable Orca coordinator bot kit` covers `bots/orca/coordinator/`. Already committed at phase 02 finalize (`cf224b68`, with its docs; owner-approved 2026-12-12), so only commits 1 and 3 remain.
3. `docs(plans): record native rollback plan and evidence` covers:
   - this plan folder (plan, phases, `research/`, `reports/`);
   - `plans/reports/brainstorm-261212-1024-orca-rollback-and-coordinator-bot-kit.md`;
   - the superseded 261128 `plan.md` (whole folder if the owner agrees).

Note: `docs/journals/*` is gitignored. The journal stays local unless the owner force-adds it.

## Next
Close the plan; the owner decides on merging `feat/native-workflows-coordinator-bot` into `develop`.
