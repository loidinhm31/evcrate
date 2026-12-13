# Red-team follow-up review: native rollback + Orca coordinator bot kit

Status: **complete** (plan-only, read-only). Findings: 0 critical, 2 high, 3 medium, 3 low.

## Scope inspected
- Plan: `plan.md` 1–69; `phase-01` 1–70; `phase-02` 1–216; `phase-03` 1–218; `phase-04` 1–141; `phase-05` 1–94; `phase-06` 1–111; design `brainstorm-261212-1024-orca-rollback-and-coordinator-bot-kit.md` (rev 2) 1–154; `research/researcher-02-orca-bot-authoring.md` 1–75; `reports/red-team-review.md` 1–89.
- Evidence: `git diff 3614318cf~1 8ce399a6 -- src tests .evcrate/targets` (20 files); `orchestration-mode.cjs` 1–321; `orchestration-mode.test.mjs` 1–743; `contracts.test.mjs` 1–644; `.evcrate/orchestration*.json`; `evc-scout-external.md` + `.toml` diff; Pi `command-files.test.mjs` at `3614318cf~1` and `HEAD`; `child-context.js`; `README.md` 105–210; `docs/system-architecture.md` 120–195; `git status --short`; `git diff -- .gitignore`; `git ls-files`/`git grep` over `.evcrate/source`; `find` HOME selector copies; `ls ~/.claude/agents/`; `orca bot memory --help`.

## Verified OK
- D4/D7/D10 consistency: config, selector, `vscode/hooks.ts`, `publish --orchestration-mode` + seed, and CLI tests stay intact; install is strictly add/replace-only (no delete/rewrite of `memory/` or `MEMORY.md`, `AGENTS.md`/`CLAUDE.md`/`bot.json` untouched); all 17 canonical agents exist under `~/.claude/agents/`.
- Selector `source` safety: only `orchestration-mode.test.mjs` and `contracts.test.mjs` run `deepEqual` on selector output (both in Phase 04 `split-orca-tests`); omitting `source` when `worker` is absent or `null` preserves mode-only, `native`, and null-worker contracts. No missed callers in `src/`, `tests/`, or `.evcrate/targets/`.
- Phase 04 other hunks: `codex/index.ts` mixed hunks (`evc-scout-external` narrower regex is non-Orca; `DELEGATION_GUIDANCE` hunks restore cleanly), `codex/transforms.ts`, `antigravity.ts`, `omp/templates.ts`, Pi `paths.js`, `omp-native-activation.test.mjs`, Pi `extension-smoke.test.mjs`, and `orchestration-reminder.test.mjs` all classified soundly.
- Task contracts: 20/20 tasks form an unbroken linear `blocked_by` chain; `allowed_files` covers `orchestration-mode.cjs` and every report file. HOME `find` check matches between Phase 01 and Phase 05 (6 HOME copies on this host).

## Findings

### F1 — HIGH: Phase 05 `orchestration-mode` grep gate fails deterministically (and projection copy count is 7, not 8)
- Evidence: `phase-01:33`, `phase-05:19-20`. `git ls-files .evcrate/source | grep orchestration-mode.cjs` lists 8 files because it includes canonical `.evcrate/source/.claude/scripts/orchestration-mode.cjs` (projections `:!.evcrate/source/.claude` have **7** copies). Inside `orchestration-mode.cjs` (321 lines), the string `orchestration-mode` never appears (`git grep -l` returns 0 of 8 `.cjs` files); `git grep -l orchestration-mode -- .evcrate/source` instead matches 4 generated inventory files (`.copilot/evcrate/migration-inventory.json`, `.evcrate-vscode/evcrate/hook-inventory.json`, `.omp/evcrate/inventory.json`, `.pi/agent/evcrate/inventory.json`).
- Failure: After a clean rollback and rebuild, `phase-05:20` returns the 4 `*inventory.json` files and 0 `.cjs` files, failing "exactly the 8 selector copies".
- Impact: Phase 05 gate blocks on a clean build or forces an ad-hoc waiver.
- Confidence: high.
- Correction: In `phase-01:33`, exclude canonical (`:!.evcrate/source/.claude` → 7 copies; allowed list = 40 + 7). In `phase-05:19`, expect 7 projected copies. In `phase-05:20`, check selector presence with `git ls-files` and grep `git grep -l orchestration-mode -- .evcrate/source ':!*inventory.json'` → nothing.

### F2 — HIGH: Restoring `$B` hunks in Pi `command-files.test.mjs` re-introduces deleted `workflows/plan-progress.md`
- Evidence: `phase-04:27,46`; `git diff 3614318cf~1 8ce399a6 -- .evcrate/targets/pi/tests/command-files.test.mjs` (hunks L183–188, L222–226). Baseline `$B` asserted `readReference(expanded.body, "workflows/plan-progress.md")`, but `plan-progress.md` was deleted earlier in `5196a4d87` and is absent from `.evcrate/source/.claude/workflows/` and `evc-cmd-code.md` at `$B` and `HEAD`. Also L257 (`child.task.endsWith("Active resource root: " + resourceRoot)`) comes from kept `child-context.js`, not `paths.js`.
- Failure: Blindly restoring `$B` hunks makes `node --test .evcrate/targets/pi/tests/*.test.mjs` fail with `Missing resource reference: workflows/plan-progress.md`.
- Impact: Phase 04 (`:121`) and Phase 05 (`:17`) Pi verification gates fail.
- Confidence: high.
- Correction: In `phase-04:27,46`, specify keeping the removal of `"workflows/plan-progress.md"` (`readReference(expanded.body, "AGENTS.md")` only) while dropping the Orca assertions (`/active installed orchestration protocol/`, `Active installed EVCrate resource root`, `rmSync(workflows/orchestration-protocol.md)`) and restoring `assert.equal(startup.message.content, child.additionalContext)`.

### F3 — MEDIUM: Phase 02 Step 4 ("missing route → stop") contradicts D2/D4 when `workers.default` is omitted or `mode` is `native`
- Evidence: `phase-02:67-70` vs `phase-02:17,43`, `plan.md:35`, `orchestration-mode.cjs:275-280,309-311`. Querying `--role <unlisted>` when `workers.default` is absent (including seeded `{"mode":"orca"}` from `publish --apply --orchestration-mode orca`) returns `{"ok":true,"mode":"orca","worker":null}` without `source`; `mode:"native"` returns `{"ok":true,"mode":"native"}` without `worker`/`source`.
- Failure: Under `phase-02:68` (`ok:false, or a missing route → stop and report`), the bot aborts on `worker: null` (or `mode:"native"`) instead of running unlisted roles as native subagents (D2) or working natively (D4).
- Impact: Breaks role-level dispatch for any config without `workers.default`.
- Confidence: high.
- Correction: Branch Step 4 explicitly: `ok:false` → stop/report; `mode:"native"` → native subagents + inform owner; `mode:"orca"` & `source:"role"` → Orca worker; `mode:"orca"` & `source !== "role"` (`class`/`default`/`worker:null`) → native subagent (fail closed on `worker:null` only for an explicit role-less worker request).

### F4 — MEDIUM: Phase 06 negative-route smoke check ("unknown harness") returns `ok:true`, not `ok:false`
- Evidence: `phase-06:47`; `orchestration-mode.cjs:15,267-273` (`HARNESS_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u` — syntax check only, no harness allowlist). Also "in a scratch copy of the workspace config" clashes with restoring `.evcrate/orchestration.json` and checking `git diff --quiet -- .evcrate/orchestration.json`.
- Failure: Setting a role to an unknown lowercase harness (e.g. `"foobar"`) exits 0 with `ok:true`, so the expected selector `ok:false` block never triggers.
- Impact: Smoke step 4 fails or tests Orca CLI rejection rather than selector fail-closed behavior.
- Confidence: high.
- Correction: Temporarily put a schema-invalid route in `.evcrate/orchestration.json` (e.g. `"harness":"INVALID_HARNESS"` or omit `"harness"`), verify selector `ok:false` (`CONFIG_INVALID`) blocks launch, then restore and check `git diff --quiet -- .evcrate/orchestration.json`.

### F5 — MEDIUM: `contracts.test.mjs` rewrite misses Orca-text assertions at L231 and L432–441
- Evidence: `phase-04:24,47-50`; `tests/adapters/contracts.test.mjs:231` (`External command strategy \(native mode only\)`) and `:432-441` (`primary-workflow.md` resource-root regex, `orchestration-protocol.md` `Resolve` regex and Pi `Run/Task/Dispatch`). Phase 03 removes `(native mode only)` from `evc-scout-external.md` and restores both workflows.
- Failure: Following `split-orca-tests` (`:47-50`) leaves L231, L435, and L439 intact; all three fail against rolled-back canonical files.
- Impact: `contracts.test.mjs` fails in Phase 04 verification (`:121`).
- Confidence: high.
- Correction: In `phase-04:24,47-50`, explicitly delete L231 and replace L432–441 with `const selector = join(resourceRoot, 'scripts', 'orchestration-mode.cjs')` (`roots` at L424–428 already includes `/evcrate` and `/agent/evcrate`).

### F6 — LOW: Phase 01 omits modified `.gitignore` that Phase 06 depends on
- Evidence: `git status --short` shows `M .gitignore` (removing `plans/**/*` ignore lines); `phase-01:10,20-21,52`; `phase-06:100` ("`plans/` is not gitignored").
- Failure: Leaving `.gitignore` uncommitted fails Phase 01's clean-tree check (`:52`); reverting it blocks Phase 06's `plans/` commit (`:103-106`).
- Impact: Phase 01 verification or Phase 06 commit stalls.
- Confidence: high.
- Correction: Include `.gitignore` in Phase 01's grouped pending list (`:10,20-21`) for explicit owner approval.

### F7 — LOW: Phase 06 required ask/reply smoke check has no planned trigger in the throwaway task
- Evidence: `phase-06:35,41` ("one-line docs change plus a trivial test" yet "at least one worker asks via `orca orchestration ask`").
- Failure: An unambiguous one-line task finishes with zero worker questions, leaving the required check unexercised.
- Impact: Non-deterministic smoke gate requiring ad-hoc intervention.
- Confidence: medium-high.
- Correction: Bake one explicit open choice into the throwaway plan (e.g. two heading options, "ask coordinator before choosing") so a worker deterministically triggers `orca orchestration ask`.

### F8 — LOW: `memory-seed.md` bullet 5 contradicts its own "no protocol wording" acceptance criterion
- Evidence: `phase-02:55,60,177` (`:55,177` ban "selector or protocol wording"; `:60` says "cite the EVCrate orchestration protocol").
- Failure: Literal compliance with `:177` forces dropping `:60`'s supersede note, or vice versa.
- Impact: Minor authoring/verification ambiguity.
- Confidence: high.
- Correction: Reword `:60` to "supersedes older workflow-delegation notes in `memory/`" (or allow the supersede pointer in `:55,177`).

## Unresolved questions
- For `phase-06:54`, if Orca's turn-end memory updates an existing `memory/<topic>.md` during the smoke run itself, should the `diff -r` unchanged-files check run right after `install-kit` (as in `phase-06:72`) rather than after `smoke-test`?
- Does the owner also want a smoke sub-check for an unknown-but-syntactically-valid harness (testing Orca CLI failure/receipt gate) in addition to the selector `CONFIG_INVALID` check in F4?
