# Phase 04 Verification & Live Smoke (261216)

## Repo gates (real tree, after `.claude/` leftover removed)

| Gate | Exit | Detail |
|---|---|---|
| `npm run build` | 0 | |
| `npm test` | 0 | 984 tests, 982 pass, 0 fail, 2 skipped (environmental) |
| `npm run distribute:check` | 0 | |
| `npm run release:check` | 0 | |
| `node --test tests/bots/*.test.mjs` | 0 | 106/106 (after rule-2 edit) |

## Rollout (owner-approved; `npm link` used, removed after)

- Coordinator: backup `~/.orca/bots/coordinator.bak-261216`; SOUL + `skills/evc-orca-coordinator` from kit (`diff -r` clean); MEMORY.md additions only.
- `evcrate bots update` dry-run then `--apply`, no `--force`: SmokeTest, eigenair, eigenairui, jaspertools 1.0.0 -> 1.1.0. Final `bots status`: 4 current, drift 0. Backups in `~/.local/state/evcrate/bot-backups/`.
- Skipped `evcrate publish --apply` (may overwrite settings/hooks; not needed).

## Smokes (SmokeTest repo `/home/loidinh/WS/evc-project-bot-smoke`)

| # | Case | Result | Evidence |
|---|---|---|---|
| 1 | claude bot paths (dry-run) | PASS | `~/.claude/commands/evc-cmd-{brainstorm,code}.md`; code Steps 1-2 only; reply `msg_c894f7f01f8b` |
| 2 | antigravity bot paths + reuse follow-up | PASS | `~/.gemini/config/skills/evc-cmd-*/SKILL.md`; follow-up omits body/Command Reference; fix route row D |
| 3 | missing install | PASS | empty HOME -> empty path -> stop and ask, no fallback (re-run independently) |
| 4 | model + effort | PASS | see below |
| 5 | live fix (`evc-cmd-fix-x-test`) | PASS | worktree `smoke-5`, branch `feat/smoke-5-fix-average`, 1-line fix, `npm test` 3/3, main untouched `75d616d`, no remote; reviewer 9/10 |

### Smoke 4 detail (`msg_307a9b02931c` -> reply `msg_13175e18ee77`)

- Validated via `orca agent models --agent antigravity --environment local --json` (model `gemini-4-carbon`, efforts low/medium/high).
- Idle check (2 SmokeTest chats `done`), then `orca bot set --environment local --bot SmokeTest --model gemini-4-carbon --effort low --json` exit 0, no extra question. Ledger `~/.orca/bots/coordinator/runs/smoke-4.md` holds it.
- Live `orca agent list` entry: workspace SmokeTest, state working.
- Actual model from harness transcript (`~/.config/orca/agy-sessions/.../transcript.jsonl`): `gemini-4-carbon-low` on 9 planner steps (verified independently).
- Part B: request `gemini-4-neon-high` -> not a listed id -> no `orca bot set`, ask owner with listed ids.
- Read-only: smoke repo 0 changes, 2 branches.

## Kit change made during smoke

Rule 2 of `project-bot-implementor.md` now validates model/effort via `orca agent models --agent <bot-harness>`; model and effort are separate values. Mirrored in `docs/orca-bot-architecture.md`. Uncommitted.

## Cleanup

`npm unlink -g evcrate` done; temp Coordinator memory line `project evc-project-bot-smoke -> bot:SmokeTest` forgotten.

## Real-case history review (2026-12-17 to 12-22)

Data: 125 handoffs, 152 bot replies (124 `done`, 6 `needs-decision`, 3 `blocked`; all 9 stops legitimate), 6 ledgers, 4 live Coordinator chats.

Working: first handoffs carry Command Reference, boundary override, Prohibitions, reply contract; dirty-main ask-once fired in 3 runs; model split used (`gemini-4-neon-high`); merges local `--no-ff`, nothing pushed, worktrees removed; P4 plan flow ran to hydrate (23 tasks); claude-harness paths worked (CrateVault, EigenAir).

Gaps found and fixed in the kit (this session):
- **Gap 1:** claude chat `82a7d403` (continued session) sent 12 EigenAir handoffs with no Command Reference, Owned paths, Prohibitions or reply contract; read-only asks went as `handoff`. Fix: SOUL.md line "read `project-bot-implementor.md` before the first message to a project bot and after any context carry-over; read-only ask = `--type question`".
- **Gap 2:** 11 fix handoffs after a `code` turn reused the reuse line with no `fix-x-<variant>` Command Reference (6 of 11 replies lacked `Cause:`). Fix: first fix turn after a code turn carries a new Command Reference; later same-variant turns carry the reuse line only. Kit table, follow-up rule and `docs/orca-bot-architecture.md` row 4 updated.
- Earlier this session: rule 2 model/effort split, dirty-main check before worktree, ledger lines for the models and idle checks.

Checks after the fixes: `node --test tests/bots/*.test.mjs` 106/106; installed Coordinator `SOUL.md` and `skills/evc-orca-coordinator` re-synced (backup `~/.local/state/evcrate/bot-backups/coordinator-261222`), `diff -r` clean. Project bots unchanged by these edits (Coordinator is not template-managed).

Not verified: bots read each command file exactly once; one worker "usage limit" escalation on 12-17T12:51.

## Remaining risks

- SmokeTest bot now bound to `gemini-4-carbon`/`low`; prior value not shown by Orca (catalog default `gemini-4-neon`/`high`).
- Worktree `smoke-5` + branch `feat/smoke-5-fix-average` kept.
- 2 environmental test skips.
- Kit and docs edits uncommitted; installed coordinator copy synced.

## Unresolved questions

- Commit the phase-04 finalization and the two kit fixes?
- Re-run `npm link` (`evcrate` is off PATH again; the Coordinator continued from `MEMORY.md` and `orca bot list`)?
- Owner runs `node dist/cli/evcrate.js bots update --all --dry-run` to confirm no changes.
