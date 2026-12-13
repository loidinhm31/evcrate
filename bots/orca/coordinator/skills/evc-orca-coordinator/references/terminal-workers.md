# Terminal workers (opt-in)

Use only when the owner's request or `<repo>/AGENTS.md` asks for Orca workers in a terminal (CLI). `worker-start` has no surface flag, so start the agent first, then give its terminal the task. Everything else in SKILL applies.

## Launch (SKILL step 6)

Launch a new terminal for each step, including repairs:

```text
orca agent launch --environment local --agent <harness> [--model <model>] --worktree path:<repo> --surface terminal --json
orca terminal wait --environment local --terminal <handle> --for tui-idle --timeout-ms 60000 --json
orca terminal read --environment local --terminal <handle>
orca orchestration worker-start --environment local --run <run> --task <task> --terminal <handle> [--item <n>] --json
```

- `<handle>` is `outcome.handle`, a `term_…`. Require `receipt.mode` = `terminal`.
- `<model>` is the routed model. `worker-start` takes no `--agent`, `--model` or `--worktree` here.
- Read the screen before `worker-start`. If it waits for input (trust, sign-in, permission), stop and tell the owner.
- Only the project checkout is covered. A step that needs its own worktree: ask the owner.

## Receipt (SKILL step 7)

A terminal launched for this step counts as a fresh worker. The harness is the `--agent` you launched. `worker-start` may report `model: null` for it. Confirm the routed model on the screen you read; when the screen does not show a model, record `requested, not confirmed` in the ledger and the final report. A screen or receipt that shows another model is a mismatch.

## Cleanup (SKILL step 11)

After a worker settles and its evidence is checked, close its terminal. Close only terminals this run launched.

```text
orca terminal close --environment local --terminal <handle> --json
```
