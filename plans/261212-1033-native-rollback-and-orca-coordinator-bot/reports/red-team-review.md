# Red-team review: native rollback + Orca coordinator bot kit

Status: **complete** (plan-only, read-only). Findings: 0 critical, 1 high, 4 medium, 4 low.

## Scope inspected
- `plan.md` 1–69; `phase-01` 1–67; `phase-02` 1–135; `phase-03` 1–208; `phase-04` 1–113; `phase-05` 1–92; `phase-06` 1–78.
- `plans/reports/brainstorm-261212-1024-orca-rollback-and-coordinator-bot-kit.md` 1–158.
- Repo evidence: `git diff --name-status 3614318cf~1 8ce399a6` (14 A / 626 M); `git diff 3614318c 5c998089`; `git show c74b053f` (5 bucket B files); `git log` after 8ce399a6 for src, targets, tests, README, docs; per-file Orca hunk diffs for the 35 commands, 15 agents, 7 skills, hook, AGENTS and workflows; baseline `src/cli/arguments.ts` and `tests/cli/arguments.test.mjs`; `package.json` scripts; `.gitignore`; working-tree diff; current `.evcrate/orchestration.json`.
- Orca guides: `orca skills get orca-cli --reference bots`, `--reference bot-import`, `orca skills get orchestration`, `orca bot memory forget --help`.
- Excluded: live `~/.orca/bots/coordinator/*` and HOME published files (outside repo); Orca source; `dist/`, `node_modules/` (blocked by scout hook). No build, test or install run.

## Verified OK (no finding)
- Bucket counts: 65 canonical = 57 A + 5 B + 3 C; command list equals the 35 Orca-touched commands; only the 5 B files were touched again later in canonical.
- Merge 5c998089 vs 3614318c touches only changelog, `publication-rules.ts`, `publication-shell-quote.test.mjs`; the plan correctly keeps these.
- Agents: 15 changed; only frontmatter descriptions plus Orca body lines. `evc-fullstack-developer` and `evc-tester` are correctly excluded. The awk frontmatter/body splice (phase-03 L27–30) is correct.
- No commit after 8ce399a6 touched src, `.evcrate/targets`, `tests/cli`, contracts or omp-native tests (phase-04 L11 holds). The baseline checkout also restores the 100755→100644 modes the Orca range changed.
- Baseline `arguments.ts` rejects unknown options as `USAGE_INVALID`, so the negative test is feasible.
- docs-seeker: the uncommitted URL-fetch lines are disjoint from the Orca lines, so the 3-way reapply should be clean. `canonical-url-fetch-guidance.test` gets no new failures (rolled-back agents name WebFetch only in frontmatter `tools:`).
- Baseline projection Orca hits: 40 files, all copies of the 6 canonical baseline files, so the phase-05 L19 gate is satisfiable.
- `orca bot memory forget --fact <text>` exists. Abilities written to `<bot-home>/skills/<name>/` are linked by Orca for every agent the bot runs on (bot-import guide). Phase-06 L17 is consistent with that.

## Findings

### F1 — HIGH: Pi target tests never run, so the paths.js/Pi test restore is unverified
- Plan: `phase-04:17` (restores `.evcrate/targets/pi/.../paths.js`), `phase-04:24` (restores `.evcrate/targets/pi/tests/command-files.test.mjs`, `extension-smoke.test.mjs`), `phase-04:94` verification, `phase-05:17` and `phase-05:74` ("full `npm test`").
- Evidence: `package.json:43` `test` chains build:all, protocol, cli, primitives, adapters, vscode-companion, registry, scopes, publication, build-generation, integration, cutover, validation-rollout, release, installer:linux and distribution:rollout. None of these globs `.evcrate/targets/pi/tests/*.test.mjs`; only `tests/fixtures/phase-1-baseline/baseline-results.json:48` mentions that command.
- Failure: a bad paths.js restore (resource-root precedence) or a stale Pi test assertion passes every gate and ships in the HOME publish (phase-05) to the Pi target.
- Confidence: high.
- Fix: add `node --test .evcrate/targets/pi/tests/*.test.mjs` to the phase-04 remove-orca-tests-config verification and the phase-05 verification list.

### F2 — MEDIUM: replay checklist omits several c74b053f behaviors
- Plan: `phase-03:49–72`.
- Evidence (`git show c74b053f`): code.md `+59` "Fix warnings/suggestions → implement fixes, run … scoped evc-tester, require a verified passing terminal result, cycle++, GOTO LOOP. Stop on failure" and `+31` "Reuse a supplied base throughout this cycle". x-auto `+41` "Fix remaining issues manually → re-run evc-tester, restart cycle counter, GOTO LOOP", `+42` "Approve with noted issues → Merge Risk Gate; review approval does not override High risk", `+53` scope error or missing verdict → valid base or abort, keep the supplied base, `+59–60` still High after mitigation → only "Proceed to commit anyway" (recorded override) / "Abort workflow". x-no-test `+28` "Skipped tests normally mean weak Verification (⚠️)".
- Failure: a conflict resolution in the `git apply --3way` (L47) drops one of these branches, yet every listed item is ticked, so the gate passes and a merge-risk regression ships (for example, x-auto letting review approval bypass High risk).
- Confidence: high that the items are missing; medium that a drop happens.
- Fix: add these items to the per-file checklist, or require `reports/phase-03-replay.md` to map every `+` hunk of `git show c74b053f -- <file>` to its line in the result.

### F3 — MEDIUM: routes.md role list omits evc-fullstack-developer; phase-worker route undefined
- Plan: `phase-02:58–60` vs constraint `phase-02:114` ("routes.md must equal the committed .evcrate/orchestration.json routes…"); phase-worker spec `phase-02:62`.
- Evidence: the current `.evcrate/orchestration.json` has a role `evc-fullstack-developer` → agy/gemini-4-hydrogen-high, and researcher/heavy routes. The plan lists reviewer, planner, brainstormer, researcher, debugger, scout, tester, git, docs and journal, with no fullstack. Nothing says which class or role picks the harness and model for a phase worker.
- Failure: the kit contradicts its own equality constraint, so the phase-02 acceptance can't pass honestly. Or the coordinator falls back to the default route for every phase worker, losing the coding-class model choice. Phase-04 L27 deletes the JSON, so this information is lost.
- Confidence: high.
- Fix: add the fullstack row to `phase-02:59`, and state "phase worker = role evc-fullstack-developer, else class coding".

### F4 — MEDIUM: phase-01 "no running Orca Run/Dispatch" is circular when run under Orca
- Plan: `phase-01:22`, acceptance `phase-01:48–49`.
- Evidence: this review runs as an Orca worker for this repo. The bot kit and the plan expect the coordinator to dispatch phase work through Orca (`phase-02:62`).
- Failure: the gate can never be met while the coordinator's own Run is open. The implementer either blocks or waives it ad hoc, and waiving it hides a real concurrent worker.
- Confidence: high.
- Fix: carve out the coordinating Run and its own task IDs explicitly ("other than the Run executing this plan"), and record them.

### F5 — MEDIUM: lifecycle gap between phase-05 republish and phase-06 install
- Plan: `plan.md:42–44` (5 then 6 back to back), `phase-05` republish-home, `phase-06:16–19`.
- Evidence: `phase-02:15` says the bot loads published HOME EVCrate rules. After phase-05 those rules are native-only and the selector is gone, but the kit SOUL/ability arrives only in phase-06. Running sessions keep the old rules until restarted.
- Failure: if the coordinator bot drives phases 5–6 (or any Orca worker is live), it loses its delegation procedure mid-plan or runs on stale Orca-mode rules. A worker started in that window follows neither protocol.
- Confidence: medium.
- Fix: state that phases 5–6 run inline by the owner or one native session, with no Orca dispatch in between. Or install the kit (phase-06 steps 1–4) before republishing, since it doesn't depend on HOME rules. Add "restart bot and sessions" after install.

### F6 — LOW: phase-01 omits the modified orchestration.example.json
- Plan: `phase-01:10`, `phase-01:21`, acceptance `phase-01:33`/`:48`.
- Evidence: `git status` shows `.evcrate/orchestration.example.json` modified; the plan names only `orchestration.json`.
- Failure: the clean-tree check fails, or the file is swept into a commit unreviewed. Minor, since phase-04 L27 deletes it.
- Fix: list it (commit with routes or `git checkout --` it). Also, the proposed message `chore(orchestration): update workspace worker routes` duplicates the existing abe101ed subject; suggest a distinct one.

### F7 — LOW: wrong assertion pattern named for the negative test
- Plan: `phase-04:26` ("follow the existing `fail('USAGE_INVALID')` assertion pattern").
- Evidence: `tests/cli/arguments.test.mjs` uses `codeOf(() => parseArguments([...]))` compared with `'USAGE_INVALID'` (helper at L5, example at L43). `fail` lives in `src/cli/arguments.ts`.
- Fix: "follow `codeOf(() => parseArguments(['publish','--apply','--orchestration-mode','orca'])) === 'USAGE_INVALID'`".

### F8 — LOW: hand-edit fallback for MEMORY.md is reverted by Orca
- Plan: `phase-06:19` ("or edit by hand if the CLI lacks this").
- Evidence: `orca bot memory forget --help`: "one taken out of MEMORY.md any other way is put back when the turn ends". The CLI exists.
- Fix: drop the hand-edit fallback; use `orca bot memory forget --fact` only.

### F9 — LOW: projection baseline not recorded
- Plan: `phase-01:26–27` records only the canonical count; `phase-05:19` compares projections against "projected copies of the 6".
- Evidence: the baseline has 40 projection files (`git grep -il orca 3614318cf~1 -- .evcrate/source ':!.evcrate/source/.claude'`).
- Fix: record that list and the count (40) in `reports/baseline.md`, and make the phase-05 gate a set diff against it.

## Open questions (unsupported suspicions, not findings)
- Approval routing (`phase-02:37`, `:62`): EVCrate commands hardcode AskUserQuestion. Can a worker reliably replace it with `orca orchestration ask` when told to in its spec? Only the phase-06 smoke run tests this. Consider a smoke case that hits a Review & Approve gate.
- SOUL precedence: does the bot's Claude Code put SOUL above HOME `~/.claude/rules/AGENTS.md` ("delegate to sub-agents")? The layering rule (`phase-02:36`) assumes so. Not verifiable without Orca source or a live test.
- Ability naming: does Orca link `<bot-home>/skills/evc-orca-coordinator` into any path EVCrate's publish treats as managed (`evc-` namespace stale-deletion)? The bot-import guide says Orca links the ability "for every agent you can run on", but not where.
- Bucket A hook: the payload guard added with the reminder (`if (!payload || typeof payload !== 'object' …) process.exit(0)`) is hardening, not strictly Orca. Restoring the baseline drops it; decide keep or drop.
- `plans/**/*` is gitignored (`.gitignore:63`). The baseline and replay reports that gates depend on won't be versioned. Is that acceptable to the owner?

## Checks performed vs not performed
- Performed: git rollback set and bucket math; merge contents; later-commit overlap; agent splice recipe; per-file Orca hunk scan; c74b053f vs checklist; test-script coverage; negative-test feasibility; docs-seeker reapply; projection baseline; routes JSON vs routes.md; Orca bot/ability/memory/orchestration rules.
- Not performed: any build, test, distribute or publish run; a dry 3-way apply; reading live bot or HOME files; verifying harness invocations (`phase-02:64–66`); Orca source for ability linking or SOUL load order.
