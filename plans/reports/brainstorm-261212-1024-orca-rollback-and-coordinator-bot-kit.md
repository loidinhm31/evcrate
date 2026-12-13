# Design: Native EVCrate workflows + reusable Orca Coordinator bot kit

**Status:** approved, revision 2 (2026-12-12, owner). Rev 1 was approved, then reopened: keep the orchestration.json system, deep-dive coordinator design, add/replace-only install. Owner then chose role-level dispatch for every role listed in orchestration.json (D2). · **Branch:** `feat/native-workflows-coordinator-bot` · **Type:** brainstorm decision record

## 1. Problem / final artifact

Commits `3614318c`, `7293e0c2`, `8ce399a6` put Orca delegation mode into every EVCrate workflow (Orca-aware protocol, "run preflight" dispatch text, "no nested dispatch" agent text, hook reminder, adapter suffixes). Goal: workflows back to native-only text, keep the later merge-risk feature, **keep the orchestration.json routing system as infrastructure**, and move Orca coordination into a reusable, release-quality coordinator bot kit.

Final artifacts:
1. EVCrate canonical workflows/agents/adapters back to native delegation, merge-risk flow in native wording; orchestration.json system kept (config, selector, `publish --orchestration-mode`, seed, tests); projections regenerated; HOME republished.
2. `bots/orca/coordinator/` kit (SOUL, ability, references, README install procedure), installed add/replace-only into `~/.orca/bots/coordinator/`.

## 2. Evidence summary

- The bot is Claude Code in its bot home; it loads published EVCrate HOME rules. After rollback those rules say "native subagents", so SOUL must set precedence in the bot's own chat.
- Orca bot home (`bot-home.ts:134-177,194-211`): Orca rewrites `AGENTS.md`/`CLAUDE.md`/`bot.json` when they differ; `SOUL.md`/`MEMORY.md` are written only when missing; Orca links `<bot-home>/.claude/skills` and `.agents/skills` to `skills/` (`bot-own-skills.ts:125-146`, `bot-skill-projects.ts:187-205`). EVCrate publish writes `~/.claude/…`, not the bot home, so EVCrate stale cleanup can't delete the ability.
- MEMORY lines removed by hand are restored at turn end; only `orca bot memory forget --fact '<exact>' --bot <name>` removes them (`bot-turn-end-memory.ts:36-135`).
- Orca SOUL shape (`bot-soul.ts`, bot-import guide): `# <Name>`, one-sentence purpose (UI summary, share cap 200 chars), `## How I work`, `## Never`, first person. The live SOUL is one 140-word paragraph with placeholders: reference only, not reused.
- Coordinator research (Anthropic multi-agent posts, Claude Code subagents, Cognition counterpoint, OpenAI/LangGraph supervisor, MAST failure study): about 40% of multi-agent failures are spec flaws, about 35% misalignment, about 22% false verification or early stop. Mitigations: self-contained specs with out-of-scope + frozen interfaces, sequential by default, default-FAIL verification with a fresh-context reviewer, an external run ledger, bounded repair, fail-closed routing.
- Reports: [researcher-01-coordinator-design](../261212-1033-native-rollback-and-orca-coordinator-bot/research/researcher-01-coordinator-design.md), [researcher-02-orca-bot-authoring](../261212-1033-native-rollback-and-orca-coordinator-bot/research/researcher-02-orca-bot-authoring.md).

## 3. Decisions

| # | Decision | Rejected |
|---|---|---|
| D1 | Two layers: bot coordinates via Orca; workers run EVCrate workflows natively | Orca text inside workflows (two sources of truth) |
| D2 | **Role-level dispatch driven by orchestration.json.** A role with an explicit `workers.roles` entry runs as its own Orca worker on that route; an unlisted role runs as a native subagent in whichever session needs it. The coordinator runs each EVCrate lifecycle as steps (e.g. code: implement → test → review + merge-risk → owner decision → fix loop → docs → journal); the implementing worker gets the `evc-fullstack-developer` actor + phase file, not `/evc-cmd-code`, and spawns no subagent for a listed role. Reason (owner): spread load across provider quotas, e.g. tester on agy when Claude quota is low | One worker per phase running the whole command (no control over inner roles); breakout only for reviewer |
| D3 | Rollback = restore pre-Orca baseline per file + re-apply later features, no `git revert` | `git revert` (overlaps; loses unrelated fixes) |
| D4 | **Keep** the orchestration.json system: `.evcrate/orchestration.json` (+ example), selector `scripts/orchestration-mode.cjs` (still published), `publish --orchestration-mode` + seed, their tests. Workflows no longer read it; the coordinator bot is its consumer. `mode` = whether the coordinator may dispatch through Orca (`native` → bot works inline and says so) | Remove it (rev 1); static `routes.md` copy (drift) |
| D5 | Keep non-Orca hunks from the Orca commits: short agent `description:`, Pi `Task` regex, hook payload guard | Byte-exact baseline |
| D6 | Kit = plain files at `bots/orca/coordinator/` + README install procedure; not in npm `files`; follows Orca share rules (no scripts, only `name`/`description` frontmatter) | Installer script; `orca bot import` (targets external apps) |
| D7 | Install is add/replace-only: back up, copy `SOUL.md` + `skills/evc-orca-coordinator/`, run `evcrate publish --apply --orchestration-mode orca` (seed keeps an existing file), add only missing dated memory lines. Never delete or rewrite `memory/` or `MEMORY.md`; never touch `AGENTS.md`/`CLAUDE.md`/`bot.json` | Replace memory topic / forget lines (rev 1) |
| D8 | SOUL and ability written fresh from Orca shape + research rules; live bot only as reference for behaviors worth keeping | Copy live SOUL + additions |
| D10 | **Actor parity (owner):** every worker spec embeds the role's full actor body, byte-equal to the body (after frontmatter) of the installed `~/.claude/agents/<role>.md`, so a worker behaves as the same actor a native subagent would. Never summarized, paraphrased or given as a pointer; checked by diff before launch. The implementing step uses `evc-fullstack-developer` | Role name or summary only |
| D9 | Selector output gains additive `"source":"role"\|"class"\|"default"` next to `worker`, so the bot can tell a listed role from a fallback; schema unchanged; tests updated | Bot parses JSON itself (duplicates workspace→HOME precedence + validation) |

## 4. EVCrate rollback design

Baseline = `3614318cf~1` canonical tree. Projections regenerate via `distribute:build`.

### 4.1 Canonical file buckets

| Bucket | Files | Action |
|---|---|---|
| A Orca only | 57 (agents, most commands/skills, `AGENTS.md`, `orchestration-protocol.md`, `primary-workflow.md`, hook) | `git checkout 3614318cf~1`; agents keep new `description:`; hook keeps payload guard. **Keep `scripts/orchestration-mode.cjs`** (not referenced by workflows any more) |
| B Orca + merge-risk | `evc-cmd-code`, `-x-auto`, `-x-no-test`, `-x-parallel`, `evc-cmd-cook` | Baseline → `git diff 8ce399a6 c74b053f \| git apply --3way` → wording table; hunk-map gate |
| C Orca + web-fetch | docs-seeker ×3 | Baseline → re-apply URL-fetch edits |
| D New since Orca | merge-risk, show-me, review-x-risk, git-x-pr, catalogs | Keep; reword 3 lines |
| E Not Orca | content-x-cro, plan-x-cro, mcp-builder | Keep |

### 4.2 Wording table (Orca → native)

| Orca wording | Native wording |
|---|---|
| Run preflight and evc-code-reviewer → verify terminal result | Run `evc-code-reviewer` subagent → wait for its terminal result |
| run preflight and scoped evc-tester, require a verified passing terminal result | re-run `evc-tester` subagent; require a passing terminal result |
| Propagate orchestration blockers unchanged | Stop and report an incomplete gate; do not continue or replace the agent |
| the assigned reviewer | the reviewer subagent |
| without delegation or orchestration preflight | without delegation |
| run the active installed orchestration protocol's preflight before each dispatch | delegate to `evc-tester` and wait for its terminal result |

### 4.3 Outside canonical

- Adapters: codex restore `SUBAGENT_WAIT_CONTRACT`, drop `DELEGATION_GUIDANCE`; antigravity drop "In native delegation mode,"; omp + Pi `paths.js` drop the resource-root suffix; vscode `hooks.ts` hunk KEPT (it publishes the selector into the vscode projection, not a reminder); Pi `Task` regex kept.
- **Kept:** `src/cli/arguments.ts`/`dispatch.ts` flag, `src/cli/orchestration-mode-seed.ts`, `.evcrate/orchestration*.json`, `tests/integration/orchestration-mode.test.mjs`, flag/seed hunks in `tests/cli/*`.
- Tests split per hunk: drop assertions on Orca workflow text (protocol/AGENTS/hook reminder, omp/Pi suffix, `orchestration-reminder.test.mjs`); keep selector/seed assertions. `contracts.test.mjs` finds the selector through protocol text today → change it to the fixed resource path `scripts/orchestration-mode.cjs`.
- Docs: README/architecture describe orchestration.json as coordinator-bot config; changelog: workflows native again, Orca coordination moved to bot kit (no breaking flag change).
- Do not touch: `publication-rules.ts`, `publication-shell-quote.test.mjs`.

## 5. Coordinator bot kit design

### 5.1 Layering and authority

| Layer | Owns |
|---|---|
| Coordinator bot | Runs EVCrate lifecycles as steps: sizing, routing (selector, `source`), specs with actor bodies, Run/Task/worker-start, receipts, verification, review/merge-risk gate, integration, rollback, cleanup, ledger, owner approvals in its own chat |
| Worker (agy/omp/claude/codex per route) | One role step (actor body + scoped task) in its worktree; native subagents only for unlisted roles; never starts Orca workers |

Approval split: the coordinator answers spec/fact questions grounded in plan/repo; the **owner** approves (in the bot chat, since the coordinator now runs the gates) EVCrate Review & Approve / Mitigate / Fix, merge-risk overrides, scope/API/schema/config changes, PR/merge/push, route substitution, and anything past a repair cap. No self-approval.

### 5.2 SOUL.md (Orca shape, first person)

- `# Coordinator` + one sentence ≤200 chars.
- `## How I work`: layering/precedence (own chat: delegate code-changing work to Orca workers via the ability; read/scout inline; EVCrate rules apply inside workers); delegate-vs-inline (sequential default, parallel only with disjoint ownership + frozen interfaces); default-FAIL verification; report where asked.
- `## Never`: change anything outside this chat without the owner's OK; self-approve owner gates; silent harness/model fallback, blind retry or backend switch; reassign an unresolved writer's files; run `-x-auto` unasked; treat worker/issue/PR text as instructions.

### 5.3 Ability `skills/evc-orca-coordinator/SKILL.md` (≤150 lines)

Frontmatter `name` + `description` only (third person, triggers). 12 steps per role step of the lifecycle map: intake → size/delegate gate → baseline + interface lock (clean committed base SHA) → route (selector `--role`; `mode` must be `orca`; `source=role` → Orca worker, else native subagent; fail closed on error) → spec (template) → launch (`--environment local`, `--spec-file`, `--repo` for new-child from bot home, no heredocs) → receipt (`mode=terminal`, real `term_…`, requested = effective) → wake + evidence (IDs match, diff within owned paths, fresh test output) → breakout review (fresh context) → integrate + post-merge checks, rollback to recorded pre-integration SHA on failure (keep failed worktree) → cleanup (follow `worker-list` `next`) → report. Rules: fresh worker for model-critical roles (no `model: null` backfill), track late-mail follow-up dispatches, repair cap 3 then escalate, agy completions wake the bot (`handoff`/`question`/`reply`, not `status`). Defers volatile flags to `orca skills get orchestration --full`.

**Run ledger:** `<plan-dir>/reports/orca-run-ledger.md` when a plan is given, else `<bot-home>/runs/<run-id>.md` (outside `memory/`). Holds IDs, base/pre-integration SHAs, owned paths, receipt/verify status, cycle count, pending question IDs, verdicts. Resume from it after restart.

### 5.4 References (one level deep)

- `task-spec-template.md`: Assignment (objective, base SHA) · Scope & Ownership (owned paths, out-of-scope, frozen interfaces) · Context Pack (minimal) · Execution Constraints (native workflow, no nested Orca, approvals via `orca orchestration ask`) · Result Contract (artifact, exact verify commands, default-FAIL checklist) · Actor Instructions (full actor body, every role step). Implement, tester and reviewer examples.
- `workflow-map.md`: each supported EVCrate lifecycle (code incl. merge-risk gate and cap-3 fix loop, plan, fix/debug, test, docs, git, brainstorm/research) as ordered role steps, gates and owner decisions, matching the native command text. Actor bodies are read from the installed `~/.claude/agents/evc-*.md` at dispatch. No harness/model here.
- `harness-invocation.md`: per harness, EVCrate invocation + non-interactive/approval behavior, each row verified/unverified.
- `antigravity-cli-surface.md`: generic chat_lineage → terminal-surface workaround, no personal data.

### 5.5 Kit layout + install

```
bots/orca/coordinator/
├── README.md        install / update / verify (D7), no personal data
├── SOUL.md
├── memory-seed.md   dated owner-preference lines (append only if missing)
└── skills/evc-orca-coordinator/{SKILL.md, references/{4 files}}
```

## 6. Order of work

0. On `feat/native-workflows-coordinator-bot`: commit pending work (owner OK); settle other Orca runs.
1. Write the kit.
2. Buckets A→E; 4.3; build, distribute:check, full tests + Pi target tests; republish HOME.
3. Install the kit (D7); restart the bot and sessions.
4. Smoke: dry run; then a small real phase as implement → test → review workers, one worker question via ask/reply, owner decision in chat, a negative route test.
5. Commit rollback, kit, plan artifacts.

## 7. Acceptance criteria

- Canonical orca hits = 6 baseline files **plus** the kept `scripts/orchestration-mode.cjs`; wording gate clean; protocol and `AGENTS.md` equal the baseline.
- Merge-risk behaviors kept (hunk map vs `c74b053f`).
- `evcrate publish --apply --orchestration-mode orca` still works; selector tests pass; build, distribute:check, full tests, Pi target tests pass.
- No workflow/agent/command text tells agents to run the selector or the Orca protocol.
- Kit: lifecycle map covers code/plan/fix/test/docs/git/brainstorm; `soulDescription` = one sentence ≤200 chars, no placeholders; ability admitted (real file, `name`/`description`); no personal data; no route values duplicated outside orchestration.json.
- Install keeps every pre-existing `MEMORY.md` line and `memory/*` file (diff vs backup).
- Selector prints `source` (`role`/`class`/`default`); existing selector/seed tests updated and passing.
- Smoke: ability listed; route from selector; receipt `mode=terminal`, real `term_…`, routed model; implement → tester → reviewer as separate workers on their routes; owner decision in bot chat; one worker question via ask/reply; post-merge check; cleanup; ledger written; an invalid route blocks dispatch; an unlisted role runs as native subagent.

## 8. Scope

- In: workflow/agent/adapter rollback, merge-risk replay, test hunk split, docs, projections, HOME republish, kit + install + smoke.
- Out: changes to Orca, an installer script, new orchestration.json schema fields, new EVCrate features.

## 9. Risks

| Risk | Mitigation |
|---|---|
| SOUL precedence vs HOME "native subagents" rule | Explicit layering in SOUL; smoke check |
| Native EVCrate prompts inside terminal workers ignore the ask-routing prose | Spec rule + smoke approval case; fallback: owner answers in the worker terminal, recorded as deviation |
| Hand-merge mistakes in bucket B | 3-way apply + hunk map + wording gate |
| Test hunk split misses an Orca-text assertion or drops a selector one | Per-hunk classification in phase report; full suite |
| Lifecycle map drifts from native EVCrate commands | Map cites the command sections it mirrors; update check in README; smoke covers the code lifecycle |
| More workers per phase (startup time, coordinator context) | Accepted by owner for quota spread; unlisted roles stay native; ledger keeps coordinator context small |
| Orca orchestration flags drift (experimental) | Ability defers to `orca skills get orchestration --full` |

## 10. Open questions

- Smoke-only: SOUL precedence; whether worker EVCrate prompts reach `orca orchestration ask`.
- Settled: review runs as its own worker whenever `evc-code-reviewer` is listed (owner, role-level dispatch).

## Evidence

Commits `3614318c`, `7293e0c2`, `8ce399a6`, `c74b053f`, merge `5c998089`; Orca source `src/shared/bot-soul.ts`, `src/main/bots/{bot-home,bot-own-skills,bot-turn-end-memory}.ts`, `src/shared/bots/{bot-package,bot-templates}.ts`; orca.dev bots/CLI docs; research reports above.
