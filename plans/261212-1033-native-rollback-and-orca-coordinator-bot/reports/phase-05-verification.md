# Phase 05 verification: regenerate-and-verify

## Commands and exit codes (run sequentially, idle host)
| Command | Exit |
|---|---|
| `npm run build` | 0 |
| `npm run distribute:build` | 0 |
| `npm run distribute:build -- --target <t>` for antigravity, claude, codex, copilot, omp, pi, vscode | 0 each |
| `npm run distribute:check` | 0 |
| `npm test` | 0 |
| `node --test .evcrate/targets/pi/tests/*.test.mjs` | 0 (59 pass, 0 fail) |

Independent rerun (`phase-05-tester.md`): 15 `npm test` scripts 861 tests, 859 pass, 0 fail, 2 environment-gated skips (Windows-only suite; VS Code CLI absent); Pi 59/59; total 920 / 918 pass. `distribute:check` ok after the rerun. Original logs lived in the session scratchpad, which was removed before counts were copied.

## Projection checks
- Canonical `.evcrate/source/.claude`: no file modified after build start.
- `git diff --summary HEAD`: only the Phase 04 test deletion. This does not prove file modes are unchanged: the repo has `core.filemode=false` (review W1). Reviewer found on-disk mode mismatches that affect neither publish nor commit.
- Changed paths: none outside projections, manifests, registry and earlier-phase paths.
- Orca files in projections: 47 = 40 baseline + 7 selector copies; no new paths.
- Selector copies (excl. canonical): 7; all copies hash `2e812bcad3ee`, print `"source":"role"` for `evc-tester`.
- References to `orchestration-mode` outside inventories: none.
- `Active installed EVCrate resource root` / `native delegation mode`: none.
- Merge-risk text: present in `.omp`, `.pi`, `.claude-projection` code commands; Codex commands project to `.agents/skills` (card in `code`, `code-x-no-test`, `code-x-parallel`; `review-x-risk` also in `code-x-auto`, `cook`, `git-x-pr`).

## Deviations from plan
- `git diff --quiet -- .evcrate/source/.claude` cannot pass (Phase 03–04 edits uncommitted); used modification-time check instead.
- Plan step 5 names `.codex`; Codex command text is under `.agents`.
- Delegation: owner chose native subagents for this run (2026-12-13), overriding installed Orca rules and workspace `mode: orca`; no config changed.

## republish-home: dry run (2026-12-13, run by owner; exit 0)
- 528 update, 15 create, 1 preserve, rest noop; 0 delete, 0 conflict. Selector copies not deleted.
- Creates: `merge-risk`, `show-me`, `review-x-risk` in codex, pi and vscode.
- All 528 files to be updated copied and hash-verified to `~/evc-config-backup-261213/all-updates/` (`.codex/.evcrate.json` does not exist).
- Never committed by EVCrate (user content or path-rewritten): `.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.gemini/config/hooks.json`, and three `.evcrateignore` files (`.claude`, `.gemini/config`, `.omp/agent/evcrate`; only edit: `target/` commented out). Other 521 match earlier EVCrate versions.
- Restore after apply: user keys and Orca hooks into the new config files; `#target/` in the ignore files.

## republish-home: apply and restore (2026-12-13)
- Owner approved dry run, ran `publish --apply`: exit 0, publication committed, release record `complete`. VS Code companion install skipped (no flag).
- Publish dropped user keys and Orca hooks from config files, as review C1 predicted. Restored 7 files from backup (owner-approved). Before restore: new content was a subset of old, and publisher's own pre-apply backups matched mine. No EVCrate entry lost.
- Checks: 7 selector copies, hashes equal canonical (`2e812bcad3ee`); `--role evc-tester` prints `"source":"role"`; `Subagent Completion Contract` count 1; `orca` in HOME protocol 0; `~/.evcrate/orchestration.json` untouched (mtime 2026-12-08).
- Restored files differ from the published ones, so the next publish overwrites them again. Back up first, or fix the publisher to merge.

## Unresolved questions
- Should the publisher merge user config files (review C1)?
