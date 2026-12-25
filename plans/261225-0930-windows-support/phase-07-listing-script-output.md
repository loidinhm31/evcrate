# Phase 07: Listing scripts with piped output

## Context Links
- [Overview](plan.md) · [Phase 01](phase-01-windows-test-baseline.md)
- `.evcrate/source/.claude/scripts/{scan_commands,scan_skills,win_compat}.py`
- `tests/adapters/contracts.test.mjs:442-444,506-614`, `README.md` "Development and modification workflow"

## Overview
Priority P2 · pending. Runs after phase 1 and before phase 9. On Windows the command and skill listing scripts must not crash when their output is piped, which is how an agent runs them.

## Key Insights (measured at 20d0009a, Python 3.14.7)
- `scan_commands.py` and `scan_skills.py` exit 1 with `UnicodeEncodeError` when piped: Python encodes piped output as cp1252. The crash comes before the data files are written, so `commands_data.yaml` and `skills_data.yaml` are never refreshed that way.
- `win_compat.ensure_utf8_stdout()` already exists beside them and `generate_catalogs.py` uses it. It does nothing off Windows.
- Eight identical copies of each script exist under `.evcrate/source/`: the canonical `.claude` plus seven generated ones. `artifacts/extracted-candidate` is a release snapshot, not a tool's copy.
- `test:adapters` on Windows: 246 of 247 at base; the one failure is this crash. A trial in a scratch clone with the fix passed 247 of 247 and changed exactly 24 files: 16 scripts and 8 build manifests. `distribute:check`, `release:check` and `check:vscode-companion` passed; the registry did not change.
- `generate:all` on Node 24 also rebuilds the VS Code companion, because the committed receipt names Node 26.
- With a sandboxed `LOCALAPPDATA`, `python3` is the Windows install manager: it downloads a new Python (3.15.3, about 164 MB) without PyYAML. `session-init.cjs:162-167` runs `python3 --version` too. `PYTHON_MANAGER_AUTOMATIC_INSTALL=false` stops the download; the real interpreter runs fine in the sandbox.

## Requirements
- Listing scripts exit 0 and write their data files with piped output on Windows, in every copy.
- Output text, data format and non-Windows behaviour are unchanged.
- Adapter tests run on Windows in a sandbox without installing or downloading Python.

## Architecture
Each canonical script calls `ensure_utf8_stdout()` at the start of `main()`, not at import, so importers are unaffected. Copies and manifests come from the generators. The two adapter test files start `process.env.EVCRATE_TEST_PYTHON || 'python3'`.

Rejected: `PYTHONIOENCODING` set by callers (agents run the scripts directly); removing the symbols from the output (changes the output); editing generated copies by hand.

## Related Code Files
Modify: the two canonical scripts and `tests/adapters/{contracts,help-consumer}.test.mjs`. Regenerate: the 14 copies and 8 manifests. Create and delete: none.

## Implementation Steps
1. Point the two adapter tests at `EVCRATE_TEST_PYTHON`.
2. In the listing test, set `PYTHONUTF8=0` (Python 3.15 turns UTF-8 mode on by default) and remove `PYTHONIOENCODING` in the child environment. Also build VS Code with `vscodeAdapter`, as lines 442-444 do (the six-target loop leaves it out), and run its `scan_commands.py` and `scan_skills.py` with piped output; skip `generate_catalogs.py --commands` there, which requires `evc-cmd-` names while VS Code emits `/cmd-*`. See the test fail on Windows.
3. Add the call to the two canonical scripts.
4. `npm run distribute:build`, `npm run generate:manifests`, `npm run generate:registry`; check the changed files.

## Tasks
- [ ] <!-- evcrate-task:win-adapter-python --> Run adapter tests with the real Python in a sandbox
- [ ] <!-- evcrate-task:win-listing-output --> Make the listing scripts print UTF-8 on Windows

```evcrate-tasks
[
  {
    "id": "win-adapter-python",
    "title": "Run adapter tests with the real Python in a sandbox",
    "blocked_by": ["win-linux-node"],
    "allowed_files": ["tests/adapters/contracts.test.mjs", "tests/adapters/help-consumer.test.mjs"],
    "constraints": ["Every python3 start in these two files uses EVCRATE_TEST_PYTHON when set and python3 otherwise", "No new helper module", "Install no Python"],
    "acceptance": ["With all six profile folders sandboxed and the two variables of the overview set, the only Windows adapter failure is the listing-script sample", "The sandbox holds no downloaded Python afterwards", "Linux results equal the baseline"],
    "verification": ["npm run build", "npm run test:adapters on Windows in the sandbox, then list the sandbox folder", "npm run test:adapters on Linux"]
  },
  {
    "id": "win-listing-output",
    "title": "Make the listing scripts print UTF-8 on Windows",
    "blocked_by": ["win-adapter-python"],
    "allowed_files": [
      ".evcrate/source/.claude/scripts/scan_commands.py", ".evcrate/source/.claude/scripts/scan_skills.py",
      ".evcrate/source/.antigravity/scripts/scan_commands.py", ".evcrate/source/.antigravity/scripts/scan_skills.py",
      ".evcrate/source/.claude-projection/scripts/scan_commands.py", ".evcrate/source/.claude-projection/scripts/scan_skills.py",
      ".evcrate/source/.codex/scripts/scan_commands.py", ".evcrate/source/.codex/scripts/scan_skills.py",
      ".evcrate/source/.copilot/evcrate/scripts/scan_commands.py", ".evcrate/source/.copilot/evcrate/scripts/scan_skills.py",
      ".evcrate/source/.evcrate-vscode/evcrate/scripts/scan_commands.py", ".evcrate/source/.evcrate-vscode/evcrate/scripts/scan_skills.py",
      ".evcrate/source/.omp/evcrate/scripts/scan_commands.py", ".evcrate/source/.omp/evcrate/scripts/scan_skills.py",
      ".evcrate/source/.pi/agent/evcrate/scripts/scan_commands.py", ".evcrate/source/.pi/agent/evcrate/scripts/scan_skills.py",
      ".evcrate/build-manifest.json", ".evcrate/build-manifest-antigravity.json", ".evcrate/build-manifest-claude.json",
      ".evcrate/build-manifest-codex.json", ".evcrate/build-manifest-copilot.json", ".evcrate/build-manifest-omp.json",
      ".evcrate/build-manifest-pi.json", ".evcrate/build-manifest-vscode.json",
      "tests/adapters/contracts.test.mjs"
    ],
    "constraints": ["Edit only the two canonical scripts by hand; copies and manifests come from the generators", "Call the wrapper inside main", "Run VS Code's two scan scripts from a vscodeAdapter build, not its command catalog", "Do not run generate:all or build:vscode-companion unless the local Node major is the committed one", "Leave artifacts/extracted-candidate as it is"],
    "acceptance": ["Every tool's listing scripts, VS Code's included, exit 0 with piped output on Windows and write their data files", "The regression fails on Windows without the fix even when PYTHONIOENCODING or PYTHONUTF8 is set in the parent", "Regeneration changes only the 16 scripts and 8 manifests", "test:adapters passes on Windows and Linux"],
    "verification": ["npm run distribute:build", "npm run generate:manifests", "npm run generate:registry", "npm run distribute:check", "npm run release:check", "npm run check:vscode-companion", "npm run test:adapters on Windows and Linux", "git status --porcelain"]
  }
]
```

## Success Criteria
Both scripts run to the end with piped output on Windows and the adapter suite passes there.

## Risk Assessment
- Copies installed in a home folder keep the crash until the next publish or install.
- A Node or generator difference could change more than 24 files; stop and report instead of committing extra files.
- Rollback: revert the commit.

## Security Considerations
No new input, path or process; only the output encoding changes.

## Next Steps
[Phase 09](phase-09-omp-pi-settings-lookup.md).
