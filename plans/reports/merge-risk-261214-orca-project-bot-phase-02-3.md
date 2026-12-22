# Merge risk: orca project-bot, phase 02, review cycle 3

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
  W -->|error| X[rollback, keeps cause]
  C[CLI, phase 3] -.not wired yet.-> U
```

## Card

**Merge risk: high**

**Alignment:** 👀
- Five phase tasks implemented; extra modules and one extra test beyond the plan's list; kit README edit is outside the phase's "src/bots, tests only" criterion.
- Merging to `main` also carries 29 commits outside this phase.

**Impact:** ⚠️
- `git diff --shortstat 7292b6e5`: 8070 files, mostly `artifacts/` (6986 tracked files).
- Phase 02 itself is contained: new files, not reachable from the CLI. Ships via `dist/**` (`package.json:80`). Once wired, it writes and deletes files in user bot homes.

**Verification:** 👀
- `evc-tester`: `npm run build` exit 0; bots tests 70/70 (twice, incl. `TZ=UTC`); `test:cli` 157 pass / 1 Windows skip. After one tightened assertion, bots tests 70/70 again.
- Reviewer: 238 manifest mutations through `list`/`status`, none threw.
- No run against a live Orca bot (phase 07); no CLI end-to-end (phase 03).

**Rollback cost:** 👀
- Phase 02 is deletable new files plus a README edit.
- Branch merge brings the artifact files into history; a revert does not remove them from the repository.

**Error detection:** 👀
- `identity-mismatch` carries no reason when `bot.json` is corrupt (`src/bots/bot-inventory.ts:70-72`).
- `update --all` errors other than manifest errors do not name the bot (`src/bots/bot-operations.ts`).

Phase 02 files alone grade **medium**; the `high` comes from the branch-wide range.

## Evidence

| Claim | Source |
|---|---|
| Base and range | `git merge-base origin/main HEAD`; `git diff --shortstat` |
| Build and tests | `evc-tester` terminal report, 2026-12-14; rerun of `node --test tests/bots/*.test.mjs` |
| Open warnings | `evc-code-reviewer` terminal report, cycle 3, score 9/10 |
| README recovery step | `bots/orca/project-bot/README.md:81` |

## Unresolved questions

1. Is `main` the intended merge target? If the branch merges elsewhere, re-assess with that base.
2. Are the `artifacts/` files meant to reach `main`?
3. An Orca rename with the same ID leaves `status` at `current` with the old bot name until `update --apply`. Accept, or document in phase 05?
4. A broken `.bak-*` copy blocks `update --all` (fails closed). Intended?
