# Tester report: interactive CLI phase 8 (verification gates)

- Task: `interactive-full-gates` (task_19bc1af6520f, dispatch ctx_997d60d5a1b4)
- HEAD tested: `479e452ce41a5dd4bb49d32ef6e49ea0839249b5` (feat/interactive-cli); base `96c0b66d`
- Worktree: clean before and after (`git status --porcelain` empty). No commits, no edits.
- Temp root: `/var/tmp/evc-tester-dyhME5` (TMPDIR under it; deleted at end). Part B used HOME, EVCRATE_HOME, EVCRATE_STATE_HOME inside it.
- Overall status: **FAIL**. Two gates exit 1 on this HEAD. Hands-on checks mostly pass; one recovery path not reproduced.

## Part A: repository gates

| Gate | Result | Exit | Evidence |
|---|---|---|---|
| `npm run build` | PASS | 0 | Rerun alone, `logs/gate-build-rerun.log`. First attempt log had no exit line, so rerun used. |
| `npm test` chain, first 4 suites (protocol, cli, bots, primitives) | PASS | chain passed them | protocol 17/17; cli 343 tests, 342 pass, 0 fail, 1 skip (Windows-only native suite); bots 130/130; primitives 24/24 |
| `npm test` chain, `test:adapters` | **FAIL** | 1 | 247 tests, 239 pass, **8 fail**, 0 skip. Same on rerun alone. |
| `test:vscode-companion` | PASS | 0 | 60/60, 0 skip |
| `test:registry` | PASS | 0 | 32/32 |
| `test:scopes` | PASS | 0 | 5/5 |
| `test:publication` | PASS | 0 | 148/148 |
| `test:build-generation` | PASS | 0 | 75/75 |
| `test:integration` | **FAIL** | 1 | 52 tests, 50 pass, **1 fail**, 1 skip |
| `test:cutover` | PASS | 0 | 7/7 |
| `test:validation-rollout` | PASS | 0 | 6/6 |
| `test:release` | PASS | 0 | 21/21 (summary line empty in script output; counts from log) |
| `test:installer:linux` | PASS | 0 | 28/28 |
| `test:distribution:rollout` | PASS | 0 | 5/5 |
| `npm run release:check` | PASS | 0 | runtime closure validated |
| `npm run distribute:check` | PASS | 0 | JSON `status: ok` |

Failures (not repaired, not weakened):
- `test:adapters` 8 fails, all `SESSION_CONTEXT_UNAVAILABLE: Insecure directory ownership on /var: owned by uid 0, expected 1000`. Names: lifecycle buildSessionStartContext / package manager detection; buildSubagentStartContext; buildPromptReminder and recordPreCompact; session-state initSessionState / readSessionContext; setActivePlan / clearActivePlan / CAS conflict; retention sweep and capacity; set-active-plan.cjs CLI; vscode-session-context.cjs CLI (inspect, forget, sweep).
- `test:integration` 1 fail: `vscode-installed-runtime: live bridge smoke handles all 8 events from foreign CWD`, `AssertionError 2 !== 0` at test line 86 (bridge SessionStart exit status 2). Skip: "VS Code CLI not found on PATH".
- Cause (likely, not proven for integration): `TMPDIR` is under `/var/tmp`. `/var` is root-owned here, and `ensureSecureDir` (src/adapters/vscode/session-state-locks.ts) exempts only `/tmp`, `/var/tmp`, `/` as ancestors. Both suites use `tmpdir()`. The brief forbids `/tmp`, so this cannot be shown green on this host.
- Branch effect: `git diff 96c0b66d..HEAD` is empty for `tests/adapters`, `tests/integration`, `src/adapters/vscode`. Failures are environmental, not from this branch's changes.

## Part B: hands-on, temp homes only

Setup: Orca-made homes under `$HW/home/.orca/bots` (orca-coord uninstalled; proj-old-1, proj-old-2 at 1.0.0 vs 1.2.0; proj-edit drifted with a local edit). Project `$HW/acme` (git init).

| Plan step | Result | Evidence |
|---|---|---|
| Install Coordinator into Orca-made home | PARTIAL | Confirmed "Install into orca-coord? yes" applied: none→1.0.0, 8 changes, backup created, files written under `home/.orca/bots/orca-coord`. Exit code not captured (driver output lost). |
| Decline confirmation (default No) | PASS | Coordinator install, Enter → "No"; tree diff empty (s09). Orca mode decline: "Nothing was changed", diff 0 (s19). Home publish Orca question default No (s18). |
| Update one of two outdated bots | PASS | proj-old-1 ticked and updated (backup); proj-old-2 unticked, untouched (no diff lines). s15. |
| Overwrite a bot with local edits | PASS | "Overwrite the local edits of proj-edit?" y → overwritten, backup `proj-edit-20261223T082209Z`. s15. |
| Publish one harness to home | PASS | claude ticked, Orca question No, "Publish 1 harness(es)? y" → "published", ~858 files under home/.claude. s18. |
| Publish one harness to real project | PASS | `$HW/acme` via Publish → This project → claude → y → "published" (s22). Declined run first (s21): "Nothing was published." |
| Turn on Orca mode without publish | PASS | Yes → `home/.evcrate/orchestration.json` = `{"mode":"orca"}`; only change in tree (s20). |
| Leave with Esc and Quit | PASS | s01, s04, s31, s32: exited by itself, code 0. |
| Ctrl-C exits 130, terminal restored | PASS | Exit 130 by itself (s27); in a bash pty, after menu the shell `stty` shows `echo` on and typed text echoes (s29). |
| Ctrl-D | PASS | exit 0 by itself (s28). |
| Interrupted publish, then Recover | **BLOCKED** (not reproduced) | Three attempts with a poll-and-SIGKILL watcher on `.claude/.evcrate-promotion-journal.json`. Journal never seen; publishes finished in 2–17 s. Recover menu with no journal: "Recover now? No / Nothing was changed." (s30). Recovery path itself not exercised. |
| Process ends by itself each time | PASS with one gap | All runs except s10 (driver output lost) exited by itself. |
| Rapid Esc (0.4 s gaps) | PASS on rerun | Earlier (during npm test) three quick Esc left menu open, killed by driver (s03, s06). Rerun after tests finished (s31): exited by itself, 0. Cause under load not confirmed. |

Note: while the first Coordinator install ran (s10), an Esc was sent too early and echoed (`^[`). Not repeated.

## Real-home check (read only)

Snapshots before any `npm test` run and after all runs (`logs/real-home-before.tsv`, `logs/real-home-after.tsv`; `snap.sh` scope):
- Tests used HOME inside the temp root. Real-home commands were read-only (snapshot).
- evcrate-managed paths: `~/.evcrate`, `~/.local/state/evcrate`, `~/.orca/bots` bot.json/manifest, and harness-managed files. **No changes** (no removed paths, no hash changes in these).
- Changes that came from other processes (my runs did not touch these paths):
  - 9 added and 1 changed under `~/.orca/bots/coordinator/runs/` (item99 run artifacts, 15:30–15:57 local). Looks like a running coordinator bot; not attributable to my commands.
  - `~/.claude/skills/synced/*` android-widget-builder: 19 files changed hash, plus manifest and `.last-complete-round`. A sync process, not evcrate.
  - `~/.codex/models_cache.json`, `~/.omp/agent/codex-client-version.json`, 2 `~/.omp/agent/custom-session-files/*` added: written by those client apps.

## Unresolved questions

1. `test:adapters` (8) and `test:integration` (1): does the gate expect `TMPDIR` outside `/var` (owner-secure) on this host? If yes, rerun with a user-owned temp root. The integration cause is a hypothesis, not confirmed.
2. Interrupted-publish recovery (journal + Recover now yes) was not exercised. Need a reliable way to interrupt the promotion window (for example, a test hook) to test it on real code.
3. Coordinator install exit code not captured (s10). Would need a fresh orca-coord run.
4. Who wrote `~/.orca/bots/coordinator/runs/item99-*` in the same window? Confirm whether another session is active.
