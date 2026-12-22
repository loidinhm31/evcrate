# Merge risk: project-bot template kit (phase 01), review cycle 2

## Diff scope

- Working tree against `origin/develop` = `HEAD` = `19924b82`: 8 untracked files under `bots/orca/project-bot/`. No tracked change.
- Also edited: prose in untracked `plans/261213-2319-orca-project-bot-implementor/phase-04-coordinator-kit-edits.md`.
- Base: plan diff base (amendment A12), not `origin/HEAD` = `main`.
- Previous card: `merge-risk-261214-orca-project-bot-phase-01.md` (before fixes).

## Visual

```mermaid
flowchart LR
  H[Handoff] --> I[Intake: all fields + toplevel/branch/head/status]
  I --> M[Implement + verify] --> C[commit -F] --> R[reply]
  R -->|fix| A[contains check, add, amend --no-edit]
  R -->|needs-decision| D["decision reply: no contains check (W5)"]
  I -->|resume in new chat, no commit yet| X["'amend the commit at head-sha' = base (W1)"]
```

## Card

**Merge risk: medium**

**Alignment:** 👀 decent
- Phase 01 criteria pass (`evc-tester`, final).
- `README.md` restore no longer copies `SOUL.md`/`MEMORY.md` back, departing from amendment A11 wording; no-subagent rule is an added choice.

**Impact:** 👀 medium
- New folder only, not shipped (no tracked diff against `develop`).
- Content instructs an agent that commits and runs shell commands; only the final report is told to use `--body-file` (`SKILL.md:22,101,106,110`).

**Verification:** 👀 decent
- `npm run build` exit 0; `npm test` exit 0, 859 pass, 0 fail, 2 skipped. Static kit checks pass.
- Commit and amend sequence exercised in scratch repos. No bot has run the skill (phases 3 and 7).

**Rollback cost:** ✅ low
- Delete `bots/orca/project-bot/`; nothing installed.

**Error detection:** 👀 decent
- W1 (`SKILL.md:102`): amending the base commit still passes the one-commit and diff checks (reproduced by reviewer).
- Coordinator-side verification is phase 04, not written.

## Evidence

| Claim | Evidence |
|---|---|
| Scope | `git diff --stat origin/develop --` empty; 8 untracked kit files |
| Tests | `evc-tester` terminal report after fixes: PASS |
| Cycle 1 defects fixed | `evc-code-reviewer` cycle 2: 8/10, no critical; C1-C4 fixed |
| Open warnings W1-W5 | Same report |

No mitigation applied (assess-only).

## Unresolved questions

1. Does `orca bot memory forget --bot` accept the folder name or only the display name?
2. Can the bot `reply` to a `reply` message (approval turn)?

Both are for the phase 7 smoke test.
