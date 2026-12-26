# Phase 3: Coordinator launch and receipt

## Context Links
- [Plan](plan.md) · [Phase 1](phase-01-host-behaviour-check.md)
- `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md` environment rule, steps 4, 6, 7, 8, Rules, Run ledger
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/terminal-workers.md`
- `references/project-bot-implementor.md` (catalog command and suffix split already used for `orca bot set`)

## Overview
Priority P2 · completed · Pass the configured effort and stop when it is not confirmed.

## Key Insights
- Step 7 checks harness and model only, and accepts any `<model>-<effort>` split without checking the level.
- `effective.effort: null` can hide a runtime `medium`.
- Selector errors carry only a code (`{"ok":false,"error":{"code":"CONFIG_INVALID"}}`), so the coordinator cannot tell which key failed.
- Rules demand a fresh worker for any route with a model, and also allow follow-up Dispatches.
- Phase 1 decides the OMP, suffix, follow-up and terminal branches; the rules below are the expected ones.

## Requirements
**Environment:** add `worker-show` to the `--environment local` list; every `orca agent models` call passes it too.

**Effort tokens `T`** (suffix detection in the ability only; the selector has no list): `off, none, minimal, low, medium, high, xhigh, max, ultra, ultracode, persistent, default` (values in the 2026-12-26 catalogs and `worker-start --help`).

**Suffix level `t`** (in `T`): harness `omp` and `worker.model` ends `:t`; other harness and `worker.model` is not a listed id and ends `-t`. A listed id is never split. Catalog: `orca agent models --agent <harness> --environment local --json`, once per harness per run. A suffix is *confirmed* for OMP `:t`, or when the catalog lists the base id with effort `t`.

**Resolve at step 4** (expected level `X`):

| Route model | `worker.effort` | Launch | `X` |
|---|---|---|---|
| no suffix | set | model + `--effort <effort>` | effort |
| no suffix | absent | as today | none |
| confirmed suffix | absent | base model + `--effort t` | `t` |
| confirmed suffix | set, equal or not | stop before launch; ask the owner to keep one spelling | — |
| unconfirmed suffix (catalog unreadable, or base or `t` not listed) | absent | model verbatim, no `--effort` | `t` |
| unconfirmed suffix | set | stop before launch and ask | — |

Where an unconfirmed suffix stops, the owner may confirm that the string is a whole model id: record it in the ledger and use the "no suffix" rows.

**Receipt (step 7)** from `worker-show --dispatch <id> --environment local --json --full`, at the paths phase 1 recorded:
- Harness as today. Effective model equals the launched model; for an unconfirmed suffix with `X`, it is the base of a split.
- With `X`: effective effort equals `X`; requested effort equals `X` when passed with `--effort`; runtime effort, when present, equals `X`.
- These checks **replace** the step 7 sentence "A receipt that splits a routed `<model>-<effort>` into `model` and `effort` matches."
- Mismatch → stop the worker, check HEAD and diff, tell the owner. No relaunch with other values.

**Step 8:** whenever runtime effort was absent at step 7, with or without `X`, read `worker-show` again before accepting the result.
- Present and different from `X` → reject the result, check HEAD and diff, keep the gate open, tell the owner. No relaunch.
- Still absent with `X`: a harness that phase 1 showed reports runtime (seen: claude) → not verified, gate stays open; any other → `verified at launch only`.
- Without `X`: report `no effort configured; ran at <runtime value or "not reported">`. Never call it verified.

**Ledger and final report:** `effort: configured=<X|none> effective=<v|null> runtime=<v|not reported>`.

**Follow-ups and retries** (reword both Rules lines to match):
- A new role step always gets a fresh worker. Mail to a finished worker only continues the same step, and its Dispatch is gated by the same checks on its own receipt.
- If S6 shows follow-up receipts do not confirm effort, a route with `X` gets a fresh worker instead.
- A `--retry-of` without `--terminal` passes the same `--model` and `--effort`. With `--terminal`, `worker-start` refuses both.

**Terminal workers:** `orca agent launch --environment local … --model <model> --effort <X>`; `worker-start --terminal` takes neither, retries included.
- A launch receipt, screen or `worker-show` value with another effort is a mismatch: before `worker-start`, close the terminal; after it, stop the worker and check HEAD and diff.
- Nothing shows the effort → `requested, not confirmed` in ledger and report. This is the only exception to "confirmed or stopped", the same one the Receipt section of `terminal-workers.md` makes for the model.

**Stale selector:** do not read the config to guess the cause. On `CONFIG_INVALID`, add the fixed hint: "If your orchestration.json uses `effort`, the installed selector may be older: publish EVCrate to every installed HOME target."

**Unchanged:** project-bot turns ignore route `model` and `effort`; owner-named values still use `orca bot set`. Say so in the report when a route effort did not apply.

## Architecture
Selector stays provider-neutral; the ability normalizes, launches and verifies.

## Related Code Files
- Modify: `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md`
- Modify: `bots/orca/coordinator/skills/evc-orca-coordinator/references/terminal-workers.md`
- Modify: `bots/orca/coordinator/template.json` (`1.0.0` → `1.1.0`)
- Modify: `tests/bots/coordinator-kit.test.mjs` (version assertions; launch and receipt text present)

## Implementation Steps
1. Read the phase 1 report; adjust branches that it contradicts and escalate if it breaks an acceptance item.
2. Edit the ability: environment list, effort resolution, launch command, step 7, step 8, rules, ledger.
3. Edit terminal workers.
4. Bump the version and update tests; the update test now goes from `1.1.0` to `1.2.0`.

## Todo List
```evcrate-tasks
[
  {
    "id": "verify-effort-in-coordinator",
    "title": "Launch with the configured effort and gate on its receipt",
    "blocked_by": ["check-host-effort-behaviour", "add-effort-to-selector"],
    "allowed_files": [
      "bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md",
      "bots/orca/coordinator/skills/evc-orca-coordinator/references/terminal-workers.md",
      "bots/orca/coordinator/template.json",
      "tests/bots/coordinator-kit.test.mjs"
    ],
    "constraints": ["No fallback or retry with another effort", "Keep project-bot and native routing behaviour", "Keep SOUL managed blocks and memory seed unchanged"],
    "acceptance": ["An effort field or confirmed suffix launches with --effort; an unconfirmed suffix is accepted only on a matching split receipt", "With an expected level, the worker is stopped on a differing or missing effective value, or a differing requested or runtime value", "A route spelling effort twice, or an unconfirmed suffix with effort, stops before launch", "A route without effort reports what ran and is not called verified", "The blanket split-receipt sentence is gone and worker-show and agent models pass --environment local", "Step 8, follow-up, retry, terminal and stale-selector rules match this phase and the phase 1 report", "Kit version is 1.1.0"],
    "verification": ["npm run build", "npm run test:bots", "Walk the ability text against every phase 1 case and every resolution row and record each outcome"]
  }
]
```

- [x] <!-- evcrate-task:verify-effort-in-coordinator --> Verify effort in the coordinator

## Success Criteria
Each phase 1 case and resolution row maps to exactly one outcome: verified, stopped, or reported unverified.

## Completion Evidence
- Commit: 863b4686161d1a4b4960526de114eec45ff9d5e6.
- Native Windows: build and npm run test:bots passed with 130 pass, 0 fail and 1 skip.
- WSL Ubuntu-22.04: build and npm run test:bots passed with 131 pass, 0 fail.
- Step 8 terminal receipt late match, mismatch and absence paths were walked independently.
- Cycle 2 review scored 9.5/10 with low merge risk. The terminal warning was resolved.
- Phase 05 live suffix validation remains pending. Phases 04 and 05 remain pending.

## Risk Assessment
- Prose rules can be skipped by a model: the ledger line makes a skip visible; phase 5 tests it end to end.
- A new effort word missing from `T`: the suffix is not split, the model goes verbatim and is reported unverified; add the word.
- Catalog read fails: only suffixed strings are affected, and they are checked or stopped.

## Security Considerations
Route values are passed as quoted arguments, never interpolated into a script. No config content enters error messages.

## Next Steps
Phase 4.
