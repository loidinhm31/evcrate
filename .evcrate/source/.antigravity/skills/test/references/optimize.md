# Optimize: measured suite and CI improvements

Read [common principles](test-principles.md) before measurements or edits. This procedure implements `optimize [scope]`: analysis first; test/CI changes require explicit scoped authority, and disabling required checks requires separate permission. No product fixes, new runner/provider, semantic-impact service, or impact-manifest subsystem is needed.

## 1. Establish equivalent scope and baseline

Read the requested cost/problem, project test commands/configuration, CI topology, required policy/release groups, fixtures, and existing timing/artifact data. Apply the seven-question gate to ensure the behavior/risk contract remains explicit. Preserve the project's actual performance targets when present; do not invent a deadline, cost target, coverage floor, mutation percentage, or numeric improvement requirement.

Record command/selector, executed check inventory, runtime/tool versions, machine/worker resources, environment/services, fixture/data size, concurrency, cache state, and relevant revision/configuration. Use existing per-test/setup/CI timing and resource reports where available. Execute safe project-owned baseline commands when needed; retain raw failures, retries, and skipped/blocked checks. Historical timing is useful but must be labeled with its conditions rather than passed off as a fresh equivalent baseline.

Collect enough comparable observations to separate an actual bottleneck from obvious noise using project practice and available evidence; do not hide flaky failures in a timing average or repeatedly run until a desirable result appears. If an environment or access block prevents measurement, report the missing baseline rather than claiming speedup.

## 2. Diagnose the observed bottleneck

Attribute measured cost to tests/groups, setup/teardown, dependency startup, repeated fixture work, compilation, I/O, resource contention, worker oversubscription, serial dependencies, retries, or nondeterministic waits. Inspect slow code/configuration paths supporting the attribution. Prioritize based on measured project cost and behavioral risk, not assumptions that more workers or fewer tests are always better.

Consider existing capabilities first: fixture lifecycle, reusable dependency setup, isolation-safe caching, deterministic readiness, and independently runnable groups. Reuse shared setup without erasing oracle independence. Check databases, ports, files, accounts, and global state before proposing concurrency. Do not bypass real boundary coverage by replacing required integrations with mocks.

Map each proposal to `measured bottleneck → change → affected behavior/checks → expected benefit → risks → verification`. Distinguish measured facts from estimated benefits. Unknown test impact widens verification; it is not evidence that a group is safe to omit.

## 3. Respect analysis versus editing authority

Without explicit edit authority, deliver the measurements and ranked concrete proposals, including the exact affected test/CI paths and verification commands; do not apply them. Every proposal must state its comparison plan now: before/after measurements with the same required-check inventory and equivalent environment, data, resources, and cache/concurrency conditions, with intentional changes identified. Do not postpone this evidence requirement until edit approval. This is a complete analysis outcome, not permission to silently optimize a slow required gate away.

With explicit scoped authority, apply only the approved test/fixture/CI change and keep the original behavior, mandatory groups, project thresholds, and failure visibility. Do not introduce broad retries/timeouts to mask instability. Removal of obsolete/redundant/incidental tests requires authorized maintenance scope and coverage-impact reasoning under common principles; reducing required checks or disabling tests still needs separate explicit permission.

## 4. Compare and verify an authorized change

Run before/after commands over equivalent scope and environment, explicitly matching selected check inventory, data, resources, concurrency/cache conditions or explaining controlled changes central to the optimization. Execute applicable correctness/mandatory gates, not merely a timing sample. Compare test selection and observations so an accidental omission cannot masquerade as speedup.

Report durations/resource/cost measures supported by available tooling, spread/noise when observed, and absolute/relative changes only when baselines are comparable. State changed conditions and limitations rather than claiming precise gains from incompatible runs. Timing improvements alone do not establish behavioral equivalence: include risk-to-evidence mapping and unchanged required coverage. Restore temporary measurement configuration and clean only owned resources; preserve authorized final edits and unrelated user work.

If a proposal increases failures, loses coverage, or causes unsafe shared-state effects, preserve that evidence. Correct/revert only this operation's own authorized edits without overwriting intervening user work; report unresolved conflicts or gates rather than declaring a successful optimization.

## 5. Report

Use the common evidence/status contract. Include baseline/bottleneck evidence, analysis-only proposals or actual authorized changes, equivalent before/after commands and measurements, required-check inventory/results, skipped/blocked checks, failure/retry history, cleanup outcome, and remaining uncertainty. Report a slow required gate as still required; a blocked comparison or reduced evidence is not a demonstrated optimization.

Include this explicit field even in an analysis-only proposal:

**Comparison plan:** required-check inventory; matched environment, data and resources; cache/concurrency conditions; intentional differences; before/after commands and measurements still unavailable. A next-step recommendation is not a completed optimization report; label the outstanding comparison evidence.
