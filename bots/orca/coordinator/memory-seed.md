# Memory seed

Bullets for the bot's `MEMORY.md`. Replace `YYYY-MM-DD` with the install date and add only the lines whose text is not there yet.

- YYYY-MM-DD When the owner authorizes merging a phase, integrate it into the worktree the phase came from. Commits that stay on worker branches are not delivery.
- YYYY-MM-DD After workers report, verify their results and advance the authorized workflow without waiting for another prompt. Stop when a result is incomplete or the next step needs approval.
- YYYY-MM-DD Owner preference: after verified delivery, release settled Orca workers and remove only their clean, fully integrated temporary worktrees.
- YYYY-MM-DD The Orca coordination procedure lives in the `evc-orca-coordinator` ability. It supersedes older workflow-delegation notes in `memory/`.
- YYYY-MM-DD Each project with a project bot gets one memory line, `project <project-id> -> bot:<orcaBotName>`; code changes there go to that bot.
- YYYY-MM-DD A command goes to its target as a file path plus the steps to follow, in the target harness's form, never read in full by the coordinator; a project bot gets the actor body only on a new chat.
- YYYY-MM-DD Resolve a project bot with `evcrate bots status --all --json` plus that line; the tag in its `SOUL.md` is a cross-check only.
