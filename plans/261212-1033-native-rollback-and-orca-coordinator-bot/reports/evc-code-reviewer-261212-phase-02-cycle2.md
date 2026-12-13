# Code Review: Phase 02 — Coordinator Bot Kit (Cycle 2)

- **Score:** 9.0/10
- **Task:** `task_8bb6edd4b823` · **Dispatch:** `ctx_1d861c4b7dd3` · **Base SHA:** `a54507b4` · **Date:** 261212
- **Scope:** 8 untracked `.md` files under `bots/orca/coordinator/` (464 lines total). Read-only review; wrote only this report. No kit, plan, git, or `~/.orca/bots/` edits.
- **Counts:** Critical: 0 · Warnings: 2 · Suggestions: 4

## Overall Assessment

Cycle 2 resolves Cycle 1's critical silent-pass bug, 6 of 7 warnings cleanly (1 partial), and all applicable suggestions, plus tester's O-2 push-ban finding. The kit obeys D2, D4, D7, D9, D10, and YAGNI/KISS/DRY: 8 plain `.md` files, 0 scripts, 0 PII, 0 hardcoded model routes, `SOUL.md` first paragraph 129 bytes (≤200), `SKILL.md` 84 lines (≤150) with exact `name`/`description` frontmatter, all 6 relative links valid, all 15 installed harness paths verified, all 4 local harness CLI flags verified (`claude -p`, `omp -p`, `codex exec`, `agy -p`), and raw byte-exact D10 actor parity passes under POSIX `/bin/sh` (`dash`) including `evc-git-manager.md` (14402 B).

Two narrow warnings remain for literal bot execution: `workflow-map.md:37` prescribes a worker spec for mitigation without naming a role, and `SKILL.md:10` omits `inbox` (used at `SKILL.md:69`) from the `--environment local` rule and `ORCA_PAIRING_CODE` from the mail guard.

## Cycle 1 Finding Status (15 Items)

| ID | Cycle 1 Finding | Status | Cycle 2 Evidence |
|---|---|---|---|
| C1 | `SKILL.md` Step 5 silent-pass & `/bin/sh` `<(...)` | **Fixed** | `SKILL.md:31-41`: POSIX `mktemp` + `tail -n +` + `grep -q` + heading/newline guard + `tail -c \| cmp`. Verified raw byte-exact on `evc-git-manager.md` (14402 = 14402 B). (See S1 for minor edge hardenings.) |
| W1 | `review-x-risk` dir trap & reviewer write-scope conflict | **Fixed** | `workflow-map.md:27` & `task-spec-template.md:64-65`: `<plan-file>` (readable file, never folder); writes = assigned review report + risk report under `plans/reports/`. |
| W2 | `code, auto` missing High non-override & mitigation invalidation | **Fixed** | `workflow-map.md:61-62`: "Review approval never overrides High"; file-changing mitigation voids approval, retests, re-reviews (same cycle count), reassesses, then only Proceed/Abort if still High. |
| W3 | Mitigation missing confirmation & decline/evidence-only branches | **Fixed** | `workflow-map.md:37-41`: requires `orca orchestration ask` before edits + owner `reply`; covers edits applied, declined/unchanged, and evidence-only branches. (New gap: role unnamed — see W1 below.) |
| W4 | `antigravity-cli-surface.md` `--environment`, report target, receipt keys | **Fixed** | `:9` specifies `bot:<BotName>` + `--item <n>`/`--chat <id>`; `:21-26` drops absent `receipt.mode` and aligns with `worktree create --help` + bundle (`prompt.outcome` live check deferred to phase 06); `:35,38` removes `--environment` from `send` and documents non-delivery rule. |
| W5 | `SKILL.md` Step 10 ledger self-block & rollback semantics | **Fixed** | `SKILL.md:59`: `(the run ledger aside)`, `git merge --abort` on conflict, `git reset --keep <pre-integration-sha>` after failed checks, never `reset --hard`. |
| W6 | `SKILL.md` missing `--environment local` on follow-ups | **Partial** | `SKILL.md:10` adds global `--environment local` rule for 6 work commands and correctly bans `--environment` on `send`/`reply`/`ask`, but omits `inbox` used at `SKILL.md:69` (see W2 below). |
| W7 | `README.md` seed ambiguity & Verify memory-diff order | **Fixed** | `README.md:55` clarifies kept file vs mode-only seed + `workers.roles` requirement; Verify 2 (`:73-80`) runs memory diff before Verify 3 (`:82`) dry-run chat. |
| S1 | `SKILL.md` receipt model check false-stop when omitted | **Fixed** | `SKILL.md:55`: "plus the model when the route sets one"; null-waiver ban kept at `:65`. |
| S2 | `harness-invocation.md` `evc-<role>.md` double prefix | **Fixed** | `harness-invocation.md:9-14,18`: `<role>.md`/`.toml`/`.agent.md` with `<role>` = `evc-tester`. |
| S3 | `task-spec-template.md` unqualified `worker_done` flags | **Fixed** | `task-spec-template.md:34`: `--files-modified` when files changed; `--report-path` when a report was written. |
| S4 | `antigravity-cli-surface.md` stale worker, `--setup inherit`, HEAD check | **Fixed** | `antigravity-cli-surface.md:5,17,26`. |
| S5 | `README.md` trailing slash & Uninstall `forget` line | **Fixed (partial by design)** | Trailing slash fixed (`README.md:33`). `forget` line deliberately omitted per phase-02 spec ban on memory `forget` steps. |
| S6 | `workflow-map.md` plan follow-up limit is not approval | **Fixed** | `workflow-map.md:81`: "The limit is not approval: unresolved severe findings or missing coverage still block." |
| S7 | `SKILL.md` optional `--item <n>` on `worker-start` | **Fixed** | `SKILL.md:49,52`. |

Note: Tester's retest defect O-2 (auto-mode push enforcement) is also fixed (`task-spec-template.md:25` adds `Never push unless this spec says to push.`, aligning with `workflow-map.md:63` and `SOUL.md:17`).

## Critical Issues

None.

## Warnings

1. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md:37` — Mitigate step prescribes a worker spec without naming a role.**
   - **Concrete failure:** Line 37 says `"A step runs /evc-cmd-review-x-risk without --assess-only... Its spec says: do not use your own question tool; send the proposed edits and their files with orca orchestration ask, and edit only after a reply that approves them."` Every worker step must pass `--role <role>` to `orchestration-mode.cjs` (`SKILL.md:18`) and embed `~/.claude/agents/<role>.md` (`SKILL.md:32`), so a literal coordinator has no role to route or embed. Guessing `evc-code-reviewer` (preceding Step 4) contradicts its read-only scope (`task-spec-template.md:65`), while running inline contradicts the `orca orchestration ask` worker-spec rule.
   - **Smallest fix:** Name the mitigation role in `workflow-map.md:37` (e.g., `evc-fullstack-developer`, with owned paths bounded to the proposed mitigation files) so SKILL Steps 4–5 resolve cleanly.

2. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:10,69` — `inbox` omitted from `--environment local` rule and `ORCA_PAIRING_CODE` omitted from mail guard.**
   - **Concrete failure:** Line 10 mandates `--environment local` on six named work commands (`run-create`, `task-create`, `worker-start`, `task-list`, `worker-list`, `worker-release`) and stops before mailing if `ORCA_ENVIRONMENT` is set. Line 69 reconciles unresolved outcomes with `orca orchestration inbox`, which accepts `--environment local` (verified via `orca orchestration inbox --help`) and otherwise follows `ORCA_ENVIRONMENT`/`ORCA_PAIRING_CODE`. With `ORCA_ENVIRONMENT` set to a paired server, a literal bot omits `--environment local` on `inbox` and inspects the remote server's mailbox. Likewise, if `ORCA_PAIRING_CODE` is set (documented beside `ORCA_ENVIRONMENT` in every Orca command's `--help`), line 10 does not stop before mailing.
   - **Smallest fix:** Add `inbox` (and `worker-stop`, referenced by `antigravity-cli-surface.md:5`) to the `--environment local` list on `SKILL.md:10`, and change the last sentence to `If ORCA_ENVIRONMENT or ORCA_PAIRING_CODE is set, stop before mailing and tell the owner.`

## Suggestions

1. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:29,34,37-39` — Harden Step 5 actor-body snippet against frontmatter-less files, paths with spaces, and `/tmp` leaks.**
   - **Concrete failure:** (a) Line 34 (`awk '/^---$/ && ++n==2 {print NR; exit}'`) does not require line 1 to be `---`; a file lacking frontmatter with two `---` markdown rules silently drops everything above the second `---` and prints `actor-ok` (verified live: `rc=0`, `actor-ok`). (b) Unquoted `<spec>` on lines 37–39 fails if the spec path contains spaces (verified live: `rc=1`). (c) `body=$(mktemp)` is never deleted, leaking one `/tmp` file per launch (verified live: 1 leaked file). Also, writing `<spec>` inside the repo checkout would leave an untracked file that trips Step 10's clean-target check unless placed outside the checkout (e.g., `/tmp` or `<bot-home>/runs/`).
   - **Smallest fix:** Anchor frontmatter with `awk 'NR==1{if(!/^---$/)exit 1;next} /^---$/{print NR;exit}' "$src"`, quote `"<spec>"`, add `rm -f "$body"` (or `trap 'rm -f "$body"' EXIT`), and recommend writing specs under a temp/run folder outside the repo and `memory/`.

2. **`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:28` — Clarify `"no route"` vs non-role (`class`/`default`) routes on explicit Orca requests.**
   - **Concrete failure:** Line 28 (`The owner explicitly asks for an Orca worker and the result has no route: stop and ask for a route.`) is ambiguous when `orchestration.json` returns `source:"default"` or `source:"class"` with a non-null `worker` object (which line 25 sends to a native subagent under D2). A literal bot might think a route exists or silently downgrade to native.
   - **Smallest fix:** Change `"has no route"` to `"has no role route (source:\"role\")"`.

3. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/antigravity-cli-surface.md:24` — Verify whether `journaled` is a valid terminal `prompt.outcome` in phase 06.**
   - **Concrete failure:** Line 24 hard-stops unless `result.launch.prompt.outcome` is `handed-to-terminal`, whereas Orca's CLI bundle text also names `journaled` as a delivered launch prompt outcome. If a healthy terminal launch returns `journaled`, a literal bot false-stops.
   - **Smallest fix:** Verify on the phase 06 live launch; if `journaled` occurs on valid launches, allow `handed-to-terminal` or `journaled` (or document why `journaled` must stop).

4. **`bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md:101` — Cite Phase 1.5 for doc-count scout sizing.**
   - **Concrete failure:** Minor reference drift: line 101 cites `"the sizing in its Phase 1"`, while `evc-cmd-docs-x-update.md` places the doc-count scout sizing table in `Phase 1.5: Parallel Documentation Reading` (lines 16–28) and codebase scouting in `Phase 1`.
   - **Smallest fix:** Change `"in its Phase 1"` to `"in its Phase 1 / Phase 1.5"`.

## Reviewed Files

- `bots/orca/coordinator/README.md` (109 lines)
- `bots/orca/coordinator/SOUL.md` (22 lines)
- `bots/orca/coordinator/memory-seed.md` (9 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md` (84 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md` (113 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/task-spec-template.md` (68 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/harness-invocation.md` (21 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/antigravity-cli-surface.md` (40 lines)

Cross-checked against: `plan.md`, `phase-02-coordinator-bot-kit.md`, `reports/evc-code-reviewer-261212-phase-02.md`, `reports/evc-tester-261212-phase-02-cycle2{,-retest,-retest-2}.md`, and native command sources `.evcrate/source/.claude/commands/evc-cmd-{code,code-x-no-test,code-x-auto,code-x-parallel,review-x-risk,plan,plan-x-hard,fix,fix-x-hard,debug,test,docs-x-update,scout,journal,brainstorm}.md`.

## Validation Commands & Results

| Check | Command (abridged) | Exit | Result |
|---|---|---|---|
| Base SHA & file inventory | `git rev-parse --short HEAD`; `find bots/orca/coordinator -type f \| sort`; non-`.md` / executable counts | 0 | `a54507b4`; 8 `.md` files, 0 scripts, 0 executable |
| Spec limits & headings | `wc -l SKILL.md`; frontmatter extract; SOUL first-paragraph byte count & placeholder grep; template H2 count | 0 | `SKILL.md` 84 lines (≤150), keys `name`/`description`; SOUL 129 B (≤200), 0 placeholders; template 6 H2 |
| Route values & PII | `grep -rn -E 'gemini-\|claude-(opus\|haiku\|sonnet)\|gpt-\|o[134]-\|deepseek-'`; PII regex | 1 / 1 | 0 route values, 0 PII |
| README memory safety | `grep -n -i -E 'forget\|\brm\b\|overwrite' bots/orca/coordinator/README.md` | 0 | Only line 51 (`rm -rf <bot-home>/skills/evc-orca-coordinator`) |
| Relative links | Python resolver across all 8 `.md` files | 0 | 6/6 links valid |
| Installed harness paths | `test -e` on all 15 paths in `harness-invocation.md` | 0 | 15/15 `OK` |
| Harness CLI flags | `{claude,omp,codex,agy} --help` | 0 | `claude -p`, `omp -p`, `codex exec`, `agy -p` all confirmed (`pi` not installed, marked unverified) |
| Orca CLI help & skill | `~/.config/orca/cli/bin/orca` `--help` (14 subcommands) + `skills get orchestration --full` | 0 | Flags verified; `send --help` confirms `--environment` delivers no mail from an agent; `inbox --help` confirms `--environment <selector>` |
| Agent frontmatter audit | Python check across all 17 `~/.claude/agents/evc-*.md` | 0 | 17/17 start with `---\n` on line 1; 2 lack trailing LF (`evc-brainstormer.md`, `evc-git-manager.md`) |
| Step 5 snippet edge tests (`sh` = `dash`) | Extracted `SKILL.md:32-40` run in scratch `mktemp -d`: (1) no-frontmatter file with two `---` rules, (2) spec path with space, (3) `evc-git-manager.md` raw bytes + `/tmp` leak | 0 / 1 / 0 | (1) `rc=0`, `actor-ok`, top dropped (S1a); (2) `rc=1` unquoted `<spec>` (S1b); (3) `14402 == 14402` exact match, 1 leaked temp file (S1c) |

## Unresolved Questions

1. **Live `worktree create --json` receipt schema (`antigravity-cli-surface.md:21-26`):** Confirm on phase 06's live launch whether `result.launch.outcome.kind`, `outcome.handle`, `receipt.detail`, and `prompt.outcome` match at runtime, and whether `prompt.outcome` is `handed-to-terminal` or `journaled`.
2. **Mitigation worker role (`workflow-map.md:37`):** Should mitigation run under `evc-fullstack-developer` (bounded to proposed files) or split into a read-only proposal + implementer apply?
3. **Interactive prompt rerouting in mitigation (`workflow-map.md:37`):** Confirm in phase 06 that a worker running `/evc-cmd-review-x-risk` reliably obeys the spec instruction to use `orca orchestration ask` before editing.
4. **`--agent omp` availability & `evc-git-manager.md` push snippet:** Still pending phase 06 / outside kit scope (`omp` absent from `worker-start --help` sample list; `~/.claude/agents/evc-git-manager.md:113,128` contains unconditional `git push` snippets gated only by `:134` and now `task-spec-template.md:25`).
