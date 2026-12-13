# evc-tester: cycle-2 retest, phase 02 kit

- **Task:** `task_cc60ef04d13f` · **Dispatch:** `ctx_34e02d79f9c3` · **Base:** `a54507b4` · **Date:** 261212
- **Operation:** `run`, narrow retest of C16, N4, N5 and the edited lines. Documentation-only change: no project test gate selected (kit has no code, scripts or tests; `npm test` not run).
- **Scope:** `bots/orca/coordinator/` (8 untracked files). Prior report: `plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/evc-tester-261212-phase-02-cycle2.md`.
- **Authority:** read-only in repo. Write only this report and scratch. No Orca Run, task or worker. No live launch or send. No native subagent. No git write. `~/.orca/bots/` untouched. `orca` used for `--help` only.
- **Policy loaded:** `~/.claude/skills/test/references/test-principles.md`, `~/.claude/skills/test/references/code-validation.md`.
- **Scratch (not in repo):** `/tmp/claude-1000/s/663589607532/scratchpad/c16run.86Ejyc/` (C16), `/tmp/claude-1000/s/663589607532/scratchpad/n4.ivDCtt/help.txt` (N4), `/tmp/claude-1000/s/663589607532/scratchpad/n5.AKkwI5/` (N5), `/tmp/claude-1000/s/663589607532/scratchpad/gitreset.qfgp0p/` and `.../gitreset-e.yU7S9Y/` (step 10).
- **Retry history:** first C16 run and first git E case were invalid (wrong script path gave empty scripts; E setup never committed the ledger, so merge aborted). Both discarded and rerun in fresh directories. Only the reruns are reported.

## Totals

- Counted checks: **22**. PASS **21**, FAIL **1** (O-2), BLOCKED 0.
- Not checked: **1** (N4-3, live receipt; no live launch allowed).
- Prior FAILs: **C16 now PASS**. **N5 now PASS**. **N4 PASS on static evidence**; live proof outstanding.

## 1. C16: SKILL step 5 block (SKILL.md:32–40)

Method: lines 32–40 extracted, 3-space list indent stripped, `<role>` and `<spec>` substituted, run with `sh` (`/usr/bin/dash`). Real actor files run from literal `~/.claude/agents/`. Byte check by own `python3 -I` extraction: bytes after the second line equal to `---`, compared with bytes the block appended.

| Check | Command / case | Exit | Stdout | Result |
|---|---|---|---|---|
| C16-1 | block × 17 `~/.claude/agents/evc-*.md` | 0 ×17 | `actor-ok` ×17 | PASS |
| C16-2 | `python3 -I cmp.py <actor> <spec> <n0>` × 17 | printed, no error | equal=True ×17 (evc-git-manager 14402 = 14402) | PASS |
| C16-3 | missing actor (`evc-nonexistent`) | 2 | none; spec unchanged (66 B) | PASS |
| C16-4 | no frontmatter (2 files) | 1 ×2 | none; spec unchanged | PASS |
| C16-5 | blank body after frontmatter | 1 | none; spec unchanged | PASS |
| C16-6 | spec without `## Actor Instructions` last line | 1 | none; spec unchanged (15 B) | PASS |
| C16-7 | spec with stale text after heading | 1 | none; spec unchanged (47 B) | PASS |
| C16-8 | control: fake actor, heading last | 0 | `actor-ok`; equal=True | PASS (control) |

Notes:
- Cycle-2 FAIL cause was an awk-added LF on `evc-git-manager`. Block now uses `tail -n +` and raw bytes match. Fixed.
- C16-3 to C16-7 used a harness path substitution (`~/.claude/agents/` → scratch dir). Real-file runs (C16-1, C16-2) did not.

## 2. N4: receipt keys (antigravity-cli-surface.md:21–26)

Commands: `orca worktree create --help` (exit 0). Bundle read-only: `python3 -I` substring scan of `…/out/cli/index.js` (4,142,990 B), exit 0.

| Key | Help (`worktree create --help`) | Bundle | Result |
|---|---|---|---|
| `result.launch.outcome.kind` | "launch.outcome.kind (structured chat or terminal)" | values `structured`, `terminal` | PASS |
| `result.launch.outcome.handle` | "launch.outcome.handle" | "agent handle" | PASS |
| `result.launch.receipt.detail` (cited, :21) | "launch.receipt.detail for why" | `why: ${receipt.detail}` | PASS |
| `result.launch.prompt.outcome` = `handed-to-terminal` (:24) | not in help | orchestration text: "Read what started from `result.launch`: … `prompt.outcome` says whether the brief arrived"; "the launch's `prompt.outcome` is `journaled` or `handed-to-terminal`" | PASS (static) |
| `receipt.mode` (cycle-2 N4) | absent (bundle: 0 hits) | — | Removed from kit: PASS |

- **N4-3, not checked:** a live `orca worktree create --surface terminal --agent antigravity --json` is forbidden here. Unproven: real output carries these keys; `handle` is `term_…`; `prompt.outcome` is `handed-to-terminal` and not `journaled`; nesting under `result.launch` at runtime (taken from bundle text, not a JSON sample).
- **Observation (not a defect):** the kit accepts only `handed-to-terminal` (antigravity-cli-surface.md:24). Bundle text also names `journaled` as delivered. A `journaled` receipt would stop the step. Owner call.

## 3. N5: mail flags

| Check | Command | Exit | Result |
|---|---|---|---|
| N5-1 | `grep -rn -- '--environment'` over kit | 0 | No mail command carries it. Hits: SKILL.md:10 (prohibition), SKILL.md:47–49 (`run-create`, `task-create`, `worker-start`), antigravity-cli-surface.md:14 (`worktree create`), :38 (prohibition). PASS |
| N5-2 | `orca orchestration send --help` vs SKILL.md:10 | 0 | Help: "From an agent, --environment runs the command on that server and delivers no mail." SKILL.md:10 cites this for `send`: accurate. Observation: `reply` and `ask` help say nothing about delivery, so the reason for them is unsourced. PASS |
| N5-3 | `--environment` in help for `run-create`, `task-create`, `worker-start`, `task-list`, `worker-list`, `worker-release` | 0 ×6 | Each lists `--environment`. PASS |

Also checked for consistency: antigravity-cli-surface.md:35 `send --to bot:<BotName> --type handoff --subject --body-file` and :38 `--item`/`--chat` match send help (`--to bot:<name>`, `--type handoff`, `--chat <id|new>`, `--item <n>`). No conflict with SKILL.md:10.

## 4. Other edited lines

| Check | Evidence | Result |
|---|---|---|
| O-1 SKILL.md:59 `git reset --keep <pre-sha>` | Throwaway repo, git 2.47.3, `merge --no-ff`. A clean target: rc 0, HEAD = pre. B untracked ledger: rc 0, kept. C dirty file not changed by merge: rc 0, edit kept. D dirty file changed by merge: **rc 128** "Entry 'c.txt' not uptodate", refused, HEAD stays at merge commit, edit kept. Control D with `reset --hard`: rc 0, edit lost. E tracked ledger edited, not changed by merge: rc 0, edit kept, HEAD = pre. F clean merged file: rc 0, rolled back. | PASS |
| O-2 workflow-map.md:63 auto "Do not push" | Source `~/.claude/commands/evc-cmd-code-x-auto.md:161–164`: Step 5 asks `evc-git-manager` to auto-stage and commit. No push, and no no-push line. `~/.claude/agents/evc-git-manager.md:134` gates push on explicit request, but its Tool 4 snippets at :113 and :128 run `git push` unconditionally. Kit does not pass the rule to the worker: task-spec-template.md:25 has only "No commits unless this spec assigns one." | **FAIL** |
| O-3 task-spec-template.md:3 vs SKILL step 5 | Template keeps `## Actor Instructions` last (:36). SKILL.md:38 appends body after it. SKILL.md:39 compares the tail. Consistent. | PASS |

O-2 detail: the claim matches the source's intent (auto commit, no push request). The defect is enforcement. The restriction lives only in the coordinator's map, so a commit-only worker following its own snippet can push. Proposed fix, not applied: add "Do not push" to the worker spec for the auto row or to template Execution Constraints.

## 5. Regression

| Check | Command | Exit | Result |
|---|---|---|---|
| R-1 file set | `find -type f`; non-`.md`; executable | 0 | 8 files; 0 non-md; 0 executable. PASS |
| R-2 SKILL length | `wc -l` | 0 | 84 ≤150. PASS |
| R-3 template headings | `grep -c` six names | 0 | 6 (plus `## Examples` outside the fence, not counted). PASS |
| R-4 relative links | python link resolver over 8 md files | 0 | 6 relative links, 0 missing. PASS |
| R-5 model route values | `grep -rn -i` opus/sonnet/haiku/gemini/gpt/deepseek/claude-/o[134]-/… | 0 | Only hit: harness-invocation.md:13, a `~/.gemini/config/…` path, not a model value. PASS |
| R-6 personal data, IDs, secrets | `grep -rn -i` home paths, user name, email, IPs, token/secret, `term_`/`task_`/`ctx_`/`run_` IDs | 1 (no match) | None. PASS |

## 6. Not checked

- N4-3 live receipt, any live send or launch: barred by the preamble.
- `orca orchestration status --help` exits 1. Probe only, not a kit command, ignored.
- Harness CLI flags (harness-invocation.md) and `--agent omp`: outside this retest; still unverified from cycle 2.
- Route selector `source` field: known gap until phase 04 (cycle-2 note).
- Non-auto workflow-map content and the rest of SKILL.md: outside the edited lines.
- Project gates (`npm test`): not run. Docs-only change; no code touched.

## 7. Unresolved questions

1. Does a live terminal launch return `prompt.outcome = handed-to-terminal`, or `journaled` as the bundle also allows? Needs an owner-authorised live launch (phase 06).
2. Should `journaled` count as a valid receipt for terminal launches? The kit currently stops on it.
3. O-2: add "Do not push" to the worker spec for auto mode? Owner decision and repair, not this retest.
4. N5-2: the `--environment` prohibition on `reply` and `ask` rests on send's help only. Keep it as a conservative rule, or limit it to `send`?
