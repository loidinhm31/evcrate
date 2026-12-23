# Merge Risk Assessment (Round 2): Interactive CLI — Phase 07 (Docs)

- **Mode:** `--assess-only`
- **Scope:** Working tree vs merge base (`f891e9497e187573ceb05b01fc13bebfd17b812c..HEAD`, `HEAD = 162d4f27c68733041eab801d02c299039d2cb6e3`, branch `feat/interactive-cli`, clean working tree at assessment time)
- **Alignment Context:** `plans/261222-2118-interactive-cli/plan.md` and `plans/261222-2118-interactive-cli/phase-07-docs.md` (`interactive-mode-docs`)
- **Diff Summary:** 9 Markdown files changed, `+344 / -53` lines (zero code, test, kit, manifest, hook, or config edits)

## Visual Summary

```mermaid
flowchart TD
    Base["f891e949 (base)"] -->|"9 docs (+344/-53)"| Head["162d4f27 (HEAD)"]
    Head --> Guide["docs/interactive-cli.md (NEW, 246L)<br/>Menu, keys, New machine, Bots, Targets, exits"]
    Head --> Readme["README.md (298L < 300)<br/>CLI ref, Coordinator, orchestration set"]
    Head --> Arch["system-architecture.md (792L) / orca-bot-architecture.md<br/>codebase-summary.md / code-standards.md"]
    Head --> Meta["project-overview-pdr.md / project-changelog.md (788L)<br/>project-roadmap.md"]
```

```text
git diff --stat f891e9497e187573ceb05b01fc13bebfd17b812c --
├── README.md                     (+16 / -7,  298L)
├── docs/code-standards.md        (+11 / -2,  559L)
├── docs/codebase-summary.md      (+24 / -10, 531L)
├── docs/interactive-cli.md       (+246,      246L, NEW)
├── docs/orca-bot-architecture.md (+17 / -10, 187L)
├── docs/project-changelog.md     (+9 / -1,   788L)
├── docs/project-overview-pdr.md  (+9 / -6,   394L)
├── docs/project-roadmap.md       (+3 / -1,   248L)
└── docs/system-architecture.md   (+12 / -13, 792L)
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- All 9 changed files match `plans/261222-2118-interactive-cli/phase-07-docs.md:57` `allowed_files` 1:1 with zero drive-by edits outside scope (`git diff --stat f891e949..162d4f27`).
- Every Phase 7 requirement, Context Pack mandate, and round-1 review finding (W1–W3, S1–S5, `1.1.0` -> `1.2.0`) is resolved: line budgets met (`README.md` 298 < 300, `docs/system-architecture.md` 792 < 800, `docs/project-changelog.md` 788 < 800), zero `one-shot` or unsupported-Coordinator matches, and pre-publish backup table + `.evcrate.json` caveat added (`docs/interactive-cli.md:149-160`).

**Impact:** small ✅
- Documentation-only diff across 9 Markdown files (`+344 / -53`); zero runtime code, tests, kit templates, manifests, hooks, or settings files changed.
- Out-of-scope product/linked-doc gaps (`src/cli/interactive/replaced-settings.ts:11-24` omitting `.evcrate.json`; `docs/upgrade-backup-and-leftover-guidance.md:17-29` narrower backup list) are mitigated by `docs/interactive-cli.md:149-160` and introduce no new regression from this diff.

**Verification:** decent 👀
- Directly verified: `wc -l` (298 / 792 / 788, exit 0), `! grep -n -i 'one-shot'` (exit 0), `! grep -n -i -E 'not bundled|not an .evcrate bots. template'` (exit 0), `git diff --check` (exit 0), 42/42 added/changed Markdown links & anchors resolve (0 broken), tracked `verification-and-smoke.md` checked (`git ls-files`, commit `9858c1a75`), and claims cross-checked against `src/cli/interactive/*.ts`, `src/bots/bot-inventory.ts`, `src/distribution/publication-plan.ts`, build manifests, and unit tests (`tests/bots/bot-update-safety.test.mjs`, `tests/cli/interactive-bots.test.mjs`).
- Evidence gaps capping at `👀`: no fresh live menu run after round-2 doc edits (unreadable-file `drifted`, VS Code companion prompt, and Windows/macOS disabled `Targets` verified from source/unit tests only), and full suite (`npm test`, `release:check`, `distribute:check`) runs in Phase 8.

**Rollback cost:** low ✅
- Pure Markdown documentation changes (`9 files`); trivially reversible via a single `git revert` with no state, schema, or published-artifact migration.

**Error detection:** N/A ✅
- No production runtime path, CLI code, manifest, hook, or config file is modified (`git diff --stat f891e949..162d4f27` contains only 9 `.md` files).

## Evidence Table

| Check / Artifact | Command / Location | Observed Result |
|---|---|---|
| Diff scope & merge base | `git merge-base f891e9497e187573ceb05b01fc13bebfd17b812c HEAD` | `f891e9497e187573ceb05b01fc13bebfd17b812c`; 9 `.md` files, `+344 / -53` |
| Working tree cleanliness | `git status --short --untracked-files=all -z` | Empty before writing reports |
| Line-count constraints | `wc -l README.md docs/system-architecture.md docs/project-changelog.md docs/interactive-cli.md` | `298`, `792`, `788`, `246` (all under budget; exit 0) |
| Banned phrasing checks | `grep -n -i 'one-shot' ...`; `grep -n -i -E 'not bundled\|not an .evcrate bots. template' ...` | 0 matches for both |
| Patch whitespace check | `git diff --check f891e949..162d4f27` | Exit 0, no issues |
| Link & anchor check | Node link/anchor check across `git diff -U0 f891e949..162d4f27` | 42/42 links resolve, 0 broken (9/9 in `84630a30..162d4f27`) |
| Live-run report tracking | `git ls-files plans/261215-2350-coordinator-evc-cmd-routing/reports/verification-and-smoke.md` | Tracked in git (commit `9858c1a75`) |
| `.evcrate.json` publish behavior | `.evcrate/build-manifest-*.json`, `src/distribution/publication-plan.ts:456-459`, `src/cli/interactive/replaced-settings.ts:11-24` | Replaced in 5 targets (both scopes) + Codex project; omitted from `REPLACED_SETTINGS`; accurately warned at `docs/interactive-cli.md:158` |
| Unreadable-file `drifted` | `src/bots/bot-inventory.ts:44-52,86`, `tests/bots/bot-update-safety.test.mjs:97-107,130-137`, `tests/cli/interactive-bots.test.mjs:110,122` | Matches `docs/interactive-cli.md:105` |
| Full repo test/release gates | Deferred to Phase 8 (`plans/261222-2118-interactive-cli/phase-08-verification-gates.md`) | Not run in Phase 7 (docs-only) |

## Unresolved Questions

1. Should `src/cli/interactive/replaced-settings.ts` be updated in a follow-up to list `.evcrate.json` (for Claude, Antigravity, OMP, Pi, Copilot in both scopes and Codex in project scope) so interactive publish step 3 names it before overwrite?
2. Should out-of-scope `docs/upgrade-backup-and-leftover-guidance.md:17-29` (and `bots/orca/coordinator/README.md:62`) be aligned with `docs/interactive-cli.md:149-160`'s full replaced-file list in a follow-up?
