# Merge Risk: coordinator evc-cmd-* routing (plan 261215-2350)

## Diff scope

- Mode: working tree. Plan: `plans/261215-2350-coordinator-evc-cmd-routing/plan.md` (phases 01-03 + Phase 04 docs; live rollout/smoke not run).
- Base: **HEAD (`45e48d4c`)**, explicit deviation from the default `origin/main`. `git merge-base origin/HEAD HEAD` = `7292b6e5`, 35 commits back, diff = 8121 files / ~2.08M lines (earlier plans, build output), useless for judging this plan. All of this plan's work is uncommitted on top of HEAD.
- Delta vs HEAD (tracked, `bots tests docs`): 20 files, +564/-451. Untracked: `docs/orca-bot-architecture.md`, `tests/bots/workflow-map-routing.test.mjs`, 7 files in `tests/fixtures/bots/orca-project-bot-1.0.0/`.
- Zero edits to `src/**`, `package.json`. `.evcrate/**` shows build-output churn from earlier work (not inspected line by line: evidence gap).

## Visual

```text
Coordinator kit (bots/orca/coordinator)            Project-bot kit 1.0.0 -> 1.1.0
  SKILL.md        steps 4/5a/5b  ~/.claude hardcode -> first-installed selector,
                                 + [ -f ] Command Reference (no body read)
  harness-invocation.md  6-row table -> 7-target HOME/Project matrix (+copilot, OMP fix)
  task-spec-template.md  + ## Command Reference (before Execution Constraints)
  workflow-map.md        +70-command route table, +fix route table, +reroute rule
  project-bot-implementor.md  +turn table, +orca bot set (idle-only), actor body on --chat new only
  SOUL/README/memory-seed     one line each
                  |  shared strings (Prohibitions, reply, reuse line) byte-identical
                  v
  project-bot: template 1.1.0, SOUL blocks how-i-work/never, SKILL.md, reply-and-handoff.md, seed
Tests: workflow-map-routing (29: 9 pos / 20 neg)   bots-kit-integration (+1.0.0 -> 1.1.0 upgrade)
Docs : orca-bot-architecture (+25), system-architecture (790->791), changelog (+6)
```

## Risk card (final)

**Merge risk: medium**

**Alignment:** decent 👀
- Phases 01-03 map one-to-one to the plan: `workflow-map.md` 176 lines (cap 220), `SOUL.md` 25 (cap 35), shared strings identical (`grep -cF` = 1 in both kits, reviewer check 1).
- Drive-bys in the same uncommitted tree from the earlier plan: `docs/project-changelog-archive.md` (358 lines changed), `docs/project-changelog.md` (141), `docs/project-roadmap.md`, `docs/codebase-summary.md`, README bots CLI lines. Not this plan's work; commit separately (review W5).
- Deviations disclosed by workers: `--environment local` added to `orca bot set`; selector order claude-first chosen by worker A (plan fixed none).

**Impact:** medium 👀
- No `src/**` or `package.json` change; effect is on agent instructions that reach live bots through `evcrate bots update` (`bots/orca/project-bot/template.json` 1.0.0 -> 1.1.0, `SOUL.template.md` managed blocks, `SKILL.md` +30/-4).
- Sensitive area: this widens what a bot may do (scoped `evc-cmd-code`/`fix`/`plan` execution) and relies on a prose boundary override. Forbidden steps stay listed in the Never block, but the shared Prohibitions string does not name tests (review W3).
- Residual shell issues: `bots/orca/project-bot/skills/evc-project-implementor/SKILL.md:97` `test -r <File>` unquoted and no `evc-cmd-*` basename check (W1); `SKILL.md:20` `--root <repo>` unquoted (W2).

**Verification:** decent 👀
- In a clean copy (real tree blocked, see Error detection): `npm run build` exit 0; `npm test` exit 0, 984 tests, 982 pass, 0 fail, 2 skipped; `distribute:check` exit 0; `release:check` exit 0 (evc-tester report).
- Own re-run: `node --test tests/bots/workflow-map-routing.test.mjs` 29/29; reviewer: `tests/bots` 106/106, fixture `cmp`-identical to `git show 45e48d4c`, 21 HOME paths `test -f` ok.
- Gap: no live rollout or smoke (`orca bot set` idle path, cross-harness resolution, bot fix turn) and the routing test proves the tables, not how a model reads a request. Gap stated in changelog and `docs/orca-bot-architecture.md` section 7.

**Rollback cost:** low ✅
- Instruction/doc/test files only, all revertable from git; no data migration. Live bots upgrade through `evcrate bots update` with automatic `bot-backups/<name>-<ts>/backup.json` and a documented Coordinator `.bak-<yymmdd>` copy (`plans/261215-2350-coordinator-evc-cmd-routing/phase-04-docs-migration-and-verification.md` Risk Assessment). Rolling back after a live apply is a manual restore, but nothing is applied yet.

**Error detection:** decent 👀
- Good: an unreadable `File:` makes the bot reply `Status: blocked`; a missing target install or remote target makes Coordinator stop; Codex TOML decode fails closed (worker A: 17/17 decode, 5 broken copies stop with rc=1); routing test has 20 mutation negatives.
- Gaps: remote-target stop is prose only (review S4); real-tree `npm test` currently fails in `tests/distribution/release-and-cutover.test.mjs:90` with `PATH_UNSAFE` because a live session lock `.claude/scheduled_tasks.lock` sits in the repo root (copy run passes), so the full gate has not run green in the actual tree; no runtime monitor for a bot that ignores its Execute scope beyond Coordinator's post-turn diff check.

## Evidence

| Check | Result |
|---|---|
| `npm run build` (copy) | exit 0 |
| `npm test` (copy) | exit 0, 982 pass / 0 fail / 2 skipped of 984 |
| `npm run distribute:check`, `release:check` (copy) | exit 0 / exit 0 |
| `node --test tests/bots/workflow-map-routing.test.mjs` (real tree) | 29/29 |
| `node --test tests/distribution/release-and-cutover.test.mjs` (real tree) | `PATH_UNSAFE`, cause `.claude/scheduled_tasks.lock` |
| code review | 8.5/10, 0 critical, 5 warnings, 4 suggestions |

## Unresolved questions

1. Should the lock-bearing `.claude/` be cleared (or the gates run outside this session) for a green real-tree `npm test`?
2. Is the claude-first selector order intended?
3. Should the bot reject a `File:` that is not an `evc-cmd-*` path (W1)?
4. Owner approval pending for the live rollout (needs `evcrate` on Orca PATH and the `SmokeTest` repo).
