# Audit: evidence-backed test quality

Read [common principles](test-principles.md) before inspection or execution. This procedure implements `audit [scope]`: findings first; edits require explicit scoped test-maintenance authorization. An audit request alone does not authorize rewriting tests, updating snapshots, disabling checks, mutation edits, or product repair.

## 1. Establish claims and candidates

Read requirements/contracts, the SUT, existing fixtures/doubles, assertions, test configuration, and relevant CI selection together. Apply the seven-question gate to the claimed behaviors and risks. Determine what runs, what is skipped/focused/excluded, and which boundaries are real versus doubled.

Search candidate patterns such as expected values calculated by the SUT, stub-return assertions, empty-collection predicates, conditional/unreachable assertions, unawaited work, broad exception catches, generic truthiness, structural snapshots, private-call coupling, focus/skip markers, duplicated fixtures, and unsafe setup. Search matches generate leads, never verdicts; read complete execution paths and framework semantics before classifying.

## 2. Investigate in context

For each candidate, record:

`location → claimed behavior → actual observation/oracle → plausible defect missed or false alarm → evidence → impact → recommended action`.

Use the common terminology precisely. A call assertion may be weak for argument correctness yet catch omitted calls. A real authorization path plus no-charge interaction can be a valid negative-side-effect contract. A snapshot can be a reviewed output oracle. A duplicated algorithm risks correlated bugs without automatically proving a tautology. Explain the exact defect mechanism instead of assigning labels from syntax or a mock-call ratio.

Check that relevant input cases actually occur, asynchronous work finishes, and assertions are reached. Evaluate property domains and discarded cases, baseline provenance, fixture validity, and whether an implementation change can break the test without changing its promised behavior. Separate suspected false negatives from false alarms by the intended contract.

## 3. Exercise only useful, authorized evidence

Run the relevant existing project checks in the approved environment when execution can confirm the hypothesis, following the run procedure's command discovery and evidence collection. Record the baseline and exact selection. Static reasoning can establish an explicit circular dependency; do not claim a defect was experimentally detected without actual execution. Mark unexercised runtime hypotheses unconfirmed.

Where uncertainty remains and an experiment is useful, use only a separately authorized mutation spot-check under common principles, including baseline, applicability, assertion outcome, and verified restoration. A surviving mutant is not automatically a weak/tautological test; distinguish equivalent or irrelevant changes, excluded checks, missing inputs, and actual oracle gaps. Compile/import failures do not establish behavioral sensitivity.

Do not turn audit into an obligatory mutation campaign or require a fixed number of agents. Prioritize evidence by user-visible risk and confidence, not search-match counts.

## 4. Apply only explicitly authorized maintenance

Without edit authority, stop at concrete findings and repair proposals. With explicit scoped test-repair authority, change only authorized tests/fixtures, preserve independent contract expectations, and execute focused then relevant required checks. Remove obsolete/incidental tests only when the approved maintenance scope covers removal, recording rationale and coverage impact. Disabling a required check needs separate explicit permission; an audit finding is not that permission.

If a finding exposes a real product defect, preserve its evidence and route product work through the existing authorized fix workflow. Do not repair product code under test-maintenance authority.

## 5. Report

Use the common report/status contract. List confirmed findings and unconfirmed hypotheses separately with locations, risk/severity, confidence, evidence, and actionable recommendations. Include legitimate patterns considered and why they are not defects when that resolves a requested concern. Name actual execution, existing skips/exclusions, remaining gaps, any authorized edits and retest results, and mutation/cleanup outcome when applicable. A clean audit means only that no substantiated issue was found within inspected scope—not that all behavior is correct.
