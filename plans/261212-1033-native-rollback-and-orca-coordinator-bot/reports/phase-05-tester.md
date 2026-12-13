# Phase 05 tester report: regenerate-and-verify (validation only)

Date: 2026-12-13 02:23 +07. Host: linux, node v26.13.1, 16 cores. Branch feat/native-workflows-coordinator-bot.
Operation: `run`, validation only. Backend: native subagent (owner-authorized). No edits to source, tests, projections, manifests, config, or git state. No `publish --apply`, no HOME writes, no commit. No /tmp or scratchpad files written by this run.

Procedure loaded: `~/.claude/skills/test/references/test-principles.md` and `code-validation.md` (installed host copy; the repo-relative `.claude/skills/test/` path does not exist in this checkout).

## Results

| # | Command | Exit | Tests | Pass | Fail | Skip | Notes |
|---|---|---|---|---|---|---|---|
| 1 | `npm run build` | 0 | n/a | n/a | n/a | n/a | clean, no output |
| 2a | `npm run test:protocol` | 0 | 17 | 17 | 0 | 0 | |
| 2b | `npm run test:cli` | 0 | 158 | 157 | 0 | 1 | skip: "Windows native context and reparse contract suite" (`# Windows-only suite`) |
| 2c | `npm run test:primitives` | 0 | 24 | 24 | 0 | 0 | |
| 2d | `npm run test:adapters` | 0 | 244 | 244 | 0 | 0 | |
| 2e | `npm run test:vscode-companion` | 0 | 60 | 60 | 0 | 0 | runs build:vscode-companion first |
| 2f | `npm run test:registry` | 0 | 32 | 32 | 0 | 0 | |
| 2g | `npm run test:scopes` | 0 | 5 | 5 | 0 | 0 | |
| 2h | `npm run test:publication` | 0 | 127 | 127 | 0 | 0 | |
| 2i | `npm run test:build-generation` | 0 | 75 | 75 | 0 | 0 | 22 suites |
| 2j | `npm run test:integration` | 0 | 52 | 51 | 0 | 1 | skip: `vscode-installed-runtime ... # VS Code CLI not found on PATH` |
| 2k | `npm run test:cutover` | 0 | 7 | 7 | 0 | 0 | |
| 2l | `npm run test:validation-rollout` | 0 | 6 | 6 | 0 | 0 | |
| 2m | `npm run test:release` | 0 | 21 | 21 | 0 | 0 | |
| 2n | `npm run test:installer:linux` | 0 | 28 | 28 | 0 | 0 | |
| 2o | `npm run test:distribution:rollout` | 0 | 5 | 5 | 0 | 0 | |
| 3 | `node --test .evcrate/targets/pi/tests/*.test.mjs` | 0 | 59 | 59 | 0 | 0 | |
| 4 | `npm run distribute:check` | 0 | n/a | n/a | n/a | n/a | JSON `status: ok`, `operation: distribute.check` |

Totals, 15 npm test scripts: 861 tests, 859 pass, 0 fail, 2 skip. Plus pi target tests: 59 pass. Overall: 920 tests, 918 pass, 0 fail, 2 skip.

Skips are existing and environment/platform gated (Windows-only suite on linux; VS Code CLI absent). Not counted as passes.

## Git status

- `git status --porcelain | wc -l` before run: 607.
- After all commands, before writing this report: 607 (no new paths from runs; content of already-modified paths not hashed, so modification-content drift is not excluded by this count).
- After report write: 607. The report sits inside `plans/261212-1033-native-rollback-and-orca-coordinator-bot/`, already an untracked directory entry, so porcelain line count does not change. Pre-existing staged deletion `D  tests/integration/orchestration-reminder.test.mjs` was observed, not caused by this run.

## Retry and attempt history

- test:protocol, test:cli, test:primitives, test:adapters: first attempt exit 0, but my initial summary grep was wrong (matched `# tests`, TAP-style; output uses `ℹ` spec format), so no counts captured. Re-run with corrected grep: exit 0 with counts above. Both attempts passed; no failures on any attempt.
- test:vscode-companion through test:publication: first attempt passed through the grep fix; no retries needed.
- test:integration: run twice (count run + skip identification run); both exit 0, same counts.
- test:cli: run twice (count run + skip identification run); both exit 0.
- No failures, no timeouts observed. Long runs were executed in background with monitored completion; host load was not measured.

## Not executed (outside requested list)

- Phase 05 step 2 per-target manifest rebuild (`npm run distribute:build -- --target <t>` for 7 targets) and `git diff --summary` mode check: not run by this operation. Unknown whether manifests were rebuilt in this checkout beyond the owner's note that regeneration happened.
- Phase 05 step 4 projection greps (orca set-diff vs baseline, selector count 7, `orchestration-mode` reference grep, Active installed root grep) and step 5 merge-risk grep: not run.
- `npm run distribute:build`, `npm test` as a single chain: not run as a chain; per-script runs cover the same scripts except the `npm test` prefix `build:all` (= build, run) and `test:vscode-companion` (covered).
- HOME publish checks (phase 05 republish-home): out of scope, not run.

## Verdict

**PASS** for the requested checks: build exit 0; all 15 npm test scripts exit 0 with 0 failures; Pi target tests 59/59; distribute:check ok. Scope limited to the requested commands. Not a verdict on projection greps, per-target manifest rebuild, or HOME republish (not executed).

## Unresolved questions

1. Were the per-target manifests (`.evcrate/build-manifest-<t>.json`) rebuilt per phase-05 step 2, and are there file-mode changes (`100755 -> 100644`)? Not checked here.
2. Should phase-05 projection greps (step 4/5) run before phase 06? Not in this operation's list.
3. Skips: Windows contract suite and VS Code CLI installed-runtime test are environment-gated. Does the owner want a Windows or VS Code run recorded before sign-off?
