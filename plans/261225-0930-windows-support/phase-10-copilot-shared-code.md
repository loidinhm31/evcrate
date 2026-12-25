# Phase 10: Copilot skill scripts load the shared code

## Context Links
- [Overview](plan.md) · [Phase 09](phase-09-omp-pi-settings-lookup.md) · [Phase 08](phase-08-env-resolver.md)
- `src/adapters/copilot/text.ts` (`renderHarness`)
- `.evcrate/source/.claude/skills/` and `scripts/README.md` (canonical; not changed here)

## Overview
Priority P2 · pending. Runs after phase 9 and before phase 8. Copilot skill scripts must load the published resolver and `win_compat`, on every operating system.

## Key Insights (measured at 40ad1396)
- Publication puts the shared scripts in `.copilot/evcrate/scripts` and the skills in `.copilot/skills/evc-*`.
- Six skill scripts join HOME to `.copilot/scripts`, which publication never creates: `evc-ai-multimodal/scripts/{check_setup,gemini_batch_process}.py`, `evc-databases/scripts/{db_migrate,db_performance_check}.py`, `evc-devops/scripts/docker_optimize.py`, `evc-xlsx/recalc.py`. The scripts README shows the same join.
- Broken, by test: in a temporary HOME laid out as published, with a made-up `~/.copilot/.env`, Python 3.14.7 and no python-dotenv, none of the six imported the shared code. With the shared scripts also copied to `~/.copilot/scripts`, all six did, so the path is the only cause.
- Effect: `check_setup.py` reports "Centralized resolver not found" and misses the key; `gemini_batch_process.py` never uses the resolver; the other four run on their own UTF-8 fallback instead of `win_compat`.
- Cause: `renderHarness` sends `~`, `$HOME` and `.claude/scripts` strings to `evcrate/scripts`, but the join `Path.home() / '.claude' / 'scripts'` falls to the generic `.claude` to `.copilot` rename.

## Requirements
- The six scripts and the README join HOME to `.copilot/evcrate/scripts`.
- No other generated file, flag or message changes.

## Architecture
In `renderHarness`, before the generic rename, map `Path.home() / '.claude' / 'scripts'` (either quote) to `Path.home() / '.copilot' / 'evcrate' / 'scripts'`. Only this form: a wider join rule would also move Copilot hook paths, which [phase 11](phase-11-hook-folder-lookup.md) changes.

The import is from the user's HOME, as for the other tools: a project-only install keeps today's fallback. `COPILOT_HOME` is not followed.

## Related Code Files
Modify: `src/adapters/copilot/text.ts` and `tests/adapters/contracts.test.mjs`. Regenerate: the six skill scripts, `evcrate/scripts/README.md`, `build-manifest.json` and `build-manifest-copilot.json`. Create and delete: none.

## Implementation Steps
1. Add the regression to `contracts.test.mjs`, with phase 9 step 1's Python, sandbox and working-folder rules: copy the projected `skills` and `evcrate` of `materialize('copilot')` to `<HOME>/.copilot/`.
2. Load each of the six through `runpy` without running its main part, with stand-ins for the third-party modules it needs at load (`google.genai`, `openpyxl`). Expect `resolve_env` or `win_compat` to be imported from `.copilot/evcrate/scripts`. With `PYTHONUTF8=1`, `check_centralized_resolver()` prints the "can be imported" line.
3. Assert that no generated Copilot Python or Markdown file joins HOME to `.copilot/scripts`.
4. See it fail, then change the adapter.
5. `npm run build`, `npm run distribute:build`, `npm run generate:manifests`, `npm run generate:registry`; check the changed files.

## Tasks
- [ ] <!-- evcrate-task:win-copilot-shared-lookup --> Load the shared code from the published Copilot folder

```evcrate-tasks
[
  {
    "id": "win-copilot-shared-lookup",
    "title": "Load the shared code from the published Copilot folder",
    "blocked_by": ["win-omp-pi-lookup"],
    "allowed_files": [
      "src/adapters/copilot/text.ts",
      ".evcrate/source/.copilot/evcrate/scripts/README.md",
      ".evcrate/source/.copilot/skills/evc-ai-multimodal/scripts/check_setup.py",
      ".evcrate/source/.copilot/skills/evc-ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.copilot/skills/evc-databases/scripts/db_migrate.py",
      ".evcrate/source/.copilot/skills/evc-databases/scripts/db_performance_check.py",
      ".evcrate/source/.copilot/skills/evc-devops/scripts/docker_optimize.py",
      ".evcrate/source/.copilot/skills/evc-xlsx/recalc.py",
      ".evcrate/build-manifest.json", ".evcrate/build-manifest-copilot.json",
      "tests/adapters/contracts.test.mjs"
    ],
    "constraints": ["Change behaviour through the adapter; generated copies come from the generators", "Leave the canonical .claude tree and other tools' output unchanged", "Tests use made-up .env files under temporary folders and never read a real one", "Do not run generate:all or build:vscode-companion unless the local Node major is the committed one", "Leave artifacts/extracted-candidate as it is"],
    "acceptance": ["The six Copilot skill scripts import the shared code from .copilot/evcrate/scripts", "No generated Copilot Python or Markdown file joins HOME to .copilot/scripts", "The regression fails without the fix", "Regeneration changes only the 7 named generated files and two build manifests", "test:adapters passes on Windows and Linux"],
    "verification": ["npm run build", "npm run distribute:build", "npm run generate:manifests", "npm run generate:registry", "npm run distribute:check", "npm run release:check", "npm run check:vscode-companion", "npm run test:adapters on Windows and Linux", "git status --porcelain"]
  }
]
```

## Success Criteria
A Copilot skill script installed in HOME uses the published resolver and finds a key in `~/.copilot/.env` without python-dotenv.

## Risk Assessment
- With the resolver in use, these scripts follow its order: a project's `.env` now beats the user's.
- Installed copies keep the old behaviour until the next publish or install.
- The adapter change was not tried in advance. If regeneration touches anything else, stop and report.
- Rollback: revert the commit.

## Security Considerations
Today the scripts would import any code placed in the unmanaged `~/.copilot/scripts`; after this they import from the published folder. No `.env` value is logged or moved.

## Next Steps
[Phase 08](phase-08-env-resolver.md).
