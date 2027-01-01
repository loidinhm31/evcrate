# Terminal workers (opt-in)

Use only when the owner's request or `<repo>/AGENTS.md` asks for Orca workers in a terminal (CLI). `worker-start` has no surface flag, so start the agent first, then give its terminal the task. Everything else in SKILL applies.

## Launch (SKILL step 6)

Launch a new terminal for each step, including repairs:

```text
orca agent launch --environment local --agent <harness> [--model <model>] [--effort <level>] --worktree path:<repo> --surface terminal --json
orca terminal wait --environment local --terminal <handle> --for tui-idle --timeout-ms 60000 --json
orca terminal read --environment local --terminal <handle>
orca orchestration worker-start --environment local --run <run> --task <task> --terminal <handle> [--item <n>] --json
```

- `<handle>` is `outcome.handle`, a `term_…`. Require `receipt.mode` = `terminal`.
- `--model` and `--effort` are what SKILL step 4 settled; `--effort` needs `--model`. `worker-start` takes no `--agent`, `--model`, `--effort` or `--worktree` here, retries included.
- Read the screen before `worker-start`. If it waits for input (trust, sign-in, permission), stop and tell the owner.
- Only the project checkout is covered. A step that needs its own worktree: ask the owner.
- A [quota fallback](../SKILL.md#quota-fallback) launches a new terminal on the next route; close the stopped one first.

## Receipt and wake (SKILL steps 7 and 8)

A terminal launched for this step counts as a fresh worker. The harness is the `--agent` you launched. `worker-start` may report `model: null` for it. Confirm the routed model on the screen you read; when the screen does not show a model, record `requested, not confirmed` in the ledger and the final report. A screen or receipt that shows another model is a mismatch; for an unconfirmed suffix, its base at level `t` is the same model.

Effort follows the same rule, in place of the effort checks of SKILL steps 7 and 8. Compare the launch receipt, the screen and `worker-show` with the expected effort `X`:

- The echoed launch command, with its `--effort` argument, shows what was asked, not what runs: it confirms nothing.
- `X` shown, and no other value: `verified`.
- Another effort in any of them is a mismatch: before `worker-start`, close the terminal; after it, stop the worker and check HEAD and the diff. Never relaunch with another effort.
- None of them shows an effort: record `requested, not confirmed` in the ledger and the final report. This is the only exception to "confirmed or stopped", the same one as for the model above.
- At wake, when step 7 showed no runtime effort, read `worker-show` again before you accept `worker_done`. With `X`, a runtime effort equal to `X` is `verified`. A different value is a mismatch although the worker has finished: reject the result, check HEAD and the diff, keep the gate open and tell the owner, with no relaunch. A value still absent keeps the status of step 7 (`verified` or `requested, not confirmed`) and does not hold the gate.
- Without `X`, report what ran, as in SKILL step 8.

## Cleanup (SKILL step 11)

After a worker settles and its evidence is checked, close its terminal. Close only terminals this run launched.

```text
orca terminal close --environment local --terminal <handle> --json
```
