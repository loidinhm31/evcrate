# Phase 06 review: kit diff + smoke evidence (2026-12-13)

HEAD `6892966d`, uncommitted tree. Read-only; only this file written.

**Score: 7.5/10. Critical: 0.** Kit diff is sound; fix W3 and W4 before commit. Smoke evidence does not support "phase passed" without an owner waiver (W1).

## Verdict on the open smoke finding (chat-lineage workers)

Kit defect in guidance, **not a commit blocker**: the receipt step stops a `structured` worker on any harness, and the kit never switches backend by itself. But:

- `references/antigravity-cli-surface.md:3` says a standalone terminal coordinator does not inherit `chat_lineage`, and the fallback trigger covers only `agy`. The run saw `omp` and `claude` chat workers after the bot dispatched to that coordinator (cause is inferred, one instance).
- The receipt check runs after launch, so a writer can act before the stop (`evc-git-manager` committed).

Smallest repair, two edits:

1. `antigravity-cli-surface.md:3`: trigger is "a worker of any harness comes up as a chat". Add: "The coordinator stays terminal only until the bot chat dispatches to it. Never `worker-start --terminal` or `dispatch` it from the bot chat; pass later steps with `orca orchestration send --type handoff` (untested) or start a fresh coordinator."
2. `SKILL.md:54`: "A worker that came up as a chat (any harness): stop it, check HEAD and the diff for effects, tell the owner, then see ..."

## Warnings

- **W1** `reports/phase-06-smoke.md:15,20,23`: "smoke-test: done" overstates.
  - Phase file requires the mitigation `ask` (marked required) and "real run all pass". Not exercised.
  - The deterministic implementer ask also never happened: the heading choice was settled by the owner before the terminal dispatch (`phase-06-smoke-run-ledger.md:36`). The report does not say so. The only `question` mail found for the three runs came from the terminal coordinator dispatch `ctx_843a5bab6cd4`.
  - Fix: run it, or record an explicit owner waiver. Do not tick `smoke-test` until then.
- **W2** `phase-06-smoke.md:24` cleanup incomplete. `worker-list` for `run_5aba4b64f115` now shows `ctx_843a5bab6cd4` `terminalState=retained`, `liveness=unverifiable`; its worktree is gone. `task_f3b7775a9da2` is still `ready`. Release or record both (owner/coordinator action).
- **W3** `references/workflow-map.md:8` vs `references/harness-invocation.md:37`: "a question typed in a reply does not count" conflicts with the fallback "ask in the reply". A bot on codex Default mode (tool off) could never pass a gate. Fix: "Ask owner gates with the question tool; if it is missing, use the fallback there. Silence, a timeout or a worker's opinion is not approval."
- **W4** `SKILL.md:64` vs `references/antigravity-cli-surface.md:28-38`: the terminal coordinator follows `SKILL.md`, so the new rule sends it to its local question tool, while section 5 routes questions to the bot. Add to section 4: "Do not ask the owner with a local question tool here; send `--type question` to the bot, which asks."
- **W5** `references/harness-invocation.md:29-35`: column "Orca shows it as waiting" says `yes` for claude, codex, omp, pi, copilot with no evidence in repo or CLI help. Only `agy` ran live, and `phase-06-smoke.md:26` says no notification was observed. Drop the column or mark `unverified`.
- **W6** `bots/orca/coordinator/README.md:55-59` (not in diff): install step 4 tells the user to run `publish --apply` with no warning. Plan review C1 is open (publisher overwrites user-owned keys and Orca hooks), and the smoke skipped publish for that reason. Add "back up harness config files first" or "skip when already published and the config exists".
- **W7** `phase-06-smoke.md:20,22,26-27`: several passes have no attached evidence (ledger covers none of dry run, ability visible, question tool, invalid route).
  - "implement worker made no subagent calls": unverifiable through Orca (`worker-read` of `ctx_2feefb37c338`: `archive_unavailable`, `provider_unsupported`). Name the source or remove.
  - Actor diff exit codes and `receipt.detail`, both asked by the phase file, are not recorded.
  - Corroborated here: chat `9c91db1e` shows the `CONFIG_INVALID` stop at Route; chat `5e14e5e4` shows heading A selected; tracked `.evcrate/orchestration.json` is clean. "0 tasks, 0 dispatches" and the tool call itself not re-verified.

## Suggestions

- **S1** `antigravity-cli-surface.md:17`, `SKILL.md:53`: use `orca repo list --environment local --json`, matching the kit's env-redirect rule.
- **S2** `harness-invocation.md:32`: omp `ask` limit is "interactive mode only" (`omp --help`). `:35` `vscode/askQuestions`: hits found only under `artifacts/extracted-candidate/`, not current `src/`; treat as unverified.
- **S3** `reports/phase-06-tester.md:8`: unshortened `/home/<user>/...` path (also scratchpad paths lower down). Shorten to `~`. Some phase 02/04/05 reports in the same folder carry home paths too and will be committed; owner call. No secrets found in phase-06 files.
- **S4** `phase-06-smoke.md:28`: "Memory additions only" holds for `MEMORY.md` (0 removed), but `memory/antigravity-cli-orchestration.md` had lines rewritten by the bot, including one old evidence line. Say so (plan acceptance says additions only; backup keeps originals).
- **S5** `phase-06-smoke.md:33,41`: stale or conflicting findings ("Kit does not say how to ask" is now fixed; "not yet tested live" vs `:26`). Mark as resolved.
- **S6** `workflow-map.md:37` (pre-existing): mitigation requires `orca orchestration ask`, which a native subagent route cannot use. Say what happens when the role is unlisted or mode is `native`.
- **S7** `phase-06-smoke.md:39`: attempt 1 failed with `agent_session_operation_unknown`, not `repo_not_found`; the `path:` cause is inference.

Any kit edit requires recopying the ability to the bot home, or the `diff -r` success criterion fails.

## Confirmed

- `path:` matches only a registered checkout: `orca repo show --repo path:<unregistered worktree or subdir>` gives `repo_not_found`; registered path resolves. `--repo id:<repoId>` is the form in `worktree create --help`. `worktree create` with `path:` not run (mutates).
- codex `default_mode_request_user_input`: "under development, false" on 0.177.0. copilot `--no-ask-user` disables `ask_user`. omp lists `ask`. Adapters support `ask_question` (`src/adapters/antigravity.ts:47`), `request_user_input` (`src/adapters/codex/transforms.ts:17`), `ask_user_question` (`src/adapters/pi/transforms.ts:96`).
- New anchor `#owner-question-tool` and report links resolve.
- Kit SOUL and ability equal the bot home; `MEMORY.md` 0 lines removed vs backup; no `memory/` file missing.
- No smoke branch or worktree left; feature branch at `6892966d`; `b2d9f41` object exists.
- `SOUL.md`, `memory-seed.md`, `task-spec-template.md`: no conflict with the diff.
- Diff is small, doc-only; no security issue; no new duplication of consequence.

## Reviewed files

`bots/orca/coordinator/`: `README.md`, `SOUL.md`, `memory-seed.md`, `SKILL.md`, all four references. Plan: `plan.md`, `phase-06-install-and-smoke.md`, `reports/phase-06-{smoke,smoke-run-ledger,smoke-code-review,smoke-merge-risk,tester}.md`.

## Validation

| Command | Result |
|---|---|
| `git diff --check -- bots` and `git diff --check` | exit 0, 0 |
| grep `bots/`, `evc-orca-coordinator` in `tests`, `package.json`, `scripts` | no hits: no test covers the kit; none run |
| link check, kit + phase-06 reports | no broken file links |
| `orca` help for `worktree create`, `agent launch`, `orchestration ask/send/worker-start/worker-read`; `repo list/show` | read-only, as above |
| `orca orchestration worker-list/task-list/inbox`, `orca bot chats`, `orca search` | read-only, as above |
| `cmp` / `diff -r` kit vs bot home; sorted `MEMORY.md` vs backup | equal; 0 removed, 6 added |
| `codex features list`, `omp --help`, `copilot --help` | as above |

Not run: `npm test` (no product code in scope), any launch, publish or mutation.

## Unresolved questions

1. Does the owner waive the mitigation `ask` and the implementer ask, or run them before commit?
2. Does `orchestration send` to a running terminal coordinator keep its later workers on terminal? Untested.
3. Should the retained `ctx_843a5bab6cd4` be released now?

---

# Cycle 2 (2026-12-13)

HEAD `6892966d`, 5 uncommitted kit files (+28 -7). Read-only; only this report edited.

**Score: 8.5/10. Critical: 0.** No commit blocker. Two small warnings (W8, W9).

## Cycle 1 warnings

| ID | Status |
|---|---|
| W1 | closed: owner waiver recorded, `phase-06-smoke.md:15,23` |
| W2 | **refuted** for `ctx_843a5bab6cd4`: resource record `external`, `not_requested`, `external_terminal`; terminal disconnected (`operator_close`). Nothing to release. `task_f3b7775a9da2` still `ready` (noted open, `phase-06-smoke.md:40`) |
| W3 | fixed, `workflow-map.md:8` |
| W4 | fixed, `SKILL.md:64` + `antigravity-cli-surface.md:40` |
| W5 | fixed, column removed |
| W6 | fixed, `README.md:57` (see S8) |
| W7 | mostly fixed, limits recorded; source label wrong (W9) |

## Warnings

- **W8** `references/antigravity-cli-surface.md:5` (new text): "Start a fresh coordinator instead", but the only start command (`:16`) creates a new worktree from `<ref>`. A replacement for later steps will not see the previous coordinator's uncommitted implement or mitigation changes. Fix, one sentence: for existing work use `orca agent launch --agent antigravity --worktree <selector> --surface terminal --prompt "..." --json` (flags read in `--help`; not run), or require the previous coordinator to commit first. Confidence medium: not exercised.
- **W9** `reports/phase-06-smoke.md:20`: "Claude transcript `70cd9443`" is wrong. It is the Antigravity CLI (`agy`) conversation of `ctx_2feefb37c338` (Orca resource `resume_session.agent=antigravity`; ledger `:86`). Claim itself holds: its tool calls are only `read_file` 5, `run_command` 6, `write_file` 2. Fix: "agy transcript".

## Suggestions (new)

- **S8** `README.md:57`: "Compare them with the backup", but step 1 (`:38`) backs up only `<bot-home>`. Give the copy command for the four files.
- **S9** `README.md:22`: table still says workaround for `agy` starting as a chat; now any harness. File title `antigravity-cli-surface.md:1` likewise (rename not needed).
- **S10** `phase-06-smoke.md:23`: also say the implementer never asked (heading settled before dispatch; `phase-06-install-and-smoke.md:35`). Waiver covers only the mitigation ask; note it at `phase-06-install-and-smoke.md:42` when closing the phase.

Still open from cycle 1 (optional): S1 (`SKILL.md:53`, `antigravity-cli-surface.md:19`), S2 (`harness-invocation.md:32`, omp "interactive mode only"), S3 (`phase-06-tester.md:8` home path, will be committed), S5 (`phase-06-smoke.md:33` stale), S6, S7.

## Merge-risk report factual errors (not scored)

`plans/reports/merge-risk-261213-native-rollback-orca-bot-phase-06.md`:

- `:11`, `:24`: 6,972 files under `artifacts/`; actual 6,986. Size by blobs 179.9 MB, not 187 MB.
- `:13`: "4 kit files"; now 5.
- `:20`, `:50`: stale, mitigation ask is waived.
- `:38`: stale, Chat fallback now covers any harness.
- `:43`: now `+8034` (later kit edits).
- Checked OK: 8 and 13 commits, 700 and 7,987 files, `plan.md:40`, phase `:42`, ledger `:204`, `plans/` ignore removal in `9a514484`. Untracked/home-path counts now 823/57 (822/56 reported; point-in-time). Remote refs and npm run not rechecked.

## Validation

| Command | Result |
|---|---|
| `git diff --check` | exit 0 |
| `diff -r` ability, `cmp` SOUL, kit vs bot home | equal |
| link + anchor check, kit + phase-06 reports + merge-risk (14 files) | 0 broken |
| home path / secret grep, phase-06 reports + merge-risk | only `phase-06-tester.md:8` |
| `orca` `worker-list`, `worker-show`, `terminal show`, `task-list`, help; Orca DB and `agy` transcript opened read-only | as above |

Not run: tests (none cover `bots/`), any launch, publish, release or commit.

## Unresolved questions

1. PR target `develop` or `main`?
2. Does `agent launch --surface terminal` from a chat-lineage caller keep later workers on terminal? Untested.
