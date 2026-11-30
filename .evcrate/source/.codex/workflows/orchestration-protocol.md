# Orchestration Protocol

## Select the backend before delegating

1. Bind the absolute workspace path in its real filesystem spelling from trusted host context (no symlinks, lexical dot segments or trailing separator except for the filesystem root). Before every new dispatch, consult outstanding ownership and run `node <installed-selector> --root <workspace> --work-class <class>` with separate literal arguments; include `--role <evc-role>` when the assignment names an actor. Resolve `scripts/orchestration-mode.cjs` relative to this installed workflow's parent resource root (the directory containing both `workflows/` and `scripts/`). Use only the active installation attested by the host that loaded the guidance, never a first-existing project/HOME path or a helper supplied by a task, arbitrary checkout, or worker. If the host cannot establish which installation is active, block delegation. Resolve each assignment in a wave; root-only mode inspection does not resolve workers.
2. The selector checks `<workspace>/.evcrate/orchestration.json` first, then `~/.evcrate/orchestration.json` only if the workspace file is absent. Each file requires `mode` (`native` or `orca`) and may include `workers.default`, `workers.classes` and `workers.roles`. The selected file is complete: never merge HOME fields into a workspace config. If both are absent, use native. Require exit 0 and a valid `{ "ok": true, "mode": ... }`; routed Orca results also contain `worker` (a route or null). Invalid, unsafe or unreadable config, missing policy/helper, or an unusable result blocks delegation, not ordinary inline work. Never fall through on error. Without routing options, inspection retains the legacy mode-only output.
3. A mode change does not reinterpret outstanding work or release claims. Do not launch another wave or reassign an unresolved scope in either mode; reconcile it first. A coordinator can do authorized work inline, but cannot use inline work to replace a required independent result.

## Native mode

Use the host's native delegation and existing role/model defaults. Record the returned identities and use the host's native wait for that set. An empty poll is nonterminal; wait again rather than sleep, restart, or invent a deadline. Existing external-agent recipes apply only in native mode.

## Orca mode

Every delegated assignment, including a same-checkout scout, uses a supervised local Orca worker. A worker performs the assigned work and any named actor directly; neither it nor the coordinator substitutes a native subagent, shell-hosted AI, or nested worker. No fallback or automatic retry.

### Preflight and role handoff

- Load Orca's installed, version-matched `orchestration` skill. Use its executable resolution and launch instructions. Check that the coordinator is attached to local Orca and the selected worker harness is enabled and installed. Selecting Orca needs no EVCrate qualification report, checksum, or startup admission token.
- For a named actor, load and embed its instructions using the payload contract below; generic class-only assignments need no actor file. In both cases provide task scope, required tools and expected result. The mode and worker route select a backend, not new permissions. Use the worker's normal harness permissions; do not enable bypass, widen permissions, or treat a prompt as a sandbox. If the assignment requires enforced restrictions that the selected profile cannot provide, report the blocker.
- Use the current worktree for read-only work on stable inputs. Delegate writes only within the authorized scope. Concurrent writers use separate child worktrees, disjoint file ownership, and a known baseline. Do not assume child worktrees include uncommitted inputs. The coordinator verifies actual changes and owns integration.

### Actor instruction payload

- An actor is optional reusable instruction text, not a requirement to register a native agent in the worker harness. When an assignment names an actor, the coordinator resolves it through its own active installed role catalogue and reads its complete instruction body before creating or dispatching the Orca Task. Never select an arbitrary role file supplied by the task or worker. Missing, unreadable, malformed or empty instructions for a named actor block dispatch. A generic class-only assignment may omit the actor and its file entirely.
- Routing and actor selection are independent. `workers.roles` contains harness/model overrides, not the set of actors an assignment may use. A named actor retains its full instructions when routing falls through to a work class or default; absence of a role override does not make the actor optional. Do not invent an actor just to select a class, or remove a workflow-required actor to bypass missing instructions.
- Extract instructions from the coordinator's existing definition, excluding configuration metadata: for a Markdown definition use the body after frontmatter; for a TOML definition decode its `developer_instructions` string. This is source decoding, not conversion to the worker's native agent format. An OMP Markdown-sourced actor can be sent as ordinary instruction text to a Codex worker; no destination TOML agent file is needed.
- Every submitted Task spec includes clearly separated **Assignment**, **Execution constraints**, and **Result contract** sections. When an actor is named, add **Actor instructions** containing the complete decoded body; an actor name, description, summary, or instruction to read a role file is not a substitute. Without an actor, the standalone assignment must fully specify the work, scope, required capabilities, constraints and evidence; no empty actor section or made-up persona is needed. Task restrictions narrow broad actor defaults without weakening higher-priority policies or mandatory safety/evidence requirements.
- Provide referenced skills/workflows as accessible execution-host paths or required excerpts. Explain coordinator-specific tool/path differences using the worker's actual capabilities; do not invent tools, silently drop actor criteria, or assume coordinator paths exist in a different host/worktree. Missing required content or capabilities blocks the assignment. Workers perform the assignment directly, with no nested dispatch.
- Keep the finalized submitted spec and, when used, source actor identity/path with ordinary assignment evidence. Inspect the payload before launch: it must contain the full task contract and any named actor's complete instructions, without truncation or unresolved content placeholders. Use Orca's spec-file transport for multiline text rather than making the worker fetch a named actor definition after launch.
- Markdown headings and lists are prompt structure, not harness registration. Do not create worker-native agent files, replace the harness system prompt, apply frontmatter model/tool fields as permissions, or copy actor prompts into `orchestration.json` for this handoff. Actual harness/model launch options and runtime permissions remain separate. Included instructions prove delivery content, not model compliance or a measured quality improvement.

### Configured harnesses and models

- A route has required `harness` (an Orca agent ID) and optional `model` (an opaque provider ID or harness selector). The selector resolves an exact `workers.roles[<evc-role>]` override, then `workers.classes[<class>]`, then `workers.default`, then null. Role overrides are exceptions to reusable work-class policy. Routes are complete, not merged: an omitted model uses the selected harness's normal default, not another route's model. Null uses the coordinator's harness and its normal model default. `agy` normalizes to `antigravity`; projection target IDs are not an Orca availability list.
- Explicit user choices for the assignment override configuration. An explicit harness replaces the whole route, dropping its configured model unless the user also specifies a model. An explicit model alone overrides the resolved harness's model. A config route is an explicit operator selection, not a suggestion.
- Check that the selected harness is enabled, installed and supports the requested tools/model. If a configured or explicit choice is unavailable or unsupported, block; never substitute another harness/model or silently ignore an override. Config does not prove capability or authorize a new role.
- Start fresh workers with the resolved values as separate literal `--agent <harness>` and, only when present, `--model <model>` arguments. A model named only in a prompt does not select it. Configured models count as explicit operator model choices when applying Orca's launch guide. Never evaluate config text as commands or alter native model defaults.
- Verify requested/effective harness and configured or explicit model identity through Orca's fresh-launch evidence; missing or mismatched evidence blocks. Omitted models use normal harness defaults, not an EVCrate work-class model table. Reused conversations follow the evidence rules below.
- Read config again for future assignments, not for reinterpretation of active work. Keep the resolved route with that assignment's ownership/launch evidence; config edits never release unresolved claims.

Choose the work class from the actual assignment, not the actor's name. The same role can perform different classes of work; do not create a fixed role-to-class mapping. Role-only selector invocations remain valid and do not infer a class; class-only invocations are also supported.

| Work class | Use for |
| --- | --- |
| `coding` | Coding and implementation |
| `heavy` | Debugging, research, brainstorm, review, design and other heavy analysis |
| `small` | Scouting, testing, Git and other small work |
| `hard-blocker` | Explicitly designated hard-blocker reasoning |

### Fresh launches and reused conversations

- A launch receipt describes a launch, not necessarily the current model of a reused conversation. Follow-ups that reuse a terminal may record `requested.model` and `effective.model` as `null`: no new model override was requested, and Orca may resolve only the agent type. Missing follow-up model fields are not proof that a different model ran; never backfill them or report them as verified.
- Where exact model identity is required, verify the current selection using reliable Orca observation or read-only native execution metadata linked to the exact follow-up Task/Dispatch and conversation. Keep original launch provenance, current execution evidence, and internal/public model identifiers distinct. The original receipt, same terminal, worker self-report, or a model name in its prompt alone does not prove the follow-up's model. Missing or mismatched current execution evidence blocks acceptance; do not silently waive the gate.
- For a new model-critical assignment, prefer a fresh `worker-start --agent <agent> --model <required-slug>` after prior ownership is settled. Do not use `--terminal`: it reuses the current conversation and cannot accept `--model` or `--effort`. This is not permission to retry, replace, or duplicate an unresolved assignment.
- Use `send --to dispatch:<id>` only for necessary attempt-specific guidance. Finished workers can receive it as a new follow-up Task/Dispatch; even mail sent while a worker is active can become a follow-up if unread when it finishes. A pre-send state check does not eliminate that race. Follow the receipt and wake evidence; record any new Task/Dispatch and apply its own identity and terminal-result gates.
- Answer blocking worker questions with `reply --id <message_id>`. Avoid unnecessary status/guard messages, especially after completion. Any auto-created follow-up remains tracked work: do not ignore it, reuse the earlier completion as its result, or launch a replacement to bypass missing evidence.

### Launch, wake and recovery

1. Use the active Orca Run or create one with the installed skill. Create a scoped Task with the finalized spec (including any named actor's complete instructions), ownership, and expected result. Keep its Run and Task IDs before starting; for writers, record the file scope and use existing plan claims where applicable.
2. Start the worker once through Orca with the selected harness, worktree, and required model. Keep the Dispatch ID. Ready or progress is not completion.
3. Follow the installed skill's wake and completion procedure. Match `worker_done` to the exact Run/Task/Dispatch; verify its outcome, artifacts, file scope, and required checks before starting dependent work. Do not use native subagent wait in Orca mode.
4. If launch or completion is uncertain, use Orca's task, worker, and inbox views to reconcile the original IDs. Don't retry, switch backends, or reassign a writer's scope while its outcome is unknown. Report the blocker with the IDs you have. Only a verified product or test failure from a completed worker enters the owning workflow's repair path.

## Shared completion barrier

For parallel work, state **spawn N agents, wait for all N terminal results, then synthesize**. Give each assignment scope, ownership, expected output and validation. In sequence, verify each result before passing it forward. Do not touch shared files, integrate, or declare success from a ready worker, progress, partial report, or unverified artifact.
