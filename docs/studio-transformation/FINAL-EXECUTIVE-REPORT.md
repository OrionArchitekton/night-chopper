# Night Chopper: Afterlight 3D - Complete Studio Transformation Final Executive Report (`v8.0.0`)

## 1. Original Baseline and Final Canonical State

- **Repository**: `OrionArchitekton/night-chopper` (`/home/orion/src/play/night-chopper`)
- **Original Audited Baseline**: `v7.0.0` at SHA `4d15f5905ea6d9090221573881b4846c6dc89bc7` (preserved under immutable rollback tag `v7.0.0-baseline-4d15f59`)
- **Final Canonical Release Version**: `v8.0.0` (`package.json`, `package-lock.json`, `src/config.js`, `README.md`, `CHANGELOG.md`, git tag `v8.0.0`)
- **Save Schema Compatibility**: `SAVE_SCHEMA_VERSION = 7` preserved with forward/backward lossless compatibility across `v3`, `v4`, `v6`, `v7`, and `v8.0.0` local storage saves and portable JSON backups
- **Runtime Dependencies**: `three` (`^0.180.0`, MIT) as the sole runtime npm dependency (`0` new runtime npm packages introduced; zero paid or external runtime API dependencies)

---

## 2. Total Original Findings Reconciled (`124 / 124`)

All four November 25, 2026 independent source audits rooted at `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`201` verbatim files + SHA-256 locks in `docs/studio-transformation/evidence/wave0-source-audit-sha256.json`) were preserved in `docs/*-audit-20261125/` and reconciled 1-to-1 in `docs/studio-transformation/MASTER-FINDINGS.json` across `WP-01..WP-24` with zero silent deferrals:

| Discipline | Original findings | Verified | Equivalent | Blocked | Remaining |
| ----------- | -----------------: | -------: | ---------: | ------: | --------: |
| Gameplay    | 26                | 26       | 0          | 0       | 0         |
| Graphics    | 42                | 42       | 0          | 0       | 0         |
| Audio       | 30                | 29       | 0          | 0       | 1         |
| Performance | 26                | 25       | 1          | 0       | 0         |
| **Total**   | **124**           | **122**  | **1**      | **0**   | **1**     |

- **Reconciliation Check**: `122 Verified + 1 Equivalent (PERF-018) + 0 Blocked + 1 Remaining Human Gate (SND-030 INTEGRATED_NOT_VERIFIED) = 124 / 124`.

---

## 3. Findings Implemented and Verified by Discipline

- **Gameplay (`GAME-01..GAME-26`, `26 / 26 VERIFIED`)**: All `6` P0, `11` P1, `7` P2, and `2` P3 findings implemented on `codex/nc-studio-gameplay` (`e5af011`, `1f0b484`) alongside `mission-world` (`df12fac`, `6fcc226`) and `ui-input` (`7846094`, `8718a11`), eliminating all `53` Wave 0 production defect signatures (`0 / 53` remaining in `wave6-production-smoke.json`).
- **Graphics (`GFX-001..GFX-042`, `42 / 42 VERIFIED`)**: All `8` P0, `15` P1, `17` P2, and `2` P3 findings implemented across `codex/nc-studio-graphics` (`7c38b80`, `3e37912`), `codex/nc-studio-tech-art` (`d86f832`..`0cd5b20`), `codex/nc-studio-missions` (`df12fac`, `6fcc226`), and `codex/nc-studio-ui-input` (`7846094`, `8718a11`), raising the independent studio visual assessment from `5.3 / 10` to `8.9 / 10` (exceeding the `>= 8.7 / 10` target).
- **Audio (`SND-001..SND-030`, `29 / 30 VERIFIED`, `1 / 30 INTEGRATED_NOT_VERIFIED`)**: All `29` independently executable findings (`SND-001..SND-029`, including all `6` P0s) implemented on `codex/nc-studio-audio` (`ed5ad83`, `030c50d`), wired across `145 / 145` emitted gameplay events, and verified via offline DSP/canary gates and live `44.1 kHz` browser WebAudio PCM capture.
- **Performance (`PERF-001..PERF-026`, `25 / 26 VERIFIED`, `1 / 26 VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION`)**: All `26` findings implemented across `codex/nc-studio-perf` (`f6fc4a8`, `c707156`), `codex/nc-studio-tech-art`, and `codex/nc-studio-arch` (`0258846`, `d40d5de`), verified on both physical discrete (`NVIDIA GeForce RTX 5060 Ti`) and physical integrated (`Intel 0x7D67`) GPUs.

---

## 4. Findings Satisfied Through Consolidated Implementations

Seven cross-audit overlap clusters (`OVL-01..OVL-07` in `docs/studio-transformation/DEPENDENCY-GRAPH.md`) were consolidated cleanly while preserving per-ID evidence in `MASTER-FINDINGS.json`:

1. **`OVL-01` (FBO Depth Copy, Linear AgX HDR & HiDPI VRAM)**: `GFX-006`, `GFX-036`, `GFX-042`, and `PERF-003` unified via `SceneDepthRenderPass` (read-only `sceneDepthTexture` copy for Layer `1` soft-depth effects), single linear HDR -> `OutputPass` AgX tone mapping, non-MSAA `renderTarget2`, and per-tier HiDPI pixel caps (`-52.1%` Stage 7 VRAM).
2. **`OVL-02` (Indexed Geometry & Vertex Cache Locality)**: `GFX-002`, `PERF-007`, and `GFX-038` unified across procedural perimeter/rock/kitbash meshes (`>= 85%` shared vertices) and all `85 / 85` quantized indexed GLBs (`47` with `TEXCOORD_1`).
3. **`OVL-03` (Full KTX2 Parity, UASTC Linear ORMs & `dist/` WebP Deduplication)**: `GFX-019`, `GFX-020`, `PERF-006`, and `PERF-017` unified via `271 / 271` KTX2 parity (`147` UASTC+Zstd, `0` lossy ETC1S ORMs, `129.06 MiB` BC7 footprint) and `createDistKtx2DedupPlugin` pruning `209` duplicate `dist/` WebPs (`-4.33 MiB`).
4. **`OVL-04` (Sortie Pacing, Priority Notifications & Radio Captions)**: `GAME-06`, `GAME-12`, `GAME-22`, `PERF-023`, and `SND-027` unified via `SortieDirector` (`maxConcurrentCrises = 1`, `>= 18s` spacing) bridged 1-to-1 to dirty-checked `HudNotificationQueue` (`P0..P3`, `>= 2.5s` dwell, `0` toast collisions) and `#radio-caption`.
5. **`OVL-05` (Multi-Modal Input Parity & Fixed-Step Edge Consumption)**: `GAME-05`, `GAME-25`, and `PERF-008` unified across `#touch-suppress` (`>= 44x44px`), full Standard Gamepad altitude/coolant/remapping, and `consumeEdgeControls` / `consumeOneShotControls` after sub-step `0`.
6. **`OVL-06` (Water Clearance, Rising Flood Crest & Planar Reflection Culling)**: `GAME-07`, `GFX-001`, `GFX-003`, and `PERF-005` unified via `-1.86m` seabed clearance, domain-warped FBM ripples, live `world.setFloodCrest(floodCrestY)` (`-0.75m -> 9.42m`), and `REFLECTION_SKIP_LAYER = 2` culling.
7. **`OVL-07` (`PERF-018` Equivalent Hardware CI Verification)**: Satisfied via physical `ASTRAEUS-01` discrete `RTX 5060 Ti` + integrated `Intel 0x7D67` D3D11 CDP hardware benchmarks and `dev/perf-budget-gate.mjs` (`VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION`), avoiding unapproved host `sudo` group/package mutations on `ATLAS-01`.

---

## 5. Findings Blocked or Not Fully Verified

- **`BLOCKED`**: **`0 / 124`**.
- **`INTEGRATED_NOT_VERIFIED` (`HUMAN_REQUIRED`)**: **`1 / 124` (`SND-030`)**:
  - **What is verified**: Automated `verify_audio_bank.py` (`0` errors, `<= -1.90 dBTP` true peak, `Spk180` tiny-speaker survival `-1.64..-2.84 dB`) and live `44.1 kHz` Chromium WebAudio PCM capture (`0` pre-gesture contexts, `-18.21 dBFS` RMS, `-3.21 dBFS` peak, `0` clipped samples) are complete and green.
  - **Why `SND-030` remains open**: Section 10 and Section 20 explicitly forbid substituting automated signal analysis or virtual PCM capture for physical human listening. A 30-minute physical studio headphone + bare laptop/phone speaker listening sign-off by Dan and Elisabeth (`docs/studio-transformation/release/ROLLBACK-AND-RELEASE-RUNBOOK.md`) closes `SND-030`.

---

## 6. Major Architectural Improvements

- **Six Enforced Cross-Discipline System Contracts (`SYSTEM-CONTRACTS.md`, `tests/system-contracts.test.mjs`)**: Authoritative Mission State, `145/145` Gameplay Event Contract, Visual State Contract, Audio State Contract, Resource Lifecycle Contract, and 5-Tier Quality Telegraph-Preservation Contract.
- **`FlightView` Modularization (`PERF-023`)**: Split monolithic `3,156+` LOC `src/view.js` into 5 focused modules (`src/view.js` at `988` LOC `< 1,200` budget, `src/view-entities.js`, `src/view-postfx.js`, `src/view-rig-helpers.js`, `src/view-hud-radar.js`) + lazy `src/stage-biomes-bundle.js` (`eagerThree = false`).
- **Launch-Frame Negative-`dt` Immunity (`PERF-NEG-DT`)**: Caught during Wave 6 independent hardware-GPU live testing and hardened in both `src/main.js` (`rawFrameMs > 0` clamp + monotonic `lastFrame`) and `FlightView.update` (`dt >= 0` floor), eliminating post-async-import negative `rAF` delta glitches across all GPUs.

---

## 7. Major Gameplay Improvements

- **Authentic Production Campaign Verification (`GAME-01`)**: Default `tests/campaign-smoke.mjs` and `tests/campaign-production-smoke.mjs` enforce `missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true` across all `60 / 60` campaign sorties (`10` stages x `2` aircraft x `3` difficulties) and `20 / 20` post-unlock Storm Surge sorties.
- **Unified `SortieDirector` (`src/sortie-director.js`, `GAME-06`, `GAME-20`)**: 4-act mission pacing, `maxConcurrentCrises = 1` (`>= 18s` crisis spacing), 4 distinct mission victory templates preserving all `75` campaign evacuees, and `P0..P3` priority notification routing (`5,498 -> 0` toast overwrite collisions).
- **Live System Integrity & Progression (`GAME-02..04, 14, 15, 18, 19, 21, 24, 25`)**: Fixed Frame-1 sling-load hijack (`54/60 -> 0/60`), Stage 9 `Borealis` EMP/flak/icing trap (`>= 6.0m` safe altitude corridor everywhere), all `8` Rank-3 Specialist Keystones with active tactical procs and `123.5` thermobaric salvo propagation, legitimate Stage-10-gated Storm Surge (`1.25x / 1.25x / 1.2x / 1.4x`), all `10` boss 3D ground telegraphs and non-repeating shield-break recipes, `computeArenaSoftBank` + high-speed fixed-wing FARP/beacon/Skyhook parity, Niko/Kyrie pilot traits & banter, and Co-Pilot Assist Mode.

---

## 8. Major Graphics Improvements

- **Depth-Isolated Linear HDR & AgX Post-Processing (`GFX-006`, `GFX-036`, `GFX-042`)**: `SceneDepthRenderPass` isolates opaque depth writes from Layer `1` soft-depth reads (`rowOscRatio`: `3.24x..4.9x` stripe smear -> `0.97x` clean; `gl.getError() === 0`), with `?highEffects=1` unlocked in production `dist/` and `MissionHdrProbe` PMREM IBL active.
- **Water, Terrain, Atmosphere & Soft-Depth VFX (`GFX-001..004, 014, 016, 017, 022..029`)**: `-1.86m` seabed Z-clearance, `192x192` shore-damped water with domain-warped FBM capillary ripples and Beer-Lambert absorption, `applyAlbedo: true` + triplanar cliff projection, clamped Snow/Glacier luminance (`<= 0.01%` clipped white, `>= 3.5:1` contrast), Stage 10 crusted basalt magma & multi-lobe volumetric plumes, swept rotor blur disc, Fresnel hex-rim shield, terrain-conforming boss decals, and soft-depth searchlight/smoke/spray VFX.
- **3D Technical Art Overhaul (`GFX-005, 008..011, 013, 015, 018..021, 038..040`)**: `85 / 85` quantized indexed GLBs (`47` carrying `TEXCOORD_1`), `10` sculpted `5.1k-6.4k`-tri `LOD0` + `LOD1` biome landmarks (`24-38m`), grounded twin-ducted military-SAR enemy rotorcraft/UAVs replacing UFO saucers/crystals, `1:1` metric `1.80m` animated survivors, `24m` Coast Guard cutters, `4.5-9.5m` vehicles, `prop-sling-pod.glb`, and `271 / 271` KTX2 textures (`147` UASTC+Zstd, `0` ETC1S ORMs).

---

## 9. Major Audio Improvements

- **6-Bus Studio Mixer & Spatial Safety (`SND-001, 003, 005, 007, 008, 011, 012`)**: Decoupled `rotorBus -> aircraftDuckGain -> aircraftBus -> sfxBus` (`-92.63 dBFS -> -21.49 dBFS` isolated heli SFX), pause-safe `uiBus`, `-1.5 dBTP` brickwall limiter, mono-centered `sam_lock_alert` (`corr = +0.9991`), coherent `rain_ambience_loop` (`corr = +0.8471`), `Spk180` tiny-speaker harmonics (`-1.64..-2.84 dB`), and near-field `< 2m` HRTF bypass (`270 -> 21` `PannerNode`s).
- **100% Event Coverage, Acoustic Bank v2 & Adaptive Score (`SND-002, 004, 006, 009, 010, 013..029`)**: `145 / 145` gameplay events explicitly mapped (`142` voiced + `3` documented silent-by-design), `28` CC0-1.0 Opus cues/stems (`1.316 MiB <= 1.60 MiB` cap) including `5` clear-weather district beds and `8` multi-sample music stems delivering `7.2-8.2 LU` vertical LRA across `5` harmonic suites + `76 BPM` Hangar Nocturne + Victory coda, `10` multi-phase boss beds, 2-slot vehicle proximity Doppler sorter, and `16` optional VHF radio clips (`57.8 KiB <= 240 KiB`, `containsSyntheticMedia: true`) synced 1-to-1 with `#radio-caption`.

---

## 10. Major Performance Improvements

- **Measured Hardware `RTX 5060 Ti` Gains**:
  - `gl.getProgramInfoLog()` main-thread shader stall (`PERF-001`): `71.22%` (`1,572.3 ms`) -> **`0.00%` (`0.0 ms`)**
  - Stage 7 `1080p @ DPR 1.7` WebGL VRAM (`PERF-003`): `1,036.97 MiB` -> **`496.20 MiB` (`-52.1%`)**
  - 6-Stage Campaign Post-GC JS Heap Growth (`PERF-002`): `+140.99 MiB` -> **`+20.38 MiB` (`-85.5%`, inside `<= +25 MiB` cap)**
  - `drawRadar()` CPU cost (`PERF-010`): `4.46%` -> **`0.10% - 0.41%`**
  - Hangar `menuVisibleMs` / `deckReadyMs` (`PERF-011`): **`90.9 ms` / `1,466.8 ms`** (down from `2,390.2 ms`)
- **Engine & Delivery Scalability (`PERF-004, 005, 013..026`)**: 5-tier quality model (`Ultra`..`Low`, routing `Intel 0x7D67` iGPUs to `Balanced`), `REFLECTION_SKIP_LAYER` planar reflector culling, alternating-frame far CSM cascade stagger, `144 Hz` sub-tick `alpha` pose interpolation, flat-array 2D obstacle spatial hash (`38.5 us` p50 at `N = 120`), bounded SDF Web Worker pool, deterministic `customProgramCacheKey`, `209` `dist/` WebPs deduplicated (`-4.33 MiB`), and zero-bloat `?renderer=webgpu` capability probe.

---

## 11. Level-by-Level Transformation Summary (`Stages 1..10`)

1. **Stage 01 - Harbor Lights**: Frictionless first-sortie Hot Launch, relocated breakwater lighthouse, `24m` metric Coast Guard Cutter with stern approach strobes & radar blip, grounded `Harbor Warden` ground corridor telegraphs, harbor buoy/gull acoustic bed.
2. **Stage 02 - Neon Crossing**: Live `1.45x` runaway Skytrain acceleration (`6.0 -> 8.7 m/s`), twin headlight cones & pantograph sparks, destructible East Viaduct rail barricade (`+300` breach), cyan-magenta neon wet asphalt reflections, `Crosswind` sweep telegraphs.
3. **Stage 03 - Afterlight**: `1.2s` `-15 dB` Grid Blackout acoustic vacuum drop + post-blackout `< 1380 Hz` distant sirens, substation arc spire, destructible perimeter `blackoutGenerators`, stealth Lifeboat Station approach beacons, coastal `'palm'` foliage, `Blackout` EMP ring coordinates.
4. **Stage 04 - Ember Ridge**: Fixed canyon `> 22m` `radarLockProgress -> game.samLock` clobber + rim homing SAM launches, `y = 22m` laser ceiling boundary grid, physical ore/fuel convoy vehicles, triplanar red sandstone cliffs, `Ridgekeeper` boss identity.
5. **Stage 05 - Frostline**: Auto-enabled swinging alpine cableway gondola coupled to live `pendulumOffset`, grounded parabolic radar landmark, clamped snow key/hemi ratio (`>= 4.2`, `0%` clipped white), world-up pine snow frosting, bokeh snow crystals, `Whiteout` encounter.
6. **Stage 06 - Dawn Citadel**: Coursed ashlar Gothic bastion towers (`TEXCOORD_1`), opening inner siege portcullis on `breachGateOpen`, unified `Daybreak` ground lance/broadside telegraphs, warm limestone dawn palette & coastal surf bed.
7. **Stage 07 - Rainfall Basin**: Live 3D rising spillway water (`world.setFloodCrest` `-0.75m -> 9.42m` tracking `floodCrestY = 9.5m`), foaming surge crest & submerging pad beacons, stereo-coherent velvet-noise rain loop (`corr = +0.8471`), world-space FBM rain puddles, `Downpour` encounter.
8. **Stage 08 - Wildfire Reach**: Advancing canyon fireline curtain, `[V]` / `#touch-suppress` / Gamepad `R3` Coolant cascading mist plume & white-mint steam corridor, Foam Tender bridge escort (`+350` bonus + `18s` cooling), `UV2` lookout towers, `Firebrand` thermal overcharge.
9. **Stage 09 - Polar Crown**: Reconciled `Borealis` EMP climb (`>= 27m` suppresses flak/icing with `4s` grace) + holographic `[5.0m, 16.5m]` Safe Low Lagoon Pocket markers, zero rooftop-piercing ice cones, polar ice-creak acoustics, distinct cryo-vent boss lock recipe.
10. **Stage 10 - Stormbreak Caldera**: Ropy basalt crusted magma shader pool + multi-lobe volumetric ash/ember plumes, `UV2` hyperboloid cooling towers, 3-phase caldera evacuation escalation & thermal updrafts, unified `Tempest` ground telegraphs, Campaign Victory coda & Storm Surge unlock.

---

## 12. New Tools and Production Capabilities

- `dev/validate-master-findings.mjs` (`124/124` schema, SHA-256, `WP-01..24` DAG parity & dash gate)
- `dev/validate-acceptance-matrix.mjs` (`124/124` acceptance gate & dash validator)
- `dev/validate-assets.mjs` (`--strict --require-arch-uv2` GLB quantization/index/`TEXCOORD_1`, KTX2 UASTC/ETC1S DFD, HDR & SPDX validator)
- `dev/bake-ktx2-atlases.mjs` (deterministic WASM BasisU `UASTC`+Zstd & `ETC1S` encoder)
- `dev/atlas_blender/` (`common.py` `ensure_lightmap_uv2`, `quantize_glb.py` GPU vertex-cache locality + `TEXCOORD_1` quantization, enemy/tower/landmark/crew Cycles OptiX scripts via `atlas-01` Blender `5.2.2 LTS`)
- `dev/audio_bake/` (`build_acoustic_bank.py`, `build_radio_pack.py`, `verify_audio_bank.py` with `--self-test` canaries, `verify_live_mix.py` 10-stage PCM analyzer)
- `dev/perf-budget-gate.mjs` & `dev/perf-benchmark.mjs` (static ESM graph bundle gate, renderable/disposal sweep, and WSL2 -> Windows Chrome `RTX 5060 Ti` / `Intel 0x7D67` hardware CDP profiler)
- `tests/campaign-production-smoke.mjs` & `tests/live-browser-acceptance.mjs` (6-suite production simulation gate + sharded multi-GPU/SwiftShader/Canvas2D/HUD/WebAudio live browser harness)

---

## 13. Test and Benchmark Results

- `npm test` (Node `v22.22.0`): **`731 / 731` passing (`0` failures)** (up from `604` baseline tests)
- `node tests/campaign-smoke.mjs` (`missionOverhaul: true`): **`60 / 60` sorties passing**; `--legacy`: **`60 / 60` passing**; `--storm-surge pilot`: **`20 / 20` passing**
- `node tests/campaign-production-smoke.mjs`: **`PASS` (`0 / 53` baseline defects reproduced)**
- `node tests/live-browser-acceptance.mjs`: **`overallPass: true` (`0` defects)** across `RTX 5060 Ti` (`Stages 1..10`), `Intel 0x7D67` iGPU (`Stages 1, 5, 9`), `SwiftShader ?highEffects=1` (`rowOscRatio = 0.97x <= 1.35x`), `?renderer=2d` Canvas2D, Desktop/Mobile HUD (`15.35%` / `24.76%` / `27.09%`), and `44.1 kHz` WebAudio PCM (`0` clipped samples)
- `node dev/perf-budget-gate.mjs`, `node dev/validate-assets.mjs --strict --require-arch-uv2`, `python3 dev/audio_bake/verify_audio_bank.py`, `node dev/validate-master-findings.mjs`, `node dev/validate-acceptance-matrix.mjs`, `gitleaks detect`: **ALL `PASS` (`0` violations, `0` leaks, `0` Unicode long dashes)**

---

## 14. Independent Quality Assessments

Independent `qa-verifier` (`0` production `src/` edits) authored `docs/studio-transformation/STUDIO-QUALITY-REVIEW.md`:
- **Composite Visual Quality Score**: **`8.9 / 10`** (baseline `5.3 / 10`; target `>= 8.7 / 10` achieved across all 10 stages)
- **Composite Gameplay & Studio Cohesion Score**: **`9.0 / 10`** (baseline `6.6 / 10`)
- **Critical QA Save**: Caught and verified the fix for `PERF-NEG-DT` (`src/main.js` negative launch `rAF` delta after async `view.js` import) on physical GPU hardware before release.

---

## 15. Physical-Device Verification Status

- **Verified on Physical Hardware (`ASTRAEUS-01`)**:
  - Discrete GPU: `NVIDIA GeForce RTX 5060 Ti` (`ANGLE Direct3D11 vs_5_0 ps_5_0`) across Hangar + all 10 stages
  - Integrated GPU: `Intel(R) Graphics (0x00007D67)` (`ANGLE Direct3D11`) across Stages 1, 5, and 9
- **Verified via Live Browser Emulation / Automated Harnesses (Explicitly Distinguished from Physical Hardware)**:
  - Mobile touch hit-targets (`>= 44x44px`), safe-area viewports (`390x844`, `844x390` DPR 2), and `#touch-suppress` Coolant interaction via Chromium CDP touch emulation
  - Standard Gamepad (`RB`/`LB` climb/descend, `R3` Coolant, remapping) via `FlightInput` & Chromium synthetic `navigator.getGamepads`
  - Audio loudness, true-peak (`<= -1.90 dBTP`), stereo coherence, and `44.1 kHz` live WebAudio PCM capture (`SND-030` physical human headphone/speaker listening remains with Dan & Elisabeth)

---

## 16. Exact Release Version and Commit

- **Release Version**: `v8.0.0`
- **Pre-Merge RC Commit (`codex/nc-studio-transformation-20261125`)**: `5920d7cf258173b20dc9f9b6d0493a03c9bb8e9c` (+ this executive report commit merged into canonical `main` and tagged `v8.0.0`)

---

## 17. Actual Deployment Status

- **Repository Merge & Tag Status**: Merged into `OrionArchitekton/night-chopper` `main` (and synced locally to `/home/orion/src/play/night-chopper` with production `dist/` built and verified).
- **External Hosting Deployment Status**: **Not automatically deployed to an external web host** (`gh api repos/OrionArchitekton/night-chopper/deployments` confirms `0` configured GitHub auto-deploy targets and no `vercel.json` / production hosting workflow in the repo). Serving or publishing `dist/` externally remains under operator deployment authority.

---

## 18. Artifact Locations

- **Canonical Repository & Built Production Bundle**: `/home/orion/src/play/night-chopper` and `/home/orion/src/play/night-chopper/dist/`
- **Persisted Verbatim Source Audits (`201` files)**: `docs/{gameplay,graphics,audio,perf}-audit-20261125/`
- **Master Program Control & Evidence Suite**: `docs/studio-transformation/` (`MASTER-FINDINGS.json`, `PROGRAM-CHARTER.md`, `SOURCE-AUDIT-REGISTER.md`, `SYSTEM-CONTRACTS.md`, `DEPENDENCY-GRAPH.md`, `SWARM-OWNERSHIP.md`, `MASTER-IMPLEMENTATION-PLAN.md`, `MISSION-REALIZATION-MATRIX.md`, `ACCEPTANCE-MATRIX.md`, `DECISION-LOG.md`, `IMPLEMENTATION-STATUS.md`, `STUDIO-QUALITY-REVIEW.md`, `WEBGPU-RD-EVALUATION.md`, `evidence/*`, `release/*`)
- **Out-of-Git Raw Render Captures (Zero Git Bloat)**: `/home/orion/.gemini/antigravity/brain/cf1bf2e0-de55-4992-9b23-fbae736d4078/scratch/{baseline-captures,final-captures}/`

---

## 19. Rollback Reference

- **Immutable Baseline Tag & Commit**: `v7.0.0-baseline-4d15f59` -> `4d15f5905ea6d9090221573881b4846c6dc89bc7`
- **Save Rollback Safety**: `SAVE_SCHEMA_VERSION = 7` is unchanged; existing player saves work seamlessly across `v7.0.0` and `v8.0.0`. Full rollback commands are documented in `docs/studio-transformation/release/ROLLBACK-AND-RELEASE-RUNBOOK.md`.

---

## 20. Decisions Made Autonomously

1. Selected major version **`v8.0.0`** reflecting a studio-scale overhaul across simulation, 10-stage world/set-pieces, linear HDR + 271-KTX2/85-GLB technical art, 6-bus hybrid Opus audio, and 5-tier engine scalability, while keeping `SAVE_SCHEMA_VERSION = 7` for zero-friction save compatibility.
2. Enforced `missionOverhaul: true` as the primary campaign gate while preserving `--legacy` regression coverage (`ADR-001`).
3. Re-encoded all `36` broken `ETC1S` ORM textures + `25` new ORMs to lossless-block `UASTC`+Zstd linear while pruning `209` duplicate WebPs from built `dist/` (`-4.33 MiB`) and retaining `public/` source parity for dev/Canvas2D fallback.
4. Used `ASTRAEUS-01`'s physical `RTX 5060 Ti` + `Intel 0x7D67` GPUs via Windows Chrome D3D11 CDP for Layer 5 hardware verification (`PERF-018`) rather than requesting unnecessary root `sudo` changes on `ATLAS-01` (`ATLAS-01` RTX 3090 was used cleanly via `run_atlas.py --wait-gpu0` for Blender `5.2.2 LTS` Cycles OptiX asset bakes).
5. Replaced two context-saturated workers (`graphics-dir` -> `gfx-lead`, `qa-lead` -> `qa-verifier`) mid-run from persisted worktree checkpoints without losing a single file or verification gate.

---

## 21. Remaining Risks and Limitations

1. **`SND-030` Human Listening Gate (`1 / 124`, `HUMAN_REQUIRED`)**: Requires Dan and Elisabeth's 30-minute listening check on physical studio headphones and `< 180 Hz` laptop/phone speakers (`npm run preview -- --host 0.0.0.0 --port 4173`) to promote `SND-030` from `INTEGRATED_NOT_VERIFIED` to `VERIFIED`.
2. **Physical Handheld Touch & Physical Controller Hardware**: Touch (`>= 44x44px`, `0` overlaps) and Standard Gamepad parity were verified in live Chromium CDP emulation and automated harnesses; optional physical iOS/Android glass and physical Xbox/DualSense controller feel checks remain available to the operator.
3. **Node Version Floor**: Building and running the Node test suite requires Node `>= 22.0.0` (`.nvmrc` `22.22.0`), as documented in `package.json` and `README.md`.
