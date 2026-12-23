---
title: "Recover from a publish killed at any moment"
description: "After an evcrate publish is killed at any point, evcrate recover or the next publish finishes, undoes or clears it, and files the person owns are never lost or silently overwritten by that."
status: pending
priority: P1
effort: 67m
branch: feat/publish-recovery-plan
tags: [bugfix, publish, recovery, critical]
created: 2026-12-23
---

# Recover from a publish killed at any moment

Goal: after a kill at any step, `evcrate recover` (or the next publish, which recovers first) leaves the folder with the old or the new version, and publishing works again. Installs that are already stuck are repaired by the same commands.

**Cause.** `applyTransaction` (`src/distribution/publication.ts:562`) replaces a file and only then writes its progress record. Killed in between, recovery finds a changed file with no record and refuses (`src/distribution/publication-recovery.ts:1301-1308`, checked). Measuring every step found six more dead ends: the lock file, temporary progress files, recovery that is itself killed, undoing before the first file, leftover home release folders, and files changed after the kill. All are in [kill points](./reference-kill-points.md), with what a person can do today, what they can do after this work, and the test for each.

**Fix in short.** Write the record before the replacement (recovery already understands that order), make recovery restartable, and recognise the states the old order left behind.

## Phases

| # | Phase | Status | Effort | Link |
|---|---|---|---|---|
| 1 | Lock file | Pending | 5m | [phase-01](./phase-01-lock-file.md) |
| 2 | Publish order and kill tests | Pending | 12m | [phase-02](./phase-02-publish-order-and-kill-tests.md) |
| 3 | Stuck installs and restartable recovery | Pending | 12m | [phase-03](./phase-03-stuck-installs-and-restart.md) |
| 4 | Leftover release folders | Pending | 6m | [phase-04](./phase-04-leftover-folders.md) |
| 5 | Files the person changed | Pending | 9m | [phase-05](./phase-05-person-changed-files.md) |
| 6 | Texts and docs | Pending | 3m | [phase-06](./phase-06-texts-and-docs.md) |
| 7 | Full verification gates | Pending | 20m | [phase-07](./phase-07-verification-gates.md) |

Effort is agent working time, test runs included. Phases run in order with one writer: 2 to 5 all edit the recovery code.

## Frozen, and unchanged by this plan

- Commands, flags, output formats, error codes and messages, and the JSON payloads.
- Format of journals, markers, progress records and lock files. Only *when* a progress record is written changes. An older evcrate can still read what the new one writes.
- Exit codes keep their meaning. Cases that ended in 5 now succeed with 0, including person-changed files (decision 1).

## Scope

- In: home and project publishes, all harnesses, journals v2 to v4 that record their workspace (v2.10 and later installs), kills of publish and of recovery.
- Out: power loss (only killed processes are measured and tested), Windows and macOS menu support, what a normal publish does to managed files the person edited.
- `recover` still refuses damaged or forged state, journals without a recorded workspace, and a folder or link where a file belongs. Nothing is deleted then.

## Owner decisions (2026-12-23)

1. **A file the person changed after the kill stays where it is.** `recover` restores the rest and saves the old version and a copy of the person's version in a `recovered` folder. These cases may now exit 0 instead of 5, and the two tests that assert the refusal may change (`tests/distribution/publication-apply.test.mjs:292` and `:464`).
2. **The menu and the guide describe the `recovered` folder**, with a warning not to commit it. Command output does not change.
3. **Empty folders left after undoing a publish are only documented** (94 in one measured first publish to an empty project). Git ignores them and the next publish fills them.
4. **`evcrate recover` stays.** Publishing again also recovers, but does not replace the command.

## Dependencies

- Builds on the merged interactive CLI (`plans/261222-2118-interactive-cli/plan.md`, completed). No other plan blocks this one.

## Not measured

- Kills with other harnesses, and kills while undoing before the first file (read from the code). Phases 2 and 3 test them.
- Kills while old state formats are converted. Only the existing conversion tests cover this.

## Unresolved questions

- None.
