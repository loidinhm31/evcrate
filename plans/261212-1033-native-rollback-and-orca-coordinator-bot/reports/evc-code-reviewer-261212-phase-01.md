# Code Review: Phase 01 — Prerequisites + baseline capture

**Score:** 8/10  
**Coverage:** Complete (all 5 scoped targets inspected, baseline commands re-run, Phase 04 Pi fix verified, fresh build/typecheck/test checks executed).  
**Verdict:** Acceptable to proceed to Phase 02 after noting the 3 warnings below (no blocking defects).

---

## Scope & Reviewed Files

- **Branch / Base / HEAD:** `feat/native-workflows-coordinator-bot`, base `abe101ed`, HEAD `9a514484`.
- **Commit `c5ca330e`** (`fix(commands): host-neutral URL-fetch guidance`, 67 files):
  - Canonical (7): `.evcrate/source/.claude/commands/evc-cmd-content-x-cro.md`, `.evcrate/source/.claude/commands/evc-cmd-plan-x-cro.md`, `.evcrate/source/.claude/skills/docs-seeker/SKILL.md`, `.evcrate/source/.claude/skills/docs-seeker/workflows/library-search.md`, `.evcrate/source/.claude/skills/docs-seeker/workflows/topic-search.md`, `.evcrate/source/.claude/skills/mcp-builder/SKILL.md`, `.evcrate/source/.claude/skills/mcp-builder/reference/python_mcp_server.md`.
  - Test (1): `tests/adapters/canonical-url-fetch-guidance.test.mjs`.
  - Changelog (1): `docs/project-changelog.md`.
  - Generated projections & manifests (58): 7 target trees under `.evcrate/source/`, `.evcrate/build-manifest*.json` (8), `.evcrate/registry.json`.
- **Commit `9a514484`** (`chore(orchestration): update workspace worker routes`, 3 files):
  - `.evcrate/orchestration.json`, `.evcrate/orchestration.example.json`, `.gitignore`.
- **Plan & baseline artifacts:**
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-01-prerequisites-and-baseline.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-03-canonical-rollback.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-04-code-tests-config-docs.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-05-regenerate-verify-publish.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-06-install-and-smoke.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/baseline.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-01.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-01-retest.md`
  - `plans/261128-2304-orca-delegation-backend/plan.md`
- **Cross-checked code:**
  - `.evcrate/source/.claude/scripts/orchestration-mode.cjs`
  - `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js`
  - `.evcrate/targets/pi/files/agent/extensions/evcrate/hooks.js`
  - `.evcrate/targets/pi/tests/hooks.test.mjs`
  - `scripts/release/run-release-candidate.cjs`, `scripts/prepare-release-assets.cjs`, `package.json`
- **Updated plans:** None (read-only review).

---

## Overall Assessment

Phase 01 deliverables are clean, minimal, and architecturally sound:
- `c5ca330e` removes leaked `web_fetch` tool names, adds concise host-neutral fallback guidance, regenerates all 7 projections/manifests deterministically (`distribute:check` ok), and adds a well-structured symlink-safe regression guard with anti-staleness allowlist checks (`tests/adapters/canonical-url-fetch-guidance.test.mjs`). Its 3 `docs-seeker` hunks are non-overlapping with the Orca hunks, so Phase 03 `restore-docs-seeker` 3-way apply is clean.
- `9a514484` updates workspace/example worker routes cleanly (all roles match canonical agents and pass strict selector schema validation; all Phase 04/06 smoke role assumptions hold) and un-ignores `plans/` as authorized.
- `plans/261128-2304-orca-delegation-backend/plan.md` has `status: superseded` (L4) and the single superseded-by line (L14); no PII.
- **Pi `hooks.test.mjs` Phase 04 check — CONFIRMED:** Failure at `.evcrate/targets/pi/tests/hooks.test.mjs:79` (and L85) is caused solely by `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js:107` appending `"\n\nActive installed EVCrate resource root: " + JSON.stringify(root)` (the only diff vs `3614318cf~1`, consumed by `hooks.js:26-28`). Phase 04 `remove-adapter-orca-text` (`phase-04-code-tests-config-docs.md:17,32,91`) restores `paths.js` to `$B`, which will fix `hooks.test.mjs` completely.
- **Baseline reliability:** Exact matches on canonical `orca` at `B` (6), canonical `orca` at HEAD (32), projection `orca` at `B` (40), projected selector copies (7), SHAs, and Node/npm versions. Two baseline caveats noted in Warnings 1 and 3.

---

## Critical Issues

None (0).

---

## Warnings

1. **HOME published selector baseline & Phase 05 gate omit 7th target (`~/.evcrate-vscode`)**
   - **Evidence:** `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/baseline.md:103-112` (lists 6 HOME copies), `phase-01-prerequisites-and-baseline.md:32`, `phase-05-regenerate-verify-publish.md:31` (`find ~/.claude ~/.codex ~/.omp ~/.pi ~/.agents ~/.gemini ~/.copilot -name orchestration-mode.cjs`). Live check confirms `~/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs` exists on disk (7th target, matching `reports/baseline.md:76`).
   - **Impact:** Phase 05's symmetric set check won't error, but silently leaves VS Code Local's published HOME selector unverified after republish despite Phase 04 explicitly keeping `src/adapters/vscode/hooks.ts` for selector projection.
   - **Fix:** Add `~/.evcrate-vscode` to the HOME `find` command in `reports/baseline.md` and Phase 05 so all 7 published selector copies are checked.

2. **Dropping `plans/**/*` from `.gitignore` exposes 25 untracked plan/report entries to release clean-tree gates and accidental staging**
   - **Evidence:** `.gitignore:60-66` (commit `9a514484`); `scripts/release/run-release-candidate.cjs:580-586` (fails closed when `git status --porcelain` is non-empty); `scripts/prepare-release-assets.cjs:70-80` (warns on dirty files). `git status --porcelain` now reports 25 untracked `plans/` entries.
   - **Impact:** (a) Local `npm run release:candidate` runs will fail closed unless untracked `plans/` entries are removed/committed or run in a clean worktree (clean CI checkouts unaffected). (b) Any `git add -A` or `git add plans/` in Phases 02–06 risks committing historical untracked plans/reports (potentially containing local machine paths or personal context).
   - **Fix:** Keep explicit-path staging mandatory across all phases (as Phase 06 notes); never run `git add -A`. Keep local release-candidate checks in clean checkouts.

3. **Six `preflight` baseline lines in `reports/baseline.md` are truncated mid-line; tester report overstated line equality**
   - **Evidence:** `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/baseline.md:84,85,88,93,97,98` truncate output at ~100 columns (`risk areas, a`, `to crea`, `an implementation pl`, `to creat`, `sour`, `audio, `). Meanwhile `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-01.md:22` reports `PASS (no differing lines)`.
   - **Impact:** File paths and line numbers are intact, so Phase 03 manual or `file:line` checks still work; however, raw `diff`/`comm` line comparison against `git grep -n -i preflight` will produce 6 false mismatches.
   - **Fix:** Re-capture lines 84–100 untruncated, or explicitly diff `file:line` keys only in Phase 03.

---

## Suggestions

1. **Record retained Orca Run/Task IDs in `reports/baseline.md`**
   - **Evidence:** `phase-01-prerequisites-and-baseline.md:22` asks to record checked IDs and excluded coordinating Run ID; `reports/baseline.md:8-9` records only released `ctx_499ae3780bd1 / task_a2b1e329cf17` and summarizes retained rows as "all `succeeded`". Listing checked IDs improves auditability.
2. **Minor Pi readability phrasing after `WebFetch` → `web research` rewrite**
   - **Evidence:** `.evcrate/source/.pi/agent/skills/docs-seeker/SKILL.md:17`, `.evcrate/source/.pi/agent/skills/mcp-builder/SKILL.md:58` (`**URL fetching:** web research below means the host's direct URL-fetch tool.`), `.evcrate/source/.pi/agent/evcrate/commands/evc-cmd-content-x-cro.md:41` (`fetch it with web research when available`). Clear and safe, just slightly awkward phrasing in Pi; optional polish later.
3. **Minor arithmetic wording slip in tester report**
   - **Evidence:** `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-01.md:90` says `863 tests, 860 pass, 1 fail, 2 skip` then refers to `2 unrun tests` in `test:integration`. Since `860 + 1 + 2 = 863` and `test:integration` ran `53` (`51 pass, 1 fail, 1 skip`), 0 tests were unrun in `test:integration`. Harmless; retest report (`evc-tester-261212-phase-01-retest.md:31`) is accurate (`53 tests, 52 pass, 0 fail, 1 skipped`).
4. **Harden frontmatter EOF match in `tests/adapters/canonical-url-fetch-guidance.test.mjs:53`**
   - **Evidence:** `tests/adapters/canonical-url-fetch-guidance.test.mjs:53` uses `/^---\r?\n[\s\S]*?\r?\n---\r?\n/u`. Using `(?:\r?\n|$)` handles hypothetical bodyless agent files without trailing newline. Also `.gitignore` retains pre-existing `100755` file mode (not introduced by `9a514484`; optional cleanup to `0644`).

---

## Validation Commands & Results

All commands run natively in `~/WS/evcrate` at HEAD `9a514484`. `git status --porcelain` tracked changes: 0 before, 0 after (25 untracked `plans/` entries unchanged).

| # | Command | Exit | Result |
|---|---|---:|---|
| 1 | `npm run build` | 0 | TypeScript build succeeded |
| 2 | `npm run typecheck:omp-runtime` | 0 | OMP runtime typecheck succeeded |
| 3 | `npm run distribute:check` | 0 | `ok` (all 7 projections & manifests match canonical) |
| 4 | `npm run release:check` | 0 | Runtime closure valid |
| 5 | `npm run lint` | 0 | `Linting passed` (echo stub per `docs/code-standards.md:11`) |
| 6 | `node --test tests/adapters/canonical-url-fetch-guidance.test.mjs tests/integration/orchestration-mode.test.mjs tests/adapters/contracts.test.mjs` | 0 | 33/33 pass, 0 fail, 0 skip (17.8s) |
| 7 | `node .evcrate/source/.claude/scripts/orchestration-mode.cjs --root "$PWD" --role <12 roles>` + temp copy of `.evcrate/orchestration.example.json` | 0 | All 11 configured roles + unlisted `evc-copywriter` (default) + example config resolved `ok: true` |
| 8 | `diff -u` on `reports/baseline.md` canonical (6), projection (40), and selector-copy (7) lists + `git grep` counts | 0 | Exact match on all 3 lists; HEAD canonical `orca` = 32; `preflight` count = 17 (6 lines truncated in report); HOME `find` = 6 (`~/.evcrate-vscode` adds 7th) |
| 9 | `node --test .evcrate/targets/pi/tests/hooks.test.mjs` | 1 | 2 tests: 1 pass, 1 fail (L79 exact-match vs `Active installed EVCrate resource root` suffix from `paths.js:107`; confirmed fixed by Phase 04) |
| 10 | PII scan across scoped reports, `261128` plan, configs, and new test | 0 | No personal paths, usernames, or emails found |

---

## Unresolved Questions

1. Should `~/.evcrate-vscode` be added to the HOME published selector `find` command in `reports/baseline.md` and `phase-05-regenerate-verify-publish.md` so all 7 targets are verified on republish?
2. Should the 6 truncated `preflight` lines in `reports/baseline.md:84-98` be re-captured untruncated before Phase 03, or will Phase 03 compare `file:line` tuples only?
3. As noted by `evc-tester`, `plans/261128-2304-orca-delegation-backend/plan.md` is untracked, so "change nothing else" cannot be diff-verified against git history (content inspection shows clean frontmatter/pointer only).
