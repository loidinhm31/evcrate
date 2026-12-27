# Phase 02: Lock owner identity on Windows

## Context Links
- [Overview](plan.md) · [Phase 01](phase-01-windows-test-baseline.md) · [Phase 13](phase-13-phase-01-review-warnings.md) · [Phase 11](phase-11-hook-folder-lookup.md)
- `src/filesystem/locking.ts:37-55`

## Overview
Priority P1 · pending. Runs after phase 13 and before phase 11. A lock whose process ID now belongs to another program must not block publishing and recovery.

## Key Insights
- `processStartToken` returns `null` off Linux, so any live process with the recorded ID keeps the lock. Reproduced: `publish` and `recover` both exit 5 `PUBLICATION_FAILED`.
- `process.kill(pid, 0)` on a protected process gives `EPERM`, which today returns "alive" at once.
- `performance.timeOrigin` is 14–18 ms after the creation time Windows reports, so a process can record its own start without starting anything.
- `Get-WmiObject Win32_Process` returns `CreationDate` with its UTC offset, also for protected processes; empty for a gone ID; about 300 ms. `Get-Process` fails on protected processes.
- A child started by Node gets `SYSTEMROOT` and `WINDIR` even when its environment omits them, and the query worked with only `PATH` given. A process whose own parent removed them would not have them, and the fail-safe would then keep every lock, so the query supplies them itself.

## Requirements
- Lock name, fields and error codes unchanged. `processStart` is already `string | null`.
- No process is started when the lock is free.
- Any doubt means "alive". A live owner is never robbed.
- Linux logic is unchanged.

## Architecture
New `src/filesystem/process-identity.ts` owns `ownProcessStart()` and `ownerAlive(metadata)`; `locking.ts` keeps file handling.

Windows rules:
1. Own token: `String(Math.floor(performance.timeOrigin))`.
2. Invalid ID → alive. `kill(pid, 0)` says `ESRCH` → stale.
3. Success or `EPERM`: recorded token `null` or not digits → alive.
4. Query `<SystemRoot>\System32\WindowsPowerShell\v1.0\powershell.exe -NoLogo -NoProfile -NonInteractive` for the creation time, where `<SystemRoot>` is `env.SystemRoot ?? env.WINDIR ?? 'C:\\Windows'`. The child environment gets `SystemRoot` and `WINDIR` with that value, replacing any spelling; remove `PSModulePath` (any letter case); `windowsHide`; 15 s limit; only a validated integer goes into the command.
5. Parse `yyyyMMddHHmmss.ffffff±mmm` to epoch milliseconds. Failure, empty or unparsable → alive.
6. Stale only if `creation > recorded + 1000`. A real owner was created before its recorded time.

Rejected: CIM `DateTime` (local-time ambiguity); `wmic` (removed from new Windows); querying at every acquire (about 0.5 s each); a native addon (zero production dependencies); exact equality; using `startedAt` for old locks (a clock change could rob a live owner).

Compatibility: an older evcrate on Windows treats the new token as "alive", as today. A lock written with `null` behaves as today: if its ID is reused, it must be removed by hand, which phase 4 documents.

## Related Code Files
Create: `src/filesystem/process-identity.ts`, `tests/distribution/publication-lock-owner.test.mjs` (matched by the `test:publication` glob, so `package.json` is untouched). Modify: `src/filesystem/locking.ts`.

## Implementation Steps
1. Move the two functions, keeping Linux behaviour byte for byte.
2. Add the Windows rules.
3. Test with real processes: spawn an idle child and write locks naming it.
4. Rerun the kill sweeps.

## Tasks
- [ ] <!-- evcrate-task:win-lock-identity --> Record and compare the process start time on Windows
- [ ] <!-- evcrate-task:win-lock-regression --> Rerun recovery sweeps with the new lock

```evcrate-tasks
[
  {
    "id": "win-lock-identity",
    "title": "Record and compare the process start time on Windows",
    "blocked_by": ["win-kill-detection", "win-child-env"],
    "allowed_files": ["src/filesystem/process-identity.ts", "src/filesystem/locking.ts", "tests/distribution/publication-lock-owner.test.mjs"],
    "constraints": ["Lock name, fields and error codes stay the same", "Linux behaviour is unchanged", "Every unknown means alive", "No child process when the lock is free", "Keep both source files under 200 lines", "No new dependency"],
    "acceptance": ["A lock naming a live child with a start time an hour before that child is taken over on Windows", "A lock naming a live child with its own recorded start is refused with PUBLICATION_FAILED", "A lock with processStart null and a live ID is refused", "A lock naming a protected process with an old start time is taken over", "A new lock on Windows holds digits close to the process start", "publish and recover succeed with a lock left for an unrelated live process", "A process that deleted SystemRoot and WINDIR from its own environment still takes over a reused-ID lock"],
    "verification": ["npm run build", "node --test tests/distribution/publication-lock-owner.test.mjs", "npm run test:primitives", "npm run test:bots", "npm run test:scopes", "Run test:primitives and the new test file on Linux"]
  },
  {
    "id": "win-lock-regression",
    "title": "Rerun recovery sweeps with the new lock",
    "blocked_by": ["win-lock-identity", "win-publication-assertions"],
    "allowed_files": [],
    "constraints": ["Change nothing; a failure returns to the lock task", "Run the person sweep three times and record any PUBLICATION_FAILED with its step"],
    "acceptance": ["test:publication passes on Windows"],
    "verification": ["npm run test:publication", "node --test --test-concurrency=1 tests/distribution/publication-kill-person.test.mjs"]
  }
]
```

## Success Criteria
The reproduced stuck lock clears itself and the existing lock tests pass unchanged apart from phase 1 edits.

## Risk Assessment
- WMI blocked by policy → "alive", the current behaviour.
- A protected process is probed with PID 4; if it reports no creation time, use `lsass.exe` found with `tasklist`.
- Rollback: revert the commit; locks written meanwhile read as "alive" for a live ID, as before.

## Security Considerations
The system PowerShell is called by absolute path; no lock content reaches the command line except a validated integer.

## Next Steps
[Phase 11](phase-11-hook-folder-lookup.md).
