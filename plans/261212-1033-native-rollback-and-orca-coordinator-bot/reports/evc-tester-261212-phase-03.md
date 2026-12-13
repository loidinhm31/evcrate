# Tester Report: Phase 03 (Canonical rollback + merge-risk replay)

Task: `task_52baf228d716` / dispatch `ctx_566d36fc56a6`. Operation: verification + regression run, no repair.
Branch `feat/native-workflows-coordinator-bot`. B = `3614318cf~1` (544f061b). C = `.evcrate/source/.claude`. Scratch: `/tmp/claude-1000/s/140518742524/scratchpad/`.

## Verdict: FAIL

Reasons:
1. `validation-rollout` failure (1) is UNEXPLAINED. Reproduces standalone. Root cause not isolated (see attribution table).
2. Tracked-file state changed during the run: 441 new `M` entries outside C, written by suites (see "Tracked-file side effects"). Not reverted (constraint).

Static Phase 03 checks (items 1–5 and build) PASS. Test failures other than (1) are expected Phase 04 splits, pre-existing, or environment skips.

## Static checks (run before the test suites, so tracked state was still as the implementer left it)

| # | Check | Command (abridged) | Result |
|---|---|---|---|
| S1 | Orca mentions in C | `git grep -il orca -- C` | 7 files: 6 baseline + selector. PASS |
| S2 | Orchestration phrase set | grep `orchestration (preflight\|protocol\|blocker)\|active installed\|orca worker\|native mode only\|terminal barrier` | B=20, WT=20, new=0, missing=0. PASS |
| S3 | Preflight lines | `git grep -n -i preflight` B vs WT | B=17, WT=18; only new line `skills/merge-risk/SKILL.md:33` (allowed). PASS |
| S4 | Selector refs outside selector | grep `orchestration-mode` excl. selector | none. PASS |
| S5 | Protocol + AGENTS unchanged | `git diff --quiet B -- orchestration-protocol.md AGENTS.md`; `grep -c 'Subagent Completion Contract' AGENTS.md` | exit 0; count 1. PASS |
| S6 | Selector unchanged vs HEAD | `git diff --quiet HEAD -- scripts/orchestration-mode.cjs` | exit 0. PASS |
| S7 | Changed set | `git diff HEAD --stat -- C` | 62 files, all in phase allowed set. PASS |
| 2a | 15 agents | frontmatter vs HEAD; body vs B | frontmatter = HEAD (15/15); body = B (13/15). `evc-brainstormer.md`, `evc-git-manager.md` differ from B only by EOF trailing newline (cosmetic; equal after normalizing). PASS (note). |
| 2b | Bucket A, 41 files | per-file `git diff --quiet B` | all equal to B except hook (expected). PASS |
| 2c | Hook vs B | `git diff B -- hooks/dev-rules-reminder.cjs` | exactly one added line: payload guard `if (!payload \|\| typeof payload !== 'object' \|\| Array.isArray(payload)) process.exit(0);`. Orca `console.log` removed. PASS |
| 2d | docs-seeker (3 files) | WT vs B +/- lines | identical to c5ca330e. PASS |
| 3a | Replay hunk map (`reports/phase-03-replay.md`) | c74b053f `+` lines (80) mapped to WT | 65 verbatim, 14 reworded, 1 manual (code.md L99), 0 unmapped. Reported line numbers verified. PASS |
| 3b | Absent-from-WT lines | c74b053f lines absent in WT | 11 Orca-base (in 8ce399a6, not B) + 15 merge-risk-only (= reworded set). 0 lines in B missing from WT. PASS |
| 3c | Wording sweep vs B | grep orchestration/preflight/propagate/blocker/terminal barrier/orca/dispatch/delegat | one new hit: code-x-no-test step 5 "Do not run tests or delegate verification" (intended merge-risk text, not Orca). PASS |
| 3d | Behavior checklist | read WT: code.md, code-x-auto, code-x-no-test, code-x-parallel, cook | all items present. PASS |
| 4 | Exact changed lines, review-x-risk + git-x-pr vs HEAD | `git diff HEAD` | 3 lines: git-x-pr L41; review-x-risk L8, L38; text matches phase file. PASS |
| 5a | Hook syntax | `node --check` hook | exit 0. PASS |
| 5b | Hook stdin edge cases (HOME=throwaway dir) | stdin `null` / `[]` / `{}` | `null` exit 0, 0 bytes; `[]` exit 0, 0 bytes; `{}` exit 0, 2335 bytes. PASS |
| 6a | Build | `npm run build` | exit 0 (log: `scratchpad/build.log`). PASS |

Note: `/tmp/evcrate` mode 700 confirmed before suites.

## Suite results (`node --test` per suite, run sequentially after build)

| Suite | Tests | Pass | Fail | Skip | Exit |
|---|---|---|---|---|---|
| test:protocol | 17 | 17 | 0 | 0 | 0 |
| test:cli | 158 | 157 | 0 | 1 | 0 |
| test:primitives | 24 | 24 | 0 | 0 | 0 |
| test:adapters | 245 | 241 | 4 | 0 | 1 |
| test:vscode-companion | 60 | 60 | 0 | 0 | 0 |
| test:registry | 32 | 32 | 0 | 0 | 0 |
| test:scopes | 5 | 5 | 0 | 0 | 0 |
| test:publication | 127 | 127 | 0 | 0 | 0 |
| test:build-generation | 75 | 75 | 0 | 0 | 0 |
| test:integration | 53 | 51 | 1 | 1 | 1 |
| test:cutover | 7 | 7 | 0 | 0 | 0 |
| test:validation-rollout | 6 | 5 | 1 | 0 | 1 |
| test:release | 21 | 21 | 0 | 0 | 0 |
| test:installer:linux | 28 | 28 | 0 | 0 | 0 |
| test:distribution:rollout | 5 | 5 | 0 | 0 | 0 |
| pi targets (`node --test .evcrate/targets/pi/tests/*.test.mjs`) | 58 | 56 | 2 | 0 | 1 |
| **Total** | **921** | **911** | **8** | **2** | |

Skips:
- test:cli: `﹣ Windows native context and reparse contract suite` ("Windows-only suite"). Environment. (Earlier symlink-skip guess was wrong; the symlink test passed.)
- test:integration: `vscode-installed-runtime: ... VS Code CLI not found`. Environment.

Also: test:vscode-companion runs `build:vscode-companion`; its writes are included in the tracked-file side effects below.

## Failure attribution

| # | Suite / file:line | Test | Assertion (abridged) | Attribution | Evidence |
|---|---|---|---|---|---|
| 1 | adapters `tests/adapters/contracts.test.mjs:195` | Codex and Antigravity project flat evc command and agent identities | expects `External command strategy \(native mode only\)` in projected `evc-scout-external.toml` | Phase 04 test split | Phrase exists only at HEAD (`scout-external` L24 "(native mode only)"). B and WT canonical have plain heading. Projection built from canonical by `materialize()`. |
| 2 | adapters `contracts.test.mjs:410` (assert L435) | installed runtime entrypoints … all seven projections | antigravity primary-workflow expects `active installed EVCrate resource root.*workflows/orchestration-protocol.md` | Phase 04 test split | Phrase: HEAD 3, B 0, WT 0. Actual projected primary-workflow is canonical B text. |
| 3 | adapters `contracts.test.mjs:480` | take propagates delegation blockers through projected code and cook handoffs | expects `Return an orchestration blocker from the owning command unchanged.*unknown launch with or without IDs` | Phase 04 test split | Phrase: HEAD 1, B 0, WT 0. `evc-cmd-take.md` WT == B (`git diff --quiet B` exit 0). |
| 4 | adapters `tests/adapters/omp-native-activation.test.mjs:202` (TypeError L235) | OMP warns and continues when AGENTS payload is unavailable … | `before_agent_start(...)` returns `undefined`, so `.message` throws | Phase 04 test split | Template returns only when startup or reminder text is non-empty. Reminder HEAD hook L248 emitted "Before delegating … do not delegate through any backend". WT hook has that line removed (phase-03 intended). Reproduced by running hook: HEAD 250 bytes, WT 0 bytes (fresh HOME each). |
| 5 | integration `tests/integration/orchestration-reminder.test.mjs:11` (assert L24) | delegation preflight remains visible when the general reminder is throttled | expects `Before delegating, read the active installed orchestration protocol` | Phase 04 test split | Same HEAD-only hook line (L248). Phase file names this removal as the known hook case. |
| 6 | validation-rollout `tests/distribution/validation-and-rollout.test.mjs:44` (call L48) | consumer mode verification fails closed if output projection is tampered | throws `ControlPlaneError: Publication failed` inside `resolveCurrentBuild` → `verifyBuild` → `verifyOutputHashes` (src/distribution/manifest.ts:119–127) before the test's tamper assertion runs | **UNEXPLAINED** (root cause not isolated) | Reproduces standalone (`node --test tests/distribution/validation-and-rollout.test.mjs`, 5/6, rerun log `scratchpad/suites/rerun-validation.log`). Fails in build-output hash verification, not in the tamper assertion. Projection trees and `.evcrate/build-manifest*.json` were rewritten during the run (mtimes 22:56, test:cutover window). test:cutover calls `runLocalBuild(packageRoot, …)` on the real repo (tests/distribution/release-and-cutover.test.mjs:75, "Restore full workspace build" L86). Manifest/output mismatch is plausibly suite-generated state, but not proven. Clean-tree rerun needed. Stale-projection premise does not hold: projections now carry 0 Orca-era files (HEAD: 8). |
| 7 | pi `.evcrate/targets/pi/tests/command-files.test.mjs:169` (child assert ~L268) | canonical Pi command and main/child instructions read the installed HOME projection from a foreign cwd | expects `active installed orchestration protocol` | Phase 04 test split | Phrase: HEAD 43 in C, B 0, WT 0; occurs in test file only (targets=1). Projected Pi main instructions = canonical B text. |
| 8 | pi `.evcrate/targets/pi/tests/hooks.test.mjs:65` (assert L79) | unsafe required payload consumes input after a host-swallowed lifecycle error | exact-match `restored instructions`; actual appends `Active installed EVCrate resource root: "…"` | Pre-existing (Phase 01 baseline) | Phase 01 reviews (`reports/evc-code-reviewer-261212-phase-01.md`, `-cycle2.md`) record this exact failure at L79 as a known baseline failure owned by Phase 04. `hooks.test.mjs` and `hooks.js` unchanged vs HEAD and B (`git diff --quiet` exit 0). Test fixture is self-contained (no canonical reads). |

Tally: Phase 04 test split = #1, #2, #3, #4, #5, #7 (6). Pre-existing = #8 (1). UNEXPLAINED = #6 (1). Total failing = 8.

## Tracked-file side effects (must report)

- Pre-run snapshot `scratchpad/status-before.txt`: 92 lines. Post-run `git status --short`: 533 lines. New entries: 441, all ` M`, none removed. Lists: `scratchpad/new-changes.txt`.
- Groups: `.evcrate/source/.agents` 47; `.evcrate/source/.codex` 15; `.evcrate/source/{.antigravity,.evcrate-vscode,.pi,.omp,.copilot,.claude-projection}` 63/63/62/62/62/62; `.evcrate/source/AGENTS.md` 1; `.evcrate/source/.github` 1; `.evcrate/registry.json`; `.evcrate/build-manifest.json`; `.evcrate/build-manifest-omp.json`.
- Timing (mtimes): projections and manifests 22:56 (test:cutover window, log end 22:57:33); `registry.json` 22:58:32 (test:release window). Build log 22:35.
- Cause: suite-run writes (test:cutover local build on real repo; test:release registry). Build-time contribution not separable from the snapshot.
- Effect: projections now match canonical (Orca-era files 0, HEAD 8). Static checks S1–6a were run before the suites and are unaffected. Post-run diff is no longer "C only".
- Not reverted (constraint: no checkout/restore). Owner decision needed.

## Blockers / limits

- `dist/` paths blocked for Bash and Read by user's scout-block hook (`~/.claude/.evcrateignore` lacks `!dist/`). Did not edit that config. Used `src/` for source reading. Could not inspect `dist/distribution/manifest.js` directly, so #6 attribution lacks per-root hash evidence.
- #6 needs a clean-tree rerun to attribute. Not possible without restoring tracked files.
- Deleted my stray temp files: `/tmp/x`, `/tmp/claude-1000/s/b.txt`.

## Unresolved questions

1. Restore the 441 suite-written tracked files (`git checkout --` by owner) before re-running validation-rollout, or accept them as the post-suite state?
2. Is validation-rollout #6 a test-isolation defect (test:cutover writes repo state that test:validation-rollout then reads) or a real manifest/projection defect? A clean-tree run answers this.
3. Confirm that Phase 04 owns the 6 test splits (#1–5, #7) and the pre-existing #8, as the phase notes state.
