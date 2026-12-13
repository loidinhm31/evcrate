# Harness invocation

A worker gets its actor body inside the spec, so it never depends on its harness's own agent copy. Use this table to name an EVCrate command in a spec, or to run one outside Orca.

**verified** = the installed file named shows this name or form. It is not a live run. Re-check after an EVCrate or harness upgrade.

| Harness | Actor body | EVCrate command | Non-interactive and approvals | Status and file checked |
|---|---|---|---|---|
| claude | `~/.claude/agents/<role>.md` | `/evc-cmd-<name> <args>` | `claude -p`; tool permissions follow the session's permission mode | verified: `~/.claude/commands/evc-cmd-code.md`, `~/.claude/agents/` |
| omp | `~/.omp/agent/agents/<role>.md` | `/evc-cmd-<name> <args>` | `omp -p`; follows the configured tool approval mode | verified: `~/.omp/agent/commands/evc-cmd-code/index.ts`, `~/.omp/agent/evcrate/command-name-map.json` |
| pi | `~/.pi/agent/agents/<role>.md` | `/evc-cmd-<name> <args>`, registered by the EVCrate extension | unverified: no `pi` CLI was available to check | verified (files only): `~/.pi/agent/evcrate/commands/evc-cmd-code.md`, `~/.pi/agent/extensions/evcrate/commands.js` |
| codex | `~/.codex/agents/<role>.toml` (`developer_instructions`) | `$evc-cmd-<name>` (a skill) | `codex exec`; approvals follow its approval policy | verified: `~/.agents/skills/evc-cmd-code/SKILL.md`, `~/.codex/agents/` |
| agy | `~/.gemini/config/agents/<role>.md` | skill `evc-cmd-<name>` (command path `/evc-cmd-<name>`) | `agy -p`; asks before tools that need permission | verified: `~/.gemini/config/skills/evc-cmd-code/SKILL.md`, `~/.gemini/config/agents/` |
| vscode | `~/.evcrate-vscode/com.github.copilot/agents/<role>.agent.md` | `/evc:cmd-<name> <args>` | unverified: editor chat, no CLI run was checked | verified (files only): `~/.evcrate-vscode/plugin.json`, `~/.evcrate-vscode/skills/cmd-code/SKILL.md` |

Notes:

- `<role>` is the full role name, such as `evc-tester`.
- The `agy` route is the Orca agent id `antigravity`; the selector already returns that name.
- A worker that hits a permission prompt waits for the owner. Report it; do not change permission settings to get past it.
- If a command is missing on the worker's harness, write the step's procedure into the spec instead of guessing another name.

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
