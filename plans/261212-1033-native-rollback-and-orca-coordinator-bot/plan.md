---
title: "Native-only workflows + reusable Orca Coordinator bot kit"
description: "Remove Orca workflow text from EVCrate (keep merge-risk flow and the orchestration.json system), move Orca coordination into a reusable bot kit at bots/orca/coordinator with role-level dispatch, install it into the coordinator bot."
status: completed
priority: P1
effort: 12h
branch: feat/native-workflows-coordinator-bot
tags: [rollback, workflow, orchestration, orca, bot]
created: 2026-12-12
---

# Native-only workflows + Orca Coordinator bot kit

Design authority: [approved brainstorm report, rev 2](../reports/brainstorm-261212-1024-orca-rollback-and-coordinator-bot-kit.md) (D1–D10, buckets A–E, wording table). Research: [researcher-01](./research/researcher-01-coordinator-design.md), [researcher-02](./research/researcher-02-orca-bot-authoring.md).

<!-- evcrate-progress:start -->
Tasks: 20/20 completed; remaining: 0.
<!-- evcrate-progress:end -->

## Phases

| # | Phase | Status | Effort | Link |
|---|---|---|---|---|
| 1 | Prerequisites + baseline capture | DONE (2026-12-12) | 0.5h | [phase-01](./phase-01-prerequisites-and-baseline.md) |
| 2 | Coordinator bot kit authoring | DONE (2026-12-12T21:04:27+07:00) | 3h | [phase-02](./phase-02-coordinator-bot-kit.md) |
| 3 | Canonical rollback + merge-risk replay | DONE (2026-12-13T00:03:53+07:00) | 3h | [phase-03](./phase-03-canonical-rollback.md) |
| 4 | Adapter Orca text, test split, selector `source`, docs | DONE (2026-12-13T01:27:47+07:00) | 2h | [phase-04](./phase-04-code-tests-config-docs.md) |
| 5 | Regenerate, verify, republish HOME | DONE (2026-12-13; time not captured) | 1h | [phase-05](./phase-05-regenerate-verify-publish.md) |
| 6 | Install kit, smoke test, commit | DONE (2026-12-13; time not captured; install, smoke and commit) | 2.5h | [phase-06](./phase-06-install-and-smoke.md) |

## Deferred Phase 03 review items
Owner-approved deferrals; no fixes in Phase 03:
- **W1:** The hunk-map table omits three repeated `Mitigate risks` line references, although the canonical lines are present.
- **W2:** `evc-cmd-code.md` wait-loop cycle-count wording conflicts with mitigation edits incrementing the cycle.
- **S1:** Critical/all-issue fix branches omit the explicit passing `evc-tester` result wording used by warning/mitigation branches.
- **S2:** `evc-cmd-review-x-risk.md` wording is ambiguous between a failed test result and failed delegation.

## Deferred Phase 05 review items
Owner-approved review 8.5/10 (2026-12-13); no fixes in Phase 05:
- **C1 (open, mitigated by hand):** publisher `update` overwrites user-owned keys and Orca hooks in `.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.gemini/config/hooks.json`; `.evcrateignore` `#target/` lost. Restored from backup after apply. Next publish overwrites again: back up first or fix publisher merge before any further publish.
- **W1 (resolved):** `reports/phase-05-verification.md` now states that the mode check proves nothing (`core.filemode=false`). On-disk mode mismatches exist; no publish or commit impact.
- **W2:** HOME Claude tree had 9 of 857 files differing from HEAD build (cause unverified); dry run showed 528 updates. Only the claude tree was compared file by file.
- **S2:** AskUserQuestion transform yields "Use ask the user (header: ...)" in `.omp`/`.copilot` projections (pre-existing, merge-risk commit `a1d86e36`); separate adapter fix.
- **S3:** `git diff --check` trailing whitespace in restored canonical text; cosmetic.

## Deferred Phase 04 review items
Owner-approved deferrals; no fixes in Phase 04:
- **W1 (resolved 2026-12-13, owner request):** the kept D5 `Task` regex in `translatePrompt` has a focused preservation/rewrite test in Pi `command-files.test.mjs`; Pi tests 59/59.
- **S1:** `docs/project-changelog.md:13` has an ambiguous pronoun antecedent.
- **S2:** README and architecture docs do not state the stop rule for an explicitly requested Orca worker without a `workers.roles` route.
- **S3:** `selectWorker` returns `source: 'default'` for a null worker; `main` omits `source` from output, but the intermediate value is unclear.
- **S4:** Deleting the reminder test removed the only test of `wasRecentlyInjected` throttling.

## Deferred Phase 06 review items
Owner waiver and deferrals (2026-12-13); reports and kit not edited beyond the review cycle-2 fixes. Evidence: [smoke](./reports/phase-06-smoke.md), [review cycle 2](./reports/evc-code-reviewer-261213-phase-06.md).
- **Waiver:** mitigation `ask`/`reply` path and implementer ask never ran (phase-06 `:42`). Untested.
- **Untested routes:** `ask_question` notification (only `agy` ran live); `orchestration send --type handoff` and `agent launch --surface terminal` from a chat-lineage caller; fallback `agent launch --worktree path:<path>` (`antigravity-cli-surface.md:5`, flags from `--help` only). `--repo path:` failed in smoke, `--repo id:` passed.
- **Gap:** unlisted role or `mode: native` has no `orchestration ask`; define behavior (review S6).
- **Receipts:** `receipt.detail` not recorded; structured receipt splits requested model/effort (kit "requested = effective" rule does not cover it); actor-parity diff exit codes not recorded.
- **Cleanup:** `task_f3b7775a9da2` still `ready`, never launched; close in bot.
- **Memory:** bot rewrote lines in `memory/antigravity-cli-orchestration.md` (MEMORY.md additions-only holds). Owner reviews memory later.
- **Fixes not re-reviewed:** replacement-coordinator sentence (`antigravity-cli-surface.md:5`), README backup command and table row.
- **Reports to fix before commit (out of this run's ownership):** `reports/phase-06-tester.md:8` home path (review S3; older reports carry paths too); `reports/phase-06-smoke.md:20` "Claude transcript" should read "agy transcript" (W9); `:33` stale finding (S5); `:39` error label (S7); `plans/reports/merge-risk-261213-native-rollback-orca-bot-phase-06.md` stale lines (per review: `:11,:13,:20,:24,:38,:43,:50`).
- **Kit suggestions:** S1 use `orca repo list --environment local --json`; S2 omp `ask` is interactive-only, `vscode/askQuestions` unverified.
- **Publish:** `publish --apply` skipped (owner-approved). Publisher issue C1 still open; back up config and hooks before any further publish.

## Key decisions

- Restore canonical workflow text from `3614318cf~1` per file; no `git revert`. Re-apply merge-risk (`c74b053f`) in native wording. Keep agent short descriptions, the Pi `Task` regex, the hook payload guard and the merge `5c99808` files.
- **D4:** keep the orchestration.json system: config + example, selector `scripts/orchestration-mode.cjs` (still published), `publish --orchestration-mode` + seed, their tests. Only the coordinator bot consumes it; workflows no longer reference it.
- **D2:** role-level dispatch. A role with an explicit `workers.roles` entry runs as its own Orca worker on that route; an unlisted role runs as a native subagent. The bot runs lifecycles as steps (implement → test → review/merge-risk → owner decision → docs → git on request). Reason: spread load across provider quotas.
- **D10:** every worker spec embeds the role's full actor body from `~/.claude/agents/<role>.md`, byte-equal and diff-checked.
- **D9:** the selector adds an output field `source: role|class|default`. Config schema unchanged.
- **D7:** bot install only adds or replaces files: backup; SOUL + ability copy; `publish --apply --orchestration-mode orca`; append missing memory lines; never delete or rewrite `memory/`/`MEMORY.md`.
- Kit at `bots/orca/coordinator/`: plain files, no scripts, no route values, no personal data, not in npm `files`.

## Dependencies / order

- 1 → 2 → 3 → 4 → 5 → 6, strictly sequential (one writer).
- 4 adds the selector `source` field that the phase-02 ability relies on; the kit's smoke test happens only in 6.
- 5 (HOME republish) removes the Orca protocol from published rules; the bot has no procedure until 6 installs the ability. Run 5 and 6 back to back inline in one native owner session, with no Orca dispatch in between; restart the bot and sessions after the install.

## Related plans

- `261128-2304-orca-delegation-backend` (in-progress): **superseded**; phase 01 sets its status (frontmatter + pointer only).
- `261130-0937-configurable-orca-workers` (completed): its config/selector output is kept and now feeds the bot; informational.
- `261201-0053-show-me-merge-risk-workflow` (completed): its behavior must survive; acceptance reference.
- `261204-2123-web-fetch-tool-fallback` (completed, uncommitted): docs-seeker edits = bucket C; committed in phase 1.

## Acceptance (overall)

- `git grep -il orca -- .evcrate/source/.claude` → the 6 baseline files + `scripts/orchestration-mode.cjs`; no workflow/agent/command/skill references the selector.
- Wording gate clean; `orchestration-protocol.md` equals baseline; `AGENTS.md` has "Subagent Completion Contract".
- Merge-risk behavior kept in code, x-auto, x-no-test, x-parallel, cook and git-x-pr.
- `publish --orchestration-mode` still works and seeds only when missing; the selector prints `source`.
- `npm run build`, `distribute:build`, `distribute:check`, `npm test` and the Pi target tests pass.
- The bot lists `evc-orca-coordinator`. The smoke run shows implement/tester/reviewer as separate routed workers with byte-equal actor bodies, an owner decision in chat, one ask/reply, an invalid route blocked and an unlisted role run natively. Memory diff shows additions only.

## Non-goals

Orca changes, an installer script, per-project route files in the kit, the helper bot, new EVCrate features, a version bump/release, native-host qualification claims.

## Status

Ready (2026-12-12): review done, validation done. Design rev 2 approved; role-level dispatch (D2) and actor parity (D10) are owner decisions. Follow-up review ([reports/red-team-followup-review.md](reports/red-team-followup-review.md), Orca worker agy/gemini-4-neon-high, Task `task_a2b1e329cf17`): 2 high, 3 medium, 3 low; all 8 checked against the repo, accepted and applied (phase 05 selector gate = 7 projected copies, inventories excluded; Pi command-files per-hunk; selector branch for `worker:null`/native; schema-invalid negative route; contracts L231/L432–441; `.gitignore` commit; deterministic ask trigger; memory-seed wording; memory diff timing). Earlier review ([reports/red-team-review.md](reports/red-team-review.md)): 9 findings applied. Earlier validation: 261128 superseded; plan artifacts versioned in the final commit; hook keeps payload guard, drops the Orca reminder. Validation 2 (2026-12-12): owner makes the bot backup before phase 06; memory-seed lines appended by hand, no survival check (owner reviews memory later); smoke on scratch branch `scratch/coordinator-smoke`, deleted after; no staged launch-failure check (rely on stop rule + receipt checks); `.gitignore` folded into the routes commit.

Phase 05 DONE (2026-12-13; time not captured): build, distribute:check, `npm test` 920 (918 pass, 0 fail, 2 env skips), Pi 59/59; projections regenerated; owner-approved dry run; `publish --apply` exit 0; 7 user config files restored from backup; post-checks pass (7 selector copies hash-equal, `source: role`, Subagent Completion Contract present, no Orca text in HOME protocol, `orchestration.json` untouched). Evidence: [verification](reports/phase-05-verification.md), [tester](reports/phase-05-tester.md), [review 8.5/10](reports/phase-05-code-review.md), [merge-risk](../reports/merge-risk-261213-native-rollback-orca-coordinator-bot-phase-05.md) (pre-publish snapshot).

Phase 06 DONE (2026-12-13; time not captured): kit installed (SOUL and ability diff-equal; backup `~/.orca/bots/coordinator.bak-261213`; seed kept, `publish --apply` skipped by owner); smoke test pass with owner-waived mitigation ask (untested) and implementer ask not exercised; invalid route blocked; unlisted role native; scratch branch deleted; feature branch unchanged at `6892966d`. Review cycle 2 8.5/10, 0 critical; fixes after review not re-reviewed. Evidence: [smoke](reports/phase-06-smoke.md), [review cycle 2](reports/evc-code-reviewer-261213-phase-06.md), [tester](reports/phase-06-tester.md).

**Plan status:** completed. Commits `6892966d`, `cf224b68` and the plan-evidence commit on `feat/native-workflows-coordinator-bot`; not pushed. 20 of 20 tasks. Deferred items: see Deferred Phase 06 review items.
