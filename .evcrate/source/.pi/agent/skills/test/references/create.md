# Create: meaningful tests for actual gaps

Read [common principles](test-principles.md) before analysis or authoring. This procedure implements `create [scope]`. An explicit creation request authorizes scoped tests/fixtures using the existing framework, not product fixes, CI changes, or unrelated test deletion.

## 1. Inventory behavior and coverage

Read the requested behavior/contract, actual SUT and collaborators, nearby tests, fixture helpers, runner configuration, and required gates. Apply the seven-question gate before writing. Map existing tests to each risk so new files do not merely duplicate coverage. If the existing suite already establishes the requested behavior and no meaningful gap remains, explain why no additional permanent test is needed and execute relevant verification within scope.

For each genuine gap, specify:

`contract/input → independently justified expected result/property → real target/boundary → plausible defect rejected → selected layer`.

Use requirement examples, independently derived small values, reviewed contract outputs, a justified reference model, or meaningful properties/relations as appropriate. Identify uncertain contract details before encoding them; do not calculate the expected answer by calling the same SUT or copying its algorithm merely for DRY. For totals, a contract-derived 1,000-cent subtotal with 10% discount independently yields 900 and distinguishes ignoring the discount; that case alone says nothing about all rounding boundaries.

## 2. Implement in the existing test framework

- Follow neighboring test organization, fixtures, naming, and setup/teardown conventions. Author only scoped test/fixture files. Do not install a new runner or testing subsystem.
- Exercise the real target behavior at the selected reliable layer. Use boundary doubles where appropriate without claiming real provider/DB behavior; use the actual integration boundary for risks such as transaction rollback and browser execution for focus/navigation/interaction risks.
- Add relevant normal, boundary, error, transition, and forbidden-effect cases based on the risk map—not an arbitrary case count. Keep fixtures valid for the intended path and independently meaningful so unrelated early failures cannot satisfy the assertion.
- Observe contract-specific results and complete asynchronous work. Check non-vacuity for collections/generated cases; choose independently expected records/exclusions rather than generic non-empty/truthy assertions. For properties/round trips/snapshots, document the oracle provenance and limits from common principles.
- Reuse setup without coupling the expected value to the algorithm under test. Keep state isolated and cleanup owned. Remove any temporary authoring scaffolds or focus markers created by this operation before completion.

Do not silently change a product export/private API to make a test possible. Use established public seams or report the design prerequisite and out-of-scope product work. A requested case that cannot execute remains an explicit gap, not a mocked-away completion claim.

## 3. Execute and assess the new evidence

Discover and run the existing project command with the narrow supported selector for the added cases, then the relevant surrounding/mandatory checks within the authorized safe environment. Confirm the test actually ran and exercised its intended target; retain counts/names and output. A meaningful red regression test can expose a product defect without authorizing its repair.

If authoring introduced a fixture, assertion, or syntax defect, correct it within scope against the independent contract and rerun, retaining the first-failure history. If the real product violates the contract, preserve the failing test/evidence and route product repair through the authorized fix workflow; do not alter the expected result to accommodate the defect. Missing credentials/boundaries are reported honestly.

Reason explicitly about the candidate wrong behavior each test rejects. Use a targeted mutation spot-check only if useful and separately authorized under common principles; no blanket mutation campaign is required. Assertions passing against the real implementation alone do not prove adequacy.

## 4. Deliver

Use the common report contract. Include actual added/changed files, gap-to-test mapping, independent expectation provenance, candidate defects, executed commands/results, remaining layer/coverage gaps, and any cleanup. Preserve project thresholds without adding a new percentage gate. Distinguish authored-but-blocked tests from executed passing tests; report product failures as failures, not incomplete product repairs hidden behind green assertions.
