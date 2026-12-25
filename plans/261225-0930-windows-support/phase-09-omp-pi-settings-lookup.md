# Phase 09: omp and pi user settings lookup

## Context Links
- [Overview](plan.md) · [Phase 07](phase-07-listing-script-output.md) · [Phase 10](phase-10-copilot-shared-code.md) · [Phase 08](phase-08-env-resolver.md)
- `src/adapters/omp/{commands,hooks}.ts`, `src/adapters/pi/{transforms,resources}.ts`
- `.evcrate/source/.claude/scripts/resolve_env.py` and the skill scripts named below (canonical; not changed here)
- `src/distribution/publication-rules.ts` (`omp-agent-prefix`)

## Overview
Priority P2 · pending. Runs after phase 7 and before phase 10. Every omp and pi script must read user `.env` files from the folder each tool uses, on every operating system.

## Key Insights (measured at 40ad1396)
Correct user folder is `~/.omp/agent` and `~/.pi/agent`:
- omp 19.8.11 (installed bundle) loads `.env` from the launch folder, then `~/.omp/agent`, then `~/.omp`, then HOME; the first value wins and a real variable beats all. It reads both folders, `agent` first.
- pi 0.84.1 (installed `@earendil-works/pi-coding-agent`, `dist/config.js:394,412-417`) has its user folder at `~/.pi/agent`. It loads no `.env`, so `~/.pi/.env` is read only by EVCrate copies.
- EVCrate publishes omp under `~/.omp/agent/` and pi under `~/.pi/agent/`; both resolver docstrings name `agent/.env`.

What is wrong today:
- omp resolver: all three user paths miss `agent` (`resolve_env.py:125,130,135`). pi resolver: only the global one (`:135`).
- pi skill texts send keys to `~/.pi/.env` (`check_setup.py:235`, `gemini_batch_process.py:87`).
- Four pi scripts load `.env` themselves: `ai-multimodal/scripts/{document_converter,media_optimizer}.py`, `repomix/scripts/repomix_batch.py`, `docs-seeker/scripts/utils/env-loader.js`. Below the skills `.env` they read only the install's `.pi/.env` (`~/.pi/.env` for a home install), never `~/.pi/agent/.env`. The fallback in pi `gemini_batch_process.py`, used when the resolver import fails, does the same.
- omp skill scripts load the resolver and `win_compat` from `~/.omp/scripts`, which publication never creates; they fall back without saying so.
- HOME as project root: in a folder under HOME outside a repository, `find_project_root` stops at HOME (it holds `.omp` or `.pi`), so `~/.omp/.env` or `~/.pi/.env` is read as a project file and would outrank the `agent` file.

Causes: the omp adapter maps only `~`, `$HOME` and `${HOME}` strings to `agent`; Python joins such as `home / '.claude' / …` fall to the generic `.claude` to `.omp` rename. The pi adapter maps the user-level `.env` join, and the string in skill texts, to `.pi/.env`, and `translatePiSkill` moves the loaders two levels above `skills/`, to `.pi`.

`better_auth_init.py` reads project files only and does not change.

## Requirements
Resolver (both tools): user files, highest first, after the unchanged project files:

| Order | omp | pi |
|---|---|---|
| Skill | `~/.omp/agent/skills/<skill>/.env` | `~/.pi/agent/skills/<skill>/.env` |
| Shared | `~/.omp/agent/skills/.env` | `~/.pi/agent/skills/.env` |
| Global | `~/.omp/agent/.env` | `~/.pi/agent/.env` |
| Older global, kept | `~/.omp/.env` | `~/.pi/.env` |

- When the project root found is HOME, no project entry is listed. Compare resolved paths.
- omp and pi skill scripts load the resolver from `agent/evcrate/scripts`; user-facing text names `agent/.env`.

Four pi loaders and the pi gemini fallback: keep the skill `.env` and skills `.env` beside the install, then read, highest first:
1. the install's `.pi/.env`, only when its resolved path is not the user's `~/.pi/.env` (a project install);
2. `~/.pi/agent/.env`;
3. `~/.pi/.env` (older).

Process variables still win. A project install gains files 2 and 3 as its lowest fallback; the user's skill and shared `.env` files are not added to these loaders.

Project-level paths, flags and every other tool's output are unchanged.

## Architecture
- omp, `harnessPaths`: before the generic rename, map a `home` or `Path.home()` join of `.claude` to `.omp/agent`, with `skills` under `agent/skills` and `scripts` under `agent/evcrate/scripts`.
- pi, `renderHarnessScriptReferences`: change only the `global` target of `.env` in `targetPath`. Leave the loop at `transforms.ts:125-129` as it is: its first pass already maps every `~/.claude` to `~/.pi/agent`, and other generated files depend on that result.
- pi, `translatePrompt`: map the user-level `.env` join and the `~`, `$HOME`, `${HOME}` `.claude/.env` strings to `.pi/agent/.env`, before `LOCAL_PATHS` (project paths stay `.pi/.env`).
- pi, `translatePiSkill`: its join pattern accepts any variable as base (`self.project_root` in `better_auth_init.py`, `project_dir` in `api_key_helper.py`), so send `.env` to `agent` only when the base is `home`.
- pi loaders: per-file anchored rewrites in the pi adapter (`transforms.ts`, applied by name from `copySkills` in `resources.ts`). `env-loader.js` also needs `os`.
- Each adapter, for `resolve_env.py`: add the older global entry (label `User global (older location)`) and its docstring line, and skip project entries at HOME.
- Every anchored rewrite fails the build if its anchor is not found exactly once. No new adapter file (manifests list adapter sources).

Older locations: the global file stays because omp reads it too and EVCrate's pi texts told users to write it. `~/.omp/skills/.env` and `~/.omp/skills/<skill>/.env` are dropped: omp does not read them and publication never creates that folder.

Rejected: editing generated copies; changing the canonical scripts (moves other tools); reading only the new place (keys in the older global file stop being found).

## Related Code Files
Modify: the four adapter files and `tests/adapters/contracts.test.mjs`. Regenerate: 8 omp files (resolver, scripts README, 6 skill scripts), 7 pi files (resolver, 5 skill scripts, `env-loader.js`) and `build-manifest.json`, `build-manifest-omp.json`, `build-manifest-pi.json`. Create and delete: none.

## Implementation Steps
1. Add the regressions to `contracts.test.mjs` for `materialize('omp')` and `materialize('pi')`: `EVCRATE_TEST_PYTHON || 'python3'` with `-S`; temporary `HOME` and `USERPROFILE`; `PYTHONUTF8=0`, `PYTHONIOENCODING` removed; a made-up unset variable; ASCII values; plain lookups only (status symbols still crash captured output until phase 8). Every run starts in a temporary project holding `.git`, or in a folder under the temporary HOME, so the root search never reaches the real profile.
2. Resolver cases: with `--skill demo` and a different value in all four user files, the top file wins; remove it and repeat down the table. `~/.omp/skills/.env` and `~/.pi/skills/.env` are not found. A project file beats all user files. In a repository-less folder under HOME with both global files, `agent` wins.
3. Import case: copy the projected scripts to `<HOME>/.omp/agent/evcrate/scripts` (pi: `.pi/…`), run `check_centralized_resolver()` of the projected `ai-multimodal/scripts/check_setup.py` through `runpy` with `PYTHONUTF8=1`, expect the "can be imported" line.
4. Loader cases: copy the projected pi skills to `<HOME>/.pi/agent/skills`, then to `<project>/.pi/agent/skills`. Load the three Python loaders and the gemini fallback (resolver absent) with stand-in `dotenv` and `google.genai` modules on `PYTHONPATH`, and `env-loader.js` with `node`. Cases: key only in `~/.pi/agent/.env`; only in `~/.pi/.env`; both (`agent` wins); skills `.env` above both; in the project install, `<project>/.pi/.env` above the user files.
5. Text checks: no generated omp or pi file except `resolve_env.py` contains `~/.omp/.env` or `~/.pi/.env`, and no generated omp or pi Python file joins HOME to `.omp/scripts` or `.pi/scripts`.
6. See them fail, then change the adapters.
7. `npm run build`, `npm run distribute:build`, `npm run generate:manifests`, `npm run generate:registry`; check the changed files.

## Tasks
- [ ] <!-- evcrate-task:win-omp-pi-lookup --> Read omp and pi user settings from the agent folder

```evcrate-tasks
[
  {
    "id": "win-omp-pi-lookup",
    "title": "Read omp and pi user settings from the agent folder",
    "blocked_by": ["win-listing-output"],
    "allowed_files": [
      "src/adapters/omp/commands.ts", "src/adapters/omp/hooks.ts",
      "src/adapters/pi/transforms.ts", "src/adapters/pi/resources.ts",
      ".evcrate/source/.omp/evcrate/scripts/resolve_env.py",
      ".evcrate/source/.omp/evcrate/scripts/README.md",
      ".evcrate/source/.omp/skills/ai-multimodal/scripts/check_setup.py",
      ".evcrate/source/.omp/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.omp/skills/databases/scripts/db_migrate.py",
      ".evcrate/source/.omp/skills/databases/scripts/db_performance_check.py",
      ".evcrate/source/.omp/skills/devops/scripts/docker_optimize.py",
      ".evcrate/source/.omp/skills/xlsx/recalc.py",
      ".evcrate/source/.pi/agent/evcrate/scripts/resolve_env.py",
      ".evcrate/source/.pi/agent/skills/ai-multimodal/scripts/check_setup.py",
      ".evcrate/source/.pi/agent/skills/ai-multimodal/scripts/gemini_batch_process.py",
      ".evcrate/source/.pi/agent/skills/ai-multimodal/scripts/document_converter.py",
      ".evcrate/source/.pi/agent/skills/ai-multimodal/scripts/media_optimizer.py",
      ".evcrate/source/.pi/agent/skills/repomix/scripts/repomix_batch.py",
      ".evcrate/source/.pi/agent/skills/docs-seeker/scripts/utils/env-loader.js",
      ".evcrate/build-manifest.json", ".evcrate/build-manifest-omp.json", ".evcrate/build-manifest-pi.json",
      "tests/adapters/contracts.test.mjs"
    ],
    "constraints": ["Change behaviour through the adapters; generated copies come from the generators", "Leave the canonical .claude tree and other tools' output unchanged", "Tests use made-up .env files under temporary folders and never read a real one", "Do not run generate:all or build:vscode-companion unless the local Node major is the committed one", "Leave artifacts/extracted-candidate as it is"],
    "acceptance": ["The omp and pi resolvers read the four user locations in the table order, and the agent file wins over the older one from any folder", "The four standalone pi loaders and the pi gemini fallback find a key in ~/.pi/agent/.env and still find one in ~/.pi/.env", "Project files still win over user files", "omp skill scripts import the published resolver", "No omp or pi text tells a user to put a key in the older location", "The regressions fail without the fix", "Regeneration changes only the 15 named generated files and three build manifests", "test:adapters passes on Windows and Linux"],
    "verification": ["npm run build", "npm run distribute:build", "npm run generate:manifests", "npm run generate:registry", "npm run distribute:check", "npm run release:check", "npm run check:vscode-companion", "npm run test:adapters on Windows and Linux", "git status --porcelain"]
  }
]
```

## Success Criteria
A key saved in `~/.omp/agent/.env` or `~/.pi/agent/.env` is found by that tool's resolver and skill scripts, the four standalone pi loaders included.

## Risk Assessment
- On every operating system, a key kept only in `~/.omp/skills/.env` or `~/.omp/skills/<skill>/.env` is no longer found; move it under `~/.omp/agent/skills/`.
- A key in both global files now comes from the `agent` one.
- With a user install present, omp skill scripts now use the resolver, as pi and Claude do. A home-installed skill run inside a project then checks that project's `.omp` `.env` files before `~/.omp/agent/.env`.
- A canonical edit to a rewritten loader line stops the build until its anchor is updated.
- Moved config folders (`PI_CODING_AGENT_DIR`, `PI_CONFIG_DIR`, omp profiles) are not followed; the copies use default paths, as before.
- Installed copies keep the old behaviour until the next publish or install.
- The adapter change was not tried in advance. If regeneration touches anything else, stop and report.
- Rollback: revert the commit.

## Security Considerations
`.env` files hold secrets. No value is logged or moved; `--show-hierarchy` still lists paths only.

## Next Steps
[Phase 10](phase-10-copilot-shared-code.md).
