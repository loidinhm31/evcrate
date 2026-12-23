# Tester report: interactive CLI whole-branch fix (1a819f54)

Date: 2026-12-23. Branch `feat/interactive-cli`. Base `479e452c`, head under test `1a819f54` (one commit, 11 files).
Operation: `run`. Scope: four release gates on the head, hands-on menu checks 1-4, test-quality verdict (Part C).
Authority: validation only. No product, test, config, package, plan, doc or task edits. No commits, no pushes.

## Checklist

- [x] **Four gates on 1a819f54**

| Gate | Command | Exit |
|---|---|---|
| Build | `npm run build` | 0 |
| Full chain | `npm test` (background, log kept) | 0 |
| Release | `npm run release:check` | 0 |
| Distribute | `npm run distribute:check` | 0 |

`npm test` counts (pass / fail 0 in every suite): protocol 17/17; cli 345/346; bots 130/130; primitives 24/24; adapters 247/247; vscode-companion 60/60; registry 32/32; scopes 5/5; publication 148/148; build-generation 75/75 (22 subtests); integration 51/52; cutover 7/7; validation-rollout 6/6; release 21/21; installer:linux 28/28; distribution:rollout 5/5. Total 1201 pass, 0 fail, 2 skip, 1203 tests.

Skipped tests, both by environment, not by edit:
1. `test:cli`: "Windows native context and reparse contract suite" (`# Windows-only suite`).
2. `test:integration`: "vscode-installed-runtime: isolated temp-dir VS Code CLI installs packaged companion VSIX ..." (`# VS Code CLI not found on PATH`).

No failures, no retries. `/usr/bin/script` exists, so the pseudo-terminal tests ran and did not skip. `/tmp` free space stayed above 2 GB during the run.

- [x] **Hands-on checks 1 to 4** (details below). Driver: a Python pty driver in the tester's own temp folder. Menu started with `npm exec --offline -- evcrate` in the worktree, with temp `HOME`, `EVCRATE_HOME` and `EVCRATE_STATE_HOME` for every start. The bot home was built from the same files as the test helper (`bot.json`, `SOUL.md`, `AGENTS.md`, `CLAUDE.md`, `memory/`). It was not made by a real Orca.

**Check 1. Coordinator install, `EVCRATE_HOME` ≠ `HOME`: PASS.**
- Keys: Enter (Bots); Down Down Enter (Install); Enter (boss); Down Enter (Coordinator); `y` Enter (install); Esc; Esc; Esc.
- Screen after apply: `applied`, then "Left to do for the Coordinator:" with `3. Set workers.roles in <EVCRATE_HOME>/.evcrate/orchestration.json`.
- Files changed: the bot home only (Coordinator skill, `SOUL.md`, `MEMORY.md`, `.evcrate/bot-manifest.json`), plus a backup in the state folder. No mode file was created.
- Exit: 0 (the menu ended on Esc).
- Mode path check: `evcrate orchestration set --orchestration-mode orca --json` with the same three variables (`HOME` separate) wrote `<EVCRATE_HOME>/.evcrate/orchestration.json`. Same file as the menu names.

**Check 2. Publish, file lost after harness choice: PASS (simulated loss).**
- Keys: Down Enter (Targets); Enter (Publish); Enter (Home); Space (tick claude); Enter (confirm); Enter (answer "Turn on Orca mode" with the default No); Esc; Esc.
- Screen: `error PATH_UNSAFE: Path is unsafe`, `Nothing was published.`, then the Targets menu with `Orca mode (error PATH_UNSAFE)`. The final `Publish 1 harness(es)?` question never appeared. The menu waited in Targets, so it did not end by itself.
- Files changed: none (npm cache excluded). Exit: 0.
- Simulation, because the worktree's package files must not change: a `node --require` preload in the tester folder. When the Orca question shows, it reports `.evcrate/targets/manifest.json` (or `.evcrate/source`) as ENOENT to that process only. Nothing on disk was deleted. Run once for each file, and repeated after `npm test` had ended. The `PATH_UNSAFE` code comes from the shim; a real loss may show another code. Not checked.

**Check 3. Recover text and default: PASS.**
- Keys: Down Enter (Targets); Down Enter (Recover); Enter (Home); Enter (answer the default).
- Screen before the question: `It can fail (exit code 5), and evcrate may then be unable to publish or recover there.` and `Stop all agent processes ...`. Then `Recover now? [y/N]`. Answer No: `Nothing was changed.`
- Files changed: none. Exit: 0 (Esc, Esc).

**Check 4. Ctrl-C: PASS.**
- Recover, Ctrl-C at `Recover now?`: menu exit 130. `stty -a` after the menu shows `isig icanon iexten echo` set (terminal restored). No file change.
- Coordinator install, Ctrl-C at `Install into boss? [y/N]`: menu exit 130, terminal restored (same `stty` modes). Bot home unchanged.

- [x] **Part C verdict per changed or new test** (by reading; no code changed to test it, and the old code was not rebuilt)

| Test | Kind | Would fail without the fix? |
|---|---|---|
| interactive-bots: "the Coordinator is installed ..." | changed | Yes. Old text was `~/.evcrate/orchestration.json`; test expects the absolute `<homeRoot>` path and the exact four steps. |
| interactive-bots: "outside Linux the steps ..." (new) | new | Yes. Old code printed the four Linux steps on win32 and darwin; test expects only "Restart the bot". |
| interactive-targets: "when `.evcrate/source` is lost ..." (new) | new | Yes, most likely. Old `confirmationLines` called `commandContext` with no `try`, so the error is not shown as `error ...`; the test needs `Nothing was published.` and `Targets` after it. Not run on the old code. |
| interactive-targets: same, `manifest.json` (new) | new | Same as above. |
| interactive-targets: "Recover asks first ..." | changed | Yes. Assertion adds `It can fail (exit code 5)` before `Stop all agent processes`; the old text lacks it. |
| interactive-targets: "both questions about VS Code ..." | changed | Probably no. Stronger checks (question order, companion descriptor, editor calls) on VS Code code paths that this commit does not change. It strengthens existing coverage; it does not guard the fix. |
| interactive-targets: `useOwnBuild` helper, "the question names the folder ..." | refactor | No. Adds `bots/orca` to the copied build so the new tests can run; the assertion is unchanged. |
| interactive-prompts: runChild to `runProgram`/`runInTerminal` | refactor | No. Same assertions; the helper now returns `code`. |
| interactive-test-helpers: `runProgram`, `runInTerminal` wrapper | refactor | No own assertions. |

Gap noted: no test covers the docs change (exit 5 wording in `docs/interactive-cli.md`), and none checks the README link change. Both are text only.

- [x] **Real home, bot and harness folders, real state folder not changed by my runs**
  - `~/.evcrate` and the 142 files of `~/.local/state/evcrate`: sorted sha256 identical before and after. Same file list.
  - One difference: the mtime of the folder `~/.local/state/evcrate` changed from 16:27:12 to 17:26:15 (local). No entry is left behind. It falls inside the `npm test` window (17:17 to 17:28). The test run had no `EVCRATE_STATE_HOME`, and other sessions use the same home and run tests too. Not attributed; not confirmed as mine.
  - Evcrate-managed harness files (`.claude/settings.json`, `.claude/.evcrate.json`, `.codex/config.toml`, `.codex/hooks.json`, `.gemini/config/hooks.json`, `.omp/agent/.evcrate.json`, `~/.evcrate/orchestration.json`) have mtimes before this session. Other sessions are writing `~/.orca/bots/coordinator/runs` and harness state now; I did not attribute those.
  - Hands-on runs used temp homes only. No `publish --apply`, `recover`, `orchestration set` or bot command ran against the real home. The one `orchestration set` was in a temp home (run4).

- [x] **Failures quoted, none repaired; tracked files unchanged; temp folders deleted**
  - No failures in any gate or hands-on check. Nothing repaired.
  - `git status --porcelain` shows only the two untracked reviewer reports (`evc-code-reviewer-…-whole-branch-2.md`, `merge-risk-…-whole-branch-2.md`) and this report. Tracked files unchanged.
  - Both temp folders (`/tmp/evc-tester-KCcOEI`, `/var/tmp/evc-tester-RPetMm`) are deleted at the end of the run.

## Unresolved

1. Part C verdicts are by reading only. The old code was not run to confirm which new tests go red.
2. Check 2 is a simulated loss through a preload. The real loss path, and its error code, were not exercised.
3. Check 1 bot home was built from test-helper files, not by Orca.
4. Attribution of the real state folder mtime change (17:26:15) is open.
5. Windows and macOS menu paths were not exercised by hand; the tests cover them.
