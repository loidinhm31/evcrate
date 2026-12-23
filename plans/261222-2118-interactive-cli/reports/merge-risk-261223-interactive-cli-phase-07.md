# Merge Risk Assessment: Interactive CLI — Phase 07 (Docs)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Base ref:** `f891e9497e187573ceb05b01fc13bebfd17b812c` (verified commit)
- **Merge base:** `f891e9497e187573ceb05b01fc13bebfd17b812c`
- **Source:** Working tree at `HEAD` `84630a30052f6e53a98380e3760b0a4836e7c634` (`feat/interactive-cli`, clean before report writes)
- **Plan context:** `plans/261222-2118-interactive-cli/plan.md` (Phase 07: `plans/261222-2118-interactive-cli/phase-07-docs.md`)
- **Diff stat:** 9 files changed, +313 insertions, -43 deletions (all Markdown documentation)

## Visual Summary

```diff
 Documentation surface (f891e949..84630a30, docs only)
 ├── README.md                     (+16/-7, 298L)  CLI ref: bare evcrate, orca-coordinator, orchestration set
 ├── docs/
+│   ├── interactive-cli.md        (+226L, NEW)    Full guide: menu, keys, new machine, Bots, Targets, exits, platforms
 │   ├── code-standards.md         (+11/-2)        Drop "one-shot"; add bots, orchestration set, EPIPE & menu->main()
 │   ├── codebase-summary.md       (+18/-6)        Coordinator template; 17 src/bots/ + 18 src/cli/interactive/ modules
 │   ├── orca-bot-architecture.md  (+11/-7)        Coordinator grammar, project:null compat, update --all drift stop
 │   ├── project-changelog.md      (+9/-1, 788L)   2026-12-23 entry for all 5 behavior changes
 │   ├── project-overview-pdr.md   (+9/-6)         FR-4 single commands + interactive mode
 │   ├── project-roadmap.md        (+3/-1)         Interactive CLI IN PROGRESS row + Windows follow-up
 │   └── system-architecture.md    (+12/-11, 792L) Coordinator template, orchestration set vs publish, src/cli/ link
 └── src/, tests/, bots/, config   (0 changes)
```

```mermaid
flowchart LR
    Guide["docs/interactive-cli.md (new)"]
    README["README.md"]
    Arch["system-architecture.md / orca-bot-architecture.md"]
    Meta["code-standards.md / codebase-summary.md / PDR / roadmap / changelog"]
    README --> Guide
    Arch --> Guide
    Meta --> Guide
```

## Risk Card

**Merge risk: low**

**Alignment:** decent 👀
- All 9 changed files match `plans/261222-2118-interactive-cli/phase-07-docs.md` `allowed_files`; line limits (`README.md` 298<300, `docs/system-architecture.md` 792<800, `docs/project-changelog.md` 788<800), grep gates (`one-shot`, unsupported-Coordinator), `git diff --check`, and all 39 added/changed links pass.
- Three concrete documentation accuracy gaps remain: `docs/interactive-cli.md:146` omits `.evcrateignore` and project-scope replaced settings/hooks vs `src/cli/interactive/replaced-settings.ts:11-24`; edited line `docs/orca-bot-architecture.md:152` still says to update project bots to `1.1.0` despite `bots/orca/project-bot/template.json:4` (`1.2.0`) and `bots/orca/coordinator/README.md:139`; `docs/interactive-cli.md:107` narrows `missing` to gone records (omitting unreadable/invalid manifests in `src/bots/bot-inventory.ts:78-80`).

**Impact:** small ✅
- Pure Markdown documentation change (`git diff --stat f891e949..84630a30`: 9 `.md` files, 0 source, test, config, manifest, or hook changes).
- Zero blast radius on runtime code, package exports, auth, permissions, or state migrations; `docs/interactive-cli.md:146`'s partial home backup list is bounded at runtime by the menu's pre-confirm summary (`src/cli/interactive/publish-summary.ts:86`).

**Verification:** decent 👀
- Directly verified: `wc -l`, both phase-07 `grep` gates (exit 0), `git diff --check` (exit 0), automated link/anchor check across all 9 files (39/39 added/changed links resolve; 102 pre-existing broken links unchanged), and line-by-line source/test audit against `src/cli/interactive/*.ts`, `src/cli/*.ts`, `src/bots/*.ts`, and `tests/cli/interactive-*.test.mjs`.
- Evidence gaps: no separate `evc-tester` run in Phase 7 (full suite runs in Phase 8); live Linux menu comparison was reported by implementer only; VS Code companion prompt (`src/cli/vscode-companion-installation.ts:386-399`) and Windows/macOS behavior (`src/cli/interactive/targets-area.ts:24-28`) are verified from source and unit tests, not live on a VS Code host or Windows/macOS terminals.

**Rollback cost:** low ✅
- Purely additive and editorial Markdown files (`docs/interactive-cli.md` plus 8 docs); reversible via a single `git revert` with no state, schema, or consumer compatibility impact.

**Error detection:** N/A ✅
- Directly observed diff (`git diff --stat f891e949..84630a30`) touches only `README.md` and `docs/*.md`; no production runtime path, config, manifest, or hook is affected.

## Evidence Table

| Category | Evidence | Observed Result |
|---|---|---|
| Scope & hygiene | `git rev-parse --verify f891e949^{commit}`; `git merge-base f891e949 HEAD`; `git diff --stat f891e949 84630a30`; `git diff --check f891e949 84630a30`; `git status --short --untracked-files=all -z` | Base `f891e949` = merge base; 9 Markdown files (+313/-43); exit 0; clean tree before report writes |
| Line-count constraints | `wc -l README.md docs/system-architecture.md docs/project-changelog.md` | 298 (<300), 792 (<800), 788 (<800); exit 0 |
| Forbidden-phrase gates | `! grep -n -i 'one-shot' ...`; `! grep -n -i -E 'not bundled\|not an .evcrate bots. template' ...` | Both exit 0 (0 matches) |
| Link & anchor check | Node check across all 9 changed files and `git diff -U0` added lines | 39/39 added/changed links resolve; 102 pre-existing broken links untouched |
| Source & test audit | Inspected `src/cli/interactive/*.ts`, `src/cli/*.ts`, `src/bots/*.ts`, `src/errors/control-plane-error.ts`, `tests/cli/interactive-*.test.mjs`, `bots/orca/*/template.json` | Found 0 Critical, 3 Warnings (`docs/interactive-cli.md:146`, `docs/orca-bot-architecture.md:152`, `docs/interactive-cli.md:107`), 5 Suggestions |
| Test suite / live runs | Not run in Phase 7 (Phase 8 runs full suite); Windows/macOS and VS Code companion prompt unverified live | Capped Verification at `decent 👀` |

## Unresolved Questions

None.
