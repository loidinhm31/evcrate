# Phase 05 code review: regenerate, verify, republish HOME

Date: 2026-12-13 (Asia/Saigon). Branch `feat/native-workflows-coordinator-bot`. Read-only review; only this file written.

## Score: 8.5/10

Regenerated diff is clean. Deduction is for the republish step: publish will overwrite user-level config in HOME, and the plan does not cover it.

## Critical (1, blocks `apply`, not a diff defect)

**C1. Republish replaces HOME config files wholesale, so local settings are lost.**
- Evidence: `src/distribution/publication-plan.ts` `actionForFile` returns `update` for any managed file whose hash differs. No hand-edit detection. `publication-rules.ts` `publishFile` rewrites from projection content only, never reads the HOME file. claude and codex manifests declare no `shared_json` and do not preserve these files.
- HOME today vs HEAD projection:
  - `~/.claude/settings.json`: HOME-only `model`, `theme`, extra plugin, `modelSettings`, `skipDangerousModePermissionPrompt`, `clawdFileProgressEnabled`, Orca app agent-status hooks (`ORCA_AGENT_HOOK_*`) across 16 hook events.
  - `~/.codex/config.toml`: HOME-only `projects` (2 entries), `hooks`, `tui`.
  - `~/.codex/hooks.json`, `~/.gemini/config/hooks.json`: Orca app hooks, not in source.
  - `~/.claude/.evcrateignore`: local `#target/` edit would revert.
- Impact: lost user config; Orca status hooks removed right before phase 06, which depends on Orca. Whether the Orca app re-injects them: unverified.
- Pre-existing publisher behavior. Not introduced by phase 05.
- Correction (before apply):
  1. Include these files in the dry-run review and owner approval.
  2. Copy them to an owner-chosen backup location outside the managed roots.
  3. After apply, merge user-owned keys/hooks back (owner-approved; plan step 4 "do not hand-edit HOME" concerns partial failure).
- Do not rely on publisher backups: retention is `bounded-one-home-release`, so phase 06's `publish --apply` may evict them. `recover` handles interrupted transactions only; it does not undo a committed publish.

## Warnings

- **W1.** `phase-05-verification.md` "no mode changes" is vacuous: `core.filemode=false`, so `git diff --summary` cannot report modes. Filesystem has widespread mode mismatch vs index, mostly in untouched files too; some index 100755 files are 100644 on disk. No publish impact (executability derived from content/name) and no commit impact. Correct the claim.
- **W2.** Do not assume HOME equals the HEAD build. Marker `build_manifest_digest` matches HEAD manifest, yet 9 of 857 managed Claude files differ. Sampled docs-seeker, mcp-builder, content-x-cro equal pre-`c5ca330e` content; docs-seeker lacks `c5ca330e` text in five other HOME trees sampled. Cause unverified. Expect more `update` rows in dry-run than phase 05 changes alone explain. Only the claude tree was compared file by file.

## Suggestions

- S1. Dry-run acceptance: `--dry-run --json` shows 0 `delete`, 0 `conflict`; review every `update` on config files. Restart agent sessions after apply.
- S2. Pre-existing (merge-risk commit `a1d86e36`): AskUserQuestion transform yields "Use ask the user (header: ...)" / "Use user input (header: ...)" in `.omp` and `.copilot` projections. Separate fix in adapters.
- S3. `git diff --check`: few trailing-whitespace lines, restored from baseline canonical text. Cosmetic.

## Verified (pass)

- Fidelity: content differences in projections against pre-Orca baseline `3614318cf~1` are explained by canonical changes; no unrelated drift or lost content found. Canonical changes present in every applicable tree. Extra hunks (resource-root suffix removal, vscode inventory hash/length updates) match phase 4 sources.
- `.claude-projection` identical to canonical `.claude` apart from `AGENTS.md` -> `rules/AGENTS.md`.
- Transforms: zero leftover Orca delegation phrases; no unexpected `{{evcrate:` markers (pi intentional); no duplicate contract blocks; `node --check` clean on changed `.cjs`/`.js`.
- Merge-risk flow retained in code, code-x-auto, code-x-no-test, code-x-parallel, cook, git-x-pr: `.agents/skills`, `.antigravity`, `.claude-projection`, `.copilot`, `.evcrate-vscode`, `.omp`, `.pi`.
- Manifests: per-target hashes/owners match global manifest; owner sets unchanged vs HEAD. Registry: 140 resources, none added/removed, 57 hash/revision updates, all file-resource hashes verify.
- Secrets/personal data in added lines: none found (only pre-existing `noreply@anthropic.com` rule text and an API path example).
- Stale deletion: all prior managed HOME paths still owned -> predicted 0 deletes. Selector owned by all 7 targets, so stays published; 8 source copies hash `2e812bcad3ee`.
- Publish without `--orchestration-mode` does not seed/modify `~/.evcrate/orchestration.json`. `recover` command exists; publication has journal/rollback.

## Scope

- ~500 regenerated files under `.evcrate/source/{.agents,.antigravity,.claude-projection,.codex,.copilot,.evcrate-vscode,.github,.omp,.pi}`, `.evcrate/source/AGENTS.md`, `.evcrate/build-manifest*.json`, `.evcrate/registry.json`. Grouped/scripted comparison, identical hunks sampled; not read line by line.
- Read for risk: `src/distribution/{publication-plan,publication-rules,publication}.ts`, `src/cli/{arguments,orchestration-mode-seed}.ts`, `.evcrate/targets/*/manifest.json`, plan, phase 05, baseline/verification/tester reports, HOME release marker and config keys (read-only).

## Validation

| Command | Result |
|---|---|
| `npm run distribute:check` | ok |
| scripted projection/canonical/baseline comparisons, `diff -rq`, greps | pass |
| scripted manifest + registry hash checks | 0 mismatches |
| `node --check` changed JS | 0 failures |
| `git diff --check` | cosmetic whitespace only |
| `npm test`, Pi tests, per-target builds | not rerun; tester: 859 pass + 2 env skips of 861, Pi 59/59 |
| publish dry-run | not run (as instructed) |

## Plan status (plan files not edited)

Evidence supports `regenerate-and-verify` as done; `republish-home` pending, gated on dry-run, owner approval and C1.

## Unresolved

- Actual dry-run actions/conflicts.
- Does the Orca app re-install its hooks after they are overwritten?
- Why HOME content predates `c5ca330e` while the marker digest matches HEAD.
- Does phase 06 publish to HOME scope (default)?
