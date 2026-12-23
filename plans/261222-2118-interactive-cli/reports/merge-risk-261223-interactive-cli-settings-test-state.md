# Merge Risk Assessment: Interactive CLI Settings Test State Isolation

## Diff Scope
- **Mode:** Working tree (`--assess-only`)
- **Base ref / Merge base:** `3b09fcb8ce5738c59e4b5ee7e2f3895201c67842`
- **Source:** Working tree at `HEAD` `2ef3c64057a54762b7841a00899181af8eddb9cb` (`feat/interactive-cli`)
- **Alignment context:** `plans/261222-2118-interactive-cli/plan.md` plus settled owner decision (standalone pre-phase-3 test fix on `feat/interactive-cli`)
- **Diff stat (`git diff --no-ext-diff --no-textconv --stat 3b09fcb8ce5738c59e4b5ee7e2f3895201c67842 --`):**
  - `tests/cli/vscode-settings-registration.test.mjs | 7 ++++++-` (1 file changed, 6 insertions, 1 deletion)
- **Untracked files observed at assessment:** `plans/reports/tester-261223-interactive-cli-settings-test-state.md` (inspected; independent test report, not a code/config change). No other untracked or modified files.

## Visual Summary

```diff
 tests/cli/vscode-settings-registration.test.mjs
-import { test } from 'node:test';
+import { after, test } from 'node:test';
+const stateHome = mkdtempSync(join(tmpdir(), 'evcrate-cli-settings-state-'));
+process.env.EVCRATE_STATE_HOME = stateHome;
+after(() => rmSync(stateHome, { recursive: true, force: true }));
```

```mermaid
flowchart LR
    Test["tests/cli/vscode-settings-registration.test.mjs\n4x project publish via dispatchInvocation"]
    Env["EVCRATE_STATE_HOME\n= temp stateHome"]
    Resolve["resolveInvocationContext\n-> resolveStateRoot"]
    Real["Before: ~/.local/state/evcrate/project-publication/<sha256>"]
    Temp["After: <stateHome>/evcrate/project-publication/<sha256>\n(removed in after() hook)"]

    Test --> Resolve
    Env --> Resolve
    Resolve -. "before 2ef3c640" .-> Real
    Resolve -- "at 2ef3c640" --> Temp
```

## Risk Card

**Merge risk: low**

**Alignment:** decent 👀
- Not a numbered phase in `plans/261222-2118-interactive-cli/plan.md` (phases 1–9), but explicitly authorized by settled owner decision as a standalone commit before phase 3; strictly limited to `tests/cli/vscode-settings-registration.test.mjs:1,11-14` with no unrelated drive-bys.

**Impact:** small ✅
- Single test file changed (+6/-1 in `tests/cli/vscode-settings-registration.test.mjs:1,11-14`); zero `src/`, manifest, config, dependency, or frozen CLI surface modified; unrestored `process.env.EVCRATE_STATE_HOME` (`tests/cli/vscode-settings-registration.test.mjs:13-14`) only poses leakage risk under non-default `node --test --test-isolation=none`.

**Verification:** decent 👀
- Directly observed tester evidence on HEAD `2ef3c640` (`plans/reports/tester-261223-interactive-cli-settings-test-state.md`): `npm run build:all` exit 0 (alias for `npm run build` per `package.json:21`), single-file `node --test tests/cli/vscode-settings-registration.test.mjs` exit 0 (8/8 pass), `npm run test:cli` exit 0 (260 pass, 0 fail, 1 Windows-only skip), `~/.local/state/evcrate` unchanged (169 entries before/after, 0 listing/hash diff), and temp `evcrate-cli-settings-state-*` removed by `after()`.
- Gaps: pre-fix write to `~/.local/state/evcrate` was verified statically (`src/context/path-resolution.ts:128`, `src/distribution/publication.ts:723`) rather than reproduced in an isolated temp-HOME before/after run; `--test-isolation=none`, symlinked `TMPDIR` (`realpathSync(tmpdir())` omitted at `tests/cli/vscode-settings-registration.test.mjs:12`), and Windows suite (`tests/context/windows-paths.test.mjs`) were not run.

**Rollback cost:** low ✅
- Pure two-way door: reverting `2ef3c64057a54762b7841a00899181af8eddb9cb` cleanly undoes 7 lines in one test file with zero persistent data, schema, or consumer migration cost.

**Error detection:** N/A ✅
- `git diff --no-ext-diff --no-textconv --stat 3b09fcb8ce5738c59e4b5ee7e2f3895201c67842 --` confirms only `tests/cli/vscode-settings-registration.test.mjs` changed; test files are excluded from `package.json:66-98` (`files`) and affect no production runtime path.

## Evidence Table

| Category | Verdict | Evidence / Citation | Gap / Qualification |
|---|---|---|---|
| Alignment | decent 👀 | `plans/261222-2118-interactive-cli/plan.md`; `git log -n 1 2ef3c64057a54762b7841a00899181af8eddb9cb`; `tests/cli/vscode-settings-registration.test.mjs:1,11-14` | Outside `plan.md` phases 1–9; authorized via separate owner decision. |
| Impact | small ✅ | `git diff --stat 3b09fcb8ce5738c59e4b5ee7e2f3895201c67842 2ef3c64057a54762b7841a00899181af8eddb9cb` (1 test file, +6/-1); `src/context/invocation-context.ts:24,171`; `src/context/path-resolution.ts:118-129` | Unrestored `process.env.EVCRATE_STATE_HOME` (`tests/cli/vscode-settings-registration.test.mjs:13-14`) leaks only under `--test-isolation=none`. |
| Verification | decent 👀 | `plans/reports/tester-261223-interactive-cli-settings-test-state.md`: `npm run build:all` (exit 0), `node --test tests/cli/vscode-settings-registration.test.mjs` (exit 0, 8/8), `npm run test:cli` (exit 0, 260 pass / 1 Windows skip), `~/.local/state/evcrate` 169->169 entries (0 hash diff) | Pre-fix behavior statically traced, not executed before/after; `--test-isolation=none`, symlinked `TMPDIR`, and Windows suite not verified. |
| Rollback cost | low ✅ | `git diff 3b09fcb8ce5738c59e4b5ee7e2f3895201c67842..2ef3c64057a54762b7841a00899181af8eddb9cb` | None; single test-only commit, trivially revertible. |
| Error detection | N/A ✅ | `git diff --stat` (only `tests/cli/vscode-settings-registration.test.mjs`); `package.json:66-98` (`files` excludes `tests/`) | None; no production runtime path affected. |

## Unresolved Questions
- None.
