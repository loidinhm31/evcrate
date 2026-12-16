# Plan review: coordinator-evc-cmd-routing (plan-only, read-only, pre-implementation)

Reviewer: evc-code-reviewer. Date 2026-12-16. Nothing edited except this file.

## Status
Complete for the assigned scope, with listed gaps.
- Read in full: `plan.md` (93), `phase-01` (191), `phase-02` (288), `phase-03` (181), `phase-04` (160), `reports/research.md` (154).
- Repo evidence read: `bots/orca/coordinator/**` (SKILL.md, SOUL.md, references/{workflow-map,project-bot-implementor,harness-invocation,task-spec-template}.md), `bots/orca/project-bot/**` (template.json, SOUL.template.md, memory-seed, evc-project-implementor SKILL.md + reply-and-handoff.md), `src/bots/bot-memory-seed.ts`, `tests/bots/bots-kit-integration.test.mjs`, `package.json` scripts, the `.evcrate/source/.claude/commands/evc-cmd-*.md` files cited by the plan, `task-management.md`, `plan-tasks/arguments.cjs`+`paths.cjs`, and the 6 installed HOME projections (headings, actor files, selector cksum, 17/17 codex TOML decode).
- Read-only CLI: `orca bot {set,list,chats} --help`, `orca bot list --environment local --json`, `orca bot chats --bot SmokeTest --json`.
- Not inspected: `docs/orca-bot-architecture.md` line cites (39-45, 60-65, sec 7), `docs/system-architecture.md` 121-182, `coordinator/README.md`, `memory-seed.md`, `plan-tasks` state/transitions/readiness internals. Findings do not depend on them.

## Verdict: REVISION REQUIRED
No critical findings. 0 high, 5 medium, 5 low. The owner decisions are respected. The plan is mostly sound and its cites are accurate. The mediums are specification gaps an implementer would hit: a test that cannot fail, an upgrade AC with no fixture, a Phase 2/3 interface with no shared source, scope text that contradicts the single-read override, and the lasting `orca bot set` side effect.

## Findings

### F1 medium (conf high): routing test cannot fail on its main check
- Plan: `phase-02:` task `workflow-map-routing-test` ("Fails when a command file matches no row and no generic rule"); the map ends with an "All others -> generic rule" row.
- Repo: `workflow-map.md` (135 lines now); 70 files in `.evcrate/source/.claude/commands` (count verified).
- Failure: every command matches the generic row, so "matches no row" is unfalsifiable. Deleting a row or a typo in a route name still passes. The sample-request cases test the test's own resolver, not the model (Risk section admits this). No citation grammar is defined (which quoted strings are headings; "the variant file" in prose is not a heading), so two implementers write different parsers.
- Fix: (a) assert each of the current commands resolves to an explicit row, except a named allowlist in the test of intentionally generic ones; or keep a hand-written expected-route snapshot; (b) define the grammar in the task (backticked/quoted `"..."` after "Step"/"section" = heading; verify against the canonical file and every projection that exists); (c) compute the command count, do not hardcode 70.

### F2 medium (conf high): AC "upgrade from a 1.0.0 fixture" has no task that creates one
- Plan: `plan.md` AC3; `phase-03` Success Criteria ("against a 1.0.0 installed fixture"); the Phase 03 test task only edits the existing test.
- Repo: `tests/bots/bots-kit-integration.test.mjs:89` sets version `1.0.0` -> `1.1.0` and edits copies of the template; it computes the next minor from the shipped version, so after this change it tests 1.1.0 -> 1.2.0. No 1.0.0 fixture exists; `allowed_files` has no file for one.
- Failure: the real production path (live bots at 1.0.0: managed-block merge of `how-i-work`/`never`, `evc-project-implementor` skill replace, seed-append with new seed id) is verified only by the live Phase 04 dry-run. A bug in 1.0.0 -> 1.1.0 merge (for example, a block id mismatch) ships past `npm test`.
- Fix: add a frozen 1.0.0 kit fixture (new file under `tests/bots/`, add to `allowed_files`, or rebuild it from `git show <rev>:` blobs in the test) and assert the update result and the seed line. Or downgrade the AC to "covered by Phase 04 dry-run".

### F3 medium (conf high): Phase 2 and Phase 3 share an interface with no single source, and run in parallel
- Plan: `plan.md` order (2 || 3). `phase-02` task `project-bot-implementor-cross-harness-handoff` verification says to confirm Phase 03 bot wording agrees. `phase-03` task blocked_by nothing from Phase 2.
- Repo: `project-bot-implementor.md:62,81,143` (actor body, Prohibitions text, repeated fields) vs `evc-project-implementor/SKILL.md:26-33` and `reply-and-handoff.md:29` (intake field list, Prohibitions row).
- Failure: both phases define the `## Command Reference` intake fields, `Cause:`/`Reroute:`, `needs-decision` use, the same-chat reuse note and the Prohibitions line, each from prose. Phase 2's check "agree with Phase 03" cannot run if Phase 3 has not landed. The two diverge, and the Coordinator sends fields the bot rejects as "missing/unknown".
- Fix: put the exact interface strings (field names, Prohibitions wording, stop rule) once in `plan.md` or phase-01, and have both phases copy them; or move the agreement check to Phase 04; or add `blocked_by` the Phase 03 template task to the Phase 02 handoff task.

### F4 medium (conf medium-high): plan-variant and fix-variant scopes contradict the "no other file/research/review/owner question" override
- Plan: `phase-02` command routes table: `plan-x-*` scope includes "the variant file's policy section"; `fix-x-test/logs/ci/ui` scopes ("Workflow 1-5" etc.).
- Repo: `evc-cmd-plan-x-hard.md` "Hard policy" tells the reader to read `evc-cmd-plan` Process Flow/Workflow Process and run the full lifecycle (research max 2, review, validation). `plan-x-ci.md` has only "## Github Actions URL", says "Ask the user for confirmation before implementing", uses `gh`. `plan-x-cro.md` has no "policy"/"Output" heading. `fix-x-test.md` Workflow opens by reading `skills/test/references/test-principles.md` (second file, a `.claude/` path) and steps 1-2 delegate to `evc-tester`. `fix-x-logs.md` step 4 calls `evc-planner` (writes plan files outside Owned paths). `fix-x-ci.md` step 1 uses `gh`/network. `fix-x-ui.md` steps 2-3 need multimodal/chrome-devtools. `evc-cmd-code.md` Step 2 calls `evc-ui-ux-designer`.
- Failure: the bot follows the cited scope, reads a second file or spawns a subagent or runs the test gate, violating its own SKILL.md ("start no workers and no subagents", Coordinator runs test/review) or the "single read" rule. Some override text wins, but only if the model resolves the conflict; the plan relies on it.
- Fix: for each `plan-x-*`/`fix-x-*` row, name the exact bullets/steps in scope and name the Coordinator-owned ones (tests, `evc-tester`/`evc-planner`, `gh`, owner prompts) as skipped; for `plan-x-ci`, `plan-x-cro` say whole file + override and have the test skip heading checks for them. Add one sentence to the Boundary override: "tool/agent calls named in the scope are performed by you directly, or skipped if they need an agent".

### F5 medium (conf medium-high): `orca bot set` busy, concurrent, failed, wrong-model paths under-specified
- Plan: `phase-02` model/effort rules ("only with no active turn", "wait until it settles", "command fails -> stop and ask"); Smoke 4 acceptance "new chat ran on that model".
- Repo: `orca bot set --help`: `--model` is for "a new agent launch"; "a choice you leave out keeps its current value"; hosts that sync settings to open chats apply it to chats on bot defaults at their next turn. `orca bot list --json` fields: id,name,agent,paused,linked,specialty,chats - no model field, no active-turn field. `orca bot chats --json` rows: id,title,lastActivityAt,lastAsked,lastSaid,home,self,closed. No `orca bot show`. `bot.json` holds no model.
- Failure:
  - No stated way to detect an "active turn" (no field exposes it); the Coordinator is woken only by replies, so "wait" has no mechanism when the busy turn is another chat's. 29 Coordinator chats exist, so concurrent requests can set different models bot-wide.
  - Setting is bot-wide and lasting: an idle same-chat follow-up chat may switch model silently; the plan covers only new chats.
  - An invalid model/effort for that harness may exit 0 and fail at the next launch; the prior value is unreadable, so no rollback is possible.
  - Smoke 4 names no evidence source (no model field anywhere queryable). Unverified that a Coordinator bot may run `orca bot set --bot <other>`.
- Fix: state the detection method (for example, no `orca bot chats` row for that bot with `lastAsked` newer than `lastSaid`, plus no unreplied ledger handoff) or serialize via one ledger lock; record the previous value in the ledger before `set` (from the owner request/last run); add the rule "first-turn failure after set: stop, report, ask the owner, no retry, no silent worker fallback"; say same-chat chats on defaults inherit the new value; name Smoke 4 evidence (for example, the chat's reported model line, or `orca` transcript field) and allow that permission to fail as a pass-to-stop outcome.

### F6 low (conf high): Tier 2 (remote target) contradicts existing stop rules
- Plan: `phase-01` tier policy; `plan.md` fallback description.
- Repo: `SKILL.md:10` and `project-bot-implementor.md:7` stop before mailing when `ORCA_ENVIRONMENT`/`ORCA_PAIRING_CODE` is set; discovery uses `--environment local`.
- Failure: Tier 2 is unreachable or contradictory; extra surface that no test covers. Also unspecified: how the Coordinator learns its own harness for "selector from the Coordinator's harness first". The 7 installed selector copies are byte-identical (cksum 3287143132 13723), so looping installed copies makes the question moot.
- Fix: delete Tier 2 or define it as "stop"; replace "own harness first" with "first installed copy in a fixed order".

### F7 low-medium (conf high): 1.1.0 SOUL block rewrite can break the integration test
- Plan: `phase-03` template task rewrites the `never` block (only "line 30" named).
- Repo: `bots-kit-integration.test.mjs:90` replaces the literal "- I never approve an owner gate." (`SOUL.template.md:32`); `:83` replaces line 12.
- Failure: rewording line 32 makes `editText` throw in the test task, which is blocked_by the template task but not told the literal must stay.
- Fix: add constraint "keep `SOUL.template.md` lines 12 and 32 literal" or let the test pick any bullet.

### F8 low-medium (conf high): file-ownership and anchor gaps
- `phase-04` verification task `allowed_files: []`, but step 5 records evidence under `plans/.../reports/` and the run ledger. Either allow the report path or say evidence goes only into the final answer.
- Phase 01 owns `SKILL.md`; `SKILL.md:74` links `project-bot-implementor.md#explicit-harness-or-model-requested-for-a-project-bot`, and Phase 02 rewrites that section (`project-bot-implementor.md:28`). Add constraint: keep the heading/anchor. The research note says Phase 02 "aligns SKILL.md", but its `allowed_files` excludes it; Phase 01 must cover that.
- `docs/system-architecture.md` is 790/800 lines (verified): the planned trim is needed; `docs/codebase-summary.md` and the roadmap, both modified in the working tree, are outside Phase 04 `allowed_files` (fine if unchanged).

### F9 low (conf medium): Phase 04 rollout safety
- "npm link" makes the global `evcrate` run the dev working tree (uncommitted changes on branch `feat/orca-project-bot-implementor`); no undo step recorded. Prefer the installer launcher or record `npm unlink` in rollback.
- `bots update --all` touches non-target bots; order is Coordinator first (new Coordinator vs 1.0.0 bots halts at `outdated`, safe), then bots. Rollback order is not stated: an old Coordinator vs 1.1.0 bots is workable (old Coordinator sends the full actor body, 1.1.0 accepts it); say so.
- Smoke 3 "simulated missing target install" has no method (for example, a throwaway HOME path in the lookup).
- SmokeTest repo recreation is owner-gated (stated). `evcrate` PATH and `hydrate` handling match the known issues: handled correctly.

### F10 low (conf medium): project-local-first command lookup
- Plan `phase-01`: project-local `<repo>/.<harness>/commands/...` before HOME.
- Failure: an untracked/gitignored local file may be absent from the bot's worktree; the path then points outside the worktree; and repo-controlled text gets higher precedence than the installed HOME copy while the Boundary override lives in the spec. Not exploitable on its own, since the bot's SKILL.md already treats repository text as data.
- Fix: Coordinator passes a path only if it is also readable by the bot, or prefer HOME; state which.

## Open questions (not established findings)
- Q1 Plan/brainstorm bot outputs: `evc-project-implementor` step 4 requires one local commit and a `Changed files` list. Is a `plans/` file under Owned paths for plan-x/brainstorm routes, and does `fix-x-logs`/`plan-x-*` output count as a commit? Not shown in Phase 02.
- Q2 Can a Coordinator bot run `orca bot set --bot <other>` at all (permission)? Not verifiable without running it.
- Q3 Do open chats on bot defaults really switch model on the next turn on this host? Help text says "on hosts that sync".

## Checks performed
Pass: task count 11 and effort sum 50m; 70 command files; `npm test` -> `test:bots` -> `node --test tests/bots/*.test.mjs` picks up a new test; `bots/orca/**` packaged; `BOT_TEMPLATE_DIRECTORIES` entry; `blocked_by` graph acyclic and 2||3 parallelism matches the file ownership (no shared writable files); `orca bot set` flags match; cited lines in `SKILL.md` (10,18,32,74), `workflow-map.md` (3,37), `project-bot-implementor.md` (7,26,28,62,81,101,143), `SOUL.template.md` (3,12,14-24,26-36,30,32), test lines (83,89,90,91,104-111); every cited command heading exists in canonical and all 6 installed projections; actor files for 6 harnesses; 17/17 codex `developer_instructions` decode; `evc-fix` decision tree A-H matches the table; seed-append mechanics (`bot-memory-seed.ts`: id already applied/present skipped, over 200 lines throws; live MEMORY.md 8-26 lines).
Fail: F1-F10 above.
Not performed (by contract): builds, tests, `plan-tasks hydrate`, `orca bot set`, `evcrate bots update`, live turns. So F2 and F5 behaviors are by reading, not by execution.

## Unresolved questions
- Which of F2's two fixes does the owner want (real 1.0.0 fixture vs AC downgrade)?
- Should Tier 2 exist at all (F6)?
- Is `orca bot set` permitted from the Coordinator and does it validate model ids (Q2, F5)?
