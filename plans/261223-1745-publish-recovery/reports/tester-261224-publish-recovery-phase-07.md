# Tester report: publish-recovery, phase 07 (publish-recovery-gates)

Branch `feat/publish-recovery`, head `3d2bfd0f` (base `d7fdcc0f`). All runs on this commit. Real home, main checkout and this repo were not written to. Only temp folders under `/var/tmp/evc-tester-vcHw57` were used; removed at end.

## Checklist

| # | Item | Result | Evidence |
|---|---|---|---|
| 1 | `npm run build:all` | PASS exit 0, 1.4 s | gates/build-all.log |
| 2 | test:protocol | PASS 17/0 | exit 0 |
| 3 | test:bots | PASS 130/0 | exit 0 |
| 4 | test:cli | PASS 345/0, skipped 1 (`Windows native context and reparse contract suite`, Windows-only) | exit 0 |
| 5 | test:publication | PASS 1227/0 | exit 0, 1307 s |
| 6 | test:scopes / registry / primitives / cutover / installer:linux | PASS 5/0, 32/0, 42/0, 7/0, 28/0 | exit 0 each |
| 7 | test:validation-rollout | **First run FAIL** (pass 5, fail 1): `installed registry-free unpacked snapshot runs publish dry-run and apply with zero package-root mutation`, `Failed to prepare release assets: EEXIST ... dist/release/evcrate-v3.1.0-linux-x64.tar.gz`. Ran in parallel with installer and dist-rollout (shared release-asset staging). **Alone: PASS 6/0**, exit 0 | gates/validation-rollout.log; results.txt |
| 8 | test:distribution:rollout | PASS 5/0 | exit 0 |
| 9 | test:build-generation | PASS 75/0 | exit 0 |
| 10 | test:release | PASS 21/0 (summary from log tail; binary reporter) | exit 0 |
| 11 | test:adapters | PASS 247/0 (TMPDIR via mktemp under /tmp, removed) | exit 0 |
| 12 | test:integration | PASS 51/0, skipped 1 (`VS Code CLI not found on PATH`) | exit 0 |
| 13 | test:vscode-companion, release:check, distribute:check | exit 0 | gates/results.txt |
| 14 | `git diff --check` | clean | exit 0 |
| 15 | Timed project kills (head build, 12 per setup, empty and older) | PASS 24/24 OK. Recover exit 0 all; after recover old 22, new 2, MIXED 0; next publish exit 0 all; person file kept all. 6 attempts ended before the kill, not counted | kill/project.jsonl |
| 16 | Timed home kills (head build, 12 per setup) | PASS 24/24 OK. Recover exit 0 all; old 23, new 1; next publish exit 0 all; person file kept all. 0 attempts uncounted | kill/home.jsonl |
| 17 | Stuck project by base build, recovered by head | **PASS after 60 s wait.** Base kills at step 2 (`PUBLICATION_FAILED`) and step 25 (`RECOVERY_FAILED`). Head recover exit 0, head publish exit 0, whole v2 tree, person file kept, both cases | sweep/stuck.jsonl |
| 18 | Menu: Targets → Recover → This project → `Recover now?` y | PASS. Output `recovered`; project whole old (v1); person file kept; follow-up head publish exit 0 | menu/recover-transcript.txt |
| 19 | Menu: Targets → Publish → This project → RECOVERY_FAILED → `Recover now?` y | PASS. Dry run error `RECOVERY_FAILED`, prompt shown, `recovered`; project whole old (v1); person file kept; follow-up publish exit 0 | menu/publish-transcript.txt |
| 20 | `publish --apply` over killed publish, head-killed then head publish, no recover | PASS. Steps 2, 10, 25, 43: exit 0, whole v2, person file kept | sweep/cmd.jsonl |
| 21 | `publish --apply` over killed publish, base-killed then head publish, no recover | PASS. Steps 2, 10, 25, 43: exit 0, whole v2, person file kept | sweep/cmd.jsonl |
| 22 | `publish --apply` over base-killed, base publish | Step 2: exit 5 `PUBLICATION_FAILED`. Step 25: exit 5 `RECOVERY_FAILED` (base publish after its own failed recover) | sweep/stuck.jsonl |
| 23 | Kill-point table A, base-build sweep steps 1–58 (base recover exit) | Exit 5 at steps 2 (`PUBLICATION_FAILED`), 25–28, 35–38, 43–44 (`RECOVERY_FAILED`). All other steps exit 0. Matches table A "Today: Stuck" rows | sweep/stuck.jsonl |
| 24 | Snapshots after run | Worktree `git status --porcelain`: empty. Main checkout status: identical to before (50 lines). Real `~/.local/state/evcrate` (93 files) and `~/.evcrate/publication` (48 files): sha256 identical | snap/*-after.txt |

## Kill-point evidence (per row)

- **A (publish killed):** rows exercised by the sweep (base build; every step 1–58) and head outcomes at steps 2, 10, 25, 43 (rows 20–21). Head recover was run only on the first stuck case of each code (steps 2, 25). Not run: steps 35–38 and 43–44 individually with head. Home-only A rows (orphan `release-<id>`, kept older release, backups dropped for age) were covered by the home kill run (row 16), not row-by-row.
- **B (recovery killed):** not run by this tester. Rows named by table: `publication-kill-recovery.test.mjs` (covered by test:publication, row 5).
- **C (installs already stuck):** empty lock covered (row 17, step 2). Replaced update, placed create, temp record, recovery killed at 13/14: not run here; test names: `publication-kill-stuck.test.mjs`, covered by row 5.
- **D (person changed files):** not run. Only "person file kept" checked in kill runs, with no edits. Test: `publication-kill-person.test.mjs` (row 5).
- **E (other harnesses):** not run. Test: `publication-kill-publish.test.mjs`, `publication-kill-stuck.test.mjs` (row 5).

## Method notes

- Tree hashes: files read as UTF-8 with replacement (binary-file caveat). Temp case path normalized to `<P>`/`<H>` / `<CASE>` (home `settings.json` embeds the case path).
- Base packages built from `git archive d7fdcc0f`, `npm ci --ignore-scripts` (registry access). Base v2 tree equals head v2 tree (204 files).
- Sweep classifies only "new" vs "other" for base recover; old-whole check was not recorded for base rows.
- Empty `publish.lock` is cleared only after 60 s. First sweep run hit exit 5 for head recover within seconds (the log was overwritten by the rerun; reported from that run's output). Rerun with a 65 s wait: head recover exit 0.

## Not performed

- Head-killed then base publish (no recover).
- Table B, C (most rows), D, E as tester runs.
- Windows suites.

## Unresolved questions

1. `validation-rollout` EEXIST on parallel run: race in release-asset staging when run with dist-rollout. Passes alone. Is parallel run expected to fail, or should the test isolate its staging?
2. Empty `publish.lock` makes recover and publish fail with `PUBLICATION_FAILED` for 60 s after a kill. Table C says cleared "once 60 s old", so this matches, but is that wait acceptable UX?
3. Tables B, C (most rows), D and E: no tester evidence; relying on test:publication (1227 pass).
