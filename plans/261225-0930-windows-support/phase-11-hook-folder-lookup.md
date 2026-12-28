# Phase 11: Hook folder lookup

## Context Links
- [Overview](plan.md) · [Phase 14](phase-14-gemini-fallback-precedence.md) · [Phase 05](phase-05-windows-terminal-tests.md) · [Phase 12](phase-12-docs-validator-paths.md)
- `.evcrate/source/.claude/hooks/dev-rules-reminder.cjs` (canonical, unchanged)
- `src/adapters/{copilot,omp}/hooks.ts`, `tests/adapters/dev-rules-reminder.test.mjs`

## Overview
Priority P2 · pending. Runs after phase 5 and before phase 12. The Copilot and omp reminder hooks must look where publication puts the files, on every operating system.

## Key Insights (measured at c869bbb4, sandbox publications)
- Copilot publishes workflows to `.copilot/evcrate/workflows`, at home and in a project. omp publishes them to `~/.omp/agent/evcrate/workflows` at home and `.omp/evcrate/workflows` in a project; its home skills are in `~/.omp/agent/skills`.
- The generated reminder looks in `.copilot/workflows` and `.omp/workflows`, at home and in the project (lines 46-47). The omp copy also looks in `~/.omp/skills/.venv` (line 63) and names that folder on Windows (line 73).
- Run from a publication, the Copilot and omp reminders printed no workflow line, at home or in a project. The pi reminder printed it in both.
- The project lookup (line 46) has the same cause as line 47, so it is fixed with it.
- Cause: the joins `path.join(<base>, '.claude', …)` fall to the generic folder rename, while the returned strings are already mapped to the published paths.
- The shared resource root is read only for `.pi`, so these folder lookups are the only way Copilot and omp find the files.
- The skills venv lookup was read from the code and the published layout; it was not run.

## Requirements
- Copilot and omp reminders name the published workflow file, at home and in a project.
- The omp reminder finds the home venv in `~/.omp/agent/skills/.venv` and names that path on Windows and Linux.
- No other generated text changes. The canonical `.claude` hook stays as it is.

## Architecture
In each adapter, for `dev-rules-reminder.cjs` only, rewrite the canonical joins before the generic rename:

| Canonical lookup | Copilot | omp |
|---|---|---|
| project `workflows` | `.copilot/evcrate/workflows` | `.omp/evcrate/workflows` |
| home `workflows` | `.copilot/evcrate/workflows` | `.omp/agent/evcrate/workflows` |
| home venv and its Windows string | unchanged (`.copilot/skills`) | `.omp/agent/skills` |

This change was tried in a temporary clone: regeneration changed two hooks and three build manifests, all four Copilot and omp cases printed the line, and `distribute:check`, `release:check` and `check:vscode-companion` passed.

## Related Code Files
Modify: the two adapters and the reminder test. Regenerate: the Copilot and omp hook copies and three build manifests. Create and delete: none.

## Implementation Steps
1. In `dev-rules-reminder.test.mjs`, run the generated Copilot and omp hooks with a made-up home and project laid out as published, setting `HOME` and `USERPROFILE`. Expect the workflow line in all four cases, and the omp home venv path from a made-up interpreter file.
2. See it fail, then change the adapters.
3. `npm run build`, `npm run distribute:build`, `npm run generate:manifests`, `npm run generate:registry`; check the changed files.

## Tasks
- [ ] <!-- evcrate-task:win-hook-folder-lookup --> Look in the published folders from the Copilot and omp reminders

```evcrate-tasks
[
  {
    "id": "win-hook-folder-lookup",
    "title": "Look in the published folders from the Copilot and omp reminders",
    "blocked_by": ["win-gemini-fallback-env"],
    "allowed_files": [
      "src/adapters/copilot/hooks.ts", "src/adapters/omp/hooks.ts",
      ".evcrate/source/.copilot/evcrate/hooks/dev-rules-reminder.cjs",
      ".evcrate/source/.omp/evcrate/hooks/dev-rules-reminder.cjs",
      ".evcrate/build-manifest.json", ".evcrate/build-manifest-copilot.json", ".evcrate/build-manifest-omp.json",
      "tests/adapters/dev-rules-reminder.test.mjs"
    ],
    "constraints": ["Change behaviour through the adapters; generated copies come from the generators", "Leave the canonical .claude tree and other tools' output unchanged", "Tests use made-up files under temporary folders and never read a real profile", "Do not run generate:all or build:vscode-companion unless the local Node major is the committed one", "Leave artifacts/extracted-candidate as it is"],
    "acceptance": ["The Copilot and omp reminders name the published development-rules.md at home and in a project", "The omp reminder names ~/.omp/agent/skills/.venv when that venv exists, in the Windows and the Linux form", "The regression fails without the fix", "Regeneration changes only the two named hooks and three build manifests", "test:adapters passes on Windows and Linux"],
    "verification": ["npm run build", "npm run distribute:build", "npm run generate:manifests", "npm run generate:registry", "npm run distribute:check", "npm run release:check", "npm run check:vscode-companion", "node --test tests/adapters/dev-rules-reminder.test.mjs on Windows and Linux", "npm run test:adapters on Windows and Linux", "git status --porcelain"]
  }
]
```

## Success Criteria
A published Copilot or omp reminder points the agent at files that exist.

## Risk Assessment
- The rewrite matches exact canonical lines; the regression fails if they change.
- Installed copies keep the old behaviour until the next publish or install.
- Rollback: revert the commit.

## Security Considerations
The reminder only names files; it now looks in folders EVCrate manages instead of folders nothing creates.

## Next Steps
[Phase 12](phase-12-docs-validator-paths.md).
