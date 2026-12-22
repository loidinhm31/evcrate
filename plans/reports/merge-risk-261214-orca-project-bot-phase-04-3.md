# Merge risk: phase 04, coordinator kit (cycle 3)

Scope: working tree against base `ade836cb`, 5 modified + 1 new Markdown file under `bots/orca/coordinator/`. Alignment source: `phase-04-coordinator-kit-edits.md`. Earlier: `merge-risk-261214-orca-project-bot-phase-04.md`, `-2.md`.

## Visual

```mermaid
flowchart LR
  Q{project bot current, mode not native?} -- no --> W[normal worker route]
  Q -- yes --> T[bare worktree] --> H[handoff] --> R[reply] --> V[verify, test, review] --> O[owner OKs merge] --> F[finalize, memory wrap-up]
```

## Card

**Merge risk: medium**

**Alignment:** good ✅
- Review findings fixed; merge needs owner OK in every lifecycle (`workflow-map.md:61`, `:81`).

**Impact:** medium 👀
- Instructions drive merge, `reset --keep`, worktree removal (`project-bot-implementor.md:146-160`).

**Verification:** decent 👀
- `evc-tester` cycle 3: build, `test:bots` 75/75, package smoke 3/3, links, `actor-ok`, `reply` flags. No live Orca run until phase 7.

**Rollback cost:** low ✅
- Markdown only; no installed bot changed (`git diff --stat ade836cb`).

**Error detection:** decent 👀
- A decision `reply` that does not wake the bot stalls silently (`project-bot-implementor.md:138-144`).

## Evidence

| Claim | Evidence |
|---|---|
| Review | `evc-code-reviewer` cycle 3: 9/10, 0 critical, W6 open, 1 suggestion |
| Tests | `evc-tester` cycle 3, 6/6 pass |
| Diff check | `git diff --check` exit 0 |

## Unresolved questions

- Does a decision `reply` wake the bot? Phase 7 live test.
- `README.md:115` cites `docs/orca-bot-architecture.md`, not yet written (later phase).
