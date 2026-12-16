# Phase 04: Docs, Verification Gates & Owner-Gated Live Rollout/Smoke

## Context Links

- Overview: [plan.md](./plan.md)
- Evidence & live bot inventory: [reports/research.md](./reports/research.md)
- Prerequisites: [phase-02](./phase-02-workflow-map-and-project-bot-routing.md), [phase-03](./phase-03-project-bot-template-v1-1.md)
- Target docs:
  - `docs/orca-bot-architecture.md`
  - `docs/system-architecture.md`
  - `docs/project-changelog.md`

## Overview

- **Priority:** P1
- **Status:** IN PROGRESS, partial (2026-12-16). Docs task DONE; verification gates pass in clean copy; live rollout/smoke NOT run (owner-gated).
- **Effort:** 12m agent time, without owner gates and live bot turns
- **Description:** Document the cross-harness single-read `evc-cmd-*` architecture and `orca-project-bot` `1.1.0` update contract, run full repository verification gates (`npm run build`, `npm test`, `npm run distribute:check`, `npm run release:check`), and provide the owner-gated live rollout & cross-harness smoke runbook for Coordinator and installed project bots.

## Key Insights

1. Both `docs/project-changelog.md` and `docs/system-architecture.md` are capped at `<= 800` LOC (`docs.maxLoc: 800`). `docs/system-architecture.md` is at 790 and `docs/project-changelog.md` at 768, so trim the first before adding and keep the changelog entry short. Check `wc -l docs/*.md`.
2. Coordinator Discovery (`project-bot-implementor.md:26`) intentionally halts on `outdated` bots. After bumping `orca-project-bot` to `1.1.0`, the owner must run `evcrate bots update --dry-run` → `--apply` while bots are idle before live Pattern B/C runs.
3. `jaspertools` is healthy: the owner repaired it, and on 2026-12-16 its name, project root and every managed hash matched its manifest. It updates like the other bots. The earlier drift handling is dropped.
4. `smoketest` has matching files, but its project root `/home/loidinh/WS/evc-project-bot-smoke` no longer exists, so Discovery stops there. Live turns on it need that throwaway repository recreated first, with the owner's OK.
5. `evcrate` is not reachable from the Coordinator: it is missing from this shell's PATH, from `~/.local/bin`, and from the node bin folder on the Orca process PATH. Discovery runs `evcrate bots status`, so this blocks every live project-bot run.

## Requirements

- **Functional:**
  - `docs/orca-bot-architecture.md`:
    - Add a concise section describing **Cross-Harness Single-Read `evc-cmd-*` Passing** (target-harness path resolution from `orca bot list` / `orchestration-mode.cjs`, worktree-then-HOME lookup, stop when missing or remote, `## Command Reference` + Boundary Precedence Override, scoped `evc-cmd-code` Steps 1–2, scoped `evc-cmd-fix-x-*`, the bot as default plan author, automatic model/effort, reroute rule, `--chat new`-only actor injection).
    - Update the Pattern B and C rows (lines 39–45), the step table (lines 60–65: role-matched body, Command Reference, follow-ups without the body) and the section 7 limits to what was tested.
    - In §3, name the routing test as the check a new lifecycle must pass.
    - Update `§3 Adding a new evc-cmd-* lifecycle` and `§6 Template lifecycle` (note `1.1.0` managed-block + skill + seed upgrade).
  - `docs/system-architecture.md`:
    - Update `Coordinator bot routing` section (lines 121–182) to remove any implication that Coordinator uses only `~/.claude/` paths and cross-link `docs/orca-bot-architecture.md`. Trim repeated text first so the file stays `<= 800`.
  - `docs/project-changelog.md`:
    - Add concise entry recording cross-harness `evc-cmd-*` routing and `orca-project-bot` `1.1.0` template update (staying `<= 800` LOC).
  - Run full repository gates and record exact commands, exit codes, and counts.
  - Execute owner-gated live rollout & cross-harness smoke (ONLY after owner approval and while target bots are idle):
    0. Prerequisite: the owner makes `evcrate` reachable on the Orca process PATH, for example `npm link` in this checkout after the build. Confirm with `evcrate bots status --all --json` from a Coordinator turn. Do not change the host PATH without the owner's OK. The link runs this checkout: after a branch switch or rebuild, `evcrate` and its template version change with it, and bots may show as `outdated`. Undo: `npm unlink -g evcrate`, or replace it with the installer (`./install.sh install`) once `1.1.0` is released.
    1. Backup & update `~/.orca/bots/coordinator/` per `bots/orca/coordinator/README.md` (`cp -a`, `cp SOUL.md`, replace `skills/evc-orca-coordinator`, add missing `memory-seed.md` line).
    2. Preview `node dist/cli/evcrate.js bots update --all --dry-run --json` and read the real state of `eigenair`, `eigenairui`, `jaspertools`, `smoketest` (expected: clean `1.0.0` → `1.1.0`). If any bot shows drift, stop and ask the owner. Never pass `--force` on your own.
    3. Apply updates to owner-approved idle bots (`--name <bot> --apply` or `--all --apply`) and verify `bots status --all --json`.
    4. Cross-harness dry-run in Coordinator (`antigravity`) chat:
       - **Smoke 1 (`antigravity` Coordinator → `claude` bot `EigenAir`):** Dry-run a `brainstorm` and a `code` step and confirm Coordinator resolves `/home/<user>/.claude/commands/evc-cmd-*.md` (NOT `~/.gemini/config/skills/...`), verifies `[ -f ]` without reading the file body, and cites `evc-cmd-code` Steps 1–2 only.
       - **Smoke 2 (`antigravity` Coordinator → `antigravity` bot `JasperTool`):** Dry-run only, no turn sent: a `--type question` brainstorm, a `code` phase handoff, a same-chat follow-up and a `fix` request, confirming the expected route, `~/.gemini/config/skills/evc-cmd-brainstorm/SKILL.md` resolution, zero Coordinator body read, `--chat new`-only actor body injection, and preserved review/test/git gates.
       - **Smoke 3 (Missing target install negative check):** Run the documented lookup with `HOME` set to an empty temporary folder for that one shell command, then ask Coordinator to dry-run that result. Confirm it stops and asks, with no silent fallback to `~/.claude/`. Never move or rename real installs.
       - **Smoke 4 (model and effort, live on `SmokeTest`):** with its repository recreated, request a task with a model and effort. Confirm Coordinator ran the idle check, then `orca bot set` (exit 0) with no extra question, and that the ledger holds the value. While that first turn runs, record the bot's entry in `orca agent list --environment local --json`: it must show `workspace` = `<orcaBotName>` and an active `state`. If it does not, the idle check is unreliable: report it and rely on the ledger alone until the rule is fixed. Orca's CLI does not show a chat's model: take it from the harness's own session record, else ask the owner to read it in the Orca chat. With neither, report the model as unverified. If `orca bot set` is refused from a Coordinator chat, confirm it stops and asks, and report the smoke as open. Tell the owner the setting stays.
       - **Smoke 5 (fix, live on `SmokeTest`):** give one small seeded bug. Confirm the bot got the scoped `evc-cmd-fix-x-*`, found the cause, fixed it in its worktree, replied with `Cause:`, and ran no tester, reviewer, push or merge. `evc-tester` and `evc-code-reviewer` then run separately.
- **Non-Functional:**
  - All `docs/*.md` files remain `<= 800` LOC.
  - Zero edits to `src/**`, `.evcrate/**`, or `package.json`.

## Architecture

Documentation and verification closeout only; no new runtime components.

## Related Code Files

- Modify: `docs/orca-bot-architecture.md`
- Modify: `docs/system-architecture.md`
- Modify: `docs/project-changelog.md`

## Implementation Steps

1. Update `docs/orca-bot-architecture.md` with the cross-harness single-read `evc-cmd-*` passing contract, Pattern B/C turn matrix, scoped code/fix/plan commands, model/effort and reroute rules, `--chat new`-only actor injection, and `1.1.0` template update summary.
2. Update `docs/system-architecture.md` (`Coordinator bot routing`) to reference target-agnostic selector/actor/command resolution and link to `docs/orca-bot-architecture.md`.
3. Update `docs/project-changelog.md` with a concise entry; verify `wc -l docs/*.md` shows every file `<= 800` lines.
4. Compare the Shared Bot Contract Strings in `project-bot-implementor.md` with the bot's `reply-and-handoff.md` and `SKILL.md`; they must match word for word. Then run repository verification gates:
   - `npm run build`
   - `npm test` (includes `tests/bots/workflow-map-routing.test.mjs`; confirm it appears in the output)
   - `npm run distribute:check`
   - `npm run release:check`
5. With explicit owner authorization and idle bots, execute the live rollout & cross-harness dry-run/smoke checklist above and record observed evidence in `plans/261215-2350-coordinator-evc-cmd-routing/reports/verification-and-smoke.md`.

## Todo List

```evcrate-tasks
[
  {
    "id": "docs-cross-harness-routing-update",
    "title": "Document cross-harness single-read evc-cmd-* routing and template 1.1.0 in docs",
    "blocked_by": [
      "coordinator-soul-readme-memory-alignment",
      "workflow-map-routing-test",
      "bots-kit-integration-test-v1-1"
    ],
    "allowed_files": [
      "docs/orca-bot-architecture.md",
      "docs/system-architecture.md",
      "docs/project-changelog.md"
    ],
    "constraints": [
      "Keep all docs/*.md files at or under 800 lines.",
      "Match exact file paths, CLI flags, and behavior implemented in Phases 01-03 without speculative claims."
    ],
    "acceptance": [
      "docs/orca-bot-architecture.md documents cross-harness path resolution, Single-Read Authority Split, Boundary Precedence Override, scoped code, fix and plan commands for project bots, automatic model/effort, the reroute rule, --chat new actor hygiene, and 1.1.0 migration.",
      "docs/system-architecture.md Coordinator bot routing matches target-agnostic resolution.",
      "docs/project-changelog.md records the change within the 800-line cap."
    ],
    "verification": [
      "Run wc -l docs/orca-bot-architecture.md docs/system-architecture.md docs/project-changelog.md and verify each is <= 800 lines.",
      "Check internal markdown links added to docs resolve to existing files."
    ]
  },
  {
    "id": "verification-gates-and-live-rollout-smoke",
    "title": "Run full repo verification gates and owner-gated cross-harness rollout smoke",
    "blocked_by": ["docs-cross-harness-routing-update"],
    "allowed_files": [
      "plans/261215-2350-coordinator-evc-cmd-routing/reports/verification-and-smoke.md"
    ],
    "constraints": [
      "Do not modify product code, tests, or live ~/.orca/bots without explicit owner approval for the live rollout step.",
      "Run evcrate bots update --apply only on idle bots after reviewing --dry-run output; stop and ask on any drift, never --force.",
      "Recreate the SmokeTest repository or change the host PATH only with the owner's OK.",
      "Report each smoke that could not run as open, not as passed."
    ],
    "acceptance": [
      "npm run build, npm test, npm run distribute:check, and npm run release:check all exit 0 with fresh recorded output.",
      "Owner-gated live dry-run confirms cross-harness resolution (antigravity Coordinator -> claude EigenAir and antigravity JasperTool), zero Coordinator evc-cmd-* body reads, evc-cmd-code limited to Steps 1-2, and a stop when the target file is missing.",
      "Owner-gated live SmokeTest turns confirm the requested model and effort on a new chat, and a fix diagnosed and repaired by the bot with separate test and review.",
      "evcrate bots status runs from a Coordinator turn."
    ],
    "verification": [
      "Diff the Prohibitions text and reply contract between the Coordinator and project-bot kits and confirm no difference.",
      "Run npm run build && npm test && npm run distribute:check && npm run release:check and record exact exit codes and test counts.",
      "Run node dist/cli/evcrate.js bots update --all --dry-run --json (read-only preview) and record exact per-bot status before owner-gated apply and Coordinator dry-run."
    ]
  }
]
```

- [x] <!-- evcrate-task:docs-cross-harness-routing-update --> Document cross-harness single-read evc-cmd-* routing and template 1.1.0 in docs
- [ ] <!-- evcrate-task:verification-gates-and-live-rollout-smoke --> Run full repo verification gates and owner-gated cross-harness rollout smoke (PARTIAL: gates exit 0 in clean copy; live rollout and smoke not run)

## Success Criteria

- All repository verification gates (`build`, `test`, `distribute:check`, `release:check`) pass with exit code 0.
- All updated docs are `<= 800` LOC and accurately describe implemented behavior.
- Owner-gated live rollout leaves the approved bots at `1.1.0` `current`, and the smokes pass without double-reads or wrong-harness paths.

## Risk Assessment

- **Risk:** Updating live `~/.orca/bots/*` while a bot has an active turn could cause `CAS_CONFLICT` or mid-turn rule drift.
  - **Mitigation:** Enforce idle-bot precondition (pause bot / verify zero active chats via `orca bot chats --all`) and run `--dry-run` before `--apply`.
- **Risk:** Live rollout rollback if Coordinator or project bot misbehaves after update.
  - **Mitigation:** Coordinator has timestamped `<bot-home>.bak-<yymmdd>` backup (`bots/orca/coordinator/README.md`); project bots have automatic `<state-home>/bot-backups/<name>-<timestamp>/backup.json` snapshots (`docs/orca-bot-architecture.md#manual-restore-from-backupjson`). Roll back Coordinator first: the old Coordinator works with `1.1.0` bots because it sends the full body and no Command Reference. A new Coordinator stops on a bot restored to `1.0.0` (`outdated`).

- **Risk:** The live smoke leaves a bot on a test model, since `orca bot set` is lasting.
  - **Mitigation:** Use `SmokeTest` only, tell the owner, and record the value.

## Security Considerations

- Live rollout never overwrites `MEMORY.md` or `SOUL.md` user practices blindly and never touches `bot.json`, `AGENTS.md`, `CLAUDE.md`, or `memory/*.md`.
- Dry-run smoke verifies no secrets leak and no unauthorized git push/merge/PR occurs.

## Next Steps

- After Phase 04 completion and owner review, proceed to commit/PR only when explicitly authorized by the owner.

## Status (2026-12-16)
- Result: IN PROGRESS, partial. Not Done.
- Task `docs-cross-harness-routing-update`: DONE. Files: `docs/orca-bot-architecture.md`, `docs/system-architecture.md`, `docs/project-changelog.md`.
- Task `verification-gates-and-live-rollout-smoke`: PARTIAL.
  - `npm run build`, `npm test`, `npm run distribute:check`, `npm run release:check`: exit 0 in a clean copy. Real tree blocked only by a live `.claude/scheduled_tasks.lock` (environmental).
  - Live rollout, bot update/apply, cross-harness dry-run and Smokes 1–5: NOT run. Owner-gated.
  - Prerequisites open: `evcrate` on Orca PATH; `SmokeTest` repository missing.
  - Live smoke has NOT passed. Do not record it as passed until run and evidence recorded in `reports/verification-and-smoke.md`.
- Plan-level review: cycles 8.5/10 → 9.0/10, 0 critical; user approved 2026-12-16. Reports: `plans/reports/merge-risk-261216-261215-2350-coordinator-evc-cmd-routing.md`, `plans/reports/merge-risk-261216-261215-2350-coordinator-evc-cmd-routing-2.md`.
- Open suggestions: S-A, S-B, S-C (see [plan.md](./plan.md#unresolved-questions)).
