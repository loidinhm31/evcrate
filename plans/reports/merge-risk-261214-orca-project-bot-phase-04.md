# Merge risk: phase 04, coordinator kit

Scope: working tree against base `ade836cb` (phase 04 only; phases 1–3 reviewed separately), 5 modified files + 1 new, Markdown only. Alignment source: `plans/261213-2319-orca-project-bot-implementor/phase-04-coordinator-kit-edits.md`.

## Visual

```mermaid
flowchart LR
  C[Coordinator: code step] --> Q{Pattern B and project bot current?}
  Q -- no --> W[orchestration.json worker, unchanged]
  Q -- yes --> T[bare worktree] --> H[handoff, chat new] --> R[reply] --> V[verify, test, review] --> M[owner OK, merge] --> U[memory wrap-up]
  Q -- "owner asks or approves" --> F[fallback worker + memory excerpt]
```

## Card

**Merge risk: medium**

**Alignment:** decent 👀
- Discovery does not drop `orphan` entries first as amendment A10 requires (`project-bot-implementor.md:18-24`).
- Mitigation allows a `question` route the bot kit never uses (`project-bot-implementor.md:126`, `workflow-map.md:55`).

**Impact:** medium 👀
- Changes Coordinator instructions that drive merge, `reset --keep` and worktree removal; shipped through `bots/orca/**`. Owner gates kept (`project-bot-implementor.md:136-150`).

**Verification:** decent 👀
- `evc-tester`: build exit 0, `test:bots` 75/75, package smoke 3/3, links, flags, `actor-ok` all pass.
- No live Orca run; the flow itself is unexercised until phase 7. Review found false-stop paths (`project-bot-implementor.md:100-112`).

**Rollback cost:** low ✅
- `git diff --stat ade836cb`: 5 Markdown files plus 1 new; no installed bot changed until phase 7.

**Error detection:** decent 👀
- Failed checks stop and ask the owner. A decision `reply` that does not wake the bot would stall silently (`project-bot-implementor.md:126-132`).

## Evidence

| Claim | Evidence |
|---|---|
| Structural checks | `evc-tester` terminal report, 7/7 |
| Review | `evc-code-reviewer`: 7/10, 0 critical, 9 warnings, 5 suggestions |
| Diff check | `git diff --check` exit 0 |
| CLI on this shell | `which evcrate`: not found |

## Unresolved questions

- Does a `reply` to the bot's own reply wake it?
- Does Orca memory upkeep edit `MEMORY.md` during a handoff (false checksum mismatch)?
- Does `--setup run` leave the new worktree dirty?
