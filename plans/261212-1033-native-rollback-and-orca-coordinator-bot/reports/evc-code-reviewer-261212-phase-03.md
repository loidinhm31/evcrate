# Code Review Report: Phase 03 (Canonical rollback + merge-risk replay)

- **Date:** 2026-12-12
- **Branch / HEAD:** `feat/native-workflows-coordinator-bot` @ `cf224b68` (baseline `B=3614318cf~1` = `544f061b`, merge-risk `c74b053f`, URL-fetch `c5ca330e`)
- **Scope:** Uncommitted `git diff HEAD -- .evcrate/source/.claude` (62 files; `+127 / -204`) plus `reports/phase-03-replay.md`, untouched `scripts/orchestration-mode.cjs`, and `skills/merge-risk/SKILL.md`. Read-only review.
- **Score:** **9.0/10**
- **Counts:** Critical: **0** | Warnings: **2** | Suggestions: **3**

## Overall Assessment

Phase 03 execution is clean and faithful to `phase-03-canonical-rollback.md`. All 62 modified files sit strictly inside Phase 03 allowed paths (`0` tracked changes outside `.evcrate/source/.claude`; `0` file-mode changes). Every Bucket A file matches baseline `B` except the intended hook payload guard in `dev-rules-reminder.cjs`; all 17 agents keep `HEAD` frontmatter and `B` body (`evc-fullstack-developer.md` and `evc-tester.md` untouched); all 3 `docs-seeker` files equal `B` + exact `c5ca330e` hunks; `scripts/orchestration-mode.cjs` is untouched and unreferenced by canonical workflows; all 80 non-blank `+` lines of `c74b053f` survive in the 5 Bucket B commands (65 verbatim, 14 reworded per wording table, 1 manual merge at `evc-cmd-code.md:99`); all 3 Bucket D lines match spec verbatim. No leftover Orca delegation wording, dead command/agent refs, or dropped non-Orca hunks found. Two low-impact warnings remain: 3 omitted duplicate-line entries in the replay report hunk table and a minor merged-text tension in `evc-cmd-code.md:40`.

## Critical Issues (0)

None.

## Warnings (2)

### W1. Hunk map table omits 3 verbatim ELSE-branch `Mitigate risks` lines
- **Location:** `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/phase-03-replay.md:38,40,42`
- **Detail:** Report L29 claims `65 verbatim` lines (matching actual files: `20+13+18+13+1=65`), but the table lists only `62` (`20+12+17+12+1`). Three second occurrences of identical line `- "Mitigate risks" → follow step 5/6` are present in the canonical commands yet omitted from the table cells:
  - `evc-cmd-code-x-no-test.md:116` (table lists `L111` only)
  - `evc-cmd-code-x-parallel.md:79` (table lists `L74` only)
  - `evc-cmd-code.md:141` (table lists `L135` only)
- **Impact:** Zero runtime impact (canonical files contain all 80 lines), but Phase 03 designates the hunk map as the replay audit gate; table sum (`62`) disagrees with summary (`65`).
- **Confidence:** High (verified programmatically against `git show c74b053f`).
- **Fix:** Append `L116` to L38, `L79` to L40, and `L141` to L42 in `reports/phase-03-replay.md`.

### W2. Merged wait-loop text omits mitigation edits as a cycle-increment trigger
- **Location:** `.evcrate/source/.claude/commands/evc-cmd-code.md:40` (vs `:144-146`)
- **Detail:** Restoring baseline `B` re-introduced `Wait-loop protocol` at L40: `"the cycle counter advances only after a terminal review result and a user fix decision."` Replayed Step 4 substep 6 at L146 also advances `cycle++` on applied mitigation edits (`"If applied, re-run evc-tester subagent (scoped), require a passing terminal result, then cycle++ and GOTO LOOP"`), while L147 excludes evidence-only refreshes.
- **Impact:** Minor behavioral contradiction unique to the `B` + `c74b053f` merge; strict reading of L40 conflicts with L146 on whether mitigation edits count toward the 3-cycle cap.
- **Confidence:** High (verified against both `B` and `c74b053f`).
- **Fix:** Update `.evcrate/source/.claude/commands/evc-cmd-code.md:40` from `"a user fix decision"` to `"a user fix or mitigation-edit decision"`.

## Suggestions (3)

### S1. Harmonize `evc-tester` gate wording across fix branches in `evc-cmd-code.md`
- **Location:** `.evcrate/source/.claude/commands/evc-cmd-code.md:133-134` (vs `:140,146`)
- **Detail:** `"Fix critical issues"` and `"Fix all issues"` say `"re-run evc-tester, cycle++, GOTO LOOP"`, omitting `"require a passing terminal result ... Stop on failed or incomplete verification"` present on `"Fix warnings/suggestions"` (L140), `"Mitigate risks"` (L146), and `evc-cmd-code-x-parallel.md:88-89` (shared step 7). Pre-existing from `B`/`c74b053f`; L38 blocking rule still applies.
- **Impact:** Minor DRY/clarity asymmetry; critical-fix branch reads less explicit than warning-fix branch.
- **Confidence:** High.
- **Fix:** Route all fix/mitigation branches through one shared verification substep (as in `evc-cmd-code-x-parallel.md:88-89`) or mirror L140 wording on L133-134.

### S2. Clarify "failed result" vs "failed test" in `evc-cmd-review-x-risk.md`
- **Location:** `.evcrate/source/.claude/commands/evc-cmd-review-x-risk.md:38`
- **Detail:** Text matches Phase 03 spec L92 verbatim: `"A missing or failed result means verification did not run: report it and do not continue as though it passed."` Semantically, a completed `evc-tester` run returning test failures means verification *ran* and failed, whereas a failed/aborted delegation call means it did not run.
- **Impact:** Very low; behavior remains fail-closed either way (never treats failure as pass).
- **Confidence:** Medium.
- **Fix:** Optional post-Phase-03 polish: `"A missing, aborted, or failing result cannot satisfy verification: report it and do not continue as though it passed."`

### S3. Pre-existing baseline inconsistencies noted (out of Phase 03 scope)
- **Location:** `.evcrate/source/.claude/commands/evc-cmd-code.md:46,55`; `.evcrate/source/.claude/commands/evc-cmd-code-x-no-test.md:42,51,149`; `.evcrate/source/.claude/commands/evc-cmd-code-x-auto.md:195`
- **Detail:** `code.md` and `code-x-no-test.md` refer to `"steps 1-6"` despite having Steps 0-5 and Steps 0-4; `code-x-no-test.md:149` lists `"+ Tests passed"` in auto-commit preconditions; `code-x-auto.md:195` Step 4 example omits `- Merge risk ...` shown at L144-147. All identical in `B`/`c74b053f`.
- **Impact:** None on Phase 03 rollback; documented to prevent misattribution.
- **Confidence:** High.
- **Fix:** Leave untouched in Phase 03; clean up in a separate workflow-hygiene commit if desired.

## Behavioral, Security, Architecture & Quality Checks

- **Behavioral flow (Bucket B + D):**
  - Loop / GOTO targets: `code.md` (`LOOP`, `step 6`, `Step 5`), `code-x-auto.md` (`LOOP`, `Merge Risk Gate`, `Step 5`), `code-x-no-test.md` (`step 5`, `Step 4`, `Do not loop`), `code-x-parallel.md` (`LOOP`, `step 6`, `step 7`, `Step 5`) all resolve cleanly.
  - Cycle caps & approval invalidation: `code.md` and `code-x-parallel.md` enforce `cycle >= 3` → final Approve/Abort only; `code-x-auto.md` enforces auto-fix `cycle < 3`, once-per-phase mitigation, invalidation of prior review approval on file edits without resetting `cycle`, and Proceed/Abort-only if still High; `code-x-no-test.md` enforces single-pass mitigation with no tests/delegated verification and weak-Verification note.
  - Base reuse & scope error handling: All 4 code commands reject directories/raw args for `<plan-path>`, forbid fabricated cards on scope error, and preserve supplied base refs across cycles/mitigation. `evc-cmd-git-x-pr.md:41` preserves remote-only range and fail-closed stop.
  - Command/agent/workflow refs: All referenced `/evc-cmd-*`, `evc-*`, and workflow files across the 62 modified files exist (pre-existing `docs/evc-cmd-code-standards.md` string in bootstrap/docs commands verified present in `B`).
- **Security & hook hardening:**
  - `dev-rules-reminder.cjs`: `node --check` exit 0; keeps payload guard `if (!payload || typeof payload !== 'object' || Array.isArray(payload)) process.exit(0);` and removes Orca reminder line. Tested across 13 stdin cases with throwaway `HOME`: empty, whitespace, `null`, `[]`, `42`, `"hello"`, `true`, `{broken`, `{}`, non-string/null/missing/recent `transcript_path` — all exit 0 non-blocking; non-plain-object JSON exits 0 with 0 bytes stdout/stderr; malformed JSON logs error to stderr and exits 0; `{}` emits 2822 bytes; recently injected transcript suppresses output (0 bytes).
  - `scripts/orchestration-mode.cjs`: `node --check` exit 0; untouched vs HEAD; zero references from canonical workflows/agents/commands/skills.
  - Merge-risk safety rails (`evc-cmd-review-x-risk.md`, `evc-cmd-git-x-pr.md`): literal-arg quoting, symlink/containment checks, remote-only isolation, and explicit confirmation before edits remain intact.
- **No lost non-Orca content:** Inspected all 8 commits in `B..HEAD` touching `.evcrate/source/.claude`. Post-Orca commits (`b6f1bb92d`, `970d50993`, `c74b053f8`, `a1d86e369`, `c5ca330e8`) preserved completely; Orca-range non-Orca hunks (agent shortened `description:` frontmatter, hook payload guard, `orchestration-mode.cjs`) preserved completely.
- **YAGNI / KISS / DRY:** Restoring baseline native text removes redundant Orca delegation boilerplate from 60+ canonical files while centralizing Orca coordination in `bots/orca/coordinator/` (already committed).

## Reviewed Files

- **Canonical uncommitted changes (62 files under `.evcrate/source/.claude/`):**
  - Core & workflows (3): `AGENTS.md`, `workflows/orchestration-protocol.md`, `workflows/primary-workflow.md`
  - Hook (1): `hooks/dev-rules-reminder.cjs`
  - Agents (11 modified + 6 verified untouched = 17 checked): `evc-brainstormer.md`, `evc-code-reviewer.md`, `evc-debugger.md`, `evc-docs-manager.md`, `evc-git-manager.md`, `evc-mcp-manager.md`, `evc-planner.md`, `evc-project-manager.md`, `evc-scout-external.md`, `evc-scout.md`, `evc-ui-ux-designer.md` (+ untouched `evc-copywriter.md`, `evc-database-admin.md`, `evc-fullstack-developer.md`, `evc-journal-writer.md`, `evc-researcher.md`, `evc-tester.md`)
  - Bucket A commands (30): `evc-cmd-ask.md`, `evc-cmd-bootstrap.md`, `evc-cmd-bootstrap-x-auto.md`, `evc-cmd-bootstrap-x-auto-x-fast.md`, `evc-cmd-bootstrap-x-auto-x-parallel.md`, `evc-cmd-cook-x-auto.md`, `evc-cmd-cook-x-auto-x-fast.md`, `evc-cmd-cook-x-auto-x-parallel.md`, `evc-cmd-docs-x-init.md`, `evc-cmd-docs-x-update.md`, `evc-cmd-fix-x-ci.md`, `evc-cmd-fix-x-fast.md`, `evc-cmd-fix-x-hard.md`, `evc-cmd-fix-x-logs.md`, `evc-cmd-fix-x-parallel.md`, `evc-cmd-fix-x-test.md`, `evc-cmd-fix-x-ui.md`, `evc-cmd-journal.md`, `evc-cmd-plan.md`, `evc-cmd-plan-x-archive.md`, `evc-cmd-plan-x-parallel.md`, `evc-cmd-review-x-codebase.md`, `evc-cmd-review-x-codebase-x-parallel.md`, `evc-cmd-scout.md`, `evc-cmd-scout-x-ext.md`, `evc-cmd-skill-x-add.md`, `evc-cmd-skill-x-create.md`, `evc-cmd-skill-x-fix-logs.md`, `evc-cmd-take.md`, `evc-cmd-use-mcp.md`
  - Bucket B replayed commands (5): `evc-cmd-code.md`, `evc-cmd-code-x-auto.md`, `evc-cmd-code-x-no-test.md`, `evc-cmd-code-x-parallel.md`, `evc-cmd-cook.md`
  - Bucket D reworded commands (2): `evc-cmd-review-x-risk.md`, `evc-cmd-git-x-pr.md`
  - Bucket A skills (7): `ai-multimodal/SKILL.md`, `code-review/SKILL.md`, `code-review/references/requesting-code-review.md`, `mcp-management/SKILL.md`, `mcp-management/references/gemini-cli-integration.md`, `research/SKILL.md`, `test/SKILL.md`
  - Bucket C docs-seeker skills (3): `docs-seeker/SKILL.md`, `docs-seeker/workflows/library-search.md`, `docs-seeker/workflows/topic-search.md`
- **Verified untouched / context files:** `.evcrate/source/.claude/scripts/orchestration-mode.cjs`, `.evcrate/source/.claude/skills/merge-risk/SKILL.md`, `.evcrate/source/.claude/scripts/{commands_data.yaml,skills_data.yaml,ev-help.py}`, `plans/261212-1033-native-rollback-and-orca-coordinator-bot/{plan.md,phase-03-canonical-rollback.md,reports/baseline.md,reports/phase-03-replay.md,reports/evc-tester-261212-phase-03.md,reports/evc-tester-261212-phase-03-retest.md}`.

## Validation Commands & Results

All commands run read-only in workspace (hook runtime tests isolated with `HOME=$(mktemp -d)`). No builds, distributions, or workspace test suites executed (per constraint).

| Check | Command (abridged) | Result |
|---|---|---|
| Scope & allowed set | `git status --porcelain --untracked-files=no` + Python compare vs `phase-03` `evcrate-tasks` `allowed_files` | PASS — 62 files in `C`, 0 outside allowed set, 0 tracked outside `C` |
| File mode check | `git diff --summary HEAD -- $C` & `git diff --summary $B -- $C` | PASS — 0 mode changes |
| Orca file list (S1) | `git grep -il orca -- $C` vs `B + selector` | PASS — exact 7 files (6 baseline + `scripts/orchestration-mode.cjs`) |
| Orca phrase gate (S2) | `git grep -n -i -E 'orchestration (preflight\|protocol\|blocker)\|active installed\|orca worker\|native mode only\|terminal barrier'` vs `B` | PASS — 0 diff lines |
| Preflight gate (S3) | `git grep -n -i preflight` vs `B` | PASS — only `skills/merge-risk/SKILL.md:33` added |
| Selector refs (S4) | `git grep -n orchestration-mode -- $C ':!.../orchestration-mode.cjs'` | PASS — 0 hits |
| Broader wording sweep | Diff WT vs `B` across `selected backend`, `active installed`, `native mode`, `terminal barrier`, `orchestration blocker`, `orca worker`, `delegation preflight`, `workspace mode`, `orchestration.json` | PASS — only `scripts/orchestration-mode.cjs:12` |
| AGENTS / workflows / selector | `git diff --quiet $B -- AGENTS.md orchestration-protocol.md primary-workflow.md`; `grep -c 'Subagent Completion Contract' AGENTS.md`; `git diff --quiet HEAD -- scripts/orchestration-mode.cjs` | PASS — exit 0; count `1`; selector untouched |
| 17 agents byte audit | Python split frontmatter vs `HEAD`, body vs `B` | PASS — 17/17 `fm==HEAD`, 17/17 `body==B`; `fullstack`/`tester` untouched |
| 41 Bucket A files vs `B` | Loop `git diff --quiet $B` + full hunk inspection vs `HEAD` | PASS — 40 exact `B` + hook differs by 1 payload-guard line only; 0 non-Orca hunks dropped |
| Bucket B hunk audit | Python map 80 non-blank `+` lines of `git show c74b053f` vs WT + verify `reports/phase-03-replay.md` lines | WARN (W1) — 65 verbatim + 15 reworded/manual all verified in files (`0` missing); 3 duplicate-line refs missing from report table |
| Bucket C docs-seeker | `diff -u` of `git show c5ca330e` vs `git diff $B -- $C/skills/docs-seeker` | PASS — exact match |
| Bucket D 3-line check | `git diff HEAD -- evc-cmd-review-x-risk.md evc-cmd-git-x-pr.md` | PASS — exact 3 lines matching Phase 03 spec |
| Cross-ref existence | Python scan of `/evc-cmd-*`, `evc-*`, `workflows/*.md` across 62 changed files | PASS — 0 new dead refs |
| Script syntax + hook stdin | `node --check` on hook & selector; 13 stdin cases with throwaway `HOME` | PASS — exit 0 on all cases; guard blocks non-plain-object JSON cleanly |

## Unresolved Questions

1. Should W1 (`reports/phase-03-replay.md` 3 omitted ELSE-branch line numbers) and W2 (`evc-cmd-code.md:40` wait-loop wording) be patched before committing Phase 03, or should W2 be deferred to preserve baseline-`B` parity outside Step 4?
2. Confirm `phase-05-regenerate-verify-publish.md` will be updated to run per-target manifest rebuilds (closing the stale per-target manifest issue identified in tester retest §3) and a quiet-host rerun of `tests/distribution/validation-and-rollout.test.mjs` (clearing I-1).
