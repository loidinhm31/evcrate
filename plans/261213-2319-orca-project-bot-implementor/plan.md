---
title: "Orca project-bot implementor + evcrate bots template CLI"
description: "Ship the bots/orca/project-bot template kit, the evcrate bots list/status/install/update CLI with manifest-tracked safe updates, Coordinator hub-and-spoke Step 2 edits, docs, and owner-gated live smoke."
status: in-progress
priority: P1
effort: 23h
branch: feat/orca-project-bot-implementor
tags: [feature, cli, orca, bot, docs]
created: 2026-12-13
---

# Orca project-bot implementor + `evcrate bots` CLI

Design authority: [ADR rev 2](../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) (D1–D8, §4.1–4.4, §6 gates). Frozen interfaces F1–F8, owner decisions Q1/Q2, codebase evidence: [design brief](./reports/design-brief.md) incl. binding **Amendments A1–A12** (supersede conflicting brief text). Do not reopen either.

Review: [plan-review.md](./reports/plan-review.md), 12/12 accepted (A1–A12). Validation: 2026-12-14 mode=prompt, V1–V4 applied (design brief "Validation decisions").

<!-- evcrate-progress:start -->
Tasks: 15/23 completed; remaining: 8.
<!-- evcrate-progress:end -->

## Phases

| # | Phase | Status | Effort | Link |
|---|---|---|---|---|
| 1 | Project-bot template kit (F1–F3 content) | DONE (2026-12-14, Asia/Saigon) | 2h | [phase-01](./phase-01-project-bot-template-kit.md) |
| 2 | `src/bots/` library + unit tests (F1–F5, F8) | DONE (2026-12-14 02:35, Asia/Saigon; approved with noted issues, review 9/10) | 8h | [phase-02](./phase-02-bots-library-and-tests.md) |
| 3 | CLI wiring, output, packaging, integration test (F6–F7) | DONE (2026-12-14, Asia/Saigon; user approved, review 10/10) | 4h | [phase-03](./phase-03-cli-wiring-and-packaging.md) |
| 4 | Coordinator kit: bot-implementor branch + routing | DONE (2026-12-14, Asia/Saigon; user approved; review 7 → 8.5 → 9/10, 0 critical) | 3h | [phase-04](./phase-04-coordinator-kit-edits.md) |
| 5 | Docs: orca-bot-architecture + links/summaries + changelog condense (V3) | Pending | 2h | [phase-05](./phase-05-docs.md) |
| 6 | Full verification gates | Pending | 1h | [phase-06](./phase-06-verification-gates.md) |
| 7 | Owner-gated live install + Orca smoke (a)–(d) on throwaway repo (V2) | Pending | 3h | [phase-07](./phase-07-live-install-and-smoke.md) |

## Dependencies / order

- Task DAG lives in phase `evcrate-tasks` fences. Phase order: {1 ∥ 2 ∥ 4} → 3 → 5 → 6 → 7.
- 1, 2, 4 have disjoint files: 1 writes `bots/orca/project-bot/**`, 2 writes `src/bots/**`, `tests/bots/**`, `tests/fixtures/bots/**`, 4 writes `bots/orca/coordinator/**`. Phase 2 uses a fixture template, not the real kit.
- Inside phase 2 (A7): `bots-template-loading` first (owns shared `tests/bots/bots-test-helpers.mjs`); then `bots-content-renderers` ∥ `bots-manifest-registry` (disjoint; separate worktrees for whole-repo `npm run build`, else serial). Integration owner: `bots-apply-and-operations`; repo-wide: phase 6.
- Phase 3 (A1): `bots-cli-arguments` adds `main.ts` label + `dispatch.ts` stub so build stays green; `bots-cli-dispatch-output` replaces the stub.
- 3 needs 1 (kit packaged + e2e) and 2 (library). 5 needs 3 + 4 (docs describe final CLI/routing). 7 needs 6 green; a phase-7 reopen of code/test/kit tasks re-runs phase 6 (A12).
- One writer per file at a time; sequential tasks may reuse a file (`docs/orca-bot-architecture.md`: phase 5 then phase 7).

## Related plans

- `plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md` (completed): base for `bots/orca/coordinator/`. Its D7 "kit not in npm files" is **superseded for `bots/orca/**`** by ADR D6 (phase 3 adds `bots/orca/**` to `package.json#files`). Its phase-06 deferred item "mitigation ask/reply untested" is informational; smoke (b) exercises the project-bot `reply` path.
- `plans/261128-2304-orca-delegation-backend/` (superseded): informational only.
- Other unfinished plans (`261013`, `261015`, `261022*`, `261130*`, `261201`, `261204`) touch vscode/sonar/test-orchestrator areas: no writable overlap, informational.

## Key decisions

- D1 hub-and-spoke: Coordinator owns lifecycle/worktrees/gates/integration; `bot:<project-bot>` is default Step 2 implementor, zero nested workers.
- D2 3-pattern routing A/B/C; D3 bare worktree + `--chat new` handoff + `reply`; D4 fail-closed hybrid fallback with bounded non-secret memory excerpt; D5 discovery = `evcrate bots status --all --json` (`project.id` → `orcaBotName`) + Coordinator `MEMORY.md`, address `bot:<orcaBotName>`; SOUL tag cross-check only (A4, A10).
- D6 `evcrate bots list|status|install|update`; D7 identity in `<bot-home>/.evcrate/bot-manifest.json` + `<state-home>/orca-bots.json`; D8 `replace` / `managed-blocks` / `seed-append` with SHA-256 drift, fail closed unless `--force`, backup first.
- Q1: only `orca-project-bot` ships (A6); `--template orca-coordinator` → `CAPABILITY_UNSUPPORTED`. Q2: install requires Orca-created `bot.json` with string `id` and `name` (else `VALIDATION_INVALID`, V4); no `--scaffold-only`. Install over customised `SOUL.md`/existing tracked files → `DRIFT_DETECTED` unless `install --force` (A2).
- Safety (A3, A5, A8, A9, A11): per-file CAS, our-hash-only rollback, created-dir cleanup, prunes backed up, exclusive backup dir; `templateHash` covers `managed`; target allowlist; orphans never updated; `--apply` only while bot idle.
- V1: project bot makes one local commit on `<wt-branch>` after verification; never push/merge/PR; Coordinator reviews it and owns merge/PR. V2: smoke runs on a separate throwaway git repo outside this repository, removed afterwards. V3: condense oldest archive entries + move oldest changelog entries verbatim so both changelog files stay ≤800 LOC.
- Bots stay **outside** the resource-control / request-file protocol (new `evcrate-cli` result envelope F7).
- `DRIFT_DETECTED` / `ALREADY_INSTALLED` / `IDENTITY_MISMATCH` are `status:'conflict'` payload codes (exit 4); **no new error code** (`src/errors/control-plane-error.ts` unchanged).

## Acceptance (overall)

- ADR §6 gates 1–4 pass: docs doc ≤800 LOC + links; install/update semantics proven by unit + CLI integration tests; `npm run build`, `npm test`, `npm run release:check`, `npm run distribute:check` green; `npm pack --dry-run` lists `bots/orca/project-bot/template.json`.
- ADR §6 gate 5 (live smoke a–d) passes or each failure is recorded with owner disposition; Q3 permission finding documented.
- `AGENTS.md`, `CLAUDE.md`, `bot.json`, `memory/*` of any bot home never written by the CLI (tested).

## Non-goals

Coordinator template adoption (follow-up plan); `--scaffold-only`; edits to `.evcrate/source/.claude/**`, `orchestration.json` schema, `scripts/orchestration-mode.cjs`; Orca changes; resource-control support for bots; Windows bot-home paths beyond `homeRoot` join; version bump/release/publish; commit/push without explicit owner request.

## Unresolved questions

1. ADR Q3: Orca permission mode a project bot needs to edit external worktrees without prompts → discovered in phase 7 (`record-orca-permission-mode`).
2. Address form: schema decided (`orcaBotName`, A4); phase 7 only confirms `send --to bot:<orcaBotName>` accepts the display name (vs dir basename).
3. Review open items: does Orca `endBotTurnMemory` rewrite externally inserted seed lines; does Orca create `.claude/skills` links for a bot created without `skills/` → both checked in phase 7 (A12).
