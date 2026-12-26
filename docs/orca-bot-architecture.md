# Orca Bot Architecture

Persistent per-project implementor bots paired with an Orca coordinator bot. The `evcrate bots` CLI and the [interactive menu](./interactive-cli.md) install and update both kinds.

## 1. Hub-and-spoke overview

EVCrate separates lifecycle orchestration from per-project implementation memory:

- **Coordinator (`evc-orca-coordinator`)** is the hub. It owns lifecycle intake, DAG/path ownership, bare worktree creation, owner approval gates, verification, sequential `--no-ff` integration, worktree cleanup, and the run ledger.
- **Project bot (`bot:<orcaBotName>`)** is the default Pattern B implementor for one repository. It keeps project practices in `SOUL.md` and persistent facts in `MEMORY.md` / `memory/*.md`, edits only the assigned worktree, makes one local commit after verification, and reports via `orca orchestration reply`. It never starts nested subagents or Orca workers.
- **`orchestration.json` workers** handle read-only evaluation (`evc-tester`, `evc-code-reviewer`, `evc-scout`), debugging (`evc-debugger`), planning/docs/git/journal roles, and owner-approved hybrid fallback (`evc-fullstack-developer`). EVCrate's canonical workflows remain native-only and never read `orchestration.json`.

```text
                       ┌──────────────────────────┐
                       │   Owner (bot chat UI)    │
                       └────────────┬─────────────┘
                                    │ gates / approvals
                       ┌────────────▼─────────────┐
                       │  Coordinator (Hub)       │
                       │  ledger, worktrees,      │
                       │  gates, merge, cleanup   │
                       └─────┬──────────────┬─────┘
        handoff / reply      │              │ worker-start / worker_done
      (--chat new, bare wt)  │              │ (orchestration.json roles)
            ┌────────────────▼───┐      ┌───▼─────────────────────────┐
            │ Project Bot (Spoke)│      │ Orchestration Workers       │
            │ bot:<orcaBotName>  │      │ evc-tester / code-reviewer /│
            │ edits <wt-path>,   │      │ debugger / docs / git /     │
            │ commits locally    │      │ hybrid fallback implementor │
            └────────────────────┘      └─────────────────────────────┘
```

See [project-bot kit](../bots/orca/project-bot/README.md) and [coordinator kit](../bots/orca/coordinator/README.md) for install runbooks.

## 2. Three-pattern extensible lifecycle matrix

Lifecycles and standalone `evc-cmd-*` commands are routed by mutation scope rather than a closed command list. See [workflow-map.md](../bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md#routing-patterns).

| Pattern | Covers | Coordinator (inline) | Project bot (`bot:<orcaBotName>`) | `orchestration.json` workers |
|---|---|---|---|---|
| **A — Read-only eval / test** | `evc-cmd-review-x-risk --assess-only`, `test`, `review-x-codebase`, `scout`, future audit commands | Scope, gates, run ledger | Never tests or reviews (role independence); optional `--type question` for project context | `evc-code-reviewer`, `evc-tester`, `evc-scout` |
| **B — Code-mutating** | `code` Steps 1–2 (all `code-x-*` variants pass the same two steps), `cook`, `fix*`, `evc-cmd-review-x-risk` mitigation, future coding commands | Intake, DAG/ownership lock, bare worktrees, owner gates, sequential merge & rollback | Default implementor (`--type handoff --chat new`): scoped `evc-cmd-code` Steps 1–2, scoped `evc-cmd-fix-x-*` (replies `Cause:`/`Reroute:`), fix-loop repairs, owner-approved mitigation edits | `evc-tester`, `evc-debugger` (only after a failed test), `evc-code-reviewer`, `evc-project-manager`, `evc-docs-manager`, `evc-git-manager`; `evc-fullstack-developer` (same Command Reference scope) only when no project bot exists or on approved hybrid fallback |
| **C — Plan, docs, git, meta** | `plan*`, `brainstorm`, `docs`, `git-x-*`, `journal`, future meta commands | Intake, validation and approval gates (never designs or advises inline) | Default plan author (plan turn, Owned paths `plans/<dir>/**`, scoped `evc-cmd-plan*`) and primary brainstormer (`--type question`, or `--chat new` report handoff); optional read-only `--type question` advisor for `docs`, `git-*`, `journal` | `evc-planner` and `evc-brainstormer` (no project bot, or approved fallback), `evc-researcher`, `evc-docs-manager`, `evc-git-manager`, `evc-journal-writer` |

Note on `/evc-cmd-review-x-risk`: assessment (`--assess-only`) follows **Pattern A** under `evc-code-reviewer`; applying mitigations (without `--assess-only`) follows **Pattern B**, where the project bot proposes edits via `reply` (never `orca orchestration ask`) and edits only after owner approval relayed by the Coordinator.

## 3. Adding a new `evc-cmd-*` lifecycle

1. **Classify A, B, or C:** Determine whether the command is read-only evaluation (A), mutates repository code (B), or manages plans/docs/git/meta (C).
2. **Add a concise `workflow-map.md` entry:** Record the role table and differences in [workflow-map.md](../bots/orca/coordinator/skills/evc-orca-coordinator/references/workflow-map.md), citing the canonical command section as source of truth. Add one Command routes row (target, Execute scope as exact headings, what stays outside the target); an unlisted command falls back to the generic rule (classify A/B/C, stated scope).
3. **Declare owner gates:** Specify every interactive approval gate (review/merge, mitigation approval, push/PR), ledger fields, and any `needs-decision` / `reply` boundaries.
4. **Pass the routing test:** `node --test tests/bots/workflow-map-routing.test.mjs` (also in `npm test`) must pass. It reads repository files only (no model, no network), so it checks the map's tables and sample resolutions, not how a model reads a request, and checks that every command in `.evcrate/source/.claude/commands/` is named by exactly one winning row, scope cells cite headings and numbered items that exist in that command file, the fix table matches `evc-cmd-fix.md` (routes, keywords, order), sample requests resolve to the expected route, `workflow-map.md` stays <= 220 lines and `SOUL.md` <= 35, and deliberately broken copies of the map fail.
5. **Verify with dry-run and smoke test:** Run a Coordinator dry-run in bot chat (listing steps, role routes, and worktrees without launching workers), then run a scoped smoke test before rolling out.

### Cross-harness single-read `evc-cmd-*` passing

The Coordinator never reads an `evc-cmd-*` body in a normal run. It routes from `workflow-map.md` and `harness-invocation.md`, tests the target's file with `[ -f ]`, and passes its path; the target reads it once. Source of truth: [harness-invocation.md](../bots/orca/coordinator/skills/evc-orca-coordinator/references/harness-invocation.md#resolving-target-paths) (path matrix for all seven EVCrate targets) and SKILL steps 5a/5b.

- **Target harness `H_target`:** project bot → `result.bots[].agent` from `orca bot list --environment local --json`; Orca worker → `worker.harness` from `orchestration-mode.cjs`; native subagent → the Coordinator's own harness. `agy` normalizes to `antigravity`; an unknown value stops and asks the owner. A remote target (`ORCA_ENVIRONMENT` or `ORCA_PAIRING_CODE` set) stops with no path emitted.
- **Lookup:** in the `H_target` rows only, the Project row under `<dir>` (`<wt-path>` when the step has a worktree, else `<repo>`), then the HOME row, `~` expanded to `$HOME`. The copy used goes in the ledger. A missing file stops the step: report the missing install (`evcrate publish --apply --target <H_target>`) and ask the owner; never substitute another harness's path, the Coordinator's own included. The `orchestration-mode.cjs` selector is the same script in every target: SKILL step 4 runs the first installed HOME copy (claude, antigravity, codex, omp, pi, copilot, vscode).
- **`## Command Reference`** in the spec (before `## Execution Constraints`; `## Actor Instructions` stays last): `Command` (with native ID, for example `$evc-cmd-<name>` on Codex), `File` (expanded absolute path), `Execute scope` (exact headings/step numbers from the Command routes table), and one **Boundary precedence override**: the spec's scope, prohibitions and reply contract win over the command file; the target follows only the Execute scope, does work that names another role or subagent itself, and skips testing, review, owner-question, docs, journal and git steps outside it.
- **Scopes:** `code*` passes `evc-cmd-code` "Step 1: Analysis & Task Extraction" and "Step 2: Implementation" plus the phase file (Steps 0, 3, 4, 5 stay with the Coordinator). `fix*` follows the ordered fix table (existing plan → `code`; A `fix-x-types`, B `-ui`, C `-ci`, D `-test`, E `-logs`, F `-parallel`, G `-hard`, H `-fast` default), with two or more independent issues going to F. `plan*` passes `evc-cmd-plan` sections 2–5 plus "Quality Standards" and the variant's policy sections, leaving research, review and validation outside. `brainstorm` and `cook*` have their own rows.
- **Plan author:** the project bot by default, `evc-planner` only without a bot or on approved fallback, with the same scope. Independent plan review and the owner validation interview stay with the Coordinator.
- **Reroute:** a fix reply with `Status: blocked` and `Reroute:` other than `none`, or a repair that fails for an architecture reason, moves to `fix-x-hard` or `fix-x-parallel` automatically; the Coordinator tells the owner and records old route, new route and evidence. A lighter route needs the owner's OK. Rerouting does not reset the 3-repair limit.
- **Route `model` and `effort`:** they apply to `orchestration.json` workers, not to project-bot turns. Field rules, receipt checks and rollout order: [coordinator bot routing](./system-architecture.md#coordinator-bot-routing).
- **Model and effort:** an owner-named model/effort on the bot's own harness is applied with `orca bot set --environment local --bot <orcaBotName> [--model <id>] [--effort <level>] --json` and no extra question, after checking each value against `orca agent models --agent <bot-harness> --environment local --json` (one command for every harness; model and effort are separate values, and a listed model id plus a listed effort suffix such as `gemini-4-neon-high` is split without a question), only while the bot is idle (no `kind: "chat"` entry for it in `orca agent list --environment local --json` in `working`/`blocked`/`waiting`, and no unanswered handoff in the ledger). The setting is bot-wide and stays; the prior value is not shown by Orca, so it is not restored. A different harness, or a refused/failed `orca bot set`, stops and asks. A first turn that fails after a set stops and asks for another value.
- **Actor body hygiene:** Orca workers always get the target harness's full actor body appended under `## Actor Instructions` (byte-checked, never read by the Coordinator; a Codex `.toml` is decoded from `developer_instructions` and fails closed). A project bot gets it on `--chat new` only: a same-chat follow-up carries the one line `Reuse the actor instructions from the first handoff in this chat.` and a Command Reference only when the command changes; closed-chat recovery appends the body and Command Reference again; read-only `--type question` turns carry no actor body, only a Command Reference when there is a command.

## 4. Step 2 state machine

Detailed commands, spec templates, and verification checks live in [project-bot-implementor.md](../bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md). Summary of states 1–6:

| Step | Owner | Action | Exit / gate condition |
|---|---|---|---|
| 1. Bare worktree | Coordinator | Record `<base-sha>` and `<repoId>`; run `orca worktree create --environment local ... --setup run --json` (no `--agent`); verify clean status. | Clean `<wt-path>`, `<wt-id>`, and `<wt-branch>` recorded in run ledger. |
| 2. Handoff | Coordinator | Record main-checkout status and `<botHome>` file `cksum`s; write spec with `<wt-path>`, `<wt-branch>`, `<base-sha>`, `Owned paths`, `Out of scope`, `Frozen interfaces`, `Parallel mode`, `## Command Reference` (when the turn has a command), prohibitions, reply contract, and the `cksum`-verified actor body of the turn's role (`evc-fullstack-developer` for code/fix, `evc-planner` for plan, `evc-brainstormer` for a brainstorm report), last under `## Actor Instructions`; run `orca orchestration send --to "bot:<orcaBotName>" --type handoff --chat new` (no `--environment`). | `<handoff-msg-id>` and `<chat-id>` recorded in ledger; turn ends. |
| 3. Wake & verify | Project bot → Coordinator | Bot reads each cited command file once (`Status: blocked` with the `File:` path under `Open questions` if unreadable), follows only its Execute scope, edits only `<wt-path>`, verifies, commits locally on `<wt-branch>`, and replies with `orca orchestration reply --id <handoff-msg-id> --body-file <report>`; fix turns add `Cause:` and `Reroute:` after `Status:`. Coordinator checks repo directly (`status --porcelain`, `diff --name-only <base-sha>`, `branch --all --contains HEAD`, bot-home `cksum`s), then dispatches `evc-tester` and `evc-code-reviewer` against `--worktree path:<wt-path>`. | Acceptance without `Status:` re-waits. `done` requires clean worktree, one commit matching `Head`, diff inside `Owned paths`, fresh verification, and untouched main checkout/bot home. |
| 4. Fix loop & mitigation | Coordinator ↔ Project bot | Re-target `--chat <chat-id> --type handoff` (actor body replaced by the one-line reuse note; or `--chat new` with the actor body, Command Reference and `git diff <base-sha>` if closed) carrying `<head-sha>` and `Uncommitted files`. The first fix turn after a code turn also carries the new `evc-cmd-fix-x-<variant>` Command Reference. For mitigation/proposals, bot replies `needs-decision`; Coordinator asks owner and sends decision via `orca orchestration reply`. | Resolved `done`, or escalated after 3 repair cycles. |
| 5. Integrate & cleanup | Coordinator | After owner approval, record `<pre-integration-sha>`, run `git -C <repo> merge --no-ff <wt-branch>` one branch at a time, and run post-merge checks (`merge --abort` on conflict; `reset --keep` on failed checks, keeping worktree). Remove only clean merged worktrees with `orca worktree rm --environment local --worktree "id:<repoId>::<wtPath>" --delete-branch --json`. | Verified merged target; worktree removed with `branchDeleted: true`. |
| 6. Stalled chat | Coordinator | Inspect via `orca bot chats --all`, `orca bot asks`, `orca orchestration inbox`, and `orca agent list/show/read`. Steer with `orca agent send <session> "..." --now` or escalate to owner. | Never reassign `<wt-path>` or `Owned paths` while session is `working` or state is unverifiable. |

## 5. Discovery, fallback, and memory hygiene

- **Discovery (`project-bot-implementor.md#discovery`):** Coordinator runs `evcrate bots status --all --json` and `orca bot list --environment local --json`, ignoring `orphan` entries. Exactly one non-orphan entry must match `project.root` (real path of `<repo>`) with `state: "current"`, its `orcaBotName` must match Coordinator's `MEMORY.md` line (`project <project-id> -> bot:<orcaBotName>`), and `orca bot list` must contain `orcaBotName`. Coordinator addresses the bot as `bot:<orcaBotName>` (display name in `bot.json`, never guessed). The `SOUL.md` tag `evcrate-project:<project-id>` is a human-readable cross-check only, not the lookup key. Any ambiguity or unhealthy state (`drifted`, `outdated`, `identity-mismatch`, `missing`) halts and asks the owner.
- **Hybrid fallback:** Only when the owner explicitly requests it, or approves it after a reported quota/configuration failure and after any open project-bot turn is settled. Coordinator dispatches `evc-fullstack-developer` via `orchestration.json` in a fresh worktree and injects a bounded non-secret excerpt (`<= 40` lines, `<= 4 KiB`, marked as data) from `<botHome>/MEMORY.md` and `memory/<topic>.md` into `## Context Pack`.
- **Memory taxonomy & concurrency ([memory-protocol.md](../bots/orca/project-bot/skills/evc-project-implementor/references/memory-protocol.md)):**
  - Repository `docs/` and `AGENTS.md` hold canonical project documentation (read, never copied).
  - `MEMORY.md` holds dated one-line facts (`- YYYY-MM-DD <fact>`), newest first, capped at `200` lines (`BOT_MEMORY_INDEX_LINE_CAP`, keep under 150).
  - Five topic files under `memory/<slug>.md` (`<= 20 KB` each): `architecture-invariants`, `coding-practices`, `pitfalls-and-gotchas`, `test-and-build-env`, `review-lessons`.
  - Parallel `--chat new` turns (at most 4 open per bot, disjoint `Owned paths`, `Parallel mode: yes`) and all regular implementation turns treat `MEMORY.md` and `memory/` as **read-only**, emitting `## Candidate Memory Facts` (`[ADD]`, `[FORGET]`, `[TOPIC:<slug>]`). After integration, Coordinator runs one serialized wrap-up turn (`Parallel mode: no`, no other turn open) to apply verified facts without secrets.

## 6. Template lifecycle and `evcrate bots` CLI

### CLI grammar

```text
evcrate bots list    [--template <id>] [--json]
evcrate bots status  (--name <bot-name> | --all) [--json]
evcrate bots install --template orca-project-bot --name <bot-name>
                     --project-id <id> --project-name <text> --project-root <abs>
                     [--bot-home <abs>] [--branch <ref>] [--stack <text>]
                     [--template-dir <path>] [--force] (--dry-run | --apply) [--json]
evcrate bots install --template orca-coordinator --name <bot-name>
                     [--bot-home <abs>] [--template-dir <path>] [--force] (--dry-run | --apply) [--json]
evcrate bots update  (--name <bot-name> | --all) [--template <id>] [--template-dir <path>]
                     [--force] (--dry-run | --apply) [--json]
```

- `status` and `update` require **exactly one** of `--name` or `--all`; `install` and `update` require **exactly one** of `--dry-run` or `--apply`; `list` and `status` reject both mode flags.
- `--name` must match `^[a-z0-9][a-z0-9-]{0,62}$` and equal the `<bot-home>` folder basename. Default `<bot-home>` is `<homeRoot>/.orca/bots/<name>`. Explicit `--bot-home` must be an absolute real directory with no symlink ancestors.
- The Coordinator belongs to no project: any project option (`--project-id`, `--project-name`, `--project-root`, `--branch`, `--stack`) with `--template orca-coordinator` is a usage error (exit 2).
- `update --all` includes an installed Coordinator. Local edits in any bot, the Coordinator included, stop the whole run with `DRIFT_DETECTED`; nothing is updated.
- `--project-root` must be passed explicitly on a project-bot `install` (never defaulted from CWD), be an absolute real directory containing `.git` (directory or file), and `--project-id` must pass `validateProjectId`. `--project-name` is single-line `<= 60` chars; `--stack` is single-line `<= 120` chars (default `"not specified"`); placeholder values reject `{{`, `}}`, `<!--`, `-->`, and control characters.
- `--branch` defaults by reading `<project-root>/.git/HEAD` (`ref: refs/heads/<branch>`); detached HEAD, linked worktree `.git` files, or unreadable HEAD fail with `VALIDATION_INVALID` ("pass --branch"). No git subprocess is spawned.
- Built-in template registry ships `orca-project-bot` (`bots/orca/project-bot/`) and `orca-coordinator` (`bots/orca/coordinator/`). Any other ID fails with `CAPABILITY_UNSUPPORTED`. `--template-dir <path>` overrides the template directory for dev/testing and requires `template.json.templateId` to equal `--template` (or the installed manifest's `templateId` on `update`).
- `install` requires an Orca-created `<bot-home>/bot.json` containing non-empty single-line string `id` and `name` (`VALIDATION_INVALID` otherwise; no `--scaffold-only`).
- **Idle-bot precondition:** Run `--apply` only while the target bot is idle (no running chat turn; pause the bot in Orca when possible).

### Template contract, manifest, and discovery

- **Template (`template.json` `schemaVersion: 1`):** Strict keys `schemaVersion`, `templateId`, `templateVersion` (semver), and `managed`. Loader rejects symlinks, dot-prefixed entries, non-regular files, files `> 256 KiB`, and `> 64` files. `templateHash` is `sha256:` over canonical JSON `{ managed, files }` where `files` lists `[relativePosixPath, sha256]` for every file under `managed[].source` sorted with `compareCanonicalPaths` (`README.md` and `template.json` excluded).
- **Target allowlist:** Every `managed[].target` must be `SOUL.md`, `MEMORY.md`, or `skills/<name>` where `<name>` equals the source skill directory basename and does not start with `.`. Targets under `.evcrate/`, `memory/`, `AGENTS.md`, `CLAUDE.md`, or `bot.json` are rejected.
- **Manifest (`<bot-home>/.evcrate/bot-manifest.json`, `<= 64 KiB`):** `schemaVersion: 1`, `templateId`, `templateVersion`, `templateHash`, `installedAt`, `updatedAt`, `bot: { name, orcaBotId, orcaBotName }`, `project: { id, name, root, defaultBranch, stack, docsPointers }` (`null` for the Coordinator; an evcrate released before that template reports such a manifest as invalid), `managedFiles`, and `appliedMemorySeedIds`. Dot-directory `.evcrate/` is skipped by Orca skill admission.
- **Registry & discovery (`<state-home>/orca-bots.json`):** Sorted list of `{ name, botHome, templateId }` updated under `withLock(stateRoot, 'orca-bots', ...)`. Discovery merges the registry with scanning `<homeRoot>/.orca/bots/*/.evcrate/bot-manifest.json` (deduped by realpath):
  - **Orphans:** Bot homes whose manifest `bot.name` differs from the folder basename (e.g. `<bot>.bak-*` copies) are listed with `state: "orphan"`, excluded from `update --all`, and never resolved by `--name`.
  - **Missing:** Registry entries without a manifest report `state: "missing"`.
  - **Identity mismatch:** When `bot.json.id` differs from manifest `orcaBotId`, `status` reports `state: "identity-mismatch"` and `update` returns `conflict` (`IDENTITY_MISMATCH`) unless `--force` is passed.

### Three update modes, drift, CAS, and rollback

| Mode | Target | Install behavior | Update behavior |
|---|---|---|---|
| `replace` | `skills/evc-project-implementor` (Coordinator: `skills/evc-orca-coordinator`) | Copies real files/dirs; conflicts with `DRIFT_DETECTED` if any target file already exists unless `--force`. | Verifies recorded SHA-256s; updates/creates/prunes tracked `replace` paths only. Never touches `skills/<project>-*` unless shipped by the template. |
| `managed-blocks` | `SOUL.md` | Renders full template (purpose sentence `<= 200` chars, no `<!--`); conflicts with `DRIFT_DETECTED` if existing `SOUL.md` is not Orca's `# <title>\n\nDescribe <title> here: …` placeholder unless `--force`. | Replaces only `<!-- evcrate:managed:start id="<id>" -->` … `<!-- evcrate:managed:end id="<id>" -->` interiors (`how-i-work`, `never`); bytes outside markers stay untouched. Broken/missing markers or CRLF line endings report `markers-corrupted` and fail closed **even with `--force`**. |
| `seed-append` | `MEMORY.md` | Creates `MEMORY.md` with Orca header if missing; inserts missing `- YYYY-MM-DD <text>` seeds after header before first `- ` bullet. | Appends only `seedId`s absent from `appliedMemorySeedIds`; seeds whose text already exists are recorded without writing (retired lines via `orca bot memory forget` are not re-added). Fails `VALIDATION_INVALID` before write if line count would exceed `200`. |

- **Never-touched files:** `AGENTS.md`, `CLAUDE.md`, `bot.json`, everything under `memory/`, existing `MEMORY.md` lines, and project-owned skill folders (`skills/<project>-*`) are never modified or deleted by the CLI.
- **Backup & transaction (`--apply`):**
  1. Acquires `withLock(stateRoot, 'orca-bots', ...)`, validates inputs, builds full plan, and stops on any conflict before writing.
  2. Creates an exclusive backup directory `<stateRoot>/bot-backups/<name>-<YYYYMMDDTHHMMSSZ>[-N]/` (`mkdirSync` without `recursive` on the leaf; `-2`, `-3`, ... on `EEXIST`), copies every existing file in the write/delete/prune set, and writes `backup.json` (`botHome`, `files` with SHA-256, `absent`, and `createdDirs`).
  3. **Per-file CAS:** Immediately before writing `SOUL.md` or `MEMORY.md`, re-reads the file and rebuilds the edit from that live read; fails `CAS_CONFLICT` if the managed-block hashes or header insert anchor changed shape concurrently.
  4. Writes files via `writeAtomicFile`, removes pruned files via `removePath`, writes `.evcrate/bot-manifest.json` last, and upserts `<state-home>/orca-bots.json`.
  5. **Rollback on failure:** Restores writes in reverse order (`SOUL.md` and `MEMORY.md` only if their current hash matches what this run wrote—otherwise leaves the file intact and reports `ROLLBACK_FAILED` with the backup path in detail), deletes newly created files, and removes `createdDirs` deepest-first if empty.

### Template `1.2.0` upgrade (from `1.0.0` or `1.1.0`)

`orca-project-bot` `1.2.0` keeps `schemaVersion: 1`, the three `managed` entries and the `how-i-work` / `never` block ids, so a healthy older bot upgrades through the normal `evcrate bots update --name <bot-name> --dry-run`, then `--apply` (idle bot only, never `--force` on drift). From `1.1.0` only the skill changes: `SKILL.md` updates and four references are created. From `1.0.0` all of this changes:

- **`replace`:** `skills/evc-project-implementor/SKILL.md` and `references/reply-and-handoff.md` update (scoped command execution, code/fix/plan-writing/report turns, `Cause:`/`Reroute:` fix reply lines, optional `## Command Reference`, actor body only on `--chat new`); `references/scoped-command-execution.md`, `fix-loop.md`, `plan-writing.md` and `wrap-up.md` are created; `memory-protocol.md` and `verification-checklist.md` stay `unchanged`.
- **`managed-blocks`:** `SOUL.md` blocks `how-i-work` and `never` change: the old "never run `/evc-cmd-code`" rule becomes "read an `evc-cmd-*` file only when a `## Command Reference` cites it, follow only its Execute scope, never run its test, review, subagent, direct owner-question, docs, journal, commit-to-main or publish steps". Project practices outside the markers are untouched.
- **`seed-append`:** one new `MEMORY.md` line, seed id `scoped-command-reference`, appended once; existing lines are kept.
- **Gate:** `tests/bots/bots-kit-integration.test.mjs` installs from the frozen `tests/fixtures/bots/orca-project-bot-1.0.0/` kit, adds owner edits (a practice line, a memory line, a project skill), then checks the dry-run ops, the apply, preserved owner content and an `unchanged` second apply.
- **Coordinator side:** the Coordinator kit is its own template, `orca-coordinator`, and updates with `evcrate bots update`; its [README](../bots/orca/coordinator/README.md) has the runbook, including a bot set up by hand. Discovery stops on an `outdated` bot, so update project bots to `1.2.0` before the Coordinator sends scoped commands. Section 7 says what ran live.

### Manual restore from `backup.json`

1. Stop or pause the bot so no turn is active.
2. Inspect `backup.json` in `<state-home>/bot-backups/<name>-<timestamp>[-N]/`.
3. Copy backed-up `skills/...` and `.evcrate/bot-manifest.json` files back to `<botHome>/<path>` (never blindly overwrite `SOUL.md` or `MEMORY.md`, which may contain practices or memory added later).
4. Diff `SOUL.md` against the backed-up copy to restore only managed blocks; retire unwanted seed lines from `MEMORY.md` using `orca bot memory forget --bot <orcaBotName> --fact '<whole line>'`.
5. Delete any files listed under `absent`, then remove empty directories listed under `createdDirs` deepest-first.
6. Verify with `evcrate bots status --name <bot-name>`.

### Result envelope and exit codes

`evcrate bots` stays outside the `evcrate-resource-control` request-file protocol and returns `CliBotsResult` (`protocol: "evcrate-cli"`, `protocolVersion: 1`, `command: "bots <action>"`, `status: "ok" | "preview" | "applied" | "conflict"`). Conflict payload codes are `ALREADY_INSTALLED`, `DRIFT_DETECTED`, and `IDENTITY_MISMATCH`.

| Exit code | Meaning |
|---|---|
| `0` | Success (`ok`, `preview`, `applied`) |
| `2` | Usage or protocol error (`USAGE_INVALID`, `PROTOCOL_INVALID`) |
| `3` | Validation, unsafe path, or unsupported template (`VALIDATION_INVALID`, `PATH_UNSAFE`, `CAPABILITY_UNSUPPORTED`) |
| `4` | Conflict (`status: "conflict"` with `ALREADY_INSTALLED` / `DRIFT_DETECTED` / `IDENTITY_MISMATCH`, or `CAS_CONFLICT`) |
| `5` | Backup/write/rollback failure (`PUBLICATION_FAILED`, `ROLLBACK_FAILED`) |
| `6` | Internal error (`INTERNAL_ERROR`) |

## 7. Orca permission mode (verified in live smoke)

Live smoke evidence ([phase-07-live-install.md](../plans/261213-2319-orca-project-bot-implementor/reports/phase-07-live-install.md), [phase-07-smoke-a-b.md](../plans/261213-2319-orca-project-bot-implementor/reports/phase-07-smoke-a-b.md), [phase-07-smoke-c-d.md](../plans/261213-2319-orca-project-bot-implementor/reports/phase-07-smoke-c-d.md)):

- **Verified setting & scope (`antigravity`):** An Orca-created project bot (`SmokeTest`, `bot.json` `"agent": "antigravity"`, default Orca bot settings with no custom permission overrides) whose CWD is `~/.orca/bots/<name>/` edited files inside external bare worktrees (`~/orca/workspaces/<repo>/<worktree>/`) and ran `git -C <wt-path>` and `npm test` across sequential, fix-loop, and 2-way parallel turns with **zero interactive permission prompts**.
- **Scope boundary:** Only `antigravity` was exercised as the project-bot harness in Phase 7, on template `1.0.0` handoffs; other bot harnesses (such as `claude` or `codex`) were not tested in the project-bot role and depend on their own Orca/harness permission settings.
- **Verified live later, on template `1.1.0`** ([report](../plans/261215-2350-coordinator-evc-cmd-routing/reports/verification-and-smoke.md)): the update of four project bots from `1.0.0`; a scoped fix turn on `SmokeTest`; model and effort through `orca bot set`; the stop when the target harness has no command files. In real work from 2026-12-17 to 2026-12-22, code, fix and plan turns ran, and the command paths for `claude` bots worked. The paths for `antigravity` bots were checked in a dry run.
- **Not recorded as verified live:** any turn on template `1.2.0`, which harness the Coordinator ran on in those turns, a brainstorm report turn, a fix reroute, and that a bot reads each command file exactly once. Repository checks (`workflow-map-routing` and `bots-kit-integration` tests) prove the map and the template upgrade, not live bot or Coordinator behavior.
- **Confirmed runtime behaviors:**
  - `orca orchestration send --to "bot:<orcaBotName>"` (`bot:SmokeTest`, `bot.json` display name) resolved across `--type question`, `--type handoff --chat new`, and `--chat <id>`.
  - `orca orchestration reply --id <bot-msg-id>` woke the project bot cleanly without needing a follow-up `--type handoff`.
  - Orca `endBotTurnMemory` preserved all seeded `MEMORY.md` lines and appended ` · from: another agent` after the first bot turn (`evcrate bots status` stayed `current`; `bots update --dry-run` stayed `unchanged`), and left `memory/<topic>.md` untouched.
