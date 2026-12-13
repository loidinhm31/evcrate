# Code Review: Phase 02 — Coordinator Bot Kit (Cycle 3)

- **Score:** 9.5/10
- **Task:** `task_eed401abd7b6` · **Dispatch:** `ctx_1a7c42fe5d24` · **Base SHA:** `a54507b4` · **Date:** 261212
- **Scope:** 8 untracked `.md` files under `bots/orca/coordinator/` (465 lines total). Read-only review; wrote only this report. No kit, plan, git, or `~/.orca/bots/` edits.
- **Counts:** Critical: 0 · Warnings: 0 · Suggestions: 0

## Overall Assessment

Cycle 3 resolves both Cycle 2 warnings (W1, W2) and all three actionable Cycle 2 suggestions (S1, S2, S4) cleanly, with no regressions introduced across the 8 kit files. Static, structural, security, CLI-flag, and POSIX `/bin/sh` (`dash`) + `bash` execution checks all pass: 8 plain `.md` files, 0 scripts, 0 PII, 0 hardcoded model routes, `SKILL.md` 83 lines (≤150) with exact `name`/`description` frontmatter, `SOUL.md` first paragraph 129 B (≤200) with 0 placeholders, 6/6 relative links valid, all 8 `--environment local` commands and 3 mail commands match `orca --help`, and Step 5 actor-body append/verify passes 17/17 real agents (including `evc-git-manager.md` with spaces in spec path and zero `/tmp` temp files) plus 14/14 edge/negative cases without mutating `<spec>` on failure. Remaining 0.5 reflects only runtime behaviors intentionally deferred to phase 06 live launch.

## Cycle 2 Finding Status (6 Items)

| ID | Cycle 2 Finding | Status | Cycle 3 Evidence |
|---|---|---|---|
| W1 | `workflow-map.md:37` Mitigate step omitted role | **Fixed** | `workflow-map.md:37` names `evc-fullstack-developer`, bounds owned paths to phase owned paths + new risk report under `plans/reports/`, keeps `orca orchestration ask` + owner `reply` gate; `~/.claude/agents/evc-fullstack-developer.md` verified present with no contradiction against `evc-cmd-review-x-risk.md`. |
| W2 | `SKILL.md:10,69` omitted `inbox` from `--environment local` & `ORCA_PAIRING_CODE` from mail guard | **Fixed** | `SKILL.md:10` lists all 8 work commands (`run-create`, `task-create`, `worker-start`, `task-list`, `worker-list`, `worker-stop`, `worker-release`, `inbox`) for `--environment local` (all 8 confirmed via `--help`), guards both work and mail with `ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE`, and keeps `--environment` banned on `send`/`reply`/`ask` (matches `send --help`). `antigravity-cli-surface.md:14` also passes `--environment local` on `worktree create`. |
| S1 | `SKILL.md:29,34,37-39` Step 5 frontmatter anchor, quoting, `/tmp` leak, spec placement | **Fixed** | `SKILL.md:29` places spec outside project checkout & `memory/`; `:32-39` anchors frontmatter at `NR==1`, quotes `"$spec"` everywhere, uses `body()` function (0 `/tmp` files) + `cksum` byte check. Passes 17/17 real agents under `/bin/sh` and `bash` with spaces in path, plus 14/14 edge/negative cases (including missing `<spec>`). |
| S2 | `SKILL.md:28` `"no route"` ambiguity on explicit Orca requests | **Fixed** | `SKILL.md:28` now specifies `no role route (source:"role")`, matching the Step 4 table cleanly. |
| S3 | `antigravity-cli-surface.md:24` `journaled` vs `handed-to-terminal` receipt | **Deferred (by plan)** | Deliberately deferred to phase 06 live launch; tracked in Unresolved Questions. |
| S4 | `workflow-map.md:101` docs scout sizing citation | **Fixed** | `workflow-map.md:101` cites `Phases 1 and 1.5` alongside `Phase 2: Documentation Update`, matching `evc-cmd-docs-x-update.md:5,16-28,38`. |

Note: `README.md` Uninstall still deliberately omits a memory `forget` line per phase-02 spec ban.

## Critical Issues

None.

## Warnings

None.

## Suggestions

None.

## Reviewed Files

- `bots/orca/coordinator/README.md` (109 lines)
- `bots/orca/coordinator/SOUL.md` (22 lines)
- `bots/orca/coordinator/memory-seed.md` (9 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md` (83 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md` (113 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/task-spec-template.md` (68 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/harness-invocation.md` (21 lines)
- `bots/orca/coordinator/skills/evc-orca-coordinator/references/antigravity-cli-surface.md` (40 lines)

Cross-checked against: `plan.md`, `phase-02-coordinator-bot-kit.md`, `reports/evc-code-reviewer-261212-phase-02-cycle2.md`, `reports/evc-tester-261212-phase-02-cycle3.md`, `~/.claude/agents/evc-fullstack-developer.md`, `.evcrate/source/.claude/commands/evc-cmd-{code,review-x-risk,docs-x-update}.md`.

## Validation Commands & Results

| Check | Command (abridged) | Exit | Result |
|---|---|---|---|
| Base SHA & inventory | `git rev-parse --short HEAD`; `find bots/orca/coordinator -type f`; `wc -l`; non-`.md`/exec/`^#!` | 0 | `a54507b4`; 8 `.md` files (465 lines), 0 scripts, 0 executable, 0 shebang |
| Spec limits & frontmatter | `wc -l SKILL.md`; frontmatter key parse; SOUL 1st-para `wc -c` & placeholder grep | 0 | `SKILL.md` 83 lines (≤150), keys `['name', 'description']`; SOUL 129 B (≤200), 0 placeholders |
| Route values & PII | `grep -rn -E 'gemini-\|claude-(opus\|haiku\|sonnet)\|gpt-\|o[134]-\|deepseek-'`; PII/path regex | 1 / 1 | 0 route values, 0 PII |
| Relative links | Python resolver across all 8 `.md` files | 0 | 6/6 valid, 0 broken |
| Orca CLI flags | `~/.config/orca/cli/bin/orca orchestration <11 cmds> --help` + `worktree create --help`; `grep -rn 'orca ' bots/orca/coordinator/` | 0 | All 8 work cmds + `worktree create` support `--environment local` & `--pairing-code`; `send --help` confirms `--environment` delivers no mail from an agent; all kit invocations consistent |
| Step 5 snippet (real + edge) | Extracted `SKILL.md:32-39` run in scratch `mktemp -d` under `/bin/sh` (`dash`) & `bash` against 17 `~/.claude/agents/evc-*.md` (space in spec path) + 13 fixture cases + missing `<spec>` test + `tail -c "   3"` | 0 | `/bin/sh` 17/17 byte-exact PASS; `bash` 17/17 byte-exact PASS; 14/14 edge/negative cases PASS (0 spec mutations on fail, 0 `/tmp` leaks); `tail -c "   3"` exit 0 (`def`) |

## Unresolved Questions

1. **Live `worktree create --json` receipt schema (`antigravity-cli-surface.md:21-26`):** Confirm on phase 06 live launch whether `result.launch.outcome.kind`, `outcome.handle`, `receipt.detail`, and `prompt.outcome` match at runtime, and whether `prompt.outcome` returns `handed-to-terminal` or `journaled` (Cycle 2 S3).
2. **Mitigation worker `ask` obedience (`workflow-map.md:37`):** Confirm in phase 06 that an `evc-fullstack-developer` worker running `/evc-cmd-review-x-risk` reliably obeys the spec instruction to use `orca orchestration ask` before edits rather than a local question tool.
3. **`--agent omp` availability & `evc-git-manager.md` push snippet:** Pending phase 06 / outside kit scope (`omp` absent from `worker-start --help` sample list; `~/.claude/agents/evc-git-manager.md:113,128` push snippets remain gated by `task-spec-template.md:25`).
