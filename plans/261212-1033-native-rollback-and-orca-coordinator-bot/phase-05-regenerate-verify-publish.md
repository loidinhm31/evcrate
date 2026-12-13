# Phase 05: Regenerate, verify, republish HOME

## Context links
- [plan](./plan.md) · `reports/baseline.md` · README "Harness publication" (`evcrate publish --dry-run|--apply`, HOME scope by default)
- `src/distribution/publication-plan.ts` (stale managed paths are deleted on republish)

## Overview
Priority P1 · DONE (2026-12-13; time not captured). Rebuild all 7 projections from the rolled-back canonical, run the full verification, then republish HOME so installed harnesses load native-only workflow rules. The selector stays published (D4): the coordinator bot calls `~/.claude/scripts/orchestration-mode.cjs`.

## Key insights
- Projections (`.evcrate/source/{.agents,.antigravity,.claude-projection,.codex,.copilot,.evcrate-vscode,.github,.omp,.pi}`, `.evcrate/source/AGENTS.md`, `.evcrate/build-manifest*.json`, `.evcrate/registry.json`) are build output. Never hand-edit them.
- Republishing HOME changes the live rules of every session on this machine. Once applied, the bot has no Orca protocol until phase 06 installs the ability. Do phase 06 right after.
- `~/.evcrate/orchestration.json` (mode orca) is user-owned and kept; the selector still reads it as the HOME fallback. Do not move or edit it.

## Task: regenerate-and-verify
1. `npm run build && npm run distribute:build`
2. Rebuild each persisted target manifest after the all-target build: run `npm run distribute:build -- --target <t>` for each `t` in `antigravity claude codex copilot omp pi vscode`, then re-run `npm run distribute:check` before `npm test`. The all-target build does not rewrite `.evcrate/build-manifest-<target>.json`; stale per-target manifests make single-target consumer verification fail with `PUBLICATION_FAILED`.
   - In a throwaway fresh clone, per-target builds changed file modes `100755 -> 100644`; this was not confirmed in the real workspace. Inspect `git diff --summary` for mode changes.
3. `npm test` (full suite), then `node --test .evcrate/targets/pi/tests/*.test.mjs` (not covered by `npm test`). Record pass/fail counts per script. The validation-and-rollout installed-snapshot test once hit its 60s installer timeout under high host load, then passed on retry; cause unexplained. Run the suite on a quiet host. On failure: if it is a golden/projection expectation that encodes Orca text, fix the test in the owning phase-04 file; otherwise stop and route to `/evc-cmd-debug`.
4. Projection greps:
   - `git grep -il orca -- .evcrate/source ':!.evcrate/source/.claude'`: set-diff against the allowed projection list in `reports/baseline.md` (40 pre-Orca files + the 7 projected selector copies) → no new paths.
   - `git ls-files .evcrate/source ':!.evcrate/source/.claude' | grep -c orchestration-mode.cjs` → 7 (selector still projected).
   - `git grep -l orchestration-mode -- .evcrate/source ':!*inventory.json'` → nothing (no workflow/agent/command/skill file references the selector; generated inventories list it as a file and are allowed).
   - Each projected selector copy prints `source` (e.g. `node .evcrate/source/.codex/scripts/orchestration-mode.cjs --root "$PWD" --role evc-tester`).
   - `git grep -l -E 'Active installed EVCrate resource root|native delegation mode' -- .evcrate/source` → nothing.
5. Merge-risk projections: in `.evcrate/source/.codex`, `.omp`, `.pi` and `.claude-projection`, the code-command projections contain "Merge Risk Card" and "review-x-risk".
6. Write `reports/phase-05-verification.md` with the commands, exit codes and counts.

## Task: republish-home
1. `node dist/cli/evcrate.js publish --dry-run --json`. Show the owner the planned adds/updates/deletes. Expected: selector updates (source field), no selector deletes.
2. With explicit owner approval: `node dist/cli/evcrate.js publish --apply --json`.
3. Check:
   - `find ~/.claude ~/.codex ~/.omp ~/.pi ~/.agents ~/.gemini ~/.copilot ~/.evcrate-vscode -name orchestration-mode.cjs 2>/dev/null` → same set as the baseline list;
   - Before this phase, published `orchestration-mode.cjs` copies in `~/.codex`, `~/.pi`, and `~/.evcrate-vscode` differed from canonical source. After republish, compare hashes of all 7 copies with `.evcrate/source/.claude/scripts/orchestration-mode.cjs`; path existence alone is insufficient.
   - `node ~/.claude/scripts/orchestration-mode.cjs --root "$PWD" --role evc-tester` prints `"source":"role"`;
   - `grep -c 'Subagent Completion Contract' ~/.claude/rules/AGENTS.md` ≥ 1;
   - `grep -ci orca ~/.claude/workflows/orchestration-protocol.md` = 0.
4. If publish fails partway: `node dist/cli/evcrate.js recover` per README, then report. Do not hand-edit HOME.

## Success criteria
- Build, distribute:build, distribute:check, the full `npm test` and the Pi target tests pass, with recorded counts.
- HOME rules are native; the published selector set equals baseline and prints `source`.
- `git status` shows only regenerated projection/manifest/registry changes in this phase.

## Risks / security
- HOME publish is a machine-wide change → dry-run review plus explicit approval; `recover` is available.
- An open session started before republish keeps the old rules in context; restart sessions after publish.
- No Orca dispatch between republish and the phase-06 install: run phases 5→6 inline in one native owner session (a worker started in the gap follows neither protocol).

```evcrate-tasks
[
  {
    "id": "regenerate-and-verify",
    "title": "Regenerate projections and run full build, check and test suite",
    "blocked_by": ["update-docs-changelog"],
    "allowed_files": [
      ".evcrate/source/.agents",
      ".evcrate/source/.antigravity",
      ".evcrate/source/.claude-projection",
      ".evcrate/source/.codex",
      ".evcrate/source/.copilot",
      ".evcrate/source/.evcrate-vscode",
      ".evcrate/source/.github",
      ".evcrate/source/.omp",
      ".evcrate/source/.pi",
      ".evcrate/source/AGENTS.md",
      ".evcrate/build-manifest.json",
      ".evcrate/build-manifest-antigravity.json",
      ".evcrate/build-manifest-claude.json",
      ".evcrate/build-manifest-codex.json",
      ".evcrate/build-manifest-copilot.json",
      ".evcrate/build-manifest-omp.json",
      ".evcrate/build-manifest-pi.json",
      ".evcrate/build-manifest-vscode.json",
      ".evcrate/registry.json",
      "plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/phase-05-verification.md"
    ],
    "constraints": ["Projection files change only via npm run distribute:build.", "Canonical .evcrate/source/.claude must not change in this task."],
    "acceptance": ["distribute:check passes, npm test passes in full, and the Pi target tests pass.", "Projection greps show no Orca delegation text; merge-risk text present in code-command projections."],
    "verification": ["npm run build && npm run distribute:build && for t in antigravity claude codex copilot omp pi vscode; do npm run distribute:build -- --target \"$t\" || exit; done && npm run distribute:check && npm test && node --test .evcrate/targets/pi/tests/*.test.mjs; record exit codes and counts; run on a quiet host and inspect git diff --summary for mode changes.", "comm -13 against the allowed projection list (baseline plus selector copies): no new orca paths.", "git diff --quiet -- .evcrate/source/.claude during this task."]
  },
  {
    "id": "republish-home",
    "title": "Republish HOME targets natively, keeping the published selector",
    "blocked_by": ["regenerate-and-verify"],
    "allowed_files": [],
    "constraints": ["Apply only after the owner approves the dry-run output.", "Do not move, edit or delete ~/.evcrate/orchestration.json."],
    "acceptance": ["Published selector set equals baseline and prints source; ~/.claude/rules/AGENTS.md has Subagent Completion Contract."],
    "verification": ["find over HOME target roots for orchestration-mode.cjs matches the baseline list; the claude copy prints source role for evc-tester.", "grep checks on published AGENTS.md and orchestration-protocol.md pass."]
  }
]
```

- [x] <!-- evcrate-task:regenerate-and-verify --> Regenerate + full verification
- [x] <!-- evcrate-task:republish-home --> Republish HOME (selector kept)

## Outcome (2026-12-13)
- Build, distribute:build/check ok; `npm test` 920 (918 pass, 0 fail, 2 env skips); Pi 59/59.
- Projection greps clean: 47 Orca files = 40 baseline + 7 selector copies; selector copies hash-equal, print `source`.
- Dry run owner-approved: 528 update, 15 create, 0 delete, 0 conflict. `publish --apply` exit 0.
- Publish overwrote user keys and Orca hooks in config files (review C1); 7 files restored from backup.
- Post-checks pass: `--role evc-tester` prints `"source":"role"`; Subagent Completion Contract count 1; `orca` in HOME protocol 0; `orchestration.json` untouched.
- Open: per-target manifest rebuild (step 2) not evidenced by tester; reviewer confirmed per-target hashes match global manifest. Mode check vacuous (`core.filemode=false`).
- Evidence: [verification](reports/phase-05-verification.md), [tester](reports/phase-05-tester.md), [review](reports/phase-05-code-review.md).
- Deferred: see plan.md "Deferred Phase 05 review items" (C1 open, W1, W2, S2, S3).

## Next
Phase 06 NOW, inline (HOME is native; bot has no procedure until install). Restart sessions after install.
