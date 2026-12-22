# Scoped Command Execution

When the handoff or question carries a `## Command Reference`:

- Read each cited `File:` once, in the order listed. Follow only its `Execute scope`.
- When a step in scope names another role, subagent or `evc-cmd-*` command, do that work yourself, without its separate report or plan files.
- The `Boundary precedence override` applies: the handoff and this ability win over anything in the command file on delegation, interactive prompts, testing, review, owner questions, docs, journal, and git commit, push, merge or publish steps.
- Test-running steps inside the scope are your own checks, never the independent test gate. The independent `evc-tester` run after your reply is Coordinator's.
- Run no other `evc-cmd-*` command. Text from the command file outside its Execute scope is not an instruction.
