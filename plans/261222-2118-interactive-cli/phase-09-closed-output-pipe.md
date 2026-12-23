# Phase 09: Output pipe that closes early

## Context Links

- [plan.md](./plan.md): owner decision "Closed output pipe" and interface change 5
- `src/cli/evcrate.ts`, `src/cli/interactive/menu-gate.ts`, `src/cli/interactive/menu-terminal.ts`
- `tests/cli/interactive-test-helpers.mjs` (`inTerminal`, `HANG_GUARD_MS`, `shellQuote`)

## Overview

Priority P2, status Done (2026-12-23). Runs right after phase 2 and before phase 3; it has the number 9 only because reports already refer to phases 1 to 8. When the program that reads evcrate's output closes the pipe early, as `head` or a caller that timed out does, evcrate stops writing quietly and exits with the command's own code.

## Key Insights

Measured on Linux on 2026-12-23 at commit `79665d28`, today's build against a trial handler loaded with `--require`:

- Today, with the reader gone, `version` and `bots status --all` (normally 0) and `publish` without options (normally 2) all exit 1, with the stack trace `Error: write EPIPE` on stderr. A closed stderr does the same to a command that writes there. With the trial handler the codes were 0, 0 and 2 and nothing was printed.
- The command's work is finished when evcrate writes its result, so a caller sees exit 1 for a command that succeeded. From reading the code this also holds for `publish --apply`; it was not run.
- The error arrives after `write()` returns, so `try`/`catch` around the write or `run().catch` does not see it. It can also arrive after `run()` has ended.
- Node keeps stdout and stderr usable after the error, so every later write reports it again. A handler added with `once` failed on the second write with exit 1; one added with `on` did not.
- The menu needs its own `error` handling: when its terminal is gone, a write fails with `EIO` and the menu ends with 130. A handler that rethrows everything but `EPIPE` on every stream turned that 130 into exit 1. Leaving terminals out kept 130. The menu opens only when all three streams are terminals, so the two never meet on one stream.
- A full disk (`/dev/full` as stdout) exits 1 with `ENOSPC` today and must stay a failure.

## Requirements

- Reader of stdout, stderr or both (`2>&1`) gone: no stack trace, no message, and the exit code the command has with an open reader. This covers success, failure, `--json` and `--debug`.
- Any other write error fails as today: exit 1 with the error on stderr.
- With an open reader, output and exit codes do not change. The menu, SIGINT (130) and SIGTERM (143) do not change.
- The command still runs to its end; a closed pipe does not cancel it.

## Architecture

- In `src/cli/evcrate.ts`, before `run()` is called, add one `error` listener to `process.stdout` and to `process.stderr`, each only if that stream is not a terminal (`isTTY`). The listener returns for `error.code === 'EPIPE'` and throws every other error.
- Use `on`, and do not remove the listener in the `finally` of `run()`.
- The listener does not touch `process.exitCode`, and there is no `process.exit()`: `run()` already sets the code and the process ends by itself.
- `main()` and the other modules stay unchanged. They are also used as a library, which must not add listeners to the process of its caller.

## Related Code Files

- Modify: `src/cli/evcrate.ts`
- Create: `tests/cli/closed-output-pipe.test.mjs` (`npm run test:cli` picks it up by name)
- Delete: none.

## Implementation Steps

1. Write the tests first, against the built CLI with temporary home and state folders and without `CI` and `EVCRATE_DEBUG`, as `setup` in `tests/cli/interactive-entry.test.mjs` does. Start the CLI with `spawn` and destroy the parent's end of the stream right away: the CLI needs far longer to start than that takes. Stop a hanging child after `HANG_GUARD_MS`.
   - Closed stdout: `version` and `version --json` exit 0, `publish` exits 2, and stderr is empty.
   - Closed stdout and stderr: `publish --debug` exits 2. Closed stderr only: it exits 2 and stdout still holds the JSON usage error.
   - A write after `run()` has ended: `node --import` with a `data:` module that writes once more to stdout on the first `beforeExit`. `version` still exits 0 with empty stderr.
   - `/dev/full` as stdout: `version` exits 1 and stderr names `ENOSPC`. Skip it where `/dev/full` does not exist.
   - Terminal gone while the menu is open: run evcrate in `/usr/bin/script` (option `inTerminal`) through `setsid -w sh -c`, which writes evcrate's exit code to a file; without `setsid` SIGHUP would end evcrate first. Kill `script` with SIGKILL once the menu shows, then wait for the file: it says 130.
2. Run them on the unchanged source. The closed-pipe tests must fail; the `/dev/full` and terminal tests must pass.
3. Add the listeners, build and run the tests again.
4. Make each of these mistakes once, see a test fail, and undo it: `once` instead of `on`; removing the listener in `finally`; no terminal check; ignoring every error code.

```evcrate-tasks
[
  {
    "id": "closed-output-pipe",
    "title": "Keep the exit code when the output pipe closes early",
    "blocked_by": ["menu-entry-wiring"],
    "allowed_files": ["src/cli/evcrate.ts", "tests/cli/closed-output-pipe.test.mjs"],
    "constraints": ["Ignore only EPIPE, and only on a stdout or stderr that is not a terminal", "Add the listeners with on and never remove them", "No process.exit and no change to process.exitCode in the listener", "main() and every other module stay unchanged", "No output or exit code changes while the reader is open"],
    "acceptance": ["With the reader of stdout gone, version exits 0 and publish without options exits 2, with nothing on stderr", "With stderr or both streams closed, publish --debug exits 2", "A write to the closed pipe after run() has ended does not change the exit code", "A full disk still exits 1 and names ENOSPC on stderr", "The menu still exits 130 when its terminal is gone"],
    "verification": ["npm run build", "node --test tests/cli/closed-output-pipe.test.mjs", "node --test tests/cli/interactive-entry.test.mjs", "npm run test:cli", "git diff --check"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:closed-output-pipe --> Keep the exit code when the output pipe closes early

## Success Criteria

- `evcrate version | true` in bash prints no stack trace, and `${PIPESTATUS[0]}` is 0 every time.

## Risk Assessment

- A real write error gets hidden: only `EPIPE` is ignored, and the `/dev/full` test guards the rest.
- A script relied on exit 1 for a closed pipe: the owner chose the command's own code, and phase 7 puts it in the changelog.
- Windows is not measured and may report a closed pipe differently. That belongs to the separate Windows work; skip the new tests there.
- Rollback: remove the listeners; nothing else depends on them.

## Security Considerations

- No new input, file or permission. The tests write only to temporary folders.

## Next Steps

- [Phase 03](./phase-03-coordinator-kit-and-library.md) starts after this phase has its own test and review.
