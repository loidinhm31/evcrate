# Merge risk: orca project-bot, phase 03, review cycle 2

## Scope

- Working tree vs merge base `7292b6e5` (`origin/main`, same commit as local `main`). HEAD `c46d325e`.
- Range = 31 earlier commits (`git diff --shortstat`: 8109 tracked files) + 11 phase 03 files (6 modified, 5 untracked).
- Inspected: phase 03 files. The earlier commits were not reviewed here (evidence gap).
- Alignment context: `plans/261213-2319-orca-project-bot-implementor/plan.md`.

## Visual

```mermaid
flowchart LR
  A[evcrate bots ...] --> P[arguments + bots-arguments]
  P --> D[dispatch] --> C[bots-command]
  C --> L[src/bots library, phase 02]
  L --> H[(bot homes + state dir)]
  C --> O[output: JSON or text]
  K[package.json files] -->|ships| T[bots/orca kit]
```

```diff
 evcrate
+└── bots
+    ├── list | status (--name | --all)
+    └── install | update (--dry-run | --apply, --force)
```

## Card

**Merge risk: medium**

**Alignment:** 👀
- All four phase 03 tasks done. One additive payload field, `orcaBotName` on install/update (`src/cli/bots-command.ts`), goes beyond F7.
- Merging to `main` also carries 31 commits, mostly outside this phase.

**Impact:** ⚠️
- Branch range is 8109 files; 6986 are under `artifacts/`, added by the earlier commit `f83cf346`.
- Phase 03 alone is contained: new `bots` command, small hooks in the shared parser, dispatch and renderer. It makes the phase 02 write and delete paths reachable from the CLI and adds `bots/orca/**` to the published package.

**Verification:** 👀
- `evc-tester` after the fixes: build exit 0; `test:cli` 174 pass, 0 fail, 1 Windows-only skip; `test:bots` 75/75; `git diff --check` clean.
- Cycle 1 `release:check` exit 0 and temp-home smoke; not rerun after the renderer change.
- Not run: full `npm test`, `distribute:check`, a live TTY, a live Orca bot.

**Rollback cost:** 👀
- Phase 03 is revertible code. Bot files already written by `--apply` stay; backups are under the state dir.
- A revert of the branch merge does not remove the `artifacts/` files from git history.

**Error detection:** ✅
- Text output now prints the backup path and the per-bot error (`src/cli/output.ts`, `botsText`), each covered by a test in `tests/cli/bots-cli.test.mjs`.

The branch-wide range drives the `Impact` verdict; phase 03 files alone are contained.

## Evidence

| Claim | Source |
|---|---|
| Base and range | `git merge-base origin/main HEAD`; `git diff --shortstat` |
| `artifacts/` origin | `git log 7292b6e5..HEAD -- artifacts/extracted-candidate` |
| Build and tests | `evc-tester` terminal report, 2026-12-14; later `npm run test:cli` rerun |
| Review | `evc-code-reviewer` cycle 2, 10/10, 0 critical, 0 warnings |

## Unresolved questions

1. Is `main` the intended merge target? If the branch merges elsewhere, re-assess with that base.
2. Are the `artifacts/` files meant to reach `main`?
3. `printable` passes U+2028 and bidi override characters through to the terminal. Harden now or later?
