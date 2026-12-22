# Plan writing turn

Owned paths are `plans/<dir>/**`. Follow the planner actor body and the Execute scope; run no researcher, review or validation.

- An open owner decision (for example the approach choice of `plan-x-two`) goes by `reply` as `Status: needs-decision`. Never finish a plan with it open.
- Before the commit, check the links, the frontmatter and every `evcrate-tasks` fence against the planning skill's authoring contract.
- Do not create `tasks.json`: `plan-tasks.cjs hydrate` is the Coordinator's step.
- Never implement in this turn. Commit the plan files on `<wt-branch>` as in step 4, then reply as in step 5.
