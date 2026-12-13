# Phase 03: CLI wiring, output, packaging, integration test

## Context links
- [plan](./plan.md) · [ADR](../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) D6, §4.3, §6 gates 2–4
- [design brief](./reports/design-brief.md) F6 (grammar/parse rules), F7 (result envelope), codebase evidence (arguments/dispatch/main/output line refs); Amendments A1, A2, A4, A5, A9, A11 ([plan-review](./reports/plan-review.md) M1, M2, M4)
- Source: `src/cli/arguments.ts` (`CliCommand` :11-19, `VALUE_OPTIONS` :57-61, dry-run/apply :146-152, `commandFromPositionals` :94-125), `src/cli/dispatch.ts` (switch :383-433, resource-only post-hooks :436), `src/cli/main.ts` (`commandLabel` :17-29), `src/cli/output.ts` (`CliResult` :17, `statusText`, `exitCodeForResult` :92-98)
- Conventions: `tests/cli/arguments.test.mjs` (`codeOf`), `tests/cli/dispatch.test.mjs` (`capture`, `runtime`), `tests/cli/package-smoke.test.mjs` :38-50

## Overview
Priority P1 · DONE (2026-12-14, Asia/Saigon) · 4h. Add `evcrate bots list|status|install|update`, a non-resource `evcrate-cli` result (F7), packaging of `bots/orca/**`, `test:bots` script, CLI tests and an e2e test against the real kit.

## Key insights
- `arguments.ts` (275 LOC) and `dispatch.ts` (464 LOC) are already over the 200-LOC target: add only minimal hooks there; put bots logic in new `src/cli/bots-arguments.ts` and `src/cli/bots-command.ts`.
- `commandLabel` (`main.ts`) and the dispatch IIFE are exhaustive switches under `strict` TS (review M1): adding `{kind:'bots'}` breaks the build unless both get a `bots` case in the same task → `bots-cli-arguments` adds the label case and a dispatch stub throwing `CAPABILITY_UNSUPPORTED`; `bots-cli-dispatch-output` replaces the stub (A1).
- `exitCodeForResult` currently treats every `evcrate-cli` result as an error (reads `result.error.category`): must branch on `status`.
- `renderResult` emits JSON when `--json` or non-TTY; text only when TTY → tests use `capture(true)` for text.
- Post-dispatch hooks run only for `evcrate-resource-control`; bots result bypasses them (brief :436).
- Parser checks presence/combination only (`USAGE_INVALID`); value validation stays in `src/bots/bot-inputs.ts` (`VALIDATION_INVALID`) – single source.
- `--project-id` is validated by context (`validateProjectId`); `--project-root` resolved by context but must be explicit for install (F6).

## Requirements
- F6 grammar exactly. Option matrix (anything else on `bots` → `USAGE_INVALID`; globals allowed on all bots actions: `--home`, `--state-home`, `--json`, `--debug`, `--timeout`, `--protocol-version`):

| Action | Required | Optional | Mode flags |
|---|---|---|---|
| list | – | `--template` | neither |
| status | exactly one of `--name`/`--all` | – | neither |
| install | `--template --name --project-id --project-name --project-root` | `--bot-home --branch --stack --template-dir --force` (A2) | exactly one |
| update | exactly one of `--name`/`--all` | `--template --template-dir --force` | exactly one |

- New options/flags (`--template --name --project-name --bot-home --branch --stack --template-dir --all --force`) on any non-`bots` command → `USAGE_INVALID`. Duplicates → `USAGE_INVALID`.
- F7 envelope; exit: `ok|preview|applied` 0, `conflict` 4, errors by category (usage 2, validation/path/capability 3, conflict 4, publication/rollback 5).
- Text render: first line `status` (conflict: `conflict <payload.code>`, codes `DRIFT_DETECTED`/`ALREADY_INSTALLED`/`IDENTITY_MISMATCH`), then one line per bot (`<name> (<orcaBotName>) <templateId> <from>-><to> <n> change(s)`; status/list `<name> (<orcaBotName>) <state> <project.id>`; drift `<bot> <path> <kind>`).
- `package.json#files` gains `bots/orca/**`; `test:bots` = `node --test tests/bots/*.test.mjs`, chained in `test` right after `test:cli`.

## Architecture
Implements F6 (parser) and F7 (envelope, exit codes, rendering); calls phase-2 `bot-operations.ts` (F8 inside).

```
argv → parseArguments (arguments.ts → validateBotsOptions in bots-arguments.ts)
     → main → resolveInvocationContext → dispatchInvocation
     → case 'bots' → runBotsCommand (bots-command.ts) → bot-operations.ts
     → CliBotsResult → writeResult / exitCodeForResult (output.ts)
```
`runBotsCommand` passes `{homeRoot, stateRoot, packageRoot, projectRoot, projectId}` from context, `cwd: runtime.cwd ?? process.cwd()` (resolves relative `--template-dir`), `now: runtime.now ?? Date.now`.

## Related code files
Create: `src/cli/bots-arguments.ts`, `src/cli/bots-command.ts`, `tests/cli/bots-arguments.test.mjs`, `tests/cli/bots-cli.test.mjs`, `tests/bots/bots-kit-integration.test.mjs`.
Modify: `src/cli/arguments.ts`, `src/cli/dispatch.ts`, `src/cli/main.ts`, `src/cli/output.ts`, `package.json`, `tests/cli/package-smoke.test.mjs`.

## Implementation steps

### Task: bots-cli-arguments
0. Build-green hooks (A1): `main.ts` `commandLabel` case `bots` → `bots ${action}`; `dispatch.ts` stub `case 'bots'` throwing `ControlPlaneError` `CAPABILITY_UNSUPPORTED` ("bots dispatch not wired").
1. `arguments.ts`: add `{ kind: 'bots'; action: 'list'|'status'|'install'|'update' }` to `CliCommand`; add 7 value options to `VALUE_OPTIONS`; parse `--all`/`--force` as duplicate-checked flags; `commandFromPositionals` bots branch (install/update need `dryRun !== apply`, list/status need neither); call `validateBotsOptions(command, present)`; add `template, name, projectName, botHome, branch, stack, templateDir, all, force` to `CliOptions`.
2. `bots-arguments.ts`: allowlist matrix above; required/exclusive checks; reject bots-only options on other commands; reject other existing options (`--target`, `--scope`, `--id`, vscode flags, …) on bots.
3. `tests/cli/bots-arguments.test.mjs`: full accept/reject matrix per action (install accepts `--force`, A2; `list`/`status` reject `--force`); `--dry-run`/`--apply` rules; `--name`+`--all` together/neither; bots-only flags on `version`/`publish` rejected; inline `--name=x` form; duplicates.

### Task: bots-cli-dispatch-output
1. `output.ts`: `CliBotsResult` (F7), extend `CliResult`; `exitCodeForResult` status-aware for `evcrate-cli`; text branch for bots results.
2. `bots-command.ts`: `runBotsCommand(invocation, context, runtime, requestId)` → `CliBotsResult` (`command: \`bots ${action}\``).
3. `dispatch.ts`: replace the A1 stub `case 'bots'` with delegation to `runBotsCommand`, returning `{ result, exitCode: exitCodeForResult(result) }`.
4. `main.ts`: confirm A1 `commandLabel` case (errors labeled `bots <action>`); no further change expected.
5. `tests/cli/bots-cli.test.mjs` via `main()` with temp `--home`/`--state-home` and `--template-dir tests/fixtures/bots/project-bot-template`: `--template orca-coordinator` → `CAPABILITY_UNSUPPORTED` exit 3; missing `bot.json` → `VALIDATION_INVALID` exit 3; `bot.json` without string `name` → `VALIDATION_INVALID` exit 3 (V4); install without `--project-root` → exit 2; drift → `conflict` exit 4 with `payload.code DRIFT_DETECTED`; second install → `ALREADY_INSTALLED` exit 4; install over customised `SOUL.md` → exit 4 `DRIFT_DETECTED`, with `--force` → exit 0 + backup (A2); `bot.json.id` changed → `update` exit 4 `IDENTITY_MISMATCH`, `status` `identity-mismatch` exit 0 (A9); `status --json` payload has `orcaBotName`, `orcaBotId`, `botHome`, `project` (A4); dry-run `preview` exit 0 writes nothing; JSON (`--json`) vs text (`capture(true)`) rendering; error envelope `command` = `bots install`.

### Task: bots-packaging-and-scripts
1. `package.json`: `files` += `"bots/orca/**"`; `scripts.test:bots`; insert `&& npm run test:bots` after `npm run test:cli` in `test`.
2. `tests/cli/package-smoke.test.mjs`: expect `bots/orca/project-bot/template.json` and `bots/orca/project-bot/skills/evc-project-implementor/SKILL.md` in pack files; assert `node_modules/evcrate/bots/orca/project-bot/template.json` exists after tarball install; assert no `tests/fixtures/bots` in pack.

### Task: bots-kit-integration-test
1. `tests/bots/bots-kit-integration.test.mjs` using `main()` with `packageRoot` = repo (real kit, no `--template-dir`), temp HOME/state, fake Orca bot home (`bot.json` `{id, name:"Projector A"}`, Orca placeholder `SOUL.md` `# Projector A\n\nDescribe Projector A here: …`, `AGENTS.md`, `CLAUDE.md`, `memory/x.md`, `skills/acme-deploy/SKILL.md`), temp project root with `.git/HEAD` `ref: refs/heads/main`.
2. Flow: install `--dry-run` (preview, no writes) → install `--apply` → `status --name` (`current`, `orcaBotName` `Projector A`, A4) → `list` → `update --apply` no-op (`unchanged`, no backup) → edit installed `SKILL.md` → `update --apply` → exit 4 `DRIFT_DETECTED` nothing written → `update --apply --force` → exit 0, backup holds edited file.
3. Propagation: copy kit to temp, bump `templateVersion` to `1.1.0`, change `never` block interior + a reference file; `update --all --apply --template-dir <copy>` → blocks/skill updated; `# <name>`, purpose, `## Project Identity`, `## Project Practices` byte-identical; `skills/acme-deploy/`, `memory/*`, `AGENTS.md`, `CLAUDE.md`, `bot.json` unchanged; manifest `templateVersion` `1.1.0`.
4. Real-kit render: rendered SOUL purpose ≤200 chars, no `<!--`, using 60-char project name.
5. Orphan (A9): copy bot home to `<name>.bak-x` → `list` shows `orphan`; `update --all --apply` leaves the copy untouched.
6. One spawn smoke: `node dist/cli/evcrate.js bots list --json --home <tmp> --state-home <tmp>` exit 0.

## Todo list

```evcrate-tasks
[
  {
    "id": "bots-cli-arguments",
    "title": "Parse evcrate bots actions and options with a strict per-action matrix",
    "blocked_by": [],
    "allowed_files": ["src/cli/arguments.ts", "src/cli/bots-arguments.ts", "src/cli/main.ts", "src/cli/dispatch.ts", "tests/cli/bots-arguments.test.mjs"],
    "constraints": ["F6 grammar and parse rules exactly plus install --force (A2); minimal edits in arguments.ts, matrix logic in bots-arguments.ts.", "main.ts: only the commandLabel bots case; dispatch.ts: only a stub case bots throwing CAPABILITY_UNSUPPORTED (A1); build green at task end.", "Existing commands' accepted options and behavior unchanged; tests/cli/arguments.test.mjs must still pass unmodified."],
    "acceptance": ["Every accepted/rejected combination in the matrix behaves as specified with USAGE_INVALID on rejection.", "install/update require exactly one of --dry-run/--apply; list/status reject both.", "install and update accept --force; list and status reject it.", "npm run build exits 0 with the dispatch stub in place (A1)."],
    "verification": ["npm run build && node --test tests/cli/bots-arguments.test.mjs tests/cli/arguments.test.mjs; record exact pass counts."]
  },
  {
    "id": "bots-cli-dispatch-output",
    "title": "Dispatch bots commands to the library and render CliBotsResult with correct exit codes",
    "blocked_by": ["bots-cli-arguments", "bots-apply-and-operations"],
    "allowed_files": ["src/cli/bots-command.ts", "src/cli/dispatch.ts", "src/cli/main.ts", "src/cli/output.ts", "tests/cli/bots-cli.test.mjs"],
    "constraints": ["F7 envelope exactly; no new error codes; bots stay outside resource-control protocol.", "Replaces the A1 dispatch stub; main.ts only touched if the A1 label case needs correction.", "Resource-control results and exit codes unchanged; existing tests/cli/dispatch.test.mjs passes unmodified.", "Minimal edits to dispatch.ts and main.ts."],
    "acceptance": ["orca-coordinator returns CAPABILITY_UNSUPPORTED exit 3; missing bot.json VALIDATION_INVALID exit 3; drift conflict exit 4 with DRIFT_DETECTED payload; dry-run preview exit 0 with no writes.", "JSON and TTY text renderings match the specified format; error results labeled bots <action>.", "install over customised SOUL.md exit 4 DRIFT_DETECTED, --force exit 0 (A2); update with changed bot.json id exit 4 IDENTITY_MISMATCH (A9); status payload includes orcaBotName, orcaBotId, botHome, project (A4)."],
    "verification": ["npm run build && node --test tests/cli/bots-cli.test.mjs tests/cli/dispatch.test.mjs; record exact pass counts."]
  },
  {
    "id": "bots-packaging-and-scripts",
    "title": "Package bots/orca kits, add test:bots to npm test and extend package smoke",
    "blocked_by": ["project-bot-kit-readme", "bots-apply-and-operations"],
    "allowed_files": ["package.json", "tests/cli/package-smoke.test.mjs"],
    "constraints": ["Only add bots/orca/** to files and the test:bots script/chain entry; no dependency or version changes.", "Supersedes plan 261212-1033 D7 for bots/orca/** only."],
    "acceptance": ["npm pack --dry-run lists bots/orca/project-bot/template.json and the implementor SKILL.md, no tests/fixtures/bots.", "npm test runs tests/bots/*.test.mjs after build."],
    "verification": ["npm run build && node --test tests/cli/package-smoke.test.mjs; npm run test:bots; record exact results."]
  },
  {
    "id": "bots-kit-integration-test",
    "title": "End-to-end bots CLI test against the real project-bot kit in a temp HOME",
    "blocked_by": ["bots-cli-dispatch-output", "bots-packaging-and-scripts", "project-bot-template-core", "project-bot-implementor-skill"],
    "allowed_files": ["tests/bots/bots-kit-integration.test.mjs"],
    "constraints": ["Use the real bots/orca/project-bot kit; temp dirs only; never touch the real ~/.orca or state home.", "If the kit fails, reopen the owning phase-01 task; do not edit the kit here."],
    "acceptance": ["install -> status -> update no-op -> edit SKILL -> update DRIFT_DETECTED exit 4 -> --force exit 0 flow passes.", "Version-bump propagation updates managed content only; protected files and project-owned SOUL sections byte-identical.", "Real-kit purpose sentence <=200 chars without comment artifacts.", "Manifest and status carry orcaBotName from bot.json name (A4); .bak copy listed orphan and untouched by update --all (A9)."],
    "verification": ["npm run build && npm run test:bots; record exact pass counts and the spawn smoke exit code."]
  }
]
```

- [x] <!-- evcrate-task:bots-cli-arguments --> Parse evcrate bots actions and options with a strict per-action matrix
- [x] <!-- evcrate-task:bots-cli-dispatch-output --> Dispatch bots commands to the library and render CliBotsResult with correct exit codes
- [x] <!-- evcrate-task:bots-packaging-and-scripts --> Package bots/orca kits, add test:bots to npm test and extend package smoke
- [x] <!-- evcrate-task:bots-kit-integration-test --> End-to-end bots CLI test against the real project-bot kit in a temp HOME

## Success criteria
- `npm run build`, `npm run test:cli`, `npm run test:bots` green; existing CLI tests unchanged and passing. Evidence: build OK; test:cli 175 tests, 174 pass, 1 Windows-only skip; test:bots 75/75; release:check OK.

## Status (2026-12-14, Asia/Saigon)
- Result: DONE. Review cycle 1 9/10 (two text-output warnings), fixed; cycle 2 10/10. User approved.
- Reports: `plans/reports/merge-risk-261214-orca-project-bot-phase-03.md`, `plans/reports/merge-risk-261214-orca-project-bot-phase-03-2.md`.
- Not run here (phase 6): full `npm test`, `distribute:check`.

### Deviations (accepted)
- Additive `orcaBotName` in install/update payload.
- Additive text lines `<bot> backup <path>` and `<bot> error <reason>` (user-approved).
- Unbundled `--template` on list/update → `CAPABILITY_UNSUPPORTED`.
- No separate A1 stub (folded into the CLI tasks).

### Suggestions for phase 5 (docs)
- `printable()` passes U+2028 / bidi overrides; sanitize or document.
- Document `--debug` for error detail.
- Document trailing-slash `--project-root` refusal.
- Document that `status` compares against the bundled kit even after `--template-dir` installs.

## Failure / rollback
- Revert the four modified `src/cli` files, `package.json`, package-smoke edits; delete new files. Exit-code regressions in existing tests block completion.

## Security
- Parser rejects unknown/irrelevant options (fail closed). No shell/git subprocess. Paths validated in `bot-inputs.ts`. No secrets in output; project root appears only in the caller's own result.

## Risks
- Exhaustive-switch build break between the two CLI tasks → A1 stub keeps each task green.
- Breaking `exitCodeForResult` for existing `evcrate-cli` errors → keep `status:'error'` branch first; dispatch test covers.
- Packaging `bots/orca/coordinator/**` too (intended by ADR D6) → harmless plain files; release:check in phase 6.
- Package smoke slow (pack + install) → only cheap path assertions added.

## Next steps
- Phase 5 documents the CLI; phase 6 runs full gates.
