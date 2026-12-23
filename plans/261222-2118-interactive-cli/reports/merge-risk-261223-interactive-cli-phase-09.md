# Merge Risk: Interactive CLI — Phase 09 (Closed Output Pipe)

**Scope:** Working tree against merge base `3a746a6968fc40f6d0d45ca34da2149c5ca36a1b` (verified via `git rev-parse --verify --end-of-options` and `git merge-base`), `HEAD` `6aa95bec6fe3d0a343a6ed1a69cb2df60b31feab` (`feat/interactive-cli`). Mode: `--assess-only`.
**Diff:** 2 files changed, 119 insertions(+) — `src/cli/evcrate.ts` (+10), `tests/cli/closed-output-pipe.test.mjs` (+109). Untracked file inspected: `plans/reports/tester-261223-interactive-cli-phase-09.md`.
**Alignment context:** `plans/261222-2118-interactive-cli/plan.md` (owner decision "Closed output pipe", interface change 5) and `plans/261222-2118-interactive-cli/phase-09-closed-output-pipe.md`.

## Visual

```mermaid
flowchart LR
  S["CLI startup (src/cli/evcrate.ts:22-28)"] --> T{"stream.isTTY? (stdout/stderr)"}
  T -- "yes (TTY / menu)" --> M["No listener; menu handles EIO -> exit 130"]
  T -- "no (pipe / file)" --> L["stream.on('error', ignoreClosedPipe)"]
  L --> E{"error.code === 'EPIPE'?"}
  E -- "yes" --> Q["Return quietly; keep run() exitCode"]
  E -- "no (e.g. ENOSPC)" --> F["Rethrow -> exit 1 + error on stderr"]
```

## Card

**Merge risk: low**

**Alignment:** good ✅
- Matches `plans/261222-2118-interactive-cli/plan.md:54,68` and `plans/261222-2118-interactive-cli/phase-09-closed-output-pipe.md:38-41`: `src/cli/evcrate.ts:22-28` attaches `ignoreClosedPipe` via `on` only when `!stream.isTTY`, never removes it, avoids `process.exit`/`exitCode` mutation, and leaves `main()` and all other modules untouched (`git diff --stat 3a746a69..6aa95bec`).

**Impact:** small ✅
- Contained to 10 lines in CLI entrypoint `src/cli/evcrate.ts:21-29` plus 109 lines in `tests/cli/closed-output-pipe.test.mjs`; `src/index.ts` does not import `src/cli/evcrate.ts`, TTY streams are untouched (`!stream.isTTY`), and no auth, permissions, secrets, migrations, dependencies, config, or publication/locking paths are touched.

**Verification:** decent 👀
- Build and automated tests pass on `6aa95bec`: directly observed `npm run build` (exit 0), `node --test tests/cli/closed-output-pipe.test.mjs` (exit 0, 8/8), `node --test tests/cli/interactive-entry.test.mjs` (exit 0, 11/11), `git diff --check` (exit 0); `plans/reports/tester-261223-interactive-cli-phase-09.md` adds 5/5 clean repeats and `npm run test:cli` 259/0/1 (exit 0).
- Gaps: literal Success Criterion `evcrate version | true` (`phase-09-closed-output-pipe.md:81`) was not run (`evcrate` absent from `$PATH`, build-output path blocked by local hook; covered indirectly by `tests/cli/closed-output-pipe.test.mjs:48-53`); no test asserts a durable post-write side effect (`phase-09-closed-output-pipe.md:34`); `tests/cli/closed-output-pipe.test.mjs:107` lacks a `pid > 0` / `ESRCH` guard in `finally`.

**Rollback cost:** low ✅
- Pure two-way door: revert 10 lines in `src/cli/evcrate.ts:21-29` and remove `tests/cli/closed-output-pipe.test.mjs`; no persisted state, schema, manifest, or other module depends on these listeners.

**Error detection:** good ✅
- `src/cli/evcrate.ts:23-24` ignores strictly `error.code === 'EPIPE'` on non-TTY streams and rethrows every other write error, preserving exit 1 + stderr diagnostics (`tests/cli/closed-output-pipe.test.mjs:76-82` for `ENOSPC`) and leaving TTY `EIO` handling to `src/cli/interactive/menu-terminal.ts:106` (`tests/cli/closed-output-pipe.test.mjs:84-109`).

## Evidence

| Check / Claim | Observed evidence |
|---|---|
| Diff scope & cleanliness | `git diff --stat 3a746a69..6aa95bec`: 2 files (+119); `git diff --check 3a746a69..6aa95bec`: exit 0 |
| TypeScript build | `npm run build` on `6aa95bec`: exit 0 |
| Phase 9 tests | `node --test tests/cli/closed-output-pipe.test.mjs` on `6aa95bec`: exit 0, 8/8 pass, 0 skip (tester report: 5/5 runs identical) |
| Interactive entry regression | `node --test tests/cli/interactive-entry.test.mjs` on `6aa95bec`: exit 0, 11/11 pass, 0 skip |
| Full CLI suite | `plans/reports/tester-261223-interactive-cli-phase-09.md`: `npm run test:cli` exit 0, 259 pass / 0 fail / 1 Windows-only skip |
| Code review | `plans/reports/evc-code-reviewer-261223-interactive-cli-phase-09.md`: 9/10, 0 critical, 1 test-cleanup warning (`tests/cli/closed-output-pipe.test.mjs:107`), 2 low suggestions |
| Evidence gap (`evcrate version \| true`) | `command -v evcrate` exited non-zero; direct build-output path blocked by local hook (not bypassed) |

## Unresolved Questions

- Should `tests/cli/closed-output-pipe.test.mjs:107` add a `pid > 0` and `ESRCH` guard before proceeding to phase 3?
- Is indirect coverage in `tests/cli/closed-output-pipe.test.mjs:48-53` accepted for the `evcrate version | true` Success Criterion while the local hook blocks direct CLI invocation?
