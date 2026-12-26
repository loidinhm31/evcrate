# Phase 5: Windows and WSL validation, rollout

## Context Links
- [Plan](plan.md)
- [Windows support constraints](../261225-0930-windows-support/plan.md) (sandboxed test folders, Developer Mode, Git `bash` first on `PATH`)
- [Backup guidance](../../docs/upgrade-backup-and-leftover-guidance.md#whole-file-config-replacement-no-merge)
- [Manual restore of a bot](../../docs/orca-bot-architecture.md#manual-restore-from-backupjson)

## Overview
Priority P2 · pending · Prove the behaviour on both targets and roll it out in order.

## Key Insights
- WSL `Ubuntu-22.04` has Node 26.13.1 and git, but no `orca`, `claude`, `omp`, `agy`, `codex` or `evcrate` (checked 2026-12-26). Tests can run there now; a live launch cannot.
- The paired Linux Orca server is not WSL and does not count.
- This machine has all seven targets published; every selector copy equals the base source.
- `publish --apply` replaces HOME settings and hook files without merging; with no `--target` it publishes all seven.
- `bots update --apply` needs an idle bot, and the bot must restart to use the new ability.
- `EVCRATE_STATE_HOME` and `XDG_STATE_HOME` override `--home` for publication state (`src/context/path-resolution.ts:121-127`); `--state-home` overrides both.

## Requirements
Both platforms validate one recorded SHA, the merged one. Record Windows and Linux results separately; a case not run is never a pass.

**Windows (native):**
1. Sandboxed environment per the Windows support plan: `npm run build`, `node --test tests/integration/orchestration-mode.test.mjs`, `npm run test:bots`, `npm run distribute:check`, `npm run test:adapters`, `npm run test:registry`.
2. The owner, in a shell outside any bot chat: copy every file the backup guidance lists; `node dist/cli/evcrate.js publish --dry-run --json`; with no conflict, `--apply`; restore user keys and hooks. All installed selector copies must hash equal to the merged source. A machine with fewer targets passes one `--target` per installed one. If publish is unavailable, stop: rollout is blocked on the Windows support plan.
3. Same shell, with the Coordinator idle or paused: `node dist/cli/evcrate.js bots update --name <coordinator> --template-dir <checkout>/bots/orca/coordinator --dry-run`, then `--apply`; `node dist/cli/evcrate.js bots status --name <coordinator>` shows 1.1.0. Restart the Coordinator before any case below.
4. End to end in a scratch repository with its own `.evcrate/orchestration.json`:

| Case | `evc-scout` route | Expected |
|---|---|---|
| E1 | claude, `claude-haiku-5-5`, effort `high` | configured, effective, runtime all `high` |
| E2 | same, no effort | reported as not configured, ran at observed value |
| E3 | antigravity, `gemini-4-neon-high` | launched as base model + `high` |
| E4 | antigravity, `gemini-4-neon`, effort `high` | requested and effective `high` |
| E5 | antigravity, `gemini-4-neon-high`, effort `low` | stops before launch |
| E6 | a pair the host does not list | stops; no other worker or effort |
| E7 | omp, `openai-codex/gpt-6-luna:xhigh` | as phase 1 determined |

**Linux (WSL):**
1. `git clone /mnt/g/ws/sharing/evcrate` into the WSL home, check out the recorded SHA, then `npm ci`, `npm run build` and the same test commands.
2. Publish into temporary folders: `node dist/cli/evcrate.js publish --apply --home "$(mktemp -d)" --state-home "$(mktemp -d)" --json`. Run the published selector on the E1–E7 configs (all are valid to the selector), and on `effort` without `model` and an uppercase `effort`, which must give `CONFIG_INVALID`.
3. Live E1 and E2 only after the owner installs and signs in to Orca and a harness in WSL. Until then record `not run`.

**Rollback:** remove `effort` from every config first. Then, after a fresh backup, publish from a checkout of the previous SHA. Restore the kit on an idle bot with `bots update --template-dir <previous kit>` (`--dry-run`, then `--apply`; `src/bots/bot-update-plan.ts` compares content, not version order), or by the manual restore from `backup.json`. Restart the bot.

## Architecture
No product change.

## Related Code Files
- Create: `plans/261226-0837-orca-worker-effort/reports/validation-windows.md`, `validation-wsl.md`

## Implementation Steps
1. Windows tests, backup, publish, bot update, restart, end to end.
2. WSL tests; live cases if prerequisites exist.
3. Only then does the owner add `effort` to live configs.

## Todo List
```evcrate-tasks
[
  {
    "id": "validate-effort-windows",
    "title": "Validate and roll out route effort on native Windows",
    "blocked_by": ["document-route-effort"],
    "allowed_files": ["plans/261226-0837-orca-worker-effort/reports/validation-windows.md"],
    "constraints": ["Owner approval before publish, bot update and live workers", "Back up HOME config before any publish --apply", "The owner runs publish, bot update and restart from a shell outside any bot chat with the Coordinator idle", "Scratch repository only; no live route config edits", "Not executed by a project bot"],
    "acceptance": ["Suites pass or failures are shown to predate this change", "Installed selectors match the merged source and user settings are restored", "The coordinator is 1.1.0 and was restarted before the live cases", "E1 to E7 have observed results matching the expectation"],
    "verification": ["Record the SHA and every command with exit code", "Compare sha256 of installed selector copies with the source", "Attach receipt values and the run ledger lines"]
  },
  {
    "id": "validate-effort-wsl",
    "title": "Validate route effort on Linux through WSL",
    "blocked_by": ["document-route-effort"],
    "allowed_files": ["plans/261226-0837-orca-worker-effort/reports/validation-wsl.md"],
    "constraints": ["Same SHA as the Windows run", "Temporary publication home and state home only", "No installs or sign-in without the owner", "Live cases without prerequisites are reported not run"],
    "acceptance": ["Selector, bot, adapter, registry and distribution checks pass in WSL", "Published selector returns the expected results for the valid and invalid configs", "Live E1 and E2 are either observed or explicitly not run with the missing prerequisite"],
    "verification": ["wsl.exe -d Ubuntu-22.04: record the SHA and each command and exit code"]
  }
]
```

- [ ] <!-- evcrate-task:validate-effort-windows --> Validate on Windows
- [ ] <!-- evcrate-task:validate-effort-wsl --> Validate on Linux via WSL

## Success Criteria
Both reports exist and state what was and was not run.

## Risk Assessment
- Windows publish intermittent `PUBLICATION_FAILED` (Windows support phase 2): use `evcrate recover`, report it.
- A missed backup loses user keys and hooks: no `--apply` before the copies exist.

## Security Considerations
Sign-ins are done by the owner; reports hold no tokens, settings content or account data. Backups stay on the machine.

## Next Steps
Owner decides which live routes get `effort`.
