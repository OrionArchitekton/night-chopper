# Night Chopper: Afterlight 3D - Executive Release Report (v7.0.0)

## 1. Executive Summary

Night Chopper: Afterlight 3D has completed its full multi-wave autonomous transformation from baseline revision `7888eb61a77068c2a54c932ab8377a852d2f757c` (PR `#32`, v6.x) to integrated Version `7.0.0` (`PR #33` through `PR #48`). Across 15 work packages (`WP-00` through `WP-14`), the game evolved from single-stop beacon collection with a 20.76-second cold startup stall, periodic ground tiling, synthetic-only audio, Stage 8 upgrade exhaustion, and uniform mission loops into a fast-booting, visually grounded 3D Tactical Search-and-Rescue (SAR) arcade combat game.

Cold Hangar interactivity on Windows Chrome with an NVIDIA GeForce RTX 5060 Ti dropped from `20,760.6 ms` to **`222 ms`** (`#menu` visible at **`91.7 ms`**), initial gzipped boot JS dropped by **76.4%** (`626,268 B -> 147,650 B`), live Stage 1 performance rose from `59.71 FPS` (`573` main draw calls) to **`138.97 FPS`** (`200 p50` main calls), and all 10 campaign stages run at **`124.42 FPS - 218.08 FPS`** with **`0` JS exceptions**, **`0` console errors**, **`0` shader/deprecation warnings**, **`5/5` WebGL context-loss recoveries**, **`138` compressed KTX2 textures**, **`15` offline-baked Opus `.ogg` cues**, **`604/604` passing unit tests on both Node `v22.22.0` and `v24.22.1`**, and **`60/60` full-campaign smoke completions**.

---

## 2. Baseline (`7888eb6` / PR `#32`) vs Final Integrated State (`v7.0.0`)

| Dimension | Phase 0 Baseline (`7888eb6` / PR `#32`) | Final Release (`v7.0.0` / `PR #48`) |
| --- | --- | --- |
| **Release Version & Save Schema** | `v6.x` (capped at Stage 8 upgrades) | `V7.0.0` (`SAVE_SCHEMA_VERSION = 7`, lossless `v3/v4/v6 -> v7` migration) |
| **Core Rescue Loop** | Instant single-stop pickups, optional offloads | Default Tactical SAR: `4-6` cabin/skyhook seats, grouped crisis shelters (`75` total), sequential boarding (`0.6s`/person), all-10 Wingmate Relay (`[G]`) |
| **Flight & Input Ergonomics** | Manual `R`/`F` altitude management, inert scroll wheel | Smart Collective Altitude Assist (`src/smart-flight.js`, Settings toggle), mouse-wheel trim, ground effect cushion, soft boundary pressure |
| **Missions & Bosses** | Repetitive loop in late stages; 3 bosses lacked signature mechanics | 10 signature set-piece missions + all 10 telegraphed interactive boss fights + `1.35s` crash spirals + `42ms` hitstop |
| **Environment & Lighting** | Unskirted foundations, `512px` ground repeat, mixed luminance | Plinths + multiply contact AO (`G-01`), continuous terrain (`G-02`), 3-tier luminance + Fresnel rims (`G-03`), hex-tiling (`G-04`), surf/wakes/sway (`G-05`), `HDRLoader`, single-exit sky shader |
| **Audio Engine** | 100% Web Audio oscillators, single volume mute | `15` CC0/1st-party Opus `.ogg` samples (`412,144 B`, peak `-2.17 dBFS`) + procedural layers, 4-bus mixer (`Master/Music/SFX/Ambience`), sidechain ducking, zero pre-gesture network/context calls |
| **Progression & Replay** | 4 tracks x `max: 2` (`8` ranks) | 4 tracks x `max: 3` (`12` ranks) + 8 swappable Specialist Keystones (`2` per track) + **Storm Surge** elite mode (`+35%` score) |
| **Initial JS Payload (Gzip)** | `626,268 B` (`626.27 kB`) monolithic bundle | `147,650 B` (`147.65 kB`: `index` `135.78 kB` + `game-shared` `11.87 kB`; `view`, `world-scenery`, `vendor-three` lazy-loaded) |
| **Cold Hangar (`1280x720`)** | `#menu` visible at `20,760.6 ms`, `#launch` below `720px` fold | `#menu` visible at **`91.7 ms`**, interactive click at **`222 ms`**, `#launch` bottom `274.1px <= 720px` |
| **Stage 1 Perf (RTX 5060 Ti High)** | `59.71 FPS` quiet / `48.36 FPS` combat, `573` main calls, `733k` tris | **`138.97 FPS`**, `200 p50` main calls, `279,798 p50` tris |
| **Test Parity (Node 22 / 24)** | `494/494` Node 22; `492/494` Node 24 (`2` SHA-256 hash failures) | **`604/604` Node `v22.22.0`** AND **`604/604` Node `v24.22.1`** + **`60/60`** `campaign-smoke.mjs` |

---

## 3. Completed Work Packages (`WP-00..WP-14`) & Merged PRs (`#33..#48`)

| Wave | WP | Scope | Branch & PR | Merge SHA |
| --- | --- | --- | --- | --- |
| Wave 0 | `WP-00` | Verbatim audit persistence, orchestration ledgers, Phase 0 RTX 5060 Ti baseline | `codex/nc-wp00-persistence-baseline` (`#33`) | `5ad03a52` |
| Wave 1 | `WP-01` | Replace SHA-256 geometry hashes with geometric/navigability invariants (Node 22/24) | `codex/nc-wp01-geometry-invariants` (`#34`) | `e0faad60` |
| Wave 1 | `WP-02` | Declarative `MISSION_REGISTRY`, `gameplay-state.js` SAR contracts, `perf-budget.js` | `codex/nc-wp02-contracts-registry` (`#35`) | `ddb60a52` |
| Wave 2 | `WP-07` | Offline 15-cue Opus acoustic bank, lazy `AudioSampleBank`, 4-bus sidechain mixer | `codex/nc-wp07-hybrid-audio` (`#36`) | `e3b397d3` |
| Wave 2 | `WP-05` | Interactive all-10 boss signatures, `1.35s` enemy crash spirals, `42ms` hitstop | `codex/nc-wp05-bosses-crashes` (`#37`) | `caa85f27` |
| Wave 2 | `WP-04` | Smart Collective Altitude Assist, mouse-wheel trim, ground effect & soft bank | `codex/nc-wp04-smart-flight` (`#38`) | `e5ef7607` |
| Wave 2 | `WP-06` | `G-01` plinths/AO, `G-02` terrain/horizons, `G-04` hex-tiling, `G-05` surf/wakes/sway | `codex/nc-wp06-diorama-env` (`#39`) | `52d590a3` |
| Wave 2 | `WP-03` | Tactical SAR `4-6` seat cabin, Skyhook & 10-stage Wingmate Relay, grouped 75 evacuees, subsystem links (`Gate G2`) | `codex/nc-wp03-sar-gameplay` (`#40`) | `772c333c` |
| Wave 3 | `WP-08` | 3-tier Diorama lighting (`G-03`), Fresnel rims, SAR crew/cabin visuals, blackout sync | `codex/nc-wp08-diorama-lighting` (`#41`) | `5e30a78d` |
| Wave 3 | `WP-09` | Stage 3 Afterlight Grid Blackout slice, 4-cluster HUD, 4-zone touch, bus sliders | `codex/nc-wp09-afterlight-slice-hud` (`#42`) | `9ca129a8` |
| Wave 3 | `G3 Fix` | Single-exit `missionSkyRadiance`, `HDRLoader`, mobile/desktop HUD fixes, `30Hz` guard, `1200ms` boot defer (`Gate G3`) | `codex/nc-g3-qa` (`#43`) | `3f03fa0f` |
| Wave 4 | `WP-10` | Stage 1 Hot Launch, Stage 2 Runaway Express, Stage 4 Canyon SAMs, Stage 5 Gondola | `codex/nc-wp10-missions-early` (`#44`) | `1bd35cb7` |
| Wave 4 | `WP-11` | Stages 6-10 set-pieces (Citadel, Spillway Surge, Tender Escort, Icebreaker/EMP, 3-Phase Finale) | `codex/nc-wp11-missions-late` (`#45`) | `38f3a76a` |
| Wave 4 | `WP-12` | Version `7.0.0`, Rank-3 Specialist Keystones, `v3/v4/v6 -> v7` save migration, Storm Surge mode (`Gate G4`) | `codex/nc-wp12-progression-modes` (`#46`) | `9fcca4f6` |
| Wave 5 | `WP-13` | Vite bundle splitting, shader warm-up, `138` KTX2 Basis textures, static draw-call batching (`Gate G5`) | `codex/nc-wp13-perf-ktx2-split` (`#47`) | `b52fac64` |
| Wave 6 | `WP-14` | Grouped-shelter 10-stage browser fix, `5x` WebGL recovery listener rebind, guarded `compile()` shader warm-up, `?renderer=2d`, mobile portrait HUD clearance, `60/60` smoke, RTX 5060 Ti E2E QA, docs & release merge | `codex/nc-wp14-qa-release` (`#48`) | Merge PR `#48` |

---

## 4. Gameplay & Flight-Feel Changes

1. **Default Tactical SAR Extraction**: Both Helicopter and Airplane operate under real cabin/Skyhook seat caps (`4` seats base, `5` at Armor Rank 2, `6` with the `Evac Bulkhead` keystone). Rescue shelters (`MISSION_REGISTRY` + `mission.shelterGroups`) group `[3,4,5,6,7,8,9,10,11,12]` into `3-7` shelters per mission, preserving all **75 campaign survivors** (`[3,4,5,6,7,8,9,10,11,12]`) with `0.6s` sequential boarding (`Pilot`/`Ace`) and safe partial boarding so full cabins leave remaining survivors protected at the LZ until return or **Wingmate Rescue Relay** (`[G]`).
2. **Aircraft Differentiation**: Helicopter delivers hover precision, ground-effect cushion near pads/water, winch pickup zones, and FARP/Cutter/Base offload; Airplane maintains continuous banked forward airspeed (`±31.5°` gun arc), Skyhook trailing passes, low-pass FARP/Base drops, mid-air Wingmate Relay (`[G]`), and `[V]` coolant/retardant supply canister drops.
3. **Interactive Subsystem Destruction (`DEC-04`)**: Destroying `radar` domes suppresses SAM locks for 45s and unlocks radar-guarded LZs; destroying `capacitor` banks clears Stage 3/9 grid lockouts or cuts boss shield pylons by `35%`; destroying `flak` batteries clears `> 24m` ceiling locks; destroying rail/road barricades unblocks rescue vehicles.
4. **Smart Collective Altitude Assist & Input**: `computeSmartAltitudeCommand()` (`src/smart-flight.js`) assists altitude transitions cleanly around pickup rings, moving vehicles, and terrain while yielding immediately to manual `R` / `F`, mouse-wheel trim (`wheelTrimOffset`), or touch `▲ UP` / `▼ DOWN` inputs.

---

## 5. Mission-by-Mission Redesign (`Stages 1-10` & All-10 Bosses)

| Stage | Mission | Evacuees (Shelters) | Signature Set-Piece & Dynamic Systems | Signature Boss Mechanics |
| --- | --- | ---: | --- | --- |
| 1 | Harbor Lights | `3` (`3`) | Hot Launch 3-step flight onboarding (<2s play), Radar Jammer (`radar`), Coast Guard Cutter offload | **Harbor Warden**: Sweep searchlight corridor & burst strafes |
| 2 | Neon Crossing | `4` (`4`) | Runaway Express train blocked by rail barricade until demolished, crossing air corridors | **Crosswind**: Directional wind gusts + cross-canal strafe lanes |
| 3 | Afterlight | `5` (`5`) | **Vertical Slice (`afterlight-slice.js`)**: Power On -> `Grid Blackout` (`uGridBlackout -> 0.9933`) -> Capacitor restore or Lifeboat Station forward extraction | **Blackout**: Blackout shock rings (`blackout-ring.js`), stealth corridor counterplay |
| 4 | Ember Ridge | `6` (`5`) | Consolidated `ember-basin.js`, Canyon Radar SAM >22m ceiling lock (cleared via radar destruction), industrial convoy | **Ridgekeeper**: Ridge cover strafing & hardpoint shields |
| 5 | Frostline | `7` (`6`) | Swinging alpine cableway Gondola (`frostline-cable.js`), north-south train, directional whiteout fronts | **Whiteout**: Blinding gust corridors & sensor lock pulses |
| 6 | Dawn Citadel | `8` (`6`) | Outer seawall radar & citadel perimeter breach, stepped roof rescues, multi-wing interceptors | **Daybreak**: Solar flare sweep telegraph & shield escort screen |
| 7 | Rainfall Basin | `9` (`6`) | Spillway flood-gate Surge countdown & sluice bypass, open-water boat loop, lightning storm cells | **Downpour**: Storm-cell corridor saturation & pylon hardpoints |
| 8 | Wildfire Reach | `10` (`6`) | Advancing fireline hazard, `[V]` retardant drops, Wildfire Tender escort (`wildfire-tender-crossing.js`) | **Firebrand**: Thermal ring ignition & flank-exposed shield arcs |
| 9 | Polar Crown | `11` (`6`) | Glacial cut icebreaker rail convoy (`nc32-glacier-cut.js`), EMP blackout rings (differentiated from Stage 5 blizzard gusts) | **Borealis**: Periodic EMP dome pulses disabling passive locks unless countered |
| 10 | Stormbreak Caldera | `12` (`7`) | 3-phase volcanic caldera finale (`stormbreak-works.js`), magma/ash hazard escalation, mass extraction | **Tempest**: Multi-phase caldera assault, hardpoint break `42ms` hitstop, final victory screen |

Every downed enemy enters a `1.35s` spinning, smoking crash trajectory (`src/enemy-crash.js`), and breaking boss hardpoints triggers a `42ms` tactile hitstop (`reduceMotion` respected).

---

## 6. Graphics, Terrain & Tactical Diorama Lighting

- **Plinths & Contact AO (`G-01`)**: `src/foundation-plinths.js` grounds buildings and landmarks on instanced beveled concrete plinths with multiply-blended contact-AO skirts, eliminating floating silhouettes.
- **Continuous Terrain & Horizons (`G-02`)**: `src/terrain-mesh.js`, `src/horizon-landscape.js`, `src/horizon-perimeter.js`, and consolidated `src/ember-basin.js` remove bowl seams while keeping every base/shelter within `src/geometry-invariants.js` clearance bounds.
- **3-Tier Tactical Diorama Lighting (`G-03`)**: `src/tactical-diorama-lighting.js`, `src/mission-lighting.js` (`HDRLoader`), and `src/mission-sky.js` (single-exit `missionSkyRadiance`) separate cool `0.06-0.42` backdrops from `0.35-0.65` rescue zones and Fresnel-rimmed player/survivor silhouettes (`>= 3.5:1` contrast) plus smooth Stage 3 `uGridBlackout` dimming.
- **Hex-Tiling, Water & Foliage (`G-04`, `G-05`)**: `src/environment-surfaces.js` and `src/terrain-transitions.js` eliminate visible `512px` ground repeating patterns; `src/district-water.js` adds animated surf foam, Beer-Lambert depth absorption, and boat wakes; `src/foliage-cards.js` adds shader wind sway.

---

## 7. Hybrid Acoustic + Procedural 4-Bus Audio Architecture

- **Offline CC0/1st-Party Sample Bank (`dev/audio_bake/build_acoustic_bank.py`)**: Generates `15` seamless `.ogg` Opus audio assets (`public/audio/*.ogg`, **`412,144` bytes** total vs `1.6 MiB` budget; `ffmpeg astats` max peak **`-2.1736 dBFS < -0.8 dBFS`** ceiling, zero clipping) with SHA-256 inventory (`public/audio/manifest.json`) and provenance (`public/licenses/AUDIO-PROVENANCE.md`).
- **Post-Gesture Lazy Loading & 4-Bus Mixer (`src/audio-samples.js`, `src/audio.js`)**: Verified **`0`** `.ogg` fetches and **`0`** `AudioContext` instances prior to first launch gesture. Once unlocked, `15/15` `.ogg` cues decode asynchronously into independent `Master`, `Music`, `SFX`, and `Ambience` buses with `-3 dB / -5 dB` warning sidechain ducking and midrange `500 Hz - 2.2 kHz` pocket clarity. Live `AnalyserNode` telemetry verified active `0.16749` RMS -> `0.0` muted -> `0.089548` unmuted -> `0.0` paused.

---

## 8. 4-Cluster HUD, Mobile 4-Zone Touch & Accessibility

- **Decluttered 4-Cluster Desktop HUD (`index.html`, `src/flight-hud.css`)**: Consolidates status into top-left telemetry, calm `#rescue-strip`, right-side alert stack (`.flight-alerts`), and bottom hull/weapons/minimap modules. Includes `12` distinct `.cb-shape` colorblind geometric icons and Stage 3 Blackout radar visual feedback.
- **Compact Hangar Above Fold**: `1280x720` Hangar (`hangar.png`) keeps `#launch` above fold (`bottom: 274.1px <= 720px` default, `112.1px` with Specialist Keystones open; `viewportOverflowY: false`).
- **4-Zone Mobile Ergonomics (`src/mobile-polish.css`, `src/flight-hud.css`)**: Tested at `390x844` portrait (`mobile-portrait.png`) and `844x390` landscape (`mobile-landscape.png`) with `data-touch-zones="4"`, all touch buttons `>= 44x44px` (`allButtonsMeet44px: true`), `noRightClip: true`, `hudTouchOverlaps: []`, `toastOverlapsRescueStrip: false`, `pointerOverlapsTouchButtons: false`, and `horizontalOverflow: false`.

---

## 9. Performance & Bundle Before/After Comparison (RTX 5060 Ti, `1280x720` High)

| Metric / Stage | Baseline (`7888eb6`) | Final (`v7.0.0`) | Delta |
| --- | --- | --- | --- |
| Initial Boot JS (Raw / Gzip) | `1,893,051 B` / `626,268 B` | **`448,419 B` / `147,650 B`** | **`-76.4%` gzipped (`<= 350 kB` target)** |
| Cold `#menu` Visible / First Interactive Click | `20,760.6 ms` / ~20.8s | **`91.7 ms` / `222 ms`** | **~99% faster Hangar readiness** |
| Compressed GPU Textures | None (CPU `.webp` RGBA8) | **`138` `.ktx2` (`UASTC`/`ETC1S`) + Basis WASM** | `765` HTTP 200 KTX2 loads, `0` failures |
| Stage 1 Harbor Lights (FPS / Calls / GPU P50) | `59.71 FPS` / `573` / `2.71 ms` | **`138.97 FPS` / `200` / `7.02 ms`** | `+132.7% FPS`, `-65.1%` draw calls (`279k` vs `733k` tris) |
| Stage 2 Neon Crossing | *(baseline unprofiled)* | **`167.91 FPS` / `172` / `4.59 ms`** | `0` exceptions |
| Stage 3 Afterlight (`Power On` / `Blackout`) | `239` main calls (static) | **`175.02 FPS` / `218.08 FPS`** (`107` / `90` calls) | `uGridBlackout = 0.9933`, `0` warnings |
| Stage 4 Ember Ridge | `197` main calls (static) | **`207.87 FPS` / `107` / `4.08 ms`** | Consolidated `ember-basin.js` |
| Stage 5 Frostline | `605` main calls (static) | **`159.50 FPS` / `127` / `4.95 ms`** | `-79.0%` main draw calls |
| Stage 6 Dawn Citadel | *(baseline unprofiled)* | **`172.01 FPS` / `124` / `5.39 ms`** | `0` exceptions |
| Stage 7 Rainfall Basin | `660` main calls (static) | **`140.05 FPS` / `128` / `6.33 ms`** | `-80.6%` main draw calls |
| Stage 8 Wildfire Reach | `222` main calls (static) | **`163.15 FPS` / `118` / `5.32 ms`** | `-46.8%` main draw calls |
| Stage 9 Polar Crown | *(baseline unprofiled)* | **`124.42 FPS` / `120` / `7.13 ms`** | `0` exceptions |
| Stage 10 Stormbreak Caldera | `227` main calls (static) | **`159.76 FPS` / `148` / `5.46 ms`** | `-34.8%` main draw calls |

---

## 10. Architecture, Deterministic Invariants & Automated Verification

- **Modular Mission & Rendering Boundaries**: `src/missions/{registry.js,afterlight-slice.js,missions-early.js,missions-late.js}`, `src/gameplay-state.js`, `src/progression-tree.js`, `src/smart-flight.js`, `src/ktx2-loader.js`, and lazy `src/view.js` maintain zero external runtime dependencies beyond `three` and zero network calls during Node test execution.
- **Deterministic Geometry Invariants (`src/geometry-invariants.js`)**: Enforce finite vertices, outward normals, pad height locks, base/LZ clearance (`>= 10.4m` / `>= 12.4m`), and triangle bounds without fragile floating-point SHA-256 locks.
- **Verified Automated Test Coverage**:
  - `node --test tests/*.test.mjs` (`115` files) on **Node `v22.22.0`**: **`604 / 604` pass (`0` fail)**.
  - `/home/orion/.nvm/versions/node/v24.22.1/bin/node --test tests/*.test.mjs` on **Node `v24.22.1`**: **`604 / 604` pass (`0` fail)**.
  - `node tests/campaign-smoke.mjs`: **`60 / 60` runs pass (`allOk: true`)** across `rookie`, `pilot`, `ace` x `helicopter`, `airplane` x all `10` stages (`75` rescues per campaign).
  - Live WebGL context-loss recovery (`5x` `WEBGL_lose_context -> restoreContext()` during active Stage 1 flight via `rebindGraphicsRestored` + supported-extension guard): **`5/5` clean recoveries, `glError: 0`, `0` warnings**.
  - Canvas2D compatibility fallback verified under BOTH **`?renderer=2d`** on GPU Chrome and **`--disable-webgl --disable-3d-apis`** (`timerAdvanced: true`, `0` errors).

---

## 11. Progression Redesign & Lossless Save Compatibility (`SAVE_SCHEMA_VERSION = 7`)

- Expands `UPGRADES` from `max: 2` (`8` ranks) to **`max: 3`** (`12` ranks), preventing mid-campaign Stage 8 reward stalls.
- Adds 8 swappable **Rank-3 Specialist Keystones** in `src/progression-tree.js` (`reactive_shield` / `rescue_bulkhead`, `overclock_barrels` / `ion_arc_rounds`, `vectored_thrusters` / `acoustic_hover`, `micro_salvo` / `thermobaric_warhead`) plus **Storm Surge** elite replay mode (`+35%` score bonus).
- Live Chromium tests (`after-metrics.json`) confirmed lossless forward migration to `saveSchemaVersion: 7`:
  - `v3` save preserved `3` unlocked levels, `3` records, and `[2,1,1,0]` loadout.
  - `v4` save preserved `6` unlocked levels, `6` records, and legacy track aliases (`cannon -> guns` rank 3, `bay -> rockets` rank 3).
  - `v6` `#restore-file` JSON backup import preserved `specializations`, `stormSurge` stats, and `aceUnlocked`.

---

## 12. Source Audit Recommendation Disposition Summary (`28 / 28` Accounted)

Per [`recommendation-coverage.md`](./recommendation-coverage.md):
- **`25` Implemented and verified**: `TOP-01` through `TOP-10`, `TOP-12` through `TOP-20`, `SEC-01` through `SEC-04`, `SEC-06`, `SEC-07`.
- **`2` Implemented through a superior alternative and verified**:
  - `TOP-11`: Guarded `renderer.compile()` + bounded `isReady` polling in `FlightView.prototype.warmMissionShaders()` avoids Three.js r184 null-`currentProgram` async throws while preserving `compileAsync` test contracts.
  - `SEC-05`: Tactical Subsystem Destruction (`DEC-04`) delivers live route/SAM/shield/flak consequences without breaking navigable roof/pad collision invariants.
- **`1` Rejected with documented evidence and rationale**:
  - `SEC-08`: Standalone `/home/orion/plane-game` UFO concept intentionally excluded to preserve Night Chopper's cohesive tactical SAR Sunbird/Bluejay identity.

---

## 13. 21-Category Before/After Transformation Scorecard

> Measured engineering metrics come from `baseline-metrics.json` and `after-metrics.json` on identical RTX 5060 Ti hardware. Player-experience and aesthetic columns distinguish observed technical/visual improvements from human subjective acceptance (Section 15).

| # | Evaluation Category | Baseline Score (`7888eb6`) | Final Technical Readiness / Estimate (`v7.0.0`) | Supporting Evidence |
| ---: | --- | --- | --- | --- |
| 1 | Core Rescue & Extraction Loop | `5/10` | **`9/10`** *(measured loop & smoke)* | `WP-02/03`, `4-6` seats, `75` grouped evacuees, `60/60` smoke |
| 2 | Aircraft Differentiation (Heli vs Plane) | `5/10` | **`9/10`** *(measured flight/relay)* | Skyhook + all-10 Wingmate Relay, bank lift, `[V]` retardant drops |
| 3 | Flight Feel & Altitude Ergonomics | `6/10` | **`8.5/10`** *(measured control tests)* | `WP-04`, Smart Collective Assist, wheel trim, ground effect |
| 4 | Combat Variety & Enemy Feedback | `6/10` | **`9/10`** *(measured crash/subsystems)* | `WP-03/05`, `1.35s` crash spirals, radar/capacitor/flak links |
| 5 | Boss Encounters (All 10 Stages) | `6/10` | **`9/10`** *(measured all-10 suite)* | `boss-signatures.js`, `42ms` hitstop, Stages 1-10 telegraphs |
| 6 | Mission Identity & Pacing Variety | `5/10` | **`9/10`** *(10 distinct stage modules)* | `afterlight-slice.js`, `missions-early.js`, `missions-late.js` |
| 7 | Environment Grounding & Plinths (`G-01`) | `4/10` | **`9/10`** *(RTX 5060 Ti PNGs verified)* | `foundation-plinths.js` + contact AO skirts across all 10 maps |
| 8 | Terrain Continuity & Horizons (`G-02`) | `5/10` | **`8.5/10`** *(invariant + PNG verified)* | Continuous heightfields, consolidated `ember-basin.js` |
| 9 | Surface Detailing & Hex-Tiling (`G-04`) | `4/10` | **`8.5/10`** *(shader + PNG verified)* | Stochastic dual-tap UV blending + macro splat |
| 10 | Water Surf, Wakes & Foliage (`G-05`) | `5/10` | **`8.5/10`** *(visual PNG verified)* | Shoreline foam, depth absorption, wakes, wind sway |
| 11 | Lighting, Contrast & Rim Readability (`G-03`) | `5/10` | **`9/10`** *(3-tier + HDRLoader)* | Fresnel rim shaders (`>= 3.5:1`), `uGridBlackout`, `0` shader warnings |
| 12 | Audio Quality, Mix & Sidechain | `4/10` | **`8.5/10`** *(objective telemetry; mix awaiting human ear)* | `15` Opus `.ogg` (`-2.17 dBFS`), 4 buses, `0.167` active RMS |
| 13 | HUD Clarity & Diegetic Feedback | `5/10` | **`9/10`** *(DOM & PNG verified)* | 4-cluster HUD, calm strip, Stage 3 Blackout cues |
| 14 | Hangar UX & Progression Depth | `5/10` | **`9/10`** *(above-fold + v7 verified)* | `222ms` click ready, Rank-3 Keystones, Storm Surge |
| 15 | Mobile Touch & Safe-Area Ergonomics | `6/10` | **`9/10`** *(390x844 & 844x390 verified)* | 4-zone `>= 44px` controls, `0` overlaps/clipping |
| 16 | Accessibility (Colorblind, Assist, Reduce Motion) | `6/10` | **`9/10`** *(verified icons & toggles)* | `12` `.cb-shape` badges, Smart Assist, 4 volume sliders, `reduceMotion` |
| 17 | Cold Startup & Bundle Architecture | `2/10` | **`9.5/10`** *(measured build & Chrome)* | `20.76s -> 222ms` click ready; `626 kB -> 147.65 kB` initial gz |
| 18 | Frame Pacing, GPU FPS & Draw Calls | `5/10` | **`9.5/10`** *(measured RTX 5060 Ti)* | Stage 1 `59.7 -> 138.97 FPS` (`573 -> 200` calls), all 10 stages `>= 124 FPS` |
| 19 | Texture Compression & Shader Warm-Up | `3/10` | **`9.5/10`** *(measured 765 KTX2 + 0 err)* | `138` KTX2 textures + `compile()` warm-up + `0` exceptions |
| 20 | Save Integrity & WebGL Recovery Reliability | `8/10` | **`9.5/10`** *(5x recovery + v3/v4/v6 verified)* | `5/5` `WEBGL_lose_context` (`glError: 0`), `?renderer=2d`, lossless `v7` |
| 21 | Automated Test Determinism & Coverage | `7/10` | **`9.5/10`** *(Node 22 & 24 green)* | `604/604` on both Node `22.22.0` & `24.22.1`, `60/60` smoke |

---

## 14. Verification Evidence Index

- **Phase 0 Baseline**: `docs/game-transformation/evidence/baseline/BASELINE-SUMMARY.md`, `baseline-metrics.json`, and 8 baseline PNGs.
- **Gate G3 Vertical Slice**: `docs/game-transformation/evidence/g3-afterlight/`.
- **Final Release Telemetry (`WP-14`)**: `docs/game-transformation/evidence/after/after-metrics.json` + 13 full-resolution PNGs (`hangar.png`, `stage-1.png`..`stage-10.png`, `mobile-portrait.png`, `mobile-landscape.png`).

---

## 15. Remaining Known Limitations & Human Subjective Acceptance Boundary

1. **Human Subjective Playtest & Physical Audio Listening Sign-Off**: All automated functional, geometric invariance, GPU WebGL2 rendering, shader/frame-time telemetry, Web Audio `AnalyserNode` RMS, and responsive layout gates are verified. Per repository and transformation rules, subjective evaluation of combat/extraction difficulty curves, "fun feel", visual tone, and physical speaker/headphone audio balance across a full manual playthrough remains explicitly with Dan and Elisabeth.
2. **Optional Development Fixtures**: `dev/gpu-review.html` and `dev/scene-review.html` remain development-only inspection tools excluded from `dist/`.
3. **Production Deployment**: Building cleanly produces a self-contained static `dist/` bundle ready for deployment; external hosting updates remain gated until operator deployment authorization.

---

## 16. Final Repository, Branch, PR & Release Status

- **Authoritative Repository**: `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`)
- **Final Transformation PR**: `PR #48` (`codex/nc-wp14-qa-release -> main`) integrating on top of `PR #33`..`PR #47` (`b52fac646f2260288886bc1b3dd258438ba1b5da`).
- **Build & Test Sign-Off**: `604/604` unit tests (`Node v22.22.0` & `v24.22.1`), `60/60` campaign smoke runs, `0` secrets (`gitleaks`), byte-identical `source-audit.md`, `0` banned long dashes, clean Vite `dist/` ready to run.
