# Tester report: phase 6 retest after fixes (head f891e949)

Overall: **PARTIAL**. Every command passes at head `f891e949`, and the three fixes have tests that exercise them. Open gaps: menu-driven real project publish and real recovery (owner moved to phase 8), project refusal for the package folder, and Windows/macOS runtime beyond the `platform` override.

## 1. Request and authority
- Operation `run`, scope: phase 6 at base `61953b73` to head `f891e949`, plus fixes since `90495fd2`. Branch `feat/interactive-cli`.
- Procedure read: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. Command file `evc-cmd-test.md` read once.
- Temp folder `/var/tmp/evc-tester-qxY7RR`, one TMPDIR, `EVCRATE_HOME` and `EVCRATE_STATE_HOME` per run. Deleted at the end. No ENOSPC.
- Not root (uid 1000), so the two unreadable-folder tests ran.

## 2. Execution (head f891e949, after `npm run build` exit 0)
| Check | Exit | pass / fail / skip |
|---|---|---|
| `node --test tests/distribution/publication-installed-targets.test.mjs` | 0 | 20 / 0 / 0 |
| `node --test tests/cli/interactive-targets.test.mjs` | 0 | 31 / 0 / 0 |
| `node --test tests/cli/interactive-bots.test.mjs` | 0 | 29 / 0 / 0 |
| `npm run test:cli` | 0 | 339 tests, 338 pass / 0 fail / 1 skip |
| `npm run test:publication` | 0 | 148 / 0 / 0 (474 s) |

- Skipped: `Windows native context and reparse contract suite` (`# Windows-only suite`). Not run here.
- Counts match the implementer's claims.
- Manual, temp home and temp project, real engine, `npm exec -- evcrate publish --dry-run`: home exit 0, 1,199,768 bytes, about 2.4 s wall; project exit 0, 1,193,946 bytes, about 2.4 s wall. Claim of about 1.2 MB and about 2 s: confirmed (npm startup included).
- `~/.local/state/evcrate`: 93 files, sha256 listing before and after IDENTICAL.
- `git status --porcelain`: empty before the run; only this report added after it.

## 3. Tasks: acceptance mapped to tests
**installed-harness-reader** (`publication-installed-targets.test.mjs`)
- No marker gives []: "no harness is installed without a marker…". PASS.
- Versions 1, 2, 3, home and project, owning harnesses: CASES table. PASS.
- Bad marker, wrong scope, other folder fail closed with the dry-run error: `assertRefused` per case, plus snapshot equality. PASS.
- Retired `gemini` not returned: v2 home case. PASS.
- Entry-point names unchanged: test hardcodes the 8 value names and asserts the 5 new helpers are not on the entry. Static check at base and head: base `publication.ts` exports 8 values + 5 types; head `distribution/index.ts` re-exports the same 8 + 5. Head runtime: `import('evcrate')` gives 389 names, with no `markerPath`, `homePriorOwnership`, `projectPriorOwnership`, `projectStateRoot`, `assertProjectMarkerBinding`, `installedPublicationTargets`. Base runtime count not measured (base not built).
- `publication.ts` diff: only `export` added to 5 functions and `markerPath`. Verified.

**publish-selected-harnesses** (`interactive-targets.test.mjs`)
- All `PERSISTED_TARGETS` listed with changes: "all harnesses are listed with their changes…". PASS.
- Never-published harness not preselected, even with its settings file: "only an installed harness with something to do starts ticked" and the antigravity row in the list test. PASS.
- One harness fails its dry run, disabled with code, others usable: "one harness that fails its dry run…". PASS.
- Replaced settings named before the default-No confirm: list test, project test, real two-harness test. PASS.
- Home table ⊇ guidance replaced paths: "the home table holds every path…" (guidance rows ending `Replaced`). PASS.
- Marker error shown with code, nothing published: "a marker that cannot be read…". PASS.
- Old files listed: "the preview names settings, at most ten deletions and the files evcrate leaves". PASS.
- Conflict shows paths, no apply: "a conflict disables its harness…", "a conflict or an error that appears in the preview…". PASS.
- Project refused in checkout, else command holds folder: "a project publish is refused in an evcrate checkout", "a project publish names its folder…". PASS.
- Never-published-but-settings-exist: covered by ticked test. PASS.

**targets-area-and-recovery**
- Targets in main menu with Publish and Recover: `AREAS` and menu tests. PASS.
- win32/darwin: entries disabled with reason, Bots works: "outside Linux every entry is disabled…". PASS (platform override only).
- Interrupted publish leads to Recover: "an interrupted publish leads to Recover…" and the check-time variant. PASS.
- Recover has its own confirmation: "Recover asks first…". PASS.
- One harness to temp home, others untouched, second preview installed and up to date: "two chosen harnesses are really published…" (real engine). PASS, see section 6.

**orca-mode-menu**
- Question only in home, Coordinator installed, no mode file, default No: "with a Coordinator and no mode file…", "without a Coordinator…", project test. PASS.
- Yes adds `--orchestration-mode orca` to apply only, for selected harnesses: same test, command list asserted. PASS.
- Entry creates the mode file, publishes nothing: "the Orca mode entry creates the mode file after a Yes…" (`orchestration set` only). PASS.
- Entry disabled when none installed, or file exists: "…disabled while no harness is installed", "already set" row in the entry test. PASS.
- `--orchestration-mode` never on a dry run: all dry-run command assertions. PASS.

## 4. Requirements and success criteria
- Change-action table: "each change action is counted once…" covers create, merge-create, update, merge-update, delete, noop, preserve, conflict. PASS.
- Settings table, home and project: "settings files are matched by the paths of the chosen scope, for every harness" runs the table through `validatePublishDryRunResultPayload` for both scopes. Real-file replacement: the real two-harness test replaces `.claude/settings.json` and `.codex/config.toml` (content with a secret, not in output). PASS.
- Recover warns to stop agents first: "Recover asks first…" ("Stop all agent processes" asserted). PASS.
- Not on Linux: "outside Linux…". PASS (override).
- Project disabled when current folder is the package itself: not tested. GAP (only the checkout manifest case).
- Success 1, two chosen harnesses in temp home, settings shown first, user-settings-only home preselects nothing: menu-level real engine with claude and codex, and preselect test. PASS.
- Success 2, Orca mode from menu without publish: "the Orca mode entry creates the mode file…" with real `orchestration set`. PASS.

## 5. Paths to `publish --apply`, `recover`, `orchestration set`
- `publish --apply`: only from `publishFlow` after the confirm. Tests: "the publish question defaults to No, and No, Esc and Ctrl-C publish nothing" (NO, Esc, Ctrl-C: no apply); Orca question Esc/Ctrl-C test (no apply, no file); "with a Coordinator…" test (Yes needed for each of the two questions). PASS.
- `recover`: only from `recoverDestination` after its own "Recover now?" (default No). Tests: "Recover asks first…" (No: nothing; Yes: runs, home and project); "Esc and Ctrl-C on the Recover question change nothing" (Esc and Ctrl-C: no command, no call, exit 0 / 130). PASS. Engine faked in these tests.
- `orchestration set`: only from `orcaModeFlow` after "Turn on Orca mode?" (default No). Tests: entry "creates the mode file after a Yes…" (declined: no command; Yes: runs); "Esc and Ctrl-C on the question of the Orca mode entry create no file" (no command, no file). PASS.

## 6. Preview equals apply
- Same `Destination` and `picked.value` for dry run and apply. Fake-engine test asserts `dry-run home ALL`, `dry-run home claude,pi`, `apply home claude,pi`, with the commands printed. Project: `dry-run project`, `apply project antigravity`, same `--project-root`. PASS.
- Real engine, two harnesses (new test): `publish --dry-run --scope home --target claude --target codex` preview, then `publish --apply --scope home --target claude --target codex`. The test asserts the applied command names exactly those two. PASS.

## 7. Owner's test (`interactive-bots.test.mjs`)
- "Update lists exactly the files that the outdated bot would get before it asks": takes `bots update --name=worker --dry-run` payload, keeps non-`unchanged` ops, builds the expected block (`worker:`, verbs, `These bots must be idle: worker`), and requires that exact contiguous block before `Update 1 bot(s)?`. Does what was asked. The oracle is the same engine's dry run; it checks the menu shows the engine's list, not that the engine is right. PASS.

## 8. Existing assertions (diff review)
- `interactive-entry.test.mjs`: Quit path gets one extra DOWN; owner allowed.
- `interactive-menu.test.mjs`: three key sequences +1 DOWN each, and `mainMenu` gains `Targets`; owner allowed.
- `interactive-targets.test.mjs`, one-harness test replaced by the two-harness test in the fix commit. Kept: user settings written before, not-installed rows, replaced-settings line before the question, `Every installed harness is up to date.`, Orca tip, secret not in settings after and not in output, snapshot of other folders unchanged, `.copilot`, `.evcrate-vscode`, `.gemini` absent. Changed: applied command now two harnesses; `.omp` moved from the absent list to the unchanged-snapshot list (its folder now holds the test's own `mine.md`, so absence cannot be asserted; the snapshot covers any write there). Changed expectations, nothing weakened.
- No assertion dropped in any other file.

## 9. Fixes
1. **Review Warning 1** (`.evcrate` a file or unreadable): tests "when .evcrate is a file / cannot be read, the Orca mode entry shows an error and a project publish still works" (asserts `  - Orca mode (error PATH_UNSAFE)` and project apply) and "…by the time of the Orca mode question, a home publish goes on without it" (breaks the folder inside the menu, asserts no Orca question and the home apply). Code: `orca-mode-flow.ts` `exists()` wraps lstat in `PATH_UNSAFE`; `modeFileReason` drives both entry and question. PASS, both variants, 4 tests.
2. **Review Warning 3** (two harnesses through the menu with the real engine): "two chosen harnesses are really published to a temp home…" has no `fakeEngine` call, so the real publication handler runs. Replaced settings checked before the answer (`atQuestion`), names listed in order, apply command checked, both rows `installed, up to date` after. PASS.
3. **Review Suggestion 1** (Esc and Ctrl-C on three questions run nothing): the three tests in section 5. PASS.

## 10. First test report gaps
- Menu-driven real two-harness publish: CLOSED (claude+codex, real engine).
- Real menu project publish: OPEN (owner moved to phase 8). Manual CLI real project publish to temp: exit 0, command level only.
- Real menu recovery of an interrupted publish: OPEN (faked engine; phase 8).
- Esc/Ctrl-C on the secondary questions: CLOSED.
- Real update of existing settings files: CLOSED for claude and codex through the menu (real engine). Other harnesses still only fake-payload tested.
- Project refusal for the package folder: OPEN.
- Base export comparison by running: still static (see section 3).
- Windows/macOS beyond the platform override: OPEN.

## 11. Implementer's limit
- Confirmed: real-engine menu publish is limited. Corrected: it is now two harnesses (claude, codex), not one. Project and recovery through the menu remain fake or absent, as stated.

## 12. Failures
None. No test failed at head, no retries were needed, no ENOSPC. No repairs.

## 13. Changes
- No tracked file changed. Only this report added. Temp folder `/var/tmp/evc-tester-qxY7RR` deleted at the end; no other folder deleted.

## 14. Could not check
- Windows native suite (skipped by the suite, Windows-only).
- Windows and macOS runtime behaviour.
- Menu-driven real project publish and real recovery (phase 8).
- Project refusal for the package folder (no test).
- Base-build runtime export count (base not built; no `dist` access beyond the npm scripts).

## Unresolved questions
- Is the owner's phase-8 deferral enough to accept the menu-level real project publish and recovery gaps for phase 6, or should a fixture-based real recovery test be added now?
- Should a test cover the project refusal for the installed package folder?
