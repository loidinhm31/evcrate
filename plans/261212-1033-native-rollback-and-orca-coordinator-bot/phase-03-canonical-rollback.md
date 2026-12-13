# Phase 03: Canonical rollback + merge-risk replay

## Context links
- [plan](./plan.md) · design report §4.1–4.2 · `reports/baseline.md`
- Orca commits `3614318c`, `7293e0c2`, `8ce399a6`; merge-risk commits `b6f1bb92`, `970d5099`, `c74b053f`, `a1d86e36`
- Reference plan for merge-risk behavior: `plans/261201-0053-show-me-merge-risk-workflow/`

## Overview
Priority P1 · DONE (2026-12-13T00:03:53+07:00). Edit only `.evcrate/source/.claude/**`. Projections regenerate in phase 05. `B=3614318cf~1`, `C=.evcrate/source/.claude`.

## Key insights
- The Orca commits changed 65 canonical files (64 M + 1 A = selector). 5 overlap later commits (bucket B) and 3 overlap the committed web-fetch fallback (bucket C). The other 57 are bucket A.
- **The selector `$C/scripts/orchestration-mode.cjs` is kept (D4).** After this phase no workflow, agent, command or skill references it; only the coordinator bot calls it. Its `source` field is added in phase 04.
- Bucket A agents: 3614318 also shortened the `description:` frontmatter, which is neutral and kept (D5). Body text with "Native mode only / as an Orca worker" goes.
- "preflight" also meant *plan* preflight before Orca (baseline: cook*, take, ai-multimodal…). Raw-word grep is not a gate; use the baseline location list.
- New merge-risk files (bucket D) were never Orca-edited, but 3 lines use Orca wording.

## Wording table (Orca → native)
| Orca wording | Native wording |
|---|---|
| Run preflight and evc-code-reviewer → verify terminal result | Run `evc-code-reviewer` subagent → wait for its terminal result |
| Verify the reviewer's terminal result … Propagate orchestration blockers unchanged; do not replace a missing or failed reviewer. | Wait for the reviewer's terminal result before assessment/approval. A missing or failed reviewer is an incomplete gate: stop and report; do not replace it. |
| run preflight and scoped evc-tester; require a verified passing terminal result | re-run `evc-tester` subagent (scoped); require a passing terminal result |
| Propagate orchestration blockers unchanged; stop on failed verification | Stop on failed or incomplete verification |
| without delegation or orchestration preflight | without delegation |
| run the active installed orchestration protocol's preflight before each dispatch and verify its terminal result | delegate to it and wait for its terminal result |

## Task: restore-agents
For each of the 15 agents in `$C/agents/` (all except `evc-fullstack-developer.md` and `evc-tester.md`, which the Orca commits did not touch): new file = frontmatter from `HEAD` + body (after the closing `---`) from `$B`. Example shell, per file `f`:
`{ git show HEAD:$f | awk 'NR==1||!d{print} /^---$/&&NR>1{d=1}'; git show $B:$f | awk 'c>=2{print} /^---$/{c++}'; } > $f`
Check: `git diff $B -- $f` shows only frontmatter lines, and `git diff HEAD -- $f` shows only body lines.

## Task: restore-commands-skills-workflows
`git checkout $B -- <files>` for:
- `$C/AGENTS.md`
- `$C/hooks/dev-rules-reminder.cjs`
- `$C/workflows/orchestration-protocol.md`, `$C/workflows/primary-workflow.md`
- 30 commands: ask, bootstrap, bootstrap-x-auto, bootstrap-x-auto-x-fast, bootstrap-x-auto-x-parallel, cook-x-auto, cook-x-auto-x-fast, cook-x-auto-x-parallel, docs-x-init, docs-x-update, fix-x-ci, fix-x-fast, fix-x-hard, fix-x-logs, fix-x-parallel, fix-x-test, fix-x-ui, journal, plan, plan-x-archive, plan-x-parallel, review-x-codebase, review-x-codebase-x-parallel, scout, scout-x-ext, skill-x-add, skill-x-create, skill-x-fix-logs, take, use-mcp (each `$C/commands/evc-cmd-<name>.md`)
- 7 skill files: `ai-multimodal/SKILL.md`, `code-review/SKILL.md`, `code-review/references/requesting-code-review.md`, `mcp-management/SKILL.md`, `mcp-management/references/gemini-cli-integration.md`, `research/SKILL.md`, `test/SKILL.md`

Do **not** touch `$C/scripts/orchestration-mode.cjs`.

Before checkout, for each file run `git diff $B 8ce399a6 -- <file>` and confirm every hunk is Orca delegation text. If a non-Orca hunk shows up (like the agent descriptions), keep it and record it in the phase report.
- **Known case — hook:** `dev-rules-reminder.cjs` gained 2 lines in the Orca range. Drop the `console.log('Before delegating, read the active installed orchestration protocol…')` line; **keep** the payload guard `if (!payload || typeof payload !== 'object' || Array.isArray(payload)) process.exit(0);` (non-Orca hardening). So the hook is restored to baseline plus that one line and is a recorded exception to the `git diff --quiet $B` check.

## Task: replay-merge-risk
Files: `$C/commands/evc-cmd-code.md`, `-x-auto.md`, `-x-no-test.md`, `-x-parallel.md`, `evc-cmd-cook.md`.
1. `git checkout $B -- <5 files>`.
2. `git diff 8ce399a6 c74b053f -- <5 files> | git apply --3way`. Resolve every conflict so the merge-risk logic stays and the surrounding text keeps baseline wording. Then translate the remaining Orca phrases with the wording table.
   - Fallback if the forward apply is unusable: start from the HEAD version and `git diff $B 8ce399a6 -- <file> | git apply -R --3way`. Either route must meet the same checklist.
3. Behavior checklist (all required; compare against `git show c74b053f:<file>`):
   - **code.md** Step 4:
     - reviewer subagent → `/evc-cmd-review-x-risk --assess-only` (plan arg: readable regular file in workspace, `"" "<plan-path>"`; never a directory or raw args);
     - scope error → report, valid base or abort, no fabricated card;
     - the display has `Show-me` and `Merge Risk Card` rows;
     - cycle ≥ 3 → only "Approve with noted issues" / "Abort workflow";
     - the decision includes "Mitigate risks";
     - mitigation: inline without `--assess-only`, same base/plan, explicit confirmation before edits, declined → no claimed change, evidence only → refresh;
     - applied → re-run `evc-tester`, passing result, cycle++, GOTO LOOP;
     - "Fix warnings/suggestions" → implement fixes, scoped `evc-tester`, require a verified passing terminal result, cycle++, GOTO LOOP; stop on failure;
     - reuse a supplied base throughout the cycle;
     - the completion gate is "before running risk assessment, displaying findings, or asking for approval".
   - **x-no-test.md:**
     - assess-only after review;
     - "Fix critical + approve" → reassess, no tests;
     - single-pass mitigation, no tests or delegated verification, refresh the card after edits, one final Approve/Abort, no loop;
     - "Skipped tests normally mean weak Verification (⚠️)".
   - **x-auto.md:**
     - the Merge Risk Gate block (Low/Medium auto-proceed);
     - High → ⏸ prompt with Mitigate once per phase / Proceed anyway (recorded override) / Abort;
     - mitigation edits → re-run `evc-tester`, invalidate the review approval, back to the reviewer loop;
     - "Fix remaining issues manually" → re-run `evc-tester`, restart the cycle counter, GOTO LOOP;
     - "Approve with noted issues" → Merge Risk Gate; review approval never overrides High risk;
     - scope error or missing verdict → valid base or abort; keep the supplied base;
     - still High after mitigation → only "Proceed to commit anyway" (recorded override) / "Abort workflow";
     - no answer → stop;
     - the status-line examples with "Merge risk";
     - the Step 4 validation sentence;
     - the Step 5 precondition mentions the merge-risk gate.
   - **x-parallel.md:** the same 7-step Step 4 structure as code.md (assess, display, cycle cap, decision with Mitigate, mitigation, tester + cycle++).
   - **cook.md:** the `/evc-cmd-review-x-risk` bullet is present.
4. **Hunk map (required):** in `reports/phase-03-replay.md`, map every `+` hunk of `git show c74b053f -- <file>` (5 files) to its line in the result, or mark it intentionally reworded via the wording table. An unmapped hunk fails the task. The checklist above is a reading aid; the hunk map is the gate.

## Task: restore-docs-seeker
Files: `$C/skills/docs-seeker/SKILL.md`, `workflows/library-search.md`, `workflows/topic-search.md`.
`git checkout $B -- <3>`, then re-apply the web-fetch fallback commit's diff for these 3 files (the phase-01 commit sha, `git show <sha> -- <3> | git apply --3way`). Resolve by keeping the "URL fetching / no direct fetch tool?" additions and dropping any Orca line.
Check: `tests/adapters/canonical-url-fetch-guidance.test.mjs` passes (run in phase 05; spot check now with `node --test` after `npm run build` if quick).

## Task: reword-merge-risk-files
Edit 3 lines only:
- `$C/commands/evc-cmd-review-x-risk.md` L8 → "Run the assessment inline as the main agent, without delegation. This is a decision brief, not the independent code review or approval gate."
- L38: replace the preflight/dispatch/blocker sentences with "If approved verification uses `evc-tester` or `/evc-cmd-test-x-ui`, delegate and wait for its terminal result. A missing or failed result means verification did not run: report it and do not continue as though it passed."
- `$C/commands/evc-cmd-git-x-pr.md` L41: replace "propagate orchestration blockers unchanged" with "stop and report if the assessment cannot complete".
- Keep `skills/merge-risk/SKILL.md` L33 (plan preflight contract).

## Success criteria (phase gate)
- `git grep -il orca -- $C` = the 6 baseline files from `reports/baseline.md` plus `scripts/orchestration-mode.cjs` (7 total).
- `git grep -n -i -E 'orchestration (preflight|protocol|blocker)|active installed|orca worker|native mode only|terminal barrier' -- $C` → no lines outside the baseline equivalents (diff this grep against the same grep at `$B`; zero new lines).
- `git grep -n -i preflight -- $C` minus the baseline locations = only `skills/merge-risk/SKILL.md:33` and any baseline-equivalent lines in replayed files.
- `git diff --quiet $B -- $C/workflows/orchestration-protocol.md $C/AGENTS.md` exits 0. `grep -c 'Subagent Completion Contract' $C/AGENTS.md` ≥ 1.
- `git diff --quiet HEAD -- $C/scripts/orchestration-mode.cjs` (selector untouched in this phase).
- `git grep -l orchestration-mode -- $C ':!$C/scripts/orchestration-mode.cjs'` → nothing (no workflow text points at the selector).
- Bucket B checklist ticked per file, with notes in `reports/phase-03-replay.md`.
- `git diff HEAD --stat -- $C` touches only the files listed in this phase.

## Risks
- Hand-merge drops a merge-risk branch → the per-file checklist plus phase 05 review.
- Hidden non-Orca hunks in bucket A → the pre-checkout hunk review.
- Rollback: `git checkout HEAD -- .evcrate/source/.claude` restores the phase start.

```evcrate-tasks
[
  {
    "id": "restore-agents",
    "title": "Restore 15 agent bodies from baseline keeping current frontmatter",
    "blocked_by": ["author-kit-readme"],
    "allowed_files": [".evcrate/source/.claude/agents"],
    "constraints": ["Do not touch evc-fullstack-developer.md or evc-tester.md.", "Frontmatter must equal HEAD; body must equal 3614318cf~1."],
    "acceptance": ["15 agents have HEAD frontmatter and baseline body; no Orca worker wording remains."],
    "verification": ["For each file: git diff 3614318cf~1 shows frontmatter-only changes and git diff HEAD shows body-only changes.", "git grep -n -i -E 'orca|native mode only' -- .evcrate/source/.claude/agents returns nothing."]
  },
  {
    "id": "restore-commands-skills-workflows",
    "title": "Restore bucket A commands, skills, workflows, AGENTS.md and hook; keep selector",
    "blocked_by": ["restore-agents"],
    "allowed_files": [
      ".evcrate/source/.claude/AGENTS.md",
      ".evcrate/source/.claude/hooks/dev-rules-reminder.cjs",
      ".evcrate/source/.claude/workflows/orchestration-protocol.md",
      ".evcrate/source/.claude/workflows/primary-workflow.md",
      ".evcrate/source/.claude/commands/evc-cmd-ask.md",
      ".evcrate/source/.claude/commands/evc-cmd-bootstrap.md",
      ".evcrate/source/.claude/commands/evc-cmd-bootstrap-x-auto.md",
      ".evcrate/source/.claude/commands/evc-cmd-bootstrap-x-auto-x-fast.md",
      ".evcrate/source/.claude/commands/evc-cmd-bootstrap-x-auto-x-parallel.md",
      ".evcrate/source/.claude/commands/evc-cmd-cook-x-auto.md",
      ".evcrate/source/.claude/commands/evc-cmd-cook-x-auto-x-fast.md",
      ".evcrate/source/.claude/commands/evc-cmd-cook-x-auto-x-parallel.md",
      ".evcrate/source/.claude/commands/evc-cmd-docs-x-init.md",
      ".evcrate/source/.claude/commands/evc-cmd-docs-x-update.md",
      ".evcrate/source/.claude/commands/evc-cmd-fix-x-ci.md",
      ".evcrate/source/.claude/commands/evc-cmd-fix-x-fast.md",
      ".evcrate/source/.claude/commands/evc-cmd-fix-x-hard.md",
      ".evcrate/source/.claude/commands/evc-cmd-fix-x-logs.md",
      ".evcrate/source/.claude/commands/evc-cmd-fix-x-parallel.md",
      ".evcrate/source/.claude/commands/evc-cmd-fix-x-test.md",
      ".evcrate/source/.claude/commands/evc-cmd-fix-x-ui.md",
      ".evcrate/source/.claude/commands/evc-cmd-journal.md",
      ".evcrate/source/.claude/commands/evc-cmd-plan.md",
      ".evcrate/source/.claude/commands/evc-cmd-plan-x-archive.md",
      ".evcrate/source/.claude/commands/evc-cmd-plan-x-parallel.md",
      ".evcrate/source/.claude/commands/evc-cmd-review-x-codebase.md",
      ".evcrate/source/.claude/commands/evc-cmd-review-x-codebase-x-parallel.md",
      ".evcrate/source/.claude/commands/evc-cmd-scout.md",
      ".evcrate/source/.claude/commands/evc-cmd-scout-x-ext.md",
      ".evcrate/source/.claude/commands/evc-cmd-skill-x-add.md",
      ".evcrate/source/.claude/commands/evc-cmd-skill-x-create.md",
      ".evcrate/source/.claude/commands/evc-cmd-skill-x-fix-logs.md",
      ".evcrate/source/.claude/commands/evc-cmd-take.md",
      ".evcrate/source/.claude/commands/evc-cmd-use-mcp.md",
      ".evcrate/source/.claude/skills/ai-multimodal/SKILL.md",
      ".evcrate/source/.claude/skills/code-review/SKILL.md",
      ".evcrate/source/.claude/skills/code-review/references/requesting-code-review.md",
      ".evcrate/source/.claude/skills/mcp-management/SKILL.md",
      ".evcrate/source/.claude/skills/mcp-management/references/gemini-cli-integration.md",
      ".evcrate/source/.claude/skills/research/SKILL.md",
      ".evcrate/source/.claude/skills/test/SKILL.md",
      "plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/phase-03-replay.md"
    ],
    "constraints": ["Pre-check each file's Orca hunks; keep and record any non-Orca hunk.", "No edits to bucket B, C or D files in this task.", "Do not modify or delete .evcrate/source/.claude/scripts/orchestration-mode.cjs."],
    "acceptance": ["Listed files equal 3614318cf~1 except recorded non-Orca hunks; selector unchanged; orchestration-protocol.md and AGENTS.md equal baseline."],
    "verification": ["git diff --quiet 3614318cf~1 -- each restored file (or recorded exception; the hook differs by exactly the kept payload-guard line).", "git diff --quiet HEAD -- .evcrate/source/.claude/scripts/orchestration-mode.cjs."]
  },
  {
    "id": "replay-merge-risk",
    "title": "Rebuild code/cook commands as baseline plus merge-risk flow in native wording",
    "blocked_by": ["restore-commands-skills-workflows"],
    "allowed_files": [
      ".evcrate/source/.claude/commands/evc-cmd-code.md",
      ".evcrate/source/.claude/commands/evc-cmd-code-x-auto.md",
      ".evcrate/source/.claude/commands/evc-cmd-code-x-no-test.md",
      ".evcrate/source/.claude/commands/evc-cmd-code-x-parallel.md",
      ".evcrate/source/.claude/commands/evc-cmd-cook.md",
      "plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/phase-03-replay.md"
    ],
    "constraints": ["Apply the wording table exactly; do not invent new workflow steps.", "Every merge-risk behavior in the checklist must remain."],
    "acceptance": ["Per-file behavior checklist fully ticked and every c74b053f + hunk mapped in reports/phase-03-replay.md.", "No Orca wording (preflight-as-dispatch, terminal barrier, orchestration blockers) in the 5 files."],
    "verification": ["Side-by-side compare with git show c74b053f:<file> for each checklist item.", "git grep -n -i -E 'orchestration|run preflight and' on the 5 files returns only baseline-equivalent lines."]
  },
  {
    "id": "restore-docs-seeker",
    "title": "Restore docs-seeker to baseline plus web-fetch fallback edits",
    "blocked_by": ["replay-merge-risk"],
    "allowed_files": [".evcrate/source/.claude/skills/docs-seeker/SKILL.md", ".evcrate/source/.claude/skills/docs-seeker/workflows/library-search.md", ".evcrate/source/.claude/skills/docs-seeker/workflows/topic-search.md"],
    "constraints": ["Keep every URL-fetching fallback addition from the phase-01 commit."],
    "acceptance": ["Files equal baseline plus the fallback additions; no Orca line."],
    "verification": ["git diff 3614318cf~1 on the 3 files shows only fallback additions.", "tests/adapters/canonical-url-fetch-guidance.test.mjs passes in phase 05."]
  },
  {
    "id": "reword-merge-risk-files",
    "title": "Reword three Orca-wording lines in review-x-risk and git-x-pr",
    "blocked_by": ["restore-docs-seeker"],
    "allowed_files": [".evcrate/source/.claude/commands/evc-cmd-review-x-risk.md", ".evcrate/source/.claude/commands/evc-cmd-git-x-pr.md"],
    "constraints": ["Change only review-x-risk lines 8 and 38 and git-x-pr line 41; keep merge-risk SKILL.md untouched."],
    "acceptance": ["Three lines in native wording; behavior (approval before mitigation, verification required, remote-range assessment) unchanged."],
    "verification": ["git diff HEAD on the 2 files shows exactly 3 changed lines.", "Phase success-criteria greps pass for the whole canonical tree."]
  }
]
```

- [x] <!-- evcrate-task:restore-agents --> Restore agents (keep descriptions)
- [x] <!-- evcrate-task:restore-commands-skills-workflows --> Restore bucket A (selector kept)
- [x] <!-- evcrate-task:replay-merge-risk --> Replay merge-risk in native wording
- [x] <!-- evcrate-task:restore-docs-seeker --> Restore docs-seeker + fallback edits
- [x] <!-- evcrate-task:reword-merge-risk-files --> Reword 3 Orca lines

## Next
Phase 04.
