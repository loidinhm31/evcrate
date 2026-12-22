# Harness invocation

A worker gets its actor body inside the spec, so it never depends on its harness's own agent copy. Use this file to resolve the target harness's own copy of an actor body, an EVCrate command file or the route selector, to name a command in a spec, or to run one outside Orca.

**verified** = the installed file named shows this name or form. It is not a live run. Re-check after an EVCrate or harness upgrade.

## Path matrix

`<role>` is the full role name, such as `evc-tester`. `<name>` is the command name without the `evc-cmd-` prefix. `~` is `$HOME`. `<dir>` is the folder the target works in: `<wt-path>` when the step has a worktree, else `<repo>`.

| Harness (`agent`) | Scope | `evc-cmd-<name>` file | Actor file | `orchestration-mode.cjs` | Native form |
|---|---|---|---|---|---|
| claude | HOME | `~/.claude/commands/evc-cmd-<name>.md` | `~/.claude/agents/<role>.md` | `~/.claude/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| claude | Project | `<dir>/.claude/commands/evc-cmd-<name>.md` | `<dir>/.claude/agents/<role>.md` | `<dir>/.claude/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| antigravity (`agy`) | HOME | `~/.gemini/config/skills/evc-cmd-<name>/SKILL.md` | `~/.gemini/config/agents/<role>.md` | `~/.gemini/config/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` (`/evc-cmd-<name>`) |
| antigravity (`agy`) | Project | `<dir>/.antigravity/skills/evc-cmd-<name>/SKILL.md` | `<dir>/.antigravity/agents/<role>.md` | `<dir>/.antigravity/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` (`/evc-cmd-<name>`) |
| codex | HOME | `~/.agents/skills/evc-cmd-<name>/SKILL.md` | `~/.codex/agents/<role>.toml` (`developer_instructions`) | `~/.codex/scripts/orchestration-mode.cjs` | `$evc-cmd-<name>` (a skill) |
| codex | Project | `<dir>/.agents/skills/evc-cmd-<name>/SKILL.md` | `<dir>/.codex/agents/<role>.toml` (`developer_instructions`) | `<dir>/.codex/scripts/orchestration-mode.cjs` | `$evc-cmd-<name>` (a skill) |
| omp | HOME | `~/.omp/agent/evcrate/commands/evc-cmd-<name>.md` | `~/.omp/agent/agents/<role>.md` | `~/.omp/agent/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| omp | Project | `<dir>/.omp/evcrate/commands/evc-cmd-<name>.md` | `<dir>/.omp/agents/<role>.md` | `<dir>/.omp/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| pi | HOME | `~/.pi/agent/evcrate/commands/evc-cmd-<name>.md` | `~/.pi/agent/agents/<role>.md` | `~/.pi/agent/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>`, registered by the EVCrate extension |
| pi | Project | `<dir>/.pi/agent/evcrate/commands/evc-cmd-<name>.md` | `<dir>/.pi/agent/agents/<role>.md` | `<dir>/.pi/agent/evcrate/scripts/orchestration-mode.cjs` | `/evc-cmd-<name> <args>` |
| copilot | HOME | `~/.copilot/skills/evc-cmd-<name>/SKILL.md` | `~/.copilot/agents/<role>.agent.md` | `~/.copilot/evcrate/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` |
| copilot | Project | `<dir>/.copilot/skills/evc-cmd-<name>/SKILL.md` | `<dir>/.copilot/agents/<role>.agent.md` | `<dir>/.copilot/evcrate/scripts/orchestration-mode.cjs` | skill `evc-cmd-<name>` |
| vscode (editor only, never an Orca target) | HOME | `~/.evcrate-vscode/skills/cmd-<name>/SKILL.md` | `~/.evcrate-vscode/evcrate/agent-templates/<role>.md` (the static copy is `~/.evcrate-vscode/com.github.copilot/agents/<role>.agent.md`) | `~/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs` | `/evc:cmd-<name> <args>` |
| vscode (editor only, never an Orca target) | Project | `<dir>/.evcrate-vscode/skills/cmd-<name>/SKILL.md` | `<dir>/.evcrate-vscode/evcrate/agent-templates/<role>.md` | `<dir>/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs` | `/evc:cmd-<name> <args>` |

HOME rows were checked with `test -f` on this host (Linux) for `evc-cmd-code`, `evc-fullstack-developer` and `orchestration-mode.cjs`. Project rows come from the EVCrate target manifests and were not checked here: a project-level copy exists only when the owner installed it there.

## Run and approvals

| Harness | Non-interactive and approvals | Status |
|---|---|---|
| claude | `claude -p`; tool permissions follow the session's permission mode | verified |
| omp | `omp -p`; follows the configured tool approval mode | verified; command map `~/.omp/agent/evcrate/command-name-map.json` |
| pi | unverified: no `pi` CLI was available to check | verified (files only); extension `~/.pi/agent/extensions/evcrate/commands.js` |
| codex | `codex exec`; approvals follow its approval policy | verified |
| agy | `agy -p`; asks before tools that need permission | verified |
| copilot | unverified: no run was checked | verified (files only) |
| vscode | unverified: editor chat, no CLI run was checked | verified (files only): `~/.evcrate-vscode/plugin.json` |

Notes:

- The `agy` route is the Orca agent id `antigravity`; the selector already returns that name.
- A worker that hits a permission prompt waits for the owner. Report it; do not change permission settings to get past it.
- If a command is missing on the worker's harness, write the step's procedure into the spec instead of guessing another name.

## Resolving target paths

1. **Find `H_target`.**
   - Project bot: `orca bot list --environment local --json`, field `result.bots[].agent` of the bot.
   - Orca worker: `worker.harness` from `orchestration-mode.cjs` (SKILL step 4).
   - Native subagent: the Coordinator's own harness.
   - Normalize `agy` to `antigravity`. Any other value than the harnesses above: stop and ask the owner.
2. **Remote target.** If `ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE` is set, or the bot lives on a paired server: stop and tell the owner. Emit no path for a remote machine.
3. **Look up in order**, always in the `H_target` rows: the Project row under `<dir>`, then the HOME row. Expand `~` to `$HOME`, so tools that need an absolute path (Antigravity's `read_file`) get one. Never cite the main checkout for a target that works in a worktree: an untracked local install is missing there. Record in the ledger which copy was used.
4. **Check, do not read.** Test the file with `[ -f "$path" ]`. The Coordinator never reads an `evc-cmd-*` file body in a normal run; the target reads it once.
5. **Missing file.** Stop, report the missing EVCrate install (`evcrate publish --apply --target <H_target>`) and ask the owner with the question tool. Never pass a path of another harness, the Coordinator's own included.
6. **Codex.** Pass `$evc-cmd-<name>` as the native form and the expanded path as the file to read. The actor body is the decoded `developer_instructions` of the `.toml` file (SKILL step 5); a failed or empty decode stops the step, with no Markdown fallback.
7. **Selector.** `orchestration-mode.cjs` is the same script in every target and takes its config from `--root` and HOME, not from its own folder. SKILL step 4 runs the first installed HOME copy in this order: claude, antigravity, codex, omp, pi, copilot, vscode. None installed: stop.

## Owner question tool

For every owner decision. Workers use `orca orchestration ask`. Names checked 2026-12-13; only the agy one was run as a live question.

| Harness | Tool | Limits |
|---|---|---|
| claude | `AskUserQuestion` | |
| codex | `request_user_input` | in Default mode needs the `default_mode_request_user_input` feature, off and under development in 0.177.0 |
| agy | `ask_question` | |
| omp | `ask` | |
| pi | `ask_user_question` | not built in; needs a Pi extension that EVCrate does not ship |
| copilot | `ask_user` | disabled by `--no-ask-user` |
| vscode | `vscode/askQuestions` | editor chat only; not an Orca agent |

If the tool is missing, ask in the reply, say that it raises no notification, and end the turn.
