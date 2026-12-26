# Phase 1: Host behaviour check

## Context Links
- [Plan](plan.md)
- `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md` steps 6–8
- `orca orchestration worker-start --help`, `orca agent launch --help`, `orca agent models`

## Overview
Priority P2 · completed · Observe how the installed Orca host treats `--effort` before the receipt rules are written.

## Key Insights
- Observed already: Claude Haiku without effort runs at `medium`; only `startOptions.runtime.effort` shows it (`effective.effort` is `null`).
- Antigravity and OMP receipts showed no runtime effort.
- `orca agent models` returned errors for `omp` (`model_catalog_unavailable`) and `copilot`.
- `orchestration send` has no `--effort`; whether a follow-up Dispatch keeps it is unknown.

## Requirements
Run each case on native Windows with a trivial read-only spec. Pass `--environment local` on every `worker-start`, `worker-show`, `agent models`, `agent launch` and `terminal` command, so `ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE` cannot redirect it. Record command, exit code, and requested, effective and runtime values from `worker-show --full`.

| Case | Launch | Question |
|---|---|---|
| S1 | claude, `claude-haiku-5-5`, `--effort high`, then `low` | All three values equal? |
| S2 | claude, `claude-haiku-5-5`, no effort | Baseline runtime value |
| S3 | antigravity, `gemini-4-neon`, `--effort high` | Requested and effective equal? |
| S4 | antigravity, `gemini-4-neon-high`, no effort | Split, or suffix kept? |
| S5 | omp, `openai-codex/gpt-6-luna`, `--effort xhigh` | Accepted and reflected? |
| S6 | mail to the finished S1 worker | Does the follow-up Dispatch report the same model and effort? |
| S7 | a model/effort pair the host does not list | Refused, or silently changed? |
| S8 | `agent launch --surface terminal --effort high`, then `worker-start --terminal` | What do the launch receipt, the screen and `worker-show` show? |

The report also records:
- the exact JSON paths of the three effort values (seen so far: `result.worker.startOptions.launch.requested.effort`, `…launch.effective.effort`, `…startOptions.runtime.effort`);
- per harness, whether `runtime.effort` exists at all, and whether it is there right after launch or only later.

## Architecture
No code. Output is one report that phase 3 reads.

## Related Code Files
- Create: `plans/261226-0837-orca-worker-effort/reports/host-behaviour-report.md`

## Implementation Steps
1. Get owner approval for live workers (quota). Executor: Coordinator or owner session; a project bot may not start workers.
2. Run S1–S8, stop and release each worker, close any terminal started.
3. Write the report and state which branch phase 3 takes for suffixes, OMP, follow-ups and terminal workers.

## Todo List
```evcrate-tasks
[
  {
    "id": "check-host-effort-behaviour",
    "title": "Record how the installed Orca host applies and reports effort",
    "blocked_by": [],
    "allowed_files": ["plans/261226-0837-orca-worker-effort/reports/host-behaviour-report.md"],
    "constraints": ["Owner approval before any live worker", "Read-only worker specs; no product or config edits", "Every Orca command that launches or reads passes --environment local", "Not executed by a project bot, which may not start workers"],
    "acceptance": ["Cases S1 to S8 each have a command, exit code and observed values, or a stated reason why not run", "The report gives the JSON paths of requested, effective and runtime effort and which harnesses report runtime effort and when", "The report states the phase 3 branch for suffix handling, OMP, follow-up Dispatches and terminal workers"],
    "verification": ["orca orchestration worker-show --dispatch <id> --environment local --json --full for every launched Dispatch", "orca orchestration worker-list --environment local --json shows no unreleased worker from this check"]
  }
]
```

- [x] <!-- evcrate-task:check-host-effort-behaviour --> Check host effort behaviour

## Success Criteria
Phase 3 needs no guess about host behaviour.

## Completion Evidence
- Report: [host-behaviour-report.md](reports/host-behaviour-report.md).
- S1–S7 have recorded commands, exits and receipt values. S8 is documented as \`requested, not confirmed\` because the startup permissions menu prevented an admitted worker, which is allowed by the acceptance criteria.
- Receipt JSON paths and Phase 03 implications are recorded for explicit effort, suffixes, no configured effort, follow-ups, terminal workers and catalog refusal.
- Owner approved the live probes and later local closeout. Phase 02 is complete; Phases 03–05 remain pending.

## Risk Assessment
- Host silently changes an effort: the receipt rule stops it; record the case.
- Harness not signed in: mark the case not run; that harness stays unverified in docs.

## Security Considerations
Keep prompts and reports free of secrets and personal data.

## Next Steps
Phase 3.
