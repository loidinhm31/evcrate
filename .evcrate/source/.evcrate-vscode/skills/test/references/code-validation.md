# Run: code validation

Read [common principles](test-principles.md) before selecting or executing checks. This procedure implements `run [scope]`; use its shared safety, quality, failure, and reporting rules rather than redefining them here.

## 1. Discover the project contract

- Resolve repository/package root and relevant local instructions. Read package/build scripts, test configuration, CI/release definitions, and test files covering the requested behavior. Inspect scripts before execution; a script named `test` can still deploy or mutate shared data.
- Identify the actual package manager/runtime and supported runner filters/arguments from those files or runner help when safe. Do not substitute a familiar runner or guess flags. Preserve the user's argument meaning and report the exact resolved invocation and working directory.
- Read changed behavior and its consumers/contracts as needed for the seven-question gate. Use the supplied scope/base or available change context; do not treat every dirty file as this request's change.

## 2. Select the smallest reliable evidence set

Create a short execution list with commands, behavior/risk, layer, prerequisites, artifact destination, and required/exploratory designation. Start with relevant existing tests. Widen for boundary changes, shared consumers, uncertain impact, or required project gates. Include type/build/static checks when project policy or the changed failure mode requires them; a successful build is not behavioral validation.

Use real integration evidence for rollback/constraints/serialization/provider boundaries. For browser behavior, follow [UI validation](ui-validation.md) with a bounded authorized URL/journey. For packaging/process changes, run the relevant built artifact/process smoke after authorized project preparation. Do not substitute source inspection, a mocked boundary, or generated-file presence for an actual surface claim.

No new permanent test is needed if existing coverage meaningfully covers the risks. If a gap requires authoring, report it and route to explicit `create` or scoped maintenance authority rather than editing tests during `run`.

## 3. Check prerequisites and execute

Confirm safe environment, dependencies, services, auth, fixtures, output paths, and ownership of ports/processes. Resolve available prerequisites by inspection; ask only for information or authority unavailable from project/context. If execution is unsafe or inaccessible, mark that check blocked and complete independently safe checks without presenting the result as full success.

Execute the selected project-owned commands with the requested scope/arguments. Await actual completion and collect exit code, failed check names, counts, duration, skipped cases, and useful sanitized output. Retain ordinary runner outputs in their declared locations. Do not enable snapshot-update flags or allow commands that rewrite source/tests/CI as part of validation; select an existing non-editing check mode or report the affected gate blocked.

Perform selected runtime observations and record what the real surface did. Keep focused execution distinguishable from any subsequent wider gate. Do not silently replace a mandatory gate with a faster subset.

## 4. Triage without repair

Read relevant failure output and implementation/test/fixture context enough to distinguish observed facts from hypotheses and identify likely ownership. Preserve the first failure and diagnostic retry history under common principles. Reproduce only when it adds diagnostic evidence within scope; do not rerun simply to make the failure disappear.

Return syntax/compile diagnostics as evidence; `run` does not fix them. For product repair, supply the existing `/evc:cmd-fix-x-test` workflow with command, failing behavior, expected contract, environment, useful artifacts, and required retest scope, subject to repair authorization. A likely fixture/oracle defect likewise needs explicit maintenance authority. Do not weaken a check to test a proposed explanation.

## 5. Report

Use the common evidence/status contract. State scoped results, mandatory gates still unmet, actual runtime observations, gaps needing test authoring, and remaining risks. Failed, skipped, blocked, not-selected, and retry-passed checks remain distinct. Missing surface evidence prevents a claim that the surface was validated.
