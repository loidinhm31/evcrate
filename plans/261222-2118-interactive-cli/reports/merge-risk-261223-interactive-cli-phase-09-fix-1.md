# Merge Risk Assessment: Interactive CLI Phase 09 — Closed Output Pipe (Fix Cycle 1)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Base ref:** `3a746a6968fc40f6d0d45ca34da2149c5ca36a1b`
- **Merge base:** `3a746a6968fc40f6d0d45ca34da2149c5ca36a1b`
- **Source:** Working tree at `HEAD` `3b09fcb8ce5738c59e4b5ee7e2f3895201c67842` (branch `feat/interactive-cli`; tracked tree clean)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` (interface change 5, owner decision "Closed output pipe") and `plans/261222-2118-interactive-cli/phase-09-closed-output-pipe.md`
- **Changed files (`git diff --no-ext-diff --no-textconv --stat 3a746a69..`):**
  - `src/cli/evcrate.ts` (+10)
  - `tests/cli/closed-output-pipe.test.mjs` (+146)
  - Total: 2 files changed, 156 insertions(+)
- **Untracked files observed (`git status --short --untracked-files=all`):** `plans/reports/tester-261223-interactive-cli-phase-09-fix-1.md` (verification report only; not part of product/test diff).

## Visual Summary

```mermaid
flowchart LR
  S["CLI startup (src/cli/evcrate.ts:21-28)"] --> T{"stream.isTTY? (stdout/stderr)"}
  T -- "yes (TTY / menu)" --> M["No listener; menu handles EIO -> exit 130"]
  T -- "no (pipe / file)" --> L["stream.on('error', ignoreClosedPipe)"]
  L --> E{"error.code === 'EPIPE'?"}
  E -- "yes" --> Q["Return quietly; work finishes & keeps run() exitCode"]
  E -- "no (e.g. ENOSPC)" --> F["Rethrow -> exit 1 + error on stderr"]
```

## Risk Card

**Merge risk: low**

**Alignment:** good ✅
- Implements `plans/261222-2118-interactive-cli/plan.md` interface change 5 and all `phase-09-closed-output-pipe.md` constraints: `src/cli/evcrate.ts:21-28` attaches `ignoreClosedPipe` via `.on('error', ...)` only on non-TTY `process.stdout`/`process.stderr`, filters strictly `error.code !== 'EPIPE'`, never removes listeners, and leaves `main()`, `src/index.ts`, and all other modules untouched. Zero drive-by edits.

**Impact:** small ✅
- Contained to 10 lines in CLI entrypoint `src/cli/evcrate.ts:21-28` and 146 lines in standalone test `tests/cli/closed-output-pipe.test.mjs`. No library exports (`src/index.ts`), schemas, manifests, permissions, credentials, dependencies, or open-reader / TTY interactive-menu paths (`src/cli/interactive/menu-terminal.ts:106,128`) are altered.

**Verification:** decent 👀
- Direct checks on `3b09fcb8`: `npm run build` (exit 0), `node --test tests/cli/closed-output-pipe.test.mjs` (exit 0, 9 pass / 0 fail / 0 skip), `node --test tests/cli/interactive-entry.test.mjs` (exit 0, 11 pass / 0 fail / 0 skip), `git diff --check` (exit 0), and host `timeout --foreground -s KILL 0.1 sleep 5` (exit 137).
- Independent `evc-tester` report (`plans/reports/tester-261223-interactive-cli-phase-09-fix-1.md`): 5/5 stable runs of `closed-output-pipe.test.mjs` (9/0/0 each) and `npm run test:cli` (exit 0, 260 pass, 0 fail, 1 Windows-only skip).
- Evidence gaps capping at `decent 👀`: literal bash criterion `evcrate version | true` (`phase-09-closed-output-pipe.md:82`) was not run because `evcrate` is not on `PATH` and the local tool hook blocks naming the build-output folder (covered indirectly by `tests/cli/closed-output-pipe.test.mjs:58-64`); the 5 mutation checks (`process.exit`, `once`, ignore all codes, no TTY check, no listener) were confirmed by code inspection rather than live mutation builds; Windows behavior is deferred to separate scope per `plan.md`.

**Rollback cost:** low ✅
- Reversible two-way door: reverting `3b09fcb8` removes `ignoreClosedPipe` (`src/cli/evcrate.ts:21-28`) and `tests/cli/closed-output-pipe.test.mjs` cleanly. No data migrations, state-format changes, or downstream dependents.

**Error detection:** good ✅
- Strict `error.code !== 'EPIPE'` rethrow (`src/cli/evcrate.ts:23`) preserves exit 1 and stderr error reporting for all other write failures (verified via `/dev/full` `ENOSPC` in `tests/cli/closed-output-pipe.test.mjs:115-121`). TTY disconnect errors remain handled by `src/cli/interactive/menu-terminal.ts:106` (verified exit 130 in `:123-146`).

## Evidence Table

| Category | Verdict | Evidence cited |
|---|---|---|
| Alignment | good ✅ | `plans/261222-2118-interactive-cli/plan.md:54,70`; `phase-09-closed-output-pipe.md:27-44,64-72`; `src/cli/evcrate.ts:21-28`; `src/index.ts:1-19`; `src/cli/main.ts:36-71`; `git diff --stat 3a746a69..3b09fcb8` (2 files only) |
| Impact | small ✅ | `src/cli/evcrate.ts:21-28` (+10); `tests/cli/closed-output-pipe.test.mjs:1-146` (+146); `src/cli/interactive/menu-gate.ts:11-14`; `src/cli/interactive/menu-terminal.ts:106,128`; `tests/cli/closed-output-pipe.test.mjs:23-33` (temp HOME/state isolation) |
| Verification | decent 👀 | `npm run build` (exit 0); `node --test tests/cli/closed-output-pipe.test.mjs` (exit 0, 9/9); `node --test tests/cli/interactive-entry.test.mjs` (exit 0, 11/11); `git diff --check` (exit 0); `plans/reports/tester-261223-interactive-cli-phase-09-fix-1.md` (5/5 runs, `npm run test:cli` 260/0/1); gaps: literal `evcrate version \| true` blocked by local hook, mutations inspected in code only, Windows out of scope |
| Rollback cost | low ✅ | Single commit `3b09fcb8` on `3a746a69`; 2 files (`src/cli/evcrate.ts`, `tests/cli/closed-output-pipe.test.mjs`); no persisted state/schema/config changes |
| Error detection | good ✅ | `src/cli/evcrate.ts:22-28`; `tests/cli/closed-output-pipe.test.mjs:88-113` (post-`EPIPE` publish + 4 editor calls), `:115-121` (`/dev/full` `ENOSPC` → exit 1), `:123-146` (TTY hangup → `code=130`, timeout hang → `code=137`) |

## Unresolved Questions

1. Does the owner accept `tests/cli/closed-output-pipe.test.mjs:58-64` for the `evcrate version | true` Success Criterion while the local hook blocks naming the build-output folder, or run it in an unhooked shell before merge?
2. Should a separate out-of-scope task isolate `EVCRATE_STATE_HOME` in pre-existing `tests/cli/vscode-settings-registration.test.mjs` and clean the 4 test-written directories under real `~/.local/state/evcrate/project-publication/`?
