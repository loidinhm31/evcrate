# Phase 06 tester report: pre-commit test gate (phases 03-05 uncommitted tree)

Date: 2026-12-13 (Asia/Saigon). Branch: feat/native-workflows-coordinator-bot. Operation: `run` (read-only). Scope: uncommitted tree, plan `261212-1033-native-rollback-and-orca-coordinator-bot`.

## Authority and resources

- Operation `run`, read-only. No edits to source/tests/config/projections. No stage, commit, publish, or HOME change.
- Loaded: `test-principles.md`, `code-validation.md` from `~/.pi/agent/skills/test/references/`. Repo `.claude/skills/test/references/` is absent in this checkout; the installed copy was used.
- Hook blocks on build-output folder mentions: not triggered.

## Results

| # | Command | Exit | Counts | Status |
|---|---|---|---|---|
| 1 | `npm run build` | 0 | no errors | PASS |
| 2 | `npm run distribute:check` | 0 | `status: ok`, engine typescript | PASS |
| 3 | `npm test` (full chain incl. build:all, protocol, cli, primitives, adapters, vscode-companion, registry, scopes, publication, build-generation, integration, cutover, validation-rollout, release, installer:linux, distribution:rollout) | 0 | 861 tests, 859 pass, 0 fail, 2 skipped, 0 cancelled, 0 todo | PASS (2 skips noted) |
| 4 | `node --test .evcrate/targets/pi/tests/*.test.mjs` (11 files) | 0 | 59 tests, 59 pass, 0 fail, 0 skipped | PASS |
| 5 | `git diff --check` (report only) | 2 | 15 files, all `trailing whitespace` (known S3); no other whitespace/conflict-marker findings | Known S3, unchanged |

Attempts: each command run once; no retries. No first-failure history.

## Baseline comparison (phase 05)

- npm tests: 861 / 859 pass / 2 skip. Identical.
- Pi: 59/59. Identical.
- Skips (pre-existing env, not counted as pass):
  - `Windows native context and reparse contract suite` (# Windows-only suite).
  - `vscode-installed-runtime ... rejects identity mismatch with exit 5` (# VS Code CLI not found on PATH).
- No difference from baseline.

## Worktree integrity

- `git status --short` before and after: 610 lines, identical md5 (`c725ec1f622c0a1f14e0fcfaaf2225b3`).
- `git diff --stat`: 576 files, 2009 insertions, 1935 deletions, unchanged.
- Only new file: this report.

## Coverage and performance

- No coverage run requested. Not measured.
- Durations: npm test ~46 s for the node-test segment shown in log tail; Pi 37.4 s.

## Verdict

**PASS** for the requested gate set (build, distribute:check, npm test, Pi tests). Counts match phase 05 baseline. The 2 npm skips are existing environment-conditional skips and remain visible. `git diff --check` exit 2 is the known S3 cosmetic trailing-whitespace finding only.

Not exercised: Windows-only suite, VS Code CLI installed-runtime path, real HOME/publish/install flows (out of read-only scope), coverage.

Logs (scratchpad): `/tmp/claude-1000/s/644214875445/scratchpad/p06-1-build.log`, `p06-2-distcheck.log`, `p06-3-npmtest.log`, `p06-4-pi.log`, `p06-5-diffcheck.log`.

## Unresolved questions

1. Repo lacks `.claude/skills/test/references/`; confirm whether the checked-in `.evcrate/source` copy should be the authority for future runs.
2. The 2 npm skips are environment-conditional (Windows, VS Code CLI). Confirm they are accepted for the commit gate, or run on a Windows host / with VS Code CLI on PATH.
