# evc-tester: phase 02 kit, review cycle 2

- **Task:** `task_08b143631b5f` · **Dispatch:** `ctx_e85c1137407a` · **Base:** `a54507b4` · **Date:** 261212
- **Operation:** `run` (code validation of documentation kit). No product repair. No test or CI edits.
- **Scope:** `bots/orca/coordinator/` (8 untracked files). Phase spec `phase-02-coordinator-bot-kit.md`. Reviewer `reports/evc-code-reviewer-261212-phase-02.md`.
- **Authority:** read-only in repo; write only this report and scratch `/tmp/claude-1000/s/649607128351/scratchpad/evc-tester-cycle2/`. No Orca worker, Run or task started. No native subagent. No git write. `~/.orca/bots/` untouched.
- **Policy loaded:** `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`.
- **Gate:** behaviors = kit claims about Orca CLI, git, and EVCrate command sources. Risks = silent-pass actor check, wrong CLI flags, unsafe rollback, wrong auto/mitigation gates, PII/route leaks.
- **Known gap (not counted):** route selector emits no `source` until phase 04. Observed: `node ~/.claude/scripts/orchestration-mode.cjs --root <repo> --role evc-tester` → `{"ok":true,"mode":"orca","worker":{...}}`, exit 0, no `source`. Under SKILL step 4 every Orca route stops until then.

## Totals

- Counted checks: **23** (C1–C16, N1–N7). PASS **20**. FAIL **3**. BLOCKED 0.
- FAIL: C16 (literal byte-equal actor body, `evc-git-manager`), N4 (receipt keys unverified), N5 (`send --environment local`).
- Reviewer rows: **15**. Fixed **13**. Partial **2** (W4 new defect; S5 forget line deliberately not added).
- Verdict: **FAIL** for the kit as written. Most findings are fixed; the three FAILs above remain.

## 1. Phase spec checks (rerun on current files)

| # | Check | Command or evidence | Exit | Result |
|---|---|---|---|---|
| C1 | SOUL first paragraph ≤200 | `awk 'NF && !/^#/{print;exit}' SOUL.md \| tr -d '\n' \| wc -c` → 129 | 0 | PASS |
| C2 | SOUL has no placeholder | `grep -n -E '<[a-z-]+>' SOUL.md` → no match | 1 | PASS |
| C3 | SOUL shape, first person | headings L1 `# Coordinator`, L5 `## How I work`, L15 `## Never` | – | PASS |
| C4 | memory-seed: five dated, self-contained, no selector wording | 5 bullets; date is `YYYY-MM-DD`, replaced at install (README:61) | – | PASS (note: no literal date) |
| C5 | SKILL ≤150 lines; frontmatter only name/description | `wc -l` 81; keys `name:`, `description:` | 0 | PASS |
| C6 | template six headings = 6 | `grep -c -E '^## (Assignment\|Scope & Ownership\|Context Pack\|Execution Constraints\|Result Contract\|Actor Instructions)$'` → 6 | 0 | PASS |
| C7 | no route values (spec form) | `grep -rn -E 'gemini-\|claude-(opus\|haiku\|sonnet)' bots/orca/coordinator` → none; broader `gpt-\|o[134]-` also none | 1 | PASS |
| C8 | map covers all lifecycles, each cites source | `Source:` lines at workflow-map L13, 49, 58, 68, 76, 88, 97, 101, 105, 109, 113 | – | PASS (presence only; content checked for auto/mitigation, N6–N7) |
| C9 | SKILL has 12 steps, ledger, reuse, repair cap, wake, reconcile | steps L14–58; rules L62–66; ledger L70–81 | – | PASS |
| C10 | harness rows cite installed file or say unverified | 14 cited paths tested with `-e`: all EXISTS. pi and vscode CLI rows marked unverified | 0 | PASS (CLI flags in column 3 not checked; not in spec) |
| C11 | PII grep on references | `grep -rn -i -E '@[a-z0-9.-]+\.[a-z]\|<owner-name>\|<owner-id>' ...` → none | 1 | PASS |
| C12 | README paths exist | kit paths (SOUL, memory-seed, skill dir, 4 refs) EXIST; bot-home and HOME paths documented | – | PASS |
| C13 | README: no forget, rm, overwrite for memory | `grep -n -i -E 'forget\|\brm\b\|overwrite'` → only README:51 `rm -rf <bot-home>/skills/evc-orca-coordinator` | 0 | PASS |
| C14 | 8 files, no scripts | `find -type f` = 8; non-`.md` = 0 | 0 | PASS |
| C15 | task-spec: actor body verbatim, required; SKILL step 5 diff check present | template L36–39; SKILL L29–40 | – | PASS |
| C16 | D10: actor body byte-equal (spec, phase Key insights) | §3, `evc-git-manager` raw copy +1 byte | – | **FAIL** |

## 2. Reviewer findings (15 rows)

| ID | Finding | Status | Evidence (current file:line) |
|---|---|---|---|
| RC1 | Step 5 check silent-passes on empty body; fails under sh | FIXED | SKILL.md:31–38 (`mktemp`, `grep -q` guard, no `<(`, `actor-ok` L37). Verified §3. |
| W1 | review-x-risk plan-dir trap; contradictory write scope | FIXED | workflow-map.md:27 (`<plan-file>` readable file, never folder; writes = review report + `plans/reports/`); task-spec-template.md:65. Matches review-x-risk.md:22, :48. |
| W2 | code-x-auto omits High non-override and mitigation invalidation | FIXED | workflow-map.md:61–62. Matches code-x-auto.md:117, :129–132, :133. |
| W3 | Mitigation lacks confirmation, decline, evidence-only branches | FIXED | workflow-map.md:37, :40–41. Matches review-x-risk.md:38 (approval before edits), code Step 4 item 6. `AskUserQuestion`→`orca ask` allowed by "host's user-input equivalent" (review-x-risk.md:38). |
| W4 | antigravity: `--environment`, report target, receipt keys | **PARTIAL (new defect N5)** | (b) FIXED antigravity-cli-surface.md:9. (c) made conditional :23–28, but keys unverified (N4). (a) :37 adds `--environment local` to `send`; help says it delivers no mail (N5). |
| W5 | Step 10 ledger self-block; rollback wording | FIXED | SKILL.md:16, :56 (ledger aside; `merge --abort`; `reset --keep`; never hard). Verified N1–N2. Nit in N1. |
| W6 | `--environment` missing on reply/inbox/list | FIXED | SKILL.md:10 (global rule), :54 (`reply`), :66 covered by :10. The rule also covers `send` (N5). |
| W7 | README seed ambiguity; memory-diff after chat turn | FIXED | README.md:55 (existing file kept; new seed = mode only). Memory diff is Verify 2 (:73–77), dry run Verify 3 (:82). Publish flag `--orchestration-mode` exists (src/cli/arguments.ts:63). |
| S1 | "requested = effective harness and model" false-stop | FIXED | SKILL.md:52 (model "when the route sets one"); null-waiver ban kept :62. |
| S2 | `evc-<role>.md` placeholder yields `evc-evc-` | FIXED | harness-invocation.md:9–14 uses `<role>.md`. `grep -rn -E 'evc-<role>\|evc-evc'` → none. |
| S3 | `--files-modified`/`--report-path` unqualified | FIXED | task-spec-template.md:34. |
| S4 | antigravity: stale worker, `--setup inherit`, HEAD check | FIXED | antigravity-cli-surface.md:5, :17, :26. `--setup inherit` valid (worktree create --help). |
| S5 | README trailing slash; forget line in uninstall | **PARTIAL by design** | (a) FIXED README.md:33. (b) forget NOT added, deliberate (phase forbids). Not a defect. |
| S6 | Plan follow-up is not approval | FIXED | workflow-map.md:81. Matches evc-cmd-plan.md:95. |
| S7 | `--item` on worker-start | FIXED | SKILL.md:49. worker-start --help: `--item <n>` links worker to bot item. |

## 3. SKILL step 5 block (run as written)

Method: SKILL.md:31–38, three-space list indent stripped; only `<role>` and `<spec>` substituted; `sh` → `/usr/bin/dash`; `TMPDIR` in scratch. Spec pre-written with `## Actor Instructions` line.

| Case | rc | stdout | Expected | Result |
|---|---|---|---|---|
| evc-tester.md | 0 | `actor-ok` | actor-ok | PASS |
| evc-fullstack-developer.md | 0 | `actor-ok` | actor-ok | PASS |
| evc-code-reviewer.md | 0 | `actor-ok` | actor-ok | PASS |
| evc-git-manager.md | 0 | `actor-ok` | actor-ok | PASS |
| evc-planner.md | 0 | `actor-ok` | actor-ok | PASS |
| missing file | 2 | none (awk "cannot open") | no actor-ok; spec unchanged | PASS |
| no frontmatter | 1 | none | no actor-ok | PASS |
| blank body after frontmatter | 1 | none | no actor-ok | PASS |
| negative control: spec already holds stale body | 1 | none; diff shows `STALE OLD BODY LINE` | no actor-ok | PASS |

Byte check (independent python extraction after second `---`, `python3 -I`): 4 of 5 raw-equal. `evc-git-manager`: expected 14402 bytes, spec 14403. Source has no trailing LF; awk adds one. Equal after LF normalization. The kit's `diff` compares awk output on both sides, so it cannot see this. **C16 FAIL** against literal "byte-equal". Not repaired.

## 4. New claims in the edits

| ID | Claim | Evidence | Result |
|---|---|---|---|
| N1 | `git reset --keep <pre-sha>` (SKILL.md:56) | Throwaway repo `scratch/gitreset/repo`, `init -b main`, `merge --no-ff` of worker branch. A: clean target → exit 0, HEAD=S0. B: untracked ledger → exit 0, ledger kept. C: dirty file not touched by merge → exit 0, edit kept. D: dirty file the merge changed → **exit 128** "Entry 'c.txt' not uptodate", HEAD unchanged, edit kept. Control `reset --hard` on D state → exit 0, c.txt deleted. | PASS. Nit: text says it "keeps local edits such as the ledger"; the ledger is untracked and no reset mode touches untracked files. Accurate form: keeps edits to files the merge did not change; refuses when a changed file is dirty. |
| N2 | `git merge --abort` on conflict (SKILL.md:56) | Conflicting merge exit 1; `merge --abort` exit 0; HEAD = pre-merge commit; no markers. | PASS |
| N3 | Orca flags exist (help only, 12 commands, exit 0 each) | `~/.config/orca/cli/bin/orca orchestration {run-create,task-create,worker-start,send,reply,ask,inbox,task-list,worker-list,worker-release} --help`, `worktree create --help`, `skills get --help`. All kit flags present: `--environment --objective --run --spec-file --task-title --agent --model --worktree --item --json`; worktree `--repo --name --no-parent --base-branch --setup --surface --prompt`; send `--to --type --subject --body-file --chat --task-id --dispatch-id --outcome --files-modified --report-path`; `--full`. | PASS |
| N4 | Receipt keys `result.launch.receipt.mode` and `result.launch.prompt.outcome` (antigravity-cli-surface.md:23–25) | Absent from every help file (`grep -l`, no match). Only `launch.outcome.kind`, `launch.outcome.handle`, `launch.receipt.detail` (worktree create help). "Seen in a live launch" cannot be checked: live launch is forbidden here. The conditional wording at :24, :28 blocks fail-stop but the claim is unevidenced. | **FAIL** (no evidence) |
| N5 | `orca orchestration send --environment local --to bot:<BotName> ...` (antigravity-cli-surface.md:37) | send help: "From an agent, --environment runs the command on that server and delivers no mail." The standalone coordinator is an agent. SKILL.md:10 makes `--environment local` mandatory on every orchestration command. Live send not allowed. | **FAIL** (likely non-delivery; unverified live) |
| N6 | Auto-mode wording (workflow-map.md:58–64) vs evc-cmd-code-x-auto.md | Auto-fix ≤3 cycles and owner options (:116–118); High gate options and "No explicit answer stops" (:128–136); mitigation voids approval, retest, reassess, still-High only proceed/abort (:129–133); auto-commit (Step 5 item 3). "Review never overrides High" matches :117. | PASS. Notes: "Nothing is pushed" (map:63) is unsourced; no push step exists in the source. |
| N7 | Mitigation wording (workflow-map.md:37–41, :61–62) vs evc-cmd-code.md Step 4 item 6 and evc-cmd-review-x-risk.md:38–41 | Approval before edits (:38); declined → decision, no cycle; evidence-only → refresh, no cycle; applied → retest, review, cycle+1. Matches. | PASS. Notes: (a) map:27 runs merge risk "in the same review worker"; source runs it inline as the main agent (review-x-risk.md:8; code Step 4 item 2). Unflagged adaptation. (b) `orca ask` replaces AskUserQuestion; allowed by review-x-risk.md:38. |

## 5. Observations (not defects)

- SKILL.md:26: any Orca route stops until selector emits `source` (phase 04). Known.
- harness-invocation.md:9–13: non-interactive flags (`claude -p`, `omp -p`, `codex exec`, `agy -p`) not checked against installed files or help.
- workflow-map non-auto sections: presence and citation checked, content not checked against source.

## 6. Unresolved questions

1. N4: do `launch.receipt.mode` and `launch.prompt.outcome` exist on a live `worktree create --json`? Needs a live launch (phase 06, owner-authorized).
2. N5: does `send --environment local` from an agent deliver mail? If not, drop `--environment` on that line, or confirm live. Owner call.
3. C16: accept awk-normalized equality (kit behavior), or require raw bytes for D10? Only `evc-git-manager` differs (one trailing LF). Reviewer Q4 still open.
4. `--agent omp` (reviewer Q2): help samples omit `omp`; not launched here.
5. Harness CLI flags in harness-invocation.md (see §5) unverified.
