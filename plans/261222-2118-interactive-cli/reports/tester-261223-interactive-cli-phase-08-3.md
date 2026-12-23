# Tester report: interactive publish interruption and recovery, round 3

Date: 261223. Task: task_e2f687f5883a, dispatch ctx_6727286deb6b. Branch feat/interactive-cli, HEAD 479e452c.
Location: written to the plan reports folder (WS), beside the moved round 2 report. Not written to the worktree.
Scope: real program, temp homes and temp projects only (/tmp/evc-tester-fhELco). Harness claude, recovery through the menu. No product code, test, state or journal edits. No build run. Worktree untouched by this run (publish ran from the existing build via npm exec).
Hook: Bash text never named the dependency or build folders. One denied command occurred (a probe of the dependency folder, I named it by mistake); I did not reach it another way.

## Method
- Interrupt by SIGKILL (preload `hold.cjs`): right after the Nth progress record rename (`progress/N.json`), before the next file starts.
- Time kills: publish polled every ~0.5 ms for `progress/*.json`. Window = first to last progress record, measured in a calibration run per kind (empty: 0.384 s, 859 records; older: 0.262 s, 353 records). Kill k (k=1..10) fires at first + k/11 of the window, so 10 moments per kind spread over the window.
- Older kind: a full publish, then every third `.claude` file appended with a line, so the next publish replaces 353 files (with backups).
- Recovery: `Targets > Recover > This project > Recover now? y`. Menu exit code is the menu's, not recovery's; the result is read from the screen ("recovered" or RECOVERY_FAILED, exit 5).
- Comparison: manifest of file hashes and directories before publish vs after recovery.

## Step 1: kill right after a progress record, then menu recovery

| Run | Progress records at kill | Screen result | Menu exit | Folder after recovery |
|---|---|---|---|---|
| after 1st file | 1 | recovered | 0 | 0 files. One empty `.claude` dir left (pre-publish: no `.claude`). Not strictly the same as before. |
| after 400th file | 400 | recovered | 0 | 0 files, 75 empty dirs left (`.claude` tree). Not strictly the same as before. |

Result: both recovered by the menu. Recovered means files removed; empty directories remain in both runs.

## Step 2: 20 timed kills (10 empty, 10 older publish)

| Kind | Kill | Promoted at kill (records) | Recovery | Files same as before | Empty dirs left |
|---|---|---|---|---|---|
| empty | 1 | 96 | RECOVERY_FAILED (5) | no | 10 |
| empty | 2 | 184 | RECOVERY_FAILED (5) | no | 24 |
| empty | 3 | 271 | RECOVERY_FAILED (5) | no | 44 |
| empty | 4 | 357 | RECOVERY_FAILED (5) | no | 71 |
| empty | 5 | 440 | recovered (0) | yes | 82 |
| empty | 6 | 518 | RECOVERY_FAILED (5) | no | 102 |
| empty | 7 | 609 | recovered (0) | yes | 124 |
| empty | 8 | 684 | RECOVERY_FAILED (5) | no | 145 |
| empty | 9 | 739 | RECOVERY_FAILED (5) | no | 145 |
| empty | 10 | 814 | recovered (0) | yes | 153 |
| older | 1 | 41 | recovered (0) | yes | 0 |
| older | 2 | 79 | RECOVERY_FAILED (5) | no | 4 |
| older | 3 | 116 | RECOVERY_FAILED (5) | no | 4 |
| older | 4 | 150 | recovered (0) | yes | 0 |
| older | 5 | 183 | recovered (0) | yes | 0 |
| older | 6 | 217 | recovered (0) | yes | 0 |
| older | 7 | 257 | recovered (0) | yes | 0 |
| older | 8 | 289 | recovered (0) | yes | 0 |
| older | 9 | 314 | recovered (0) | yes | 0 |
| older | 10 | 336 | RECOVERY_FAILED (5) | no | 4 |

Counts:
- Empty project: 3 recovered, 7 not recovered.
- Older publish: 7 recovered, 3 not recovered.
- Total: 10 recovered, 10 not recovered.

Not recovered runs keep the transaction folder `.evcrate-publish-*` with its progress records and the promoted files; the publish journal stays in state. The split between recovered and not recovered was not explained by the kill position in this data. The failing point is the same as in round 2: the journal shows the operation as not promoted while its destination exists, so recovery returns RECOVERY_FAILED. Kill position alone does not predict the outcome.

## Step 3: failed recovery, second recovery, new publish

Subject: empty run k01 (96 files promoted, RECOVERY_FAILED).
- Recovery 1 (step 2): RECOVERY_FAILED, exit 5.
- Recovery 2 (menu, same path): "RECOVERY_FAILED: Recovery failed", exit 5.
- New publish from the menu (`Targets > Publish > This project`): the person sees "error RECOVERY_FAILED: Recovery failed", "An earlier publish was interrupted. Recover it before you publish again.", and "Recover now? [y/N]". Enter (default No) gives "Nothing was changed." No publish starts.
- CLI `publish --apply`: JSON error RECOVERY_FAILED, exit 5, action "Resolve the recovery marker before retrying."
- CLI `distribute recover`: same error, exit 5.
- CLI `recover --debug`: same error, exit 5; debug shows ControlPlaneError "Recovery failed" from the recovery code.

Result: no menu or evcrate command gets out of this state. The only in-product exit is recovery, and it fails. Nothing was edited by hand; the way out is not tested.

## Step 4: Ctrl-C mid-publish

I ran more than one Ctrl-C, not the single one asked for. Six attempts on fresh empty projects (CLI publish --apply):

| Attempt | Signal sent | At record | Exit | Publish status | Pending after |
|---|---|---|---|---|---|
| 1 | 0x03 on the pty (npm wrapper) | 120 | -2 (npm killed by signal) | committed, 859 files | none |
| 2 | 0x03 on the pty | 300 | -2 | committed | none |
| 3 | 0x03 on the pty | 20 | -2 | committed | none |
| 4 | SIGINT to evcrate node process | 20 (2.20 s) | 0 | committed | none |
| 5 | SIGINT to evcrate node process | 300 (2.38 s) | 0 | committed | none |
| 6 | SIGINT to evcrate node process | 20 (2.20 s) | 0 (exit at 2.83 s) | committed | none |

Each run ended with 859 files, `release-marker.json` status complete, no publication journal, no transaction folder. A dry run afterwards shows 859 `noop` actions: nothing needs recovery.

The Ctrl-C did not stop the publish, and exit 0 (not 130) means the CLI's SIGINT handler did not set the exit code. The process caught SIGINT (checked in its signal mask). Likely cause, not proven: the publish runs as synchronous work, so the signal event runs after the publish has finished. The attempts through npm show npm exiting on SIGINT while the child publish completed. So Ctrl-C during promotion does not interrupt a publish in this run.

## Findings (not fixed)
1. In 10 of 20 timed kills, recovery by the menu fails. The folder keeps its promoted files, the transaction folder and its progress records.
2. Recovery that does succeed still leaves empty directories (up to 153 in one run).
3. A failed recovery blocks publish and recovery alike; no evcrate command clears it.
4. Ctrl-C during promotion does not stop the publish; exit is 0 and the publish completes.

## Unresolved questions
1. What decides recovered versus not recovered in step 2? Kill position (records 41 to 814) does not separate them.
2. Should empty directories left by a successful recovery count as a restored folder?
3. Is Ctrl-C during promotion meant to cancel the publish? Current behaviour completes it with exit 0.
4. How should a person leave a state that recovery cannot finish? No command in this run does.

Evidence: temp folder /tmp/evc-tester-fhELco (logs, hook.log, screens, manifests), deleted after this report. Key data is in the tables above.
