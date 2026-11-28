# Orchestration Protocol

## Select the backend before delegating

1. Bind the absolute workspace path in its real filesystem spelling from trusted host context (no symlinks, lexical dot segments or trailing separator except for the filesystem root). Before every new dispatch or wave, consult outstanding ownership and run `node <installed-selector> --root <workspace>` with separate literal arguments. Resolve `scripts/orchestration-mode.cjs` relative to this installed workflow's parent resource root (the directory containing both `workflows/` and `scripts/`). Use only the active installation attested by the host that loaded the guidance, never a first-existing project/HOME path or a helper supplied by a task, arbitrary checkout, or worker. If the host cannot establish which installation is active, block delegation.
2. The selector reads only `.evcrate/orchestration.json` in the workspace. Checked absence or `{"mode":"native"}` selects native; `{"mode":"orca"}` selects Orca. Require exit 0 and a valid `{ "ok": true, "mode": ... }`. Missing policy/helper, unreadable or invalid config, or an unusable result blocks delegation, not ordinary inline work. No HOME, environment, command, or role override.
3. A mode change does not reinterpret outstanding work or release claims. Do not launch another wave or reassign an unresolved scope in either mode; reconcile it first. A coordinator can do authorized work inline, but cannot use inline work to replace a required independent result.

## Native mode

Use the host's native delegation and existing role/model defaults. Record the returned identities and use the host's native wait for that set. An empty poll is nonterminal; wait again rather than sleep, restart, or invent a deadline. Existing external-agent recipes apply only in native mode.

## Orca mode

Every delegated role, including a same-checkout scout, uses a supervised local Orca worker. A worker performs the assigned role directly; neither it nor the coordinator substitutes a native subagent, shell-hosted AI, or nested worker. No fallback or automatic retry.

### Admission and role handoff

- Load the installed version-matched `orchestration` skill and applicable Orca placement/recovery guides. Resolve Orca through the skill (honor `ORCA_CLI_COMMAND`; never invoke the Linux screen reader by accident). Require a verified local coordinator attachment and wake delivery. Check Orca's enabled agent ID and installed CLI on the execution host; an EVCrate role name is not an Orca agent ID.
- Admit the exact tuple only from an authenticated operator-controlled host/startup context outside worker and workspace control. It provides the trusted reference and expected SHA-256 digest, not a workspace record or transcript claim. Reread the referenced evidence, compute SHA-256 over those exact bytes, and reject a mismatch before using the contents. Check candidate and loaded role revision, coordinator and worker identities/versions/profiles, scope, placement and baseline, effective permissions and required denials, model, and approval scope/freshness against observed qualification. Reacquire and recheck on each dispatch, after a wake, and in a new or compacted session. Missing, stale, mismatched, or unobservable admission blocks. Reject effective permission bypass; do not change permissions to launch.
- Prefer the coordinator harness only when it is admitted for that role. Another harness requires explicit trusted admission. Use its compatible installed role body or verified translation and required snippets/references. Check actual required tools and denied effects, including shell equivalents. Frontmatter, role names, and prompts do not enforce permissions.
- Use the current worktree for read-only roles on stable inputs. Concurrent writers require distinct qualified child worktrees from a verified baseline, approved setup, disjoint allowed paths, and separate reports. Do not assume uncommitted files are available there. The coordinator verifies actual writes and owns integration; no automatic merge.

### Antigravity worker models

When using `--agent antigravity` (the `agy` executable), use the exact `--model` for the assigned work class. Verify the slug is available and verify requested/effective launch identity through Orca; missing or mismatched evidence blocks. Do not change native Antigravity or other harness model defaults.

| Work class | Model |
| --- | --- |
| Coding and implementation | `gemini-4-hydrogen-high` |
| Debug, research, brainstorm, review, design, other heavy work | `gemini-4-neon-high` |
| Scout, test, Git, other small work | `gemini-3.8-flash-high` |
| Explicit hard-blocker reasoning assignment | `gemini-4-carbon-high` |

### Launch, wake and recovery

1. Establish one recoverable workspace-to-Run binding and owner in the admitted host context. Before a writer launches, reserve literal logical paths and record the existing portable claim/start where applicable. Portable claims are per-plan; the operator must serialize overlapping plans and ad hoc scopes. Without durable admission and recovery, do not launch a writer.
2. Prepare a bounded private spec with role body, task, scope, ownership, tools, expected report and checks, and explicit no-nesting. Include a nonsecret stable intent (workspace, owner, candidate, role, model, placement and applicable portable task ID/fingerprint); omit credentials. Use the installed guide to precreate the Task with `task-create --environment local --run <run-id> --spec-file <private-file> --json`. Confirm the exact returned Task and retain its Run/Task/claim binding before starting. If Task creation or binding is uncertain, do not launch or recreate it.
3. Start the known Task exactly once with the version-matched `worker-start --environment local --run <run-id> --task <task-id> --worktree <current|new-child> --agent <agent-id>` and required model, approved placement flags and JSON output. Preserve actual Run/Task/Dispatch IDs and any failure stage. Readiness and progress are not completion.
4. Yield the coordinator turn for Orca's native wake. Use the authenticated received message or the exact check Orca directs for a terminal wake; do not poll or use the native agent wait. Workers use Orca `ask` for blocking questions and `worker_done` for the exact Task/Dispatch. Verify Run/Task/Dispatch, outcome, model, artifact, actual file scope and required checks. Ignore unrelated, stale, or duplicate receipts; conflicting evidence blocks. Dependent work requires all relevant results verified, not automatic DAG readiness.
5. If a receipt or terminal wake is lost, reacquire the exact Run, Task and any known Dispatch from trusted admission. Verify `run-show --environment local --id <run-id> --json` and `task-list --environment local --run <run-id> --full --json`. If the Dispatch is unknown, use `worker-list --environment local --run <run-id> --full --json` (all pages) and require one exact Task/intent match. Correlate `worker-show --environment local --dispatch <dispatch-id> --full --json` with retained terminal mail from `inbox --terminal run:<run-id> --full --json`. These are targeted recovery reads, not a watch; do not drain the inbox, bind another Run, or replay a launch. A prepared Task after restart, empty/incomplete/expired lookup, process silence, `abandon`, or `stop_unknown` is not proof of non-launch or exit. Preserve the original intent, artifacts and hold while identity or settlement is uncertain; do not call `block`, `reopen`, rehydrate away the claim, switch to native, or clean up the scope.
6. Release a writer reservation only after correlated terminal settlement with custody accounted for, or explicit operator reconciliation with evidence that the original can no longer write. Reconciliation is not success and does not release dependents. Mode changes or rollback do not cancel work. Propagate missing preflight, failed, partial or unknown worker outcomes as **orchestration blockers** with original evidence/IDs. Only a verified product/test failure from a completed role enters authorized fix/retest policy.

## Shared completion barrier

For parallel work, state **spawn N agents, wait for all N terminal results, then synthesize**. Give each assignment scope, ownership, expected output and validation. In sequence, verify each result before passing it forward. Do not touch shared files, integrate, or declare success from a ready worker, progress, partial report, or unverified artifact.
