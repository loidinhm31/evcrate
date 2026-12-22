# Merge risk: project-bot template kit (phase 01), review cycle 3

## Diff scope

- Working tree against `origin/develop` = `HEAD` = `19924b82`: 8 untracked files under `bots/orca/project-bot/`. No tracked change.
- Also edited: prose in untracked `plans/261213-2319-orca-project-bot-implementor/phase-04-coordinator-kit-edits.md`.
- Base: plan diff base (amendment A12), not `origin/HEAD` = `main`.
- Earlier cards: `merge-risk-261214-orca-project-bot-phase-01.md`, `-2.md`.

## Visual

```mermaid
flowchart LR
  H[Handoff] --> I[Intake] --> M[Implement + verify] --> C[One commit] --> R[reply]
  R --> F{follow-up}
  F -->|fix / resume| A[contains check, commit or amend]
  F -->|needs-decision approved| D[apply, verify, amend]
  D -.->|interface change| X["checklist: 'interfaces unchanged' fails"]
```

## Card

**Merge risk: medium**

**Alignment:** 👀 decent
- Phase 01 criteria pass (`evc-tester`).
- `README.md` restore no longer copies `SOUL.md`/`MEMORY.md` back (departs from amendment A11 wording); no-subagent rule is an added choice.

**Impact:** 👀 medium
- New folder only, not shipped (`git diff --stat origin/develop` empty).
- Content instructs an agent that commits and runs shell commands.

**Verification:** 👀 decent
- Full run before the wording fixes: build and `npm test` exit 0, 859 pass, 0 fail, 2 skipped; no code changed since. Scoped kit re-test 17/17 PASS.
- Amend and containment checks exercised in scratch repos. No bot has run the skill (phases 3 and 7).

**Rollback cost:** ✅ low
- Delete `bots/orca/project-bot/`; nothing installed.

**Error detection:** 👀 decent
- `references/verification-checklist.md:10` would fail an approved interface change and end in `blocked` (visible, not silent).
- Coordinator-side verification is phase 04, not written.

## Evidence

| Claim | Evidence |
|---|---|
| Scope | `git diff --stat origin/develop --` empty; 8 untracked kit files |
| Tests | `evc-tester` terminal reports: full run, then 17/17 scoped |
| Review | `evc-code-reviewer` cycle 3: 9/10, no critical, 1 warning, 4 suggestions |

No mitigation applied (assess-only).

## Unresolved questions

1. Does Orca keep lines the bot adds to `MEMORY.md` by editing the file during wrap-up?
2. Can the bot `reply` to a `reply` message (approval turn)?

Both are for the phase 7 smoke test.
