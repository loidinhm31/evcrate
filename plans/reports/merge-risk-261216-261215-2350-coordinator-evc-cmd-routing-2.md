# Merge Risk (cycle 2): coordinator evc-cmd-* routing (plan 261215-2350)

Re-assessment after review cycle 1 fixes. Scope, base (HEAD `45e48d4c`, explicit, since `origin/main` gives an 8121-file diff) and visual are unchanged from `merge-risk-261216-261215-2350-coordinator-evc-cmd-routing.md`. Delta since cycle 1: 7 files edited by worker E (W1-W4, S1-S4 fixes); no new files.

## Risk card (final)

**Merge risk: medium**

**Alignment:** decent 👀
- Fixes stay inside the plan's files; shared strings still byte-identical (`grep -cF` = 1 in both kits, reviewer cycle 2).
- Drive-by still in the tree: `docs/project-changelog-archive.md` condensed 799 -> 699 lines, losing three `####` subsections of the 2026-09-08 Phase 10 entry (reviewer W-A). Earlier plan's work, not this plan's; owner has not confirmed it is intended.

**Impact:** medium 👀
- Still instruction-kit changes that reach live bots via `evcrate bots update` (`bots/orca/project-bot/template.json` 1.1.0). Tightened by W1: bot rejects any `File:` not `evc-cmd-<name>.md` or `evc-cmd-<name>/SKILL.md` (`bots/orca/project-bot/skills/evc-project-implementor/SKILL.md:40`), and W2/S4 quote and guard the coordinator snippets (`bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:22,56-60`; reviewer ran injection cases, no `/tmp/pwned-*`).
- Residual: scope boundary for fix-x-test still prose (W3 clarified at `workflow-map.md:156`, bot `SKILL.md:61`).

**Verification:** decent 👀
- Clean copy re-run after fixes: `npm run build` exit 0; `npm test` exit 0 (`test:bots` 106/106, 2 environmental skips: Windows-only, no VS Code CLI); `distribute:check` exit 0; `release:check` exit 0 (evc-tester, logs `gateN2-*.log`).
- Real tree: `node --test tests/bots/*.test.mjs tests/cli/bots-*.test.mjs` 123/123 (worker E and reviewer). Real-tree distribution test still blocked by `.claude/scheduled_tasks.lock`.
- Gaps: no live rollout or smoke; the new path-shape rule is prose-only (no test, reviewer S-B).

**Rollback cost:** low ✅
- Instruction, doc and test files in git; live bot updates have automatic `bot-backups/` snapshots; nothing applied to live bots yet.

**Error detection:** decent 👀
- Bad `File:` shape or unreadable file -> `Status: blocked`; routing test has 20 mutation negatives; Codex TOML fails closed.
- Gap: remote guard prints `remote target: stop` and exits 0 (reviewer S-C), relying on prose to stop; no runtime check that a bot stays inside its Execute scope beyond Coordinator's post-turn diff check.

## Evidence

| Check | Result |
|---|---|
| clean copy `npm run build`, `npm test`, `distribute:check`, `release:check` | exit 0 / 0 / 0 / 0 |
| `node --test tests/bots/*.test.mjs tests/cli/bots-*.test.mjs` | 123 pass, 0 fail |
| code review cycle 2 | 9.0/10, 0 critical, 1 warning, 3 suggestions |

## Unresolved questions

1. Was the changelog-archive condensation intended (reviewer W-A)?
2. Accept the 2 environmental skips (Windows, VS Code CLI)?
3. Live rollout/smoke needs owner approval, `evcrate` on Orca PATH and the `SmokeTest` repo.
