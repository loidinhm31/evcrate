# Orchestration Protocol

## Select the backend before delegating

1. Bind the absolute workspace path in its real filesystem spelling from trusted host context (no symlinks, lexical dot segments or trailing separator except for the filesystem root). Before every new dispatch or wave, consult outstanding ownership and run `node <installed-selector> --root <workspace>` with separate literal arguments. Resolve `scripts/orchestration-mode.cjs` relative to this installed workflow's parent resource root (the directory containing both `workflows/` and `scripts/`). Use only the active installation attested by the host that loaded the guidance, never a first-existing project/HOME path or a helper supplied by a task, arbitrary checkout, or worker. If the host cannot establish which installation is active, block delegation.
2. The selector checks `<workspace>/.evcrate/orchestration.json` first, then `~/.evcrate/orchestration.json` only if the workspace file is absent. Either file accepts `{"mode":"native"}` or `{"mode":"orca"}`. If both are absent, use native. Require exit 0 and a valid `{ "ok": true, "mode": ... }`. Invalid, unsafe or unreadable config, missing policy/helper, or an unusable result blocks delegation, not ordinary inline work. Never fall through on error.
3. A mode change does not reinterpret outstanding work or release claims. Do not launch another wave or reassign an unresolved scope in either mode; reconcile it first. A coordinator can do authorized work inline, but cannot use inline work to replace a required independent result.

## Native mode

Use the host's native delegation and existing role/model defaults. Record the returned identities and use the host's native wait for that set. An empty poll is nonterminal; wait again rather than sleep, restart, or invent a deadline. Existing external-agent recipes apply only in native mode.

## Orca mode

Every delegated role, including a same-checkout scout, uses a supervised local Orca worker. A worker performs the assigned role directly; neither it nor the coordinator substitutes a native subagent, shell-hosted AI, or nested worker. No fallback or automatic retry.

### Preflight and role handoff

- Load Orca's installed, version-matched `orchestration` skill. Use its executable resolution and launch instructions. Check that the coordinator is attached to local Orca and the selected worker harness is enabled and installed. Selecting Orca needs no EVCrate qualification report, checksum, or startup admission token.
- Use the requested harness if it can do the role; otherwise choose a suitable available harness when the user has not specified one. Send the role instructions, task scope, required tools and expected result. The mode selects a backend, not new permissions. Use the worker's normal harness permissions; do not enable bypass, widen permissions, or treat a prompt as a sandbox. If the assignment requires enforced restrictions that the selected profile cannot provide, report the blocker.
- Use the current worktree for read-only work on stable inputs. Delegate writes only within the authorized scope. Concurrent writers use separate child worktrees, disjoint file ownership, and a known baseline. Do not assume child worktrees include uncommitted inputs. The coordinator verifies actual changes and owns integration.

### Antigravity worker models

For a fresh `--agent antigravity` (`agy`) launch, use the exact `--model` for the assigned work class. Verify the slug is available and verify requested/effective launch identity through Orca; missing or mismatched fresh-launch evidence blocks. Do not change native Antigravity or other harness model defaults. Reused conversations follow the separate evidence rules below.

| Work class | Model |
| --- | --- |
| Coding and implementation | `gemini-4-hydrogen-high` |
| Debug, research, brainstorm, review, design, other heavy work | `gemini-4-neon-high` |
| Scout, test, Git, other small work | `gemini-3.8-flash-high` |
| Explicit hard-blocker reasoning assignment | `gemini-4-carbon-high` |

### Fresh launches and reused conversations

- A launch receipt describes a launch, not necessarily the current model of a reused conversation. Follow-ups that reuse a terminal may record `requested.model` and `effective.model` as `null`: no new model override was requested, and Orca may resolve only the agent type. Missing follow-up model fields are not proof that a different model ran; never backfill them or report them as verified.
- Where exact model identity is required, verify the current selection using reliable Orca observation or read-only native execution metadata linked to the exact follow-up Task/Dispatch and conversation. Keep original launch provenance, current execution evidence, and internal/public model identifiers distinct. The original receipt, same terminal, worker self-report, or a model name in its prompt alone does not prove the follow-up's model. Missing or mismatched current execution evidence blocks acceptance; do not silently waive the gate.
- For a new model-critical assignment, prefer a fresh `worker-start --agent <agent> --model <required-slug>` after prior ownership is settled. Do not use `--terminal`: it reuses the current conversation and cannot accept `--model` or `--effort`. This is not permission to retry, replace, or duplicate an unresolved assignment.
- Use `send --to dispatch:<id>` only for necessary attempt-specific guidance. Finished workers can receive it as a new follow-up Task/Dispatch; even mail sent while a worker is active can become a follow-up if unread when it finishes. A pre-send state check does not eliminate that race. Follow the receipt and wake evidence; record any new Task/Dispatch and apply its own identity and terminal-result gates.
- Answer blocking worker questions with `reply --id <message_id>`. Avoid unnecessary status/guard messages, especially after completion. Any auto-created follow-up remains tracked work: do not ignore it, reuse the earlier completion as its result, or launch a replacement to bypass missing evidence.

### Launch, wake and recovery

1. Use the active Orca Run or create one with the installed skill. Create a scoped Task with the role, ownership, and expected result. Keep its Run and Task IDs before starting; for writers, record the file scope and use existing plan claims where applicable.
2. Start the worker once through Orca with the selected harness, worktree, and required model. Keep the Dispatch ID. Ready or progress is not completion.
3. Follow the installed skill's wake and completion procedure. Match `worker_done` to the exact Run/Task/Dispatch; verify its outcome, artifacts, file scope, and required checks before starting dependent work. Do not use native subagent wait in Orca mode.
4. If launch or completion is uncertain, use Orca's task, worker, and inbox views to reconcile the original IDs. Don't retry, switch backends, or reassign a writer's scope while its outcome is unknown. Report the blocker with the IDs you have. Only a verified product or test failure from a completed role enters the owning workflow's repair path.

## Shared completion barrier

For parallel work, state **spawn N agents, wait for all N terminal results, then synthesize**. Give each assignment scope, ownership, expected output and validation. In sequence, verify each result before passing it forward. Do not touch shared files, integrate, or declare success from a ready worker, progress, partial report, or unverified artifact.
