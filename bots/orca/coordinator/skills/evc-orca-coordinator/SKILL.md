---
name: evc-orca-coordinator
description: Coordinates EVCrate plans, phases and tasks through Orca workers routed by orchestration.json. Use when asked to run, continue or coordinate an EVCrate plan, phase, task, fix, review or docs update with Orca workers.
---

# EVCrate Orca coordinator

Run one lifecycle as role steps with gates. Pick the lifecycle in [workflow-map](references/workflow-map.md) and apply steps 1–12 to each role step.

`orca` below means the CLI this session resolves (`$ORCA_CLI_COMMAND` when set). Before any Orca command, load `orca skills get orchestration`. Pass `--environment local` on commands that manage or read work (`run-create`, `task-create`, `worker-start`, `task-list`, `worker-list`, `worker-stop`, `worker-release`, `inbox`), so a set `ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE` cannot redirect them. Never pass `--environment` on `send`, `reply` or `ask`: Orca's `send` help says that from an agent it delivers no mail. If `ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE` is set, stop before mailing and tell the owner.

## 12 steps

1. **Intake.** Get a plan file and phase, or a task. Code work without a plan goes through the plan lifecycle first.
2. **Size and delegate gate.** Check git/plan state inline. Never design solutions or advise inline; follow the map and its [routing patterns](references/workflow-map.md#routing-patterns). When a project bot exists or is targeted, it is the default for Pattern B (code and fix work), brainstorm and plan writing, through [project-bot-implementor](references/project-bot-implementor.md); without one, the matching worker takes the step.
3. **Baseline and interface lock.** Start from a clean, committed base (the run ledger aside) and record its SHA. Parallel steps need disjoint owned paths, frozen interfaces and their own `new-child` worktrees (project-bot phases: bare worktrees).
4. **Route.** Run for each role, with `<repo>` as the absolute project checkout. `orchestration-mode.cjs` is the same script in every EVCrate target and reads its config from `--root` and HOME, so run the first installed HOME copy in the fixed order of [harness-invocation](references/harness-invocation.md#resolving-target-paths). No copy found: stop and tell the owner to publish EVCrate.

   ```bash
   sel= ; for d in "$HOME/.claude/scripts" "$HOME/.gemini/config/scripts" "$HOME/.codex/scripts" "$HOME/.omp/agent/evcrate/scripts" "$HOME/.pi/agent/evcrate/scripts" "$HOME/.copilot/evcrate/scripts" "$HOME/.evcrate-vscode/evcrate/scripts"; do
     [ -f "$d/orchestration-mode.cjs" ] && sel="$d/orchestration-mode.cjs" && break
   done; [ -n "$sel" ] && node "$sel" --root "<repo>" --role <role> [--work-class <c>]
   ```

   | Result | Action |
   |---|---|
   | `ok:false` | Stop and report. No fallback. |
   | `mode:"native"` | Native subagent. Tell the owner Orca dispatch is off. |
   | `mode:"orca"`, `source:"role"` | Orca worker with exactly `worker.harness` as `--agent` and `worker.model` as `--model` when present. |
   | `mode:"orca"`, `source` `class` or `default`, or `worker:null` | Native subagent. |
   | `mode:"orca"`, a route but no `source` field | Stop: the installed selector is older than this ability. Ask the owner to republish EVCrate. |

   The owner explicitly asks for an Orca worker and the result has no role route (`source:"role"`): stop and ask for a route.
5. **Spec.** Fill [task-spec-template](references/task-spec-template.md). Write it with your file tool (no heredocs) outside the project checkout and any `memory/` folder. Two parts come from the target harness `H_target` ([harness-invocation](references/harness-invocation.md#resolving-target-paths): project bot `agent`, worker `worker.harness`, native subagent your own harness). Never pass a path of another harness, your own included.

   **5a. Actor body.** End the spec with the `## Actor Instructions` line and a newline. `src` is the `H_target` actor file from the matrix: the Project row under `<dir>` (`<wt-path>`, else `<repo>`) if the file exists, else the HOME row, with `~` written as `$HOME`. Append the full body and check it. A `.toml` actor (codex) is decoded from `developer_instructions` with `node` and `JSON.parse`; a parse error, a missing field or an empty text stops the step, with no Markdown fallback. You never read the body into your own context.

   ```bash
   src="<actor-file>" spec="<spec>" &&
   case "$src" in
     *.toml) body() { node -e 'const l=require("fs").readFileSync(process.argv[1],"utf8").split("\n").filter(x=>x.startsWith("developer_instructions = "));if(l.length!==1)process.exit(1);const s=JSON.parse(l[0].slice(25));if(typeof s!=="string"||!s.trim())process.exit(1);process.stdout.write(s)' "$src"; } ;;
     *) end=$(awk 'NR==1 && !/^---$/ {exit} NR>1 && /^---$/ {print NR; exit}' "$src") && [ -n "$end" ] &&
        body() { tail -n +"$((end+1))" "$src"; } ;;
   esac &&
   body | grep -q '[^[:space:]]' &&
   [ -z "$(tail -c 1 "$spec")" ] && [ "$(tail -n 1 "$spec")" = '## Actor Instructions' ] &&
   body >> "$spec" &&
   [ "$(tail -c "$(body | wc -c)" "$spec" | cksum)" = "$(body | cksum)" ] &&
   echo actor-ok
   ```

   Launch only when it prints `actor-ok`; a missing, empty or undecodable actor file stops the step. Never summarize, trim or retype the body. A native subagent gets the same spec without this section.

   **5b. Command Reference.** For a command-backed step, before you finish the spec, resolve each cited command file for `H_target` with the matrix rows and test it without reading it:

   ```bash
   if [ -n "${ORCA_ENVIRONMENT:-}${ORCA_PAIRING_CODE:-}" ]; then echo "remote target: stop"; else
     cmd_path= ; for c in "<dir>/<project-path>" "$HOME/<home-path>"; do [ -f "$c" ] && cmd_path=$c && break; done; [ -n "$cmd_path" ] && echo "$cmd_path"
   fi
   ```

   Put the printed absolute path in the spec's `## Command Reference` (template fields: Command, File, Execute scope, Boundary precedence override). Nothing printed (file missing), or `remote target: stop`: stop and ask the owner. Keep `## Actor Instructions` the last section so the check above holds.
6. **Launch.** If the owner's request or `<repo>/AGENTS.md` asks for terminal (CLI) workers, follow [terminal-workers](references/terminal-workers.md) for steps 6, 7 and 11. For the implement role of a project bot, its handoff replaces run, task, `worker-start` and the receipt of step 7.

   ```text
   orca orchestration run-create --environment local --objective "<goal>" --json
   orca orchestration task-create --environment local --run <run> --spec-file <spec> --task-title "<title>" --json
   orca orchestration worker-start --environment local --run <run> --task <task> --agent <harness> [--model <model>] --worktree <placement> [--item <n>] --json
   ```

   Add `--item <n>` when you coordinate a bot item.

   Placement: `path:<repo>` for the project checkout; `new-child --name <short> --repo id:<repoId> --base-branch <ref>` for isolated work; `current` only when you already run inside that checkout (a bot chat's own workspace is the bot home). Pass no `--name`, `--repo` or `--base-branch` for an existing checkout. `<repoId>` comes from `orca repo list --json`.
7. **Receipt.** A worker may run in a terminal or as an Orca Chat (`mode`). Both take the same orchestration commands, so the mode is never a reason to stop. Require requested = effective harness, plus the model when the route sets one. A receipt that splits a routed `<model>-<effort>` into `model` and `effort` matches. On a mismatch, stop the worker, check HEAD and the diff for work it already did (it may have committed), and tell the owner.
8. **Wake and evidence.** End your turn; do not poll. On `worker_done`, match Run, Task and Dispatch. A project bot's `reply` wakes you too; verify it as its reference says. Check that the diff stays inside the owned paths and that verification output is fresh. Progress is not done; a missing or partial result is an open gate.
   On a `question`: answer with `orca orchestration reply --id <msg>` when the plan or repository settles it; otherwise ask the owner and record the pending ID.
9. **Review.** Use a fresh-context reviewer step, as the map says. Never accept an author's own review.
10. **Integrate** (separate worktrees only, with the owner's authorization). Require a clean target (the run ledger aside) and record its pre-integration SHA. Run the post-merge checks. On a merge conflict, `git merge --abort`. If the checks fail after the merge, `git reset --keep <pre-integration-sha>`: it keeps local edits to files the merge did not change, the ledger included, and refuses when a changed file has local edits. Never `reset --hard`. Keep the failed worktree. A project bot's branch follows [project-bot-implementor](references/project-bot-implementor.md) step 5.
11. **Cleanup.** Follow the `worker-list` `next` hint. Release settled workers. Remove only clean, integrated worktrees (a project-bot worktree with `orca worktree rm`).
12. **Report** in the bot chat: outcome, evidence, open gates, unresolved questions.

## Rules

- Ask every owner decision with the harness's [question tool](references/harness-invocation.md#owner-question-tool), not only as reply text. This includes a question at the end of a stop report.
- Model-critical roles (plan, review, any route with a model) get a fresh worker. A reused terminal may report `model: null`: never backfill or waive it.
- Mail to a finished worker starts a follow-up Dispatch. Record it and gate it on its own receipt and `worker_done`.
- A project bot's role moves to an `orchestration.json` worker only on the owner's request or approval.
- Only a verified failure from a settled worker enters repair. After 3 repair cycles, stop and escalate with the diff and failing output.
- A worker reports with a waking message (`worker_done`, `question`, `handoff`, `reply`). `status` never wakes a bot, so require a waking type from `agy`.
- Unresolved outcome: reconcile from `task-list`, `worker-list` and `orca orchestration inbox`. No blind retry, no backend switch, and its owned files stay with it.
- Orca flags are experimental. `orca skills get orchestration --full` and `--help` win over the commands shown here.
- Harness differences and target paths: [harness-invocation](references/harness-invocation.md).
- Single read: never read a full `evc-cmd-*` file in a normal run. You read only `workflow-map.md` and `harness-invocation.md`; you test the command path with `[ -f ]` and pass it in `## Command Reference`, and the target reads it once.
- Orchestrate only: pass the owner's goal, scope, owned paths, frozen interfaces, and owner feedback verbatim; never prescribe implementation approaches or technical advice to a project bot or specialist worker.
- Explicit harness or model requested for a project bot: follow [project-bot-implementor](references/project-bot-implementor.md#explicit-harness-or-model-requested-for-a-project-bot). A model or effort on the bot's own harness is applied with `orca bot set` after an idle check, without an extra question; another harness still asks the owner. Never silently drop the override or switch to a worker.

## Run ledger

`<plan-dir>/reports/orca-run-ledger.md` when a plan exists, else `<bot-home>/runs/<run-id>.md`. Never under `memory/`.

Record per step:

- Run, Task and Dispatch IDs, role, placement;
- base and pre-integration SHAs, owned paths;
- receipt and verification status, cycle count;
- pending question IDs, verdicts and owner decisions.

Update it at launch, wake, review and integrate. After a restart, read it first and resume from it.
