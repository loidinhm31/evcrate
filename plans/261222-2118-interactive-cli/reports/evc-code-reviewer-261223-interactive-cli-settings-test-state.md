# Code Review: Keep VS Code Settings Test Out of Real State Folder

## Scope
- **Base SHA:** `3b09fcb8ce5738c59e4b5ee7e2f3895201c67842`
- **Head SHA:** `2ef3c64057a54762b7841a00899181af8eddb9cb` (`feat/interactive-cli`)
- **Changed files (diff):** `tests/cli/vscode-settings-registration.test.mjs` (+6, -1)
- **Reviewed files:**
  - `tests/cli/vscode-settings-registration.test.mjs` (changed)
  - `src/context/path-resolution.ts`
  - `src/context/invocation-context.ts`
  - `src/cli/dispatch.ts`
  - `src/cli/main.ts`
  - `src/cli/vscode-settings-registration.ts`
  - `src/cli/vscode-companion-installation.ts`
  - `src/distribution/publication.ts` (state-root resolution lines)
  - `package.json`
  - `docs/code-standards.md`
  - `plans/261222-2118-interactive-cli/plan.md`
  - `plans/reports/tester-261223-interactive-cli-settings-test-state.md`
  - File-by-file audit of `npm run test:cli` suite: `tests/cli/*.test.mjs` (18 test files + 2 helpers) and `tests/context/*.test.mjs` (2 test files), notably `tests/cli/publication.test.mjs`, `tests/cli/dispatch.test.mjs`, `tests/cli/bots-cli.test.mjs`, `tests/cli/interactive-menu.test.mjs`, `tests/cli/interactive-entry.test.mjs`, `tests/cli/closed-output-pipe.test.mjs`, `tests/cli/package-smoke.test.mjs`, `tests/cli/resource-commands.test.mjs`, `tests/cli/request-file.test.mjs`, `tests/cli/vscode-companion-installation.test.mjs`, `tests/context/invocation-context.test.mjs`
- **Updated plans:** none (out of scope per assignment)

## Score
**8.5 / 10**

## Overall Assessment
Fix achieves its goal cleanly and minimally (+6/-1 in one test file, zero test/assertion weakening, zero production or frozen-interface changes). Setting `EVCRATE_STATE_HOME` redirects all four project-scoped publishes in `tests/cli/vscode-settings-registration.test.mjs` into a temp directory removed by `after()`. Two non-blocking warnings: (1) mutating process-global `process.env.EVCRATE_STATE_HOME` without restoring it breaks single-process `--test-isolation=none` runs when `resolveInvocationContext({ stateHome })` already exists; (2) auditing the implementer's claim across `test:cli` revealed that `tests/cli/publication.test.mjs` can still write to the real state folder if `XDG_STATE_HOME` or `EVCRATE_STATE_HOME` is set in the caller's shell.

## Visual Summary (show-me)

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
    Test["vscode-settings-registration.test.mjs\n4x dispatchInvocation (scope: project)"]
    Env["process.env.EVCRATE_STATE_HOME\n= mkdtempSync(tmpdir()/evcrate-cli-settings-state-*)"]
    Ctx["resolveInvocationContext\n-> resolveStateRoot"]
    Before["Before: ~/.local/state/evcrate/project-publication/<sha256>\n(real user state, 4 leftover records/run)"]
    After["After: <stateHome>/evcrate/project-publication/<sha256>\n(removed in after() hook)"]

    Test --> Ctx
    Env --> Ctx
    Ctx -. "before 2ef3c640" .-> Before
    Ctx -- "head 2ef3c640" --> After
```

## Critical Issues
None.

## Warnings
1. **`tests/cli/vscode-settings-registration.test.mjs:12-14` — Unrestored `process.env.EVCRATE_STATE_HOME` mutation instead of explicit `stateHome` option**
   - **Finding:** Module top-level overwrites `process.env.EVCRATE_STATE_HOME = stateHome` and `after()` deletes `stateHome` without restoring the prior env value. `resolveInvocationContext` already accepts `stateHome?: string` (`src/context/invocation-context.ts:24,171`), which takes highest precedence over both `EVCRATE_STATE_HOME` and `XDG_STATE_HOME` (`src/context/path-resolution.ts:122`). Other CLI/context tests use explicit `stateHome`/`--state-home` (`tests/context/invocation-context.test.mjs:26`, `tests/cli/bots-cli.test.mjs:15`, `tests/cli/resource-commands.test.mjs:24`, `tests/cli/package-smoke.test.mjs:94`) or restore `process.env` in `after()` (`tests/cli/interactive-menu.test.mjs:131-134`).
   - **Failure scenario:** Running `node --test --test-isolation=none tests/cli/vscode-settings-registration.test.mjs tests/cli/publication.test.mjs` (or any single-process runner/coverage mode) shares one `process.env`. After this file's `after()` removes `stateHome`, `process.env.EVCRATE_STATE_HOME` still points at the deleted temp directory; subsequent tests resolving state from `process.env` silently resolve into the deleted temp path (re-creating leaked directories after cleanup or failing default-path assertions).
   - **Recommended fix:** Pass `stateHome` explicitly to `resolveInvocationContext({ ...invocation.options, cwd: tempDir, stateHome })` (removing the `process.env` write altogether), or save and restore `process.env.EVCRATE_STATE_HOME` in `after()`.

2. **`tests/cli/publication.test.mjs:140,157,169` (out-of-diff, context-pack claim audit) — Conditional real state-folder write under XDG/EVCRATE env**
   - **Finding:** `tests/cli/publication.test.mjs:43-48,140` passes `--home <tempHome>` without `--state-home` and without `runtime.env`. Lines 157 and 169 execute real `--scope project` `publish --apply` calls.
   - **Failure scenario:** When a host or CI shell exports `XDG_STATE_HOME` (e.g. `~/.local/state`) or `EVCRATE_STATE_HOME`, `resolveStateRoot` (`src/context/path-resolution.ts:123-127`) prioritizes those env vars over `join(home, '.local', 'state', 'evcrate')`. Running `npm run test:cli` in such a shell writes real `project-publication/<sha256>` entries into `$XDG_STATE_HOME/evcrate` or `$EVCRATE_STATE_HOME/evcrate`. (Safe only when both env vars are unset, as in the tester's run.)
   - **Recommended action:** Track as a small follow-up fix to pass `--state-home` (or `env: {}`) in `tests/cli/publication.test.mjs:140`.

## Suggestions
1. **`tests/cli/vscode-settings-registration.test.mjs:12` — `tmpdir()` without `realpathSync()`**
   - **Failure scenario:** On hosts where `TMPDIR` or OS temp root traverses a symlink (e.g., macOS `/var -> /private/var`, or symlinked CI `TMPDIR`), `resolveStateRoot` -> `resolveSafePath` -> `assertNoSymlinkAncestors` (`src/context/path-resolution.ts:103-107,124`) throws `PATH_UNSAFE`. Newer CLI tests (`tests/cli/plan-tasks-fixture.mjs:48`, `tests/cli/closed-output-pipe.test.mjs:25`, `tests/cli/interactive-entry.test.mjs:19`) wrap `tmpdir()` with `realpathSync(tmpdir())`. (Pre-existing `tempDir` calls at lines 62, 92, 129, 175 share the same pattern.)
2. **`tests/cli/vscode-settings-registration.test.mjs:12-14` — Optional regression guard and per-test cleanup**
   - **Failure scenario:** Sharing one module-level `stateHome` without asserting that records were written under `stateHome` means a future change to `resolveStateRoot` env-var precedence would silently revert to `~/.local/state/evcrate` without failing this suite; abnormal mid-file termination also leaves prior tests' state records behind until `after()`. A per-test `stateHome` cleaned in `finally` (or an assertion checking `join(stateHome, 'evcrate', 'project-publication')`) would make the invariant self-checking.

## Judgment of Reported Points (Context Pack)
1. **Implementer: "each `node --test` file runs in its own process, so the setting does not reach other files."**
   - **Severity: Warning (W1).** Accurate for default Node v26.13.1 (`--test-isolation=process`, used by `npm run test:cli`), but breaks under Node's supported `--test-isolation=none` flag (verified via `node --help`) because `process.env.EVCRATE_STATE_HOME` is never restored in `after()`. Using `resolveInvocationContext({ stateHome })` removes the process-isolation dependency completely.
2. **Implementer: "no other file in `test:cli` writes to the real state folder."**
   - **Severity: Warning (W2, out of diff).** Verified file-by-file across all 20 files in `tests/cli/*.test.mjs` and `tests/context/*.test.mjs`: 18 other files do not write to `stateRoot` or explicitly isolate `stateHome`/`EVCRATE_STATE_HOME`. However, `tests/cli/publication.test.mjs:140,157,169` omits `--state-home`/`env` on real project-scoped publishes and will write to the real state folder whenever `XDG_STATE_HOME` or `EVCRATE_STATE_HOME` is set in the shell (`src/context/path-resolution.ts:123-127`). Holds only when those env vars are unset.
3. **Tester: "the behavior before the fix was not reproduced, because that would write to the real folder."**
   - **Disposition: Dismissed (acceptable; noted as minor verification nuance in merge risk).** Avoiding writes to real `~/.local/state/evcrate` is correct for read-only testing. Code trace directly establishes the pre-fix behavior: `tests/cli/vscode-settings-registration.test.mjs:65,98,134,180` omitted `stateHome` and `home`, causing `resolveStateRoot` (`src/context/path-resolution.ts:128`) -> `projectStateRoot` (`src/distribution/publication.ts:723`) to write 4 entries to `~/.local/state/evcrate/project-publication/<sha256>`. (A safe before/after reproduction could have used an overridden temp `HOME`, so pre-fix contrast is static rather than executed, but this is not a defect in the fix.)
4. **Tester: "ran `npm run build:all` where its spec said `npm run build`."**
   - **Disposition: Dismissed (does not matter).** `package.json:21` defines `"build:all": "npm run build"` — identical command — and this diff changes zero TypeScript files under `src/`.

## Merge Risk Summary
Full merge-risk report: `plans/reports/merge-risk-261223-interactive-cli-settings-test-state.md`.

**Merge risk: low**

**Alignment:** decent 👀
- Fix is outside `plans/261222-2118-interactive-cli/plan.md` phases 1–9, but explicitly authorized by settled owner decision as a standalone commit before phase 3; diff touches only `tests/cli/vscode-settings-registration.test.mjs:1,11-14` with no drive-bys.

**Impact:** small ✅
- One test file modified (+6/-1 in `tests/cli/vscode-settings-registration.test.mjs:1,11-14`); zero `src/`, config, manifest, or frozen CLI surface touched; caveat limited to `--test-isolation=none` test runs (`tests/cli/vscode-settings-registration.test.mjs:13-14`).

**Verification:** decent 👀
- `plans/reports/tester-261223-interactive-cli-settings-test-state.md` confirms on HEAD `2ef3c640`: `npm run build:all` exit 0, `node --test tests/cli/vscode-settings-registration.test.mjs` exit 0 (8/8 pass), `npm run test:cli` exit 0 (260 pass, 0 fail, 1 Windows-only skip), `~/.local/state/evcrate` unchanged (169 entries before/after, 0 diff), and temp state dir cleaned.
- Gaps: pre-fix write traced statically (`src/context/path-resolution.ts:128`, `src/distribution/publication.ts:723`) rather than reproduced in a temp-HOME run; `--test-isolation=none`, symlinked `TMPDIR`, and Windows suite (`tests/context/windows-paths.test.mjs`) not exercised.

**Rollback cost:** low ✅
- Single-commit, single-test-file two-way door (`git revert 2ef3c64057a54762b7841a00899181af8eddb9cb`); no data, schema, or consumer migration impact.

**Error detection:** N/A ✅
- `git diff --stat 3b09fcb8ce5738c59e4b5ee7e2f3895201c67842 2ef3c64057a54762b7841a00899181af8eddb9cb` confirms only `tests/cli/vscode-settings-registration.test.mjs` changed; tests are excluded from `package.json:66-98` (`files`) and affect no production runtime path.

## Positive Observations
- Minimal, readable diff adhering to KISS/YAGNI; concise inline comment explains the invariant (`tests/cli/vscode-settings-registration.test.mjs:11`).
- `after()` hook guarantees temp state cleanup even on test failure, and all 8 original test bodies and assertions remain intact.
- Correctly noted that `runtime.env: { CI: '' }` in lines 140 and 183 does not interfere with `context.stateRoot`, which is already resolved from `process.env` before `dispatchInvocation`.

## Unresolved Questions
- None blocking merge. Optional coordinator decision: whether to fold W1 (pass `stateHome` to `resolveInvocationContext` instead of mutating `process.env`) into this commit or leave as-is, and whether to track W2 (`tests/cli/publication.test.mjs:140` under `XDG_STATE_HOME`/`EVCRATE_STATE_HOME`) as a separate small follow-up.
