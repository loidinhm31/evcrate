# Code Review (Cycle 2): Phase 01 — Prerequisites + baseline capture

**Score:** 9/10  
**Coverage:** Complete (W1 and W3 verified against live state; W2 acceptance noted; commits `c5ca330e` and `9a514484`, `reports/baseline.md`, `261128` plan, all 3 tester reports, and Phase 04 Pi fix re-verified; fresh build/typecheck/distribution/closure/focused tests executed).  
**Verdict:** Approved to proceed to Phase 02. Both actionable Cycle 1 warnings (W1, W3) resolved; 0 critical issues, 0 open warnings.

---

## Cycle 1 Warning Verification

| ID | Cycle 1 Finding | Status | Live Verification Evidence |
|---|---|---|---|
| W1 | 7th published HOME selector copy (`~/.evcrate-vscode`) omitted from `baseline.md`, Phase 01, Phase 05 | **Fixed** | `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/baseline.md:104-112`, `phase-01-prerequisites-and-baseline.md:32`, `phase-05-regenerate-verify-publish.md:31` all use identical 8-root `find`. Live `find` returns exact 7 regular non-symlink files, set-equal to `baseline.md:106-112` after `~/` normalization. |
| W2 | Dropping `plans/**/*` from `.gitignore:60-66` exposes untracked `plans/` to local `release:candidate` clean-tree gate and accidental `git add -A` | **Owner-accepted** | `.gitignore` unchanged; 26 untracked `plans/` entries present. Mitigated operationally: stage explicit paths only (enforced in Phase 06), run local release-candidate checks in clean checkouts. Not reopened. |
| W3 | 6 of 17 `preflight` lines truncated mid-line in `reports/baseline.md:84-98` | **Fixed** | `reports/baseline.md:84-100` now has all 17 lines untruncated, byte-identical to `git grep -n -i -E preflight 3614318cf~1 -- .evcrate/source/.claude` (after stripping `3614318cf~1:` prefix). |

---

## Scope & Reviewed Files

- **Branch / Base / HEAD:** `feat/native-workflows-coordinator-bot`, merge-base `abe101ed`, HEAD `9a514484`.
- **Commit `c5ca330e`** (`fix(commands): host-neutral URL-fetch guidance`, 67 files):
  - Canonical (7): `.evcrate/source/.claude/commands/evc-cmd-content-x-cro.md`, `.evcrate/source/.claude/commands/evc-cmd-plan-x-cro.md`, `.evcrate/source/.claude/skills/docs-seeker/SKILL.md`, `.evcrate/source/.claude/skills/docs-seeker/workflows/library-search.md`, `.evcrate/source/.claude/skills/docs-seeker/workflows/topic-search.md`, `.evcrate/source/.claude/skills/mcp-builder/SKILL.md`, `.evcrate/source/.claude/skills/mcp-builder/reference/python_mcp_server.md`.
  - Test (1): `tests/adapters/canonical-url-fetch-guidance.test.mjs`.
  - Changelog (1): `docs/project-changelog.md`.
  - Generated projections/manifests (58): 7 target trees under `.evcrate/source/`, `.evcrate/build-manifest*.json` (8), `.evcrate/registry.json`.
- **Commit `9a514484`** (`chore(orchestration): update workspace worker routes`, 3 files):
  - `.evcrate/orchestration.json`, `.evcrate/orchestration.example.json`, `.gitignore`.
- **Plan, baseline & test evidence:**
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-01-prerequisites-and-baseline.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-03-canonical-rollback.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-04-code-tests-config-docs.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-05-regenerate-verify-publish.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-06-install-and-smoke.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/baseline.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-code-reviewer-261212-phase-01.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-01.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-01-retest.md`
  - `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-01-cycle2.md`
  - `plans/261128-2304-orca-delegation-backend/plan.md`
- **Cross-checked code & standards:**
  - `README.md`, `docs/code-standards.md`
  - `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js`
  - `.evcrate/targets/pi/files/agent/extensions/evcrate/hooks.js`
  - `.evcrate/targets/pi/tests/hooks.test.mjs`
- **Updated plans:** None (read-only review).

---

## Overall Assessment

- **Architecture, security, performance, YAGNI/KISS/DRY:** Clean across all scoped changes.
  - `c5ca330e` removes leaked `web_fetch` tool names, adds concise host-neutral fallback instructions, deterministically regenerates all 7 target projections/manifests (`distribute:check` = `ok`), and introduces a 97-line symlink-safe regression guard (`tests/adapters/canonical-url-fetch-guidance.test.mjs`) with anti-staleness allowlist validation. Its 3 `docs-seeker` hunks are strictly disjoint from Orca hunks (`SKILL.md` L17 vs L32; `library-search.md` L38 vs L18; `topic-search.md` L32/L51 vs L18), so Phase 03 `restore-docs-seeker` 3-way apply is conflict-free.
  - `9a514484` route updates in `.evcrate/orchestration.json` (11 roles) and `.evcrate/orchestration.example.json` (7 roles) map 100% to existing canonical agents and pass strict selector validation (`ok: true`); Phase 04/06 smoke assumptions (listed roles vs unlisted `evc-copywriter`) hold.
  - `plans/261128-2304-orca-delegation-backend/plan.md` sets `status: superseded` (L4) and one pointer line (L14); zero PII.
  - `/tmp/evcrate` confirmed mode `700`; `evc-tester-261212-phase-01-retest.md` confirms `test:integration` passes (52 pass, 0 fail, 1 env skip).
  - **Pi `hooks.test.mjs` Phase 04 check — CONFIRMED:** Sole diff vs `3614318cf~1` across `paths.js`, `hooks.js`, `hooks.test.mjs` is `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js:107` appending `"\n\nActive installed EVCrate resource root: " + JSON.stringify(root)`, which breaks exact-match assertions at `.evcrate/targets/pi/tests/hooks.test.mjs:79,85` (via `hooks.js:26-28`). Phase 04 `remove-adapter-orca-text` (`phase-04-code-tests-config-docs.md:17,32,91`) restores `paths.js` to `$B`, fully resolving this failure.
  - **Baseline reliability:** Every count and list in `reports/baseline.md` matches live git/filesystem state exactly (canonical `orca` at B: 6; HEAD: 32; projection `orca` at B: 40; projected selector copies: 7; `preflight` at B: 17 byte-identical lines; published HOME selector copies: 7; SHAs and Node/npm versions exact). Cycle 2 tester report (`evc-tester-261212-phase-01-cycle2.md`) matches independent re-verification 5/5.

---

## Critical Issues

None (0).

---

## Warnings

None (0).

*(Note: Cycle 1 W2 regarding `.gitignore:60-66` exposing untracked `plans/` entries is owner-accepted and mitigated by explicit-path staging and clean checkouts for local release-candidate runs; not reopened.)*

---

## Suggestions

1. **Enumerate checked Orca Run/Task IDs in `reports/baseline.md:8-9`**
   - `phase-01-prerequisites-and-baseline.md:22` requests recording checked IDs; `reports/baseline.md:9` records the released failed row (`ctx_499ae3780bd1` / `task_a2b1e329cf17`) and summarizes retained rows as "all `succeeded`". Listing checked IDs improves auditability (optional).
2. **Harden frontmatter EOF match in `tests/adapters/canonical-url-fetch-guidance.test.mjs:52`**
   - `/^---\r?\n[\s\S]*?\r?\n---\r?\n/u` assumes a trailing newline after closing `---`; changing trailing `\r?\n` to `(?:\r?\n|$)` handles hypothetical bodyless agent files without EOF newline. Also `.gitignore` carries pre-existing `100755` file mode (optional cleanup to `0644`).
3. **Note pre-existing HOME selector version skew before Phase 05 republish**
   - Live HOME `orchestration-mode.cjs` sizes differ across targets (`claude`, `omp`, `gemini`, `copilot` = 13433B matching canonical; `codex`, `pi`, `evcrate-vscode` = 9943B from an earlier publish). Phase 05 `evcrate publish --apply --json` (`phase-05-regenerate-verify-publish.md:29`) updates all 7 targets uniformly; confirming all 7 copies are updated (not just path-present) in Phase 05 ensures none remain stale.
4. **Minor wording mismatch in `phase-01-prerequisites-and-baseline.md:38`**
   - Success criteria says "all four items" while `capture-baseline` (L28-33) lists 6 items. Cosmetic only.

---

## Validation Commands & Results

All commands run natively in `~/WS/evcrate` at HEAD `9a514484`. `git status --porcelain` tracked changes: 0 before, 0 after (26 untracked `plans/` entries unchanged).

| # | Command | Exit | Result |
|---|---|---:|---|
| 1 | `git status --porcelain`, `git branch --show-current`, `git rev-parse HEAD`, `git merge-base develop HEAD`, `node -v`, `npm -v` | 0 | Clean tracked tree; `feat/native-workflows-coordinator-bot`; HEAD `9a514484d36135891b0b2359f5df0aa47ae1c23d`; merge-base `abe101ed`; Node `v26.13.1`, npm `11.20.0` |
| 2 | `git show --stat abe101ed..9a514484`, `git show 9a514484`, `git show c5ca330e -- .evcrate/source/.claude docs/project-changelog.md` | 0 | Scoped commit contents verified (67 files + 3 files); no stray files or secrets |
| 3 | `git diff 3614318cf~1 -- .evcrate/targets/pi/files/agent/extensions/evcrate/{paths.js,hooks.js} .evcrate/targets/pi/tests/hooks.test.mjs` | 0 | Sole diff is `paths.js:107` resource-root suffix; confirms Phase 04 fixes `hooks.test.mjs` |
| 4 | Live Python audit of `reports/baseline.md`, `phase-01`, `phase-05` vs `git grep`, `git ls-files`, and `find` over 8 HOME roots | 0 | Exact match on all 6 items: canonical B=6, HEAD=32, projection B=40, projected selectors=7, `preflight` B=17 (byte-identical), HOME selectors=7 (set-equal); identical 8-root `find` in all 3 docs |
| 5 | Selector validation (`node .evcrate/source/.claude/scripts/orchestration-mode.cjs`) on 11 workspace roles + `evc-copywriter` + temp copy of `.evcrate/orchestration.example.json` (7 roles + `evc-copywriter`) + `docs-seeker` hunk overlap check | 0 | All 20 selector runs `ok: true`; all roles map to canonical agents; 3 `docs-seeker` hunks disjoint from Orca hunks |
| 6 | `npm run build && npm run typecheck:omp-runtime && npm run distribute:check && npm run release:check && npm run lint` | 0 | All 5 passed (`distribute:check` = `ok`, runtime closure valid, `lint` echo stub) |
| 7 | `node --test tests/adapters/canonical-url-fetch-guidance.test.mjs tests/integration/orchestration-mode.test.mjs tests/adapters/contracts.test.mjs` | 0 | 33/33 pass, 0 fail, 0 skip (25.4s) |
| 8 | `node --test .evcrate/targets/pi/tests/hooks.test.mjs` | 1 | 2 tests: 1 pass, 1 fail (L79 exact-match vs `paths.js:107` suffix; known baseline failure fixed by Phase 04) |
| 9 | PII scan across 11 scoped files + JSON parse of `evcrate-tasks` blocks in `phase-01` & `phase-05` | 0 | 0 PII hits; both `evcrate-tasks` blocks valid JSON (2 tasks each) |
| 10 | Post-check `git status --porcelain`, `git diff --stat`, `git diff --cached --stat`, `stat -c '%a %n' /tmp/evcrate` | 0 | 0 tracked diffs; `/tmp/evcrate` mode `700` |

---

## Unresolved Questions

1. `plans/261128-2304-orca-delegation-backend/plan.md` is untracked, so "change nothing else" remains unverifiable via git diff (content inspection confirms clean `status: superseded` frontmatter and single pointer line only).
