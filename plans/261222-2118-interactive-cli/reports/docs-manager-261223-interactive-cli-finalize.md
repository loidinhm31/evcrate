# Docs final check: interactive CLI merge

Range: `96c0b66d..4a071800` (develop). Scope: `docs/**` except `docs/project-roadmap.md`.

## Changes

| File | Lines | Change | Source evidence |
|---|---|---|---|
| `docs/interactive-cli.md` | 252 (was 251) | Publish: added bullet. An error before the last question (failed selection dry run, or unreadable context) shows the error, publishes nothing, returns to Targets; `RECOVERY_FAILED` opens Recover. | `src/cli/interactive/publish-flow.ts:41-52` (`endWithError`), `:107-123` (`previewSelection`), `:55-64` (`readContext`), `:77`, `:84`; `src/cli/interactive/targets-area.ts:28-37` (loop back to Targets) |
| `docs/interactive-cli.md` | Platforms section | Added: after Coordinator install on Windows/macOS, next steps show only the restart and name Publish and Orca mode as Linux-only. | `src/cli/interactive/bots-install-flow.ts:22-29` (`coordinatorNextSteps`, non-Linux branch); `targets-area.ts:22` (`targetsWork`) |

`docs/interactive-cli.md` is the only file I changed. `git diff --stat -- docs` also shows `docs/project-roadmap.md`, which the Coordinator owns; I did not touch it.

## Checklist

- [x] **interactive-cli.md** checked against source. Keys (`menu-terminal.ts:149-153`, `list-prompts.ts:113`, `line-prompts.ts:51`), `[-]` rows, `CI`/`TERM`/TTY gate (`menu-gate.ts`), exit codes (`control-plane-error.ts:33-36`, `evcrate.ts:9-17`), bot states (`bot-inventory.ts:17`), Orca-mode reasons (`orca-mode-flow.ts:37-64`), mode file path (`orchestration-mode-seed.ts:16`), `orchestration set` statuses (`orchestration-command.ts:51`). Result: accurate apart from the two late changes, now fixed.
- [x] **project-changelog.md** 2026-12-23 entry checked against `bot-template-registry.ts`, `bots-arguments.ts`, `orchestration-command.ts`, `targets-area.ts`. Result: no change needed. Length 788 lines, under 800.
- [x] **codebase-summary.md** module counts checked: `src/cli/interactive/` 18 files, `src/bots/` 17 `.ts` files. Result: no change needed.
- [x] **system-architecture.md** `orchestration set`/`publish` seeding and `1.2.0` template checked against `orchestration-mode-seed.ts` and `orchestration-command.ts`. Result: no change needed. Length 792 lines, under 800.
- [x] **orca-bot-architecture.md** `orca-coordinator` registry, `project: null` manifest, and `update --all` checked against `bot-template-registry.ts:7-20`, `bot-manifest.ts:35`, `bot-update-plan.ts`. Result: no change needed.
- [x] **code-standards.md** CLI lifecycle and `EPIPE` handling checked against `evcrate.ts:20-30`. Result: no change needed.
- [ ] **upgrade-backup-and-leftover-guidance.md**: per-harness HOME and project file lists were not re-derived from `src/`. Only the `release-*` / `.evcrate-publish-*` folder names were checked (`publication-inventory.ts:255`). Result: not fully verified; no change made.
- [x] **project-overview-pdr.md** FR-4 checked against `main.ts`/`evcrate.ts` behavior. Result: no change needed.
- [x] Changed files all under Owned paths: `docs/interactive-cli.md` only, plus this report.

## Verify

- Links: no link added or changed. `[interactive menu](./interactive-cli.md)` targets already exist.
- `wc -l`: `docs/interactive-cli.md` 252; `system-architecture.md` 792; `project-changelog.md` 788.
- `git diff --check -- docs`: clean.
- `git diff --name-only`: lists many pre-existing modified and untracked files from the coordinator's and other owners' work, including `docs/project-roadmap.md` and `plans/261222-2118-interactive-cli/**`. None are mine except `docs/interactive-cli.md`.
- `node .claude/scripts/validate-docs.cjs docs/`: not run. The script is missing from this checkout (`MODULE_NOT_FOUND`).

## Unresolved questions

1. `.claude/scripts/validate-docs.cjs` is missing from this checkout. Should the docs validation step be replaced or restored?
2. The per-harness backup table in `upgrade-backup-and-leftover-guidance.md` still needs a source check against `src/distribution`.
3. The Set up step says `~/.evcrate/orchestration.json`. The real path follows `EVCRATE_HOME`. The doc is correct for the default and was left as is.
