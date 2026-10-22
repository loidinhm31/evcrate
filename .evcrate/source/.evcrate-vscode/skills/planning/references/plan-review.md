# Independent plan challenge

Use the lifecycle in `../SKILL.md`. This is a pre-implementation plan review, not code review, final user validation or implementation authorization.

## Trigger decision

The selected planning route records review or skip, with evidence and rationale. Require review when the proposed change materially involves:
- Security/auth/permissions, trust boundaries, secrets or sensitive data.
- Data migration/deletion, irreversible effects or recovery/rollback assumptions.
- Concurrency, asynchronous ordering, shared-state/lifecycle transitions.
- Consequential cross-system compatibility, ownership, deployment or failure contracts.
- Material uncertainty that could make the design unsafe or unimplementable.

Mode and phase count alone do not determine review. Clear, localized, reversible and well-evidenced work without these triggers may skip it. Fast cannot bypass a real trigger; unresolved essential facts may block before review instead of producing a speculative ready plan.

## Assignment

Use one independent `evc-code-reviewer`, explicitly assigned **plan-only, read-only** review. Supply the canonical overview, every selected linked phase, relevant repository/spec evidence, known risks, exact report path and exclusions. The reviewer must not be the plan author.

Review the actual design: assumptions, contracts, ordering, ownership, acceptance, failure paths and rollback. Challenge plausible failures, not tone or imagined infrastructure. Permit zero findings; never require a flaw quota or hostile persona. Write only the assigned <=150-line report; no plan/task-state updates, builds, implementation, dependency installation or additional agents.

## Terminal report

- Status: complete or incomplete; exact files/line ranges inspected, exclusions and missing evidence.
- Each material finding: plan path:line; supporting repository/spec path:line or cited source; concrete failure scenario; impact/severity; confidence; smallest actionable correction.
- Unsupported suspicion is an open question, not an established defect.
- List checks performed versus not performed and unresolved questions. No invented scores, execution evidence or native-host qualification.

The coordinator waits for the actual terminal result and checks its artifact. Failed/interrupted/missing or incomplete required review is a blocker, not approval or a reason to silently replace the reviewer.

## Triage and bounded revision

Record each material finding as:
- **Accept:** planner incorporates the correction into every affected requirement, phase/task, dependency, ownership and check.
- **Reject:** record contradictory evidence and rationale.
- **Residual:** name impact, owner and explicit user risk disposition where appropriate; never use this to mark unresolved critical/high safety/correctness or essential evidence gaps ready.

One initial pass and at most **one targeted follow-up** on materially revised findings/risk surfaces. Follow-up is not a second whole-plan review by default. Persistent blockers or incomplete coverage at the limit remain blocked; escalate the missing decision/evidence, never approve by budget exhaustion or enter an automatic loop. A running worker is not subject to an invented wall-clock cutoff.

## Final gate

After triage and necessary revisions, the route applies actual final user validation policy. A review report does not answer an interview or authorize code. Material validation changes return to affected planning/review gates; a receipt for an earlier draft is not validation of the revised plan. Outer callers consume the same final-plan receipt rather than repeat the interview.

## Cost and evidence

Independent challenge can expose overlooked assumptions but adds context, calls and latency. One reviewer and bounded follow-up are conservative policy budgets, not measured optimal staffing. Do not promise improved speed, catch rate or correctness without comparable evaluation. A clean review is not proof that every failure is excluded.
