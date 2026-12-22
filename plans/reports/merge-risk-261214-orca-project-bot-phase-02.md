# Merge risk: orca project-bot, phase 02 (`src/bots/`)

## Scope

- Working tree vs merge base `7292b6e5` (`origin/main`, same as local `main`). HEAD `3c59d0ac`.
- Range = 29 earlier commits (8070 tracked files changed) + phase 02: 32 untracked new files (16 source, 11 test, 5 fixture).
- Inspected: phase 02 files. The 29 earlier commits were not reviewed here (evidence gap).

## Visual

```mermaid
flowchart LR
  T[bot template] --> P[install / update plan]
  M[bot manifest] --> P
  P -->|conflict| S[stop, nothing written]
  P -->|apply| B[backup] --> W[SOUL.md, MEMORY.md, skills, manifest] --> R[registry]
  W -->|error| X[rollback]
  C[CLI, phase 3] -.not wired yet.-> P
```

## Card

**Merge risk: high**

**Alignment:** 👀
- Five phase tasks implemented; five modules beyond the plan's list, split for the <200 LOC rule (largest `src/bots/bot-apply-transaction.ts`, 143 lines).
- `update --force` rewrites all of `SOUL.md` when markers do not parse (`src/bots/bot-update-plan.ts:30-32`); F2 keeps bytes outside markers untouched.
- Merging to `main` also carries 29 commits outside this phase.

**Impact:** ⚠️
- `git diff --shortstat 7292b6e5`: 8070 files, mostly `artifacts/` (6986 tracked files, added in `f83cf346`).
- Phase 02 itself is contained: new files, no importer outside `src/bots/` (grep, 0 matches). Ships via `dist/**` (`package.json` `files`). Once wired, it writes and deletes files in user bot homes.

**Verification:** 👀
- `evc-tester`: `npm run build` exit 0; `node --test tests/bots/*.test.mjs` 60/60 (twice, plus `TZ=UTC`); 13 existing suites, 0 failures, 2 environmental skips.
- Reviewer reproduced owner-text loss under `--force`, tampered-manifest prune, `status --all` failing on one bad bot; none has a test.
- No run against a live Orca bot (phase 07).

**Rollback cost:** 👀
- Phase 02 is deletable new files; no CLI reaches it yet.
- Branch merge brings ~6986 artifact files into history; a revert does not remove them from the repository.

**Error detection:** 👀
- Typed errors; `ROLLBACK_FAILED` carries the backup path (`src/bots/bot-apply-transaction.ts:116`).
- Corrupt manifest shows as `missing` with no detail (`src/bots/bot-inventory.ts:54`); one bad bot fails `status --all` (`src/bots/bot-inventory.ts:58-70`).

Phase 02 files alone would grade **medium**; the `high` comes from the branch-wide range.

## Evidence

| Claim | Source |
|---|---|
| Base and range | `git merge-base origin/main HEAD`; `git rev-list --count main..HEAD` = 29 |
| Build and tests | `evc-tester` terminal report, 2026-12-14 |
| Defects | `evc-code-reviewer` terminal report, score 7/10, repro scripts in session scratchpad |
| No importers | `grep` over `src/**/*.ts` excluding `src/bots/` |

## Unresolved questions

1. Is `main` the intended merge target? If the branch merges elsewhere, re-assess with that base.
2. Are the `artifacts/` files from `f83cf346` meant to reach `main`?
3. Should `--force` ever replace text outside managed blocks?
