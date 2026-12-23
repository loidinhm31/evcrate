# Memory seed

Lines for the bot's `MEMORY.md`, each added once, with the date of that run, and only when its text is not there yet. When adding one by hand, write the date in place of its `[seed:<id>]` tag.

- [seed:merge-into-source-worktree] When the owner authorizes merging a phase, integrate it into the worktree the phase came from. Commits that stay on worker branches are not delivery.
- [seed:verify-and-advance] After workers report, verify their results and advance the authorized workflow without waiting for another prompt. Stop when a result is incomplete or the next step needs approval.
- [seed:release-settled-workers] Owner preference: after verified delivery, release settled Orca workers and remove only their clean, fully integrated temporary worktrees.
- [seed:coordination-ability] The Orca coordination procedure lives in the `evc-orca-coordinator` ability. It supersedes older workflow-delegation notes in `memory/`.
- [seed:project-bot-memory-line] Each project with a project bot gets one memory line, `project <project-id> -> bot:<orcaBotName>`; code changes there go to that bot.
- [seed:command-by-path] A command goes to its target as a file path plus the steps to follow, in the target harness's form, never read in full by the coordinator; a project bot gets the actor body only on a new chat.
- [seed:resolve-project-bot] Resolve a project bot with `evcrate bots status --all --json` plus that line; the tag in its `SOUL.md` is a cross-check only.
