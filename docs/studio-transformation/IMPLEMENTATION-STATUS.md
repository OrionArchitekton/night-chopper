# Night Chopper: Afterlight 3D - Live Implementation and Disposition Status

- **Program**: Night Chopper: Afterlight 3D Complete Studio Transformation
- **Integration Branch**: `codex/nc-studio-transformation-20261125`
- **Baseline Release / Commit**: `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (rollback tag `v7.0.0-baseline-4d15f59`)
- **Active Wave**: **Wave 0 Complete -> Wave 1 In Execution**
- **Master Ledger Source**: [`MASTER-FINDINGS.json`](./MASTER-FINDINGS.json) (`124` tracked findings; zero silent deferrals)
- **Automated Ledger Validator**: `node dev/validate-master-findings.mjs`

## 1. Wave Execution Gate Summary

| Wave | Scope | Gate Owner | Status | Exit Criteria |
| --- | --- | --- | --- | --- |
| **Wave 0** | Verbatim 4-audit preservation (`201` files), `PROGRAM-CHARTER.md`, `SOURCE-AUDIT-REGISTER.md`, `MASTER-FINDINGS.json` (`124` items), `validate-master-findings.mjs`, system contracts, acceptance matrix, and honest baseline QA | `release-ev`, `integration-arch`, `qa-lead` | **COMPLETE (Ledger & Audits Locked)** | `node dev/validate-master-findings.mjs` and `npm test` green; 100% SHA256 audit parity |
| **Wave 1** | P0 simulation integrity (`GAME-01..05`), FBO/depth/HDR/water/primitive fixes (`GFX-001..003, 005, 006, 012, 018, 029, 036`), mixer/bus/phase/limiter/key-lock (`SND-001, 003..008`), shader stall/CSM leak/MSAA target/catch-up tick (`PERF-001..003, 008, 010`), input parity + asset validator + world invariants | All 7 domain specialists + `integration-arch` | **READY / IN FLIGHT** | Specialist branch TDD slices green, merged cleanly onto integration branch, zero P0 regressions |
| **Wave 2** | Single Sortie Director (`GAME-06`), all 10 stage set-piece wirings + Forward Extraction Vessels (`GAME-07..14`), 37 silent event audio dispatches (`SND-002, 017, 018`), 5-tier Balanced AdaptiveQuality & startup/leak closure (`PERF-004, 005, 009, 011, 012`) | `gameplay-dir`, `mission-world`, `audio-dir`, `perf-arch`, `ui-input`, `integration-arch` | **PENDING** | 10-stage `missionOverhaul: true` campaign smoke 100% green across Helicopter & Airplane |
| **Wave 3** | Metric scale law, biome albedo/triplanar surfaces, hero GP01 clearcoat/glass split, swept rotor/Fresnel shield, UASTC KTX2 + meshopt pipeline, unified 10-boss 3D telegraphs, survivor hoist drama, aircraft/biome soundscapes & adaptive hybrid score | `graphics-dir`, `tech-art`, `audio-dir`, `gameplay-dir`, `mission-world` | **PENDING** | Visual DR/clip/VRAM budgets, audio LUFS/TP/Spk180/loop-wrap budgets, and 10-boss telegraph tests green |
| **Wave 4** | Fixed-wing soft-bank & touch-and-go ops, Niko/Kyrie co-pilot synergy, 4 mission templates, HUD/mobile streamlining, Settings modal fix, Co-Pilot Assist, optional MIT VHF radio callouts, high-Hz interpolation & engine polish | `gameplay-dir`, `ui-input`, `graphics-dir`, `audio-dir`, `perf-arch`, `integration-arch` | **PENDING** | Zero HUD overlap across desktop/tablet/390x844 portrait; all P2/P3 feature slices integrated |
| **Wave 5** | Independent full-campaign QA regression, 10-stage transition leak soak, visual golden suite, audio 4-gate suite, Canvas2D fallback & accessibility audit | `qa-lead` | **PENDING** | Independent QA verification sign-off across all automated and live browser runtime gates |
| **Wave 6** | Final release candidate packaging, 124-finding disposition verification, rollback proof, and operator physical device/audio sign-off (`SND-030`) | `release-ev` + Operator Gate (Dan & Elisabeth) | **PENDING** | Zero unverified items; explicit operator approval for physical listening & subjective acceptance |

## 2. Master Counts by Source Audit, Priority, and Severity

| Source Audit | ID Range | Total | P0 | P1 | P2 | P3 | BLOCKING | WARNING | INFO | PENDING | VERIFIED |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `gameplay-audit-20261125` | `GAME-01..GAME-26` | 26 | 6 | 11 | 7 | 2 | 7 | 15 | 4 | 26 | 0 |
| `graphics-audit-20261125` | `GFX-001..GFX-042` | 42 | 8 | 15 | 17 | 2 | 9 | 27 | 6 | 42 | 0 |
| `audio-audit-20261125` | `SND-001..SND-030` | 30 | 6 | 12 | 8 | 4 | 6 | 20 | 4 | 30 | 0 |
| `perf-audit-20261125` | `PERF-001..PERF-026` | 26 | 3 | 9 | 10 | 4 | 3 | 19 | 4 | 26 | 0 |
| **Program Total** | **All 4 Audits** | **124** | **23** | **47** | **42** | **12** | **25** | **81** | **18** | **124** | **0** |

## 3. Disposition Ledger Summary

| Disposition Enum | Count | Share | Meaning |
| --- | ---: | ---: | --- |
| `PENDING` | 124 | 100.0% | Cataloged in Wave 0 master ledger; awaiting specialist vertical slice |
| `IN_PROGRESS` | 0 | 0.0% | Active on specialist worktree branch |
| `IMPLEMENTED_NOT_VERIFIED` | 0 | 0.0% | Committed on specialist branch (`implementation_commit` recorded); awaiting integration and QA |
| `INTEGRATED_NOT_VERIFIED` | 0 | 0.0% | Merged to `codex/nc-studio-transformation-20261125` (`integration_commit` recorded); awaiting independent `qa-lead` verification |
| `VERIFIED` | 0 | 0.0% | Independently verified by `qa-lead` across automated and live runtime gates |
| `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION` | 0 | 0.0% | Outcome and acceptance criteria independently verified via documented architectural equivalent |
| `BLOCKED` | 0 | 0.0% | Blocked strictly on named external/operator dependency (such as physical hardware listening or host sudo) with full evidence |

## 4. Consolidated Work Package Breakdown (`WP-01`..`WP-20`)

| Consolidated Work Package | Total Findings | P0 Count | Disposition Summary | Included Finding IDs |
| --- | ---: | ---: | --- | --- |
| WP-01: Wave 1 - Production Campaign Smoke and QA Harness Foundation | 1 | 1 | `PENDING` (1/1) | `GAME-01` |
| WP-02: Wave 1 - P0 Simulation Integrity, Altitude Safety and Progression Parity | 3 | 3 | `PENDING` (3/3) | `GAME-02`, `GAME-03`, `GAME-04` |
| WP-03: Wave 1 - Input Parity, Typography Hygiene and Multi-Tick Control Safety | 4 | 1 | `PENDING` (4/4) | `GAME-05`, `GAME-26`, `GFX-035`, `PERF-008` |
| WP-04: Wave 1 - WebGL2 FBO Depth Safety, Single-Pass HDR and Water/Magma Correctness | 5 | 5 | `PENDING` (5/5) | `GFX-001`, `GFX-003`, `GFX-006`, `GFX-029`, `GFX-036` |
| WP-05: Wave 1 - Geometry Index Hygiene and Pre-Afterlight Primitive Purge | 4 | 3 | `PENDING` (4/4) | `GFX-002`, `GFX-005`, `GFX-012`, `GFX-018` |
| WP-06: Wave 1 - P0 Audio Bus Isolation, Limiter Safety, Phase Hygiene and Harmonic Key-Lock | 7 | 5 | `PENDING` (7/7) | `SND-001`, `SND-003`, `SND-004`, `SND-005`, `SND-006`, `SND-007`, `SND-008` |
| WP-07: Wave 1 - Shader Stall Elimination, CSM/Resource Disposal and HiDPI Post-Targets | 4 | 3 | `PENDING` (4/4) | `PERF-001`, `PERF-002`, `PERF-003`, `PERF-010` |
| WP-08: Wave 1 - Asset Pipeline Tooling, UASTC KTX2 and Meshopt Foundations | 5 | 0 | `PENDING` (5/5) | `GFX-019`, `GFX-020`, `GFX-039`, `PERF-006`, `PERF-007` |
| WP-09: Wave 2 - Single Sortie Director, HUD Notification Priority and Stage Telemetry | 2 | 1 | `PENDING` (2/2) | `GAME-06`, `GAME-11` |
| WP-10: Wave 2 - Signature 10-Stage Set-Piece Wiring and Forward Extraction Vessels | 5 | 0 | `PENDING` (5/5) | `GAME-07`, `GAME-08`, `GAME-09`, `GAME-10`, `GAME-13` |
| WP-11: Wave 2 - Frictionless Stage 1 Hot Launch, Hangar Flow and Storm Surge Gating | 2 | 0 | `PENDING` (2/2) | `GAME-12`, `GAME-14` |
| WP-12: Wave 2 - Complete 37-Event Gameplay and Set-Piece Audio Dispatch Wiring | 3 | 1 | `PENDING` (3/3) | `SND-002`, `SND-017`, `SND-018` |
| WP-13: Wave 2 - 5-Tier Balanced Adaptive Quality, Startup Latency and Leak Closure | 5 | 0 | `PENDING` (5/5) | `PERF-004`, `PERF-005`, `PERF-009`, `PERF-011`, `PERF-012` |
| WP-14: Wave 3 - World Metric Scale Law, Biome Albedo/Triplanar Surfaces and Kitbash | 9 | 0 | `PENDING` (9/9) | `GFX-009`, `GFX-010`, `GFX-011`, `GFX-013`, `GFX-014`, `GFX-015`, `GFX-016`, `GFX-017`, `GFX-038` |
| WP-15: Wave 3 - Hero Airframe PBR, Rotor/Shield Shaders, Matched Sky/IBL and Physical VFX | 12 | 0 | `PENDING` (12/12) | `GFX-004`, `GFX-007`, `GFX-008`, `GFX-021`, `GFX-022`, `GFX-023`, `GFX-024`, `GFX-025`, `GFX-026`, `GFX-027`, `GFX-028`, `GFX-042` |
| WP-16: Wave 3 - Unified 10-Boss Telegraph Engine, Survivor Hoist Drama and Combat Feel | 3 | 0 | `PENDING` (3/3) | `GAME-15`, `GAME-16`, `GAME-17` |
| WP-17: Wave 3 - Aircraft Acoustic Differentiation, 10-Stage Soundscapes and Hybrid Score | 17 | 0 | `PENDING` (17/17) | `GAME-23`, `SND-009`, `SND-010`, `SND-011`, `SND-012`, `SND-013`, `SND-014`, `SND-015`, `SND-016`, `SND-019`, `SND-020`, `SND-021`, `SND-022`, `SND-023`, `SND-024`, `SND-025`, `SND-026` |
| WP-18: Wave 4 - Fixed-Wing Mastery, Co-Pilot Synergy, Mission Templates and Hangar Kits | 5 | 0 | `PENDING` (5/5) | `GAME-18`, `GAME-19`, `GAME-20`, `GAME-21`, `GAME-24` |
| WP-19: Wave 4 - HUD/Mobile Streamlining, Accessibility, Radio Comms and Engine Polish | 23 | 0 | `PENDING` (23/23) | `GAME-22`, `GAME-25`, `GFX-030`, `GFX-031`, `GFX-032`, `GFX-033`, `GFX-034`, `GFX-037`, `SND-027`, `SND-028`, `PERF-013`, `PERF-014`, `PERF-015`, `PERF-016`, `PERF-017`, `PERF-019`, `PERF-020`, `PERF-021`, `PERF-022`, `PERF-023`, `PERF-024`, `PERF-025`, `PERF-026` |
| WP-20: Waves 5-6 - Automated Visual/Audio/Perf CI Gates, Soak and Hardware Sign-Off | 5 | 0 | `PENDING` (5/5) | `GFX-040`, `GFX-041`, `SND-029`, `SND-030`, `PERF-018` |

## 5. Studio Specialist Workload Matrix

| Studio Agent | Primary Owned | Supporting Roles | P0 | P1 | P2 | P3 | Current Status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `gameplay-dir` | 17 | 28 | 4 | 9 | 4 | 0 | 17 `PENDING` |
| `graphics-dir` | 27 | 42 | 7 | 9 | 9 | 2 | 27 `PENDING` |
| `audio-dir` | 29 | 7 | 6 | 12 | 9 | 2 | 29 `PENDING` |
| `perf-arch` | 24 | 14 | 3 | 8 | 10 | 3 | 24 `PENDING` |
| `ui-input` | 10 | 22 | 1 | 2 | 5 | 2 | 10 `PENDING` |
| `tech-art` | 9 | 18 | 0 | 5 | 4 | 0 | 9 `PENDING` |
| `mission-world` | 2 | 41 | 1 | 1 | 0 | 0 | 2 `PENDING` |
| `integration-arch` | 2 | 21 | 0 | 1 | 0 | 1 | 2 `PENDING` |
| `qa-lead` | 3 | 9 | 1 | 0 | 1 | 1 | 3 `PENDING` |
| `release-ev` | 1 | 10 | 0 | 0 | 0 | 1 | 1 `PENDING` |

## 6. Complete 124-Finding Disposition Table

| Finding ID | Priority | Severity | Work Package | Primary Owner | Disposition | Impl Commit | Integration Commit |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `GAME-01` | `P0` | `BLOCKING` | `WP-01` | `qa-lead` | `PENDING` | `-` | `-` |
| `GAME-02` | `P0` | `BLOCKING` | `WP-02` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-03` | `P0` | `BLOCKING` | `WP-02` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-04` | `P0` | `BLOCKING` | `WP-02` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-05` | `P0` | `BLOCKING` | `WP-03` | `ui-input` | `PENDING` | `-` | `-` |
| `GAME-06` | `P0` | `BLOCKING` | `WP-09` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-07` | `P1` | `BLOCKING` | `WP-10` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-08` | `P1` | `WARNING` | `WP-10` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-09` | `P1` | `WARNING` | `WP-10` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-10` | `P1` | `WARNING` | `WP-10` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-11` | `P1` | `WARNING` | `WP-09` | `ui-input` | `PENDING` | `-` | `-` |
| `GAME-12` | `P1` | `WARNING` | `WP-11` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-13` | `P1` | `WARNING` | `WP-10` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GAME-14` | `P1` | `WARNING` | `WP-11` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-15` | `P1` | `WARNING` | `WP-16` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-16` | `P1` | `WARNING` | `WP-16` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-17` | `P1` | `WARNING` | `WP-16` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-18` | `P2` | `WARNING` | `WP-18` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-19` | `P2` | `WARNING` | `WP-18` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-20` | `P2` | `WARNING` | `WP-18` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-21` | `P2` | `WARNING` | `WP-18` | `gameplay-dir` | `PENDING` | `-` | `-` |
| `GAME-22` | `P2` | `WARNING` | `WP-19` | `ui-input` | `PENDING` | `-` | `-` |
| `GAME-23` | `P2` | `INFO` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `GAME-24` | `P2` | `INFO` | `WP-18` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GAME-25` | `P3` | `INFO` | `WP-19` | `ui-input` | `PENDING` | `-` | `-` |
| `GAME-26` | `P3` | `INFO` | `WP-03` | `ui-input` | `PENDING` | `-` | `-` |
| `GFX-001` | `P0` | `BLOCKING` | `WP-04` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-002` | `P0` | `BLOCKING` | `WP-05` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-003` | `P0` | `BLOCKING` | `WP-04` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-004` | `P1` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-005` | `P0` | `BLOCKING` | `WP-05` | `mission-world` | `PENDING` | `-` | `-` |
| `GFX-006` | `P0` | `BLOCKING` | `WP-04` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-007` | `P1` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-008` | `P1` | `WARNING` | `WP-15` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-009` | `P1` | `WARNING` | `WP-14` | `mission-world` | `PENDING` | `-` | `-` |
| `GFX-010` | `P1` | `WARNING` | `WP-14` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-011` | `P2` | `WARNING` | `WP-14` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-012` | `P0` | `BLOCKING` | `WP-05` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-013` | `P2` | `WARNING` | `WP-14` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-014` | `P1` | `WARNING` | `WP-14` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-015` | `P1` | `WARNING` | `WP-14` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-016` | `P2` | `INFO` | `WP-14` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-017` | `P1` | `WARNING` | `WP-14` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-018` | `P1` | `BLOCKING` | `WP-05` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-019` | `P1` | `WARNING` | `WP-08` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-020` | `P1` | `WARNING` | `WP-08` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-021` | `P2` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-022` | `P1` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-023` | `P1` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-024` | `P2` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-025` | `P2` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-026` | `P3` | `INFO` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-027` | `P2` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-028` | `P2` | `WARNING` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-029` | `P0` | `BLOCKING` | `WP-04` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-030` | `P2` | `WARNING` | `WP-19` | `ui-input` | `PENDING` | `-` | `-` |
| `GFX-031` | `P2` | `WARNING` | `WP-19` | `ui-input` | `PENDING` | `-` | `-` |
| `GFX-032` | `P2` | `WARNING` | `WP-19` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-033` | `P1` | `WARNING` | `WP-19` | `ui-input` | `PENDING` | `-` | `-` |
| `GFX-034` | `P2` | `WARNING` | `WP-19` | `ui-input` | `PENDING` | `-` | `-` |
| `GFX-035` | `P2` | `WARNING` | `WP-03` | `ui-input` | `PENDING` | `-` | `-` |
| `GFX-036` | `P0` | `BLOCKING` | `WP-04` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-037` | `P2` | `WARNING` | `WP-19` | `graphics-dir` | `PENDING` | `-` | `-` |
| `GFX-038` | `P2` | `INFO` | `WP-14` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-039` | `P1` | `WARNING` | `WP-08` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-040` | `P2` | `INFO` | `WP-20` | `tech-art` | `PENDING` | `-` | `-` |
| `GFX-041` | `P2` | `INFO` | `WP-20` | `qa-lead` | `PENDING` | `-` | `-` |
| `GFX-042` | `P3` | `INFO` | `WP-15` | `graphics-dir` | `PENDING` | `-` | `-` |
| `SND-001` | `P0` | `BLOCKING` | `WP-06` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-002` | `P0` | `BLOCKING` | `WP-12` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-003` | `P0` | `BLOCKING` | `WP-06` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-004` | `P0` | `BLOCKING` | `WP-06` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-005` | `P0` | `BLOCKING` | `WP-06` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-006` | `P0` | `BLOCKING` | `WP-06` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-007` | `P1` | `WARNING` | `WP-06` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-008` | `P1` | `WARNING` | `WP-06` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-009` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-010` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-011` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-012` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-013` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-014` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-015` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-016` | `P1` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-017` | `P1` | `WARNING` | `WP-12` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-018` | `P1` | `WARNING` | `WP-12` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-019` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-020` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-021` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-022` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-023` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-024` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-025` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-026` | `P2` | `WARNING` | `WP-17` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-027` | `P3` | `INFO` | `WP-19` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-028` | `P3` | `INFO` | `WP-19` | `audio-dir` | `PENDING` | `-` | `-` |
| `SND-029` | `P3` | `INFO` | `WP-20` | `qa-lead` | `PENDING` | `-` | `-` |
| `SND-030` | `P3` | `INFO` | `WP-20` | `release-ev` | `PENDING` | `-` | `-` |
| `PERF-001` | `P0` | `BLOCKING` | `WP-07` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-002` | `P0` | `BLOCKING` | `WP-07` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-003` | `P0` | `BLOCKING` | `WP-07` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-004` | `P1` | `WARNING` | `WP-13` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-005` | `P1` | `WARNING` | `WP-13` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-006` | `P1` | `WARNING` | `WP-08` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-007` | `P1` | `WARNING` | `WP-08` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-008` | `P1` | `WARNING` | `WP-03` | `integration-arch` | `PENDING` | `-` | `-` |
| `PERF-009` | `P1` | `WARNING` | `WP-13` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-010` | `P1` | `WARNING` | `WP-07` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-011` | `P1` | `WARNING` | `WP-13` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-012` | `P1` | `WARNING` | `WP-13` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-013` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-014` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-015` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-016` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-017` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-018` | `P2` | `WARNING` | `WP-20` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-019` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-020` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-021` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-022` | `P2` | `WARNING` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-023` | `P3` | `INFO` | `WP-19` | `integration-arch` | `PENDING` | `-` | `-` |
| `PERF-024` | `P3` | `INFO` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-025` | `P3` | `INFO` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
| `PERF-026` | `P3` | `INFO` | `WP-19` | `perf-arch` | `PENDING` | `-` | `-` |
