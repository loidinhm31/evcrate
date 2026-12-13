# Phase 01 validation report (pre-rollback regression baseline)

**Verdict: FAIL.** Checks 1-5 PASS. Check 6 FAIL: `npm test` stopped at `test:integration` (1 fail), and `test:integration` fails on a permission guard in this environment. `node --test .evcrate/targets/pi/tests/*.test.mjs` also has 1 fail. Both failures are recorded as baseline, not fixed.

## 1. Request and authority

- Operation: `run` (validation only). Scope: phase 01, `plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md`.
- Repo: `~/WS/evcrate`. Branch `feat/native-workflows-coordinator-bot`. HEAD `9a514484`.
- Runtime: node v26.13.1, npm 11.20.0, Linux.
- Authority: read-only. Only this report written. No commits, pushes, publishes, HOME installs, or Orca worker actions. No subagents.
- Policy loaded: `~/.claude/skills/test/references/test-principles.md`, `~/.claude/skills/test/references/code-validation.md`.
- Secrets: none used. No credentials needed.

## 2. Per-check status

| # | Check | Status |
|---|---|---|
| 1 | Clean tracked tree; branch; merge-base | PASS |
| 2 | Commit scope `c5ca330e`, `9a514484`; no secrets | PASS |
| 3 | 261128 plan frontmatter and superseded line | PASS (content-only; "change nothing else" unverifiable, file untracked) |
| 4 | Active Orca dispatches | PASS |
| 5 | `reports/baseline.md` re-run counts | PASS (no differing lines) |
| 6a | `npm run distribute:check` | PASS |
| 6b | `npm test` | FAIL (exit 1 at `test:integration`; chain stopped) |
| 6c | Remaining `npm test` chain scripts run individually | PASS (all 5 exit 0) |
| 6d | `test:integration` individually + focused retry | FAIL (1 fail, reproduced) |
| 6e | `node --test .evcrate/targets/pi/tests/*.test.mjs` | FAIL (1 fail, exit 1) |

## 3. Check details

**Check 1.** `git status --porcelain`: 0 tracked-change lines. 25 untracked entries (plan dirs and reports), identical before and after. `git branch --show-current`: `feat/native-workflows-coordinator-bot`. `git merge-base develop HEAD`: `abe101edeb6b824152ee721cd300034c43fef5ac`. HEAD `9a514484`.

**Check 2.** `c5ca330e` (67 files) contains:
- Canonical `.evcrate/source/.claude`: 7 files (docs-seeker SKILL + 2 workflows, mcp-builder SKILL + reference, content-x-cro, plan-x-cro).
- Test: `tests/adapters/canonical-url-fetch-guidance.test.mjs`.
- Changelog: `docs/project-changelog.md`.
- Regenerated: 8 `build-manifest*.json` + `registry.json`.
- Projections: remaining files in other `.evcrate/source/.<target>` trees.

No other file classes. `9a514484` (3 files): `.evcrate/orchestration.json`, `.evcrate/orchestration.example.json`, `.gitignore`. Only routing and `.gitignore` plans lines changed.

Secret scan of added lines (`c5ca330e` + `9a514484`): 8 hits, all filenames or sha256 hashes in `adapter_hashes` (e.g. `api_key_helper.py`, `email-password-auth.md`). No credential values.

**Check 3.** Frontmatter `status: superseded` (line 4). One `Superseded by plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md (2026-12-12).` line (line 14). Only one such line.

**Check 4.** `worker-list --environment local --terminal-state active --json` (exit 0): one active row, `ctx_a341458f6ae6` / `task_76098f34cf16`, the coordinating worker for this task. No other active dispatch.

**Check 5** (`reports/baseline.md` commands re-run, all match):

| Item | Baseline | Now |
|---|---|---|
| Canonical orca files at `B=3614318cf~1` | 6 | 6 |
| Canonical orca files at HEAD | 32 | 32 |
| Projection orca files at B | 40 | 40 |
| Projected selector copies | 7 | 7 |
| Published `orchestration-mode.cjs` | 6 | 6 |
| `preflight` raw lines at B | 17 | 17 |

Informational: `preflight` lines at HEAD = 66 (not a baseline item).

**Check 6a.** `npm run distribute:check`: exit 0. Output `status: ok`, engine typescript.

**Check 6b.** `npm test` (exit 1, ~788 s). Chain ran `build:all` (ok), then the scripts below. `test:integration` failed, so the chain stopped and `test:cutover`, `test:validation-rollout`, `test:release`, `test:installer:linux`, `test:distribution:rollout` did not run in that chain. Per-script counts are from `node --test` summaries in order of script headers:

| Script | Tests | Pass | Fail | Skip | Exit |
|---|---|---|---|---|---|
| test:protocol | 17 | 17 | 0 | 0 | ok (chain) |
| test:cli | 158 | 157 | 0 | 1 | ok (chain) |
| test:primitives | 24 | 24 | 0 | 0 | ok (chain) |
| test:adapters | 245 | 245 | 0 | 0 | ok (chain) |
| test:vscode-companion (incl. build) | 60 | 60 | 0 | 0 | ok (chain) |
| test:registry | 32 | 32 | 0 | 0 | ok (chain) |
| test:scopes | 5 | 5 | 0 | 0 | ok (chain) |
| test:publication | 127 | 127 | 0 | 0 | ok (chain) |
| test:build-generation | 75 | 75 | 0 | 0 | ok (chain) |
| **test:integration** | 53 | 51 | **1** | 1 | **1** |

Skips: `test:cli` "Windows native context and reparse contract suite" (Windows-only). `test:integration` "VS Code CLI not found on PATH".

**Check 6c.** Remaining scripts run individually (`npm run <script>`), all exit 0:

| Script | Tests | Pass | Fail | Skip | Exit |
|---|---|---|---|---|---|
| test:cutover | 7 | 7 | 0 | 0 | 0 |
| test:validation-rollout | 6 | 6 | 0 | 0 | 0 |
| test:release | 21 | 21 | 0 | 0 | 0 |
| test:installer:linux | 28 | 28 | 0 | 0 | 0 |
| test:distribution:rollout | 5 | 5 | 0 | 0 | 0 |

Totals across `npm test` scripts: 863 tests, 860 pass, 1 fail, 2 skip. Not run: `test:integration` was reported as failing in the chain, so its 2 unrun tests are not counted as passes.

**Check 6d. First failure (`test:integration`).** Test `vscode-installed-runtime: live bridge smoke handles all 8 events from foreign CWD`, `tests/integration/vscode-installed-runtime.test.mjs:86`. `assert.equal(resStart.status, 0)` got `2`.

Focused retry (`node --test tests/integration/vscode-installed-runtime.test.mjs`, exit 1): same test fails. Result: 6 tests, 4 pass, 1 fail, 1 skip. Same failure on both attempts.

Hand reproduction (scratchpad copy, not the test): bridge `SessionStart` exits 2 with
`INTERNAL_ERROR: [evcrate-session-state] SESSION_CONTEXT_UNAVAILABLE: Insecure directory permissions on /tmp/evcrate: mode 0775 permits group or world write`.

Cause: `/tmp/evcrate` is owned by the test user with mode `0775` (created 2026-12-09). The bridge's permission guard refuses it. The guard is working as designed; the environment state is the trigger. Not a verified product defect. Fix would be `chmod 700 /tmp/evcrate`. **Not done**: a permission change on a shared path needs owner authority.

**Check 6e.** `node --test .evcrate/targets/pi/tests/*.test.mjs` (11 files), exit 1: 58 tests, 57 pass, 1 fail, 0 skip.

First failure: `unsafe required payload consumes input after a host-swallowed lifecycle error`, `.evcrate/targets/pi/tests/hooks.test.mjs:79`. Expected exact `'restored instructions'`. Actual `'restored instructions\n\nActive installed EVCrate resource root: "/tmp/evcrate-hooks-admission-…/evcrate"'`. The output has an extra root-reminder appended. Hypothesis, unconfirmed: the test's exact-match expectation is stale relative to the delegation/root reminder. Not retried.

## 4. Git status

- Before: 0 tracked-change lines, 25 untracked entries.
- After all checks: identical (`diff` of `git status --porcelain` before and after = empty).
- Build outputs (`dist`, `.cache`) are untracked or ignored, so no tracked changes were produced.

## 5. Artifacts

Session-scoped logs (not in repo): `/tmp/claude-1000/s/851994784895/scratchpad/`
- `distribute-check.log`, `npm-test.log`, `remaining-exits.txt`, `test:cutover.log`, `test:validation-rollout.log`, `test:release.log`, `test:installer:linux.log`, `test:distribution:rollout.log`, `retry-vscode-installed-runtime.log`, `pi-tests.log`, `status-before.txt`, `status-final.txt`.

Test-created temp dirs under `/tmp` were removed by the tests. The reproduction ran in its own scratchpad directory and needs no cleanup.

## 6. Disposition

- Checks 1-5: PASS, matching baseline.
- Check 6: FAIL. Counts above are the pre-rollback baseline. Later phases must compare against: `test:integration` 1 fail (environmental permission guard on `/tmp/evcrate`), and Pi `hooks.test.mjs` 1 fail. Phases that touch `/tmp/evcrate` or Pi hooks must note these as known baseline failures.
- No product repair attempted. Product-level handoff, only if owner confirms it is a product defect: the Pi hook expectation, to `/evc-cmd-fix-x-test` or debugger.

## Unresolved questions

1. Owner decision: may `/tmp/evcrate` be set to `0700` so `test:integration` can pass? Not changed here.
2. Is the extra root-reminder line in the Pi hook output intended behavior? If yes, the expectation is stale; if no, it is a regression. Needs debugger review.
3. Does `test:integration` also fail at baseline `B=544f061b`? Not checked (outside phase 01 scope). Would confirm the failure is pre-existing rather than caused by this branch.
4. The 261128 plan's "change nothing else" cannot be verified: the file is untracked and has no committed baseline copy.
