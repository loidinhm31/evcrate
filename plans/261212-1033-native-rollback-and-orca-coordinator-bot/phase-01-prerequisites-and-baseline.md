# Phase 01: Prerequisites + baseline capture

## Context links
- [plan](./plan.md) · [design report](../reports/brainstorm-261212-1024-orca-rollback-and-coordinator-bot-kit.md)

## Overview
Priority P1 · DONE (2026-12-12). Secure the uncommitted work that later buckets depend on, make sure no Orca dispatch is in flight, branch, and record the baseline numbers the acceptance gates compare against.

## Key insights
- Working tree has uncommitted canonical edits: web-fetch fallback (docs-seeker ×3, content-x-cro, plan-x-cro, mcp-builder ×2), `docs/project-changelog.md`, untracked `tests/adapters/canonical-url-fetch-guidance.test.mjs`, regenerated projections/manifests, and edited `.evcrate/orchestration.json` (kept routing config, read by the coordinator bot via the selector) plus `.evcrate/orchestration.example.json`, and modified `.gitignore` (drops the `plans/**/*` ignore lines; phase 06 relies on `plans/` being trackable).
- Bucket C/E need these edits committed so they can be diffed and replayed, and so the rollback branch has a clean base.
- The workspace `.evcrate/orchestration.json` is in mode `orca`. Any dispatch still running under the Orca-mode protocol must be settled before the protocol text is removed.

## Requirements
- No new commits without the owner's explicit authorization. The commit is the owner's or `evc-git-manager`'s action after approval.
- Branch from `develop` after the commit.

## Task: commit-working-tree
Steps:
1. Run `git status --short` and show the owner the grouped list: web-fetch fallback, projections/manifests, orchestration.json routes, `.gitignore` (plans un-ignore), journal/plan reports.
2. On `feat/native-workflows-coordinator-bot`, with explicit approval, commit as `fix(commands): host-neutral URL-fetch guidance` (canonical + test + projections + changelog) and `chore(orchestration): update workspace worker routes` (`orchestration.json` + `orchestration.example.json` + `.gitignore`; owner chose to fold `.gitignore` in), or as the owner directs.
3. Run `orca orchestration run-list --environment local` and `orca orchestration worker-list --environment local`. Every Run/Dispatch tied to this repo **other than the Run coordinating this plan** must be settled (done, released or abandoned by the owner). Record the IDs checked and the excluded coordinating Run ID.
4. Branch `feat/native-workflows-coordinator-bot` already exists (created from develop `abe101ed` on 2026-12-12, owner request); confirm `git branch --show-current` prints it. All commits in this plan land on it; never commit to develop.
5. Mark the old plan superseded (owner-approved in validation): in `plans/261128-2304-orca-delegation-backend/plan.md` frontmatter set `status: superseded` and add one line `Superseded by plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md (2026-12-12).` Change nothing else in it.

## Task: capture-baseline
Record in `reports/baseline.md` (this plan dir):
- `git grep -il orca 3614318cf~1 -- .evcrate/source/.claude` → expected 6 files; and the current count (expected 32).
- `git grep -n -i -E 'preflight' 3614318cf~1 -- .evcrate/source/.claude` → the allowed raw "preflight" locations.
- `git grep -il orca 3614318cf~1 -- .evcrate/source ':!.evcrate/source/.claude'` → the baseline projection hit list (expected 40 files). Save the list itself; phase 05 diffs against it as a set.
- Current HEAD sha, and `node -v`, `npm -v`.
- `find ~/.claude ~/.codex ~/.omp ~/.pi ~/.agents ~/.gemini ~/.copilot ~/.evcrate-vscode -name orchestration-mode.cjs 2>/dev/null` → current published copies (expected ≥1). Phase 05 requires the same set after republish (selector kept).
- `git grep -il orca 3614318cf~1 -- .evcrate/source ':!.evcrate/source/.claude'` plus the current projection selector copies (`git ls-files .evcrate/source ':!.evcrate/source/.claude' | grep orchestration-mode.cjs`, 7 today; canonical excluded) → the allowed projection list for phase 05 (40 + 7).

## Success criteria
- `git status --short` is clean on `feat/native-workflows-coordinator-bot` (except this plan dir, if the owner keeps plans uncommitted).
- No unresolved Orca dispatch for this repo outside the coordinating Run.
- The baseline report exists with all four items.

## Risks
- Committing generated projections mixed with source: acceptable, since they were already regenerated from the same canonical; `distribute:check` passes before committing.

```evcrate-tasks
[
  {
    "id": "commit-working-tree",
    "title": "Commit pending working-tree changes and settle Orca dispatches, then branch",
    "blocked_by": [],
    "allowed_files": ["plans/261128-2304-orca-delegation-backend/plan.md"],
    "constraints": ["Commit only with explicit owner authorization; never push.", "In the 261128 plan, edit only the frontmatter status and the one superseded line.", "Do not stop, release or abandon an Orca worker without the owner's OK."],
    "acceptance": ["Working tree clean on branch feat/native-workflows-coordinator-bot branched from develop abe101ed, with the pending work committed on it.", "261128 plan frontmatter status is superseded with a pointer to this plan.", "No running Orca Run/Dispatch for this repository other than the recorded coordinating Run."],
    "verification": ["git status --short shows no tracked changes; git branch --show-current prints feat/native-workflows-coordinator-bot.", "orca orchestration worker-list shows no active worker for this repo; record checked IDs."]
  },
  {
    "id": "capture-baseline",
    "title": "Record rollback baseline counts and published selector copies",
    "blocked_by": ["commit-working-tree"],
    "allowed_files": ["plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/baseline.md"],
    "constraints": ["Read-only except the report file."],
    "acceptance": ["Report lists baseline orca files (6), current count, baseline projection orca list (40), baseline preflight locations, HEAD sha, tool versions and published orchestration-mode.cjs paths."],
    "verification": ["Report commands rerun give the same output."]
  }
]
```

- [x] <!-- evcrate-task:commit-working-tree --> Commit pending changes, settle Orca dispatches, branch
- [x] <!-- evcrate-task:capture-baseline --> Record baseline counts

## Next
Phase 02.
