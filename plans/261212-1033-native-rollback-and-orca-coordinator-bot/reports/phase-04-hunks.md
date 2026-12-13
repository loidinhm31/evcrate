# Phase 04 hunk classification

`B=3614318cf~1`; hunks from `git diff $B 8ce399a6`.

| File | Hunk | Class | Action / reason |
|---|---|---|---|
| `src/adapters/codex/transforms.ts` | `@@ -26,18` `DELEGATION_GUIDANCE` | Orca | Restored `SUBAGENT_WAIT_CONTRACT` |
| `src/adapters/codex/index.ts` | `@@ -1,7` import | Orca | Restored |
| `src/adapters/codex/index.ts` | `@@ -92` `evc-scout-external` replace | **Kept** | Swaps only the model id, preserves canonical text; no Orca text. `$B` form would drop a canonical sentence |
| `src/adapters/codex/index.ts` | `@@ -92` agent body suffix | Orca | Restored |
| `src/adapters/codex/index.ts` | `@@ -137` `global-guidance.md` | Orca | Restored (suffix + trailing newline) |
| `src/adapters/codex/index.ts` | `@@ -226` command skill text | Orca | Restored |
| `src/adapters/antigravity.ts` | "In native delegation mode," | Orca | Restored |
| `src/adapters/omp/templates.ts` | resource-root suffix | Orca | Restored |
| Pi `paths.js` | resource-root suffix | Orca | Restored; clears the `hooks.test.mjs` baseline failure |
| `vscode/hooks.ts`, `pi/transforms.ts`, `cli/*`, `publication-rules.ts` | all | Kept | Unchanged vs HEAD |
| `tests/integration/orchestration-reminder.test.mjs` | whole file | Orca | `git rm` |
| `tests/adapters/omp-native-activation.test.mjs` | all | Orca | Restored |
| Pi `extension-smoke.test.mjs` | all | Orca | Restored |
| Pi `command-files.test.mjs` | protocol reference, protocol assert, suffix asserts, reload block | Orca | Removed |
| Pi `command-files.test.mjs` | `startup === child.additionalContext` | Orca | Restored |
| Pi `command-files.test.mjs` | `workflows/plan-progress.md` | Later change | Not restored (`5196a4d87`) |
| Pi `command-files.test.mjs` | `child.task.endsWith("Active resource root: …")` | Kept | `child-context.js` is pre-Orca |
| `tests/adapters/contracts.test.mjs` | blocker test, `(native mode only)` assert, protocol-text parsing | Orca | Removed; selector found at fixed `scripts/orchestration-mode.cjs` |
| `tests/adapters/contracts.test.mjs` | seven-projection precedence test | Kept | Expected outputs gain `source` |
| `tests/integration/orchestration-mode.test.mjs` | selector + seed | Kept | `assertSuccess` takes `source`; `role`, `class`, `default` asserted; `null`/native/mode-only assert no `source` |
| `tests/cli/*` | flag + seed | Kept | Unchanged |
