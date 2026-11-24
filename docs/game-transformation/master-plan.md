# Night Chopper: Afterlight 3D - Consolidated Master Implementation Plan

> Reconstructed from `docs/game-transformation/source-audit.md` (which terminated mid-WP-02) and executed across Waves 0-6 (`PR #33` through `PR #48`) from baseline `7888eb61a77068c2a54c932ab8377a852d2f757c`.

## 1. Phase Sequence & Integration Gates (Executed)

- **Wave 0 (Phase 0 - `WP-00`)**: Claimed `orion-pm`, persisted verbatim `source-audit.md`, created 11 orchestration docs, captured Phase 0 baseline (`BASELINE-SUMMARY.md`, `baseline-metrics.json`, 8 RTX 5060 Ti screenshots). **Gate `G0`**: Merged `PR #33` (`5ad03a5`).
- **Wave 1 (Phase 1 - `WP-01`, `WP-02`)**: Replaced SHA-256 vertex hashes with geometric invariants (`src/geometry-invariants.js`) passing on Node `22.22.0` & `24.22.1`, and introduced declarative `MISSION_REGISTRY`, `gameplay-state.js` SAR contracts, and `perf-budget.js`. **Gate `G1`**: Merged `PR #34` (`e0faad6`) & `PR #35` (`ddb60a5`).
- **Wave 2 (Phase 2 - `WP-07`, `WP-05`, `WP-04`, `WP-06`, `WP-03`)**:
  - `WP-07` (`PR #36`, `e3b397d`): Offline CC0/1st-party 15-cue Opus acoustic bank (`412,144` B), `AudioSampleBank` lazy post-gesture loader, 4-bus mixer with sidechain warning ducking, spatial LPF, and midrange de-masking.
  - `WP-05` (`PR #37`, `caa85f2`): Interactive multi-phase boss signatures across all 10 bosses (`Harbor Warden`, `Crosswind`, `Blackout`, `Ridgekeeper`, `Whiteout`, `Daybreak`, `Downpour`, `Firebrand`, `Borealis`, `Tempest`), `1.35s` spinning enemy crash spirals, and `42ms` boss hardpoint hitstop.
  - `WP-04` (`PR #38`, `e5ef760`): Smart Collective Altitude Assist (`src/smart-flight.js`), mouse-wheel trim (`src/input.js`), ground-effect hover feel, and soft-bank arena boundaries.
  - `WP-06` (`PR #39`, `52d590a`): Tactical Diorama `G-01` plinths + contact AO (`src/foundation-plinths.js`), `G-02` continuous heightfields + horizon relief, `G-04` stochastic hex-tiling + macro splats, `G-05` shoreline surf + wakes + foliage sway.
  - `WP-03` (`PR #40`, `772c333`): Tactical SAR 4-6 seat cabin extraction, airplane Skyhook & all-10-stage Wingmate Rescue Relay, grouped 75-evacuee crisis shelters (`[3,4,5,6,7,8,9,10,11,12]`), and interlocking radar/capacitor/flak/barricade targets. **Gate `G2`** passed.
- **Wave 3 (Phase 3 Vertical Slice - `WP-08`, `WP-09`, `G3`)**:
  - `WP-08` (`PR #41`, `5e30a78`): 3-tier Tactical Diorama lighting & Fresnel rim separation (`G-03`, `>= 3.5:1` contrast) plus `view.js` wiring for multi-survivor hoists, cabin occupancy, crash spirals, and blackout dimming.
  - `WP-09` (`PR #42`, `9ca129a`): Stage 3 (*Afterlight*) Grid Blackout signature slice, decluttered 4-cluster HUD, colorblind shape icons, 4-zone touch controls, Settings bus sliders & smart-assist toggle.
  - `Gate G3 Fix` (`PR #43`, `3f03fa0`): Single-exit `missionSkyRadiance` shader (`0` `X4000` warnings), `HDRLoader` migration (`0` `RGBELoader` warnings), mobile/desktop HUD spacing fixes, `30Hz` `AdaptiveQuality` pacing guard, and `1200ms` deferred `initFlightView()`. Hardware RTX 5060 Ti verified.
- **Wave 4 (Phases 6 & 7 Missions & Progression - `WP-10`, `WP-11`, `WP-12`)**:
  - `WP-10` (`PR #44`, `1bd35cb`): Early missions (`Stages 1, 2, 4, 5`): Harbor Hot Launch, Neon Crossing Runaway Express barricade, Ember Canyon radar/SAMs, Frostline live swinging gondola + directional whiteout.
  - `WP-11` (`PR #45`, `38f3a76`): Late missions (`Stages 6..10`): Dawn Citadel perimeter, Rainfall Basin Spillway Surge, Wildfire Reach moving fireline + tender escort, Polar Crown icebreaker + Borealis EMP, Stormbreak Caldera 3-Phase finale.
  - `WP-12` (`PR #46`, `9fcca4f`): Version `7.0.0`, Rank-3 Branching Specialist Keystones across all 4 tracks (`src/progression-tree.js`), lossless `v3/v4/v6 -> v7` save migration, Storm Surge post-campaign replay mode, and Stage 10 Victory celebration UI. **Gate `G4`** passed (`590/590` Node 22/24, `20/20` smoke).
- **Wave 5 (Phase 8 Performance - `WP-13`)**:
  - `WP-13` (`PR #47`, `b52fac6`): Vite chunk splitting (`147.65 kB` gz initial Hangar boot `<= 350 kB` budget), briefing/flight shader warm-up, `138` KTX2 Basis Universal GPU textures + `/basis/` transcoder (`public/ktx2/`) with intact `.webp` fallbacks, and static/instanced draw-call consolidation. **Gate `G5`** passed (`600/600` Node 22/24).
- **Wave 6 (Phase 9 End-to-End QA & Release - `WP-14`)**:
  - Grouped-shelter `view.js` / `rescue-labels.js` / `rescue-approach.js` fixes unlocking Stages 4..10 in WebGL2 Chrome, `rebindGraphicsRestored` fixing `5x` `WEBGL_lose_context -> restoreContext()` recovery (`glError: 0`), guarded `renderer.compile()` shader warm-up (`0` `isReady` errors), `?renderer=2d` Canvas2D compatibility query toggle, mobile portrait HUD overlap fix, `60/60` `campaign-smoke.mjs`, `604/604` Node 22 & 24 tests, full RTX 5060 Ti 10-stage evidence (`after-metrics.json` + 13 PNGs), `README.md`, and 16-section `release-report.md`.

## 2. Work Package Summary Table

| WP | Title | Phase | Owner Lane | PR / Merged SHA | Status |
| --- | --- | --- | --- | --- | --- |
| `WP-00` | Audit Persistence & Real Baseline | Phase 0 | `coordinator` + `lane-j-qa` | `#33` (`5ad03a5`) | `done` |
| `WP-01` | Geometry Invariants & Node 22/24 Parity | Phase 1 | `lane-h-perf` | `#34` (`e0faad6`) | `done` |
| `WP-02` | Mission Registry & SAR Gameplay Contracts | Phase 1 | `lane-a-core` | `#35` (`ddb60a5`) | `done` |
| `WP-07` | Hybrid Acoustic Audio & 4-Bus Mixer | Phase 2 | `lane-f-audio` | `#36` (`e3b397d`) | `done` |
| `WP-05` | Multi-Phase Bosses & Crash Spirals | Phase 2 | `lane-c-combat` | `#37` (`caa85f2`) | `done` |
| `WP-04` | Smart Collective Assist & Flight Ergonomics | Phase 2 | `lane-b-flight` | `#38` (`e5ef760`) | `done` |
| `WP-06` | Tactical Diorama Grounding (`G-01,02,04,05`) | Phase 2 | `lane-d-env` | `#39` (`52d590a`) | `done` |
| `WP-03` | Tactical SAR Extraction & Skyhook Relay | Phase 2 | `lane-a-core` | `#40` (`772c333`) | `done` |
| `WP-08` | 3-Tier Lighting, Rim Separation & View Sync | Phase 3 | `lane-e-lighting` | `#41` (`5e30a78`) | `done` |
| `WP-09` | Stage 3 Afterlight Slice & HUD Declutter | Phase 3 | `lane-i-missions-slice` | `#42` (`9ca129a`), `#43` (`3f03fa0`) | `done` |
| `WP-10` | Missions 1, 2, 4, 5 & Hot Launch | Phase 6 | `lane-c-combat` | `#44` (`1bd35cb`) | `done` |
| `WP-11` | Missions 6, 7, 8, 9, 10 & Caldera Finale | Phase 6 | `lane-a-core` | `#45` (`38f3a76`) | `done` |
| `WP-12` | Rank-3 Branching Upgrades & Storm Surge | Phase 7 | `coordinator` + `lane-j-qa` | `#46` (`9fcca4f`) | `done` |
| `WP-13` | Stage Splitting, Shader Warmup, KTX2, Batching | Phase 8 | `lane-h-perf` | `#47` (`b52fac6`) | `done` |
| `WP-14` | End-to-End QA, Scorecard & Release Merge | Phase 9 | `lane-j-qa` + `coordinator` | `#48` | `done` |
