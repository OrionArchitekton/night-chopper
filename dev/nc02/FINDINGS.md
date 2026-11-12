# NC-02 · evidence and decision

**Foreground frame-pacing capture is OPEN.** No qualifying physical series exists for any of the three game versions. The registered remote workstation was offline and the available Linux environment exposed no GPU device node. The cloud integration tests used Chromium with SwiftShader. The comparison exporter withheld physical deltas. Release acceptance and the cause of foreground hitches remain open.

## What reproduced

| Target | Game tests passed | Production build | Use in NC-02 |
|---|---:|---|---|
| Recovered v6 | 100 / 100 | 10 files | A in every quartet |
| GP01 | 104 / 104 | 18 files | B in the primary series |
| PR #3 | 105 / 105 | 18 files | B in a separate optional series |

The source snapshots were materialized from the exact immutable commit objects. Every v6 and GP01 output matched the corresponding file in the prior verified distributions. An independent run of the rebuild script compared 46 compiled files across all three targets against the pinned manifests. The compiler emitted its existing bundle-size advisory. The source test suites and production builds were rerun. The earlier campaign-completion evidence was not rerun as part of this pacing task.

The input archive `Night-Chopper-GP01-Pacing-Review.zip` had SHA-256 `58ae11028d45e44ead7e0a47e1686cce1d9f842f47c2c08192d06180b7ec37a9`. Its older recorder used alternating A/B/A/B, covered Harbor only and omitted GPU queries. The new recorder and exports are under `probe/` and `runner/`.

## Historical measurements

Previously reported headless Windows runs used Chrome 157 on the RTX 5060 Ti, driver 610.88. The CPU and GPU columns describe the workload measured by that fixture.

| Historical fixture | Elapsed s | rAF p50 / p95 / p99 ms | CPU p95 ms | GPU p95 ms |
|---|---:|---|---:|---:|
| Baseline view · Harbor High | 64.5 | 18.1 / 18.8 / 21.0 | 1.70 | 4.74 |
| GP01 · Harbor High | 128.9 | 31.2 / 31.5 / 31.7 | 1.70 | 4.09 |
| GP01 · Fire High | 129.0 | 31.3 / 31.7 / 33.1 | 2.50 | 4.81 |
| GP01 · Rain Low | 129.0 | 31.3 / 31.6 / 31.7 | 1.60 | 3.79 |

The Harbor rAF p95 is 12.7 ms higher in the historical GP01 run while GPU p95 is 0.65 ms lower. The baseline used a shorter fixture, the active combat load differed and neither run was a warmed foreground A/B/B/A recording. The native Windows attempt reported hidden and unfocused with an empty run list. There are no historic per-frame samples from which to reconstruct the tail. No GPU, CPU, compositor or scheduling bottleneck has been identified.

## Measured optimization candidate

At GP01 `src/main.js` line 284, `updateHUD()` assigns the aircraft model, callsign and district text every HUD refresh. The existing `setText()` helper already avoids unnecessary writes. The isolated patch switches exactly those three assignments. A second GP01 copy was built solely for this experiment.

| GP01 Harbor, steady labels | HUD refreshes | Model writes | Callsign writes | District writes | Total writes |
|---|---:|---:|---:|---:|---:|
| Stock A1 | 24 | 24 | 24 | 24 | 72 |
| Guarded B1 | 24 | 0 | 0 | 0 | 0 |
| Guarded B2 | 24 | 0 | 0 | 0 | 0 |
| Stock A2 | 24 | 24 | 24 | 24 | 72 |

A DOM MutationObserver counted actual child-list mutations for the three labels during four independent flights in the real game. All recorded label strings matched in all 96 HUD refreshes. This establishes a reduction of 72 redundant DOM writes per 24 updates in both repeats. It measures no timing or display improvement. The source change is carried only as a review experiment file.

**Keep this three-call change as the first optimization to test** if the physical traces show costly HUD updates. Compare stock GP01 with the guarded build in a new paired series and require a repeatable tail improvement before crediting it with a pacing benefit. If the GPU and callback timing are quiet around a reproduced missed frame, capture one short browser Performance trace around the same point to inspect scheduling, presentation and compositor activity. Avoid changing render quality on the basis of the historical headless numbers.

## Raw evidence in the attached kit

- `evidence/source/` contains fresh suite logs, build logs, the complete file hashes and the independent source rebuild output.
- `evidence/smoke-gp01/` contains the software A/B/B/A flow through all three scenes. All 12 slots were exercised. Each result records the active renderer, actual draw and resource counts, raw intervals, query results, visibility/focus and elapsed time. PNGs are actual final game framebuffers. The automated fixture ran in one owned tab on a shared test host. Workstation performance cannot be inferred from these values.
- `evidence/smoke-pr3/` contains a separate 12-slot software series. Eleven slots yielded usable smoke data. Slot 03 (the second Harbor PR3 slot) lacked completed transfer receipts for all seven GLBs at the 0.5 s smoke warmup boundary and was rejected. The receipt does not establish that assets would be missing after the 30 s production-protocol warmup.
- `evidence/rejected-software/` contains the actual physical-mode preflight rejection before the first sample.
- `evidence/history/` contains the prior headless JSON, the historical CSV and the hidden native attempt. `evidence/availability/` records the fresh device-access check.
- `evidence/hud/actual-label-writes.json` and `experiments/hud-labels.patch` give the raw before/after optimization evidence and the exact proposed edit.
- `evidence/runner-tests.txt` and `evidence/instrument-tests.txt` cover raw receipt routing, comparison logic, drift and focus rejection, GPU disjoint handling and correct frame attribution.

The workstation operator owns the 12-slot foreground series in `START-HERE.md`. The Release Desk owns interpretation and acceptance.
