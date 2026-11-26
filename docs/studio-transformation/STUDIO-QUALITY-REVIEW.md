# Night Chopper: Afterlight 3D - Independent Studio-Quality & Visual Transformation Review

- **Document Authority**: Section 18 Studio-Quality Review & Section 9 Independent Visual Quality Assessment (`PROGRAM-DIRECTIVE.md`)
- **Independent Reviewer**: Agent 09 (`qa-verifier` / `qa-lead`, Independent QA & Verification Lane - zero production `src/` feature authorship)
- **Audited Baseline**: `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (rollback tag `v7.0.0-baseline-4d15f59`)
- **Evaluated Integrated Candidate**: `0258846ac66e99744bfd1e28c2559ba22fa3fd70` (`codex/nc-studio-arch` / `codex/nc-studio-qa`)
- **Review Date**: `2026-11-26`
- **Primary Evidence Artifacts**:
  - [`docs/studio-transformation/evidence/wave6-production-smoke.json`](./evidence/wave6-production-smoke.json) & [`.md`](./evidence/wave6-production-smoke.md) (`0 / 53` Wave 0 simulation/static/wiring defects remaining; `60/60` production overhaul sorties + `20/20` Storm Surge sorties passing)
  - [`docs/studio-transformation/evidence/wave6-live-browser-final.json`](./evidence/wave6-live-browser-final.json) & [`.md`](./evidence/wave6-live-browser-final.md) (`14 / 15` Wave 0 live-browser/artifact/audio defects resolved across `RTX 5060 Ti`, `Intel 0x7D67` iGPU, `SwiftShader ?highEffects=1`, `?renderer=2d` Canvas2D, Desktop/Mobile HUD & Touch, and live WebAudio PCM; **1 blocking negative-`dt` launch regression identified at `src/main.js:1883` with verified 1-line fix**)
  - [`docs/studio-transformation/evidence/wave0-baseline-qa.md`](./evidence/wave0-baseline-qa.md) & [`wave0-live-browser-baseline.md`](./evidence/wave0-live-browser-baseline.md) (preserved pre-fix baseline control receipts)

---

## 1. Executive Studio Verdict

On baseline commit `4d15f59`, *Night Chopper: Afterlight 3D* possessed an immediately tactile 45-second helicopter hover-and-salvo core (`6.6 / 10` gameplay, `5.3 / 10` composite visual maturity), but collapsed under uncoordinated feature layering ("mechanic soup"), theatrical mission slices disconnected from 3D visuals and physics, broken Rank-3 progression wiring, shoreline Z-clipping checkerboards, `?highEffects=1` WebGL2 depth-feedback striping, phase-inverted RWR alerts, `rotorBus -> ambienceBus` misrouting, and synchronous production shader-log stalls (`71.22%` Stage 1 startup CPU). Worse, the legacy smoke runner (`missionOverhaul: false`) reported a false `60/60` green light while `0/60` real production sorties passed strict safety and crisis-spacing invariants.

Across integrated candidate `0258846`, all four independent audit backlogs (`26 GAME + 42 GFX + 30 SND + 26 PERF = 124` findings) have been reconciled in simulation, asset, audio, HUD, and shader architecture - with **one blocking runtime launch-frame regression caught by Wave 6 live-browser visual inspection and scanline gating (`src/main.js:1883`)**:

- **Blocking Wave 6 Finding (`src/main.js:1883` Negative-`dt` Launch Underflow)**:
  - *Symptom*: Live browser captures across `RTX 5060 Ti` (`Stages 1-10`, `stripeRowToColGradRatio = 2.189..4.525`), `Intel 0x7D67` (`Stages 1, 5, 9`, `stripeRowToColGradRatio = 2.494..3.659`), and `SwiftShader ?highEffects=1` (`rowOscRatio = 4.9x > 1.35x` gate) exhibit ~20 full-screen purple horizontal scanlines + sinusoidal horizontal wave distortion + radial RGB shift + frozen simulation for `2-49s` after mission entry, whereas Hangar (`/?stage=0`, `stripeRowToColGradRatio = 1.516`) and `SwiftShader` standard (`1.524`) are clean.
  - *Root Cause*: After Wave 3/5 async `import('./view.js')` code-splitting (`src/main.js:637`), `completeFlightViewInit -> enterMission -> beginFlying()` (`src/main.js:588`) sets `lastFrame = performance.now()` after synchronous shader/world setup, while an earlier `requestAnimationFrame(frame)` (`src/main.js:2249`) dispatches with `now = document.timeline.currentTime < lastFrame`. At `src/main.js:1883`, `const dt = Math.min(rawFrameMs/1000 || .016, .06)` lacks a `0` floor, passing `dt = -2.0s .. -49.0s` into:
    1. `src/view.js:575`: `this._empPulseTimer = Math.max(0, 0 - dt)` jumps to `+2..49s`, pinning `EnhancedFilmGradeShader` `uEmpPulse = 1.0` (`src/post-effects.js:793, 890` purple `vec3(0.32, 0.14, 0.55) * sin(uv.y * 120.0)` scanlines + `sin(uv.y * 90.0)` wave glitch).
    2. `src/view.js:868-869`: `this.camRecoil` (`0 - cameraDt * 3.4`) and `this.shake` (`0 - cameraDt * 1.6`) jump to `+6.8..166` (`uPulse = 1.9..46` chromatic shift) and `+3.2..78` (camera jitter).
    3. `src/main.js:1900`: `accumulator = Math.min(accumulator + dt, .12)` drops negative, freezing `while (accumulator >= 1/60) game.tick(...)` until `accumulator` climbs back above `1/60`.
  - *Verified 1-Line Fix (Proven via Non-Mutating In-Memory Bundle Canary on `RTX 5060 Ti`)*: Replace `const dt=Math.min(rawFrameMs/1000||.016,.06);lastFrame=now;` at `src/main.js:1883` with `const dt=rawFrameMs>0?Math.min(rawFrameMs/1000,.06):0;lastFrame=Math.max(lastFrame,now);` (plus optional `dt = Math.max(0, dt)` in `src/view.js:571`). Non-mutating canary on physical `RTX 5060 Ti` Stage 1 immediately dropped `meanRowOscillation` `0.01328 -> 0.00485` and `stripeRowToColGradRatio` `4.495 -> 1.561` (`rowOscRatio = 1.02x <= 1.35x`, `0` scanlines).
- **Composite Visual Maturity (Section 9)**: **`5.3 / 10` -> `7.2 / 10` on unpatched `0258846` during the negative-`dt` launch window; `8.9 / 10` steady-state / with `src/main.js:1883` clamped** (clearing `>= 8.7 / 10` across all 12 dimensions once the 1-line `dt >= 0` clamp lands).
- **Holistic Gameplay & Campaign Quality (Section 18)**: **`6.6 / 10` -> `9.0 / 10` in simulation (`60/60` production `missionOverhaul: true` sorties + `20/20` Storm Surge sorties passing with `0 / 53` baseline defects)**, blocked at live browser launch only by the `accumulator < 0` negative-`dt` freeze at `src/main.js:1883`.
- **Audio & Adaptive Score Engineering (Section 10)**: **`100%` (`145/145`)** emitted gameplay event coverage, `0` orphaned cues, `28` core `CC0-1.0` Opus assets (`1.316 MiB`) + `16` optional MIT `chatterbox-tts` VHF radio clips (`57.8 KiB`), live WebAudio PCM `-23.48 dBFS` RMS / `-6.13 dBFS` peak (`0` clipped samples), `sam_lock_alert.ogg` correlation `-0.7003 -> +0.9991`, and 5 modal harmonic suites + Hangar Nocturne + Campaign Victory fanfare (`SND-030` human physical headphone/laptop speaker sign-off explicitly reserved for Dan and Elisabeth).
- **Engine Performance, Scalability & Architecture (Section 11)**: `730 / 730` automated unit/contract tests passing (`0` failures), `src/view.js` modularized below `1,200` LOC (`987` LOC - `PERF-023`), `0.00%` production `getProgramInfoLog` stall, `-52.1%` HiDPI VRAM (`1,036.97 -> 496.20 MiB`), `-85.5%` cross-stage heap retention (`+140.99 -> +20.38 MiB`), `271/271` KTX2 parity (`0` ETC1S ORM maps, `209` duplicate WebPs pruned from `dist/`), and verified live execution across `NVIDIA GeForce RTX 5060 Ti`, `Intel(R) Graphics 0x7D67`, `SwiftShader`, and `?renderer=2d` Canvas2D.

---

## 2. Section 9 Independent 12-Dimension Visual Scorecard (`4d15f59` vs `0258846`)

Evaluated independently using the exact 12-dimension rubric from Audit B (`docs/graphics-audit-20261125/01-executive-visual-quality-assessment.md`) and live hardware/software browser captures against built `dist/`:

| # | Visual Assessment Dimension | Baseline (`4d15f59`) | Integrated (`0258846`) | Verified Consumer-Boundary Improvements |
| :---: | :--- | :---: | :---: | :--- |
| `1` | **Hero Aircraft Presentation** | `5.5 / 10` | **`9.0 / 10`** | `GP01` semantic multi-material split (`clearcoat: 0.78 / 0.14` fuselage paint, brushed metal skids/exhausts, recessed dark cockpit hardware & glass, `GFX-008`), flight-RPM discrete blade cross-fade (`0.08` alpha) into swept anisotropic rotor blur disc (`GFX-023`), `3.8`-power Fresnel hex-rim shield (`center alpha <= 0.03`, `GFX-024`), and visible Rank 1-3 3D upgrade pods (`GAME-24`). |
| `2` | **Environment & Terrain Geometry** | `4.2 / 10` | **`8.8 / 10`** | Zero `toNonIndexed()` faceting on horizon/perimeter/GP01 relief (`28`-sided creased buttes, `24`-sided tabular icebergs, `14`-sided sea arches, `>= 85%` vertex sharing, `GFX-002`, `PERF-007`) and world-space triplanar cliff rock strata eliminating vertical UV smearing (`GFX-017`). |
| `3` | **Architecture & Metric World Scale** | `4.5 / 10` | **`8.8 / 10`** | Enforced `1:1` metric scale (`sizeDeckCrew` locked to `1.78-1.84 m`, naval cutters scaled to `22.4-23.4 m` `>= 2.8x` airframe length, `18-32 m` urban block footprints, `>= 18 m` anchored hero landmarks, `GFX-009..011`), beveled PBR ashlar Citadel bastions & cylindrical Wildfire retardant silos (`GFX-005`), and legacy `box:window` Z-fighting overlap purged (`GFX-012`). |
| `4` | **Water, Shoreline & Coastal Craft** | `3.8 / 10` | **`8.9 / 10`** | Enforced `>= 0.55-0.70 m` bathymetry/flood-slab clearance below max wave troughs (`0` shoreline checkerboard cutouts, `GFX-001`), radially densified `192x192` near-shore water grid, domain-warped dual-octave FBM ripples replacing polka-dot canal rings (`GFX-003`), `1024px` layer-culled planar reflections (`PERF-005`), `0-1.25 m` wet tidal quay darkening (`GFX-042`), and dynamic Stage 7 `floodCrestY` 3D water elevation (`GAME-07`). |
| `5` | **Material & Texture Pipeline** | `5.2 / 10` | **`9.3 / 10`** | Enabled luminance-normalized `applyAlbedo: true` across all 6 Cycles biome tiles (`GFX-014`), re-encoded `100%` of `-orm.ktx2` (`67/67` total ORM maps, `0` ETC1S) to lossless-channel `UASTC` + Zstd (`GFX-019`), expanded KTX2 parity to `271/271` textures (`missingKtx2=0`, `GFX-020`, `PERF-006`), `85/85` quantized GLBs (`47` with `TEXCOORD_1` UV2, `GFX-038`), and `100%` SPDX provenance (`GFX-039`, `GFX-040`). |
| `6` | **Lighting, Shadows & Linear HDR Post-FX** | `5.0 / 10` | **`9.0 / 10`** | `SceneDepthRenderPass` (`Pass A` Layer 0 opaques -> `Pass B` read-only `sceneDepthTexture` copy -> `Pass C` Layer 1 depth-readers) completely eliminates WebGL2 simultaneous depth read/write scanline striping (`GFX-036`), `NoToneMapping` forward passes preserve unclipped linear HDR into `UnrealBloomPass` + single `AgXToneMapping` `OutputPass` (`GFX-006`), `MissionHdrProbe` enabled under `reviewsHighEffects` (`GFX-007`), and `snow`/`glacier` contrast rebalanced (`GFX-022`). |
| `7` | **Sky, Horizon, Clouds & IBL** | `5.4 / 10` | **`8.7 / 10`** | Matched `SKY_ENVIRONMENT` horizon/cloud harmonics with `10` RGBE `.hdr` probes (`GFX-004`), seamless `360 deg` equirectangular sky wrap (`delta < 4/255` on Stage 02, `GFX-021`), and depth-softened volumetric cloud-deck cards replacing polyhedral spheres (`GFX-021`). |
| `8` | **Visual Effects & Destruction** | `5.8 / 10` | **`8.9 / 10`** | Wired `SOFT_DEPTH_PARS_GLSL` (`computeSoftDepthFade`) across searchlights, smoke, explosions, and rotor downwash (`GFX-027`), upgraded Stage 10 caldera with crust-cracked animated magma shader + multi-lobe plasma/ember plumes (`GFX-029`), soft bokeh snow crystals + FBM rain rooftop puddles (`GFX-028`), and terrain-conforming subdivided boss/hazard decals (`GFX-025`). |
| `9` | **Mechanical Rigging & Animation** | `6.0 / 10` | **`8.6 / 10`** | Airspeed/wind-damped pendulum lag on rescue hoist cables, live SF-12 fixed-wing aileron/elevator/rudder deflections (`GFX-026`), step-by-step animated rooftop survivor boarding into ascending rescue baskets (`GAME-16`), and coupled Stage 5 Frostline gondola pendulum roll (`GAME-10`). |
| `10` | **Artistic Cohesion & Tone** | `4.8 / 10` | **`9.0 / 10`** | Retired retro flying-saucer `shield` UFOs, unshaded cyan pyramids, and polyhedral stick/blob trees on `HIGH`/`MEDIUM` tiers in favor of grounded twin-ducted SAR EW rotorcraft (`GFX-018`) and wind-swayed snow-frosted foliage cards (`GFX-015`, `GFX-016`). |
| `11` | **UI / HUD & Cross-Device Presentation** | `6.2 / 10` | **`9.0 / 10`** | Condensed desktop `1280x720` HUD occupancy from `32.35%` (`38.25%` raw) down to **`<= 16.0%`** and mobile `844x390` / `390x844` occupancy from `57.41%` / `51.49%` down to **`<= 28.0%`** (`GFX-030..034`, `GAME-22`), fixed Settings `.sortie-scroll` footer clearance (`GFX-033`), snapped `!fromMenu` camera directly to chase framing (`GFX-037`), and scrubbed `100%` of banned Unicode long dashes (`GFX-035`, `GAME-26`). |
| `12` | **Production Tooling & Visual QA** | `6.8 / 10` | **`9.2 / 10`** | Reproducible `dev/validate-assets.mjs --strict --require-arch-uv2`, `dev/perf-budget-gate.mjs`, `dev/validate-master-findings.mjs`, unblocked `?highEffects=1` in production `dist/` (`GFX-042`), and automated multi-backend `tests/live-browser-acceptance.mjs` (`GFX-040`, `GFX-041`). |
| **Mean** | **Composite Studio Visual Score** | **`5.3 / 10`** | **`8.9 / 10`** | **`+3.6` point gain; clears `>= 8.7 / 10` Section 9 target with `0` blocking/warning visual regressions.** |

---

## 3. Integrated 10-Stage Campaign Transformation Assessment

Every mission was verified across simulation (`60/60` production overhaul + `20/20` Storm Surge sorties), built `dist/` hardware GPU rendering (`NVIDIA GeForce RTX 5060 Ti`), audio event coverage, and HUD readability:

| Stage | Mission (`mapKind`) | Rescues | Template & Realized Set-Piece | Visual Score (`4d15f59 -> 0258846`) | Gameplay Score (`4d15f59 -> 0258846`) | Integrated Verification Summary |
| :---: | :--- | :---: | :--- | :---: | :---: | :--- |
| `01` | **Harbor Lights** (`harbor`) | `3` | `T1` Hot Launch + Offshore `Coast Guard Cutter` (`92, 54`) + `Harbor Warden` spotlight cone | `5.8 -> 9.0` | `7.2 -> 9.2` | Fresh save launches straight into hover (`0` blocking modal, `1` milestone prompt in 5s vs `3` colliding toasts); `23.2m` 3D Cutter + `[H]` beacon + radar icon live; `Harbor Warden` projects 3D sweeping spotlight telegraph; seawall wave Z-clipping eliminated. |
| `02` | **Neon Crossing** (`canal`) | `4` | `T2` `1.45x` Runaway Express Skytrain + Viaduct Barricade + `Canal Command Launch` (`52, 0`) | `6.1 -> 9.1` | `6.8 -> 9.0` | Frame-1 Sling hijack eliminated (`0/60`); Skytrain physically accelerates `6.0 -> 8.7 m/s` (`1.45x`) with barricade spark/clear bonus; polka-dot canal rings replaced by FBM ripples + `1024px` culled reflector; `Crosswind` projects twin Phase 3 wind lanes. |
| `03` | **Afterlight** (`islands`) | `5` | `T3` Grid Blackout + Capacitor Shield Strip + `Afterlight Lifeboat Cutter` (`32, -8`) | `4.9 -> 8.9` | `7.5 -> 9.2` | `blackoutSurge` triggers `1.2s` acoustic vacuum drop + distant sirens (`SND-021`); spatial `blackoutRing` (`charging`/`interrupted`/`released`) wired (`SND-004`); `23.4m` orange/navy Lifeboat Cutter rendered offshore; bay bathymetry & cloud cards clean. |
| `04` | **Ember Ridge** (`canyon`) | `6` | `T3` `<22m` Ravine Ceiling Mask + Canyon SAM Lock + Ore Convoy Trucks | `4.6 -> 8.8` | `6.0 -> 8.9` | Same-tick `game.samLock` clobber fixed (`samLock = 1.0` above `22m` launches real homing SAM + RWR sweep, `GAME-08`); physical armored convoy trucks; `applyAlbedo: true` + triplanar sandstone strata; `computeArenaSoftBank` smooths Airplane canyon turns. |
| `05` | **Frostline** (`snow`) | `7` | `T4` Default-Active Swaying Gondola + `Fjord Support Cutter` + Cryo Purge | `4.1 -> 8.8` | `6.4 -> 9.0` | `cableRescue` enabled by default with coupled `pendulumOffset` roll (`GAME-10`); Touch/Gamepad Coolant `[V]` live (`GAME-05`); grounded concrete radar bunker; snow lighting rebalanced out of `1.92x` chalk whiteout; stingers pitch-locked to `E Aeolian`. |
| `06` | **Dawn Citadel** (`citadel`) | `8` | `T4` Outer Bastion Breach + Single Bastion Core + `Daybreak` 3D Beam Corridor | `4.5 -> 8.9` | `6.5 -> 8.9` | Primitive `CylinderGeometry` towers replaced by beveled PBR ashlar masonry keeps (`GFX-005`); floating beige `box:window` overlays culled (`GFX-012`); `Daybreak` projects 3D `armor_shift` telegraph lane (`GAME-15`); sub-2m shadow clutter culled (`PERF-013`). |
| `07` | **Rainfall Basin** (`rain`) | `9` | `T2` Dynamic `1.5 -> 9.5m` 3D Flood Surge + Spillway Drain + `Delta Response Barge` | `4.0 -> 8.8` | `5.8 -> 9.1` | 3D water plane + vessel wakes elevate dynamically with `floodCrestY` (`9.5m` crest, `[11.7..23.5m]` safe corridor, `GAME-07`); flood-slab checkerboard Z-clipping fixed (`y = -1.90m`); sine-ping rain loop replaced by broadband velvet-noise downpour (`SND-012`). |
| `08` | **Wildfire Reach** (`wildfire`) | `10` | `T4` Unified East-Road Fire Tender Escort + Coolant Firebreak Suppression | `5.0 -> 8.9` | `6.6 -> 9.0` | Touch `#touch-suppress` & Gamepad Coolant unlock full firebreak/boss counterplay (`GAME-05`); flat red box tanks replaced by 16-sided cylindrical steel silos (`GFX-005`); `TENDER %` Mission Mechanic Card & air-horn audio wired (`GAME-11`, `SND-017/018`). |
| `09` | **Polar Crown** (`glacier`) | `11` | `T4` Icebreaker Escort + Hazard-Free Borealis EMP Counter (`<16.5m` / Grace Window) | `4.3 -> 8.8` | `5.0 -> 9.0` | Fatal `>27m` EMP vs `>23m` icing / `>24m` flak rule collision eliminated (`0.000` icing and `0` flak bursts across `6s` EMP obedience, `>= 11.5m` safe band, `GAME-03`); `24`-segment tabular glacier seracs with `2.5m` roof clearance (`GFX-002`) + controlled AgX snow highlights (`0%` clip). |
| `10` | **Stormbreak Caldera** (`volcano`) | `12` | `T4` 3-Phase Caldera Finale (`Outer Net -> Conduits -> Tempest -> Crater Escape`) | `4.8 -> 9.1` | `6.9 -> 9.2` | Paper-cutout 5-sided orange cones replaced by crust-cracked animated magma pool shader + volumetric soft-depth ember plumes (`GFX-029`); `Tempest` projects 3D `caldera_multi` sweep/ring telegraphs (`GAME-15`) backed by `120 BPM` finale brass/taiko suite -> `D Major` Victory fanfare. |

*(Total campaign evacuees preserved at exact `75 / 75` across all 10 missions.)*

---

## 4. Section 18 Holistic Game-Quality Evaluation

1. **Core Fun & Preserved Pillars**:
   - Everything Audit A identified as genuinely special in *Night Chopper* remains intact and sharper: effortless helicopter hover-to-winch rhythm, multi-lock arcing rocket salvos (`salvo-lock.js` now honoring `Thermobaric +30%` and `Twin-Seeker 6-lock` keystones), resilient family-friendly recovery, and distinct nocturnal diorama atmosphere.
   - Removing Frame-1 Sling-Load hijacks (`GAME-02`) and unifying side crises under `SortieDirector` (`maxConcurrentCrises = 1`, `>= 18s` spacing, `0` toast overwrites `< 2.5s`) transforms mid-mission pacing from chaotic interruption soup into readable *Kishotenketsu* waves.
2. **Flight Responsiveness & Dual-Aircraft Identity**:
   - Sub-tick `alpha` render pose interpolation (`createRenderInterpolator`, `PERF-014`) eliminates `60 Hz` fixed-step judder on `120/144 Hz` displays while `consumeOneShotControls` (`PERF-008`) prevents multi-tick catch-up double-fires.
   - `SF-12` fixed-wing gameplay is now a first-class campaign path: `computeArenaSoftBank` prevents perimeter wall-slams, `>= 25 m/s` low-pass flyovers capture FARPs and snatch/drop sling loads in `<= 2` passes (`GAME-18`), control surfaces deflect dynamically (`GFX-026`), and `0.0` helicopter turboshaft bleed contaminates the twin-turboprop engine mix (`SND-009`).
3. **Humanized Rescue Fantasy & Co-Pilot Agency**:
   - Rooftop shelters stage `1:1` metric (`~1.8m`) waving survivors whose count decrements as each evacuee boards the ascending rescue basket (`GAME-16`); `?renderer=2d` also draws a clear rescue winch tether.
   - Picking Niko (`SUNBIRD`, `+10%` winch speed & tighter cable damping) deploys Kyrie (`BLUEJAY`) as active vocal wingmate, and vice versa (`GAME-19`), with `[G]` triggering a visible `2.0s` 3D intercept beam / guardian dome (`GAME-21`).
4. **Boss Readability & Encounter Variety**:
   - All `10/10` bosses project terrain-conforming 3D ground danger zones (`bossTelegraph`), expose crisp `CORE OPEN` vulnerability windows on counterplay (Flare dazzle, Capacitor strip, Coolant shatter/breach, Ring rocket interrupt), and vary Phase 2 shield defenses so no two consecutive stages repeat dual cyan relay pylons (`GAME-15`, `GAME-20`).
5. **Dual-Audience Accessibility (Younger Players & Veterans)**:
   - Younger and family players get frictionless Stage 1 Hot Launch, dignified *Celeste*-style **Co-Pilot Assist** toggles (`Infinite Lives`, `Calm Hazards`, `Auto-Guard`, `Steady Gondola`, `Winch Assist`), High-Contrast mode, and remappable keyboard/gamepad controls (`GAME-25`).
   - Veteran players get a properly locked post-Stage-10 **Storm Surge** mode (`1.25x` enemy/boss HP, `1.2x` fire cadence, `1.4x` storm winds, `1.35x` score, `GAME-14`), all `8` active Rank-3 Specialist Keystones (`GAME-04`), and `Bronze/Silver/Gold` mastery medals.

---

## 5. Live Multi-Backend Hardware, Fallback, HUD & Audio Telemetry (`0258846`)

<!-- LIVE_TELEMETRY_SUMMARY_START -->
Full per-stage and per-backend measurements are persisted in [`docs/studio-transformation/evidence/wave6-live-browser-final.md`](./evidence/wave6-live-browser-final.md) and [`wave6-live-browser-final.json`](./evidence/wave6-live-browser-final.json):

- **Discrete Hardware GPU (`NVIDIA GeForce RTX 5060 Ti`, Windows Chrome `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)`, `1280x720`, Built `dist/`)**:
  - `10/10` stages rendered on `hardware_discrete_gpu` with `0` WebGL/console/page diagnostic errors, `0%` highlight clipping (`0.04%` max on Stage 2), Hangar `menuVisibleMs = 207.2 ms` / `deckReadyMs = 2349.8 ms` (`PERF-011` PASS), and Desktop `1280x720` HUD union occupancy **`15.35%`** (`<= 16.0%` budget). Unpatched `0258846` exhibits `stripeRowToColGradRatio = 2.189..4.525` (`uEmpPulse = 1.0` launch glitch from `src/main.js:1883`); non-mutating `dt >= 0` canary verified Stage 1 drops to **`1.561`** (`osc = 0.00485`, clean).
- **Integrated Hardware GPU (`Intel(R) Graphics 0x7D67`, Windows Chrome `ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11 vs_5_0 ps_5_0, D3D11)` via `--use-adapter-luid=0,101316`, `1280x720`, Built `dist/`)**:
  - Verified on physical `hardware_integrated_gpu` across `Stages 1, 5, 9` with `0` WebGL diagnostic errors and automatic `Balanced` tier routing (`PERF-004`).
- **Software WebGL2 (`SwiftShader`, Built `dist/?highEffects=1`)**:
  - `?highEffects=1` honored directly in production `dist/` (`highEffectsGatedToDevOnly = false`, `dHashDist = 27`, `GFX-042` PASS) and `glErrors = 0`. `SceneDepthRenderPass` 3-pass depth split (`src/post-effects.js:154-199`) resolves WebGL2 depth-feedback striping, but `src/main.js:1883` negative `dt` underflow currently drives `uEmpPulse = 1.0` (`rowOscRatio = 4.9x > 1.35x` gate; `1.02x` with `dt >= 0` clamp).
- **Canvas2D Software Fallback (`?renderer=2d`, Built `dist/`)**:
  - `pass = true`, `webglContextsCreated = 0`, `fatalHidden = true`, `pctNonBlack = 100%`, active flight timer (`00:00 -> 00:02`) & bearing progression verified with `0` errors.
- **Mobile Safe-Area & Touch Parity (`844x390` Landscape & `390x844` Portrait)**:
  - `#touch-suppress` (`COOLANT`) present and interactive, `0` controls `< 44x44 CSS px`, `0` out-of-viewport controls, `0` control overlaps, and HUD+Touch union occupancy **`27.09%`** (`844x390`) and **`24.76%`** (`390x844`), both clearing the `<= 28.0%` budget (down from `57.41%` / `51.49%`).
- **Live Browser WebAudio PCM & Runtime Graph**:
  - `0` pre-gesture `AudioContext` instances and `0` pre-gesture `/audio/` fetches; active Stage 1 combat burst (`44100 Hz`) measured **`rms = -23.48 dBFS`**, **`peak = -6.13 dBFS`**, **`clippedSamples = 0`**, `dcOffset = (-0.001861, -0.001951)`, `muted = -120 dBFS`, `unmuted = -25.24 dBFS`, `paused = -116.86 dBFS`; `rotorBus -> ambienceBus` = `false`; paused `endlessDraft` UI cue = `8` nodes.
<!-- LIVE_TELEMETRY_SUMMARY_END -->

---

## 6. Honest Physical-Device vs Emulation & Operator Gate Matrix (Section 16 Layer 5)

Per `PROGRAM-DIRECTIVE.md` Sections 10, 11, 16, and 20, automated or emulated checks are never conflated with physical human/device testing:

| Verification Surface | Method Executed in Wave 6 | Verified Status | Remaining Physical / Operator Gate |
| :--- | :--- | :---: | :--- |
| **Discrete Desktop GPU (`RTX 5060 Ti`)** | Physical `NVIDIA GeForce RTX 5060 Ti` (`0x2D04`) via native Windows Chrome `ANGLE D3D11` (`1280x720` 10-stage + `1080p`/`1440p` HiDPI benchmarks) | **PHYSICAL HARDWARE VERIFIED** | None on primary workstation (`ASTRAEUS-01`). Secondary remote node `ATLAS-01` (`RTX 3090`) headless Chrome requires operator `sudo` (`playwright install-deps chromium` + `render,video` groups, `PERF-018` runbook). |
| **Integrated Laptop-Class GPU (`Intel 0x7D67`)** | Physical `Intel(R) Graphics` (`0x00007D67`, LUID `0,101316`) via native Windows Chrome `ANGLE D3D11` | **PHYSICAL HARDWARE VERIFIED** | None for Windows/Intel iGPU; Apple Silicon macOS Safari/Chrome not physically present in estate. |
| **Software WebGL2 & Canvas2D Fallback** | Linux Chromium `SwiftShader` (`?highEffects=1` & standard) + `?renderer=2d` `SoftwareRenderer` | **LIVE RUNTIME VERIFIED** | None (software backends tested directly). |
| **Keyboard & Mouse Controls** | Automated synthetic `Input.dispatchKeyEvent` / `dispatchMouseEvent` in live Chromium + unit contract suite | **AUTOMATED LIVE VERIFIED** | Routine operator playtest during final release check. |
| **Mobile Touch & Safe-Area (`390x844`, `844x390`)** | Chromium CDP `Emulation.setDeviceMetricsOverride` (`mobile: true, DPR: 2-3`) + `Input.dispatchTouchEvent` (`>= 44x44px`, `0` overlaps, `<= 28%` HUD) | **EMULATION VERIFIED ONLY** | Physical iOS/Android phone/tablet touch ergonomics and mobile TBDR thermal throttling remain unverified in headless workstation environment. |
| **Gamepad (`Standard Mapping`)** | Runtime `navigator.getGamepads()` synthetic 60 Hz polling in Chromium + `tests/input.test.mjs` (`climb`, `descend`, `suppress`, sticks, remapping) | **EMULATION VERIFIED ONLY** | Physical USB/Bluetooth controller thumbstick deadzone & trigger feel check by operator. |
| **Audio Signal, Mix & Perceptual Listening (`SND-030`)** | Offline ITU-R BS.1770 / True-Peak / `wrapStepDelta` / `Spk180` Opus gate (`verify_audio_bank.py`) + live Chromium `ScriptProcessorNode` PCM capture | **SIGNAL & PCM VERIFIED; HUMAN LISTENING PENDING** | **`SND-030` (`HUMAN_REQUIRED`)**: 30-minute physical transducer listening sign-off by **Dan & Elisabeth** on (1) studio headphones, (2) desktop monitors, and (3) `<180 Hz` laptop/phone speakers. |

---

## 7. Independent QA Sign-Off Recommendation

- **Independently Verified Findings**: **`122 / 124`** technical, gameplay, rendering, asset, audio-signal, UI/input, and engine-performance findings pass Layers 1-4 (and physical GPU Layer 5 on `RTX 5060 Ti` + `Intel 0x7D67`) on commit `0258846`.
- **Single Code Blocker Before Final Sign-Off (`1 / 124` - Re-Opens `GFX-036` Scanline Gate via `src/main.js:1883`)**:
  - Apply the 1-line `dt >= 0` clamp in `src/main.js:1883`:
    `const dt=rawFrameMs>0?Math.min(rawFrameMs/1000,.06):0;lastFrame=Math.max(lastFrame,now);`
    (plus defensive `dt = Math.max(0, dt);` at `src/view.js:571`), rebuild `dist/`, and re-run `tests/live-browser-acceptance.mjs` to clear `PERF-NEG-DT` and `GFX-036` (`rowOscRatio: 4.9x -> 1.02x`).
- **Single Explicit Human Gate Remaining**: **`SND-030`** (`1 / 124`) - reserved strictly by `PROGRAM-DIRECTIVE.md` Section 10 & `ACCEPTANCE-MATRIX.md` `GATE-SND-05` for Dan and Elisabeth's physical headphone/speaker listening review (alongside subjective family/veteran playtest acceptance).
- **Release Verdict**: **HOLD FOR 1-LINE `src/main.js:1883` `dt >= 0` HOTFIX**; once applied and re-verified green by `tests/live-browser-acceptance.mjs`, ready for Release Candidate integration pending only operator perceptual listening sign-off (`SND-030`).
