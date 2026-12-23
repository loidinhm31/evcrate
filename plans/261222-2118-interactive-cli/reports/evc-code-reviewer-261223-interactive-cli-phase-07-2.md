# Code Review (Round 2): Interactive CLI — Phase 07 (Docs)

- **Reviewer:** `evc-code-reviewer`
- **Plan:** `plans/261222-2118-interactive-cli/plan.md` / `phase-07-docs.md` (`interactive-mode-docs`)
- **Base SHA:** `f891e9497e187573ceb05b01fc13bebfd17b812c`
- **Previous Review SHA:** `84630a30052f6e53a98380e3760b0a4836e7c634` (first review)
- **Head SHA:** `162d4f27c68733041eab801d02c299039d2cb6e3` (`feat/interactive-cli`)
- **Score:** **9.5 / 10** (0 Critical, 0 In-Scope Warnings, 2 Out-of-Scope Warnings, 2 Suggestions)
- **Merge Risk Report:** `plans/reports/merge-risk-261223-interactive-cli-phase-07-2.md` (Overall: **low**)

## First Review Findings — Resolution Status

Every finding from round 1 (`84630a30`) is **resolved** in `162d4f27` (fix diff: 5 files, `+44 / -23`):

| Round 1 ID | Status | Evidence in `162d4f27` |
|---|---|---|
| **W1** (incomplete pre-publish backup list) | **Resolved** | `docs/interactive-cli.md:149-160` adds Home + This project table matching `src/cli/interactive/replaced-settings.ts:11-24` (Claude, Codex, Antigravity home/project hooks, every harness `.evcrateignore`), plus line 158 warning for `.evcrate.json` (except `~/.codex/.evcrate.json`) and noting step 3 omits `.evcrate.json`. |
| **W2** (`docs/orca-bot-architecture.md:152` stale `1.1.0`) | **Resolved** | Updated to `1.2.0` at `docs/orca-bot-architecture.md:144-152`, `docs/codebase-summary.md:54,119,126,128,131`, and `docs/system-architecture.md:184`; fixed invalid `evcrate bots update --dry-run` (added `--name <bot-name>`) at `docs/orca-bot-architecture.md:146` and `docs/codebase-summary.md:128`. |
| **W3** (`missing`/`drifted` omitted unreadable/corrupt cases) | **Resolved** | `docs/interactive-cli.md:105-108` now covers missing/unreadable files and damaged `SOUL.md` markers under `drifted`, unreadable `bot.json` under `identity-mismatch`, and gone folder/record or unreadable record (`error`) under `missing`, matching `src/bots/bot-inventory.ts:44-52,70-88` and `src/cli/interactive/bots-area.ts:47`. |
| **S1** (`orchestration set` only mentioned turning on Orca) | **Resolved** | `docs/project-changelog.md:13` updated to *"sets the mode, `orca` or `native`, without publishing"*. |
| **S2** (Bot Update prompt names & No vs Esc) | **Resolved** | `docs/interactive-cli.md:113-120` names `Update N bot(s)?` and `Overwrite the local edits of <bot-name>?` in `src/cli/interactive/bots-update-flow.ts:75-115` order and clarifies No skips only that question while Esc cancels all. |
| **S3** (`Targets -> Orca mode` prompt & error disabled state) | **Resolved** | `docs/interactive-cli.md:181-188` names `Turn on Orca mode?` and lists all three disabled reasons, including unreadable `~/.evcrate`/publication record (`error PATH_UNSAFE`, matching `src/cli/interactive/orca-mode-flow.ts:30-51,84`). |
| **S4** (missing publish `--dry-run`, `Project id` start char, branch in worktree) | **Resolved** | `docs/interactive-cli.md:88` adds `evcrate publish --dry-run --target <harness>`; `:132` adds start-char + 128-char rule; `:134` adds linked-worktree / detached-HEAD rule (`src/cli/interactive/project-form.ts:10,50-54`). |
| **S5** (additional command-only actions) | **Resolved** | `docs/interactive-cli.md:238-239` adds `bots update --force` for `identity-mismatch`, `bots install --force` over existing files (except hand-copied Coordinator), `--home`, `--state-home`, and non-interactive VS Code flags. |

## Scope & Files Reviewed

9 Markdown files changed (`f891e949..162d4f27`: `+344 / -53` lines), matching `phase-07-docs.md` `allowed_files` 1:1. Zero source, test, kit, manifest, or plan edits.

**Changed files reviewed:**
- `docs/interactive-cli.md` (new, 246 lines)
- `README.md` (`+16 / -7`, 298 lines)
- `docs/code-standards.md` (`+11 / -2`, 559 lines)
- `docs/codebase-summary.md` (`+24 / -10`, 531 lines)
- `docs/orca-bot-architecture.md` (`+17 / -10`, 187 lines)
- `docs/project-changelog.md` (`+9 / -1`, 788 lines)
- `docs/project-overview-pdr.md` (`+9 / -6`, 394 lines)
- `docs/project-roadmap.md` (`+3 / -1`, 248 lines)
- `docs/system-architecture.md` (`+12 / -13`, 792 lines)

**Cross-checked read-only against:**
- `src/cli/interactive/` (all 18 modules), `src/cli/{evcrate,orchestration-command}.ts`
- `src/bots/bot-inventory.ts` (and `src/bots/` module count: 17)
- `src/distribution/{publication-plan,publication-rules}.ts`
- `src/adapters/vscode/{configuration-activation-guide,configuration-types}.ts`
- `.evcrate/build-manifest-{claude,codex,antigravity,omp,pi,copilot,vscode}.json`, `.evcrate/source/.claude/.evcrate.json`
- `tests/bots/bot-update-safety.test.mjs`, `tests/cli/interactive-bots.test.mjs`
- `bots/orca/coordinator/{README.md,template.json}`, `bots/orca/project-bot/{README.md,template.json}`
- `docs/upgrade-backup-and-leftover-guidance.md`
- `plans/261215-2350-coordinator-evc-cmd-routing/reports/verification-and-smoke.md`

## Visual Summary (Show-Me)

```mermaid
flowchart LR
    Base["f891e949 (Pre-Phase 7)"] --> R1["84630a30 (Round 1: 9 docs)"]
    R1 -->|"Fixes: 5 docs (+44/-23)"| R2["162d4f27 (Round 2 HEAD)"]
    R2 --> Guide["docs/interactive-cli.md (246L)<br/>W1 table+.evcrate.json, W3 states, S2-S5"]
    R2 --> Arch["orca-bot-architecture.md & codebase-summary.md<br/>W2 1.2.0 + 7 refs + live-run report"]
    R2 --> Other["system-architecture.md (792L) & project-changelog.md (788L)<br/>1.2.0 pointer & S1 orca|native"]
```

```text
Phase 07 diff (f891e949..162d4f27: 9 files, +344/-53)
├── docs/interactive-cli.md (NEW, 246L) ─── W1/W3/S2/S3/S4/S5 resolved; warns on .evcrate.json
├── README.md (298L < 300) ──────────────── bare evcrate, orca-coordinator, orchestration set
├── docs/code-standards.md ──────────────── removes "one-shot", 1-line EPIPE, menu -> main()
├── docs/project-overview-pdr.md ────────── FR-4 single commands + interactive mode
├── docs/system-architecture.md (792L<800)─ Coordinator template, orchestration set, 1.2.0
├── docs/codebase-summary.md ────────────── 17 src/bots/, 18 interactive/, 1.2.0 + 7 refs, live status
├── docs/orca-bot-architecture.md ───────── 1.2.0 upgrade, valid update cmd, 1.1.0 live-run evidence
├── docs/project-changelog.md (788L < 800)─ 5 behavior changes, S1 orca|native fixed
└── docs/project-roadmap.md ─────────────── Interactive CLI IN PROGRESS + Windows follow-up
```

## Verification Gates Run

| Check | Result | Evidence |
|---|---|---|
| Line-count limits | PASS | `wc -l`: `README.md` 298 (<300), `docs/system-architecture.md` 792 (<800), `docs/project-changelog.md` 788 (<800) |
| Zero `one-shot` in target docs | PASS | `grep -n -i 'one-shot' README.md docs/{project-overview-pdr,code-standards,system-architecture,codebase-summary}.md` -> 0 matches |
| Zero unsupported-Coordinator claims | PASS | `grep -n -i -E 'not bundled\|not an .evcrate bots. template' docs/{orca-bot-architecture,codebase-summary}.md` -> 0 matches |
| Whitespace / patch hygiene | PASS | `git diff --check f891e949..162d4f27` exit 0 |
| Added/changed link & anchor check | PASS | 42/42 links across `f891e949..162d4f27` (9/9 in `84630a30..162d4f27`) resolve, 0 broken |
| Required behavior & safety clauses | PASS | All 6 Phase 7 behavior changes, New machine steps, `update --all` Coordinator drift stop, older-evcrate `project: null` rejection, `orchestration set` exit 4 conflict without touching existing file, EPIPE exit preservation, and Windows follow-up verified |

## Critical Issues

None.

## Warnings

*(No warnings inside Phase 7's own doc diff; both warnings below are out-of-scope product/linked-doc gaps verified from the Context Pack.)*

### W1. `src/cli/interactive/replaced-settings.ts:11-24` (Out of Phase 7 scope — owner decision) — Menu step 3 does not warn when `publish --apply` replaces a user-edited `.evcrate.json`
- **Evidence:** Confirmed across all 7 `.evcrate/build-manifest-*.json` manifests and `src/distribution/publication-plan.ts:456-459` (`preserve` requires `materialization === 'home'`). A republish replaces user-edited `.evcrate.json` (`action: 'update'`) in both HOME and project scopes for `claude` (`.claude/.evcrate.json`), `antigravity` (`~/.gemini/config/.evcrate.json`, `.antigravity/.evcrate.json`), `omp` (`~/.omp/agent/.evcrate.json`, `.omp/.evcrate.json`), `pi` (`.pi/.evcrate.json`), and `copilot` (`.copilot/.evcrate.json`), and in project scope for `codex` (`.codex/.evcrate.json`; `~/.codex/.evcrate.json` is preserved via `home_policy.codex.preserve_paths`). `src/cli/interactive/replaced-settings.ts:11-24` omits `.evcrate.json`, so `src/cli/interactive/publish-summary.ts:39,46,86` never prints `replaces your settings file .../.evcrate.json`.
- **Concrete failure scenario:** A user customizes `codingLevel` (e.g., via `/evc-cmd-coding-level`), `privacyBlock`, `docs.maxLoc`, `plan.*`, `paths.*`, `locale.*`, `trust.*`, `project.*`, or `assertions` in `.evcrate.json` (`.evcrate/source/.claude/.evcrate.json:1-41`), opens `evcrate` -> `Targets` -> `Publish`, trusts step 3's `replaces your settings file` list (which only shows `settings.json`/hooks/`.evcrateignore`), confirms `Publish N harness(es)?`, and silently loses all `.evcrate.json` customizations back to package defaults.
- **Severity:** **Warning (Medium)** — mitigated in Phase 7 by `docs/interactive-cli.md:158` and the generic backup line in `src/cli/interactive/publish-flow.ts:127`, but step 3's explicit file list creates a false sense of completeness. Owner decides whether to add `.evcrate.json` to `REPLACED_SETTINGS` (or preserve it in publication).

### W2. `docs/upgrade-backup-and-leftover-guidance.md:17-29` (Out of Phase 7 scope) — Linked backup guidance lists a narrower subset of replaced files than `docs/interactive-cli.md:149-160`
- **Evidence:** `docs/interactive-cli.md:160` links to `docs/upgrade-backup-and-leftover-guidance.md`, whose table at `:19-25` lists only HOME paths (`.claude/settings.json`, `.codex/config.toml`, `.codex/hooks.json`, `.gemini/config/hooks.json`, and 3 `.evcrateignore` files), omitting project-scope hooks (`.antigravity/hooks.json`, `.agents/hooks.json`), `.evcrateignore` for `codex`/OMP-root/`pi`/`copilot`/`vscode`, and replaced `.evcrate.json` files (similarly pre-existing `README.md:247` and `bots/orca/coordinator/README.md:62`).
- **Concrete failure scenario:** An operator clicks through from `docs/interactive-cli.md:160` to `docs/upgrade-backup-and-leftover-guidance.md` to script pre-publish backups for a project or non-Claude harness, backs up only the listed HOME files, and loses project `.antigravity/hooks.json`, `.agents/hooks.json`, `.evcrateignore`, or `.evcrate.json` edits on `publish --apply`.
- **Severity:** **Warning (Low-Medium, out of Phase 7 scope)** — `docs/upgrade-backup-and-leftover-guidance.md` is outside `phase-07-docs.md` `allowed_files`, so Phase 7 correctly left it untouched; align in a follow-up doc pass.

## Suggestions

### S1. `docs/interactive-cli.md:158` — VS Code does not emit `.evcrate.json`
- **Evidence:** `docs/interactive-cli.md:158` states *"An `.evcrate.json` in a harness folder is replaced too, except `~/.codex/.evcrate.json`."* `.evcrate/build-manifest-vscode.json` has no `.evcrate-vscode/.evcrate.json` owner (and sets `preserve_paths: {".evcrate-vscode": [".evcrate.json"]}`), while `src/adapters/vscode/configuration-activation-guide.ts:93` tells users they may place `.evcrate.json` inside `.evcrate-vscode/.evcrate.json`.
- **Failure scenario:** A VS Code user unnecessarily backs up `.evcrate-vscode/.evcrate.json` before publishing (safe direction, zero data loss).
- **Recommendation:** Optional polish: *"except `~/.codex/.evcrate.json` (and VS Code, which does not write `.evcrate.json`)"*.

### S2. `docs/orca-bot-architecture.md:182-183` — Minor precision nuances vs `verification-and-smoke.md`
- **Evidence:** `docs/orca-bot-architecture.md:183` says *"which harness the Coordinator ran on in those turns"* is not recorded as verified live, whereas `plans/261215-2350-coordinator-evc-cmd-routing/reports/verification-and-smoke.md:55` names one of the four live Coordinator chats as `claude chat 82a7d403` (Gap 1). Also, `verification-and-smoke.md:54-59` records two Coordinator kit fixes applied on 2026-12-22 after the 12-17..12-22 runs (Gap 1 context carry-over; Gap 2 first fix after code), which were unit-tested (`tests/bots/*.test.mjs`) but not re-verified live.
- **Failure scenario:** A future maintainer reading `:182-183` assumes the Gap 1/Gap 2 Coordinator kit fixes were verified live during 2026-12-17..12-22 rather than added after reviewing those runs.
- **Recommendation:** Optional polish: note that cross-harness Coordinator-to-bot pairing and the 2026-12-22 Gap 1/Gap 2 kit fixes were not re-verified live.

## Judgment of Context Pack Reported Points

| Reported Point | Judgment & Severity | Evidence |
|---|---|---|
| **1. Implementer:** Menu not run again after fixes; new wording compared with source; unreadable-file `drifted` from source only | **Accepted with verification note (Low; no doc defect)** | `84630a30..162d4f27` changed 5 `.md` files only. Wording matches `src/bots/bot-inventory.ts:44-52,70-88` and `src/cli/interactive/*.ts`. Unreadable-file `drifted` is also proven by unit tests (`tests/bots/bot-update-safety.test.mjs:97-107,130-137` symlink `SOUL.md` & FIFO `SKILL.md`; `tests/cli/interactive-bots.test.mjs:110,122` disabled row rendering). Carried into Merge Risk Verification (`decent 👀`). |
| **2. Implementer:** Publish replaces user-edited `.evcrate.json` for Claude, Antigravity, OMP, Pi, Copilot (both scopes) and Codex (project scope); menu summary omits it via `replaced-settings.ts` | **Confirmed — Warning (W1, Medium, out-of-scope code/UX gap; doc accurately warns)** | Verified in all 7 `.evcrate/build-manifest-*.json`, `src/distribution/publication-plan.ts:456-459`, `src/distribution/publication-rules.ts:181-190`, `src/cli/interactive/replaced-settings.ts:11-24`, `src/cli/interactive/publish-summary.ts:39,46,86`. User loses `.evcrate.json` customizations (`codingLevel`, `privacyBlock`, `docs.maxLoc`, `plan`, `paths`, `locale`, `trust`, `project`, `assertions`). Owner decides whether menu should name it. |
| **3. Implementer:** `docs/upgrade-backup-and-leftover-guidance.md` has a shorter list than the guide (outside Phase 7 files) | **Confirmed — Warning (W2, Low-Medium, out-of-scope follow-up)** | `docs/upgrade-backup-and-leftover-guidance.md:17-29` omits project-scope hooks, 5 targets' `.evcrateignore`, and `.evcrate.json`. Outside `phase-07-docs.md` `allowed_files`; track in follow-up. |
| **4. Implementer:** Live-run statements in `docs/orca-bot-architecture.md` & `docs/codebase-summary.md` come from `plans/261215-2350-coordinator-evc-cmd-routing/reports/verification-and-smoke.md` | **Verified & tracked in git — Suggestion (S2, Low)** | Confirmed tracked in git (`git ls-files` matches; commit `9858c1a75`). `docs/codebase-summary.md:131` and `docs/orca-bot-architecture.md:182-183` accurately match Smokes 1–5, 12-17..12-22 real work, and `1.2.0` repo-only status; minor S2 nuance on `claude chat 82a7d403` and unverified-live Gap 1/2 kit fixes. |

## Positive Observations

- Every single round-1 warning, suggestion, and stale `1.1.0` passage was resolved cleanly without breaking line budgets (`README.md` 298, `docs/system-architecture.md` 792, `docs/project-changelog.md` 788) or links (42/42 resolve).
- Honest handling of `.evcrate.json` in `docs/interactive-cli.md:158` proactively protects users from an underlying code gap without falsely claiming step 3 lists it.
- Live-verification claims in `docs/orca-bot-architecture.md:182-183` and `docs/codebase-summary.md:131` are strictly bounded to what `verification-and-smoke.md` actually proved.

## Merge Risk Summary (`--assess-only`)

Full brief in `plans/reports/merge-risk-261223-interactive-cli-phase-07-2.md`.

**Merge risk: low**

- **Alignment:** good ✅
- **Impact:** small ✅
- **Verification:** decent 👀
- **Rollback cost:** low ✅
- **Error detection:** N/A ✅

## Unresolved Questions

1. **Owner decision (W1):** Should `src/cli/interactive/replaced-settings.ts` include `.evcrate.json` (for Claude, Antigravity, OMP, Pi, Copilot in both scopes and Codex in project scope) so publish step 3 warns users before overwriting their `.evcrate.json` customizations, or should `.evcrate.json` be added to `preserve_paths` / left as documented in `docs/interactive-cli.md:158`?
2. **Owner decision (W2):** Should `docs/upgrade-backup-and-leftover-guidance.md:17-29` (and `bots/orca/coordinator/README.md:62`) be updated in a follow-up to match `docs/interactive-cli.md:149-160`'s full replaced-file table?
