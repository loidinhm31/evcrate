# Merge risk: orca project-bot, phase 02, review cycle 2

## Scope

- Working tree vs merge base `7292b6e5` (`origin/main`). HEAD `3c59d0ac`.
- Range = 29 earlier commits (8070 tracked files changed, includes the kit README edit) + 32 untracked new files (16 source, 11 test, 5 fixture).
- Inspected: phase 02 files. The 29 earlier commits were not reviewed here (evidence gap).

## Visual

```mermaid
flowchart LR
  U[update] --> D{SOUL.md markers readable?}
  D -->|no| S[conflict, even with --force]
  D -->|yes| M[merge block by block]
  M --> B[backup] --> W[write files + manifest]
  B2[status / list] --> E[per-bot state + error detail]
  C[CLI, phase 3] -.not wired yet.-> U
```

## Card

**Merge risk: high**

**Alignment:** 👀
- Five phase tasks implemented; five modules beyond the plan's list, split for the <200 LOC rule (largest `src/bots/bot-apply-transaction.ts`, 143 lines).
- Merging to `main` also carries 29 commits outside this phase.

**Impact:** ⚠️
- `git diff --shortstat 7292b6e5`: 8070 files, mostly `artifacts/` (6986 tracked files).
- Phase 02 itself is contained: new files, not reachable from the CLI. Ships via `dist/**` (`package.json:80`). Once wired, it writes and deletes files in user bot homes.

**Verification:** 👀
- `evc-tester`: `npm run build` exit 0; bots tests 67/67 (twice, incl. `TZ=UTC`); `test:cli` 157 pass / 1 Windows skip; `test:cutover` 7/7; `test:release` 21/21. After one tightened assertion, bots tests 67/67 again.
- Reviewer reproduced two defects no test covers (error detail, quoted marker).
- No run against a live Orca bot (phase 07).

**Rollback cost:** 👀
- Phase 02 is deletable new files plus a README edit.
- Branch merge brings the artifact files into history; a revert does not remove them from the repository.

**Error detection:** 👀
- A manifest error without `detail` is dropped from `list`/`status` (`src/bots/bot-inventory.ts:32-34,53,73`); the same path can report a bot as `current` after a failed inspection (`:42`, `:82`).
- `ROLLBACK_FAILED` drops the original error (`src/bots/bot-apply-transaction.ts`).

Phase 02 files alone grade **medium**; the `high` comes from the branch-wide range.

## Evidence

| Claim | Source |
|---|---|
| Base and range | `git merge-base origin/main HEAD`; `git diff --shortstat` |
| Build and tests | `evc-tester` terminal report, 2026-12-14; rerun of `node --test tests/bots/*.test.mjs` |
| Defects | `evc-code-reviewer` terminal report, cycle 2, score 8/10; lines confirmed by `grep` |
| Quoted-marker defect | `src/bots/bot-drift.ts:21` (`indexOf` matches mid-line); reviewer repro |

## Unresolved questions

1. Is `main` the intended merge target? If the branch merges elsewhere, re-assess with that base.
2. Are the `artifacts/` files meant to reach `main`?
