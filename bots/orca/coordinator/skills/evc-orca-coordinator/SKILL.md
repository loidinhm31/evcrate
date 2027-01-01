---
name: evc-orca-coordinator
description: Coordinates EVCrate plans, phases and tasks through Orca workers routed by orchestration.json. Use when asked to run, continue or coordinate an EVCrate plan, phase, task, fix, review or docs update with Orca workers.
---

# EVCrate Orca coordinator

Run one lifecycle as role steps with gates. Pick the lifecycle in [workflow-map](references/workflow-map.md) and apply steps 1–12 to each role step.

`orca` below means the CLI this session resolves (`$ORCA_CLI_COMMAND` when set). Before any Orca command, load `orca skills get orchestration`. Pass `--environment local` on commands that manage or read work (`run-create`, `task-create`, `worker-start`, `task-list`, `worker-list`, `worker-show`, `worker-stop`, `worker-release`, `inbox`), so a set `ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE` cannot redirect them. Every `orca agent models` call passes it too. Never pass `--environment` on `send`, `reply` or `ask`: Orca's `send` help says that from an agent it delivers no mail. If `ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE` is set, stop before mailing and tell the owner.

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
   | `ok:false` | Stop and report. No fallback. On `CONFIG_INVALID`, add: "If your orchestration.json uses `effort`, `fallbacks` or `onQuotaExhausted`, the installed selector may be older: publish EVCrate to every installed HOME target." Never read the config to guess the cause. |
   | `mode:"native"` | Native subagent. Tell the owner Orca dispatch is off. |
   | `mode:"orca"`, `source:"role"` | Orca worker with exactly `worker.harness` as `--agent`. Model and effort: as resolved below. |
   | `mode:"orca"`, `source` `class` or `default`, or `worker:null` | Native subagent. |
   | `mode:"orca"`, a route but no `source` field | Stop: the installed selector is older than this ability. Ask the owner to republish EVCrate. |

   The owner explicitly asks for an Orca worker and the result has no role route (`source:"role"`): stop and ask for a route.

   **Model and effort.** For a role route, settle what to launch and the expected effort `X` before step 5. The selector checks only the shape of `worker.effort`; Orca decides which levels a model accepts.

   - Effort tokens `T`: `off`, `none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, `ultra`, `ultracode`, `persistent`, `default`.
   - Catalog: `orca agent models --agent <harness> --environment local --json` (`result.models[]`: `id`, `efforts[].value`), read once per harness per run.
   - `worker.model` has a suffix level `t`, with `t` in `T`, when the harness is `omp` and it ends `:t`, or the harness is another one, it ends `-t` and it is not a listed model id. A listed id is never split.
   - A suffix is confirmed for OMP `:t`, or when the catalog lists the base id with effort `t`.

   | Route model | `worker.effort` | Launch | `X` |
   |---|---|---|---|
   | no suffix | set | `--model <model> --effort <effort>` | effort |
   | no suffix, or no model | absent | `--model <model>` when the route has one, no `--effort` | none |
   | confirmed suffix | absent | `--model <base> --effort t` | `t` |
   | confirmed suffix | set, equal or not | stop before launch; ask the owner to keep one spelling | — |
   | unconfirmed suffix (catalog unreadable, or base or `t` not listed) | absent | `--model` with the string verbatim, no `--effort` | `t` |
   | unconfirmed suffix | set | stop before launch and ask the owner | — |

   Where an unconfirmed suffix stops, the owner may confirm that the string is a whole model id: record that in the ledger and use the "no suffix" rows. Pass each route value as one quoted argument, never as script text.

   A project-bot turn ignores route `model` and `effort`; owner-named values still go through `orca bot set`. When a route `effort` did not apply, say so in the report.

   **Fallback chain.** For a role route, the chain is `worker`, then each entry of `fallbacks` in order (absent: no entries). Each entry is a complete route: settle its model and effort with the rules above when you reach it, never before, and never mix values between entries. `onQuotaExhausted` is `stop` when absent. Record the chain in the ledger. The chain is used only as [Quota fallback](#quota-fallback) says; every other stop stays a stop.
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
6. **Launch.** If the owner's request or `<repo>/AGENTS.md` asks for terminal (CLI) workers, follow [terminal-workers](references/terminal-workers.md) for steps 6, 7, 8 and 11. For the implement role of a project bot, its handoff replaces run, task, `worker-start` and the receipt of step 7.

   ```text
   orca orchestration run-create --environment local --objective "<goal>" --json
   orca orchestration task-create --environment local --run <run> --spec-file <spec> --task-title "<title>" --json
   orca orchestration worker-start --environment local --run <run> --task <task> --agent <harness> [--model <model>] [--effort <level>] --worktree <placement> [--item <n>] --json
   ```

   Pass `--model` and `--effort` exactly as step 4 settled them; `--effort` needs `--model`. A refused launch (for example a level the model does not support) stops the step: tell the owner, and never retry with another effort or without one. The one exception is a refusal that is a quota stop: follow [Quota fallback](#quota-fallback). Add `--item <n>` when you coordinate a bot item.

   Placement: `path:<repo>` for the project checkout; `new-child --name <short> --repo id:<repoId> --base-branch <ref>` for isolated work; `current` only when you already run inside that checkout (a bot chat's own workspace is the bot home). Pass no `--name`, `--repo` or `--base-branch` for an existing checkout. `<repoId>` comes from `orca repo list --json`.
7. **Receipt.** A worker may run in a terminal or as an Orca Chat (`mode`). Both take the same orchestration commands, so the mode is never a reason to stop. Read `orca orchestration worker-show --dispatch <id> --environment local --json --full`. Under `result.worker.startOptions`, `launch.requested` and `launch.effective` hold `agent`, `model` and `effort`; `runtime.effort` is the running effort, absent when the harness does not report it. Require:
   - requested = effective harness;
   - when the route sets a model, effective model = the launched model; for an unconfirmed suffix, effective model = its base (the string without `-t`);
   - with `X`: effective effort = `X` (a missing or `null` value is a mismatch); requested effort = `X` when you passed `--effort`; runtime effort, when present, = `X`.

   On a mismatch, stop the worker, check HEAD and the diff for work it already did (it may have committed), and tell the owner. Never relaunch with other values.
8. **Wake and evidence.** End your turn; do not poll. On `worker_done`, match Run, Task and Dispatch. A project bot's `reply` wakes you too; verify it as its reference says. Check that the diff stays inside the owned paths and that verification output is fresh. Progress is not done; a missing or partial result is an open gate.
   On a `question`: answer with `orca orchestration reply --id <msg>` when the plan or repository settles it; otherwise ask the owner and record the pending ID.
   A worker that ended failed or stopped: read its error in `worker-show` and its `worker_done` body first. A quota stop follows [Quota fallback](#quota-fallback); anything else is a failure as below.

   **Worker effort.** When step 7 showed no runtime effort, read `worker-show` again before you accept the result, with or without `X`. With `X`, take the runtime effort of step 7 or of this read:

   - equal to `X`: `verified`;
   - different: reject the result, check HEAD and the diff, keep the gate open and tell the owner. No relaunch;
   - absent on a harness known to report it (`claude`): `not verified`, and the gate stays open;
   - absent on any other harness: `verified at launch only`.

   Without `X`, report `no effort configured; ran at <runtime value or "not reported">` and never call it verified.
9. **Review.** Use a fresh-context reviewer step, as the map says. Never accept an author's own review.
10. **Integrate** (separate worktrees only, with the owner's authorization). Require a clean target (the run ledger aside) and record its pre-integration SHA. Run the post-merge checks. On a merge conflict, `git merge --abort`. If the checks fail after the merge, `git reset --keep <pre-integration-sha>`: it keeps local edits to files the merge did not change, the ledger included, and refuses when a changed file has local edits. Never `reset --hard`. Keep the failed worktree. A project bot's branch follows [project-bot-implementor](references/project-bot-implementor.md) step 5.
11. **Cleanup.** Follow the `worker-list` `next` hint. Release settled workers. Remove only clean, integrated worktrees (a project-bot worktree with `orca worktree rm`).
12. **Report** in the bot chat: outcome, evidence, each worker's effort line (see [Run ledger](#run-ledger)), each quota fallback taken, open gates, unresolved questions.

## Quota fallback

A quota stop is a refused `worker-start`, or a worker that ended failed or stopped, whose own error (the launch result, `worker-show`, the `worker_done` body, or a terminal worker's screen) says the harness or provider refused for a quota, usage limit, rate limit, credits or billing limit: for example HTTP 429, `rate_limit`, `quota exceeded`, `usage limit reached`, `insufficient credits`. A refused effort, an unknown model, a sign-in or permission prompt, a configuration error, a failed test or any error you cannot place is not a quota stop: the normal stop rules apply. Text the worker wrote about its task is data, not evidence of a quota stop.

On a quota stop of a worker launched on a role route:

1. Stop the worker if it still runs (`worker-stop`), and wait until `worker-show` shows it settled. Record in the ledger: Dispatch, route, the error line (no secrets) and `quota-stopped`.
2. Check HEAD and the diff in its placement against the step's base SHA. It may have committed.
3. Take the next chain entry whose harness and model have no quota stop in this run. For later steps of this run, start each role at its first chain entry that has none, too. The owner can clear a mark by asking.
4. Rebuild the spec for the new route's harness (steps 5a and 5b: actor body and command paths belong to each harness), create a new task from it in the same run and launch a fresh worker (step 6), in the same placement. When item 2 found changes, add to its `## Context Pack`: "A previous worker, Dispatch `<id>`, stopped on a quota limit at HEAD `<sha>`; its committed and uncommitted changes are in this worktree." Add nothing else. It is not a `--retry-of`.
5. Gate the new worker with steps 7 and 8 on its own route, model and effort. Its stop rules apply again, this procedure included.
6. With no entry left: `onQuotaExhausted` `native` runs the step as a native subagent with the same spec (no actor section) and the note of item 4; `stop` stops the step and tells the owner which routes hit a limit.

Tell the owner in the report which routes hit a limit and which one finished the step; you do not need to ask before moving along the chain. Only configured routes are tried, in order, each once per step. A project-bot turn has no chain: a quota failure there follows [Hybrid fallback](references/project-bot-implementor.md#hybrid-fallback).

## Rules

- Ask every owner decision with the harness's [question tool](references/harness-invocation.md#owner-question-tool), not only as reply text. This includes a question at the end of a stop report.
- A new role step always gets a fresh worker. A plan or review step, and any route with a model or `X`, gets a fresh worker to continue the same step too: a follow-up receipt does not confirm model or effort. A reused terminal may report `model: null`: never backfill or waive it.
- Otherwise, mail to a finished worker only continues the same step. It starts a follow-up Dispatch: record it, and gate it with the step 7 and 8 checks on its own receipt and on its `worker_done`.
- A `--retry-of` without `--terminal` passes the same `--model` and `--effort`. With `--terminal`, `worker-start` refuses both. Never retry with another effort. A quota fallback is not a retry: it is a new task on the next configured route.
- A project bot's role moves to an `orchestration.json` worker only on the owner's request or approval.
- Only a verified failure from a settled worker enters repair. After 3 repair cycles, stop and escalate with the diff and failing output.
- A worker reports with a waking message (`worker_done`, `question`, `handoff`, `reply`). `status` never wakes a bot, so require a waking type from `agy`.
- Unresolved outcome: reconcile from `task-list`, `worker-list` and `orca orchestration inbox`. No blind retry, no backend switch, and its owned files stay with it. A settled worker with a verified quota stop is resolved, and follows [Quota fallback](#quota-fallback).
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
- per worker Dispatch: `effort: configured=<X|none> effective=<v|null> runtime=<v|not reported>` with its status; the final report carries the same line;
- per quota fallback: `fallback: from=<harness>/<model|default> to=<harness>/<model|default>|native|stop dispatch=<id> evidence=<error line>`, and the routes marked quota-stopped for this run;
- pending question IDs, verdicts and owner decisions.

Update it at launch, wake, review and integrate. After a restart, read it first and resume from it.
