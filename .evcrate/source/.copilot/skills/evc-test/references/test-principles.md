# Common test principles

Required policy for every test operation and bounded worker. Apply alongside the selected operation's authority; these principles do not grant editing, environment, or mutation permission.

## Seven-question gate

Read the relevant implementation, requirements, and existing tests. Give concise decisions with evidence, not a private reasoning transcript:

1. Which behaviors have actually changed, or which behavior does this request target?
2. What might break, including boundaries, errors, state transitions, and negative effects?
3. Which existing tests already cover those risks?
4. What is the lowest-level, most reliable layer that can observe the real failure mode?
5. Do we need additional permanent tests, or is existing coverage plus focused verification sufficient?
6. What independently justifies the expected result or property?
7. What plausible incorrect implementation would a proposed test reject?

Record `behavior/risk → existing evidence → gap → layer → oracle → candidate defect → action → result`. Mark unknowns rather than manufacturing answers. A pure refactor with adequate existing coverage may need no additional permanent test. Add tests for meaningful gaps, plausible consumer-visible defects, uncertain boundaries, or explicitly requested coverage—not every edited line, copied resource, wiring change, or wording change.

Prefer the lowest **reliable** layer, not blindly the fastest:

| Failure mechanism | Suitable evidence |
| --- | --- |
| Pure business rule | Unit tests, independently justified properties, contract examples. |
| Persistence rollback, constraints, serialization, adapter boundary | Integration/contract checks exercising the relevant real boundary. Mocked-DB tests cannot establish real transaction rollback. |
| Focus, rendering, navigation, user interaction | Actual browser surface; component/unit checks support but do not replace it. |
| Deployment, packaged CLI/process behavior | Relevant built artifact and process-level smoke, within environment authority. |

Preserve supported behavior outside the requested change. Unknown impact widens relevant verification; it never silently removes a mandatory gate. A green suite is evidence, not proof that all existing behavior is correct.

## Oracle and defect reasoning

Name the system under test (SUT), the claimed behavior, actual observation, expectation provenance, and candidate wrong behavior. Exercise the real target; double only collaborators where the chosen boundary permits it. An oracle is whatever decides acceptability, not necessarily an `expect` call. Where exact answers are hard (the oracle problem), use independent examples, a justified model, properties, or metamorphic relations and state their limits.

Use these operational distinctions; terminology varies across practitioners. Classify the actual dependency and claim, not syntax alone:

| Risk | Meaning and consequence |
| --- | --- |
| Tautological test | Claimed correctness follows from setup or circular reasoning, not independent verification of the claimed production behavior. Identify the precise assertion and dependency. |
| Circular oracle / oracle coupling | Expected answer uses the same behavior or algorithm under examination. Calling `calculateTotal(cart)` for both actual and expected may show repeatability, not correct totals. |
| Duplicated production logic | Test repeats the algorithm and may repeat its bug. Risk of correlated mistakes, not automatically literal tautology; prefer simple independent contract cases or a separately justified model. |
| Mock self-verification / mock echo | Configure a double to return 900, assert 900, and never exercise the claimed real calculation. No calculation/provider behavior has been verified. |
| Vacuous pass | Property succeeds with no meaningful applicable cases or verification reached: empty collections, unreachable/conditional assertions, or discarded generated inputs. For a search fixture requiring a known match, `results.every(matches)` alone admits empty results; assert the independently expected match and required exclusions. |
| Missing effective verification | Work runs with no effective result oracle, unawaited work, or swallowed failures. Inspect completion and framework semantics; absence of an assertion function alone is not proof. |
| Weak oracle / under-assertion | Real behavior runs but observations admit relevant wrong outcomes. A generic truthiness or `was called` check can miss incorrect content/arguments without being circular. |
| Change-detector / implementation coupling | Incidental private calls, source spelling, structure, or wording break the test although the contract remains satisfied. Do not permanently pin incidental details. |

Mocks are not inherently invalid. Observing a boundary double can verify real production logic requested the right external effect, not that the actual provider works. Interaction, ordering, or call counts can themselves be contractual. Example: real authorization rejects an expired session **and** no charge is initiated; ensure the otherwise-valid setup would reach charging, so an unrelated early rejection cannot satisfy the test.

Reviewed output-contract snapshots can be legitimate. A structural snapshot does not prove interaction behavior, and automatic updates do not establish correctness. Characterization/golden-master baselines record observed behavior, not automatically intended behavior; review provenance and contract scope.

Property-based checks need independently justified properties and meaningful domains, including non-vacuity. Metamorphic checks need justified transformations/relations that reject plausible mistakes. Round-trip `decode(encode(x)) == x` is useful but can admit mutually wrong identity functions; use independent format examples when compatibility is the claim. Reuse fixtures/setup sensibly; DRY must not share away the algorithm or expected-value independence being tested.

A false negative misses a relevant defect; investigate omitted inputs, weak oracle, mocked-away behavior, or the wrong environment. A false positive/false alarm reports a defect when the intended contract holds; investigate obsolete expectations, fixture bugs, nondeterminism, or incidental coupling. Neither label should precede contract/context inspection.

## Failure integrity, selection, and thresholds

- Preserve first observed failure: exact sanitized command, environment, exit/result, failed check names, useful output, and artifacts. Investigate whether implementation, test, fixture, specification, runner, or environment explains it before proposing repair.
- Retrying is diagnostic, not erasure. Keep every relevant attempt and changed condition. A fail-then-pass remains failure/instability evidence; do not report an unqualified clean PASS. An authorized repair and fresh successful validation may establish a new disposition, with the original history retained.
- Never weaken assertions, swallow exceptions, change expected values, regenerate snapshots, raise retries/timeouts, or lower thresholds merely to obtain green. An authorized requirement change may justify expectation changes; explain the new contract and preserve unchanged behavior's coverage.
- Do not skip, quarantine, comment out, mark expected-failure, exclude from CI, leave focused `.only` markers, or reduce required checks without explicit user authorization. A justification alone is not permission. Keep existing skips visible; do not silently unskip them or count them as passed.
- Focused local invocation is legitimate scope selection, not automatically a forbidden skip. Record its boundary; it cannot replace a required broader gate or be described as full-suite success. Keep `skipped`, `blocked`, and `not selected` distinct.
- Delete obsolete/redundant/incidental tests only within explicitly authorized test-maintenance scope, recording reason and coverage impact. Never delete evidence to hide failure or re-pin obsolete implementation details.
- Honor project-owned thresholds and mandatory policy/release groups exactly. When no threshold exists, report measured coverage and behavioral gaps; invent no percentage pass gate. Coverage and mutation scores do not establish correctness.

## Safe execution, data, and evidence

Before running commands or interacting with a browser, establish the target environment, allowed origins/endpoints, accounts/data, permitted effects, artifact locations, and cleanup. Inspect setup/runner scripts for migrations, deletes, deploys, external messages, charges, or shared-resource effects. Validation-only repository authority is not blanket permission for those side effects. Prefer a known local/test environment and isolated synthetic fixtures. Production-data mutation requires specific authorization; stop the affected action if safety or authority is unknown.

Use existing project test authentication or an approved browser session through its supported secure mechanism. Never ask to paste passwords, cookies, bearer tokens, storage-state contents, or secrets into prompts/reports, and never put them in command arguments. Missing access/dependencies produce BLOCKED/PARTIAL evidence, not bypasses or fabricated execution. Do not install tools/dependencies or change security settings merely because a prerequisite is missing without applicable authority.

Capture minimal evidence. Avoid secret-bearing screens, headers, URLs, personal records, storage state, console/network dumps, and traces; sanitize/redact before sharing, and use approved restricted storage when raw diagnostic material is genuinely required. Report credential variable names or auth mechanism, never values. Record exact command structure/arguments with secret values redacted and the omission stated. Retain failure evidence securely rather than leaking it for reproducibility.

Isolate concurrent work by databases, ports, paths, accounts, sessions, and global state. Stop only owned processes; clean up only resources created by this operation. Do not reset, overwrite, or delete unrelated user work. Record cleanup outcome; unresolved altered state or unsafe leftover resources block completion of the affected operation.

## Optional mutation spot-checks

Mutation testing deliberately changes production behavior to test detection. It is not a blanket requirement, arbitrary score target, or product-repair authorization. Use only when it answers a real uncertainty and the user has authorized the experiment, affected temporary edits, environment, and effects. An analysis/run request alone does not grant source-edit permission.

1. Select a plausible relevant defect and applicable input/domain. Prefer an isolated disposable copy/worktree that preserves the relevant current state, including needed user changes; do not mutate the user's working files or use destructive reset/clean commands.
2. Establish and retain the unmodified baseline command/result. If baseline fails or is blocked, report that limitation; do not claim mutant detection from an already-red check.
3. Record exact temporary change, intended observable difference, selected tests, environment, and baseline identity. Inject one bounded defect and execute the relevant project check; unrelated checks should remain unaffected.
4. Record whether a relevant behavioral assertion detects it. Compile/import/setup failure is not equivalent to an assertion exposing the intended defect; a killed mutant does not establish overall adequacy.
5. For survival, record `applicability/equivalence → triggering inputs → selected tests and actual execution → oracle sensitivity → conclusion`. For oracle sensitivity, identify the assertion/observation that should distinguish the intended behavioral change; reaching the branch alone is insufficient. An equivalent mutant has no observable difference in the applicable domain. Survival is investigation evidence, not automatic tautology or missing-test proof. Keep unverified fields explicitly unknown instead of concluding from survival alone.
6. Restore every altered artifact even after failure/interruption using recorded original state; verify restoration and clean owned resources. Record restoration evidence (e.g. original/mutated/restored hashes or exact recorded-content comparison). Cleanup/restoration failure is BLOCKED completion, never a successful experiment. Keep evidence outside any disposed workspace as authorized.

## Evidence and status contract

Report each check and validation attempt separately when conditions overlap. Each attempt retains its original status. An unchanged fail-then-pass is unresolved instability, not clean PASS; a fresh validation after an authorized, documented repair may receive PASS for its declared scope while retaining the historical failure in the report.

| Status | Meaning |
| --- | --- |
| PASS | All required checks within that declared scope passed, with no unresolved required evidence gaps or instability. Never infer from a worker acknowledgement or exit code without its required result. |
| FAIL | At least one required check failed in this attempt. Keep the failed attempt visible even if another check is blocked or a later attempt passes. |
| BLOCKED | Required execution could not proceed, including missing prerequisites or unresolved restoration/safety gates. |
| PARTIAL | Only part of requested evidence was obtained. This is not global success; retain individual failures/blocks alongside it. |

A timeout/interrupted worker is incomplete evidence, not PASS. An optional exploratory failure remains visible and limits conclusions about its claim even if mandatory scoped checks passed. Summarize overall disposition without collapsing failures, blocks, and partial coverage into a misleading single green label. Untested surfaces remain untested; not-selected work is not a passing check. Do not label unavailable coverage as zero measured coverage.

Keep the final report concise (at most 150 lines); link sanitized detailed artifacts rather than discarding evidence:

1. **Request/authority:** operation, exact scope/arguments, environment/runtime, allowed changes/actions, and resolved auth mechanism without secrets.
2. **Risk map/selection:** seven-question decisions, required vs exploratory checks, relevant project gates/thresholds, existing coverage, gaps, and selection rationale.
3. **Execution:** check → exact sanitized command or browser steps → environment → exit/result/status → observed behavior; distinguish executed, failed, blocked, skipped, and not-selected surfaces. Include failed names, first failure, retries/conditions, timing and available measured coverage where relevant.
4. **Changes/artifacts:** actual test/fixture/CI edits and contract rationale if authorized; logs, screenshots/traces, mutation baseline/outcome/restoration, and cleanup outcome with safe evidence paths.
5. **Disposition:** conclusions bounded to observed evidence, unmet gates, remaining risks, and smallest out-of-authority repair handoff. Mark unexercised hypotheses unconfirmed. No full-suite, provider, browser, native-host, or runtime-parity claim from narrower evidence.
