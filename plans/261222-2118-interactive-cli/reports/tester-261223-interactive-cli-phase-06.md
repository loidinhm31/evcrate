# Tester report: phase 6 (publish, recovery, Orca mode)

Overall: **PARTIAL**. All required commands pass at head `90495fd2`. Gaps: no menu-driven real two-harness publish, no real project publish or recovery through the menu, and Esc/Ctrl-C not tested on the secondary questions.

## 1. Request and authority
- Operation `run`, scope: phase 6 at base `61953b73`, head `90495fd2`, branch `feat/interactive-cli`.
- Procedure: `~/.claude/skills/test/references/test-principles.md` and `code-validation.md`, both read.
- Temp work folder: `/var/tmp/evc-tester-I0X6h7` (to be deleted at the end). Manual CLI runs used temp `EVCRATE_HOME`/`EVCRATE_STATE_HOME` only, inside that folder.
- Ran `evcrate` via `npm --prefix <checkout> exec -- evcrate` (no dist path in command text).

## 2. Commands (head SHA, each in its own TMPDIR)
| Check | Exit | pass / fail / skip |
|---|---|---|
| `npm run build` | 0 | build log clean |
| `node --test tests/distribution/publication-installed-targets.test.mjs` | 0 | 20 / 0 / 0 |
| `node --test tests/cli/interactive-targets.test.mjs` | 0 | 24 / 0 / 0 |
| `node --test tests/cli/interactive-bots.test.mjs` | 0 | 29 / 0 / 0 |
| `npm run test:cli` | 0 | 331 / 0 / 1 |
| `npm run test:publication` (6.3 min) | 0 | 148 / 0 / 0 |
- Skipped in test:cli: `Windows native context and reparse contract suite` (Windows-only, `# Windows-only suite`).
- Counts match the implementer's claims.
- State folder `~/.local/state/evcrate`: 93 files, sha256 listing before and after identical.
- `git status --porcelain`: empty before and after the runs (report file added after this check).

## 3. Acceptance mapping (tasks)
**installed-harness-reader** (`publication-installed-targets.test.mjs`)
- No marker → []: "no harness is installed without a marker" test. PASS.
- v1, v2, v3 home and project markers → owning harnesses: six `CASES`. PASS.
- Bad marker, wrong scope, other folder fails closed with the dry-run error: `assertRefused` on each case, plus snapshot equality. PASS.
- Retired harness not returned: v2 home case has `gemini` owned paths and expects no `gemini`. PASS.
- Export names: test hardcodes 8 value names and asserts 5 more are not on the entry point. I also compared base `publication.ts` (13 exported names) with head `distribution/index.ts` explicit list (8 values + 5 types): identical. The base comparison was by reading, not by running base.
- Diff of `publication.ts`: only `export ` added to 5 functions plus `markerPath`. Verified.

**publish-selected-harnesses** (`interactive-targets.test.mjs`)
- All `PERSISTED_TARGETS` listed with changes: "all harnesses are listed…". PASS.
- Never-published harness not preselected even with its settings file: `antigravity` row shows `[ ]` with `hooks.json` present. PASS.
- One harness fails its dry run → disabled with code, others usable: "one harness that fails…". PASS.
- Replaced settings named before the default-No confirmation: "the publish question defaults to No…" and "one harness is really published…". PASS.
- Home table ⊇ guidance replaced paths: guidance has 7 replaced paths; test requires ≥7 and checks each. PASS.
- Marker error shown with code, nothing published: "a marker that cannot be read…". PASS.
- Old files listed (`leaves the old file … evcrate will not remove it`): "the preview names settings…" and the all-harness test. PASS.
- Conflict shows paths, no apply: "a conflict disables its harness…" and "a conflict or an error that appears in the preview…". PASS.
- Project refused in checkout; otherwise command holds folder: "a project publish is refused in an evcrate checkout" and "a project publish names its folder…". PASS.
- Constraints: temp homes only in tests (`makeTempHome`); files <200 lines (max 173); preview and apply share one `Destination` and `picked.value`.

**targets-area-and-recovery**
- Targets in main menu with Publish and Recover: `AREAS` and menu tests updated. PASS.
- win32/darwin: entries disabled with reason; Bots runs `bots status --all`: "outside Linux every entry…". PASS.
- Interrupted publish → Recover entry: "an interrupted publish leads to Recover…" and the check-time variant. PASS.
- One harness to temp home, others untouched, second preview installed and up to date: "one harness is really published…" (real engine, claude). PASS.
- Recover has its own confirmation: "Recover asks first…". PASS.

**orca-mode-menu**
- Question only in home, with Coordinator, no mode file, default No: "with a Coordinator…", "without a Coordinator…", and the project-scope test. PASS.
- Yes → apply only carries `--orchestration-mode orca`, for selected harnesses: asserted by command lists. PASS.
- Entry creates the mode file, no publish: "the Orca mode entry creates the mode file…" (`orchestration set` only). PASS.
- Entry disabled when none installed or file exists: two tests. PASS.
- `--orchestration-mode` never on a dry run: all dry-run command assertions. PASS.

## 4. Requirements and success criteria
- Change-action table (`publish-summary.ts`): "each change action is counted once…" covers create, merge-create, update, merge-update, delete, noop, preserve, conflict. PASS.
- Settings table, home and project: "settings files are matched by the paths of the chosen scope…" (self-consistency via the payload validator), plus my manual check (below). PASS with a caveat: the unit test uses fake payloads, so `update` on real existing files is only covered by the fake payload.
- Recover warns to stop agents first: tested. PASS.
- Not on Linux: tested with `runtime.platform`. PASS.
- Success criterion 1 (two chosen harnesses in temp home): command level, manual run (below): PASS. Menu level: two harnesses only through the fake engine, one harness through the real engine. PARTIAL.
- Success criterion 2 (Orca mode from menu, no publish): "the Orca mode entry creates the mode file…" uses the real `orchestration set`. PASS.
- Project scope disabled "or the package itself": only the manifest check is tested. The package ships `.evcrate/targets/manifest.json` (package.json `files`), so the package folder is inferred covered. Not tested directly.

## 5. Every path to `publish --apply`, `recover`, `orchestration set`
- `publish --apply`: only from `publishFlow`, after the harness list, preview, optional Orca question, and the "Publish N harness(es)?" confirm (default No). Tested: No, Esc, Ctrl-C at that confirm run nothing. Esc/Ctrl-C at the Orca question: not tested (code returns `back`/`interrupt` before apply).
- `recover`: only from `recoverDestination`, confirm default No. Tested: No runs nothing; Yes runs. Esc/Ctrl-C not tested.
- `orchestration set`: only from `orcaModeFlow`, confirm default No. Tested: No runs nothing; Yes runs. Esc/Ctrl-C not tested.

## 6. Preview equals apply
- Same `Destination` (scope, options with `--project-root`) and same `picked.value` for dry run and apply: "all harnesses are listed…" asserts `dry-run home claude,pi` then `apply home claude,pi`. Project: "a project publish names its folder…". PASS.

## 7. Owner's test
- "Update lists exactly the files that the outdated bot would get before it asks": builds the expected list from the command's `--dry-run` payload (non-`unchanged` actions), checks it appears in menu text before `Update 1 bot(s)?`. `projectBot` defaults to the 1.0.0 fixture, so `worker` is outdated. PASS, does what was asked.

## 8. Existing assertions
- `git diff` removed lines (5): Quit steps in `interactive-entry`, the `bot status` and `failed status` key sequences (+1 DOWN each), the `Esc` navigation sequence (`look` counts, one extra DOWN), and `mainMenu` (now includes `Targets`). Each is a menu-row adjustment; none dropped. The expectation was extended, not weakened.

## 9. Manual checks (temp home and temp project only)
- Full dry run, 7 harnesses, home: 5,824 changes, JSON 1,199,768 bytes, 2.7 s wall (test:publication was running concurrently). Project: 5,830 changes, 1,193,946 bytes, 2.6 s. Implementer's ~1.2 MB and ~2 s: confirmed.
- Settings table vs real payloads (fresh temp homes, `create` actions): every table path appears for its harness in both scopes. `pi`/`copilot` `settings.json` are `merge-create`, correctly not in the table.
- Real publish, home: `publish --apply --scope home --target claude --target pi` → exit 0, committed. Re-preview: `claude:noop` 857, `pi:noop` 812, `codex` still `create` (untouched; no `.codex` folder created).
- Real publish, project: `publish --apply --scope project --project-root=<temp> --target claude` → exit 0. Re-preview: `claude:noop` 859.

## 10. Implementer's limit
- Confirmed: the only real-engine publish through the menu is claude to a temp home. Corrected: two-harness and project publishes work at command level (section 9); only the menu path for them is fake-engine tested.

## 11. Gaps (not checked)
- Menu-driven real publish of two harnesses, and of a project.
- Menu-driven real recovery of an interrupted publish (recover is faked; journal-based gating is tested).
- Esc and Ctrl-C at the Orca question, the Recover confirm and the Orca entry confirm.
- Real update of existing settings files (table matching uses fake payloads).
- Project refusal for the installed package folder (inferred, not tested).
- Windows and macOS runtime behaviour beyond the `platform` override.
- Base-SHA export comparison done by reading, not by running base.

## 12. Failures
None. No product, test or environment failure in this run. No ENOSPC. No repairs made.

## 13. Changes
None to tracked files, product code, tests, configuration or docs. Only this report is new. Temp folder `/var/tmp/evc-tester-I0X6h7` deleted at the end.

## Unresolved questions
- Should a menu-driven two-harness and project publish, and a menu-driven recovery, be run end to end (for example with a real interrupted publish fixture) before phase 6 is accepted?
