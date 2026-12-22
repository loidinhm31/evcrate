# Reply and handoff

## Reply contract

Project bot finishes a handoff with `orca orchestration reply --id <handoff-msg-id> --body-file <report>` (never `--type status`, never `worker_done`). Report sections in order:

1. `Status: done | blocked | needs-decision`
2. `Worktree: <wt-path>` · `Branch: <wt-branch>` · `Base: <base-sha>` · `Head: <sha>`
3. `Changed files` (from `git diff --name-only <base-sha>`)
4. `Verification` (command, exit code, one-line result each; fresh)
5. `Candidate Memory Facts` (`[ADD] …`, `[FORGET] …`, `[TOPIC:<slug>] …`)
6. `Open questions` / proposed mitigation edits (for `needs-decision`)

Keep every section; write `none` when empty.

## Handoff spec fields

| Field | Meaning |
|---|---|
| `<wt-path>` | The only folder you may edit |
| `<wt-branch>` | Branch checked out there; your commit goes on it |
| `<base-sha>` | Commit the branch starts from |
| Objective | What to build or fix, and when it counts as done |
| Verification commands | Commands to run from `<wt-path>` before the commit |
| Owned paths | Files or folders under `<wt-path>` you may write |
| Out of scope | What must not change |
| Frozen interfaces | Signatures, schemas and names that stay as they are |
| `Parallel mode: yes\|no` | `yes`: other turns of yours may be running now |
| Prohibitions | No bot-home or main-checkout edits, no `/evc-cmd-code`, no `worker-start` |
| Actor body | The implementer role, verbatim |
| `<head-sha>` | Follow-up (fix, resume or mitigation) only: the `Head` you last reported |
| `Uncommitted files` | Follow-up only: the files you last reported as uncommitted, or `none` |

The spec also repeats the reply contract.

## Fix-loop re-targeting

- The Coordinator sends fixes to the same chat (`--chat <id> --type handoff`) on the same `<wt-path>`. You keep your context.
- If that chat is closed, it sends `--chat new`, adding the diff to the findings.
- Either way the handoff repeats every field above, with the findings.
- After an approved mitigation, every later handoff lists the added files under Owned paths and the changed interfaces, in their new form, under Frozen interfaces.
- Reply to the message that started the turn: the newest handoff, or the reply that decided a proposal.

## Replies and questions

- `status` mail wakes no one: a result, a block or a question always goes by `reply`.
- Send no acknowledgements or thanks. One reply per result.
