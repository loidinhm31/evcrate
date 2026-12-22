# Phase 05: Docs — orca-bot-architecture + links and summaries

## Context links
- [plan](./plan.md) · [ADR](../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) D2, §4.1–4.4, §6 gate 1
- [design brief](./reports/design-brief.md) F1–F8 (doc must match frozen interfaces) + Amendments A1–A12 + Validation V3 (changelog condense), docs evidence (`docs/system-architecture.md` 786/800 LOC)
- Inputs (read-only): phase 3 CLI (`src/cli/bots-arguments.ts`, `src/cli/bots-command.ts`), phase 4 kit reference `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`, `bots/orca/project-bot/README.md`

## Overview
Priority P2 · Pending · 2h. Writer: `evc-docs-manager`. New `docs/orca-bot-architecture.md` is the permanent home of the 3-pattern rule and the bots CLI/template lifecycle; other docs get short links/entries only.

## Key insights
- `docs.maxLoc` 800: `docs/system-architecture.md` at 786 → link ≤3 lines. `docs/project-changelog.md` 875 LOC, `docs/project-changelog-archive.md` 799 LOC (V3): condense oldest archive entries (owner accepts detail loss), move oldest changelog entries verbatim to the archive, then add the short entry; both ≤800 after. Entries are `### <date> — <title>` headings.
- Docs describe shipped behavior: write from actual phase 3/4 files, not from the ADR alone; flag any mismatch to the coordinator instead of papering over it.
- Q3 permission mode unknown until phase 7 → placeholder subsection "Orca permission mode (pending live smoke)"; phase 7 fills it.

## Requirements
`docs/orca-bot-architecture.md` (≤800 LOC, target ~250):
1. Purpose + hub-and-spoke overview (D1) with a small diagram (text/mermaid).
2. 3-pattern lifecycle matrix (ADR §4.1) incl. `/evc-cmd-review-x-risk` (A for `--assess-only`, B for mitigation).
3. "Adding a New `evc-cmd-*` Lifecycle": (1) classify A/B/C, (2) add concise `workflow-map.md` entry citing canonical command section, (3) declare owner gates, (4) verify with dry-run + smoke test.
4. Step 2 state machine (ADR §4.2 steps 1–6) as a summary table linking the coordinator reference (no duplication of full commands beyond the key ones).
5. Hybrid fallback (D4), discovery (D5 as amended by A10: `evcrate bots status --all --json` `project.id` → `orcaBotName` + Coordinator MEMORY line; SOUL tag cross-check only; address `bot:<orcaBotName>`, A4), memory taxonomy + parallel read-only + wrap-up (§4.4).
6. Template lifecycle + CLI: F6 grammar (incl. install `--force`, A2), F4 manifest (`bot.orcaBotName`, A4), F5 registry/discovery (orphans listed, excluded from `--all`, never resolved by `--name`; `identity-mismatch` → `IDENTITY_MISMATCH`, A9), `templateHash` covers `managed` array; target allowlist (A8), update modes (F1 `managed`, D8), install conflict on customised `SOUL.md`/existing tracked files (A2), drift/`--force`/backup/rollback (F7–F8; per-file CAS, our-hash-only restore, created-dir cleanup, prunes backed up, exclusive backup dir; A3/A5/A11), **run `--apply` only while the bot is idle** (A3), manual restore recipe from `backup.json` (A11), exit codes, never-touched files, template id `orca-project-bot` (A6), `orca-coordinator` unsupported (Q1), Orca-created `bot.json` required (Q2).
7. Orca permission mode placeholder (phase 7).

Other docs:
- `docs/system-architecture.md`: ≤3 added lines linking the new doc (result ≤800 LOC).
- `README.md`: CLI reference gains `evcrate bots` lines; "Coordinator bot routing" area gets a 1–3 line pointer to project bots + new doc; Documentation map row.
- `docs/codebase-summary.md`: `src/bots/` module list (one line each), `bots/orca/project-bot/` kit, `tests/bots/`.
- `docs/project-changelog-archive.md` + `docs/project-changelog.md` (V3): (1) condense oldest archive entries: merge each per-release bullet list into one-line summary keeping heading (version/date) and key change; no entry removed; (2) move oldest changelog entries verbatim (bottom of `## Unreleased`, above `## Historical entries`) to the top of the archive; (3) add `## Unreleased` dated entry `2026-12-14 — feat(bots): project-bot template kit and evcrate bots CLI` (≤8 lines; no unverified live claims). Both files ≤800 LOC.

## Architecture
Documents F1–F8 and D1–D8; no code. Single source: details in `docs/orca-bot-architecture.md`; others link.

## Related code files
Create: `docs/orca-bot-architecture.md`.
Modify: `docs/system-architecture.md`, `README.md`, `docs/codebase-summary.md`, `docs/project-changelog.md`, `docs/project-changelog-archive.md`.

## Implementation steps

### Task: docs-orca-bot-architecture
1. Read phase 3/4 outputs; draft sections 1–7; verify each CLI line against `tests/cli/bots-arguments.test.mjs` matrix and each Orca command against the coordinator reference.
2. `wc -l` ≤800; relative links resolve.

### Task: docs-links-readme-changelog
1. Add the link/entries listed above; keep `docs/system-architecture.md` ≤800 LOC.
2. Before edits: record `wc -l` and the sorted `^### ` heading list of both changelog files (scratch file outside repo).
3. Condense oldest archive entries (V3) until archive + moved entries fit ≤800; move oldest changelog entries verbatim; add the new entry (verified scope only, live smoke pending).
4. After: `wc -l` both ≤800; sorted union of `^### ` headings across both files equals the before list (count and text); spot-check condensed entries keep date/version + key change.

## Todo list

```evcrate-tasks
[
  {
    "id": "docs-orca-bot-architecture",
    "title": "Create docs/orca-bot-architecture.md with 3-pattern matrix, lifecycle procedure, state machine and bots CLI",
    "blocked_by": ["coordinator-skill-and-workflow-map", "bots-kit-integration-test"],
    "allowed_files": ["docs/orca-bot-architecture.md"],
    "constraints": ["<=800 LOC; describe shipped behavior from phase 3/4 files; flag mismatches instead of inventing.", "No personal data, bot IDs or local paths beyond placeholders."],
    "acceptance": ["Documents idle-bot precondition, install --force, orcaBotName addressing, status --all discovery, orphan/identity-mismatch, CAS/rollback rules and manual restore recipe (A2-A5, A9-A11).", "Contains 3-pattern matrix incl. /evc-cmd-review-x-risk, the 4-step Adding a New evc-cmd-* Lifecycle procedure, Step 2 state machine summary, fallback/discovery/memory, template lifecycle + CLI + exit codes, permission-mode placeholder."],
    "verification": ["wc -l docs/orca-bot-architecture.md <=800; git diff --check clean; link check of relative links; reviewer cross-checks CLI lines against tests/cli/bots-arguments.test.mjs."]
  },
  {
    "id": "docs-links-readme-changelog",
    "title": "Link new doc from system-architecture and README; update codebase-summary and changelog",
    "blocked_by": ["docs-orca-bot-architecture", "coordinator-soul-seed-readme"],
    "allowed_files": ["docs/system-architecture.md", "README.md", "docs/codebase-summary.md", "docs/project-changelog.md", "docs/project-changelog-archive.md"],
    "constraints": ["system-architecture.md addition <=3 lines and file stays <=800 LOC.", "Changelog entry <=8 lines, no live-smoke claims.", "V3: condense only the oldest archive entries; moved changelog entries copied verbatim; no release/version heading dropped."],
    "acceptance": ["system-architecture and README link docs/orca-bot-architecture.md; README CLI reference lists evcrate bots; codebase-summary lists src/bots modules and the kit; changelog Unreleased entry present.", "docs/project-changelog.md and docs/project-changelog-archive.md each <=800 lines; every release/version heading present before is present across the two files; condensed entries keep version, date and key change (V3)."],
    "verification": ["wc -l docs/system-architecture.md docs/project-changelog.md docs/project-changelog-archive.md each <=800; git diff --check clean; git diff --stat limited to five files.", "grep -h ^### on both changelog files, sorted, before vs after: identical count and text (V3); reviewer read-through of condensed entries."]
  }
]
```

- [ ] <!-- evcrate-task:docs-orca-bot-architecture --> Create docs/orca-bot-architecture.md with 3-pattern matrix, lifecycle procedure, state machine and bots CLI
- [ ] <!-- evcrate-task:docs-links-readme-changelog --> Link new doc from system-architecture and README; update codebase-summary and changelog

## Success criteria
- ADR §6 gate 1 met; docs match shipped CLI/kit; no touched doc over 800 LOC, incl. both changelog files (V3).

## Failure / rollback
- Revert the four modified docs, delete the new doc. Content mismatch found later reopens the doc task.

## Security
- No secrets/PII; examples use placeholders (`<bot-name>`, `<project-id>`).

## Risks
- Doc drift vs code → written after phase 3/4; reviewer cross-check.
- Changelog cap → V3 condense + verbatim move; heading-list diff guards against lost releases.

## Next steps
- Phase 6 gates; phase 7 fills the permission-mode subsection.
