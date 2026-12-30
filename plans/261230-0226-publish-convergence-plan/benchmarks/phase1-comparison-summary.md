# Phase 1 Benchmark & Verification Evidence: Baseline (`39eca1e6`) vs Post-Commit Phase 1 (`bff04427`)

Authoritative, reproducible 4-cell comparison collected with [publication-benchmark.mjs](../../../scripts/benchmarks/publication-benchmark.mjs) (`--warmup 1 --runs 3`, isolated child-process `process.resourceUsage().maxRSS` KiB -> MiB, fail-fast `update` action guard, and self-recorded build provenance).

## Source Identity & Provenance

- **Candidate (`bff04427`, zero `src/` changes since `4d97463e`):**
  - `gitCommit`: `bff0442765273d22026b55e1238ad76cb7cfa12d`
  - `gitTrackedDirty`: `false` (untracked files are preserved review/QA reports under `plans/`)
  - `distEntrySha256`: `b1876c64970ea688dfcdc8ce54bc27a9751bb7c1b6886fe90d389dc4f524cb9f`
  - `buildManifestSha256`: `3e3fd49b179fbcaf0e51a2cfbad04ca824cbc59d1f3edf70e0674cff84af0783`
  - Generated post-commit after clean `npm run build`: `phase1-bff04427-both-omp.json` (`2026-12-30T03:17:55.375Z`), `phase1-bff04427-both-all.json` (`2026-12-30T03:26:25.616Z`)
- **Prior pre-commit artifacts (disclosed, superseded):** `phase1-4d97463e-both-omp.json` (`02:04:48Z`) and `phase1-4d97463e-both-all.json` (`02:12:37Z`) ran *before* commit `4d97463e` (`02:12:50Z`) without `provenance` fields; retained for audit history and superseded by `phase1-bff04427-*.json`.
- **Baseline (`39eca1e6`):** `baseline-39eca1e6-both-omp.json` (`02:31:43Z`), `baseline-39eca1e6-project-all.json` (`02:45:58Z`), `baseline-39eca1e6-home-all.json` (`02:56:09Z`). Ran post-commit inside an isolated detached `39eca1e6` worktree prior to adding `provenance` fields (`phaseMs: null` confirms pre-Phase-1 build).

## Environment

- **Host:** Windows (`win32` `x64`), NTFS, Node `v24.21.0`
- **Antivirus:** `Windows Defender RealTimeProtectionEnabled=True` (all baseline and candidate runs)
- **Sampling:** 1 warmup (discarded) + 3 measured runs per cell/scenario; median (min–max)
- **Update scope:** 1 managed markdown file mutated (`targets[0]` for `all`-7)
- **Linux note:** WSL Linux (`x64`, Node `v26.13.1`) was run separately by independent tester `ctx_eefc34274bec` on commit `6849eb80` for 1 of 4 cells (`project/omp`, `--warmup 1 --runs 3`, stored in external Orca chat-scratch): `create` `6,857.62 -> 4,642.94 ms` (**1.48x**, RSS **-53.3%**), `update` `2,376.51 -> 353.55 ms` (**6.72x**, RSS **-45.7%**), `noop` `2,368.54 -> 386.31 ms` (**6.13x**, RSS **-46.3%**). Linux production retains intentional per-file `fsyncSync(descriptor)` in `src/filesystem/atomic.ts:89` when `shouldSync()` is true.

## Raw JSON Files

- Authoritative candidate: [phase1-bff04427-both-omp.json](./phase1-bff04427-both-omp.json), [phase1-bff04427-both-all.json](./phase1-bff04427-both-all.json)
- Baseline: [baseline-39eca1e6-both-omp.json](./baseline-39eca1e6-both-omp.json), [baseline-39eca1e6-project-all.json](./baseline-39eca1e6-project-all.json), [baseline-39eca1e6-home-all.json](./baseline-39eca1e6-home-all.json)
- Superseded pre-commit candidate: [phase1-4d97463e-both-omp.json](./phase1-4d97463e-both-omp.json), [phase1-4d97463e-both-all.json](./phase1-4d97463e-both-all.json)

## Wall Time, Peak RSS, and Phase Breakdown (`39eca1e6` vs `bff04427`)

| Cell | Mode | Baseline wall ms (min–max) | Phase 1 wall ms (min–max) | Delta | Speedup | Baseline maxRSS MB (min–max) | Phase 1 maxRSS MB (min–max) | RSS Delta | Phase 1 verify / plan / apply ms | Result / State bytes (parity) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `project/omp` | `create` | 31,374.42 (30,975.61–31,618.64) | 6,321.22 (6,207.61–6,370.28) | -79.9% | **4.96x** | 192.74 (190.29–195.49) | 89.19 (88.69–97.62) | -53.7% | 472.71 / 826.25 / 4,992.25 | 181,016 / 46,261 (exact) |
| `project/omp` | `update` | 22,033.90 (21,535.64–22,433.24) | 1,915.91 (1,908.04–1,946.37) | -91.3% | **11.50x** | 189.68 (189.49–191.44) | 106.50 (106.43–106.62) | -43.9% | 465.37 / 1,279.23 / 123.31 | 236,338 / 91,290 (exact) |
| `project/omp` | `noop` | 21,490.24 (21,285.83–22,266.74) | 1,898.65 (1,893.77–1,937.17) | -91.2% | **11.32x** | 189.43 (189.21–195.63) | 105.99 (105.64–106.09) | -44.0% | 464.84 / 1,265.79 / 110.62 | 236,336 / 91,290 (exact) |
| `home/omp` | `create` | 24,142.09 (24,100.64–24,545.61) | 6,320.05 (6,286.36–6,456.56) | -73.8% | **3.82x** | 136.05 (128.79–138.99) | 89.46 (89.42–89.55) | -34.2% | 467.07 / 840.99 / 4,980.40 | 186,480 / 51,679 (exact) |
| `home/omp` | `update` | 11,037.49 (11,021.73–12,588.20) | 1,972.95 (1,948.91–1,992.40) | -82.1% | **5.59x** | 164.88 (164.20–167.10) | 106.63 (106.38–107.52) | -35.3% | 464.21 / 1,328.87 / 123.59 | 241,832 / 112,925 (exact) |
| `home/omp` | `noop` | 12,674.68 (11,517.92–12,999.34) | 1,957.05 (1,937.17–1,972.16) | -84.6% | **6.48x** | 164.91 (164.10–168.97) | 106.25 (105.99–106.43) | -35.6% | 457.36 / 1,312.74 / 119.26 | 241,830 / 112,925 (exact) |
| `project/all` | `create` | 100,635.72 (100,556.70–105,390.95) | 38,205.96 (38,064.25–39,321.64) | -62.0% | **2.63x** | 497.07 (496.61–499.30) | 323.99 (295.61–324.68) | -34.8% | 2,280.31 / 5,167.02 / 30,537.54 | 1,193,868 / 294,942 (exact) |
| `project/all` | `update` | 54,299.82 (47,990.19–59,203.38) | 11,113.47 (11,094.46–11,353.05) | -79.5% | **4.89x** | 547.48 (544.02–550.45) | 344.66 (340.05–346.63) | -37.0% | 2,270.64 / 8,027.51 / 629.02 | 1,543,664 / 588,405 (exact) |
| `project/all` | `noop` | 52,188.38 (50,759.87–57,412.49) | 11,163.40 (11,046.37–11,307.80) | -78.6% | **4.67x** | 551.07 (550.04–554.61) | 354.42 (351.64–354.72) | -35.7% | 2,272.23 / 8,065.39 / 567.33 | 1,543,662 / 588,405 (exact) |
| `home/all` | `create` | 88,661.89 (85,334.17–89,279.54) | 40,172.40 (39,429.99–41,886.13) | -54.7% | **2.21x** | 374.47 (372.88–376.16) | 301.53 (291.00–305.57) | -19.5% | 2,277.33 / 5,312.61 / 32,617.65 | 1,199,690 / 299,970 (exact) |
| `home/all` | `update` | 25,001.44 (24,475.22–25,057.50) | 11,113.42 (11,044.07–11,138.54) | -55.5% | **2.25x** | 385.93 (382.22–403.81) | 350.44 (345.86–351.03) | -9.2% | 2,297.70 / 7,977.85 / 574.11 | 1,549,096 / 601,791 (exact) |
| `home/all` | `noop` | 24,587.54 (24,231.94–25,425.25) | 11,126.97 (10,997.15–11,215.42) | -54.7% | **2.21x** | 415.77 (398.47–418.25) | 353.00 (352.64–354.01) | -15.1% | 2,254.85 / 7,917.81 / 600.52 | 1,549,094 / 601,791 (exact) |

## Post-Commit Verification Logs (`bff04427`)

| Log | Command | Exit | Executed Results |
| --- | --- | ---: | --- |
| [01-build.log](./verification-logs/01-build.log) | `npm run build` | 0 | Clean TypeScript compile |
| [02-test-primitives.log](./verification-logs/02-test-primitives.log) | `npm run test:primitives` | 0 | 47 pass / 0 fail / 0 skip (includes direct `publicationNode` oversized `RangeError`, 0 `readSync` calls + positive control) |
| [03-distribute-check.log](./verification-logs/03-distribute-check.log) | `npm run distribute:check` | 0 | `status: "ok"` |
| [04-oversized-kill-advice.log](./verification-logs/04-oversized-kill-advice.log) | `node --test --test-name-pattern '^(what is in the way is moved away\|a file that changed since evcrate 2\.0 or older was interrupted is handled by hand)$\|over 16 MiB' tests/distribution/publication-kill-advice.test.mjs` | 0 | **14 pass / 0 fail / 2 skip** (`mkfifo` on Win): includes `project: a file over 16 MiB`, `home: a file over 16 MiB`, `it was replaced and is over 16 MiB now` |
| [05-oversized-kill-person.log](./verification-logs/05-oversized-kill-person.log) | `node --test --test-name-pattern '^(what recovery can neither compare nor copy is refused\|what recovery cannot read is a failed recovery, not an internal error)$\|too large' tests/distribution/publication-kill-person.test.mjs` | 0 | **64 pass / 0 fail / 14 skip** (`mkfifo` on Win): includes all 14 `a file that is too large ...` (7 project + 7 home) + `project: a backup that is too large` + `home: a backup that is too large` |
| [06-lock-and-plan.log](./verification-logs/06-lock-and-plan.log) | `node --test tests/distribution/publication-lock-owner.test.mjs tests/distribution/publication-plan.test.mjs` | 0 | **60 pass / 0 fail / 0 skip** (75.8 s) |

## Key Takeaways

- **Pure I/O win (`home/all`, no double-plan, no subset skip):** **2.21x–2.25x** faster wall time and **-9.2% to -19.5%** lower peak RSS across `create`/`update`/`noop`.
- **Subset verification + I/O (`home/omp`):** **3.82x–6.48x** faster wall time and **-34.2% to -35.6%** lower peak RSS.
- **Project double-plan removal + I/O (`project/all`):** **2.63x–4.89x** faster wall time and **-34.8% to -37.0%** lower peak RSS.
- **Combined win (`project/omp`):** **4.96x–11.50x** faster wall time and **-43.9% to -53.7%** lower peak RSS.
- **Remaining bottleneck for Phase 3:** On all-7 `create`, `apply` accounts for **~80–81%** of wall time (`30.5–32.6 s` of `38.2–40.2 s`), driven by `stage/` + `backups/` + `progress/*.json` writes retired in Phase 3.
- **Byte parity:** All 12 rows match baseline `resultBytes` and `stateBytes` identically.
