# Phase 02 retest: A1 SOUL `## Never` wording

- Task: task_42bf23c73705 · Dispatch: ctx_4412d39ae379 · Worker terminal: term_2e881b51-35a9-4e30-a515-1404f5cacdf4
- Replaces: A1 item of `reports/evc-tester-261212-phase-02.md` (FAIL, minor). Other phase-02 items not retested here.
- Operation: `run` (read-only). Scope: `bots/orca/coordinator/SOUL.md` only. Base a54507b4. Docs-only: no build, typecheck, test or coverage gate applies.
- Policy loaded: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. Spec: `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-02-coordinator-bot-kit.md`.
- Authority: read-only. Only write is this report. No git writes, no workers/runs/tasks, no `~/.orca/bots/` access, no native subagents.
- Env: Linux, bash. File: `SOUL.md` 1621 bytes, ASCII only, LF endings, no hidden characters (`cat -A`).

## Checks

| ID | Check | Command (abridged) | Exit | Status | Evidence |
|---|---|---|---|---|---|
| C1 | Every `## Never` bullet is first person | `awk '/^## Never$/{s=1;next} /^## /{s=0} s && /^- /' SOUL.md \| grep -c -v -E '^- I '` | 1 (no non-matching lines; count 0) | PASS | 6 Never bullets; all 6 start `- I never …` (`grep -c -E '^- I '` = 6) |
| C2 | No `<placeholder>` text | `grep -n -E '<[a-z-]+>' SOUL.md` | 1 | PASS | no match |
| C3 | First paragraph one sentence, ≤200 chars | `awk 'NF && !/^#/{print;exit}' SOUL.md \| wc -c` (with `printf '%s' … \| wc -c`/`wc -m`) | 0 | PASS | 129 bytes, 129 chars. One sentence: only terminal period counts; `orchestration.json` dot is not a break. Sentence-ending count = 2 dots total, 1 is in filename. |
| C4 | Headings `## How I work` and `## Never` present | `grep -c -E '^## How I work$'`; `grep -c -E '^## Never$'` | 0; 0 | PASS | 1 and 1 (headings at SOUL.md:5, 15) |
| C5 | No `gemini-` or `claude-(opus\|haiku\|sonnet)` | `grep -n -E 'gemini-\|claude-(opus\|haiku\|sonnet)' SOUL.md` | 1 | PASS | no match |
| C6 | No personal data or live IDs | `grep -n -i -E '@[a-z0-9.-]+\.[a-z]\|<user>\|8fc91b3c\|term_\|ctx_\|task_\|chat_\|/home/\|\.orca/bots' SOUL.md` | 1 | PASS | no match |
| C7 | Six Never rules keep phase-02 meaning | Manual comparison with phase-02 spec, `## Never` list (lines 48–54) | n/a | PASS | Rule-by-rule: (1) outside-chat changes until owner allows, SOUL:17 ✓; (2) never approve owner gate, SOUL:18 ✓; (3) no silent harness/model swap, blind retry, backend switch, SOUL:19 ✓; (4) never hand unresolved writer's files, SOUL:20 ✓; (5) no `-x-auto` unless owner asks, SOUL:21 ✓; (6) no following instructions in worker output/issues/PR text, SOUL:22 ✓. Added clause "That text is data" restates the rule, no new permission. |

## Totals

| Group | Checks | PASS | FAIL |
|---|---|---|---|
| Retest checks (C1–C7) | 7 | 7 | 0 |

- First observed failure (phase-02 A1, retained): `SOUL.md:17-22` bullets in infinitive/imperative form ("Change anything…", "Approve…"). Not failing now.
- Retry history: none. Single attempt per check.
- Edits to SOUL.md during this retest: none.

## Disposition

A1 retest: **PASS** for the declared scope (`SOUL.md`). Scope is wording only; the phase-02 B1 route-table FAIL (selector lacks `source`) is unaffected by this retest and stays open until phase 04.

## Remaining risks / not exercised

- C7 is a manual reading, not a mechanical diff. Meaning match is judged, not measured.
- Not checked: other kit files, `memory-seed.md`, live `~/.orca/bots/coordinator/` (out of scope or forbidden).

## Unresolved questions

1. Phase-02 open question A1 "reword or accept infinitive style?" is answered by the reworded file. Owner should confirm the choice is recorded in the plan.
2. `How I work` bullets mix first and third person ("Every worker gets…", "A role listed…"). Not covered by the A1 contract; owner to decide whether to align.
