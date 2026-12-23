# Tester report: interactive CLI phase 4 (Coordinator commands, Orca mode command)

## 1. Request and authority

- Operation `run` (evc-cmd-test, code validation). Validation only: no product, test, kit, plan or doc edits; no commits; no pushes.
- Base 248e33e8 (phase 3) to head 353166a5 on feat/interactive-cli. Head confirmed at start of run.
- Loaded: `/home/loidinh/.claude/commands/evc-cmd-test.md`, `/home/loidinh/.claude/skills/test/references/test-principles.md`, `code-validation.md`, phase-04 plan. Plan.md Interface changes read.
- Temp root: `/var/tmp/evc-tester-Sn45zG` (TMPDIR per run). Deleted at the end.
- Real state: `~/.local/state/evcrate` (172-line listing with sha256 per file) and `~/.evcrate/orchestration.json` (sha256 `6e18de72…4408`). Read-only before and after.

## 2. Executed checks (head 353166a5)

| # | Command | Exit | Pass | Fail | Skip | Note |
|---|---|---|---|---|---|---|
| 1 | `npm run build` | 0 | - | - | - | Default TMPDIR (not the evc folder). |
| 2 | `node --test tests/cli/orchestration-command.test.mjs` | 0 | 14 | 0 | 0 | TMPDIR own folder. 48.7 s, the publish-based test is the slow one. |
| 3 | `npm run test:bots` | 0 | 124 | 0 | 0 | TMPDIR own folder. |
| 4 | `npm run test:cli` | 0 | 278 | 0 | 1 | Skipped: "Windows native context and reparse contract suite" (`# Windows-only suite`). |
| 5 | `node --test tests/integration/orchestration-mode.test.mjs` (extra, existing publish seeding) | 0 | 15 | 0 | 0 | Not in the required list; run because `test:integration` is the group that holds it. |
| 6 | `git diff --check 248e33e8..353166a5` | 0 | - | - | - | Clean. |
| 7 | Real-state listing and hashes, before and after | - | - | - | - | Identical (172 lines, mode-file hash unchanged). |
| 8 | `git status --porcelain` | 0 | - | - | - | Empty before and after. |

- Checks 2 to 4 ran in parallel, each with its own TMPDIR and log, and were waited on together. No load-related failure, so no rerun was needed. No ENOSPC.
- Setup slip, not a product result: my first parallel attempt set a shell variable inside a backgrounded chain, so the log redirects failed (`Permission denied`) and the run was repeated cleanly. Logs quoted above are from the repeat.
- No manual CLI run. The bin path names the build folder, which the hook forbids, so the process-level exit code was not checked (see section 6).

## 3. Acceptance mapping

**coordinator-bots-commands**
- Install with only template and name: PASS. `tests/cli/bots-cli.test.mjs` "a Coordinator install takes no project and reports project null" (exit 0, `applied`); `tests/bots/bots-kit-integration.test.mjs` "installs beside a project bot" (exit 0).
- Each project option exits 2: PASS. Same bots-cli test loops over `--project-id`, `--project-name`, `--project-root`, `--branch`, `--stack` (exit 2, `USAGE_INVALID`, home snapshot unchanged). `tests/cli/bots-arguments.test.mjs` "a Coordinator install needs only..." rejects each in `--opt value` and `--opt=value` forms.
- Unknown id still exit 3 `CAPABILITY_UNSUPPORTED`: PASS. `bots-cli.test.mjs` "unknown templates..." (install, `update --all`, `list` with `nope`). `bot-template-loader.test.mjs:95-97`, `bot-operations.test.mjs:32`.
- Project null for install, update, list, status: PASS for list, status and manifest. bots-cli test asserts `project: null` in list and status; kit-integration asserts `manifestOf(botHome).project` null. Update: the payload has no project field, so the item holds only vacuously; no test asserts update output (see gaps).

**coordinator-kit-integration**
- Install, update, repeated update beside a project bot: PASS. "the Coordinator installs beside a project bot, once, and a repeated update changes nothing": dry-run writes nothing, apply, repeated `--apply` gives exit 4 `ALREADY_INSTALLED`, `update --all` gives all `unchanged`, project-bot tree unchanged. Also "update --all brings an outdated Coordinator..." (0.9.0 to kit version, owner note and memory kept).
- Hand-made install stops with `DRIFT_DETECTED` without force: PASS. "a Coordinator installed by hand is adopted only with --force": exit 4, drift lists `SOUL.md` and the kit skill files, tree unchanged.
- Adoption with force: PASS. Same test: `SOUL.md` equals kit SOUL, backup holds the hand SOUL and the old `MEMORY.md`, all seed lines present once, earlier memory lines kept, `memory/` notes unchanged.
- Packed package contains Coordinator `template.json`: PASS. `tests/cli/package-smoke.test.mjs` "package metadata..." (dry-run pack list includes `bots/orca/coordinator/template.json`) and the packed-install loop over both kits.
- README describes commands and hand steps: read, not tested. README lines 37-93 cover install and update commands, DRIFT and `--force`, backup path, whole-`SOUL.md` replacement, and the leftover file to remove by hand. Routes section still present (line 116). The publish backup warning was not compared line by line with the previous version.

**orca-mode-command**
- Temp home, one published harness: mode file created, no other file changed: PASS. `tests/cli/orchestration-command.test.mjs` "beside one published harness..." runs a real `publish --apply --target omp` in both scopes, then compares the full tree (names, modes, mtimes, sha256) except the new file. In project scope the `.evcrate` folder it creates is excluded.
- Works when the publication handler would fail: PASS. The default handler in `run()` is `failingHandler` for every mode test, including the set step of the publish test (runtime supplies only `packageRoot`).
- Every table row, both scopes: PASS, see section 4.
- Existing publish seeding tests unchanged and passing: PASS. `tests/cli/publication.test.mjs` is not in the diff and runs inside `test:cli`. `tests/integration/orchestration-mode.test.mjs` is not in the diff and passes 15/15 (check 5).

## 4. Mode table (every row, both scopes)

Each row is tested with home and with project scope. Test names are in `tests/cli/orchestration-command.test.mjs`.

| File before | Expected result / exit | Home | Project | Evidence |
|---|---|---|---|---|
| Missing | `applied`, 0; only the mode file added | PASS | PASS | "a missing file is created and publishes nothing": modes orca and native, exact JSON bytes, no other entry, no state folder. |
| Same mode | `ok`, 0; unchanged | PASS | PASS | "a file with the same mode is left as it is": tree equal including mtimes. |
| Other mode | `conflict`, 4; unchanged | PASS | PASS | "a file with the other mode is a conflict": both directions, payload path and held mode checked. Text message (`edit "mode" in <path>`) asserted for home only, see gaps. |
| Invalid JSON, no valid mode | `VALIDATION_INVALID`, 3; unchanged | PASS | PASS | "a file without a valid mode is refused": 9 cases (empty, not JSON, array, no mode, unknown mode, duplicate key, BOM, non-UTF-8, over 16 KiB). |
| Symlink or non-regular file | `PATH_UNSAFE`, 3; unchanged | PASS | PASS | "a symlink or a folder in place of the file is refused": valid-target link, dangling link, folder, linked `.evcrate`. |

## 5. Requirements and task constraints

- `bots install` needs `--template` and `--name`; accepts `--bot-home`, `--template-dir`, `--force`: PASS (`bots-arguments.test.mjs`).
- Project options for the Coordinator are usage errors (exit 2): PASS (section 3).
- `orca-project-bot` and unknown ids keep today's required options: PASS. Existing unchanged assertions in `bots-arguments`/`bots-cli` pass, and "an unknown template keeps the project options" covers the unknown case.
- `list`, `status` return `project: null`: PASS. `update --template orca-coordinator` itself is not run; only `update --all` and `update --name` are (gap).
- Hand-made install and `--force` adds only missing memory lines (B1): PASS (section 3).
- `orchestration set`: no new flag; scope defaults to home; `--target`, `--dry-run`, `--apply`, and other publish or bots options are `USAGE_INVALID` (exit 2); missing mode is exit 2: PASS (`arguments.test.mjs` "orchestration set takes a mode and a scope...", and the usage-error test).
- Writes only the mode file; no build read, no lock, no harness folder: PASS for tree equality. "Reads no build, takes no lock" is by diff reading only (`orchestration-command.ts` imports no publication or lock module).
- Frozen interfaces: `publish --orchestration-mode` tests unchanged and passing. Interface changes 2, 3, 4 match plan.md. No new option or exit code in the diff.
- Constraint "never change an existing orchestration.json": PASS (conflict, same-mode, invalid and unsafe rows all compare trees).
- Test helper `installOptions()`: flat project overrides moved into `project`; `project: null` passes through. Equivalent semantics; no assertion changed.
- Two CAPABILITY_UNSUPPORTED tests changed per plan (`bot-template-loader.test.mjs:95`, `bots-cli.test.mjs` unbundled test). The unknown-id check is kept with `nope`.
- Removed test lines (`git diff -U0` per file), all within the plan: `bot-template-loader` (`orca-coordinator` assertion), `bots-cli` (Coordinator items in the unbundled test, moved to a new test), `bots-test-helpers` (installOptions shape), `package-smoke` (project-bot path assertion moved into a loop that still checks it), `bot-operations` (`cpSync` import). No assertion dropped or weakened beyond that.

## 6. Gaps and what could not be checked

- Project-scope text output for a conflict (`edit "mode" in <path>`) not asserted; only home scope is. JSON payload for project is asserted.
- `bots update --template orca-coordinator` not run directly; update of the Coordinator covered via `--all` and `--name`.
- Update output has no project field, so "project null" for update is vacuous and untested.
- README not tested; content checked by reading only. Publish backup warning not compared line by line.
- Process-level exit codes through the packaged bin not checked: tests call `main()` in-process. The bin path names the build folder, which the hook forbids.
- Windows-only suite skipped (1 test in `test:cli`).
- Not run: full `npm test`, `test:publication`, `test:build-generation`, `test:integration` (except check 5), `release:check`, `distribute:check`. Not in the required list.
- Real Orca bot home, `orchestration set` against the real home, and bot install or update against a real home: out of scope, not run.
- The 200-line source limit: not measured (owner decision).
- Build (check 1) ran with the default TMPDIR. Tests 2 to 5 used the evc folder.

## 7. Failures and artifacts

- No product failure in any run. No failure quoted, none repaired.
- Edits: none to tracked files. `git status --porcelain` empty before and after. This report is the only file written (untracked, the owned path).
- Cleanup: `/var/tmp/evc-tester-Sn45zG` deleted after the report was written.

## 8. Checklist

- [x] Every command run on head 353166a5, with exit and counts. Skipped test named. (section 2)
- [x] Each acceptance item of the three tasks mapped to a passing test, or listed as a gap. (section 3; gaps in section 6)
- [x] Each mode-table row mapped for home and project, with status and exit. (section 4; text sub-claim for project is a gap)
- [x] Other Requirements and constraints covered by test or diff evidence, or listed as a gap. (section 5 and 6)
- [x] No existing assertion dropped or weakened beyond the plan, shown from the diff. (section 5)
- [x] No change in the real state folder or the real mode file. (before and after listings identical)
- [x] What could not be checked. (section 6)
- [x] Failures quoted, none repaired. (none failed; section 7)
- [x] Tracked files unchanged after the run. (`git status --porcelain` empty)

## Unresolved questions

- Should the project-scope conflict text be asserted too, or is the JSON payload enough for B5?
- Is the publish backup warning in the kit README required to match the previous wording exactly?
