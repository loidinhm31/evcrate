# Phase 06: install + smoke

## install-kit (2026-12-13): done
- Backup: `~/.orca/bots/coordinator.bak-261213` (owner-made).
- SOUL: `cmp` kit vs bot 0. Ability: `diff -r` kit vs bot 0. `.claude/skills`, `.agents/skills` links resolve.
- Memory vs backup: 0 lines removed; 5 seed lines appended; `memory/` diff empty. One extra added line is the bot's own, written after backup.
- `AGENTS.md`, `CLAUDE.md`, `bot.json`: unchanged.
- Seed result: config already present (`mode: orca`), kept. **Deviation (owner-approved):** `publish --apply` skipped to avoid repeating review C1.

## Pre-smoke
- Test gate PASS ([tester](phase-06-tester.md)): npm 861 (859 pass, 0 fail, 2 env skips), Pi 59/59.
- **Deviation (owner-approved):** rollback committed before smoke (`6892966d`) for a clean base.
- **Deviation:** scratch branch lives in its own Orca worktree `~/orca/workspaces/evcrate/coordinator-smoke` (keeps main checkout on the feature branch); throwaway plan `3ae0589c`.

## smoke-test: done (required mitigation ask waived by owner 2026-12-13; untested)
| Check | Result |
|---|---|
| Ability visible | pass: bot chats read it; `.claude/skills` and `.agents/skills` links resolve |
| Dry run | pass: steps, routes, sources, placement as expected; no workers |
| Real run: separate workers, routes, receipts | pass with deviations: implement/test/review terminal receipts PASS; implement worker made no subagent calls (read from its `agy` transcript `70cd9443`; Orca holds none). Chat receipts: first implement (stopped), docs (owner waived), git-manager (stopped after it had committed; owner kept the commit) |
| Terminal receipt keys | pass: `outcome.kind` terminal, `term_…` handle, `prompt.outcome=handed-to-terminal`; `receipt.detail` not recorded |
| Actor parity | pass: 6/6 worker specs end with the byte-equal actor body (diff exit codes not recorded) |
| Owner gate + ask/reply | partial: 3 gates on item 17; coordinator `ask` answered twice. No mitigation step ran, so "mitigation worker asks before editing" not exercised (owner waived) |
| Integration, cleanup, ledger | pass: integrated `b2d9f41`; ledger written; scratch worktrees and branches removed. Evidence: [ledger](phase-06-smoke-run-ledger.md), [review](phase-06-smoke-code-review.md), [merge risk](phase-06-smoke-merge-risk.md) |
| Unlisted role native | pass: `evc-project-manager`, `source:"default"`, native subagent `4df99499`, no task or worker |
| Question tool rule | pass: chat `5e14e5e4` called `ask_question`, owner answered on the card. Notification not observed in records |
| Invalid route blocked | pass: chat `9c91db1e`, selector `CONFIG_INVALID`, bot stopped at Route; 0 tasks, 0 dispatches; file restored (`git diff --quiet` 0). Its closing question was typed, not asked with the tool; rule sentence added for stop reports (not retested) |
| Memory additions only after smoke | pass: 0 MEMORY.md lines removed, 0 memory files missing. One `memory/` topic note was corrected on owner request |
| Scratch branch deleted, feature branch unchanged | pass: feature branch still `6892966d` |

## Findings so far
- Bot chat ran on `agy` (Gemini 4 Hydrogen Medium), read the ability via `.agents/skills`.
- Owner got no notification: gates written as reply text, no question tool call. Kit does not say how to ask.
- Receipt splits requested `gemini-4-hydrogen-high` into model `gemini-4-hydrogen` + effort `high`; kit's "requested = effective" rule does not cover this.

## Update 2026-12-13 (after terminal fallback; from the run ledger)
- Terminal coordinator `run_1397a9247181`: implement, test, review receipts PASS (`mode=terminal`, models unsplit). Stopped after review; owner gate pending on bot item 17.
- Model/effort split seen only on the structured (Chat) receipt.
- First handoff `--repo path:` failed `agent_session_operation_unknown`; `--repo id:` passed. Fixed: kit now uses `--repo id:` (`path:` gives `repo_not_found` for a worktree).
- One task (`task_f3b7775a9da2`) left unlaunched: `task-create` ran in parallel with the actor check (open).
- "Needs your decision" in the smoke chat was a heading typed in the reply, no tool call, so nothing was recorded as waiting. Cause: `workflow-map.md` said only "asked in the bot chat". Fixed: kit requires the harness question tool (names in harness-invocation.md). Notification from `ask_question` not yet tested live. Bot note `memory/antigravity-cli-orchestration.md` corrected.
- `omp` docs worker from the terminal coordinator came up as Chat; owner accepted it for that worker. The `claude` git-manager did too. Both followed the bot's dispatch to that coordinator (cause inferred). Fixed: kit fallback now covers any harness (not retested).
