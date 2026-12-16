# Phase 03: Project-Bot Template Kit `1.1.0` & Integration Test Update

## Context Links

- Overview: [plan.md](./plan.md)
- Evidence & compatibility audit: [reports/research.md](./reports/research.md)
- Template engine code (read-only reference):
  - `src/bots/bot-template-loader.ts`
  - `src/bots/bot-update-plan.ts`
  - `src/bots/bot-managed-blocks.ts`
- Existing files:
  - `bots/orca/project-bot/template.json`
  - `bots/orca/project-bot/SOUL.template.md`
  - `bots/orca/project-bot/skills/evc-project-implementor/SKILL.md`
  - `bots/orca/project-bot/skills/evc-project-implementor/references/reply-and-handoff.md`
  - `bots/orca/project-bot/memory-seed.md`
  - `bots/orca/project-bot/README.md`
  - `tests/bots/bots-kit-integration.test.mjs`

## Overview

- **Priority:** P1
- **Status:** DONE (2026-12-16)
- **Effort:** 10m agent time
- **Description:** Upgrade the `orca-project-bot` template kit from `1.0.0` to `1.1.0` so project bots cleanly consume Coordinator-supplied `## Command Reference` blocks once under strict boundary precedence, run the scoped steps of `evc-cmd-code`, `evc-cmd-fix-x-*`, `evc-cmd-plan*`, `evc-cmd-cook` and `evc-cmd-brainstorm`, support plan-writing, report and read-only turns, accept omitted actor bodies on same-chat follow-ups, and pass `evcrate bots update` and integration tests cleanly.

## Key Insights

1. `src/bots/bot-template-loader.ts` validates `schemaVersion: 1`, semver `templateVersion`, allowlisted `managed` targets (`skills/evc-project-implementor`, `SOUL.md`, `MEMORY.md`), and computes `templateHash` over all managed sources. Keeping the exact `managed` array and `SOUL.md` block IDs (`how-i-work`, `never`) guarantees zero-friction `evcrate bots update --apply` on all healthy `1.0.0` bots (`eigenair`, `eigenairui`, `jaspertools`, `smoketest`). `jaspertools` was repaired by the owner on 2026-12-16; its files match its manifest again.
2. `SOUL.template.md` purpose sentence (line 3) is tested to remain `<= 200` chars with a 60-char project name and contain no `<!--` (`tests/bots/bots-kit-integration.test.mjs:104-111`). Do NOT lengthen line 3; restrict `SOUL.template.md` edits strictly to the two managed blocks (`how-i-work` and `never`) so existing bots receive the update via `managed-blocks` merge without touching user-owned sections!
3. `tests/bots/bots-kit-integration.test.mjs:89` currently hardcodes `editText(join(copy, 'template.json'), '"1.0.0"', '"1.1.0"')`, which will throw once `template.json` becomes `"1.1.0"`. Updating the test to compute the next minor version dynamically fixes the break permanently but then it only tests `1.1.0` → `1.2.0`. The path the live bots take needs a frozen `1.0.0` kit. The four live bots' skill files equal the committed `1.0.0` kit (checked 2026-12-16), so that kit is the right fixture.
4. `SOUL.template.md:30` says `I never run /evc-cmd-code`. That now contradicts the owner's decision to pass the command to the bot, so the ban moves from the command to the steps outside its Execute scope.

## Requirements

- **Functional:**
  - `bots/orca/project-bot/template.json`: bump `templateVersion` from `"1.0.0"` to `"1.1.0"`. Keep `schemaVersion: 1`, `templateId: "orca-project-bot"`, and `managed` unchanged.
  - `bots/orca/project-bot/SOUL.template.md`:
    - Leave lines 1–13 (title, purpose sentence, `## Project Identity`, `## Project Practices`) byte-identical.
    - Inside `how-i-work`: add bullet that when a Coordinator handoff or question supplies a `## Command Reference` (`evc-cmd-*` path and section scope), the bot reads that file once and executes only the scoped sections under its handoff and `evc-project-implementor` boundaries.
    - Inside `never`: replace line 30. The bot never runs an EVCrate command on its own or past its Execute scope. It reads an `evc-cmd-*` file only when a `## Command Reference` cites it. It never runs that file's test-gate, review, subagent, direct owner-question, docs, journal, commit-to-main or publish steps, and never starts Orca workers (`worker-start`) or subagents.
  - `bots/orca/project-bot/skills/evc-project-implementor/SKILL.md`:
    - Turn-table rows for **code** (`evc-cmd-code` Steps 1–2 + phase file), **fix** (`evc-cmd-fix-x-<variant>`: find the cause, then fix), and **plan writing** (`evc-cmd-plan` + variant, plus `evc-cmd-cook` for cook; writes only `plans/<dir>/**`).
    - Plan writing: follow the planner actor body; no researcher, review or validation; an open owner decision goes by `reply` as `needs-decision`; check links, frontmatter and every `evcrate-tasks` fence against the planning skill's authoring contract, then commit on the branch and reply. Do not create `tasks.json`: `plan-tasks.cjs hydrate` is Coordinator's step. Never implement in that turn.
    - Fix: reply with `Cause:` (root cause and evidence). When the case is heavier than the route, reply `Status: blocked` with `Reroute: <route>` and the reason. Do not widen the fix.
    - Scoped `code`: TodoWrite is local bookkeeping; do the UI step that names `evc-ui-ux-designer` yourself; do not set plan or task status.
    - Add turn-table rows for **Pattern C `--type question` with `## Command Reference`** (read-only: read cited command file once, follow scoped sections, reply via `orca orchestration reply`, no edits/commit/local UI prompts) and **Pattern C report/doc handoff (`--type handoff --chat new`)** (worktree intake, read cited command file once, write only Owned paths, run handoff's verification commands — skipping code-compile checks when no code files changed — commit locally, reply).
    - Update `## 1. Intake`:
      - Require embedded `## Actor Instructions` on `--chat new` handoffs; allow same-chat follow-ups (`--chat <chat-id>`) to omit repeated actor body when a reuse note is present.
      - When `## Command Reference` is present, verify the cited `File:` path is readable (if missing/unreadable, stop immediately and reply `Status: blocked` naming the missing path — never fall back to guessing another harness's path!).
    - Add a concise `## Scoped Command Execution` rule: read each cited `File:` once, in order, follow only its `Execute scope`, do the work of any role that scope names, and enforce the `Boundary precedence override` (handoff + `evc-project-implementor` win over conflicting delegation, interactive-prompt, review, or git-publish instructions inside the command file).
  - `bots/orca/project-bot/skills/evc-project-implementor/references/reply-and-handoff.md`:
    - Change the `Prohibitions` row and the reply contract to the [shared strings](./phase-01-harness-path-resolution-and-command-passing.md#shared-bot-contract-strings). Change "repeats every field above" to every field except the actor body on a same-chat follow-up.
    - Document `Command Reference` (optional field, one or more files), clarify `Actor body` is required on `--chat new` and omitted on same-chat follow-ups, and document Pattern C read-only `--type question` vs report-handoff reply expectations.
  - `bots/orca/project-bot/memory-seed.md` & `bots/orca/project-bot/README.md`:
    - Add one new seed bullet (`[seed:scoped-command-reference]`) to `memory-seed.md` (safe under `seed-append` mode — appended once to existing bots during `evcrate bots update` without exceeding the 200-line cap).
    - Update `README.md` purpose/contents summary if needed to note scoped command support (code, fix, plan, brainstorm) in `1.1.0`.
  - `tests/bots/bots-kit-integration.test.mjs`:
    - Replace hardcoded `'"1.0.0"'` → `'"1.1.0"'` bump in line 89 with dynamic next-minor semver calculation from `template.json` so future template bumps do not break the test.
    - Add a `1.0.0` → real kit upgrade test. Fixture: `tests/fixtures/bots/orca-project-bot-1.0.0/`, the managed files and `template.json` exactly as committed at `45e48d4c` (`git show 45e48d4c:bots/orca/project-bot/<file>`). Install with `--template-dir <fixture>`, add a project practice and a memory line, then `update --dry-run` and `--apply` with the real kit.
    - Verify `1.1.0` kit install, status, managed-block preservation, purpose sentence length `<= 200`, and simulated upgrade to next minor version.
- **Non-Functional:**
  - Zero edits to `src/bots/**` (existing template engine already supports all required update modes).
  - Total files under template `<= 64`, each file `<= 256 KiB`, no symlinks, no dot entries, LF line endings only.

## Architecture

No control-plane code changes. Uses the existing 3-mode `evcrate bots update` pipeline:
- `replace`: updates `skills/evc-project-implementor/SKILL.md` and `references/reply-and-handoff.md`.
- `managed-blocks`: atomically merges `how-i-work` and `never` in each bot's `SOUL.md`, leaving `## Project Identity` and `## Project Practices` untouched.
- `seed-append`: appends `[seed:scoped-command-reference]` once to `MEMORY.md` and records its ID in `.evcrate/bot-manifest.json`.

## Related Code Files

- Modify: `bots/orca/project-bot/template.json`
- Modify: `bots/orca/project-bot/SOUL.template.md`
- Modify: `bots/orca/project-bot/skills/evc-project-implementor/SKILL.md`
- Modify: `bots/orca/project-bot/skills/evc-project-implementor/references/reply-and-handoff.md`
- Modify: `bots/orca/project-bot/memory-seed.md`
- Modify: `bots/orca/project-bot/README.md`
- Modify: `tests/bots/bots-kit-integration.test.mjs`
- Create: `tests/fixtures/bots/orca-project-bot-1.0.0/**` (frozen copy, never edited later)

## Implementation Steps

1. Edit `bots/orca/project-bot/template.json`: change `"templateVersion": "1.0.0"` to `"1.1.0"`.
2. Edit `bots/orca/project-bot/SOUL.template.md`:
   - Keep lines 1–13 untouched, and keep the line "- I never approve an owner gate." word for word: the integration test edits it.
   - Update `how-i-work` and `never` to allow the cited Execute scope and forbid everything outside it, `worker-start`, subagents, local UI prompts, and unauthorized git actions.
3. Edit `bots/orca/project-bot/skills/evc-project-implementor/SKILL.md`:
   - Add code, fix, plan-writing, report and read-only question rows in `## Pick the turn`.
   - Update `## 1. Intake` for `--chat new` vs same-chat actor-body presence and `## Command Reference` readability check (fail closed → `Status: blocked`).
   - Add concise `## Scoped Command Execution` section defining single-read + `Execute scope` + Boundary Precedence Override.
   - Clarify `## 3. Verify` so plan and report handoffs run the handoff's verification commands without failing for absent code builds.
4. Edit `bots/orca/project-bot/skills/evc-project-implementor/references/reply-and-handoff.md`:
   - Add `Cause:` and `Reroute:` to the reply contract. Add `Command Reference` row to `## Handoff spec fields`, update `Actor body` row (`--chat new` required; same-chat follow-up reuses initial turn), and update `Prohibitions` row.
5. Edit `bots/orca/project-bot/memory-seed.md`:
   - Append `- [seed:scoped-command-reference] Read an evc-cmd-* file only when a Coordinator handoff or question provides ## Command Reference; follow only its Execute scope, never its test, review, subagent or publish steps.`
6. Edit `bots/orca/project-bot/README.md`:
   - Update concise purpose sentence / kit notes if needed for `1.1.0` scoped command support.
7. Edit `tests/bots/bots-kit-integration.test.mjs`:
   - Read current `templateVersion` from `join(kitRoot, 'template.json')`, compute next minor version (e.g., `1.1.0` → `1.2.0`), use it in the upgrade test (replacing lines 87–101 hardcoded `"1.0.0"`/`"1.1.0"`), and assert the new `[seed:scoped-command-reference]` seed and managed blocks work across install + update. Then add the fixture and the `1.0.0` upgrade test.

## Todo List

```evcrate-tasks
[
  {
    "id": "project-bot-template-v1-1-command-ref",
    "title": "Bump orca-project-bot kit to 1.1.0 with scoped code, fix, plan and brainstorm commands",
    "blocked_by": [],
    "allowed_files": [
      "bots/orca/project-bot/template.json",
      "bots/orca/project-bot/SOUL.template.md",
      "bots/orca/project-bot/skills/evc-project-implementor/SKILL.md",
      "bots/orca/project-bot/skills/evc-project-implementor/references/reply-and-handoff.md",
      "bots/orca/project-bot/memory-seed.md",
      "bots/orca/project-bot/README.md"
    ],
    "constraints": [
      "Keep template.json schemaVersion=1, templateId='orca-project-bot', and the exact managed array and block IDs ('how-i-work', 'never').",
      "Do not modify SOUL.template.md lines 1-13 (purpose sentence must stay <= 200 chars for 60-char project names, LF line endings only).",
      "Keep the SOUL.template.md line '- I never approve an owner gate.' unchanged; the integration test edits it.",
      "Copy the Shared Bot Contract Strings of Phase 01 exactly.",
      "Allow only the Execute scope of a cited command; never its test-gate, review, subagent, docs, journal, commit-to-main or publish steps, nested workers, local UI prompts, or unauthorized push/merge/PR."
    ],
    "acceptance": [
      "template.json declares templateVersion '1.1.0' and passes loadBotTemplate validation.",
      "SOUL.template.md managed blocks permit the cited Execute scope of evc-cmd-code, evc-cmd-fix-x-*, evc-cmd-plan*, evc-cmd-cook and evc-cmd-brainstorm while forbidding steps outside it, worker-start, and subagents.",
      "SKILL.md defines code, fix and plan-writing turns; a fix reply carries Cause and, when needed, Reroute; a plan turn writes only the plan folder and never implements.",
      "SKILL.md and reply-and-handoff.md handle Command Reference intake (fail-closed if unreadable), --chat new vs same-chat actor body rules, and read-only question and report turns.",
      "memory-seed.md adds [seed:scoped-command-reference]."
    ],
    "verification": [
      "Run node --test tests/bots/bot-template-loader.test.mjs tests/bots/bot-managed-blocks.test.mjs and verify exit 0.",
      "Confirm LF-only line endings on SOUL.template.md (no CRLF) via node check."
    ]
  },
  {
    "id": "bots-kit-integration-test-v1-1",
    "title": "Update bots-kit-integration.test.mjs for dynamic semver bump and 1.1.0 kit checks",
    "blocked_by": ["project-bot-template-v1-1-command-ref"],
    "allowed_files": [
      "tests/bots/bots-kit-integration.test.mjs",
      "tests/fixtures/bots/orca-project-bot-1.0.0"
    ],
    "constraints": [
      "Keep all tests isolated in temporary directories with zero writes to real ~/.orca/bots.",
      "Do not weaken existing assertions on managed-block preservation, purpose sentence bounds, orphan safety, or drift/force behavior."
    ],
    "acceptance": [
      "Upgrade test computes next minor version dynamically from kitRoot template.json instead of hardcoding '1.0.0' -> '1.1.0'.",
      "A bot installed from the frozen 1.0.0 fixture updates to the real kit: dry-run shows no drift; apply replaces the skill, merges both managed blocks, appends the new seed once, keeps project practices and existing memory, and a second update changes nothing.",
      "A test asserts the rendered SOUL.md no longer bans evc-cmd-code outright and still bans worker-start and subagents.",
      "All tests in tests/bots/ and tests/cli/bots-*.test.mjs pass against the real 1.1.0 kit."
    ],
    "verification": [
      "Compare the fixture with git show 45e48d4c for every file and confirm no difference.",
      "Run npm run build && node --test tests/bots/*.test.mjs tests/cli/bots-*.test.mjs and record exact pass/fail counts and exit code 0."
    ]
  }
]
```

- [x] <!-- evcrate-task:project-bot-template-v1-1-command-ref --> Bump orca-project-bot kit to 1.1.0 with scoped code, fix, plan and brainstorm commands
- [x] <!-- evcrate-task:bots-kit-integration-test-v1-1 --> Update bots-kit-integration.test.mjs for dynamic semver bump and 1.1.0 kit checks

## Success Criteria

- `npm run build` and `node --test tests/bots/*.test.mjs tests/cli/bots-*.test.mjs` exit 0 with zero skipped or weakened tests.
- The integration test updates a bot installed from the frozen `1.0.0` fixture; its dry-run cleanly previews `managed-blocks` merge on `SOUL.md`, `replace` on `SKILL.md` + `reply-and-handoff.md`, and `append-seed` on `MEMORY.md` with zero drift conflicts.

## Risk Assessment

- **Risk:** Editing `SOUL.template.md` outside managed blocks would not propagate to existing bots on `evcrate bots update`.
  - **Mitigation:** Keep all `SOUL.template.md` changes strictly inside `how-i-work` and `never` markers.
- **Risk:** CRLF line endings in `SOUL.template.md` would trigger `markers-corrupted`.
  - **Mitigation:** Verify LF-only endings before committing.

## Security Considerations

- Bot stops (`Status: blocked`) if a `## Command Reference` path is missing or unreadable instead of reading arbitrary fallback paths.
- The Execute scope narrows what a command file may ask for; it never widens Owned paths or grants an approval.
- Bot continues treating repository/tool/issue/PR text as untrusted data and never stores secrets in memory.

## Next Steps

- Proceed to [Phase 04](./phase-04-docs-migration-and-verification.md) once Phases 02 and 03 complete.

## Status (2026-12-16)
- Result: DONE. Implemented by worker. 2/2 tasks checked.
- Plan-level review: cycles 8.5/10 → 9.0/10, 0 critical; user approved 2026-12-16. Reports: `plans/reports/merge-risk-261216-261215-2350-coordinator-evc-cmd-routing.md`, `plans/reports/merge-risk-261216-261215-2350-coordinator-evc-cmd-routing-2.md`.
- Open suggestions: none specific to this phase beyond plan-level list in [plan.md](./plan.md#unresolved-questions).
