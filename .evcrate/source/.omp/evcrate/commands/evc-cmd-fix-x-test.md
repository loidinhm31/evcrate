---
argument-hint: "[issues]"
description: "Run test suite and fix issues"
---


Analyze the skills catalog and activate the skills that are needed for the task during the process.

## Reported Issues:
<issues>$ARGUMENTS</issues>

## Workflow
Read `.omp/skills/test/references/test-principles.md` from the active installation before testing. This command requests repair of the reported issues; it does not authorize unrelated changes or weaker test gates. Tester invocations remain bounded validation workers, not product implementers.

Before each delegated step, run the active installed orchestration protocol's preflight and verify the selected backend's terminal evidence. Return orchestration blockers unchanged without debugger, retry, or dependent work. Only verified finish-and-fail check results enter the repair loop.

1. Delegate project compilation/typecheck diagnosis to `evc-tester` with operation `run`, reported scope, no source/test/CI edits, project gates, and evidence requirements. Have it report syntax/type errors, commands, and results; it must not repair them.
2. Delegate the relevant project tests to `evc-tester` under the same read-only authority. Preserve compilation blockers and first failures; checks that cannot run remain blocked, not passed.
3. If compilation or tests reveal issues, delegate root-cause investigation to `evc-debugger`; collect its terminal report before choosing repairs.
4. Delegate to `evc-planner` to plan scoped repairs using the diagnosis and test reports; collect its terminal plan.
5. Have the main agent implement that plan within the reported repair scope. Test changes must reflect a justified contract, not merely obtain a passing result; apply the shared principles.
6. Delegate retesting to `evc-tester` with the repaired scope, required regression gates, and read-only `run` authority; collect fresh evidence without erasing earlier failures.
7. Delegate to `evc-code-reviewer` and collect the review of the changes and requirements.
8. For remaining failures, return to diagnosis and the scoped repair pipeline. If prerequisites or authorization block repair, report that limit instead of weakening checks or claiming success.
9. Summarize actual changes, first failures and retests, per-check outcomes, remaining risks, and relevant next steps.

**OMP skill loading (runtime):** `omp --no-skills` disables skill discovery and loading. When that flag is active, do not claim automatic skill activation: read each required migrated `SKILL.md` directly with the read tool from `./.omp/skills/<skill-name>/SKILL.md`, falling back to `~/.omp/agent/skills/<skill-name>/SKILL.md`. If the native file is absent, consult `./.omp/evcrate/skill-map.json` or `~/.omp/agent/evcrate/skill-map.json`, then read the archived package under `./.omp/evcrate/skills/` (or the published `~/.omp/agent/evcrate/skills/` path), then follow the instructions. Without `--no-skills`, use OMP's normal skill discovery.
