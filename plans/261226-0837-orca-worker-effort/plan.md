---
title: "Orca worker reasoning effort"
description: "Add route `effort` to orchestration.json; the Orca coordinator launches with it and stops when the receipt does not confirm it."
status: in-progress
priority: P2
effort: 1.5h
branch: feat/orca-effort-plan
tags: [orca, orchestration, coordinator, windows, wsl]
created: 2026-12-26
---

# Orca worker reasoning effort

Base `853b1130`. `effort` below is agent run time; owner approvals and WSL installs are extra.

## Problem (observed 2026-12-26, Orca CLI 1.4.322, native Windows)
- The selector rejects any `effort` key (`validateRoute`, `.evcrate/source/.claude/scripts/orchestration-mode.cjs:267`) and the coordinator never passes `--effort`.
- Claude Haiku workers launched without effort report requested/effective `null` and runtime `medium`.
- Antigravity suffix models usually split (`gemini-4-neon-high` → `gemini-4-neon` + `high`); one receipt kept the suffix with effort `null`. OMP `:xhigh` is passed verbatim with effort `null`.
- `worker-start --help` and `agent launch --help` both list `--effort`, which requires `--model`.

## Phases
| # | Phase | Status | Effort | Depends on |
|---|---|---|---|---|
| 1 | [Host behaviour check](phase-01-host-behaviour-check.md) | completed | 20m | owner approval for live workers |
| 2 | [Selector `effort` field](phase-02-selector-effort-field.md) | completed | 15m | — |
| 3 | [Coordinator launch and receipt](phase-03-coordinator-launch-and-receipt.md) | completed | 15m | 1, 2 |
| 4 | [Docs and example](phase-04-docs-and-example.md) | completed | 10m | 3 |
| 5 | [Windows and WSL validation, rollout](phase-05-validation-and-rollout.md) | pending | 30m | 4 |

## Preflight contract
- **Output:** optional `effort` per route; coordinator passes, verifies and reports it; tests, docs, version bump.
- **Acceptance:** (a) a configured effort is confirmed by the effective and, where reported, runtime values, else the worker is stopped (sole exception: an opt-in terminal worker that shows no effort is `requested, not confirmed`); (b) no configured effort → launch as today and report the effort that ran, never as verified; (c) configs without `effort` give unchanged selector output; (d) `effort` without `model`, or malformed, is `CONFIG_INVALID`; (e) Windows and Linux (WSL) results recorded separately.
- **In scope:** selector and generated copies, coordinator kit, tests, docs, `.evcrate/orchestration.example.json`.
- **Out of scope / non-goals:** editing live `.evcrate/orchestration.json` or HOME config; changing route choices or precedence; project-bot agent settings; a per-provider effort list in the selector; fallback or retry with another effort; new harness support.
- **Risk / public contract:** `orchestration.json` schema, selector JSON output, coordinator kit version, launch behaviour.
- **Affected:** listed per phase with action. **Testing:** selector and bot tests, `distribute:check`, live receipts, WSL run.

## Decisions taken as defaults (owner may change before implementation)
1. `effort` is optional. Requiring it would reject every existing config and stop all dispatch.
2. The selector checks shape only (lowercase token, needs `model`). Orca decides which levels a model accepts.
3. One spelling per route: `effort` with a base model id, or a level inside the model string. Both → stop before launch and ask.
4. Route `effort` does not apply to project-bot turns, as route `model` does not today.
5. Terminal workers keep today's `requested, not confirmed` exception instead of stopping.

## Compatibility and rollout order
- Old selector + `effort` in a config → `CONFIG_INVALID`, all dispatch stops (fail closed).
- **New selector + old coordinator kit ignores `effort` silently.** Add `effort` to a config only after both are updated.
- Order: merge → back up HOME config → publish every installed target → owner updates the idle coordinator (1.1.0) and restarts it → owner adds `effort`.
- Rollback: remove `effort` from all configs first, then restore the previous selector and kit (phase 5).

## Side-effect review checklist
| Area | Finding |
|---|---|
| Auth / permissions | No change. Live checks, publish, bot update and WSL sign-in need owner approval. |
| API / client compatibility | Schema gains a key; see rollout order. |
| DB / migrations / integrity | None. Config migration is optional and manual. |
| Business logic | Confirmed suffix models launch as base model + `--effort`; same intent, verified. |
| Security / privacy / logging | Ledger adds effort values only; selector errors stay content-free. |
| Performance / resources | One catalog read per harness per run; higher effort costs more quota. |
| Docs / config / deployment | README, architecture, CLI guide, kit README, changelog; publish replaces HOME settings files. |

## OMP route provenance
- The project `evc-scout` OMP route entered in commit `abe101ede` (2026-12-02, "update workspace worker routes"), which changed only `.evcrate/orchestration.json`. The example got OMP later (`9a514484d`).
- Product code writes only `{"mode"}` (`src/cli/orchestration-mode-seed.ts`). No setup prompt or template in the tracked tree, commit messages or bot memory mentions the route.
- **Conclusion:** no evidence a setup prompt created it; no defect established; **no product fix scoped**. Limit: the commit does not show what drafted it, and session transcripts were not searched. A fix needs the prompt text or transcript that produced the edit.
- It applies in this repo because a project config replaces the HOME config as a whole. That is documented behaviour.

## Related plans
- [Windows support](../261225-0930-windows-support/plan.md): overlap on `README.md`, `docs/system-architecture.md`, `docs/interactive-cli.md`, `docs/codebase-summary.md`, changelog; serialize those edits. Its pending phases cover publish on Windows (menu is Linux-only, `src/cli/interactive/targets-area.ts:22`), which can block the Windows rollout step, not the code.
- No `docs/architecture.md`; `docs/system-architecture.md` is used.

## Validation status
Phase 02 completed at `990ecc487cfcc74f0ca1a94e5be1e4233db4cf60`. Windows and WSL selector, distribution, registry and adapter checks passed. Independent review scored 9.5/10 with low merge risk and no critical findings. Owner approved Phase 02 closeout. Remaining phases are pending.
Independent review (`task_f6170434ae40`): revise; its 3 critical and 4 warning findings are applied in phases 1, 3, 4 and 5. The revision is not re-reviewed. Owner validation not run.

## Unresolved questions (none blocks phases 2–4)
- Which effort should the Haiku routes use? No value is assumed.
- May Orca and one harness be installed and signed in inside WSL `Ubuntu-22.04`? Without it the Linux live check stays not run.
- Which prompt or session is believed to have written the OMP route?
