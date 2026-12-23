# Tester report: interactive-cli phase 08, round 2

Date: 261223. Task: task_60a7f0ba91b3, dispatch ctx_33d82077ba79.
Branch: feat/interactive-cli. HEAD: 479e452ce41a5dd4bb49d32ef6e49ea0839249b5. Base: 96c0b66d.
Scope: close round 1 open items. No product code, test, config, plan, or docs edits. No commits, push, or checkout. Real home and this repo were never run against for publish, recover, orchestration set, bot install or update. Real home was read only (snapshot diff).

## Part A: gates

| Gate | TMPDIR | Result |
|---|---|---|
| `npm run test:adapters` | /tmp/evc-tester-8x3eKW | exit 0; 247 tests, 247 pass, 0 fail, 0 skip |
| `npm run test:integration` | /tmp/evc-tester-8x3eKW | exit 0; 52 tests, 51 pass, 0 fail, 1 skip |
| `node --test --test-name-pattern='live bridge smoke' tests/integration/*.test.mjs` | /var/tmp/evc-tester-fygJ7T | exit 1; 7 tests, 6 pass, 1 fail |
| Full `npm test` (background) | /tmp/evc-tester-8x3eKW | exit 0 (NPM_TEST_EXIT=0), 16:08:35 to 16:28:02 |

Skipped tests (2 total):
- integration: `vscode-installed-runtime: isolated temp-dir VS Code CLI installs packaged companion VSIX, verifies buildIdentity, and rejects identity mismatch with exit 5`. Reason: "VS Code CLI not found on PATH".
- cli: "Windows native context and reparse contract suite". Windows only.

Full chain, per suite (tests/pass/fail/skip):
protocol 17/17/0/0; cli 343/342/0/1; bots 130/130; primitives 24/24; adapters 247/247; vscode-companion 60/60; registry 32/32; scopes 5/5; publication 148/148 (about 497 s); build-generation 75/75 (about 237 s); integration 52/51/0/1; cutover 7/7; validation-rollout 6/6; release 21/21; installer:linux 28/28; distribution:rollout 5/5. Build steps ran inside the chain. No suite failed, so no reruns.

Failing gate, root cause (proven): `live bridge smoke handles all 8 events from foreign CWD` fails at `tests/integration/vscode-installed-runtime.test.mjs:86` (`assert.equal(resStart.status, 0)`, 2 !== 0) only when TMPDIR is under /var/tmp. The replay probe exits 2 under /var/tmp with `SESSION_CONTEXT_UNAVAILABLE: Insecure directory ownership on /var: owned by uid 0, expected 1000`. The same probe under /tmp exits 0 with valid JSON. The check is in `src/adapters/vscode/session-state-locks.ts` `ensureSecureDir`, which exempts only /tmp, /var/tmp and /. /var is owned by root. The failure is environmental (TMPDIR location), not a product regression. `git diff 96c0b66d..HEAD -- tests/adapters tests/integration src/adapters/vscode` is empty. Not repaired, per constraints.

Logs: `/var/tmp/evc-tester-fygJ7T/logs/a1-adapters-tmp.log`, `a2-integration-tmp.log`, `a3-integration-varTmp-bridge.log`, `a4-bridge-probe-varTmp.log`, `a5-bridge-probe-tmp.log`, `a6-npm-test-full.log`.

## Part B: hands-on (temp homes only)

Env for every real-program start: `env -i` with PATH, TERM, HOME and EVCRATE_HOME set to the temp home, EVCRATE_STATE_HOME set to the temp state. EVCRATE_HOME, EVCRATE_STATE_HOME and XDG_STATE_HOME unset for Part A.

### Check 1: real interrupted publish and recovery via menu

Interrupts were made by a fault-injection preload (`hold.cjs`) that SIGKILLs the real process at a chosen rename into `.claude/`.

- Interrupt A (kill after first promotion rename, `.claude/.evcrate.json`): journal status "promoting", 0 of 859 ops promoted, progress dir empty, publish.lock present.
  - Decline (Enter, default No): "Nothing was changed.", exit 0, no change.
  - Accept: `RECOVERY_FAILED`, CLI exit 5. Lock removed. Project and journal unchanged.
  - Cause: the op for `.claude/.evcrate.json` has `promoted=false` while the file already holds the intended hash. The fail-closed branch at `src/distribution/publication-recovery.ts:1301-1308` returns RECOVERY_FAILED for a non-promoted op with a present destination.
- Interrupt B (kill after third rename, `EVC_KILL_AFTER=3`; progress 0.json and 1.json written):
  - Decline: no change, exit 0.
  - Accept: `RECOVERY_FAILED`, exit 5. The first two promoted files were rolled back. The third (`.claude/.gitignore`) stayed. Progress records and journal (status promoting) stayed. Lock removed. Rollback is partial; the menu cannot finish it.
- Interrupt C (kill before first rename, `EVC_KILL_BEFORE=1`; stage present, no progress):
  - Decline: no change, exit 0.
  - Accept: recovered. Journal and stage removed, project unchanged (no `.claude`), `release-marker.json` rewritten. Menu returned to top; exit 0.

Result: the kill and recovery flow works. Recovery succeeds only for a kill before any rename. Kills after a rename, in both mid-promotion cases, end in RECOVERY_FAILED and exit 5. That is a finding, not repaired. Confirmation default is No (confirmed).

Evidence: `/var/tmp/evc-tester-fygJ7T/evidence-after-failed-recover/`, `recover-*.log`, `kill-hook.log`.

### Check 2: Coordinator install

Target: temp bot home `orca-coord` created as in `tests/bots/bots-test-helpers.mjs` `makeBotHome`. Path: Bots, Install, orca-coord, Coordinator (second row), confirm y.

Output: "applied; orca-coord orca-coordinator none->1.0.0 8 change(s)", backup written under the temp state. Files added: MEMORY.md, .evcrate/bot-manifest.json, skills/evc-orca-coordinator/ (6 files). Changed: SOUL.md, bot.json, AGENTS.md, CLAUDE.md.

Exit: 0. Menu closed on the last Esc by itself ("EXITED: code 0"), not killed. Real bot not touched.

Evidence: `coord-install-run2.log`.

### Check 3: quick Esc, Bots submenu, 3 keys at about 0.4 s gaps

- During `npm test` (runs 1-5): 5/5 processed only the first Esc (back to top). Esc 2 and 3 had no effect. Menu still open at 60 s. One more Esc gave exit 0. Classification: waiting for a key, not stuck. Load 1-min 1.6 to 3.3.
- After `npm test` (post 1-5, load 0.08 to 0.44): 5/5 same result, exit 0 on the extra Esc.
- Controls: A (Bots submenu, 1.2 s gaps): all keys processed, exit 0 about 1.2 s after last key. B (top menu, 0.4 s gaps): exit 0 at first Esc.

Result: 10/10 at 0.4 s gaps from the submenu did not close on 3 Esc, with or without load. This contradicts the round 1 report, which said rapid Esc at 0.4 s passed on rerun. Likely the round 1 rerun started from the top level (control B passes there). Mechanism not proven: keys sent just after returning from a submenu seem to be dropped. No question prompt was active; every key was sent after the menu was drawn.

Evidence: `quick-esc-summary.jsonl`, `quick-esc-summary-post.jsonl`, `esc-control-A-submenu-gap1.2.log`, `esc-control-B-top-gap0.4.log`.

### Check 4: real-home comparison

Snapshot before (`real-home-before.tsv`, about 16:07) and after (`real-home-after.tsv`, 16:36). 3866 lines. No ABSENT entries for ~/.evcrate, ~/.local/state/evcrate, ~/.orca/bots, ~/.claude/rules, commands, skills, agents.

Differences: `~/.orca/bots/coordinator/runs/item99-merge-ask.md` (added 16:21:46), `item99-p1-tester2-report.md` (added 16:20:58), `run_7549736eac97.md` (changed 16:21:54). These come from the running Orca coordinator or another session, not from these runs (temp HOME used throughout).

## Checklist

- [x] Gates run in the required order with the stated TMPDIR. Evidence: Part A table, logs a1 to a6.
- [x] Full `npm test` exit 0. Evidence: `a6-npm-test-full.log`, NPM_TEST_EXIT=0.
- [x] Failing bridge test cause proven (TMPDIR under /var/tmp). Not repaired. Evidence: a3, a4, a5.
- [x] Skips named (2). Evidence: Part A.
- [x] Real recovery via menu: kill and recovery run. Finding: RECOVERY_FAILED after a rename. Evidence: Check 1.
- [x] Coordinator install exit 0 in temp home. Evidence: Check 2.
- [x] Quick Esc at least 5 trials, under load and idle. Finding: 10/10 dropped Esc 2 and 3 from the submenu. Evidence: Check 3.
- [x] Contradiction with round 1 reported. Evidence: Check 3.
- [x] Real home read only. Diff attributed to other processes. Evidence: Check 4.
- [x] Temp folders removed after this report (the two folders this run created only).
- [x] Worktree: only this report is new (untracked).

## Unresolved questions

1. Should a kill after a rename but before the progress write be recoverable? Today it fails closed (RECOVERY_FAILED) and rolls back only part of the work. Needs a product decision.
2. Why do Esc keys sent just after returning from a submenu get dropped at 0.4 s gaps? Round 1 and this round disagree.
3. Should the bridge gate run with TMPDIR under /tmp, or should `ensureSecureDir` accept /var-owned temp roots? The gate passes under /tmp only.
4. Live VS Code CLI skip: is the installed-runtime test expected to run in this environment?
