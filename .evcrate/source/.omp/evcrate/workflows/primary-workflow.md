# Primary Workflow

**IMPORTANT:** Analyze the skills catalog and activate the skills that are needed for the task during the process.
**IMPORTANT**: Ensure token efficiency while maintaining high quality.

**Subagent gate:** Every delegated step is blocking. Wait for the delegated agent's terminal response, verify the requested report/artifact, and only then proceed. For parallel steps, wait for all agents and require one result per agent; interrupted or partial work does not satisfy the gate. A no-completion poll is non-terminal: repeat the native wait on the same agent set.

#### 1. Code Implementation
- Before you start, delegate to `evc-planner` agent to create an implementation plan with TODO tasks in `./plans` directory, then wait for and verify its terminal report.
- During planning, follow the `planning` skill's authoritative lifecycle and evidence-sufficiency policy: research material external gaps only, with at most two independent researchers and bounded reports; verify every requested terminal result before planner synthesis.
- Write clean, readable, and maintainable code
- Follow established architectural patterns
- Implement features according to specifications
- Handle edge cases and error scenarios
- **DO NOT** create new enhanced files, update to the existing files directly.
- **[IMPORTANT]** After creating or modifying code file, run compile command/script to check for any compile errors.

#### 2. Testing
- Before selecting or executing checks, read `.omp/skills/test/references/test-principles.md` from the active installed skill location. This is the shared authority for test quality, failure integrity, safety, thresholds, and evidence; missing required policy blocks testing.
- Use the `test` skill for operation selection and scoped orchestration. Delegate bounded execution to `evc-tester` with operation, exact scope/arguments, allowed edits, project gates, environment limits, and evidence requirements; the worker reads the common policy and operation procedure directly without redispatching the orchestrator.
- Match meaningful behavior risks to existing coverage and the lowest reliable layer. Authorized implementation/fix scope includes justified regression-test authoring; standalone validation does not. Add permanent tests only for meaningful gaps within that scope. Use project thresholds; do not invent a coverage percentage.
- Use legitimate boundary doubles where appropriate; never fabricate success, mock away the behavior being claimed, or accept circular/self-verifying assertions. Apply the common test-design gate rather than blanket-banning mocks.
- Wait for each delegated terminal report and verify the evidence before interpreting the gate. Preserve per-check failures, retries, skips, blockers, and untested surfaces; focused success is not full-suite success.
- Validation-only `run`/`ui` requests do not authorize source/test/CI edits or product repair. Report failures and hand off repair through the existing debug/fix workflow only when authorized; audit/optimization findings do not grant repair authority.
- In authorized implementation/fix work, diagnose failures, implement scoped repairs, then collect fresh tester evidence before claiming the required gates pass. Do not suppress failures or weaken required checks. If blocked, report the unresolved gate rather than claim completion or broaden authority.

#### 3. Code Quality
- After finishing implementation, delegate to `evc-code-reviewer` agent and wait for its complete review before deciding whether work is acceptable.
- Follow coding standards and conventions
- Write self-documenting code
- Add meaningful comments for complex logic
- Optimize for performance and maintainability

#### 4. Integration
- Always follow the plan given by `evc-planner` agent
- Ensure seamless integration with existing code
- Follow API contracts precisely
- Maintain backward compatibility
- Document breaking changes
- Delegate to `evc-docs-manager` agent to update docs in `./docs` directory if needed, then wait for and verify its report.

#### 5. Debugging
- When a user reports bugs or issues on the server or a CI/CD pipeline, delegate to `evc-debugger` agent and wait for its root-cause report.
- Read and verify the complete `evc-debugger` report before implementing the fix.
- Delegate to `evc-tester` agent and wait for its complete validation report.
- Failed validation is evidence, not repair permission. For an authorized bug fix, diagnose remaining failures, implement scoped repairs, then collect fresh `evc-tester` evidence before claiming success. For validation-only requests, return findings and the repair handoff without changing source, tests, or CI; retain blockers and partial results honestly under the shared testing policy.

**OMP skill loading (runtime):** `omp --no-skills` disables skill discovery and loading. When that flag is active, do not claim automatic skill activation: read each required migrated `SKILL.md` directly with the read tool from `./.omp/skills/<skill-name>/SKILL.md`, falling back to `~/.omp/agent/skills/<skill-name>/SKILL.md`. If the native file is absent, consult `./.omp/evcrate/skill-map.json` or `~/.omp/agent/evcrate/skill-map.json`, then read the archived package under `./.omp/evcrate/skills/` (or the published `~/.omp/agent/evcrate/skills/` path), then follow the instructions. Without `--no-skills`, use OMP's normal skill discovery.
