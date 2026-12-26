# Phase 08: Env resolver on Windows

## Context Links
- [Overview](plan.md) · [Phase 07](phase-07-listing-script-output.md) · [Phase 09](phase-09-omp-pi-settings-lookup.md) · [Phase 10](phase-10-copilot-shared-code.md) · [Phase 06](phase-06-windows-gate-and-docs.md)
- `.evcrate/source/.claude/scripts/{resolve_env,win_compat}.py`
- `.evcrate/source/.claude/skills/ai-multimodal/scripts/{check_setup,gemini_batch_process}.py` (import `resolve_env`)
- `tests/adapters/contracts.test.mjs` (`materialize`, `SCRIPT_DIRS`)

## Overview
Priority P2 · pending. Runs after phase 9 and before phase 10, which is deferred, and phase 14. On Windows `resolve_env.py` must not crash when its output is captured, and must not skip a UTF-8 project `.env` when python-dotenv is not installed.

## Key Insights (measured at 2dbd28db, Python 3.14.7, cp1252, python-dotenv not installed)
- Crash: with captured output, `--verbose`, `--find-all` and `--show-hierarchy` exit 1 with `UnicodeEncodeError` on their status symbols (`.claude` copy lines 163-198, 248, 309-311). A plain lookup crashes too when the value has a character outside cp1252 (lines 318-320). `--export`, `--default`, `--help` and ordinary plain lookups work.
- Silent wrong result: the fallback parser opens files with no encoding (line 45) and swallows every error. A UTF-8 project `.env` with a Vietnamese comment (byte `0x81`, undefined in cp1252) was skipped whole, and the user-level value came back with exit 0.
- Same cause, from decoding rules: UTF-8 bytes that cp1252 does accept give a garbled value, and a byte order mark hides the first key.
- All 9 distinct versions behaved the same. `.evcrate/source/` holds 7 copies: the canonical `.claude` plus `.claude-projection`, `.antigravity`, `.codex`, `.copilot`, `.omp` and `.pi`. The VS Code tree has none. `artifacts/extracted-candidate` is a release snapshot.
- `win_compat.py` sits beside every copy. The importing skills only call `resolve_env()` without `verbose`, so they print nothing from this module; the parser fix reaches them.
- Since phase 9 the omp and pi copies read `~/.omp/agent/.env` and `~/.pi/agent/.env`. Their adapters patch the generated resolver, so this phase leaves `get_env_file_paths` alone.
- `python -S` leaves out site packages, so a test reaches the fallback parser even where python-dotenv is installed.

## Requirements
- Every mode behaves with captured output as it does with `PYTHONUTF8=1`: same text, same exit code.
- On Windows the fallback parser reads UTF-8 with or without a byte order mark.
- A file that is not UTF-8 is read as it is today.
- This phase changes no lookup order (phase 9 owns omp and pi), flags, message text or non-Windows behaviour.

## Architecture
- Output: `main()` imports `ensure_utf8_stdout` from `win_compat` and calls it before parsing arguments, as phase 7 does for the listing scripts. Importers are unaffected.
- Input, inside `_parse_env_file_fallback` only: on `win32` read the whole file as `utf-8-sig`; on `UnicodeDecodeError` read it again with the default encoding, which is today's behaviour. Elsewhere read with the default encoding. Read the whole text before parsing, so a failed attempt leaves no half-filled result. Split the text on `\n` only, as line iteration does now; `splitlines()` would also split on other separators.

Rejected: forcing UTF-8 with no second attempt (an ANSI `.env` that works today would be skipped silently); ASCII symbols instead of the wrapper (changes output and still crashes on values); `errors="replace"` (returns a wrong value); asking users to install python-dotenv or set `PYTHONUTF8`.

## Related Code Files
Modify: the canonical `resolve_env.py` and `tests/adapters/contracts.test.mjs`. Regenerate: the 6 other copies and all 8 build manifests (each hashes the canonical tree). Create and delete: none.

## Implementation Steps
1. In `contracts.test.mjs`, add one regression over the projected targets that ship the script, and assert the VS Code projection ships none. Build that one with `vscodeAdapter`; `materialize('vscode')` has no adapter. Start `EVCRATE_TEST_PYTHON || 'python3'` with `-S`. Child environment: temporary `HOME` and `USERPROFILE`, `PYTHONUTF8=0` (Python 3.15 turns UTF-8 mode on by default), `PYTHONIOENCODING` removed, a made-up variable name that is not set. Run from a temporary project holding a `.git` directory.
2. Output cases, with expected exit code: `--verbose` found (0) and missing (1); `--find-all` found (0) and missing (1); `--show-hierarchy --skill demo` (0); plain lookup of a value containing `đ` (0). Compare the value text, not only the exit code.
3. File cases, each target using its own project `.env` path (`.claude`, `.antigravity`, `.codex`, `.copilot`, `.omp` or `.pi`, then `/.env`) over a different value in its user file under the temporary home (`.claude`, `.gemini/config`, `.codex`, `.copilot`, `.omp/agent` or `.pi/agent`, then `/.env`; the last two are read since phase 9): UTF-8 with a Vietnamese comment and a non-ASCII value; UTF-8 with a byte order mark and the key on the first line; a cp1252 file with `é`. The last two expectations hold on Windows only; skip them elsewhere and say why in the skip text. Run the cp1252 case only when the test interpreter, in the same child environment, decodes byte `0xE9` as `é` with `locale.getpreferredencoding(False)`; otherwise (code page 65001, for one) skip it and say why.
4. See the test fail on Windows, then change the canonical script.
5. `npm run distribute:build`, `npm run generate:manifests`, `npm run generate:registry`; check the changed files: 7 resolver copies and 8 build manifests (15), plus the test.

## Tasks
- [ ] <!-- evcrate-task:win-env-resolver --> Make the env resolver work on Windows

```evcrate-tasks
[
  {
    "id": "win-env-resolver",
    "title": "Make the env resolver work on Windows",
    "blocked_by": ["win-omp-pi-lookup"],
    "allowed_files": [
      ".evcrate/source/.claude/scripts/resolve_env.py",
      ".evcrate/source/.claude-projection/scripts/resolve_env.py",
      ".evcrate/source/.antigravity/scripts/resolve_env.py",
      ".evcrate/source/.codex/scripts/resolve_env.py",
      ".evcrate/source/.copilot/evcrate/scripts/resolve_env.py",
      ".evcrate/source/.omp/evcrate/scripts/resolve_env.py",
      ".evcrate/source/.pi/agent/evcrate/scripts/resolve_env.py",
      ".evcrate/build-manifest.json", ".evcrate/build-manifest-antigravity.json", ".evcrate/build-manifest-claude.json",
      ".evcrate/build-manifest-codex.json", ".evcrate/build-manifest-copilot.json", ".evcrate/build-manifest-omp.json",
      ".evcrate/build-manifest-pi.json", ".evcrate/build-manifest-vscode.json",
      "tests/adapters/contracts.test.mjs"
    ],
    "constraints": ["Edit only the canonical script by hand; copies and manifests come from the generators", "Call the wrapper inside main, not at import", "Add no dependency and install no Python package", "Tests use made-up .env files under temporary folders and never read a real one", "Do not run generate:all or build:vscode-companion unless the local Node major is the committed one", "Leave artifacts/extracted-candidate as it is"],
    "acceptance": ["On Windows every output case exits with its expected code and prints its symbols and value with captured output", "On Windows without python-dotenv a UTF-8 project .env, with or without a byte order mark, wins over the user-level value", "A cp1252 .env that was read before is still read", "The regression fails on Windows without the fix", "Regeneration changes only the 7 resolve_env.py copies and the 8 build manifests", "test:adapters passes on Windows and Linux"],
    "verification": ["npm run distribute:build", "npm run generate:manifests", "npm run generate:registry", "npm run distribute:check", "npm run release:check", "npm run check:vscode-companion", "npm run test:adapters on Windows and Linux", "git status --porcelain"]
  }
]
```

## Success Criteria
Captured output never crashes the resolver on Windows, and a UTF-8 project `.env` is used.

## Risk Assessment
- On Windows a captured non-ASCII value is now UTF-8 bytes, where a value inside cp1252 used to come out as cp1252. A caller that decoded cp1252 must decode UTF-8. ASCII values are unchanged.
- A cp1252 file whose bytes also form valid UTF-8 would now be read as UTF-8. This needs unusual character pairs; accepted.
- A file in neither encoding, such as UTF-16 from PowerShell 5.1 `>`, is still skipped without a message, as today.
- With python-dotenv installed, file reading is that library's and is not changed or tested here.
- Copies installed in a home folder keep both defects until the next publish or install.
- The change to generated files was not tried in advance. If regeneration touches anything else, stop and report.
- Rollback: revert the commit.

## Security Considerations
`.env` files hold secrets. The change adds no new path, output field or log message, and tests use made-up values in sandboxed profiles.

## Next Steps
[Phase 14](phase-14-gemini-fallback-precedence.md).
