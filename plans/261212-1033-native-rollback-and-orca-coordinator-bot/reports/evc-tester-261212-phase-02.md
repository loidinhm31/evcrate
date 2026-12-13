# Phase 02 verification: Orca coordinator bot kit

- Task: task_94a69d08cd7e · Dispatch: ctx_6652105e0046 · Worker terminal: term_511da9d3-4811-40db-b0c0-e0570b61e61e
- Operation: `run` (read-only). Scope: `bots/orca/coordinator/` (8 files, untracked on base a54507b4). Spec: `plans/261212-1033-native-rollback-and-orca-coordinator-bot/phase-02-coordinator-bot-kit.md`.
- Policy loaded: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`.
- Authority: read-only. Writes limited to this report and scratchpad temp files (`/tmp/claude-1000/s/540335295533/scratchpad/`). No kit edits, no `~/.orca/bots/` writes, no git writes, no workers/runs/tasks. `orca` used for `--help` and `agent-context --json` (local schema read) only. Orca mail: `worker_done` only.
- Env: Linux; node v26.13.1; `orca` at `~/.config/orca/cli/bin/orca`; `claude`, `omp`, `codex`, `agy` on PATH; `pi` and `evcrate` absent.
- Project gates: none apply to a docs-only kit. No build, typecheck, test or coverage run. No coverage numbers.

## Totals

| Group | Checks | PASS | FAIL |
|---|---|---|---|
| Spec verification commands | 9 | 9 | 0 |
| Success criteria | 7 | 7 | 0 |
| Acceptance items | 8 | 7 | 1 |
| Behaviour checks | 7 | 6 | 1 |
| Extra | 1 | 1 | 0 |
| **Total** | **32** | **30** | **2** |

## Failures

1. **A1 SOUL `## Never` not first person.** `bots/orca/coordinator/SOUL.md:17-22`. Bullets are infinitive/imperative ("Change anything...", "Approve..."), not "I ...". Acceptance asks first person. Minor wording; intent is clear.
2. **B1 route table vs selector output.** `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:24-26`. Selector returns `{"ok":true,"mode":"orca","worker":{...}}` with no `source` field. Every routed role therefore hits row 3 ("route but no `source`") and the kit stops. Expected until phase 04 adds `source`; no kit defect, but the kit cannot launch any role until then.

## Verification commands (spec)

| ID | Check | Command (abridged) | Exit | Status | Evidence |
|---|---|---|---|---|---|
| V1a | SOUL first paragraph ≤200 chars | `awk 'NF && !/^#/{print;exit}' SOUL.md \| wc -c` | 0 | PASS | 129 chars (`printf '%s' … \| wc -c`; `echo` form gives 130 with newline) |
| V1b | No `<placeholder>` in SOUL | `grep -n -E '<[a-z-]+>' SOUL.md` | 1 | PASS | no match |
| V2a | SKILL ≤150 lines; frontmatter keys exactly name, description | `wc -l`; awk frontmatter extract | 0 | PASS | 75 lines; keys `name`, `description` only |
| V2b | Six template headings | `grep -c -E '^## (Assignment\|Scope & Ownership\|Context Pack\|Execution Constraints\|Result Contract\|Actor Instructions)$'` | 0 | PASS | 6 |
| V2c | No model route values, 3 files | `grep -n -E 'gemini-\|claude-(opus\|haiku\|sonnet)'` on SKILL, workflow-map, template | 1 | PASS | no match |
| V3a | No PII, 2 reference files | `grep -n -i -E '@[a-z0-9.-]+\.[a-z]\|<user>\|8fc91b3c'` | 1 | PASS | no match |
| V3b | Harness rows cite installed files | `test -e` on 14 cited paths (see B5) | 0 | PASS | all exist |
| V4a | README paths exist | `test -e` on 9 paths | 0 | PASS | kit files, `.evcrate/orchestration.json`, `~/.evcrate/orchestration.json` all exist |
| V4b | README has no forget/rm/overwrite step for `memory/` or `MEMORY.md` | `grep -n -i -E 'forget\|overwrite\|delete\|remove\|rm '` | 0 | PASS | only `rm -rf …/skills/evc-orca-coordinator` (README:51, ability folder) and uninstall step (README:106). Memory untouched. |

## Success criteria (spec)

| ID | Criterion | Command / evidence | Exit | Status |
|---|---|---|---|---|
| S1 | 8 files, SKILL ≤150, no scripts | `find -type f` = 8; non-`.md` = 0; executable = 0; script extensions (`.sh .js .cjs .py .ts`) = 0 | 0 | PASS |
| S2 | SOUL: one-sentence purpose ≤200, `How I work`, `Never`, no placeholder | V1a/V1b; headings at SOUL.md:1, 5, 15 | 0 | PASS |
| S3 | No route values, whole kit | `grep -rn -E 'gemini-\|claude-(opus\|haiku\|sonnet)' bots/orca/coordinator` | 1 | PASS |
| S4 | No PII, whole kit | `grep -rn -i -E '@…\|<user>\|8fc91b3c' bots/orca/coordinator` | 1 | PASS |
| S5 | Template requires verbatim actor body; SKILL step 5 diff check | template:36-39; SKILL.md:29-33 (awk append + diff) | 0 | PASS |
| S6 | Risk: no permissions granted, no bypass of prompts | `grep -rn -i -E 'bypass\|dangerously\|skip-permission\|yolo\|no-verify\|approve-all\|auto-approve'`: only hit workflow-map.md:56 (owner-requested `-x-auto` auto-approve, by design). harness-invocation.md:19 says do not change permissions. | 0 | PASS |
| S7 | Risk: map drift; each map section cites source | 13 cited native sections/files cross-checked against `~/.claude/commands/evc-cmd-*.md` headings (all found; `evc-cmd-debug.md` has no headings, cited by file). README:100-102 update note present. | 0 | PASS |

## Acceptance items (spec)

| ID | Item | Evidence | Status |
|---|---|---|---|
| A1 | SOUL: `# Coordinator`, purpose, `How I work`, `Never`, first person | Headings and purpose OK. `Never` not first person: SOUL.md:17-22. | FAIL (minor) |
| A2 | Memory seed: five dated, self-contained lines, no selector/protocol wording | memory-seed.md:5-9, five bullets, `YYYY-MM-DD` placeholder by design. Line 9 names the ability as the spec requires. | PASS |
| A3 | SKILL: 12 steps, ledger, reused-terminal, repair cap, wake-type, reconcile rules, ≤150 lines | Steps SKILL.md:14-52; Rules 56-62 (reused terminal, cap 3 at :58, waking types at :59, reconcile at :60); ledger :64-75 | PASS |
| A4 | Workflow map: all lifecycles, merge-risk gate, cap-3 loop, source cites | workflow-map.md:11-108 covers code, no-test, auto, parallel, plan, fix/debug, test, docs, scout, journal, brainstorm; merge-risk gate :27; cycle-3 rule :33; cites verified (S7) | PASS |
| A5 | Template: six sections, Actor Instructions required, implement/tester/reviewer examples | task-spec-template.md:8-39 (sections), :45, :54, :62 (examples) | PASS |
| A6 | Harness rows: six, invocation, approval, verified/unverified | harness-invocation.md:9-14 (six rows); pi and vscode marked unverified | PASS |
| A7 | agy terminal procedure: receipt checks, waking report-back | antigravity-cli-surface.md:13-39. All flags exist in help (B3). Receipt JSON fields `receipt.mode` and `prompt.outcome` not in help (Q2). | PASS |
| A8 | README: backup, SOUL and skill copy, publish flag, memory append, restart, verify | README:35-81. `--orchestration-mode` exists in source `src/cli/arguments.ts:63`; `evcrate` binary absent, so not run. | PASS |

## Behaviour checks

| ID | Check | Command | Exit | Status | Evidence |
|---|---|---|---|---|---|
| B1 | Selector output vs SKILL step 4 table | `node ~/.claude/scripts/orchestration-mode.cjs --root ~/WS/evcrate --role evc-tester` (also `evc-code-reviewer`, `evc-scout`, `evc-git-manager`, `evc-unknown-role`, no role, `--work-class coding`) | 0 | FAIL (expected until phase 04) | `{"ok":true,"mode":"orca","worker":{"harness":"claude","model":"claude-haiku-5-5"}}`. No `source`. Row `mode:orca`+route without `source` → stop (SKILL.md:26). Reviewer → `antigravity` (selector maps `agy`); fields `mode`, `worker.harness`, `worker.model` match the table. Not exercised: `mode:"native"`, `source` class/default, `worker:null` (no config edits allowed). |
| B1b | `ok:false` path | `… --root /nonexistent --role evc-tester` | 1 | PASS | `{"ok":false,"error":{"code":"ROOT_INVALID"}}` matches row 1 (SKILL.md:22). Observation: `--work-class nope` and a bogus flag also return `ROOT_INVALID`; selector error codes are not specific. |
| B2a | awk append + diff on 3 actor files | Spec = header + `## Actor Instructions` + `awk 'f; /^---$/ && ++n==2 {f=1}'` body; `diff <(awk … actor) <(awk 'f; /^## Actor Instructions$/ {f=1}' spec)` on `evc-fullstack-developer`, `evc-tester`, `evc-code-reviewer` | 0 ×3 | PASS | diff empty ×3; body byte-equal (`cmp` 0 ×3). Temp dir: `/tmp/claude-1000/s/540335295533/scratchpad/awk-check/`. |
| B2b | Diff detects a body change | Same, one body word altered in spec copy | 1 | PASS | 4 diff lines. Edit outside the body (Assignment) is not detected by design. |
| B3 | Orca CLI flags used by kit vs `--help` | `orca orchestration {run-create,task-create,worker-start,worker-list,task-list,task-update,inbox,reply,check,ask,send,worker-release} --help`; `orca worktree create --help`; `orca skills get --help`; `orca agent-context --json` (schema read) | 0 | PASS (2 open items, Q1-Q2) | All flags used in SKILL steps 6-8 and antigravity-cli-surface §2-5 exist: `run-create --objective`; `task-create --spec-file --task-title`; `worker-start --task --agent --model --worktree --name --repo --base-branch`; `worktree create --no-parent --surface terminal --setup skip --prompt --agent --model`; `send --to bot:<name> --type handoff\|question\|worker_done\|escalation --subject --body\|--body-file --task-id --dispatch-id --outcome --files-modified --report-path --item --chat`; `reply --id --body`; `ask --question`; `task-update --note`; `check --terminal`. `orca skills get orchestration --full` exists (help examples). |
| B4 | Relative links resolve | Python link scan of all kit `.md` | 0 | PASS | 6 of 6 resolve: SKILL.md:8, 29, 46, 62; workflow-map.md:3, 27 |
| B5 | File paths named in harness-invocation.md exist | `test -e` on 14 paths | 0 | PASS | `~/.claude/commands/evc-cmd-code.md`, `~/.claude/agents/`, `~/.omp/agent/commands/evc-cmd-code/index.ts`, `~/.omp/agent/evcrate/command-name-map.json`, `~/.omp/agent/agents/`, `~/.pi/agent/evcrate/commands/evc-cmd-code.md`, `~/.pi/agent/extensions/evcrate/commands.js`, `~/.pi/agent/agents/`, `~/.agents/skills/evc-cmd-code/SKILL.md`, `~/.codex/agents/` (`developer_instructions` key present), `~/.gemini/config/skills/evc-cmd-code/SKILL.md`, `~/.gemini/config/agents/`, `~/.evcrate-vscode/plugin.json` (name `evc`), `~/.evcrate-vscode/skills/cmd-code/SKILL.md`. CLI non-interactive flags confirmed by help: `claude -p`, `codex exec`, `omp -p`, `agy -p`. Approval-behaviour text is not verified. |

## Extra

| ID | Check | Command | Exit | Status | Evidence |
|---|---|---|---|---|---|
| E1 | No live IDs (`term_`, `ctx_`, `task_`, `structworker_`, `chat_`) | `grep -rn -E 'term_[0-9a-f]\|ctx_[0-9a-f]\|task_[0-9a-f]\|structworker_\|chat_[0-9a-f]'` | 0 | PASS | Matches are only prose words in antigravity-cli-surface.md:3 (`structworker_…` handle name, `chat_lineage` field). No IDs. |

## Observations (not failures)

- `antigravity-cli-surface.md:14` and `harness-invocation.md:18` hard-code the harness value `antigravity` (`--agent antigravity`). The task-2 constraint "no harness/model values in kit files" applies to SKILL, workflow-map and template, where this does not occur (SKILL uses `<harness>`). Flagged for the owner, no fix made.
- `SKILL.md:46` and `harness-invocation.md:12-18` use `agy` as a harness name, not a route value.
- `workflow-map.md:56`: `-x-auto` auto-approves review with no critical issues. Consistent with SOUL `Never` (owner-requested flows only), but it is a deliberate owner-gate bypass inside that lifecycle.

## Not checked

- Live Orca runtime: no `orchestration` commands beyond help (per preamble). No bot dry run (README Verify step 2), no `worker-list` `next` hint.
- Live bot home: `~/.orca/bots/coordinator/` not compared with the kit. No backup exists, so no memory diff (README Verify step 3).
- Install steps (README:35-63), `evcrate publish`, restart: not run; no installs.
- Selector `native`, `class`/`default` with `source`, and `worker:null` branches: config edits not allowed; unexercised.
- Harness approval behaviour and JSON receipt shapes: help-level only.
- Product code, build, typecheck, tests, coverage: none apply (docs-only change).

## Unresolved questions

1. **`omp` as an Orca agent id.** The selector routes `evc-scout`, `evc-docs-manager`, `evc-journal-writer` and the `small` class to harness `omp`. `worker-start --help` lists agent ids `claude, codex, copilot, cursor, antigravity, dsh, muse, zcode, opencode, opencode2` ("such as", non-exhaustive); `omp` is absent and `agent-context --json` has no `omp` agent id. Does `--agent omp` launch on this Orca server? Needs a live check by the owner.
2. **Receipt JSON fields.** `result.launch.receipt.mode` and `result.launch.prompt.outcome` (antigravity-cli-surface.md:23-25) are not in `worktree create --help`; `launch.outcome.kind` and `launch.receipt.detail` are. Confirm against a real `--json` launch (not run here).
3. **Phase 04 dependency.** B1 FAIL clears only after the selector emits `source` (`role` / `class` / `default`). Re-run B1 then.
4. **Selector error code.** Invalid `--work-class` returns `ROOT_INVALID`. Not a kit defect; note for phase 04.
5. **Scope of "verified".** Harness rows say `verified` from installed files. CLI flags are now confirmed by help. Approval behaviour is not. Owner to decide whether the status column needs that qualifier.
6. **A1 wording.** Reword `Never` bullets to first person, or accept infinitive style? Owner decision.
