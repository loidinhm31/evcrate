# Phase 14: Gemini batch fallback keeps terminal values

## Context Links
- [Overview](plan.md) · [Phase 08](phase-08-env-resolver.md) · [Phase 09](phase-09-omp-pi-settings-lookup.md) · [Phase 13](phase-13-phase-01-review-warnings.md) · [Phase 06](phase-06-windows-gate-and-docs.md)
- `.evcrate/source/.claude/skills/ai-multimodal/scripts/gemini_batch_process.py` (canonical owner, `find_api_key`)
- `src/adapters/pi/transforms.ts` (`PI_LOADER_EDITS`)
- `tests/adapters/contracts.test.mjs` (`STAND_IN_PACKAGES`, `LOADER_DRIVER`)

## Overview
Priority P2 · pending. Runs after phase 8 and before phase 13. Owner-approved fix, with a regression, for behaviour older than phase 9: a project `.env` overrides a value the user set in the terminal when the Gemini batch script uses its fallback. Every system.

## Key Insights (measured at a1f3874c)
- The fallback runs when `resolve_env` cannot be imported, as in a project install with no user install. It loads the `.env` files beside the install with `load_dotenv(env_file, override=True)`: install root, then skills, then skill.
- Seen with a stand-in `dotenv`, Python 3.14.7: a made-up variable set to `from-terminal` read `from-file` after `find_api_key()`.
- `find_api_key()` returns a non-empty process `GEMINI_API_KEY` before loading any file. What gets overwritten is every other name in those files, and an empty `GEMINI_API_KEY`.
- The script calls the fallback only when key rotation found no key; rotation reads files without changing the process environment.
- All 8 copies under `.evcrate/source/` have the line: canonical `.claude` plus `.agents`, `.antigravity`, `.claude-projection`, `.copilot`, `.evcrate-vscode`, `.omp` and `.pi`. No other script there passes `override=True`.
- `override=True` also carries the file order: the last file loaded, the skill's, wins. Dropping it without reversing the list would put the install root above the skill file.
- The pi adapter anchors on these lines and keeps `override=True` for the install files, so the canonical edit stops the build until the anchor follows.
- `document_converter.py` and `media_optimizer.py` already load skill first without override.
- `artifacts/extracted-candidate` is a release snapshot.

## Requirements
Highest first, in the fallback:

| Order | Source | All copies | pi |
|---|---|---|---|
| 1 | Process environment | any name already present | same |
| 2 | Skill `.env` | `<root>/skills/<skill>/.env` | `.pi/agent/skills/<skill>/.env` |
| 3 | Shared `.env` | `<root>/skills/.env` | `.pi/agent/skills/.env` |
| 4 | Install root `.env` | `<root>/.env` | `.pi/.env` of a project install |
| 5 | User agent `.env` | none | `~/.pi/agent/.env` |
| 6 | Older user `.env` | none | `~/.pi/.env` |

- A file only fills names the process does not have. The copilot skill folder is `evc-ai-multimodal`.
- A name present with an empty value counts as present: `python-dotenv`'s default, as in the two sibling loaders.
- Files read, `find_api_key` signature, messages, flags and the resolver path stay as they are.

## Architecture
- Canonical: list the files skill, skills, install root, and call `load_dotenv(env_file)`.
- pi: one list in the table order (skill, shared, project `.pi/.env` when its resolved path is not the user's, `agent/.env`, older), one loop without override. Anchor and replacement in `PI_LOADER_EDITS` both change.
- Other adapters only rename paths in these lines; no change.

Rejected: `override=False` in the old order (inverts file precedence); saving and restoring `os.environ` around the loads (more code, same result); fixing only the pi copy (the canonical script and six other copies keep the bug); treating an empty value as unset (extra code, differs from the sibling loaders).

## Related Code Files
Modify by hand: the canonical script, `src/adapters/pi/transforms.ts`, `tests/adapters/contracts.test.mjs`. Regenerate: the 7 other copies, all 8 build manifests and `.evcrate/registry.json` (it hashes the skill). Create and delete: none.

## Implementation Steps
1. Add one regression to `contracts.test.mjs` over the canonical skill (copied from `.evcrate/source/.claude`) and the projected `claude`, `antigravity`, `codex`, `copilot`, `omp`, `pi` and `vscode` skills (`vscode` through `vscodeAdapter`). Copy each to `<project>/<root>/skills` with a temporary `HOME` holding no resolver. Use `-S`, the stand-in packages and `LOADER_DRIVER`, which asserts that the fallback runs.
2. Cases, with a made-up variable and `GEMINI_API_KEY` in the skill, shared and install root files, each file with its own value:
   - variable set in the process, key not: the key comes from the skill file, the variable keeps the process value (fails today);
   - neither set: both come from the skill file; remove it, then the shared file wins; remove that, then the install root;
   - key set in the process: it is returned and the variable is what the process had.
3. See it fail, then change the canonical script and the pi adapter.
4. `npm run build`, `npm run distribute:build`, `npm run generate:manifests`, `npm run generate:registry`; check the changed files: 16 generated and 3 edited by hand.

## Tasks
- [ ] <!-- evcrate-task:win-gemini-fallback-env --> Keep terminal values in the Gemini batch fallback

```evcrate-tasks
[
  {
    "id": "win-gemini-fallback-env",
    "title": "Keep terminal values in the Gemini batch fallback",
    "blocked_by": ["win-env-resolver"],
    "allowed_files": [
      ".evcrate/source/.claude/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.agents/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.antigravity/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.claude-projection/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.copilot/skills/evc-ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.evcrate-vscode/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.omp/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.pi/agent/skills/ai-multimodal/scripts/gemini_batch_process.py",
      "src/adapters/pi/transforms.ts",
      ".evcrate/build-manifest.json", ".evcrate/build-manifest-antigravity.json", ".evcrate/build-manifest-claude.json",
      ".evcrate/build-manifest-codex.json", ".evcrate/build-manifest-copilot.json", ".evcrate/build-manifest-omp.json",
      ".evcrate/build-manifest-pi.json", ".evcrate/build-manifest-vscode.json",
      ".evcrate/registry.json",
      "tests/adapters/contracts.test.mjs"
    ],
    "constraints": ["Edit by hand only the canonical script, the pi adapter and the test; other copies, manifests and the registry come from the generators", "Change the fallback only; the resolver, key rotation and the other loaders stay as they are", "Add no dependency and install no Python package", "Tests use made-up .env files under temporary folders and never read a real one", "Do not run generate:all or build:vscode-companion unless the local Node major is the committed one", "Leave artifacts/extracted-candidate as it is"],
    "acceptance": ["With the resolver absent, a value set in the process is unchanged after find_api_key, although every .env file names it, in the canonical script and every projected copy", "Names the process does not have are filled with skill above shared above install root; pi then reads the user agent file and the older one", "A key kept only in one of the files is still found", "The regression fails without the fix, and fails if override is dropped without reversing the file order", "No gemini_batch_process.py under .evcrate/source passes override=True", "Regeneration changes only the 7 other copies, the 8 build manifests and the registry", "test:adapters passes on Windows and Linux"],
    "verification": ["npm run build", "npm run distribute:build", "npm run generate:manifests", "npm run generate:registry", "npm run distribute:check", "npm run release:check", "npm run check:vscode-companion", "npm run test:adapters on Windows and Linux", "git grep -n override=True -- .evcrate/source (no match)", "git status --porcelain"]
  }
]
```

## Success Criteria
A value set in the terminal is the value the script sees, whatever the project's `.env` files hold.

## Risk Assessment
- On every system, someone who relied on a project file replacing a terminal value now gets the terminal value; unsetting the variable restores the file's.
- An exported empty `GEMINI_API_KEY` is no longer filled from a file in the fallback, so the script reports no key. The resolver treats empty as unset; the fallback follows the sibling loaders.
- A canonical edit to the rewritten lines stops the build until the pi anchor matches.
- Installed copies keep the old behaviour until the next publish or install.
- The regeneration was not tried in advance. If it touches anything else, stop and report.
- Rollback: revert the commit.

## Security Considerations
`.env` files hold secrets. A project file can no longer replace a key or endpoint setting the user chose in the terminal. No new path or log line; tests use made-up values in sandboxed profiles.

## Next Steps
[Phase 13](phase-13-phase-01-review-warnings.md).
