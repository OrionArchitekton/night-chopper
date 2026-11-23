# Night Chopper: Afterlight 3D - Consolidated Master Implementation Plan

> Reconstructed from `docs/game-transformation/source-audit.md` (which terminated mid-WP-02) and verified baseline state at `7888eb61a77068c2a54c932ab8377a852d2f757c`.

## 1. Phase Sequence & Integration Gates

- **Wave 0 (Phase 0 - `WP-00`)**: Claim `orion-pm`, persist verbatim `source-audit.md`, establish orchestration artifacts, and execute real baseline measurements (build, Node 22/24 tests, campaign smoke, hardware GPU/browser captures, FPS/draw-call/VRAM profile, audio/save checks). **Gate `G0`**: `WP-00` PR merged to `main`.
- **Wave 1 (Phase 1 - `WP-01`, `WP-02`)**: Replace brittle SHA-256 terrain/mesh hashes with geometric invariants (`WP-01`) and introduce declarative `MISSION_REGISTRY`, `gameplay-state.js` SAR contracts, and `perf-budget.js` (`WP-02`). **Gate `G1`**: Both PRs merged; Node 22 and Node 24 test suites 100% green.
- **Wave 2 (Phase 2 Core, Flight, Combat, Diorama Env, Hybrid Audio - `WP-03`..`WP-07`)**:
  - `WP-03`: Tactical SAR 4-6 seat cabin extraction, airplane Skyhook & Wingmate Relay across 10 missions, grouped 75-survivor shelters, interlocking radar/capacitor/flak targets.
  - `WP-04`: Smart Collective Altitude Assist, mouse-wheel altitude trim, ground-effect hover feel, organic boundary pressure.
  - `WP-05`: Interactive multi-phase boss signatures across all 10 bosses (adding `Harbor Warden`, `Daybreak`, `Tempest` + counterplay across all 10) and 1.35s enemy crash spirals + 42 ms hitstop.
  - `WP-06`: Tactical Diorama environment grounding (`G-01` plinths + contact AO, `G-02` continuous heightfield + horizon relief, `G-04` stochastic hex-tiling + macro splats, `G-05` shoreline surf, depth absorption, boat wakes, foliage wind sway).
  - `WP-07`: Hybrid CC0/1st-party Opus acoustic sample bank (`dev/audio_bake/build_acoustic_bank.py`), `AudioSampleBank` loader, 4-bus mixer, sidechain warning ducking, spatial lowpass, midrange de-masking.
  - **Gate `G2`**: All 5 PRs reviewed and integrated sequentially into `main`.
- **Wave 3 (Phase 3 Vertical Slice - `WP-08`, `WP-09`)**:
  - `WP-08`: 3-tier Tactical Diorama lighting & Fresnel rim separation (`G-03`), `view.js` integration for multi-survivor shelter hoists, cabin occupancy/tow visuals, enemy crash spirals, grid blackout lighting, and VFX declutter.
  - `WP-09`: Stage 3 (*Afterlight*) Grid Blackout signature slice, decluttered 4-instrument HUD, colorblind shape coding, 4-zone touch controls, Settings audio bus & smart-assist controls.
  - **Gate `G3`**: Hardware browser playthrough & visual comparison of Stage 3 (*Afterlight*) in both Helicopter and Airplane before propagating to Wave 4.
- **Wave 4 (Phases 6 & 7 Missions & Progression - `WP-10`, `WP-11`, `WP-12`)**:
  - `WP-10`: Missions 1 (*Hot Launch*), 2 (*Runaway Express*), 4 (*Ember Canyon Radar/SAMs*), 5 (*Frostline Gondola & Whiteout Front*).
  - `WP-11`: Missions 6 (*Citadel Breach*), 7 (*Spillway Surge*), 8 (*Wildfire Fireline & Tender*), 9 (*Polar Icebreaker & Borealis EMP*), 10 (*3-Phase Caldera Evacuation Finale*).
  - `WP-12`: Rank-3 Branching Specialist Keystones across Stages 9-10, safe save migration (`v3/v4/v6 -> v7`), Storm Surge post-campaign replay mode, upgraded Niko & Kyrie Victory screen.
  - **Gate `G4`**: Full 10-stage x 2-aircraft campaign smoke & progression checks pass on `main`.
- **Wave 5 (Phase 8 Performance - `WP-13`)**:
  - Vite stage code-splitting (`<= 350 kB` gzipped initial boot), briefing-hidden `renderer.compileAsync()`, KTX2 Basis Universal texture compression for VFX/facade/foliage atlases (`public/ktx2/` + `/basis/`), static `BatchedMesh`/`InstancedMesh` consolidation, and disposal soak verification.
  - **Gate `G5`**: Build payload targets & GPU memory drop verified and merged to `main`.
- **Wave 6 (Phase 9 End-to-End QA & Release - `WP-14`)**:
  - Full automated suite on Node 22 & 24, 10-stage x 2-craft x 3-difficulty smoke, RTX 5060 Ti Chrome captures for all 10 missions, quiet/combat/boss/transition FPS & frame-pacing benchmarks vs Phase 0, audio `astats` & Web Audio telemetry verification, save migration & context-loss recovery verification, `README.md` + `docs/game-transformation/release-report.md` + `recommendation-coverage.md` completion, final PR merge, canonical repo fast-forward + clean production build.

## 2. Work Package Summary Table

| WP | Title | Phase | Owner Lane | Key Outputs |
| --- | --- | --- | --- | --- |
| `WP-00` | Audit Persistence & Real Baseline | Phase 0 | `coordinator` + `lane-j-qa` | `docs/game-transformation/*`, baseline screenshots & metrics |
| `WP-01` | Geometry Invariants & Node 22/24 Parity | Phase 1 | `lane-h-perf` | `src/geometry-invariants.js`, `.nvmrc`, updated terrain tests |
| `WP-02` | Mission Registry & SAR Gameplay Contracts | Phase 1 | `lane-a-core` | `src/missions/registry.js`, `src/gameplay-state.js`, `src/perf-budget.js` |
| `WP-03` | Tactical SAR Extraction & Skyhook Relay | Phase 2 | `lane-a-core` | 4-6 seat cabin, grouped 75 evacuees, Skyhook/Wingmate relay, tactical links |
| `WP-04` | Smart Collective Assist & Flight Ergonomics | Phase 2 | `lane-b-flight` | `src/smart-flight.js`, mouse-wheel trim, ground-effect & boundary polish |
| `WP-05` | Multi-Phase Bosses & Crash Spirals | Phase 2 | `lane-c-combat` | All 10 boss signatures, `src/enemy-crash.js`, boss hitstop |
| `WP-06` | Tactical Diorama Grounding (`G-01,02,04,05`) | Phase 2 | `lane-d-env` | Plinths + AO, continuous horizons, hex-tiling, surf/wakes, foliage sway |
| `WP-07` | Hybrid Acoustic Audio & 4-Bus Mixer | Phase 2 | `lane-f-audio` | `public/audio/*.ogg`, `src/audio-samples.js`, `src/audio.js` sidechain mix |
| `WP-08` | 3-Tier Lighting, Rim Separation & View Sync | Phase 3 | `lane-e-lighting` | `src/tactical-diorama-lighting.js`, `view.js` cabin/crash/blackout wiring |
| `WP-09` | Stage 3 Afterlight Slice & HUD Declutter | Phase 3 | `lane-i-missions-slice` | `src/missions/afterlight-slice.js`, clean 4-pill HUD, 4-zone touch, sliders |
| `WP-10` | Missions 1, 2, 4, 5 & Hot Launch | Phase 6 | `lane-i-missions-early` | `src/missions/missions-early.js`, consolidated `ember-*`, M5 gondola |
| `WP-11` | Missions 6, 7, 8, 9, 10 & Caldera Finale | Phase 6 | `lane-i-missions-late` | `src/missions/missions-late.js`, spillway surge, tender escort, 3-act finale |
| `WP-12` | Rank-3 Branching Upgrades & Storm Surge | Phase 7 | `lane-g-progression` | `src/progression-tree.js`, save migration, Storm Surge mode, Victory UI |
| `WP-13` | Stage Splitting, `compileAsync`, `KTX2`, Batching | Phase 8 | `lane-h-perf` | `vite.config.js` chunks, `src/ktx2-loader.js`, `public/ktx2/*`, `BatchedMesh` |
| `WP-14` | End-to-End QA, Scorecard & Release Merge | Phase 9 | `lane-j-qa` + `coordinator` | 10-map before/after proof, perf/audio reports, `README.md`, final merge |
