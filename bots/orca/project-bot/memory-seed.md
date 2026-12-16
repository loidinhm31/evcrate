# Memory seed

Lines that `evcrate bots install` and `update` add to the bot's `MEMORY.md`, each once, with the date of that run. A line retired with `orca bot memory forget` is not added again.

- [seed:handoff-worktree-only] Edit only inside the worktree path the Coordinator's handoff names, never the main checkout or this bot home.
- [seed:reply-contract] Finish every handoff with `orca orchestration reply --id <handoff-msg-id> --body-file <report>`, never `--type status` or `worker_done`.
- [seed:parallel-memory-read-only] In parallel turns and in every Coordinator turn except wrap-up, do not write MEMORY.md or memory/; list facts under Candidate Memory Facts.
- [seed:canonical-docs-pointer] Canonical docs live in {{project.root}}/docs/ and {{project.root}}/AGENTS.md; read them, never copy them.
- [seed:project-skills-location] Project-only skills live in skills/<project>-*/ in this bot home or in Orca skillProjects; template updates leave them alone.
- [seed:scoped-command-reference] Read an evc-cmd-* file only when a Coordinator handoff or question provides ## Command Reference; follow only its Execute scope, never its test, review, subagent or publish steps.
