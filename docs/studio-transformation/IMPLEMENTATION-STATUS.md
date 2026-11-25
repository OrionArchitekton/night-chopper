# Night Chopper: Afterlight 3D - Live Implementation and Disposition Status

- **Program**: Night Chopper: Afterlight 3D Complete Studio Transformation
- **Integration Branch**: `codex/nc-studio-transformation-20261125`
- **Integrated Candidate Commit**: `658db5e8447a1be7343bea94dc831a924a856fd3` (merged from `codex/nc-studio-arch`)
- **Baseline Release / Commit**: `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (rollback tag `v7.0.0-baseline-4d15f59`)
- **Active Wave**: **Waves 1-4 Integrated (`100/124` `INTEGRATED_NOT_VERIFIED`) -> Awaiting `gfx-lead` Merge & Wave 5/6 QA**
- **Master Ledger Source**: [`MASTER-FINDINGS.json`](./MASTER-FINDINGS.json) (`124` tracked findings; zero silent deferrals)
- **Dependency & Ownership Authority**: [`DEPENDENCY-GRAPH.md`](./DEPENDENCY-GRAPH.md) (`WP-01..WP-24`) & [`SWARM-OWNERSHIP.md`](./SWARM-OWNERSHIP.md)
- **Automated Ledger & DAG Validator**: `node dev/validate-master-findings.mjs`

## 1. Wave Execution Gate Summary (`WP-01`..`WP-24`)

| Wave | Work Packages | Finding Count | Gate Owners | Status | Exit Criteria |
| --- | --- | ---: | --- | --- | --- |
| **Wave 0** | Charter, Verbatim Audits (`201` files), Directive, `MASTER-FINDINGS.json`, Contracts, `WP-01..WP-24` DAG, Ownership & Acceptance | `0` (Control Plane) | `release-ev`, `integration-arch`, `qa-lead` | **COMPLETE** | `node dev/validate-master-findings.mjs`, `node dev/validate-acceptance-matrix.mjs`, and `npm test` green |
| **Wave 1** | `WP-01`..`WP-07`: Smoke gate & P0 sim integrity, Input parity & HUD queue, FBO depth copy & water Z, Indexed geometry & primitive purge, Audio buses/limiter/mono safety, Shader stall & leak fixes, UASTC ORM pipeline | `33` | All 7 domain specialists + `integration-arch` | **25/33 INTEGRATED; 8 `gfx-lead` IN_PROGRESS** | `tech-art`, `audio-dir`, `ui-input`, `gameplay-dir`, `mission-world`, `perf-arch` merged; awaiting `gfx-lead` `WP-03/04` merge |
| **Wave 2** | `WP-08`..`WP-12`: 10-stage set-pieces & HUD card, Stage 1 Hot Launch/vessels/Storm Surge, 100% event audio wiring, Acoustic Bank v2/craft/Doppler, 5-tier quality/fast boot/full KTX2+Meshopt | `27` | `mission-world`, `gameplay-dir`, `audio-dir`, `perf-arch`, `tech-art`, `ui-input` | **27/27 INTEGRATED (`INTEGRATED_NOT_VERIFIED`)** | `60/60` `missionOverhaul: true` campaign smoke pass; `0` unmapped gameplay audio events |
| **Wave 3** | `WP-13`..`WP-16`: Unified Sortie Director/10-boss telegraphs/rescue drama, 1:1 metric scale/hero PBR/biome surfaces, 360deg skies/PMREM IBL/snow contrast, 10-stage biome soundscapes/blackout/UI audio | `25` | `gameplay-dir`, `tech-art`, `graphics-dir`, `audio-dir`, `mission-world` | **17/25 INTEGRATED; 8 `gfx-lead` IN_PROGRESS** | Gameplay/Audio/Tech-Art/Mission-World stacks merged; awaiting `gfx-lead` `WP-14/15` shaders & IBL |
| **Wave 4** | `WP-17`..`WP-21`: Fixed-wing parity/co-pilot soul/4 templates/3D kits, Hybrid sampled adaptive score & 10 boss themes, Terrain decals/soft VFX/camera snap, Streamlined HUD, Pose alpha/spatial hash/CSM & LRU/workers | `27` | `gameplay-dir`, `audio-dir`, `graphics-dir`, `ui-input`, `perf-arch`, `tech-art` | **21/27 INTEGRATED; 6 `gfx-lead` IN_PROGRESS** | `15.49%` desktop / `24.76%` portrait / `27.09%` landscape HUD, `1.316 MiB` core Opus, `209` WebP dedup green; awaiting `gfx-lead` `WP-19` |
| **Wave 5** | `WP-22`..`WP-23`: Family Co-Pilot Assist/keybinds/MIT VHF radio pack/presets, Dev telemetry, Golden visual/audio/perf CI gates, `view.js`/shader split & opt-in WebGPU prototype | `11` | `ui-input`, `audio-dir`, `perf-arch`, `qa-lead`, `integration-arch`, `graphics-dir` | **10/11 INTEGRATED; 1 PENDING (`PERF-023`)** | `WP-22` (3/3) & `WP-23` (7/8) integrated; `PERF-023` (`src/view.js` `< 1,200 LOC` split) queued immediately after `gfx-lead` merge |
| **Wave 6** | `WP-24`: Full-campaign soak, independent `qa-lead` 6-layer acceptance, **Dan & Elisabeth physical headphone/laptop listening (`SND-030`)** & final `124/124` release sign-off | `1` (+ `124/124` Gate) | `release-ev`, `qa-lead` + Operator Gate | **PENDING (`SND-030`)** | `124/124` findings independently verified by `qa-lead` and operator listening gate signed off |

## 2. Integrated Candidate Gate Telemetry (`658db5e8447a1be7343bea94dc831a924a856fd3`)

- **Unit & Contract Suite (`npm test` under Node `v22.22.0`)**: `721 / 721` tests pass (`0` fail)
- **Production Campaign Smoke (`node tests/campaign-smoke.mjs`)**: `60 / 60` sorties pass (`missionOverhaul: true`, `frame1SlingAttached === false`, `minSafeCorridorWidth >= 5.0m`) + `20 / 20` Storm Surge sorties pass
- **Strict 3D/KTX2/HDR Asset Gate (`node dev/validate-assets.mjs --strict --require-arch-uv2`)**: `PASS` (`glbs=85`, `quant=85`, `uv2=47`, `tris=197309`, `webps=271`, `ktx2s=271`, `uastc=147`, `etc1s=124`, `ormEtc1s=0`, `bc7MiB=129.06`, `hdrs=10`, `violations=0`)
- **Audio Bank & Canary Gate (`python3 dev/audio_bake/verify_audio_bank.py`)**: `PASS` (`28` core Opus `1,380,000 B` <= `1.60 MiB`, `16` VHF clips `59,211 B` <= `240 KiB`, `maxTruePeak <= -1.90 dBTP`, `canarySelfTestPassed: true`)
- **Production Bundle & Perf Gate (`npm run build && node dev/perf-budget-gate.mjs`)**: `PASS` (`violations=0`, `initialJsGzip=197834 B`, `coreTransferGzip=1054953 B`, `eagerThree=false`, `distWebpDedup=209 (-4333634 B)`, `maxStaticRenderables=137/220`)

## 3. Master Counts by Source Audit, Priority, Severity, and Disposition

| Source Audit | ID Range | Total | P0 | P1 | P2 | P3 | BLOCKING | WARNING | INFO | INTEGRATED_NOT_VERIFIED | IN_PROGRESS | PENDING | VERIFIED |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `gameplay-audit-20261125` | `GAME-01..GAME-26` | 26 | 6 | 11 | 7 | 2 | 7 | 15 | 4 | 26 | 0 | 0 | 0 |
| `graphics-audit-20261125` | `GFX-001..GFX-042` | 42 | 8 | 15 | 17 | 2 | 9 | 27 | 6 | 20 | 22 | 0 | 0 |
| `audio-audit-20261125` | `SND-001..SND-030` | 30 | 6 | 12 | 8 | 4 | 6 | 20 | 4 | 29 | 0 | 1 | 0 |
| `perf-audit-20261125` | `PERF-001..PERF-026` | 26 | 3 | 9 | 10 | 4 | 3 | 19 | 4 | 25 | 0 | 1 | 0 |
| **Program Total** | **All 4 Audits** | **124** | **23** | **47** | **42** | **12** | **25** | **81** | **18** | **100** | **22** | **2** | **0** |

## 4. Disposition Ledger Summary

| Disposition Enum | Count | Share | Meaning |
| --- | ---: | ---: | --- |
| `PENDING` | 2 | 1.6% | Scheduled post-merge Wave 5/6 gates (`PERF-023` `view.js` modular split; `SND-030` human physical listening sign-off) |
| `IN_PROGRESS` | 22 | 17.7% | Active on `codex/nc-studio-graphics` (`gfx-lead` `22` rendering/shader/IBL/VFX findings awaiting branch merge) |
| `IMPLEMENTED_NOT_VERIFIED` | 0 | 0.0% | Committed on specialist branch (`implementation_commit` recorded); awaiting integration |
| `INTEGRATED_NOT_VERIFIED` | 100 | 80.6% | Merged to `codex/nc-studio-transformation-20261125` @ `658db5e`; awaiting `gfx-lead` merge, Wave 5 polish, and independent `qa-lead` 6-layer acceptance |
| `VERIFIED` | 0 | 0.0% | Independently verified by `qa-lead` across automated and live runtime gates |
| `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION` | 0 | 0.0% | Outcome and acceptance criteria independently verified via documented architectural equivalent |
| `BLOCKED` | 0 | 0.0% | Blocked strictly on named external/operator dependency with full evidence |

## 5. Consolidated Work Package Breakdown (`WP-01`..`WP-24`)

| WP ID | Wave | Work Package Title | WP Lead | Findings | P0s | Disposition | Included Finding IDs |
| --- | :---: | --- | --- | ---: | ---: | --- | --- |
| `WP-01` | `W1` | Production Campaign Smoke Gate & Simulation P0 Integrity | `gameplay-dir` | 4 | 4 | `INTEGRATED_NOT_VERIFIED` (4/4) | `GAME-01`, `GAME-02`, `GAME-03`, `GAME-04` |
| `WP-02` | `W1` | Input Parity, Priority Notification Queue & Typography Hygiene | `ui-input` | 5 | 1 | `INTEGRATED_NOT_VERIFIED` (5/5) | `GAME-05`, `GAME-26`, `GFX-033`, `GFX-035`, `PERF-008` |
| `WP-03` | `W1` | Render Pipeline Correctness, FBO Depth Copy & Water Clearance | `graphics-dir` | 5 | 5 | `IN_PROGRESS` (5/5) | `GFX-001`, `GFX-003`, `GFX-006`, `GFX-029`, `GFX-036` |
| `WP-04` | `W1` | Geometric Indexing & Legacy Primitive Purge | `graphics-dir` | 4 | 3 | `IN_PROGRESS` (3/4), `INTEGRATED_NOT_VERIFIED` (1/4) | `GFX-002`, `GFX-005`, `GFX-012`, `GFX-018` |
| `WP-05` | `W1` | Audio Bus Isolation, Limiter Safety, Mono Alerts & Core Routing | `audio-dir` | 7 | 5 | `INTEGRATED_NOT_VERIFIED` (7/7) | `SND-001`, `SND-003`, `SND-004`, `SND-005`, `SND-006`, `SND-007`, `SND-008` |
| `WP-06` | `W1` | Shader Stall Elimination, Cross-Stage Leak Fixes & Budget Gate | `perf-arch` | 5 | 3 | `INTEGRATED_NOT_VERIFIED` (5/5) | `PERF-001`, `PERF-002`, `PERF-003`, `PERF-005`, `PERF-010` |
| `WP-07` | `W1` | Deterministic Asset Pipeline, UASTC ORM Rebake & Binary Gates | `tech-art` | 3 | 0 | `INTEGRATED_NOT_VERIFIED` (3/3) | `GFX-019`, `GFX-039`, `GFX-040` |
| `WP-08` | `W2` | 10-Stage Set-Piece Realization, Rising Floodwater & Mission HUD Card | `mission-world` | 5 | 0 | `INTEGRATED_NOT_VERIFIED` (5/5) | `GAME-07`, `GAME-08`, `GAME-09`, `GAME-10`, `GAME-11` |
| `WP-09` | `W2` | Frictionless Stage 1 Hot Launch, Forward Vessels & Storm Surge | `gameplay-dir` | 3 | 0 | `INTEGRATED_NOT_VERIFIED` (3/3) | `GAME-12`, `GAME-13`, `GAME-14` |
| `WP-10` | `W2` | 100% Gameplay & Set-Piece Audio Event Wiring | `audio-dir` | 3 | 1 | `INTEGRATED_NOT_VERIFIED` (3/3) | `SND-002`, `SND-017`, `SND-018` |
| `WP-11` | `W2` | Acoustic Bank v2, Fixed-Wing/Rotor Identity, Weapons & Doppler | `audio-dir` | 8 | 0 | `INTEGRATED_NOT_VERIFIED` (8/8) | `SND-009`, `SND-010`, `SND-011`, `SND-012`, `SND-013`, `SND-014`, `SND-015`, `SND-016` |
| `WP-12` | `W2` | 5-Tier Adaptive Quality, Fast Boot, Retry Hygiene & Full KTX2/Meshopt | `perf-arch` | 8 | 0 | `INTEGRATED_NOT_VERIFIED` (8/8) | `GFX-020`, `PERF-004`, `PERF-006`, `PERF-007`, `PERF-009`, `PERF-011`, `PERF-012`, `PERF-021` |
| `WP-13` | `W3` | Single Sortie Director, Unified 10-Boss Telegraphs & Rescue Drama | `gameplay-dir` | 4 | 1 | `INTEGRATED_NOT_VERIFIED` (4/4) | `GAME-06`, `GAME-15`, `GAME-16`, `GAME-17` |
| `WP-14` | `W3` | 1:1 Metric World Scale, Hero Airframe PBR & Biome Surface/Foliage | `tech-art` | 12 | 0 | `INTEGRATED_NOT_VERIFIED` (7/12), `IN_PROGRESS` (5/12) | `GFX-008`, `GFX-009`, `GFX-010`, `GFX-011`, `GFX-013`, `GFX-014`, `GFX-015`, `GFX-016`, `GFX-017`, `GFX-023`, `GFX-024`, `GFX-038` |
| `WP-15` | `W3` | 360-Degree Skies, Matched PMREM IBL & Snow/Glacier Contrast | `graphics-dir` | 4 | 0 | `IN_PROGRESS` (3/4), `INTEGRATED_NOT_VERIFIED` (1/4) | `GFX-004`, `GFX-007`, `GFX-021`, `GFX-022` |
| `WP-16` | `W3` | 10-Stage Biome Soundscapes, Dynamic Weather, Blackout & UI Audio | `audio-dir` | 5 | 0 | `INTEGRATED_NOT_VERIFIED` (5/5) | `GAME-23`, `SND-019`, `SND-020`, `SND-021`, `SND-022` |
| `WP-17` | `W4` | Fixed-Wing Mastery, Co-Pilot Synergy, 4 Templates & 3D Upgrade Kits | `gameplay-dir` | 5 | 0 | `INTEGRATED_NOT_VERIFIED` (5/5) | `GAME-18`, `GAME-19`, `GAME-20`, `GAME-21`, `GAME-24` |
| `WP-18` | `W4` | Hybrid Sampled Adaptive Score, Silence Pockets & 10 Boss Themes | `audio-dir` | 4 | 0 | `INTEGRATED_NOT_VERIFIED` (4/4) | `SND-023`, `SND-024`, `SND-025`, `SND-026` |
| `WP-19` | `W4` | Terrain Decals, Depth-Softened VFX, Weather Sprites & Camera Snap | `graphics-dir` | 6 | 0 | `IN_PROGRESS` (6/6) | `GFX-025`, `GFX-026`, `GFX-027`, `GFX-028`, `GFX-037`, `GFX-042` |
| `WP-20` | `W4` | Streamlined Desktop & Mobile HUD Architecture | `ui-input` | 5 | 0 | `INTEGRATED_NOT_VERIFIED` (5/5) | `GAME-22`, `GFX-030`, `GFX-031`, `GFX-032`, `GFX-034` |
| `WP-21` | `W4` | Pose Interpolation, Spatial Hash, Shadow/Light Scaling & LRU/Workers | `perf-arch` | 7 | 0 | `INTEGRATED_NOT_VERIFIED` (7/7) | `PERF-013`, `PERF-014`, `PERF-015`, `PERF-017`, `PERF-019`, `PERF-020`, `PERF-022` |
| `WP-22` | `W5` | Family Co-Pilot Assist, Keybinds, MIT Radio Voice & Audio Presets | `ui-input` | 3 | 0 | `INTEGRATED_NOT_VERIFIED` (3/3) | `GAME-25`, `SND-027`, `SND-028` |
| `WP-23` | `W5` | Dev Telemetry, Golden Visual/Audio/Perf CI, View/Shader Split & WebGPU | `perf-arch` | 8 | 0 | `INTEGRATED_NOT_VERIFIED` (7/8), `PENDING` (1/8) | `GFX-041`, `SND-029`, `PERF-016`, `PERF-018`, `PERF-023`, `PERF-024`, `PERF-025`, `PERF-026` |
| `WP-24` | `W6` | Full-Campaign Soak, Cross-Device QA, Human Listening & Release Sign-Off | `release-ev` | 1 | 0 | `PENDING` (1/1) | `SND-030` |

## 6. Studio Specialist Workload Matrix (1-to-1 with `DEPENDENCY-GRAPH.md`)

| Studio Agent | Primary Findings | Supporting Findings | P0 | P1 | P2 | P3 | Current Status |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `gameplay-dir` | 11 | 46 | 5 | 4 | 2 | 0 | `INTEGRATED_NOT_VERIFIED` (11/11) |
| `graphics-dir` | 25 | 57 | 8 | 7 | 7 | 3 | `INTEGRATED_NOT_VERIFIED` (3/25), `IN_PROGRESS` (22/25) |
| `audio-dir` | 29 | 11 | 6 | 12 | 9 | 2 | `INTEGRATED_NOT_VERIFIED` (29/29) |
| `perf-arch` | 21 | 21 | 3 | 7 | 9 | 2 | `INTEGRATED_NOT_VERIFIED` (21/21) |
| `ui-input` | 11 | 39 | 1 | 2 | 6 | 2 | `INTEGRATED_NOT_VERIFIED` (11/11) |
| `tech-art` | 16 | 32 | 0 | 9 | 7 | 0 | `INTEGRATED_NOT_VERIFIED` (16/16) |
| `mission-world` | 7 | 42 | 0 | 6 | 1 | 0 | `INTEGRATED_NOT_VERIFIED` (7/7) |
| `integration-arch` | 1 | 11 | 0 | 0 | 0 | 1 | `PENDING` (1/1) |
| `qa-lead` | 2 | 19 | 0 | 0 | 1 | 1 | `INTEGRATED_NOT_VERIFIED` (2/2) |
| `release-ev` | 1 | 2 | 0 | 0 | 0 | 1 | `PENDING` (1/1) |

## 7. Complete 124-Finding Disposition Table

| Finding ID | Priority | Severity | Work Package | Primary Owner | Prerequisites | Disposition | Impl Commit | Integration Commit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `GAME-01` | `P0` | `BLOCKING` | `WP-01 (W1)` | `gameplay-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `e5af011` | `8171880` |
| `GAME-02` | `P0` | `BLOCKING` | `WP-01 (W1)` | `gameplay-dir` | `GAME-01` | `INTEGRATED_NOT_VERIFIED` | `e5af011` | `374788f` |
| `GAME-03` | `P0` | `BLOCKING` | `WP-01 (W1)` | `gameplay-dir` | `GAME-01` | `INTEGRATED_NOT_VERIFIED` | `e5af011` | `8171880` |
| `GAME-04` | `P0` | `BLOCKING` | `WP-01 (W1)` | `gameplay-dir` | `GAME-01` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-05` | `P0` | `BLOCKING` | `WP-02 (W1)` | `ui-input` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `7846094` | `8171880` |
| `GAME-06` | `P0` | `BLOCKING` | `WP-13 (W3)` | `gameplay-dir` | `WP-01`, `WP-02`, `WP-08` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-07` | `P1` | `BLOCKING` | `WP-08 (W2)` | `mission-world` | `WP-03`, `GAME-11` | `INTEGRATED_NOT_VERIFIED` | `6fcc226` | `feada8a` |
| `GAME-08` | `P1` | `WARNING` | `WP-08 (W2)` | `mission-world` | `GAME-01` | `INTEGRATED_NOT_VERIFIED` | `e5af011` | `feada8a` |
| `GAME-09` | `P1` | `WARNING` | `WP-08 (W2)` | `mission-world` | `GAME-11` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-10` | `P1` | `WARNING` | `WP-08 (W2)` | `mission-world` | `GAME-11` | `INTEGRATED_NOT_VERIFIED` | `6fcc226` | `feada8a` |
| `GAME-11` | `P1` | `WARNING` | `WP-08 (W2)` | `ui-input` | `WP-02` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GAME-12` | `P1` | `WARNING` | `WP-09 (W2)` | `gameplay-dir` | `WP-01`, `WP-02` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GAME-13` | `P1` | `WARNING` | `WP-09 (W2)` | `mission-world` | `WP-03` | `INTEGRATED_NOT_VERIFIED` | `6fcc226` | `feada8a` |
| `GAME-14` | `P1` | `WARNING` | `WP-09 (W2)` | `gameplay-dir` | `GAME-01` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `658db5e` |
| `GAME-15` | `P1` | `WARNING` | `WP-13 (W3)` | `gameplay-dir` | `WP-08`, `GAME-06` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-16` | `P1` | `WARNING` | `WP-13 (W3)` | `graphics-dir` | `GAME-06`, `GAME-13` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-17` | `P1` | `WARNING` | `WP-13 (W3)` | `gameplay-dir` | `GAME-15` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-18` | `P2` | `WARNING` | `WP-17 (W4)` | `gameplay-dir` | `GAME-06`, `GAME-13` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-19` | `P2` | `WARNING` | `WP-17 (W4)` | `gameplay-dir` | `GAME-06`, `GAME-21` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-20` | `P2` | `WARNING` | `WP-17 (W4)` | `mission-world` | `WP-08`, `GAME-06`, `GAME-15` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-21` | `P2` | `WARNING` | `WP-17 (W4)` | `graphics-dir` | `GAME-19` | `INTEGRATED_NOT_VERIFIED` | `1f0b484` | `feada8a` |
| `GAME-22` | `P2` | `WARNING` | `WP-20 (W4)` | `ui-input` | `GAME-05`, `GAME-06`, `GAME-11` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GAME-23` | `P2` | `INFO` | `WP-16 (W3)` | `audio-dir` | `WP-05`, `GAME-06` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `658db5e` |
| `GAME-24` | `P2` | `INFO` | `WP-17 (W4)` | `tech-art` | `GAME-04`, `WP-14` | `INTEGRATED_NOT_VERIFIED` | `97b1b19` | `658db5e` |
| `GAME-25` | `P3` | `INFO` | `WP-22 (W5)` | `ui-input` | `GAME-05` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GAME-26` | `P3` | `INFO` | `WP-02 (W1)` | `ui-input` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `7846094` | `8171880` |
| `GFX-001` | `P0` | `BLOCKING` | `WP-03 (W1)` | `graphics-dir` | `GFX-036` | `IN_PROGRESS` | - | - |
| `GFX-002` | `P0` | `BLOCKING` | `WP-04 (W1)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-003` | `P0` | `BLOCKING` | `WP-03 (W1)` | `graphics-dir` | `GFX-001` | `IN_PROGRESS` | - | - |
| `GFX-004` | `P1` | `WARNING` | `WP-15 (W3)` | `graphics-dir` | `GFX-007`, `GFX-021` | `IN_PROGRESS` | - | - |
| `GFX-005` | `P0` | `BLOCKING` | `WP-04 (W1)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-006` | `P0` | `BLOCKING` | `WP-03 (W1)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-007` | `P1` | `WARNING` | `WP-15 (W3)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-008` | `P1` | `WARNING` | `WP-14 (W3)` | `tech-art` | `WP-12` | `INTEGRATED_NOT_VERIFIED` | `97b1b19` | `374788f` |
| `GFX-009` | `P1` | `WARNING` | `WP-14 (W3)` | `mission-world` | `GFX-010` | `INTEGRATED_NOT_VERIFIED` | `6fcc226` | `4f9e7df` |
| `GFX-010` | `P1` | `WARNING` | `WP-14 (W3)` | `tech-art` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `0cd5b20` | `374788f` |
| `GFX-011` | `P2` | `WARNING` | `WP-14 (W3)` | `tech-art` | `GFX-038` | `INTEGRATED_NOT_VERIFIED` | `0cd5b20` | `374788f` |
| `GFX-012` | `P0` | `BLOCKING` | `WP-04 (W1)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-013` | `P2` | `WARNING` | `WP-14 (W3)` | `tech-art` | `WP-04` | `INTEGRATED_NOT_VERIFIED` | `82c47f5` | `374788f` |
| `GFX-014` | `P1` | `WARNING` | `WP-14 (W3)` | `graphics-dir` | `GFX-022` | `IN_PROGRESS` | - | - |
| `GFX-015` | `P1` | `WARNING` | `WP-14 (W3)` | `tech-art` | `GFX-020` | `INTEGRATED_NOT_VERIFIED` | `0cd5b20` | `374788f` |
| `GFX-016` | `P2` | `INFO` | `WP-14 (W3)` | `graphics-dir` | `GFX-015` | `IN_PROGRESS` | - | - |
| `GFX-017` | `P1` | `WARNING` | `WP-14 (W3)` | `graphics-dir` | `GFX-014` | `IN_PROGRESS` | - | - |
| `GFX-018` | `P1` | `BLOCKING` | `WP-04 (W1)` | `tech-art` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `82c47f5` | `374788f` |
| `GFX-019` | `P1` | `WARNING` | `WP-07 (W1)` | `tech-art` | `GFX-039` | `INTEGRATED_NOT_VERIFIED` | `d86f832` | `841e141` |
| `GFX-020` | `P1` | `WARNING` | `WP-12 (W2)` | `tech-art` | `GFX-019` | `INTEGRATED_NOT_VERIFIED` | `0cd5b20` | `374788f` |
| `GFX-021` | `P2` | `WARNING` | `WP-15 (W3)` | `tech-art` | `GFX-004` | `INTEGRATED_NOT_VERIFIED` | `0cd5b20` | `374788f` |
| `GFX-022` | `P1` | `WARNING` | `WP-15 (W3)` | `graphics-dir` | `GFX-006` | `IN_PROGRESS` | - | - |
| `GFX-023` | `P1` | `WARNING` | `WP-14 (W3)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-024` | `P2` | `WARNING` | `WP-14 (W3)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-025` | `P2` | `WARNING` | `WP-19 (W4)` | `graphics-dir` | `GFX-036`, `GAME-15` | `IN_PROGRESS` | - | - |
| `GFX-026` | `P3` | `INFO` | `WP-19 (W4)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-027` | `P2` | `WARNING` | `WP-19 (W4)` | `graphics-dir` | `GFX-036` | `IN_PROGRESS` | - | - |
| `GFX-028` | `P2` | `WARNING` | `WP-19 (W4)` | `graphics-dir` | `GFX-003` | `IN_PROGRESS` | - | - |
| `GFX-029` | `P0` | `BLOCKING` | `WP-03 (W1)` | `graphics-dir` | `GFX-006`, `GFX-036` | `IN_PROGRESS` | - | - |
| `GFX-030` | `P2` | `WARNING` | `WP-20 (W4)` | `ui-input` | `WP-02`, `WP-13` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GFX-031` | `P2` | `WARNING` | `WP-20 (W4)` | `ui-input` | `GFX-030` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GFX-032` | `P2` | `WARNING` | `WP-20 (W4)` | `ui-input` | `GFX-010` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GFX-033` | `P1` | `WARNING` | `WP-02 (W1)` | `ui-input` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `7846094` | `072fc96` |
| `GFX-034` | `P2` | `WARNING` | `WP-20 (W4)` | `ui-input` | `GFX-030` | `INTEGRATED_NOT_VERIFIED` | `8718a11` | `658db5e` |
| `GFX-035` | `P2` | `WARNING` | `WP-02 (W1)` | `ui-input` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `7846094` | `072fc96` |
| `GFX-036` | `P0` | `BLOCKING` | `WP-03 (W1)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-037` | `P2` | `WARNING` | `WP-19 (W4)` | `graphics-dir` | Wave 0 | `IN_PROGRESS` | - | - |
| `GFX-038` | `P2` | `INFO` | `WP-14 (W3)` | `tech-art` | `GFX-039` | `INTEGRATED_NOT_VERIFIED` | `0cd5b20` | `374788f` |
| `GFX-039` | `P1` | `WARNING` | `WP-07 (W1)` | `tech-art` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `d86f832` | `841e141` |
| `GFX-040` | `P2` | `INFO` | `WP-07 (W1)` | `tech-art` | `GFX-019` | `INTEGRATED_NOT_VERIFIED` | `d86f832` | `374788f` |
| `GFX-041` | `P2` | `INFO` | `WP-23 (W5)` | `qa-lead` | `GFX-036`, `GFX-040` | `INTEGRATED_NOT_VERIFIED` | `eb36a1a` | `787c377` |
| `GFX-042` | `P3` | `INFO` | `WP-19 (W4)` | `graphics-dir` | `GFX-001`, `GFX-014` | `IN_PROGRESS` | - | - |
| `SND-001` | `P0` | `BLOCKING` | `WP-05 (W1)` | `audio-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-002` | `P0` | `BLOCKING` | `WP-10 (W2)` | `audio-dir` | `WP-05`, `WP-08` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `658db5e` |
| `SND-003` | `P0` | `BLOCKING` | `WP-05 (W1)` | `audio-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `658db5e` |
| `SND-004` | `P0` | `BLOCKING` | `WP-05 (W1)` | `audio-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-005` | `P0` | `BLOCKING` | `WP-05 (W1)` | `audio-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-006` | `P0` | `BLOCKING` | `WP-05 (W1)` | `audio-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-007` | `P1` | `WARNING` | `WP-05 (W1)` | `audio-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-008` | `P1` | `WARNING` | `WP-05 (W1)` | `audio-dir` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-009` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `WP-05` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-010` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `WP-05` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-011` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `SND-008` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-012` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `SND-008` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-013` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `WP-05`, `GAME-04` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-014` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `SND-007` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `658db5e` |
| `SND-015` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `SND-006`, `SND-008` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-016` | `P1` | `WARNING` | `WP-11 (W2)` | `audio-dir` | `SND-007`, `SND-008` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `04fcaab` |
| `SND-017` | `P1` | `WARNING` | `WP-10 (W2)` | `audio-dir` | `SND-002` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `658db5e` |
| `SND-018` | `P1` | `WARNING` | `WP-10 (W2)` | `audio-dir` | `SND-002`, `WP-08` | `INTEGRATED_NOT_VERIFIED` | `ed5ad83` | `658db5e` |
| `SND-019` | `P2` | `WARNING` | `WP-16 (W3)` | `audio-dir` | `WP-11` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `658db5e` |
| `SND-020` | `P2` | `WARNING` | `WP-16 (W3)` | `audio-dir` | `SND-012` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `edf0897` |
| `SND-021` | `P2` | `WARNING` | `WP-16 (W3)` | `audio-dir` | `SND-004` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `edf0897` |
| `SND-022` | `P2` | `WARNING` | `WP-16 (W3)` | `audio-dir` | `SND-003` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `658db5e` |
| `SND-023` | `P2` | `WARNING` | `WP-18 (W4)` | `audio-dir` | `WP-16` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `edf0897` |
| `SND-024` | `P2` | `WARNING` | `WP-18 (W4)` | `audio-dir` | `SND-023` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `edf0897` |
| `SND-025` | `P2` | `WARNING` | `WP-18 (W4)` | `audio-dir` | `SND-023`, `GAME-06` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `edf0897` |
| `SND-026` | `P2` | `WARNING` | `WP-18 (W4)` | `audio-dir` | `SND-011`, `GAME-15` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `edf0897` |
| `SND-027` | `P3` | `INFO` | `WP-22 (W5)` | `audio-dir` | `WP-18`, `WP-20` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `658db5e` |
| `SND-028` | `P3` | `INFO` | `WP-22 (W5)` | `audio-dir` | `WP-05`, `WP-20` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `658db5e` |
| `SND-029` | `P3` | `INFO` | `WP-23 (W5)` | `qa-lead` | `WP-10`, `WP-18` | `INTEGRATED_NOT_VERIFIED` | `030c50d` | `edf0897` |
| `SND-030` | `P3` | `INFO` | `WP-24 (W6)` | `release-ev` | `WP-17`..`WP-23` | `PENDING` | - | - |
| `PERF-001` | `P0` | `BLOCKING` | `WP-06 (W1)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-002` | `P0` | `BLOCKING` | `WP-06 (W1)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-003` | `P0` | `BLOCKING` | `WP-06 (W1)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-004` | `P1` | `WARNING` | `WP-12 (W2)` | `perf-arch` | `PERF-001` | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `658db5e` |
| `PERF-005` | `P1` | `WARNING` | `WP-06 (W1)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `c707156` | `e26b865` |
| `PERF-006` | `P1` | `WARNING` | `WP-12 (W2)` | `tech-art` | `WP-07` | `INTEGRATED_NOT_VERIFIED` | `97b1b19` | `374788f` |
| `PERF-007` | `P1` | `WARNING` | `WP-12 (W2)` | `tech-art` | `WP-07` | `INTEGRATED_NOT_VERIFIED` | `97b1b19` | `374788f` |
| `PERF-008` | `P1` | `WARNING` | `WP-02 (W1)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-009` | `P1` | `WARNING` | `WP-12 (W2)` | `perf-arch` | `PERF-002` | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-010` | `P1` | `WARNING` | `WP-06 (W1)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-011` | `P1` | `WARNING` | `WP-12 (W2)` | `perf-arch` | `PERF-001` | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-012` | `P1` | `WARNING` | `WP-12 (W2)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `df12fac` | `37d02b2` |
| `PERF-013` | `P2` | `WARNING` | `WP-21 (W4)` | `perf-arch` | `PERF-002` | `INTEGRATED_NOT_VERIFIED` | `c707156` | `e26b865` |
| `PERF-014` | `P2` | `WARNING` | `WP-21 (W4)` | `perf-arch` | `PERF-008` | `INTEGRATED_NOT_VERIFIED` | `c707156` | `e26b865` |
| `PERF-015` | `P2` | `WARNING` | `WP-21 (W4)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-016` | `P2` | `WARNING` | `WP-23 (W5)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-017` | `P2` | `WARNING` | `WP-21 (W4)` | `tech-art` | `PERF-006` | `INTEGRATED_NOT_VERIFIED` | `c707156` | `374788f` |
| `PERF-018` | `P2` | `WARNING` | `WP-23 (W5)` | `perf-arch` | Operator sudo gate | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-019` | `P2` | `WARNING` | `WP-21 (W4)` | `perf-arch` | `PERF-004`, `PERF-006` | `INTEGRATED_NOT_VERIFIED` | `c707156` | `e26b865` |
| `PERF-020` | `P2` | `WARNING` | `WP-21 (W4)` | `perf-arch` | `PERF-002`, `PERF-009` | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-021` | `P2` | `WARNING` | `WP-12 (W2)` | `perf-arch` | Wave 0 | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-022` | `P2` | `WARNING` | `WP-21 (W4)` | `perf-arch` | `PERF-006` | `INTEGRATED_NOT_VERIFIED` | `c707156` | `e26b865` |
| `PERF-023` | `P3` | `INFO` | `WP-23 (W5)` | `integration-arch` | `WP-06`, `WP-19`, `WP-20` | `PENDING` | - | - |
| `PERF-024` | `P3` | `INFO` | `WP-23 (W5)` | `graphics-dir` | `PERF-001`, `PERF-002` | `INTEGRATED_NOT_VERIFIED` | `c707156` | `e26b865` |
| `PERF-025` | `P3` | `INFO` | `WP-23 (W5)` | `perf-arch` | `PERF-003`, `PERF-004` | `INTEGRATED_NOT_VERIFIED` | `f6fc4a8` | `e26b865` |
| `PERF-026` | `P3` | `INFO` | `WP-23 (W5)` | `perf-arch` | `WP-06`, `WP-12`, `WP-21` | `INTEGRATED_NOT_VERIFIED` | `c707156` | `e26b865` |
