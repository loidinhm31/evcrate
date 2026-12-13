# Merge risk: project-bot template kit (phase 01)

## Diff scope

- Working tree against `origin/develop` = `HEAD` = `19924b82`: 8 untracked files under `bots/orca/project-bot/`. No tracked change.
- Base choice: the command default (`origin/HEAD` = `main`, `7292b6e5`) pulls in 8048 files already on `develop`. Used the plan's diff base instead (amendment A12).
- Excluded: untracked plan folders and reports (context only).
- Alignment context: `plans/261213-2319-orca-project-bot-implementor/phase-01-project-bot-template-kit.md`.

## Visual

```mermaid
flowchart LR
  H[Coordinator handoff] --> I[Intake checks]
  I --> M[Implement + verify]
  M --> C[One local commit] --> R[reply]
  R --> F{Fix needed}
  F -->|same chat| A["amend: no git add, no --no-edit (C1)"]
  F -->|new chat| N["handoff lacks fields + head SHA (C4)"]
  W[Wrap-up turn] --> G["forget --fact double-quoted (C2)"]
  U[Uninstall / restore] --> D["copies MEMORY.md, SOUL.md back (C3)"]
```

## Card

**Merge risk: medium**

**Alignment:** 👀 decent
- Layout, `template.json` and reply contract match phase 01 (tester: all criteria PASS).
- Phase asks for a working fix loop; `SKILL.md:79` does not give one.

**Impact:** 👀 medium
- New folder only; not in `package.json#files`, no `src/bots` yet.
- Content instructs an agent that commits and runs shell commands; `references/memory-protocol.md:33` allows command substitution from fact text.

**Verification:** ⚠️ poor
- `npm run build` exit 0; `npm test` exit 0, 859 pass, 0 fail, 2 skipped. No test exercises the kit.
- Reviewer reproduced the amend failure in a scratch repo (`SKILL.md:79`).
- No bot has followed the skill; install and smoke tests are phases 3 and 7.

**Rollback cost:** ✅ low
- Untracked new files; deleting `bots/orca/project-bot/` reverts. Nothing installed (`git diff --stat origin/develop` empty).

**Error detection:** 👀 decent
- With an editor that exits 0, amend keeps the old content and `references/verification-checklist.md:19` still lets the bot report `done`.
- Coordinator-side verification that would catch it is phase 04, not written.

## Evidence

| Claim | Evidence |
|---|---|
| Scope | `git diff --stat origin/develop --` empty; `git status --short --untracked-files=all` |
| Not shipped yet | no `bots` entry in `package.json`; `src/bots` absent |
| Tests | `evc-tester` run, log in session scratchpad; README flag edits came after it |
| Defects C1-C4 | `evc-code-reviewer` report, score 6/10; `SKILL.md:77-81`, `memory-protocol.md:33`, `README.md:109-114`, `reply-and-handoff.md:35` |

No mitigation applied (assess-only).

## Unresolved questions

1. Bar the project bot from all native subagents, or only a second implementer?
2. May a fix be amended after the Coordinator merged the commit, or must it be a new branch?
