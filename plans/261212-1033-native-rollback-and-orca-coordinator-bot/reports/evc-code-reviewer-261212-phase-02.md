# Code Review: Phase 02 — Coordinator Bot Kit

- **Score:** 7.5/10
- **Task:** `task_5178f9c8342c` · **Dispatch:** `ctx_c0f40fad740e` · **Base SHA:** `a54507b4`
- **Scope:** 8 untracked docs files under `bots/orca/coordinator/` (~449 lines total). Read-only review; no kit, plan, git, or `~/.orca/bots/` edits.
- **Counts:** Critical: 1 · Warnings: 7 · Suggestions: 7

## Overall Assessment

Kit architecture is clean, concise, and adheres closely to D2, D4, D7, D9, D10, and YAGNI/KISS/DRY: zero scripts, zero PII, zero hardcoded model routes, zero permission-bypass guidance, `SOUL.md` is first-person and 129 chars, `SKILL.md` is 75 lines (cap 150) with exact `name`/`description` frontmatter, and all 14 installed projection paths in `harness-invocation.md` exist.

Main risk is literal agent execution: one critical silent-pass bug in the D10 actor-body parity check (`awk`/`diff <(...)`), plus seven warnings covering review/risk scope and write-path contradictions, missing `-x-auto` and mitigation gate rules, unverified/incomplete `antigravity-cli-surface.md` flags/receipt fields, missing `--environment local` on follow-up Orca commands, a Step 10 clean-target deadlock against the bot's own run ledger, and README seed/verify-ordering traps.

## Critical Issues

1. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:31-36` — Actor-body parity check silently passes on empty body and fails under `/bin/sh`.**
   - **Concrete failure:** (a) If `~/.claude/agents/<role>.md` is missing, unreadable, or lacks two `---` frontmatter lines, `awk` emits 0 bytes and `bash` `<(...)` discards `awk`'s non-zero exit code; `diff <(empty) <(empty)` exits `0` with no output, silently defeating D10 and launching a worker with an empty `## Actor Instructions` section (verified live: `exit=0`, `output_len=0`). (b) Under `/bin/sh` (`dash`), `<(...)` fails with `Syntax error: "(" unexpected` (verified live).
   - **Smallest fix:** Extract body to a temp file (POSIX-safe, no `<(...)`), fail if agent file unreadable or extracted file is empty (`test -r ... && awk ... > "$tmp" && test -s "$tmp"`), append `"$tmp"` to `<spec>`, then `diff "$tmp" <(or second temp file)`.

## Warnings

1. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md:27` & `bots/orca/coordinator/skills/evc-orca-coordinator/references/task-spec-template.md:64-65` — `review-x-risk` `<plan-path>` directory trap and contradictory reviewer write scope.**
   - **Concrete failure:** (a) `evc-cmd-review-x-risk.md:22` and `evc-cmd-code.md:101` hard-stop on a plan directory and require a readable regular file; passing `<plan-path>` as `plans/<slug>/` (matching `SKILL.md:14`) triggers a scope error. (b) `workflow-map.md:27` states "Its only write is the risk report under `plans/reports/`", contradicting `task-spec-template.md:65` ("review and risk reports only") and `<plan-dir>/reports/` review reports; a literal coordinator enforcing Step 8 owned-paths diff rejects the reviewer's own review report.
   - **Smallest fix:** Name the argument `<plan-file>` ("readable regular file, e.g. `plan.md` or phase file; never a directory") in both files, and state reviewer writes are its review report (assigned path) plus the risk report under `plans/reports/`.

2. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md:54-59` — `code, auto` omits High-risk non-override and mitigation review-invalidation gates.**
   - **Concrete failure:** Mirrors `evc-cmd-code-x-auto.md:112-136` only partially. Omits that (a) owner review approval after 3 auto-fix cycles does not override High merge risk, (b) High-risk mitigation with code edits must re-run `evc-tester`, invalidate prior review approval, re-enter the reviewer loop without resetting the 3-cycle cap, and re-run `--assess-only`, and (c) if still High after one mitigation pass, only "Proceed to commit anyway" or "Abort" remain. A literal bot can skip re-review after mitigation edits or treat review approval as overriding High risk.
   - **Smallest fix:** Add two concise bullets under `code, auto` stating review approval never overrides High risk, and file-changing mitigation invalidates prior review, re-tests, re-reviews (same 3-cycle cap), and re-assesses once before final override/abort.

3. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md:37` — Mitigation step omits worker confirmation boundary and decline/evidence-only branches.**
   - **Concrete failure:** Native `/evc-cmd-review-x-risk` (without `--assess-only`) uses interactive `AskUserQuestion` before editing (`evc-cmd-review-x-risk.md:38`). Launching a worker on it without explicitly telling the worker to propose via `orca orchestration ask` before any edit risks unconfirmed writes; omitting the decline/no-change and evidence-only branches from `evc-cmd-code.md:138-140` can cause an unnecessary full test+review cycle or wrong cycle increment.
   - **Smallest fix:** State the mitigation worker proposes edits via `orca orchestration ask` and edits only after owner `reply`; declined/no-change returns to the decision prompt (no cycle added); evidence-only refreshes the risk card without a fix cycle.

4. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/antigravity-cli-surface.md:9,23-25,36-39` — Missing `--environment local`, incomplete brief report target, and unverified receipt JSON keys.**
   - **Concrete failure:** (a) Line 36 (`orca orchestration send`) omits `--environment local` (used on line 14 and `SKILL.md:40-42`), risking misrouting if `ORCA_ENVIRONMENT` is set. (b) Line 9 says "where to report" without requiring exact `bot:<BotName>` plus `--item <n>` or `--chat <id>` needed by lines 36–39; the standalone terminal session has no way to discover them and defaults to Home Chat or fails. (c) Lines 24–25 require `result.launch.receipt.mode` and `result.launch.prompt.outcome` with "All must hold; otherwise stop", but `orca worktree create --help` documents only `launch.outcome.kind`, `launch.outcome.handle`, and `launch.receipt.detail` — a literal bot will fail-stop on a valid launch if those keys differ.
   - **Smallest fix:** Add `--environment local` to line 36; list `bot:<BotName>` and `--item <n>`/`--chat <id>` explicitly in §1 Brief; verify exact JSON receipt keys on a live `--json` launch in phase 06 or gate on `launch.outcome.kind === "terminal"`, `term_…` handle, and `worktree create --help` receipt fields.

5. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:16,50,66` — Step 10 clean-target check self-blocks on the run ledger and lacks safe rollback semantics.**
   - **Concrete failure:** Step 3 (line 16) exempts the untracked run ledger (`<plan-dir>/reports/orca-run-ledger.md`, line 66) from clean-tree checks, but Step 10 (line 50) requires "a clean target" with no exemption — a literal bot fails its own pre-integration gate on the ledger it created. Step 10 also says "roll the target back to that SHA" without distinguishing `git merge --abort` vs `git reset --hard`, risking loss of tracked plan/report edits if run carelessly.
   - **Smallest fix:** Add `(the run ledger aside)` to Step 10's clean-target check and specify `git merge --abort` on conflict or `git reset --hard <pre-integration-sha>` only on the clean target after post-merge check failure.

6. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:48,60` — Missing `--environment local` on follow-up `orca orchestration` commands.**
   - **Concrete failure:** Step 6 (lines 40–42) pins `--environment local` to prevent `ORCA_ENVIRONMENT` misrouting, but Step 8 (`reply`, line 48) and Rules (`task-list`, `worker-list`, `inbox`, line 60) omit it. With `ORCA_ENVIRONMENT` set to a paired host, reconciliation or question replies hit the wrong Orca server.
   - **Smallest fix:** Add `--environment local` to the `reply` example and note in line 10 that local commands pass `--environment local`.

7. **`bots/orca/coordinator/README.md:55-59,73-79` — Install seed ambiguity and Verify memory-diff ordering trap.**
   - **Concrete failure:** (a) Step 4 says "Publish EVCrate with Orca routing on", but `seedPublishedOrchestrationMode` (`src/cli/orchestration-mode-seed.ts:19-28,55`) keeps an existing `"mode": "native"` file unchanged and seeds a new file with only `{"mode":"orca"}` (no `workers.roles`), causing Verify step 2 to resolve everything to native with no explanation. (b) Verify step 3 diffs `MEMORY.md` *after* Verify step 2's bot chat turn, when Orca's `endBotTurnMemory` can append provenance tags or alter memory lines, breaking a clean additions-only install diff.
   - **Smallest fix:** Add one sentence in Step 4 noting to configure `mode: "orca"` and `workers.roles` per Routes if preserved as `native` or newly seeded; move Verify step 3 (memory diff) ahead of Verify step 2 (dry-run chat).

## Suggestions

1. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:46`** — Change `requested = effective harness and model` to `requested = effective harness, and model when requested` so routes omitting optional `model` (`README.md:98`) do not false-stop, while keeping line 56's ban on waiving `model: null` when a model was requested.
2. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/harness-invocation.md:9-14`** — Placeholder `evc-<role>.md` conflicts with `<role>` already carrying `evc-` everywhere else (`SKILL.md:18,32`, `task-spec-template.md:39`). Use `<role>.md` (or `<short-role>`) so literal substitution never yields `evc-evc-tester.md`.
3. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/task-spec-template.md:34`** — Qualify `--files-modified` ("when files changed") and `--report-path` ("when a report was written") so read-only workers omit unused flags instead of passing empty/dummy values.
4. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/antigravity-cli-surface.md:5,14,27`** — Note checking `worker-list`/releasing any leaked mismatched `structworker_…` chat worker; mention `--setup inherit` when a repo needs setup hooks instead of unconditionally `--setup skip`; note `git -C <worktree-path> rev-parse HEAD` for verifying HEAD against base SHA.
5. **`bots/orca/coordinator/README.md:38,108`** — Warn against a trailing slash on `<bot-home>` in `cp -a <bot-home> <bot-home>.bak-<yymmdd>` (avoids copying a directory into itself), and mention `orca bot memory forget --fact '<text>' --bot <name>` in Uninstall for users who want seeded memory lines removed.
6. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md:76`** — Note `evc-cmd-plan.md:95`: the 1-follow-up limit is never approval; unresolved severe findings remain blockers.
7. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:42`** — Mention optional `[--item <n>]` on `worker-start` when coordinating a bot item (per `worker-start --help` notes).

## Reviewed Files

- `bots/orca/coordinator/README.md` (108 lines)
- `bots/orca/coordinator/SOUL.md` (22 lines)
- `bots/orca/coordinator/memory-seed.md` (9 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md` (75 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md` (108 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/task-spec-template.md` (68 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/harness-invocation.md` (20 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/antigravity-cli-surface.md` (41 lines)

Cross-checked against: `plan.md`, `phase-02-coordinator-bot-kit.md`, `phase-04-code-tests-config-docs.md`, `research/researcher-01-coordinator-design.md`, `research/researcher-02-orca-bot-authoring.md`, `reports/evc-tester-261212-phase-02.md`, `reports/evc-tester-261212-phase-02-retest.md`, `.evcrate/source/.claude/commands/evc-cmd-{code,code-x-no-test,code-x-auto,code-x-parallel,review-x-risk,plan,plan-x-hard,fix,fix-x-hard,debug,test,docs-x-update,scout,journal,brainstorm}.md`, `.evcrate/source/.claude/scripts/orchestration-mode.cjs`, `.evcrate/orchestration.json`, `src/cli/arguments.ts`, `src/cli/orchestration-mode-seed.ts`, and `package.json` (`bots/` excluded from `files`).

## Validation Commands & Results

| Check | Command (abridged) | Exit | Result |
|---|---|---|---|
| Kit file inventory | `find bots/orca/coordinator -type f \| sort` | 0 | 8 `.md` files, 0 scripts |
| SKILL line count & SOUL first paragraph | `wc -l SKILL.md`; `awk 'NF && !/^#/{print;exit}' SOUL.md \| tr -d '\n' \| wc -c` | 0 | 75 lines (≤150); 129 bytes (≤200) |
| Route & PII greps | `grep -rn -E 'gemini-\|claude-(opus\|haiku\|sonnet)\|gpt-\|o[134]-'`; PII regex | 1 / 1 | 0 matches (`NO_MODEL_MATCH`, `NO_PII_MATCH`) |
| Orca CLI flags | `~/.config/orca/cli/bin/orca {orchestration {run-create,task-create,worker-start,worker-list,task-list,worker-release,send,reply,ask,inbox},worktree create,skills get} --help` | 0 | All flags exist; `worktree create --help` omits `receipt.mode` & `prompt.outcome` |
| Installed harness paths | `test -e` on 15 paths from `harness-invocation.md` | 0 | 15/15 `EXISTS` |
| Agent body `awk`/`diff` (normal) | `bash -c` `awk`+`diff` on 6 roles incl. `evc-planner` (7 `---`), `evc-brainstormer`, `evc-git-manager` (no trailing LF) | 0 | `diff_len=0` ×6 (note `awk` adds trailing LF when missing: 14403 vs 14402 raw bytes on `evc-git-manager`) |
| Agent body `awk`/`diff` (failure modes) | Missing file + no-frontmatter file under `bash`; `<(...)` under `/bin/sh` | 0 / 2 | Missing/no-frontmatter: `exit=0`, `output_len=0` (silent pass); `/bin/sh`: `Syntax error: "(" unexpected` |
| Selector output (pre-phase 04) | `node ~/.claude/scripts/orchestration-mode.cjs --root ~/WS/evcrate --role evc-{tester,project-manager,code-reviewer}` | 0 | Valid JSON; no `source` yet (planned for phase 04) |

## Unresolved Questions

1. **Orca `worktree create --json` receipt schema (`antigravity-cli-surface.md:23-25`):** Do `result.launch.receipt.mode` and `result.launch.prompt.outcome` exist on the current Orca runtime, or only `result.launch.outcome.kind`, `outcome.handle`, and `receipt.detail` as shown in `--help`? Needs verification on a real `--json` launch in phase 06.
2. **`omp` Orca agent ID:** `worker-start --help` documents `--model` support for OMP but omits `omp` from its sample `--agent` list. Confirm `--agent omp` launches on the local Orca server in phase 06.
3. **Interactive prompt rerouting in mitigation (`workflow-map.md:37`):** Will native `/evc-cmd-review-x-risk` inside a worker reliably pause via `orca orchestration ask` before editing when instructed only by spec prose, or should mitigation be split into a read-only proposal step + owner approval + apply step?
4. **Byte-equal check on agents lacking trailing LF:** `evc-brainstormer.md` and `evc-git-manager.md` lack a trailing LF; `awk` emits a trailing LF (1 extra byte vs raw slice after `---\n`, though `awk` vs `awk` diff is empty). Confirm whether `awk`-normalized line-equal satisfies D10 or raw-byte extraction is wanted.
