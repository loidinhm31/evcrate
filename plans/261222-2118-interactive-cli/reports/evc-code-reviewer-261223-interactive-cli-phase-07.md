# Code Review: Interactive CLI — Phase 07 (Docs)

- **Reviewer:** `evc-code-reviewer`
- **Plan:** `plans/261222-2118-interactive-cli/plan.md` / `phase-07-docs.md` (`interactive-mode-docs`)
- **Base SHA:** `f891e9497e187573ceb05b01fc13bebfd17b812c`
- **Head SHA:** `84630a30052f6e53a98380e3760b0a4836e7c634` (`feat/interactive-cli`)
- **Score:** **8.5 / 10** (0 Critical, 3 Warnings, 5 Suggestions)
- **Merge Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-phase-07.md` (Overall: **low**)

## Scope & Files Reviewed

9 Markdown files changed (`+313 / -43` lines), matching `phase-07-docs.md` `allowed_files` 1:1. Zero source, test, kit, manifest, or plan files modified.

- `docs/interactive-cli.md` (new, 226 lines)
- `README.md` (`+16 / -7`, 298 lines)
- `docs/code-standards.md` (`+11 / -2`, 559 lines)
- `docs/codebase-summary.md` (`+18 / -6`, 531 lines)
- `docs/orca-bot-architecture.md` (`+11 / -7`, 186 lines)
- `docs/project-changelog.md` (`+9 / -1`, 788 lines)
- `docs/project-overview-pdr.md` (`+9 / -6`, 394 lines)
- `docs/project-roadmap.md` (`+3 / -1`, 248 lines)
- `docs/system-architecture.md` (`+12 / -11`, 792 lines)

Cross-checked read-only against: `src/cli/interactive/*.ts` (all 18 modules), `src/cli/{evcrate,main,arguments,bots-arguments,bots-command,orchestration-command,orchestration-mode-seed,dispatch,output,vscode-settings-registration,vscode-settings-prompt,vscode-companion-installation,vscode-companion-prompt}.ts`, `src/bots/{bot-inputs,bot-manifest,bot-inventory,bot-operations,bot-candidates,bot-template-registry}.ts`, `src/distribution/publication-installed-targets.ts`, `src/errors/control-plane-error.ts`, `tests/cli/{interactive-entry,interactive-menu,interactive-prompts,interactive-bots,interactive-targets,orchestration-command,closed-output-pipe}.test.mjs`, `bots/orca/coordinator/{README.md,template.json}`, `bots/orca/project-bot/{README.md,template.json}`, and `docs/upgrade-backup-and-leftover-guidance.md`.

## Visual Summary

```text
Phase 07 doc updates (f891e949..84630a30)
├── docs/interactive-cli.md (NEW, 226L) ─── canonical guide: menu, keys, new machine, Bots, Targets, orchestration set, exits, platforms
├── README.md (298L < 300) ──────────────── bare evcrate, orca-coordinator install, orchestration set, guide links
├── docs/code-standards.md ──────────────── removes "one-shot", adds bots/orchestration set, 1-line EPIPE rule, menu->main() rule
├── docs/project-overview-pdr.md ────────── FR-4 single commands + interactive mode
├── docs/system-architecture.md (792L<800)─ Coordinator template, orchestration set vs publish, src/cli/ link
├── docs/codebase-summary.md ────────────── Coordinator template, 17 src/bots/ + 18 src/cli/interactive/ + installed targets
├── docs/orca-bot-architecture.md ───────── Coordinator CLI grammar, project:null compat, update --all drift stop [W2: stale 1.1.0]
├── docs/project-changelog.md (788L < 800)─ 2026-12-23 entry covering all 5 required behavior changes
└── docs/project-roadmap.md ─────────────── Interactive CLI IN PROGRESS row + Linux-only / Windows follow-up note
```

## Verification Gates Run

| Check | Result | Evidence |
|---|---|---|
| Line-count limits | PASS | `wc -l`: `README.md` 298 (<300), `docs/system-architecture.md` 792 (<800), `docs/project-changelog.md` 788 (<800) |
| Zero `one-shot` in target docs | PASS | `! grep -n -i 'one-shot' ...` exit 0 |
| Zero unsupported-Coordinator claims | PASS | `! grep -n -i -E 'not bundled\|not an .evcrate bots. template' ...` exit 0 |
| Whitespace / patch hygiene | PASS | `git diff --check f891e949..84630a30` exit 0; `git status --porcelain` clean before reports |
| Added/changed link & anchor check | PASS | 39/39 added or changed links/anchors resolve (0 broken) |
| Phase 7 + Context Pack mandates | PASS | All 6 behavior changes, New machine steps, `update --all` Coordinator drift, older-evcrate `project: null` rejection, `orchestration set` exit 4 conflict, and Windows follow-up documented |

## Critical Issues

None.

## Warnings

### W1. `docs/interactive-cli.md:146` — Incomplete pre-publish backup list omits `.evcrateignore` and project-scope replaced settings/hooks
- **Evidence:** `docs/interactive-cli.md:146` (referenced from `docs/interactive-cli.md:63`) states: *"For the home folder these are `~/.claude/settings.json`, `~/.codex/config.toml`, `~/.codex/hooks.json` and `~/.gemini/config/hooks.json`."* Actual whole-file replacements in `src/cli/interactive/replaced-settings.ts:11-24` (and `README.md:247`, `docs/upgrade-backup-and-leftover-guidance.md:18-26`) also include all target `.evcrateignore` files in HOME and project scopes, plus project-scope `.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.antigravity/hooks.json`, and `.agents/hooks.json`.
- **Concrete failure scenario:** A user publishing to `This project` (step 1 right below line 146) or customizing `.evcrateignore` / project `.antigravity/hooks.json` / `.agents/hooks.json` follows the guide's pre-publish backup step before opening the menu, backs up only the 4 named home files, then skims step 3 and confirms `Publish N harness(es)?`, losing their custom `.evcrateignore` or project hook edits. (Mitigated from Critical because step 3 of the menu prints `replaces your settings file <path>` before confirmation per `src/cli/interactive/publish-summary.ts:86`.)
- **Recommendation:** Add `.evcrateignore` files and project-scope settings/hooks (`.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.antigravity/hooks.json`, `.agents/hooks.json`), and remind readers to check the step-3 summary for the exact replaced paths before answering yes.

### W2. `docs/orca-bot-architecture.md:152` — Edited line still instructs updating project bots to `1.1.0`, contradicting shipped `1.2.0`
- **Evidence:** Phase 7 edited `docs/orca-bot-architecture.md:152` to update the Coordinator kit wording, while keeping: *"Discovery stops on an `outdated` bot, so update project bots to `1.1.0` before the Coordinator sends scoped commands."* In the same sentence it links `bots/orca/coordinator/README.md`, whose line 139 explicitly states *"This needs project-bot template `1.2.0`."* And `bots/orca/project-bot/template.json:4` is `"templateVersion": "1.2.0"`.
- **Concrete failure scenario:** An operator following `docs/orca-bot-architecture.md:152` assumes bots on `1.1.0` satisfy discovery; `evcrate bots status --all` compares `templateHash` against shipped `1.2.0` (`src/bots/bot-inventory.ts:87`), reports those bots as `outdated`, and halts Coordinator discovery.
- **Recommendation:** Change `1.1.0` on `docs/orca-bot-architecture.md:152` to `1.2.0` (or "the current template version (`1.2.0`)"). Full classification of all `1.1.0` vs `1.2.0` passages appears below.

### W3. `docs/interactive-cli.md:107` — `missing` (and `drifted`) bot state descriptions omit unreadable/corrupt manifest and file errors
- **Evidence:** `docs/interactive-cli.md:107` defines `missing` solely as *"EVCrate knows the bot, but its record in the bot folder is gone"*. In `src/bots/bot-inventory.ts:78-80`, `state: 'missing'` is emitted whenever `bot.manifest` is null — including when the bot folder is gone OR `.evcrate/bot-manifest.json` exists on disk but fails parsing/validation (emitting `error: ...`, e.g., corrupt JSON or an older `evcrate` reading a Coordinator manifest, verified in `tests/cli/interactive-menu.test.mjs:224-240`). Likewise `docs/interactive-cli.md:105` defines `drifted` only as local edits, whereas `src/bots/bot-inventory.ts:86` also marks a bot `drifted` when files cannot be read (`error !== undefined`) or `SOUL.md` markers are damaged (`markers-corrupted`).
- **Concrete failure scenario:** A user sees `state: missing` alongside an `error:` line (invalid manifest) and investigates why the manifest file disappeared or attempts to reinstall, instead of fixing/inspecting the unreadable manifest reported on the `error:` line.
- **Recommendation:** Broaden `missing` to *"the bot folder or its record is gone, or its record cannot be read"* and note under `drifted` that damaged `SOUL.md` markers or unreadable files also show as `drifted` (and cannot be overwritten from the menu).

## Suggestions

### S1. `docs/project-changelog.md:13` — `evcrate orchestration set` sets `orca` or `native`, not only `orca`
- **Evidence:** `docs/project-changelog.md:13` says *"New command `evcrate orchestration set` turns on Orca mode without publishing."* `src/cli/orchestration-command.ts:41-52` accepts `--orchestration-mode orca|native` (accurately documented in `README.md:84`, `docs/interactive-cli.md:175`, `docs/system-architecture.md:162`).
- **Failure scenario:** A reader scanning release notes assumes `orchestration set` only enables `orca` mode and runs `publish --apply --orchestration-mode native` unnecessarily to seed `native`.
- **Recommendation:** Reword to *"sets `orca` or `native` mode without publishing."*

### S2. `docs/interactive-cli.md:113-119` — Bot Update prompt naming and No vs Esc distinction
- **Evidence:** `src/cli/interactive/bots-update-flow.ts:75-115` prints normal bots' file lists in step 2, asks `Update N bot(s)?`, prints each edited bot's drift and file list immediately before its own `Overwrite the local edits of <bot-name>?`, marks declined questions as `declined` while continuing to remaining questions, and cancels all bots only on `Esc`/`Ctrl-D`.
- **Failure scenario:** A reader picking an edited bot expects its file list immediately in step 2 or thinks answering `n` to the second question cancels the first group's updates too (when `n` only declines that bot while `Esc` cancels all).
- **Recommendation:** Name `Update N bot(s)?` and clarify that answering no skips only that question, whereas Esc at any question cancels every bot.

### S3. `docs/interactive-cli.md:166` — `Targets -> Orca mode` prompt name and unreadable-folder disabled state
- **Evidence:** `src/cli/interactive/orca-mode-flow.ts:30-51,84` also disables `Orca mode` with `(error PATH_UNSAFE)` or `(error PUBLICATION_FAILED)` when `.evcrate` or the home release marker cannot be read, and asks `Turn on Orca mode?` (`[y/N]`) before running `orchestration set`.
- **Failure scenario:** A user with a broken `~/.evcrate` path or corrupted release marker sees `Orca mode (error PATH_UNSAFE)` and is unsure why it is disabled when a harness was published and no mode file exists.
- **Recommendation:** Clarify wording ("disabled until a harness is published to your home folder, when the file already exists, or when the home folder/marker reports an error") and name `Turn on Orca mode?`.

### S4. `docs/interactive-cli.md:85-88,133,135` — Minor form-rule and dry-run omissions
- **Evidence:** `src/cli/interactive/project-form.ts:10,52` and `src/bots/bot-inputs.ts:68` require `Project id` to start with a letter or digit (<=128 chars), and reject an empty `Default branch` on detached HEAD or linked git worktrees (`.git` file). In `docs/interactive-cli.md:85-88`, "The same setup by command" runs `--dry-run` before `--apply` for `bots install`, but jumps straight to `evcrate publish --apply --target <harness>` without `--dry-run`.
- **Failure scenario:** A reader copying the 4-line command setup runs `publish --apply` without previewing replacements/conflicts first; a reader installing a project bot for a linked worktree hits a validation message on empty branch (harmless because the form re-asks).
- **Recommendation:** Add `evcrate publish --dry-run --target <harness>` above `--apply` in lines 85–88; optionally note starting-character rule on `Project id` and linked-worktree/detached-HEAD branch requirement.

### S5. `docs/interactive-cli.md:216-219` — Additional command-only actions
- **Evidence:** `src/cli/interactive/bot-rows.ts:44` disables `identity-mismatch` in Update, and `src/cli/interactive/bots-install-flow.ts:69-72` allows `--force` install adoption only for a hand-copied Coordinator (not a project bot with custom `SOUL.md`, nor a Coordinator with custom `SOUL.md` alone). Non-interactive VS Code flags and `--home`/`--state-home` are also CLI-only.
- **Failure scenario:** An operator trying to overwrite a project bot's custom `SOUL.md` on install or force-update an `identity-mismatch` bot looks for an option in the menu instead of using the CLI `--force` command.
- **Recommendation:** Mention `--force` for `identity-mismatch` / non-Coordinator install conflicts in "What stays command-only".

## Judgment of Context Pack Reported Points

| Reported Point | Judgment & Severity | Evidence |
|---|---|---|
| **Implementer:** Guide compared with running menu on Linux; VS Code companion question and Windows/macOS statements come from source only | **Accepted with caveat (Low / Verification note, no doc defect)** | Statements accurately match source: `docs/interactive-cli.md:158` matches `src/cli/vscode-settings-registration.ts:102-104`, `src/cli/vscode-companion-installation.ts:386-399`, `src/cli/vscode-*-prompt.ts:16-18`; `docs/interactive-cli.md:226` matches `src/cli/interactive/targets-area.ts:24-28` and `tests/cli/interactive-targets.test.mjs:442-454`. Caveat: `interactive-targets.test.mjs:391-403` exercises only the VS Code settings prompt (companion descriptor absent in mock), and Windows/macOS menu behavior is tested via injected `runtime.platform`, not real OS terminals. Carried into Merge Risk Verification (`decent 👀`). |
| **Implementer:** 102 broken links existed before this phase; added and changed links resolve | **Dismissed (Verified, 0 regressions)** | Automated check across all 9 files confirms **39/39** added/changed links & anchors resolve (0 broken). The **102** broken links are all pre-existing (`codebase-summary.md` 10, `orca-bot-architecture.md` 3, `project-changelog.md` 41, `project-overview-pdr.md` 1, `project-roadmap.md` 41, `system-architecture.md` 6), pointing to archived/removed older plan reports and one pre-existing anchor (`#5-native-command-context`). |
| **Implementer:** Some docs still call `orca-project-bot` `1.1.0` current while `bots/orca/project-bot/template.json` says `1.2.0` | **Warning (W2) on edited line; Low pre-existing drift elsewhere; History passages valid** | Commit `d5e59e225` bumped `bots/orca/project-bot/template.json:4` to `1.2.0` and split skill turns into 4 new references (7 total). See passage breakdown below. |

### `orca-project-bot` `1.1.0` vs `1.2.0` Passage Audit

**Wrong now (present-tense / operational statements outdated vs `1.2.0`):**
- `docs/orca-bot-architecture.md:152` — **Warning (W2, edited in Phase 7):** tells operators to update project bots to `1.1.0` while linking `bots/orca/coordinator/README.md` (which requires `1.2.0`).
- `docs/codebase-summary.md:54` — pre-existing: present-tense table still calls `bots/orca/project-bot/` `1.1.0` with "three references" (now `1.2.0` with seven references).
- `docs/codebase-summary.md:119,126,128,131` — pre-existing: present-tense table lists `template.json` `1.1.0`, cites "Scoped Command Execution" in `SKILL` (moved to `references/scoped-command-execution.md` in `1.2.0`), uses invalid `evcrate bots update --dry-run` (missing `--all`/`--name`), and says live rollout not run (Phase 04 completed live Smokes 1–5 on 2026-12-22).
- `docs/system-architecture.md:184` — pre-existing: present-tense pointer says `` `evcrate bots` template `1.1.0` ``.
- `docs/orca-bot-architecture.md:144-151,182` — pre-existing: describes `1.0.0 → 1.1.0` as the upgrade path (now jumps to `1.2.0` adding 4 reference files), uses invalid `evcrate bots update --dry-run` (line 146), and line 182 says `1.1.0` live turns not yet verified despite `docs/project-roadmap.md:56`.

**Correct history / accurate as written (keep unchanged):**
- `docs/project-changelog.md:16,20` — dated `2026-12-16` historical changelog entry for `1.1.0`.
- `docs/project-roadmap.md:55,56` — dated `DONE` phase rows (`2026-12-16`, `2026-12-22`) accurately recording Phase 03/04 outputs.
- `bots/orca/project-bot/README.md:10` — *"Since template `1.1.0`"* remains accurate for `1.2.0`.
- `bots/orca/coordinator/README.md:139` — already accurate (`1.2.0`).

## Positive Observations

- `docs/interactive-cli.md` is crisp, user-oriented, avoids repetition across other docs (single full description + short links everywhere else), and matches exact CLI/menu strings character-for-character (main menu banner, `Enter: choose  Esc: back`, `Overwrite the local edits of <bot-name>?`, `Turn on Orca mode with this publish?`, `Publish N harness(es)?`, `Recover now?`).
- Strict line budgets honored (`README.md` 298, `docs/system-architecture.md` 792, `docs/project-changelog.md` 788) without truncating unrelated sections.
- Every newly introduced behavior change and safety boundary (`update --all` stopping on Coordinator drift, older-evcrate `project: null` rejection, `orchestration set` exit 4 conflict without touching the file, EPIPE exit preservation, Linux-only `Targets` with Windows follow-up) is consistently stated across the guide, README, architecture docs, standards, and changelog.

## Merge Risk Summary (`--assess-only`)

Full brief in `plans/reports/merge-risk-261223-interactive-cli-phase-07.md`.

**Merge risk: low**

- **Alignment:** decent 👀
- **Impact:** small ✅
- **Verification:** decent 👀
- **Rollback cost:** low ✅
- **Error detection:** N/A ✅

## Unresolved Questions

None.
