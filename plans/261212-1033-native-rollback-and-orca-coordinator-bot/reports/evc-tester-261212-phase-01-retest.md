# Phase 01 retest: `npm run test:integration` (run, focused rerun)

**Verdict: PASS** for scope `npm run test:integration` (single run, exit 0, 0 failures).
One test skipped by environment (VS Code CLI absent). Skipped check is not counted as passed.

## Request / authority

- Operation: `run` (validation only). Scope: `npm run build`, then `npm run test:integration` once.
- Repo: `~/WS/evcrate`, branch `feat/native-workflows-coordinator-bot`, HEAD `9a514484`.
- Authority: read-only validation. Only write = this report. No source/test/config edits, no permission changes, no commits, publishes, HOME installs.
- Policy loaded: `~/.claude/skills/test/references/test-principles.md`, `~/.claude/skills/test/references/code-validation.md`.
- Known out of scope, not rerun: one Pi `hooks.test.mjs` failure (fixed by later phase).

## Prior failure context

- Earlier run failure: `vscode-installed-runtime: live bridge smoke handles all 8 events from foreign CWD`, cause `/tmp/evcrate` mode 0775.
- Fix under test: owner-approved `chmod 700 /tmp/evcrate`.
- `/tmp/evcrate` mode observed: `700` before run and after run.

## Scripts inspected before execution

- `build` = `node scripts/build-typescript.mjs -p tsconfig.json` (compiles to `dist/`; no source edits).
- `test:integration` = `node --test --test-concurrency=1 tests/integration/*.test.mjs`.
- No migrations, deploys, or shared-data mutations in either script.

## Execution

| # | Check | Command (cwd `~/WS/evcrate`) | Exit | Result |
|---|---|---|---|---|
| 1 | Build | `npm run build` | 0 | Completed, no errors in output |
| 2 | Integration | `npm run test:integration` | 0 | 53 tests, 52 pass, 0 fail, 0 cancelled, 1 skipped, 0 todo; duration ~107.7 s |

Logs (outside repo, scratch): `/tmp/evc-build-261212.log`, `/tmp/evc-integration-261212.log`.

### Target check

- `vscode-installed-runtime: live bridge smoke handles all 8 events from foreign CWD`: **PASS** (`✔`, 286.6 ms). Previously failing; now passes after `/tmp/evcrate` → 700.

### Skipped (existing, environment)

- `vscode-installed-runtime: isolated temp-dir VS Code CLI installs packaged companion VSIX, verifies buildIdentity, and rejects identity mismatch with exit 5` — skipped, reason `VS Code CLI not found on PATH`.
- Not exercised: VSIX install into a real VS Code CLI and buildIdentity mismatch exit-5 path. Surface untested here.

### Other vscode-installed-runtime tests (all PASS)

- security child error exits 2 on malformed or invalid invocations
- tool-consumer executes allowed and suppresses denied/unconfirmed operations
- executes hook commands from hooks.json from foreign CWD with PLUGIN_ROOT containing spaces
- real projected `.evcrate-vscode` templates integrate with companion runtime, precedence, immutability, hash preservation

## Failure history

- Integration run: 0 failures on the single run. No retries made.
- Earlier-run failure (pre-chmod) retained above as prior context; not reproduced here.

## Git status (before / after)

- Before (start of session): 25 entries, all untracked (`??`) plan/report paths. Snapshot taken before build.
- After (post build + integration): 25 entries, identical to before (`diff` empty).
- Tracked changes: 0 unstaged, 0 staged.
- Build output in `dist/` did not add tracked changes.

## Coverage / thresholds

- No coverage measured; not requested. No threshold applied.

## Remaining risks / gaps

- VSIX install / VS Code CLI path not exercised (skipped: VS Code CLI absent on PATH).
- Scope is `test:integration` only. Not a `npm test` full-suite claim; other gates in `npm test` (protocol, cli, adapters, release, installer, etc.) not run.
- Known Pi `hooks.test.mjs` failure out of scope; not rerun.

## Notes

- A scout hook blocked one Bash grep on `package.json` (pattern `build/`); used Read tool instead. No effect on results.

## Unresolved questions

- None blocking. Confirm whether the VSIX-install test should run in an environment with VS Code CLI for full installed-runtime coverage.
