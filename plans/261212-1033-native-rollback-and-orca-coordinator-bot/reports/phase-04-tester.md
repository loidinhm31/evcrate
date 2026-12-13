# Phase 04 verification (tester)

**Verdict: PASS** for the scoped checks 1-8. Coverage gaps in check 7 are minor and listed below; none is a failure.

## Request / authority
- Operation: `run`. Scope: Phase 04 (adapter Orca text removal, selector `source` field, test split, docs).
- Branch `feat/native-workflows-coordinator-bot`, worktree `~/WS/evcrate`. Node runner `node --test`.
- Procedure loaded: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`.
- Writes: `dist/` (build output), runner logs in scratchpad, this report. No source, test, doc, config or git-state edits. No distribute:build/check (Phase 05).
- Auth: none needed.

## Checks

| # | Command | Exit | Result |
|---|---|---|---|
| 1 | `npm run build` | 0 | Build completed. No errors. |
| 2 | `node --test tests/cli/arguments.test.mjs tests/cli/publication.test.mjs tests/adapters/contracts.test.mjs tests/adapters/omp-native-activation.test.mjs tests/integration/orchestration-mode.test.mjs` | 0 | tests 68, pass 68, fail 0, skipped 0, todo 0 |
| 3 | `node --test .evcrate/targets/pi/tests/*.test.mjs` | 0 | tests 58, pass 58, fail 0, skipped 0, todo 0 (12 files, includes `hooks.test.mjs`) |
| 4 | `git grep -n -E 'DELEGATION_GUIDANCE\|Active installed EVCrate resource root\|native delegation mode' -- src tests .evcrate/targets` | 1 (no match) | Empty output. |
| 5 | `git diff HEAD --stat -- src/cli src/adapters/vscode/hooks.ts src/adapters/pi/transforms.ts src/distribution/publication-rules.ts tests/distribution/publication-shell-quote.test.mjs tests/cli .evcrate/orchestration.json .evcrate/orchestration.example.json` | 0 | Empty output. Protected paths unchanged vs HEAD. |
| 6 | Selector `source` probes (see below) | 0 each | All as expected. |
| 7 | Test coverage review of `tests/integration/orchestration-mode.test.mjs` (no test added) | n/a | See coverage section. |
| 8a | `grep -n -i -E 'run the (installed )?(workspace )?selector before\|orchestration protocol preflight' README.md docs/system-architecture.md` | 1 (no match) | Empty output. |
| 8b | `grep -n 'orchestration-mode' README.md` | 0 | 4 hits (L117 selector ref, L124-125 `--orchestration-mode` publish examples, L165 selector call). Flag docs present. |

Check 1 log: `build exit=0`, no failures.

### Check 6 selector probes (`node .evcrate/source/.claude/scripts/orchestration-mode.cjs --root ~/WS/evcrate ...`)
- `--role evc-tester` → `{"ok":true,"mode":"orca","worker":{"harness":"claude","model":"claude-haiku-5-5"},"source":"role"}` (exit 0). Expected `role`. ✔
- `--role evc-copywriter` → `{"ok":true,"mode":"orca","worker":{"harness":"antigravity"},"source":"default"}` (exit 0). Expected `default`. ✔
- `--work-class coding` → `{"ok":true,"mode":"orca","worker":{"harness":"antigravity","model":"gemini-4-hydrogen-high"},"source":"class"}` (exit 0). Expected `class`. ✔
- no options → `{"ok":true,"mode":"orca"}` (exit 0). No `source`, no `worker`. ✔

Extra probe in scratch workspace (role/class present in config, `--role evc-scout --work-class coding`): `source: role`. Role outranks class, as intended.

Code check: `selectWorker` returns `{worker, source}`; `main` sets `result.source` only `if (worker)`. Null route → no `source`.

## Check 7: selector edge/error coverage (existing tests only)

Covered by `tests/integration/orchestration-mode.test.mjs` (15 tests):
- Happy path: role, class, default, native, orca; `source` asserted positionally via `assertSuccess` (deepEqual, so an extra or missing `source` key fails). Lines ~204-236, ~237-256, ~285-320, ~321-356.
- Fallbacks: role → class → default order; unlisted role with default → `default`; class-only; HOME fallback for role and class (whole-file precedence); workspace-only `{"mode":"orca"}` → null route, no `source` (L228, L231, L247, L316, L330).
- Invalid config: malformed worker schemas, unsafe model strings, bounds (role/model/identifier), duplicate keys, bad UTF-8, symlinks, file churn, unreadable root/config as unprivileged user. All assert failure code and no route leak.
- Invalid args: unknown flags, duplicates, bad role pattern, bad work-class, arg order, root forms.
- Null route: asserted as `worker: null` with no `source` key (deepEqual). ✔

Gaps (not covered by any test):
1. Prototype-like names (`constructor`, `__proto__`, `toString`) in role/class lookup. The selector uses `Object.hasOwn`, but unreachable from CLI: `ROLE_PATTERN` requires `evc-` prefix and `WORK_CLASSES` is a fixed list, and config classes are validated against that list (L332). Theoretical only. Not a blocker.
2. Explicit `workers.default: null` in orca mode is rejected by config validation (L362), so the null-route path arises only from missing `default`. Covered, but by absence, not a direct test of a null default route with role set. Low risk.
3. No test that `source` is absent on failure output. `assertFailure` checks the error shape only. Low risk; failure output has no `worker` either.

Probe results (scratch workspace, not in tests): unknown role names such as `evc-tester` with no config entry → `default`. Non-`evc-` role or unknown class → `ROOT_INVALID` by design. Role-before-`--root` arg order → `ROOT_INVALID`. Repeated `--role` → `ROOT_INVALID`.

No uncovered case affects the `source` contract. No test was added (per instructions).

## Artifacts
- Logs (scratchpad): `/tmp/claude-1000/s/595152474085/scratchpad/c1-build.log`, `c2.log`, `c3.log`, `c4.txt`, `c5.txt`, `c8a.txt`, `c8b.txt`.
- Generated `dist/` from `npm run build` (expected build output).
- Scratch workspace used for probes: `/tmp/claude-1000/s/595152474085/scratchpad/ws/`. Not part of the repo.

## Cleanup
No repo files changed by this run beyond `dist/` and this report. Scratch files left in the scratchpad.

## Remaining risks
- Check 3 includes `hooks.test.mjs`, which the phase noted as a baseline failure cleared by the Pi paths fix. It passes now (58/58). Single run only, no retry. No flakiness evidence either way.
- Phase 05 (`distribute:build`/`distribute:check`) not run. Stale generated per-target manifests are expected until then.
- Test runs are single-attempt. No retries were needed.

## Unresolved questions
- None blocking. Confirm whether the coordinator wants the gaps 1-3 above recorded as follow-up test work (no action taken).
