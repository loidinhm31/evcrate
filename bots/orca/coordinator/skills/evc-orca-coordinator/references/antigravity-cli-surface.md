# Antigravity on the CLI surface

Use when a worker of any harness comes up as an Orca Chat (receipt mode is not `terminal`, or the handle is `structworker_…`). The bot chat's `chat_lineage` overrides the CLI setting. A standalone terminal coordinator does not inherit it: the fallback starts an `agy` one, which then starts the workers.

Do not dispatch that coordinator from the bot chat (`worker-start --terminal`). In one run, `omp` and `claude` workers it launched after such a dispatch came up as Chats (cause inferred). Start a fresh coordinator instead. A new worktree (section 2) does not hold uncommitted work: to continue such work, start the coordinator in that worktree with `orca agent launch --agent antigravity --worktree path:<worktree-path> --surface terminal --prompt "Read <brief-path> and follow it." --json` (flags read from `--help`, not run).

Stop the mismatched worker first and check with `worker-list` that it is released. Tell the owner, and continue only with their OK.

## 1. Brief

Write a brief file outside any `memory/` folder: goal, plan and phase, base ref and SHA, role steps to run, owned paths, open gates, where to report (`bot:<BotName>` plus `--item <n>` or `--chat <id>` of the chat that owns the work), and "follow `<bot-home>/skills/evc-orca-coordinator/SKILL.md`". The terminal session does not load the bot's SOUL.

## 2. Start the terminal coordinator

```text
orca worktree create --environment local --repo id:<repoId> --name <short> --no-parent --base-branch <ref> --setup skip --agent antigravity [--model <model>] --surface terminal --prompt "Read <brief-path> and follow it." --json
```

Take `<repoId>` from `orca repo list --json`. `path:` matches only the registered checkout, so a worktree path gives `repo_not_found`. Take `--model` from the route selector. Use `--setup inherit` instead of `skip` when the repository needs its setup hooks.

## 3. Check the receipt

All must hold; otherwise stop and report, with `result.launch.receipt.detail`:

- `result.launch.outcome.kind` is `terminal` and `result.launch.outcome.handle` is a real `term_…`;
- `result.launch.prompt.outcome` is `handed-to-terminal`;
- the worktree has no parent;
- `git -C <worktree-path> rev-parse HEAD` is the base SHA.

## 4. Work from that terminal

The terminal coordinator creates its own Run (`run-create`), then `task-create` and `worker-start` with `--worktree current`. It checks each worker receipt as in SKILL step 7. It does not reuse the bot chat's Run.

## 5. Report back

```text
orca orchestration send --to bot:<BotName> --type handoff --subject "<topic>" --body-file <report>
```

Add the brief's `--item <n>` or `--chat <id>` so it reaches the chat that owns the work. Use a waking type: `handoff`, or `question` when it needs an answer. Send owner decisions this way; the bot asks the owner, so do not use your local question tool. `status` never wakes the bot. Do not add `--environment`: from an agent it delivers no mail.

The report carries Run, Task and Dispatch IDs, base and head SHAs, verification output and open gates. Verify it like any worker result. Remove the worktree only when it is clean and integrated.
