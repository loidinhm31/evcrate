# Orca worker effort host-behaviour report

**Probe scope:** Native Windows, local Orca environment, read-only worker specs. Results below are limited to the stored launch/worker receipts and coordinator observations; they are not cross-platform qualification.

## Evidence and receipt paths

For `worker-show --json --full` receipts, the observed effort fields are:

- Requested: `result.worker.startOptions.launch.requested.effort`
- Effective: `result.worker.startOptions.launch.effective.effort`
- Runtime: `result.worker.startOptions.runtime.effort`

`runtime` is absent (not `null`) in the Antigravity and OMP receipts; it is present for settled Claude S1/S2 and S6 records. S8 never reached an admitted worker, so its receipt has no runtime object. The checked launch records are in `C:/Users/loidi/.orca/bots/coordinator-pc/runs/` and use the case names below. S1 high has a receipt but no separate launch JSON; its invocation and exit are provided by the coordinator.

## Cases

| Case | Command / launch | Exit and observed values | Limit |
|---|---|---|---|
| S1 high | `orca orchestration worker-start --environment local --agent claude --model claude-haiku-5-5 --effort high` | Exit 0; requested `high`, effective `high`, runtime `high`; worker settled successfully (`orca-effort-s1-high-receipt.json`). | One native-Windows Claude Haiku run. |
| S1 low | `worker-start --environment local --agent claude --model claude-haiku-5-5 --effort low` | Exit 0; requested `low`, effective `low`, runtime `low`; settled (`orca-effort-s1-low-launch.json`, `orca-effort-s1-low-receipt.json`). | One native-Windows Claude Haiku run. |
| S2 | `worker-start --environment local --agent claude --model claude-haiku-5-5` (no effort) | Exit 0; requested `null`, effective `null`, runtime `medium`; settled (`orca-effort-s2-launch.json`, `orca-effort-s2-receipt.json`). | Establishes the observed default for this model/host only. |
| S3 | `worker-start --environment local --agent antigravity --model gemini-4-neon --effort high` | Exit 0; requested `high`, effective `high`; no runtime field in receipt; settled (`orca-effort-s3-launch.json`, `orca-effort-s3-receipt.json`). | Effective launch acceptance only; no runtime confirmation. |
| S4 | `worker-start --environment local --agent antigravity --model gemini-4-neon-high` (no effort) | Exit 0; requested model `gemini-4-neon-high`, requested effort `null`; effective model `gemini-4-neon`, effective effort `high`; no runtime field; settled (`orca-effort-s4-launch.json`, `orca-effort-s4-receipt.json`). | Shows a suffix split for this exact input, not catalog-wide model behavior. |
| S5 | `worker-start --environment local --agent omp --model openai-codex/gpt-6-luna --effort xhigh` | Exit 0; requested `xhigh`, effective `xhigh`; no runtime field; settled (`orca-effort-s5-launch.json`, `orca-effort-s5-receipt.json`). | Confirms accepted effective launch value, not OMP runtime application. |
| S6 | Follow-up mail via `orca orchestration send --to dispatch:ctx_ca6e3de4d549 ...` | Exit 0; receipt links `followUpOf` to S1 high. Requested/effective model and effort are `null` on the follow-up dispatch; runtime model is `claude-haiku-5-5`, runtime effort `high`; settled (`orca-effort-s6-launch.json`, `orca-effort-s6-receipt.json`). | This was a mail follow-up, not `worker-start` and not `--terminal`. Runtime matches S1, but this follow-up receipt does **not** confirm requested/effective effort. |
| S7 | `worker-start --environment local --agent claude --model claude-haiku-5-5 --effort minimal` | Exit 1; refused before dispatch: `invalid_argument`, model does not support effort `minimal`. No requested/effective/runtime worker receipt (`orca-effort-s7-launch.json`). | Host refusal for this pair only; no silent adjustment was observed. |
| S8 | `orca agent launch --environment local --surface terminal --agent claude --model claude-haiku-5-5 --effort high`, then `worker-start --environment local --terminal <terminal> ...` | Agent launch and attachment/start each exited 0. Standalone launch JSON confirms terminal placement only; the screen shows the command with `--model claude-haiku-5-5 --effort high`, then Claude Code's “Bypass Permissions” startup menu. Receipt requested agent/model/effort are `null`; effective agent is `claude`, effective model/effort are `null`; runtime absent. Coordinator stopped dispatch and closed the terminal without accepting the menu (`orca-effort-s8-terminal-launch.json`, `orca-effort-s8-attach.json`, `orca-effort-s8-screen.json`, `orca-effort-s8-receipt.json`). | No worker brief was sent and no runtime effort was confirmed. Treat as `requested, not confirmed`, not success or failure of effort application. |

## Phase 03 implications

Apply the approved Phase 03 resolution and receipt rules without broadening these observations:

- **Explicit effort:** launch with `--effort`; verify requested and effective effort against the expected value, and runtime when present. S1 high/low confirm this on Claude. S3 confirms only requested/effective Antigravity launch values; runtime is unreported. S5 confirms only requested/effective OMP launch values; runtime is unreported.
- **Suffixes:** S4 demonstrates that this exact input can split to `gemini-4-neon` plus `high` on this host; it does not establish catalog confirmation. For an **unconfirmed suffix with no explicit effort**, Phase 03 requires launching the full model string verbatim with no `--effort`, with suffix level `high` as expected `X`. Accept only a receipt whose effective model is the base (`gemini-4-neon`) and effective effort is `high`, and whose runtime effort is also `high` when present. Before that matching receipt, the suffix is unconfirmed. After a matching receipt, a present runtime value must also match; if runtime remains absent after the Step 8 re-read, Antigravity is `verified at launch only` under Phase 03, while a harness observed to report runtime (Claude) remains unverified. If the suffix is not split on the receipt, the values mismatch and the worker is stopped. With explicit route effort on an unconfirmed suffix, stop before launch and ask the owner; do not infer a split from S4.
- **No configured effort:** S2 shows requested/effective `null` while runtime reports `medium`; report the observed runtime, never label the route effort verified.
- **Follow-up Dispatch:** S6 runtime remains `high`, but both requested and effective effort are `null`. Under Phase 03, a route with expected effort `X` must use a fresh worker if a follow-up receipt does not confirm it; the observed runtime alone does not satisfy the receipt contract.
- **Terminal worker:** S8 is the Phase 03 exception: when the terminal launch/screen/receipt does not establish an accepted effort, record `requested, not confirmed`. Stop/close before accepting; do not claim runtime confirmation or relaunch with alternate values. The standalone launch JSON proves terminal placement only; the screen showed the requested command arguments and safety prompt, not a worker result.
- **Catalog refusal:** S7 is a stop-before-dispatch result, not a runtime mismatch; no retry with a different effort is justified by this evidence.

## Cleanup and boundaries

The coordinator reports stopping the S8 dispatch and closing its terminal. The stored cleanup summary marks the S8 worker stopped and its terminal `retained`; other listed probes are exited, with the S6 follow-up worker listed as released. This report does not claim an independent post-cleanup `worker-list` verification. No selector/config changes or live probes were made for this report.

**Unresolved:** OMP runtime effort reporting/application; Antigravity runtime effort reporting/application; whether S6 follow-up receives effort through another launch path; terminal-worker runtime confirmation beyond this unaccepted startup prompt. These remain unverified, not failed.
