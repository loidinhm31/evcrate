# Plan review follow-up: coordinator-evc-cmd-routing

Reviewer: evc-code-reviewer. Scope: changed text only (diff -r -U1 against `plan-before2`) and what it directly affects. Read-only; this is the only file written.
Base report: `reports/evc-code-reviewer-261216-0149-plan-review.md`.

## Verdict: REVISION REQUIRED (small)
0 critical, 0 high, 1 medium, 3 low. F1 is partly resolved only because the new citation grammar leaves the Scope column ambiguous (N1). F2-F10 are resolved. The three low items are cleanup. All are cheap to fix and none needs an owner decision.

## F1-F10 status
| ID | Status | Evidence |
|---|---|---|
| F1 | Partly resolved | Generic row now names its commands (phase-02:49); acceptance now fails on unnamed command, tie, dead row/prefix (phase-02:249), hand-written expected target per row (:250), in-test negative cases on a map-text function (:257, :153 item 4), computed count (:244). I re-ran the row patterns over the 70 files: each command matches exactly one row, no dead pattern. Gap: grammar, see N1. |
| F2 | Resolved | Frozen fixture task and files: phase-03:60, :82, :145, :152 (acceptance), :158 (diff vs `git show 45e48d4c`). Workable, see check 3. |
| F3 | Resolved | One source: phase-01:68-74. Used by phase-02:105 ("copy exactly"), :198, :210; phase-03:52, :124; phase-04:71, :128 (compare). Wording is consistent across the three phases. Stale copy remains in research.md, see N2. |
| F4 | Resolved | plan-x-ci/cro whole-file with exclusions (phase-02:44); fix rows C/D/E with `gh` read-only, no plan files, tools reported not worked around (:60-70); override clause (phase-01:63). The scope headings 2-5 of `evc-cmd-plan` name no subagent (step 7, outside scope, names `evc-planner`), so "no separate plan files" cannot suppress the plan turn's deliverable. fix-x-test/logs/ci step lists match the 9/9/5 numbering in the canonical files. |
| F5 | Partly resolved, rejections accepted | Idle check, effect on open chats, failed-first-turn rule, evidence rule: phase-02:105-108, phase-04:50. See check 4 and N3. |
| F6 | Resolved | Tier 2 deleted; remote target stops (phase-01:35, plan.md:43). Selector now "first installed copy, fixed order" (phase-01:20, :49). Claim "script reads config from `--root` and HOME" verified (`orchestration-mode.cjs:310`). Leftovers in research.md, see N2. |
| F7 | Resolved | phase-03:88 and :123 keep the literal line; test edits it at `bots-kit-integration.test.mjs:90`. Line 12 sits inside "lines 1-13 untouched". |
| F8 | Resolved | `allowed_files` now has the report path (phase-04:114); anchor kept in phase-01 task constraint, phase-02:142 and :197. |
| F9 | Resolved | Unlink and relink effect (phase-04:42), rollback order (:151), Smoke 3 method (:49). Rollback claim holds: new Coordinator on a 1.0.0 bot stops at `outdated` (`project-bot-implementor.md:26`). Nit: `npm unlink -g <package name>` should read `evcrate` (`package.json:2`). |
| F10 | Resolved | Order is `<wt-path>`/`<repo>`, then HOME; main checkout never cited for a worktree target (phase-01:32, :52). |

## Remaining findings

### N1 medium (conf high): citation grammar cannot be implemented unambiguously for several Scope cells
- Plan: phase-02:37 (grammar), :41-49 (rows to be rewritten into it), :249-257 (acceptance).
- Gaps an implementer must guess at:
  1. Variant headings in a shared row. The `plan`/`plan-x-*` row cites "Fast policy", "Hard policy", "Parallel policy", "Ownership requirements", "Two-approach policy" (phase-02:43), but each exists only in its own variant file (`plan-x-fast.md:13`, `plan-x-hard.md:13`, `plan-x-parallel.md:13,21`, `plan-x-two.md:13`; `evc-cmd-plan.md` has none). `<variant>` is defined but no rule says "check each heading in the file of the command it belongs to". A literal check against `evc-cmd-plan` fails; a check against "any file in the row" passes a wrong heading.
  2. Prose entries. Cells also hold text that is neither quoted heading, number nor `whole file`: "the phase file" (:41), "command line + ..." (:59), "`gh` only to read runs and logs..." (:62), "step 1 may edit scripts..." (:64), "Steps 1-3, 6" (:46 `review-x-risk`), "Scope in research §4" and "As research §4" (:44, :47), and research §4 cells such as "search + concise report format". The grammar says only quotes are special, so the test cannot tell prose from a malformed citation.
  3. Two cells point to research.md, which is not shipped; the map must carry its own scope text.
- Failure: two implementers write different parsers; a typo in a variant heading or a mangled cell either fails spuriously or passes silently, the same weakness F1 reported.
- Smallest fix: add to phase-02:37: "Only these are checked: quoted headings, ranges, numbers after a quoted heading, `whole file`. All other text in the cell is prose and ignored. A quoted heading is looked up in the file named by the nearest preceding `evc-cmd-<name>` or `<variant>`; `<variant>` expands per matched command, and a variant row lists headings per command (split the plan row into one row per variant, or write `<variant>` "Fast policy" etc. so each command is checked only against its own heading)." Replace "Scope in research §4" with a pointer to copy the text into the map.

### N2 low (conf high): research.md still carries the retired wording
- research.md:138 "3-tier ... Tier 2 remote ... Tier 3 missing" (phase-01:32-35 now: order, missing stops, remote stops).
- research.md:137 "Resolve selector from Coordinator's harness first" (phase-01:20, :49: first installed copy, fixed order).
- research.md:128 reuse note `Same chat: reuse actor instructions from the initial handoff.` (shared string: `Reuse the actor instructions from the first handoff in this chat.`, phase-01:72).
- Failure: phase-01:6 and :86 and phase-02:6 point implementers to research.md as evidence; a worker reading section 6 or 5 follows the retired design or the wrong string, and phase-04:71 then reports a mismatch.
- Smallest fix: edit these three cells to the new text, or add one line under the research.md title: "Where this differs from the phases, the phases win (lookup, selector, shared strings)."

### N3 low (conf medium): idle check depends on one unobserved fact; residual race is accepted
- Plan: phase-02:105; plan.md:100-101.
- Evidence I could check: `orca agent list --help` documents `--state working|blocked|waiting|done`; live JSON has `kind`, `workspace`, `state`, and bot chats show `kind: "chat"`, `workspace` = bot name (Coordinator, EigenAir, Helper, SmokeTest), `truncated: false`. Not observable now: a project-bot chat that is `working` inside a task worktree (all 8 live rows are `done`), so it is not shown that `workspace` stays the bot name while it works.
- Failure: if a working chat lists the worktree name instead, the idle check passes while the bot is busy and `orca bot set` hits a live turn. The ledger check (unanswered handoff) is the backstop and covers the plan's own sends.
- Smallest fix: in Smoke 4 (phase-04:50) add "while the first turn runs, run `orca agent list --environment local --json` and record the entry's `workspace` and `state`; if the bot is not listed under its name, report that the idle check is unreliable". The concurrent-set race stays accepted as in plan.md:101.

### N4 low (conf high): nit
- `npm unlink -g <package name>` (phase-04:42): write `npm unlink -g evcrate`.

## Checks 1-5
1. Cross-text consistency: shared strings agree word for word across phase-01/02/03/04. New lookup order is consistent in plan.md:43, phase-01:20/32/49/52/86, phase-04 docs line and Smoke 3. Old three-tier wording survives only in research.md (N2). The two orchestration-mode claims, `SKILL.md:10` and `project-bot-implementor.md:7`, match "remote stops".
2. Routing test: buildable for the table/prefix/tie/dead-row/expected-target/negative-case parts. Not unambiguously buildable for the Scope column (N1). Fails when it should for removed row, misspelled command, moved command (given the per-row expected target) and missing heading; does not catch a wrong heading in a variant row until N1 is fixed. `npm test` runs it via `test:bots` (`package.json:25`).
3. Fixture task: workable. `--template-dir` is accepted by install and update (`src/cli/bots-arguments.ts:20-21`); the loader checks `templateId` only (`bot-template-registry.ts:28-31`) and `outdated` is a hash difference (`bot-inventory.ts:87`), so a 1.0.0 install updates to the real kit. The managed files and `template.json` equal commit `45e48d4c` (`git ls-tree`: 8 files; `git diff HEAD` shows only `README.md` changed, which is not managed). `tests/fixtures/bots/` already holds `project-bot-template`; only `bots-test-helpers.mjs:10` and `bots-cli.test.mjs:172` reference a named subfolder, so a sibling folder is not enumerated by anything. Packaging excludes it (`package.json` `files`; `package-smoke.test.mjs:47` asserts no `tests/fixtures/bots/`). Not in `.gitignore`. `lint` is a no-op echo. `.gitattributes` `eol=lf` keeps blobs byte-equal. SKILL.md-in-tests has precedent. No reaction found.
4. F5 rejections: I agree with both. (a) `orca agent list --environment local --json` exposes `kind`, `workspace`, `state` and the help text lists the states, so an active-turn signal exists (my first report was wrong on this); the help also says a chat put to sleep mid-turn is not listed, which phase-02:105 covers with the ledger. (b) `orca bot set --help` has no read form, `orca bot list --json` has no model field, and no `bot show` exists, so the prior value cannot be recorded. N3 is the only residue.
5. Task blocks: ids unique (10 tasks across 4 phases); `blocked_by` graph acyclic and unchanged; Phase 2 and 3 file sets disjoint (`bots/orca/coordinator/**` and its test vs `bots/orca/project-bot/**`, `bots-kit-integration.test.mjs`, new fixture folder). `plan-tasks` path rules accept a directory and a not-yet-existing file in `allowed_files` (`contracts.cjs:13`, `paths.resolve(..., 'either', true)`). Phase 04 report path is now owned. Acceptance text matches prose in each task. Phase 03 test task `blocked_by` the template task, as needed for the edited line.

## Not checked
- Did not run tests, builds, `hydrate`, `orca bot set`, or any live turn; fixture workability and test behaviour are by reading the code.
- Did not re-read unchanged text, the Confirmed Decisions, or `docs/**` line citations.
- Did not observe a working bot chat in `orca agent list` (N3).
- Did not verify the per-command heading text of every row in the tables beyond those named above (earlier pass covered the cited headings in canonical files and projections).

## Unresolved questions
- Should the plan row be split per variant (N1) or keep one row with per-command heading resolution?
- Does a working project-bot chat keep `workspace` = bot name in `orca agent list` (N3)?
