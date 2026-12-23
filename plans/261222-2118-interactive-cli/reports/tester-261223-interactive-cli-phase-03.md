# Tester report: interactive CLI phase 03 (Coordinator kit and library support)

**Head tested:** 248e33e886435892e143cf087b38aba67e61c481 (feat/interactive-cli). **Base:** 2ef3c64057a54762b7841a00899181af8eddb9cb.
**Operation:** `run` (evc-cmd-test). Read-only: no product, test, config, kit, plan or doc edits. No publish, no bot install, no CLI run against a real home.
**Procedure loaded:** `/home/loidinh/.claude/skills/test/references/test-principles.md`, `code-validation.md`. (`.claude/skills/test/references/` does not exist in this worktree; the installed copy was used.)
**Overall disposition:** PASS for every scoped command and every acceptance item, with the gaps listed in section 4.

## 1. Commands on head SHA

| Command | Exit | Tests | Pass | Fail | Skip | Notes |
|---|---|---|---|---|---|---|
| `npm run build` | 0 | - | - | - | - | No errors. |
| `node --test tests/bots/coordinator-kit.test.mjs` | 0 | 8 | 8 | 0 | 0 | |
| `node --test tests/bots/workflow-map-routing.test.mjs` | 0 | 29 | 29 | 0 | 0 | File unchanged in diff. |
| `npm run test:bots` | 0 | 118 | 118 | 0 | 0 | |
| `npm run test:cli` | 0 | 261 | 260 | 0 | 1 | Skipped: "Windows native context and reparse contract suite" (`# Windows-only suite`). |
| `git status --porcelain` | 0 | - | - | - | - | Empty before and after the run. |

All four test commands ran in parallel, each with its own TMPDIR under `/var/tmp/evc-tester-bjLrYg`. No ENOSPC or load failures. No retries were needed.

## 2. Acceptance items mapped to tests

**coordinator-template-kit**

| Acceptance item | Test (read from code) | Status |
|---|---|---|
| `loadBotTemplate` loads kit as orca-coordinator 1.0.0 | `coordinator-kit.test.mjs` "the kit loads as orca-coordinator 1.0.0": checks templateId, version, exact `managed` list, SKILL.md present, README absent, seed ids. | Covered |
| Discovery text ignores status entries without a project | "project-bot discovery ignores status entries without a project": regex on the rule line and on "a memory line without an entry". | Covered as text only. The ignore behaviour is a rule read by the agent, not executable code. See gap G1. |
| Workflow-map routing test still passes | `workflow-map-routing.test.mjs`: 29/29 pass, file unchanged. | Covered |

**bots-without-project**

| Acceptance item | Test | Status |
|---|---|---|
| Manifest with project null round-trips; partial project rejected | `bot-manifest.test.mjs` "a manifest without a project round-trips, a partial project is still rejected": round-trip, serialized `"project":null`, and rejects each missing key, `undefined`, `{}`, `[]`, `''`, `false`, `0`, and an unknown key. | Covered |
| Install and update plans need no project | "a fresh install needs no project and applies cleanly" (plan, apply, manifest `project: null`, status `current`); "an update from 1.0.0 to a changed kit ..." (plan, apply, owner files kept). | Covered |
| Project placeholder without project fails VALIDATION_INVALID | `bot-soul-renderer.test.mjs` "without a project, bot.name still renders..." for each `project.*` name; kit test "a template that names the project fails without one" (install and update). | Covered |
| Hand-installed Coordinator conflicts without force | "a Coordinator installed by hand conflicts without force": `DRIFT_DETECTED`, no writes, snapshot unchanged. | Covered |
| With force, seed lines not duplicated | "force takes over a hand-made install without repeating its seed lines": 5 seeds already present, only 2 added, owner lines kept, seed ids recorded. | Covered |

## 3. Requirements and constraints

| Item | Evidence | Status |
|---|---|---|
| Template id `orca-coordinator`, 1.0.0, three managed modes | Kit test 1 (exact `managed` deepEqual). | Covered |
| SOUL blocks `how-i-work` and `never` | Kit test 1 (`blocks` list). Markers in SOUL.md confirmed by diff. | Covered |
| Each seed has stable id, text kept | `SEED_IDS` deepEqual in kit test 1; seed text compared with base by me (section 5). | Covered |
| Seed text unchanged, no duplicate lines | Force test; my base comparison. | Covered |
| Library install, update, status work with project null | Fresh install, update, `botsStatus`/`listBots` tests. | Covered |
| Project placeholder without project = VALIDATION_INVALID | Renderer and kit tests. | Covered |
| Project-bot manifests, output and hashes unchanged | Literal byte test in `bot-manifest.test.mjs` passes on head. The serializer is not in the diff. `bots/orca/project-bot` is not in the diff. | Covered (see G2) |
| Discovery text on project null entries | Text test only. | Gap G1 |
| Constraint: manifest schemaVersion stays 1 | Kit test asserts `schemaVersion === 1`. | Covered |
| Constraint: only markers added to SOUL.md, wording stays | Section 5. | Covered by my diff check |
| Constraint: seed text same, only date placeholder becomes seed id | Section 5. | Covered by my diff check |
| Constraint: CLI still refuses template until phase 4 | `bot-template-registry.ts` keeps `UNBUNDLED_TEMPLATES = ['orca-coordinator']`. `bots-cli.test.mjs` lines 130-132 assert exit 3 and `CAPABILITY_UNSUPPORTED` for install, update and list with that template. `bot-template-loader.test.mjs:95` asserts the same. All pass. | Covered |
| Constraint: each file under 200 lines (owner: source files only) | Changed source files: manifest 125, renderer 53, install-plan 85, update-plan 123, inventory 96. Tests: kit 170, manifest 77, renderer 46. | Met |
| Constraint: `inventory` returns `project: null` | Kit test "a fresh install..." (`listed.project`, `status.project`). | Covered |

## 4. Gaps and what could not be checked

- **G1.** The discovery rule (status entries with `project: null` are ignored) is verified only by a regex on the markdown. No executable code consumes that rule. The phase text describes it as agent guidance, so this is an accepted limit, not a code defect.
- **G2.** The literal project-bot manifest bytes were captured from source, not from the base tree. I did not run base code. The test passes on head, and the diff shows no change to the serializer, the project-bot template, or the project-bot output. That supports "unchanged", but I did not check it against base output.
- **G3.** Not tested: an older evcrate reading a manifest with `project: null` reports it invalid. This is a stated risk in the phase, not an acceptance item. No changelog entry was checked (docs out of scope).
- **G4.** Windows-only native context suite skipped on Linux (existing skip, not counted as passed).
- **G5.** Not run: `test:protocol`, `test:adapters`, `test:integration`, and the other suites outside the scope of the bots and CLI tests. No full-suite claim is made.
- **G6.** Not run against a real Orca bot home (out of scope by spec).

## 5. My checks against base

- **SOUL.md:** `git show 248e33e8:bots/orca/coordinator/SOUL.md` with `evcrate:managed` lines removed is byte-identical to the base file. The only added lines are the four marker lines.
- **memory-seed.md:** normalising each new `- [seed:<id>] ` prefix to `- YYYY-MM-DD ` gives bullets identical to base. Only the header sentence changed. Seed texts are unchanged.
- **Existing tests:** `git diff` on `tests/bots` shows one removed line in total: the import in `bot-manifest.test.mjs`, which adds `readText` to the same import. No assertion removed or weakened. `workflow-map-routing.test.mjs` and `bot-template-loader.test.mjs` are unchanged.
- **Product code:** `bot-manifest.ts` keeps the same `checkProject` rules for non-null projects. `undefined` project is rejected by `assertExactKeys`, as the test shows.

## 6. Claims from the implementer

- coordinator-kit 8 pass: confirmed.
- workflow-map-routing 29 pass: confirmed.
- `test:bots` 118 pass: confirmed.
- `test:cli` 260 pass, 1 skipped: confirmed (261 total).
- SOUL.md and seed text identical to base: confirmed (section 5).
- Manifest literal proves bytes unchanged: partly confirmed (G2).
- CLI still refuses template: confirmed by tests.
- Force install does not repeat seed lines and keeps other memory lines: confirmed by test.

## 7. Artifacts and cleanup

- Logs were in `/var/tmp/evc-tester-bjLrYg` and are deleted at the end of this run as the spec requires. Key counts are quoted in section 1.
- No failures occurred, so nothing needs quoting.
- Tracked files unchanged: `git status --porcelain` is empty.

## Unresolved questions

- Should the discovery rule (G1) have an executable check, or is text evidence enough for an agent-facing doc?
- Is an older-evcrate downgrade note (G3) required in the changelog before phase 4?
