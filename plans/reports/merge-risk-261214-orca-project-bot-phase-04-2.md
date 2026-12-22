# Merge risk: phase 04, coordinator kit (cycle 2)

Scope: working tree against base `ade836cb`, 5 modified + 1 new Markdown file under `bots/orca/coordinator/`. Alignment source: `phase-04-coordinator-kit-edits.md`. Cycle 1: `merge-risk-261214-orca-project-bot-phase-04.md`.

## Visual

```mermaid
flowchart LR
  Q{project bot current, mode not native?} -- no --> W[normal worker route]
  Q -- yes --> T[bare worktree] --> H[handoff] --> R[reply] --> V[verify by status] --> M[merge after step 5 approval] --> U[memory wrap-up]
```

## Card

**Merge risk: medium**

**Alignment:** decent 👀
- W1-W5, W7, W9 fixed; W8 leaves merge authorization unclear (`workflow-map.md:61`, `:76-77`).

**Impact:** medium 👀
- Instructions drive merge, `reset --keep`, worktree removal; under `code, auto` the merge gate is ambiguous (`workflow-map.md:61`).

**Verification:** decent 👀
- `evc-tester` retest: build, `test:bots` 75/75, package smoke 3/3, links, `actor-ok`, snapshot pathspecs. No live Orca run.

**Rollback cost:** low ✅
- Markdown only; no installed bot changed (`git diff --stat ade836cb`).

**Error detection:** decent 👀
- A decision `reply` that does not wake the bot stalls silently (`project-bot-implementor.md:138-142`).

## Evidence

| Claim | Evidence |
|---|---|
| Review | `evc-code-reviewer` cycle 2: 8.5/10, 0 critical, N1 + W6 open, N2-N6 suggestions |
| Tests | `evc-tester` cycle 2 terminal report, 5/5 |
| Diff check | `git diff --check` exit 0 |

## Unresolved questions

- `code, auto` with a project bot: does the auto request authorize the merge?
- Does a decision `reply` wake the bot? Phase 7 live test.
- `README.md:115` cites `docs/orca-bot-architecture.md`, written only in later phases.
