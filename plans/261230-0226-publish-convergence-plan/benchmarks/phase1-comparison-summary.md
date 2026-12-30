# Phase 1 Benchmark Evidence: Baseline (`39eca1e6`) vs Phase 1 (`4d97463e`)

Reproducible 4-cell comparison collected with identical [publication-benchmark.mjs](../../../scripts/benchmarks/publication-benchmark.mjs) (`--warmup 1 --runs 3`, isolated child-process `process.resourceUsage().maxRSS` KiB -> MiB, fail-fast `update` action guard).

## Environment

- **Host:** Windows (`win32` `x64`), NTFS, Node `v24.21.0`
- **Antivirus:** `Windows Defender RealTimeProtectionEnabled=True` (all 5 JSON runs)
- **Sampling:** 1 warmup (discarded) + 3 measured runs per cell/scenario; median (min–max)
- **Update scope:** 1 managed markdown file mutated (`targets[0]` for `all`-7)
- **Unmeasured platforms:** Linux (`ext4`/tmpfs) not executed on this host; Linux production retains intentional per-file `fsyncSync(descriptor)` in `src/filesystem/atomic.ts:89` when `shouldSync()` is true.

## Raw JSON Files

- [baseline-39eca1e6-both-omp.json](./baseline-39eca1e6-both-omp.json)
- [baseline-39eca1e6-project-all.json](./baseline-39eca1e6-project-all.json)
- [baseline-39eca1e6-home-all.json](./baseline-39eca1e6-home-all.json)
- [phase1-4d97463e-both-omp.json](./phase1-4d97463e-both-omp.json)
- [phase1-4d97463e-both-all.json](./phase1-4d97463e-both-all.json)

## Wall Time, Peak RSS, and Phase Breakdown

| Cell | Mode | Baseline wall ms (min–max) | Phase 1 wall ms (min–max) | Delta | Speedup | Baseline maxRSS MB (min–max) | Phase 1 maxRSS MB (min–max) | RSS Delta | Phase 1 verify / plan / apply ms | Result / State bytes (parity) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `project/omp` | `create` | 31,374.42 (30,975.61–31,618.64) | 5,557.66 (5,545.79–5,611.93) | -82.3% | **5.65x** | 192.74 (190.29–195.49) | 88.41 (88.15–89.07) | -54.1% | 406.89 / 739.45 / 4,395.85 | 181,016 / 46,261 (exact) |
| `project/omp` | `update` | 22,033.90 (21,535.64–22,433.24) | 1,692.16 (1,678.42–1,704.89) | -92.3% | **13.02x** | 189.68 (189.49–191.44) | 106.43 (106.38–106.73) | -43.9% | 405.27 / 1,140.21 / 103.94 | 236,338 / 91,290 (exact) |
| `project/omp` | `noop` | 21,490.24 (21,285.83–22,266.74) | 1,673.94 (1,652.78–1,725.20) | -92.2% | **12.84x** | 189.43 (189.21–195.63) | 105.91 (105.49–106.07) | -44.1% | 408.06 / 1,125.69 / 93.94 | 236,336 / 91,290 (exact) |
| `home/omp` | `create` | 24,142.09 (24,100.64–24,545.61) | 5,927.30 (5,770.62–6,015.82) | -75.4% | **4.07x** | 136.05 (128.79–138.99) | 88.91 (88.69–92.58) | -34.6% | 434.20 / 742.62 / 4,655.72 | 186,480 / 51,679 (exact) |
| `home/omp` | `update` | 11,037.49 (11,021.73–12,588.20) | 1,760.92 (1,726.32–1,897.97) | -84.0% | **6.27x** | 164.88 (164.20–167.10) | 106.40 (105.64–106.82) | -35.5% | 410.13 / 1,194.39 / 104.73 | 241,832 / 112,925 (exact) |
| `home/omp` | `noop` | 12,674.68 (11,517.92–12,999.34) | 1,723.26 (1,717.47–1,856.99) | -86.4% | **7.36x** | 164.91 (164.10–168.97) | 106.41 (105.98–106.82) | -35.5% | 427.95 / 1,167.82 / 99.65 | 241,830 / 112,925 (exact) |
| `project/all` | `create` | 100,635.72 (100,556.70–105,390.95) | 35,839.56 (35,268.61–36,923.93) | -64.4% | **2.81x** | 497.07 (496.61–499.30) | 304.41 (290.90–305.61) | -38.8% | 2,092.41 / 4,749.41 / 28,596.33 | 1,193,868 / 294,942 (exact) |
| `project/all` | `update` | 54,299.82 (47,990.19–59,203.38) | 10,077.86 (9,900.64–10,722.54) | -81.4% | **5.39x** | 547.48 (544.02–550.45) | 343.95 (343.43–344.51) | -37.2% | 2,068.87 / 7,217.13 / 507.17 | 1,543,664 / 588,405 (exact) |
| `project/all` | `noop` | 52,188.38 (50,759.87–57,412.49) | 9,930.24 (9,718.75–10,054.01) | -81.0% | **5.26x** | 551.07 (550.04–554.61) | 348.41 (348.00–351.99) | -36.8% | 2,051.06 / 7,135.33 / 507.09 | 1,543,662 / 588,405 (exact) |
| `home/all` | `create` | 88,661.89 (85,334.17–89,279.54) | 35,123.24 (35,008.99–35,270.87) | -60.4% | **2.52x** | 374.47 (372.88–376.16) | 294.77 (294.64–300.27) | -21.3% | 2,021.82 / 4,558.39 / 28,422.04 | 1,199,690 / 299,970 (exact) |
| `home/all` | `update` | 25,001.44 (24,475.22–25,057.50) | 10,092.34 (9,981.54–10,108.69) | -59.6% | **2.48x** | 385.93 (382.22–403.81) | 345.32 (344.09–356.83) | -10.5% | 2,087.09 / 7,350.87 / 501.33 | 1,549,096 / 601,791 (exact) |
| `home/all` | `noop` | 24,587.54 (24,231.94–25,425.25) | 9,909.31 (9,879.24–9,943.19) | -59.7% | **2.48x** | 415.77 (398.47–418.25) | 348.42 (347.97–354.61) | -16.2% | 2,052.36 / 7,149.91 / 507.05 | 1,549,094 / 601,791 (exact) |

## Key Takeaways

- **Pure I/O win (`home/all`, no double-plan, no subset skip):** **2.48x–2.52x** faster wall time and **-10.5% to -21.3%** lower peak RSS across `create`/`update`/`noop`.
- **Subset verification + I/O (`home/omp`):** **4.07x–7.36x** faster wall time and **-34.6% to -35.5%** lower peak RSS.
- **Project double-plan removal + I/O (`project/all`):** **2.81x–5.39x** faster wall time and **-36.8% to -38.8%** lower peak RSS.
- **Combined win (`project/omp`):** **5.65x–13.02x** faster wall time and **-43.9% to -54.1%** lower peak RSS.
- **Remaining bottleneck for Phase 3:** On all-7 `create`, `apply` accounts for **~80%** of wall time (`28.4–28.6 s` of `35.1–35.8 s`), driven by `stage/` + `backups/` + `progress/*.json` writes retired in Phase 3.
- **Byte parity:** All 12 rows match baseline `resultBytes` and `stateBytes` identically.
- **Baseline `phaseMs`:** `null` (commit `39eca1e6` has no `onPhaseTiming` hook).
