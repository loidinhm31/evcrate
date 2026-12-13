# Phase 04: Adapter Orca text, test split, selector `source`, docs

## Context links
- [plan](./plan.md) · design report §4.3, D4, D9
- `src/adapters/{codex/index.ts,codex/transforms.ts,antigravity.ts,omp/templates.ts}`, `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js`, `.evcrate/source/.claude/scripts/orchestration-mode.cjs`

## Overview
Priority P1 · DONE (2026-12-13T01:27:47+07:00). Remove Orca *workflow text* that the projection build does not regenerate. Keep the orchestration.json system (D4). Add the selector `source` field (D9). `B=3614318cf~1`.

Known baseline: Phase 04 must clear the one Pi `hooks.test.mjs` failure carried from Phase 01.

## Key insights (evidence, `git diff $B 8ce399a6`)
- No commit after `8ce399a6` touched `src/**`, `.evcrate/targets/**`, `tests/cli/**`, `tests/adapters/contracts.test.mjs`, `tests/adapters/omp-native-activation.test.mjs` or `tests/integration/**`. A per-hunk restore from `$B` is safe.

| File | Orca-range hunk | Action |
|---|---|---|
| `src/adapters/codex/transforms.ts`, `codex/index.ts` | `DELEGATION_GUIDANCE` replaces `SUBAGENT_WAIT_CONTRACT` (points at the Orca protocol) | Restore `SUBAGENT_WAIT_CONTRACT` and its uses. `index.ts` also has an `evc-scout-external` replace hunk and a `global-guidance.md` hunk: classify each one; keep it if it is not Orca text, and record it |
| `src/adapters/antigravity.ts` | "In native delegation mode," prefix | Restore baseline |
| `src/adapters/omp/templates.ts`, Pi `paths.js` | "Active installed EVCrate resource root" suffix (lets the protocol find the selector) | Restore baseline |
| `src/adapters/vscode/hooks.ts` | copies `scripts/orchestration-mode.cjs` into the vscode projection | **Keep** (selector publication) |
| `src/adapters/pi/transforms.ts` | narrowed `Task` regex | **Keep** (D5) |
| `src/cli/arguments.ts`, `dispatch.ts`, `orchestration-mode-seed.ts` | `--orchestration-mode` flag + seed | **Keep** |
| `src/distribution/publication-rules.ts` | merge `5c99808` Windows quoting | Do not touch |
| `tests/integration/orchestration-reminder.test.mjs` | hook reminder line | Delete (reminder removed in phase 03) |
| `tests/integration/orchestration-mode.test.mjs` | selector + seed behavior | **Keep**; update outputs for `source` |
| `tests/adapters/contracts.test.mjs` | test "installed runtime entrypoints resolve workspace and HOME precedence in all seven projections" finds the selector by parsing protocol text; test "take propagates delegation blockers…" asserts Orca command text | Precedence test: keep, but locate the selector at its fixed resource path (`<root>/scripts/orchestration-mode.cjs`, vscode/copilot `<root>/evcrate/scripts/…`, omp `evcrate/scripts`, pi `agent/evcrate/scripts`) and add `source` to the expected outputs. Delete the blocker test. Delete the L231 assert `External command strategy \(native mode only\)` (phase 03 removes that text). Replace L432–441 (primary-workflow resource-root regex, protocol `Resolve` regex, Pi `Run/Task/Dispatch` asserts) with `const selector = join(resourceRoot, 'scripts', 'orchestration-mode.cjs')` (`roots` at L424–428 already carry `evcrate`/`agent/evcrate`). Keep the L232 scout model assert |
| `tests/adapters/omp-native-activation.test.mjs` | resource-root suffix assertions | Restore baseline hunks |
| `tests/cli/arguments.test.mjs`, `tests/cli/publication.test.mjs` | flag parsing + seeding tests | **Keep** |
| Pi `extension-smoke.test.mjs` | resource-root suffix assertions | Restore baseline hunks |
| Pi `command-files.test.mjs` | mixed: protocol/suffix asserts plus the later `plan-progress.md` removal | Per hunk, **not** a blind `$B` restore: drop `/active installed orchestration protocol/`, the `Active installed EVCrate resource root` asserts, the `rmSync(workflows/orchestration-protocol.md)`/`WRONG_FOREIGN_PAYLOAD` block, and the `orchestration-protocol.md` list entry; restore `assert.equal(startup.message.content, child.additionalContext)`; keep `readReference(expanded.body, "AGENTS.md")` only (`workflows/plan-progress.md` was deleted in `5196a4d87`); keep `child.task.endsWith("Active resource root: " …)` (`child-context.js` is pre-Orca) |
| `.evcrate/orchestration.json`, `.evcrate/orchestration.example.json` | config | **Keep** |

## Task: remove-adapter-orca-text
1. Per hunk, restore `$B` for: `src/adapters/codex/transforms.ts`, `codex/index.ts` (Orca hunks only), `antigravity.ts`, `omp/templates.ts`, `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js`. Use `git diff $B 8ce399a6 -- <f> | git apply -R --3way`, or a partial patch for the mixed codex file.
2. Record every hunk classification (file, hunk header, Orca/kept, reason) in `reports/phase-04-hunks.md`.
3. Make sure `vscode/hooks.ts`, `pi/transforms.ts`, `cli/*`, `publication-rules.ts` and the seed are unchanged vs HEAD.
4. `npm run build` passes; no dangling `DELEGATION_GUIDANCE`.

## Task: add-selector-source-field
In `.evcrate/source/.claude/scripts/orchestration-mode.cjs`:
- `selectWorker` returns `{ worker, source }`, where `source` is `role` | `class` | `default`;
- `main` adds `result.source` only when `result.worker` is set and non-null;
- no schema, precedence, validation or error-code change.

Output example: `{"ok":true,"mode":"orca","worker":{"harness":"omp","model":"…"},"source":"role"}`.

## Task: split-orca-tests
1. `git rm tests/integration/orchestration-reminder.test.mjs`.
2. Restore the `$B` hunks in `omp-native-activation.test.mjs` and Pi `extension-smoke.test.mjs`; apply the per-hunk rule above to Pi `command-files.test.mjs`.
3. `contracts.test.mjs`:
   - delete the blocker test and the L231 `(native mode only)` assert;
   - replace L432–441 with the fixed selector path `join(resourceRoot, 'scripts', 'orchestration-mode.cjs')`;
   - expected outputs gain `source`.
4. `orchestration-mode.test.mjs`:
   - update expected worker outputs with `source`;
   - add cases: an explicit role → `role`; a class only → `class`; an unlisted role with a default → `default`; mode-only query → no `source`.
5. Add each classification to `reports/phase-04-hunks.md`.

## Task: update-docs-changelog
- `README.md`: keep the `--orchestration-mode` and orchestration.json docs. Reword them: workflows delegate natively; orchestration.json + selector configure the Orca coordinator bot (`bots/orca/coordinator/README.md`). Remove text that says workflows run the selector/protocol.
- `docs/system-architecture.md` Orca section (around L125–184): native workflows; the coordinator bot runs role-level Orca dispatch by orchestration.json; the selector prints `source`.
- `docs/project-roadmap.md`: Orca delegation backend in workflows superseded by the bot kit.
- `docs/project-changelog.md` `## Unreleased`: add a `### 2026-12-12 — refactor(orchestration): native workflows; Orca coordinator bot kit` entry covering:
  - workflows native again; merge-risk kept;
  - orchestration.json system kept for the bot;
  - selector `source` field (additive);
  - kit path;
  - no breaking CLI change.
- `docs/codebase-summary.md`: adjust the selector/seed descriptions if listed.

## Success criteria
- `git grep -n -E 'DELEGATION_GUIDANCE|Active installed EVCrate resource root|native delegation mode' -- src tests .evcrate/targets` → nothing.
- `npm run build`; `node --test tests/cli/arguments.test.mjs tests/cli/publication.test.mjs tests/adapters/contracts.test.mjs tests/adapters/omp-native-activation.test.mjs tests/integration/orchestration-mode.test.mjs` pass; `node --test .evcrate/targets/pi/tests/*.test.mjs` passes.
- `--orchestration-mode` stays an apply-only publish option with unchanged behavior: `tests/cli/arguments.test.mjs` and `tests/cli/publication.test.mjs` are unchanged and pass.
- `git diff HEAD -- src/cli src/adapters/vscode/hooks.ts src/adapters/pi/transforms.ts src/distribution/publication-rules.ts tests/distribution/publication-shell-quote.test.mjs .evcrate/orchestration.json .evcrate/orchestration.example.json` is empty.

## Risks
- Mixed codex hunk misclassified → hunk report plus `tests/adapters/contracts.test.mjs`.
- A consumer parses selector output strictly → field is additive; only repo tests do deepEqual (updated).
- Rollback: `git checkout HEAD -- src tests .evcrate/targets .evcrate/source/.claude/scripts README.md docs`.

```evcrate-tasks
[
  {
    "id": "remove-adapter-orca-text",
    "title": "Remove Orca workflow text from codex, antigravity, omp and Pi adapters",
    "blocked_by": ["reword-merge-risk-files"],
    "allowed_files": [
      "src/adapters/codex/index.ts",
      "src/adapters/codex/transforms.ts",
      "src/adapters/antigravity.ts",
      "src/adapters/omp/templates.ts",
      ".evcrate/targets/pi/files/agent/extensions/evcrate/paths.js",
      "plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/phase-04-hunks.md"
    ],
    "constraints": ["Do not modify src/cli, src/adapters/vscode/hooks.ts, src/adapters/pi/transforms.ts or src/distribution/publication-rules.ts.", "Keep and record any non-Orca hunk."],
    "acceptance": ["Codex uses SUBAGENT_WAIT_CONTRACT again; antigravity prefix, omp and Pi resource-root suffix gone; hunk report lists every classification."],
    "verification": ["npm run build exits 0.", "git grep -n -E 'DELEGATION_GUIDANCE|Active installed EVCrate resource root|native delegation mode' -- src .evcrate/targets returns nothing."]
  },
  {
    "id": "add-selector-source-field",
    "title": "Add additive source field to the orchestration-mode selector output",
    "blocked_by": ["remove-adapter-orca-text"],
    "allowed_files": [".evcrate/source/.claude/scripts/orchestration-mode.cjs"],
    "constraints": ["No change to config schema, precedence, validation, error codes or mode-only output."],
    "acceptance": ["Selector prints source role, class or default whenever it prints a worker."],
    "verification": ["node .evcrate/source/.claude/scripts/orchestration-mode.cjs --root \"$PWD\" --role evc-tester prints source role; --role evc-copywriter prints source default; --work-class coding prints source class."]
  },
  {
    "id": "split-orca-tests",
    "title": "Drop Orca-text test hunks, keep selector and seed tests, cover source field",
    "blocked_by": ["add-selector-source-field"],
    "allowed_files": [
      "tests/integration/orchestration-reminder.test.mjs",
      "tests/integration/orchestration-mode.test.mjs",
      "tests/adapters/contracts.test.mjs",
      "tests/adapters/omp-native-activation.test.mjs",
      ".evcrate/targets/pi/tests/command-files.test.mjs",
      ".evcrate/targets/pi/tests/extension-smoke.test.mjs",
      "plans/261212-1033-native-rollback-and-orca-coordinator-bot/reports/phase-04-hunks.md"
    ],
    "constraints": ["Do not touch tests/cli/*, tests/distribution/publication-shell-quote.test.mjs or the orchestration config files.", "Selector discovery in tests uses fixed resource paths, not protocol text."],
    "acceptance": ["Reminder test deleted; blocker test deleted; selector precedence and seed tests kept and passing; source cases added."],
    "verification": ["npm run build && node --test tests/cli/arguments.test.mjs tests/cli/publication.test.mjs tests/adapters/contracts.test.mjs tests/adapters/omp-native-activation.test.mjs tests/integration/orchestration-mode.test.mjs passes.", "node --test .evcrate/targets/pi/tests/*.test.mjs passes."]
  },
  {
    "id": "update-docs-changelog",
    "title": "Reword Orca docs for native workflows plus coordinator bot, add changelog entry",
    "blocked_by": ["split-orca-tests"],
    "allowed_files": ["README.md", "docs/system-architecture.md", "docs/project-roadmap.md", "docs/project-changelog.md", "docs/codebase-summary.md"],
    "constraints": ["Do not rewrite historical changelog entries.", "Keep the publish --orchestration-mode documentation."],
    "acceptance": ["README and architecture say workflows are native and orchestration.json configures the coordinator bot; changelog has the 2026-12-12 entry."],
    "verification": ["grep -n -i -E 'run the (installed )?(workspace )?selector before|orchestration protocol preflight' README.md docs/system-architecture.md returns nothing.", "grep -n 'orchestration-mode' README.md still finds the flag docs."]
  }
]
```

- [x] <!-- evcrate-task:remove-adapter-orca-text --> Remove adapter Orca text
- [x] <!-- evcrate-task:add-selector-source-field --> Selector `source` field
- [x] <!-- evcrate-task:split-orca-tests --> Split Orca tests
- [x] <!-- evcrate-task:update-docs-changelog --> Docs + changelog

## Next
Phase 05.
