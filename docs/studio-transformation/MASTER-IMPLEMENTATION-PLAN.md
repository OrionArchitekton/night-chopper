# Night Chopper: Afterlight 3D - Master Implementation Plan (Waves 0-6)

**Baseline**: `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (rollback tag `v7.0.0-baseline-4d15f59`)
**Integration Branch**: `codex/nc-studio-transformation-20261125`
**Scope**: Complete transformation addressing **100% of all 124 audit findings** (`0` silent deferrals across `P0`, `P1`, `P2`, and `P3`)

---

## 1. Complete 124-Finding Priority & Wave Accounting

Every single finding across all four independent audits is scheduled into a concrete Work Package (`WP-01`..`WP-24`) and Wave (`Waves 1-6`):

| Source Audit | ID Range | `P0` | `P1` | `P2` | `P3` | Total |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| **Audit A: Gameplay & Game Design** | `GAME-01` .. `GAME-26` | 6 | 11 | 7 | 2 | **26** |
| **Audit B: Graphics & Rendering** | `GFX-001` .. `GFX-042` | 8 | 15 | 17 | 2 | **42** |
| **Audit C: Audio & Music** | `SND-001` .. `SND-030` | 6 | 12 | 8 | 4 | **30** |
| **Audit D: Performance & Engine** | `PERF-001` .. `PERF-026` | 3 | 9 | 10 | 4 | **26** |
| **Studio Total** | **All 4 Audits** | **23** | **47** | **42** | **12** | **124** |

### Wave Distribution Summary

| Wave | Theme | Work Packages | Findings Closed (`124` Total) |
| :---: | --- | --- | --- |
| **Wave 0** | Governance, Ledger, Contracts, Baseline QA & Stage Matrices | Charter, Ledger, Contracts, Matrices | Seeds all `124` items (`PENDING`) + baseline harnesses |
| **Wave 1** | P0 Truth, FBO/Shader/Leak Stabilization, Audio Buses & Input Parity | `WP-01` .. `WP-07` | **33 items** (`21 P0`, `9 P1`, `2 P2`, `1 P3`) |
| **Wave 2** | 10-Stage Set-Piece Wiring, Event Coverage, Acoustic Bank v2 & 5-Tier KTX2/Meshopt | `WP-08` .. `WP-12` | **27 items** (`1 P0`, `25 P1`, `1 P2`, `0 P3`) |
| **Wave 3** | Single Sortie Director, Unified Bosses, Metric World, Hero PBR & Sky/IBL Soundscapes | `WP-13` .. `WP-16` | **25 items** (`1 P0`, `13 P1`, `11 P2`, `0 P3`) |
| **Wave 4** | Fixed-Wing & Co-Pilot Soul, Adaptive Sampled Score, Physical VFX, HUD & Frame-Pacing | `WP-17` .. `WP-21` | **27 items** (`0 P0`, `0 P1`, `25 P2`, `2 P3`) |
| **Wave 5** | Family Assist, MIT VHF Radio, CI Golden Gates, Modular `view.js` & WebGPU R&D | `WP-22` .. `WP-23` | **11 items** (`0 P0`, `0 P1`, `3 P2`, `8 P3`) |
| **Wave 6** | Full-Campaign Soak, Cross-Device QA, Human Listening/Playtest & Release Sign-Off | `WP-24` | **1 item** (`SND-030` `P3`) + final `124/124` `VERIFIED` gate |

> [!NOTE]
> Two `P0` findings intentionally land right after their Wave 1 prerequisites: `SND-002` (Wave 2 `WP-10`, wiring all 37 silent events once Wave 1 `WP-05` bus/UI routing and `WP-08` stage slices stabilize) and `GAME-06` (Wave 3 `WP-13`, `SortieDirector` wrapping Wave 1 `HudNotificationQueue` and Wave 2's wired stage set-pieces).

---

## 2. Mandatory Engineering Discipline Across All Waves

1. **Vertical-Slice Test-Driven Development (RED -> GREEN)**:
   - Implement one vertical slice at a time: write a failing behavior test (`RED`), implement the minimal production code to pass (`GREEN`), refactor cleanly, and repeat. Never write all tests upfront before implementation ("horizontal fake TDD").
2. **Zero Silent Deferrals**:
   - Every `MASTER-FINDINGS.json` row advances strictly through `PENDING -> IN_PROGRESS -> IMPLEMENTED_NOT_VERIFIED -> INTEGRATED_NOT_VERIFIED -> VERIFIED` (or `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION` with proof, or `BLOCKED` naming the exact operator/hardware gate).
3. **Typography & License Invariants**:
   - Zero Unicode long dashes (`U+2013`, `U+2014`, `U+2015`) in any file, UI string, `<title>`, JSON, markdown, or commit message.
   - Zero paid APIs, zero external runtime CDNs, zero non-commercial (`CC-BY-NC`) models or samples.
4. **Six-Layer Verification Framework (Master Directive Section 16)**:
   - **Layer 1 (Source)**: Confirm reachable wiring, init order, feature flags, and event producers/consumers in canonical source.
   - **Layer 2 (Automated)**: Unit, integration, contract (`tests/system-contracts.test.mjs`), mission, progression, input, rendering, audio, lifecycle, and perf budget tests (`0` deleted/weakened tests).
   - **Layer 3 (Built Artifact)**: Verify production `dist/` bundle, included assets, KTX2/GLB/Opus resolution, `v7` save migration, and version metadata.
   - **Layer 4 (Live Gameplay)**: Play the built game across all 10 stages (never only seconds `0..3.7`) with `missionOverhaul: true`, capturing comparable screenshots, audio PCM, and p50/p95/p99 frame-time traces.
   - **Layer 5 (Physical-Device Honesty)**: Strictly distinguish real discrete GPU (`RTX 5060 Ti` / `RTX 3090`) and integrated GPU (`Intel DEV_7D67`) from software WebGL (`SwiftShader`/`llvmpipe`), `?renderer=2d` Canvas2D, and mobile emulation vs physical touch/gamepad/speaker hardware. Never claim SwiftShader or virtual PCM capture as discrete GPU or physical speaker verification.
   - **Layer 6 (Independent QA Acceptance)**: `qa-lead` (who never edits `src/`) independently verifies integrated behavior against `ACCEPTANCE-MATRIX.md`; failed items return to their implementation owner.
5. **Mandatory 14-Field Specialist Completion Receipt (Master Directive Section 15)**:
   - Every wave completion post and `docs/studio-transformation/evidence/` receipt MUST report: (1) Assigned finding IDs, (2) Original requirements, (3) Implemented changes, (4) Files modified, (5) Assets created, (6) Dependencies introduced, (7) Commits, (8) Test results, (9) Runtime verification evidence, (10) Before-and-after comparisons, (11) Cross-system dependencies, (12) Remaining risks, (13) Known limitations, and (14) Findings not completed.

---

## 3. Wave-by-Wave Execution Plan

### Wave 0: Studio Control Plane, Baseline Harnesses & Audit Preservation
- **Active Agents**: `release-ev`, `integration-arch`, `qa-lead` (plus initial verification docs from `gameplay-dir`, `graphics-dir`, `audio-dir`, `perf-arch`, `ui-input`, `tech-art`, `mission-world`).
- **Deliverables**:
  - `release-ev`: Preserves all 4 source audit packages under `docs/`; authors `PROGRAM-CHARTER.md`, `SOURCE-AUDIT-REGISTER.md`, `MASTER-FINDINGS.json` (`124` entries), `IMPLEMENTATION-STATUS.md`, and `dev/validate-master-findings.mjs`.
  - `integration-arch`: Authors `SYSTEM-CONTRACTS.md`, `DEPENDENCY-GRAPH.md`, `SWARM-OWNERSHIP.md`, `MASTER-IMPLEMENTATION-PLAN.md`, and `DECISION-LOG.md`.
  - `qa-lead`: Builds `tests/campaign-production-smoke.mjs` (`missionOverhaul: true`), records unmasked baseline defects on `4d15f59` (`evidence/wave0-baseline-qa.*`), and authors `ACCEPTANCE-MATRIX.md`.
  - `mission-world`: Authors 10-stage `MISSION-REALIZATION-MATRIX.md`.
- **Wave 0 Exit Gate**: `dev/validate-master-findings.mjs` passes (`124/124` IDs, `0` long dashes); Wave 0 control docs merged onto `codex/nc-studio-transformation-20261125`.

---

### Wave 1: P0 Truth, Render/Audio/Memory Correctness, Input Parity & Pipeline Gates (`33` Findings)
- **Work Packages**:
  - **`WP-01` (`gameplay-dir`)**: `GAME-01` (`missionOverhaul: true` smoke compatibility), `GAME-02` (Sling-Load spawn arming `> 22 m` or `>= 12 s`), `GAME-03` (`>= 5.0 m` safe altitude corridor invariant & Stage 9 Borealis EMP/flak/icing fix), `GAME-04` (`specializations` in `FlightGame` + `rocketDamageMult` in `salvo-lock.js` + `cabinCapacity` unification).
  - **`WP-02` (`ui-input` + `perf-arch`)**: `GAME-05` (`#touch-suppress` Coolant `>= 44x44 px` + Gamepad `climb`/`descend`/`suppress`), `HudNotificationQueue` (`src/hud-notifications.js` foundation for `GAME-06`), `GFX-033` (Settings modal sticky-footer scroll fix), `GAME-26` + `GFX-035` (complete repo scrub of `U+2013`/`U+2014`/`U+2015`), `PERF-008` (clear discrete edge triggers after sub-step 0 in `main.js`).
  - **`WP-03` (`graphics-dir`)**: `GFX-036` (copy opaque depth to `sceneDepthTex` fixing `?highEffects=1` horizontal banding), `GFX-006` (remove forward double tone-mapping before `EffectComposer` AgX), `GFX-001` (`>= 0.50 m` seabed/flood trough clearance + subdivided shoreline foam), `GFX-003` (domain-warped FBM canal ripples + `1024px` High Reflector), `GFX-029` (Stage 10 cracked lava shader + depth-softened plumes replacing flat orange triangle spikes).
  - **`WP-04` (`graphics-dir` + `tech-art` + `mission-world`)**: `GFX-002` (preserve indexed `BufferGeometry` + `>= 24`-sided cliffs/icebergs), `GFX-005` (retire untextured `CylinderGeometry` towers & box fuel tanks), `GFX-012` (purge flat `BoxGeometry` window squares over Gothic/PBR facades), `GFX-018` (replace UFO saucer shield drones & raw cyan cones with military-SAR UAVs).
  - **`WP-05` (`audio-dir`)**: `SND-001` (`rotorBus -> aircraftBus -> sfxBus`), `SND-003` (unpaused `playUi()` fixing `endlessDraft`/`perkPicked`), `SND-004` (`water_splash.ogg` + `blackoutRing`), `SND-005` (mono-safe `sam_lock_alert.ogg`, `Side/Mid <= -4.0 dB`), `SND-006` (mission-scale pitch-locked stingers), `SND-007` (`distance < 2 m` `PannerNode` bypass + single attenuation + `16`-voice `_oneShots` cap), `SND-008` (post-EQ Opus loop wrap `<= 0.015`, `-1.5 dBTP` brickwall limiter, single `-2.5 dB` 520 Hz pocket).
  - **`WP-06` (`perf-arch`)**: `PERF-001` (`checkShaderErrors = Boolean(import.meta.env?.DEV)` + `compileAsync` prewarm), `PERF-002` (`csm-shadows.js` `'dispose'` listener + envRT/texture cleanup), `PERF-003` (non-MSAA `renderTarget2` + HiDPI internal pixel cap), `PERF-005` (`30 Hz` Reflector + `REFLECTION_SKIP_LAYER`), `PERF-010` (`_radarBg` cached static minimap canvas), plus `dev/perf-budget-gate.mjs`.
  - **`WP-07` (`tech-art`)**: `GFX-039` (`@gltf-transform/cli` + `meshoptimizer` + `toktx` pipeline), `GFX-019` (re-encode all `36` `-orm.ktx2` maps from ETC1S to UASTC), `GFX-040` (`dev/validate-assets.mjs` + CI header tests).
- **Wave 1 Exit Gate**:
  - Merge sequence `Steps 1..7` (`SWARM-OWNERSHIP.md` Section 3.2) green on `codex/nc-studio-transformation-20261125`.
  - `npm test`, `npm run build`, `dev/validate-assets.mjs`, `dev/perf-budget-gate.mjs`, and `campaign-smoke.mjs` (`missionOverhaul: true`, 60/60 runs) pass 100%.
  - Verified: `0` ETC1S `-orm.ktx2` files, `0` `?highEffects=1` depth-feedback stripes, `0` frames `> 50 ms` after `t = 2 s` on Stage 1/7 High, 6-stage heap growth `<= +30 MiB`, live Chromium bus isolation `>= -35 dBFS` flight audio when `Ambience = 0%`, and `0` banned long dashes.

---

### Wave 2: Cross-Discipline Set-Piece Wiring, 100% Audio Coverage, Acoustic Bank v2 & 5-Tier Scalability (`27` Findings)
- **Work Packages**:
  - **`WP-08` (`mission-world` + `ui-input` + `graphics-dir`)**: `GAME-11` (`earlyMissionSlice`/`lateMissionSlice` alias + `#mission-mechanic-card`), `GAME-07` (Stage 7 rising 3D floodwater tracking `floodCrestY`), `GAME-08` (Stage 4 Canyon `samLock` merge + missile launch), `GAME-09` (Stage 2 `1.45x` Runaway Express clock + barricade bonus), `GAME-10` (Stage 5 default-on Swinging Gondola + pendulum sway).
  - **`WP-09` (`gameplay-dir` + `mission-world` + `graphics-dir`)**: `GAME-12` (Stage 1 instant `autoStart=true` fresh launch + milestone cues + `4-6`/`0/4` copy fix), `GAME-13` (3D Forward Extraction Vessels + floating `[H]` + radar square on Stages 1, 2, 3, 5, 7), `GAME-14` (`storm_surge` Stage 10 unlock gate + `1.25x`/`1.2x`/`1.4x` multipliers), plus 3D slung cargo pod mesh completing `GAME-02`.
  - **`WP-10` (`audio-dir` + `integration-arch`)**: `SND-002` (declarative `EVENT_AUDIO_MAP` + `tests/audio-coverage.test.mjs`), `SND-017` (12 core silent tactical/hazard events), `SND-018` (all 22 `WP-10`/`WP-11` scripted stage set-piece events).
  - **`WP-11` (`audio-dir`)**: `SND-009` (`SF-12` zero rotor bleed + jet/turboprop identity), `SND-010` (startup spool, shutdown coastdown, `< 35%` HP rotor stutter), `SND-011` (`Spk180 >= -3.2 dB` harmonic exciter + brass `boss_horn.ogg`), `SND-012` (velvet-noise `rain_ambience_loop.ogg`), `SND-013` (Niko `20mm` vs Kyrie `e.rail` vs Keystone weapons), `SND-014` (`<= 2` vehicle proximity emitters + interceptor Doppler), `SND-015` (seamless `winch_hoist.ogg` + Skyhook latch), `SND-016` (dry crack/sub explosion split + `shieldHit` ping).
  - **`WP-12` (`perf-arch` + `tech-art`)**: `PERF-004` (5-tier presets with `Balanced` >= 60 FPS on Intel `DEV_7D67`, `pointer:coarse && hover:none` fix, bidirectional `AdaptiveQuality`), `GFX-020` + `PERF-006` (KTX2 UASTC+Zstd for all `113` remaining `gp01`/`src` WebPs), `PERF-007` (`EXT_meshopt_compression` on all `70` GLBs + drop `gp01-assets.js` `toNonIndexed()`), `PERF-009` (`AbortController` retry listener fix + secondary `+117` texture leak closure), `PERF-011` (remove `1200 ms` Hangar WebGL boot delay -> warm `deckReadyMs <= 650 ms`), `PERF-012` (decouple dynamic `carMeshes` from static `box:*` batches), `PERF-021` (fix `390x844 DPR 3` mobile portrait startup exceptions).
- **Wave 2 Exit Gate**:
  - All 10 stage set-pieces visually, mechanically, and audibly active in Playwright + headless smoke runs (`0` silent `emit()` events outside allowlist).
  - `70/70` GLBs carry `EXT_meshopt_compression`; `100%` `>128px` runtime textures resolve to `.ktx2` (`<= 180 MiB` texture VRAM); `20x` retry listener drift `=== 0`; Intel `DEV_7D67` `720p Balanced` `>= 60 FPS` avg.

---

### Wave 3: Core Experience Transformation - Sortie Director, Unified Bosses, Metric World & Sky/Soundscapes (`25` Findings)
- **Work Packages**:
  - **`WP-13` (`gameplay-dir` + `graphics-dir` + `mission-world`)**: `GAME-06` (`src/sortie-director.js` enforcing `maxConcurrentCrises = 1`, `>= 18 s` spacing, `0` toast overwrites `< 2.5 s`), `GAME-15` (unified 10-boss 3D ground telegraphs + varied environmental shield breaks across Stages 1-10), `GAME-16` (animated waving roof survivors decrementing on partial board + ascending hoist basket + `?renderer=2d` winch tether), `GAME-17` (18px 3D cursor aim-lock halo + armor/crit spark crunch + telegraphed patrol dive pairs).
  - **`WP-14` (`tech-art` + `graphics-dir` + `mission-world`)**: `GFX-008` (3-4 semantic PBR materials per hero GP01 craft), `GFX-009` (`18-32 m` urban footprints, `14-42 m` heights), `GFX-010` (`1:1` metric vessels `22-28 m`, vehicles `4.5-9.5 m`, survivors `1.80 m`), `GFX-011` (`6k-14k`-tri `24-45 m` hero landmarks), `GFX-013` (Cycles PBR rooftop kitbash replacing cyan AC cubes), `GFX-014` (`applyAlbedo: true` terrain PBR), `GFX-015` + `GFX-016` (unified wind-animated `foliage-cards.js` with scale/tint jitter & snow caps), `GFX-017` (world-space triplanar cliff strata), `GFX-023` (RPM-faded swept rotor blur disc), `GFX-024` (sharp Fresnel hex rim shield `center alpha <= 0.04`), `GFX-038` (`TEXCOORD_1` lightmap UVs + `LOD0/LOD1` landmark chains).
  - **`WP-15` (`graphics-dir` + `tech-art`)**: `GFX-004` (matched sky dome <-> PMREM IBL reflections, `deltaE <= 8`), `GFX-007` (`hdrProbeStatus === 'ready'` under `reviewsHighEffects`), `GFX-021` (seamless 2:1 `360deg` equirectangular skies + billboard cloud deck), `GFX-022` (Hemisphere/Sun/Fog contrast rebalance curing Stage 5/9 whiteout, `P95/P05 >= 9.0x`).
  - **`WP-16` (`audio-dir`)**: `GAME-23` (3-tier crisis priority ducking), `SND-019` (spatial ambient beds for Stages 1, 3, 4, 6, 9), `SND-020` (altitude/gust-reactive storm beds, `LRA >= 3.0 LU`), `SND-021` (`1.2 s` Afterlight blackout slump + `250 ms` vacuum + distant `< 1.6 kHz` sirens), `SND-022` (avionics UI micro-sounds + Settings slider bus preview).
- **Wave 3 Exit Gate**:
  - All 10 bosses emit non-null 3D ground telegraphs; `maxConcurrentCrises <= 1` verified across 60-stage smoke runs; metric bounding-box CI invariants pass (`shipLength >= 2.4 * heliLength`, `survivorHeight` in `[1.68, 1.92] m`); Stage 5 & 9 Rec.709 `DR >= 9.0x`.

---

### Wave 4: Studio Polish - Fixed-Wing & Co-Pilot Soul, Sampled Score, Physical VFX, HUD & Frame-Pacing (`27` Findings)
- **Work Packages**:
  - **`WP-17` (`gameplay-dir` + `mission-world` + `tech-art` + `graphics-dir`)**: `GAME-18` (Airplane `computeArenaSoftBank` + low-pass FARP/Sling capture at `>= 25 m/s`), `GAME-19` (Niko <-> Kyrie inverse wingmate co-pilot banter & `<= 10%` passives), `GAME-20` (4 distinct campaign win-condition templates preserving `75` total rescues), `GAME-21` (`[G]/[B]` onboarding + visible 3D strike beam & PD dome), `GAME-24` (3D rank upgrade pods on Hangar/flight aircraft + visual debrief medal bars).
  - **`WP-18` (`audio-dir`)**: `SND-023` (`mission.musicFamily` 5 harmonic suites `76-126 BPM` + Hangar Nocturne + Victory Finale), `SND-024` (`~750 KiB` dry CC0/Apache-2.0 Opus multi-sampled stems keeping core bundle `<= 1.60 MiB`, `LRA 5.5-9.0 LU`), `SND-025` (`0.8 s` pre-boss silence drop + post-rescue solo exhale), `SND-026` (10 distinct boss sonic signatures & phase-shift stingers).
  - **`WP-19` (`graphics-dir`)**: `GFX-025` (terrain-projected hazard/telegraph decals), `GFX-026` (4-segment damped winch cable lag + `SF-12` control surfaces), `GFX-027` (depth-softened searchlight cones + low-hover spray), `GFX-028` (bokeh snowflake sprites + Rain rooftop puddles), `GFX-037` (`?autostart=1` camera snap + `hitFlash === 0` spawn guard), `GFX-042` (`0-1.2 m` damp tidal quay staining + helipad scorch decals).
  - **`WP-20` (`ui-input`)**: `GAME-22` + `GFX-030` + `GFX-031` + `GFX-032` + `GFX-034` (`<= 16%` desktop HUD, `<= 28%` mobile HUD + touch controls, 6-badge `#rescue-strip`, `8 s` `.flight-shortcuts` fade, translucent reticle-edge range ticks, `0` viewport overlaps at `1280x800`, `768x1024`, `390x844`, `844x390`).
  - **`WP-21` (`perf-arch` + `tech-art`)**: `PERF-013` (`30 Hz` CSM Cascade 2 + clutter shadow cull), `PERF-014` (`alpha` sub-tick pose interpolation for `120/144+ Hz`), `PERF-015` (`N >= 24` spatial hash + zero-alloc `game.target`), `PERF-017` (strip `138` duplicate `public/atlas/tex/*.webp` saving `2.51 MiB`), `PERF-019` (tier-scaled `32/16/8/0` dynamic lights + 3-tap distant VFX), `PERF-020` (`<= 48`-entry bounded LRU texture cache), `PERF-022` (cached/Worker `bakeShorelineSdf()` + KTX2 worker pool).
- **Wave 4 Exit Gate**:
  - `dist/` payload shrinks by `>= 2.5 MiB` (while core audio stays `<= 1.6 MiB`); desktop/mobile HUD occupancy & zero-overlap Playwright gates pass; Airplane completes FARP/Sling without stalling `< 18 m/s`; live mix `LRA` measures `5.5-9.0 LU`.

---

### Wave 5: Accessibility, Optional Comms, Golden CI Suites, Modularity & WebGPU R&D (`11` Findings)
- **Work Packages**:
  - **`WP-22` (`ui-input` + `audio-dir` + `gameplay-dir`)**: `GAME-25` (dignified Co-Pilot Assist switches + custom single-key rebinding persisted in `save-store.js`), `SND-027` (optional offline MIT `chatterbox-tts 0.1.7` VHF radio callouts `~240 KiB` behind `Radio Voice: On/Brief/Off`, paired 1:1 with `#radio-caption`, PerTh watermark disclosed), `SND-028` (`Full Theater` vs `Night/Laptop` EQ/compressor preset + `HRTF` vs `Clean Stereo` toggle).
  - **`WP-23` (`perf-arch` + `qa-lead` + `integration-arch` + `graphics-dir`)**: `PERF-016` (fix `/dev/gpu-review.html` `devTris = 1` + GPU timer queries), `PERF-018` (`ATLAS-01` RTX 3090 remediation script/runbook + automated CI perf/lifecycle workflow; note sudo gate in Section 4), `GFX-041` (deterministic Playwright `CAM-*` golden visual & Rec.709 DR gate), `SND-029` (4-Gate deterministic CI audio suite with canary failure proof), `PERF-023` (split `src/view.js` into `src/render/*` & `src/ui/*` keeping `view.js < 1,200 LOC`), `PERF-024` (unified world PBR `onBeforeCompile` composer dropping Stage 7 programs `<= 160`), `PERF-025` (smooth `0.70x-1.0x` WebGL render-scale viewport without FBO rebuild), `PERF-026` (feature-flagged `?renderer=webgpu` Three.js `WebGPURenderer` + TSL benchmark prototype on Stage 1/7).
- **Wave 5 Exit Gate**:
  - All 4 CI gates (Unit/Smoke, Visual Golden `GFX-041`, Audio 4-Gate `SND-029`, Perf/Asset Budget `PERF-017`/`PERF-018`) pass and prove fail-closed behavior against intentional canary violations (`prove-control-binds`).

---

### Wave 6: Full-Campaign Soak, Cross-Device Verification & Human Acceptance Sign-Off (`WP-24`)
- **Active Agents**: `qa-lead`, `release-ev`, `integration-arch`, supported by all domain directors.
- **Execution**:
  1. Full 10-stage campaign soak (`Stage 1 -> 10 -> 1` + `20x` retries + `5/5` `WEBGL_lose_context` cycles + `?renderer=2d` compatibility + `Rookie` Assist, `Pilot`, `Ace`, and `Storm Surge` across both Helicopter & Airplane).
  2. Hardware benchmark verification on `ASTRAEUS-01` (`RTX 5060 Ti` 1080p/1440p HiDPI + `Intel DEV_7D67` iGPU 720p Balanced) and `ATLAS-01` (`RTX 3090` if operator sudo gate applied).
  3. **`SND-030` & Subjective Playtest Gate (Operator Authority)**: Present release candidate + structured 30-minute listening & family/veteran playtest rubric to **Dan & Elisabeth** on physical reference headphones, laptop speakers, and target play devices. Do NOT mark `SND-030` `VERIFIED` before human listening sign-off.
  4. Finalize `MASTER-FINDINGS.json` (`124/124` audited with commit SHAs and runtime evidence), `IMPLEMENTATION-STATUS.md`, and `docs/studio-transformation/release/RELEASE-REPORT.md`.

---

## 4. Rollout, Monitoring, Validation & Rollback Runbook

### 4.1 Pre-Merge & Release Validation Recipe
Run from `/home/orion/.worktrees/codex/nc-studio-transformation-20261125`:
```sh
export PATH="/home/orion/.local/bin:$PATH"
npm test
node tests/campaign-smoke.mjs
node dev/validate-master-findings.mjs
node dev/validate-assets.mjs
node dev/perf-budget-gate.mjs
npm run build
rg -n '[\x{2013}\x{2014}\x{2015}]' index.html src/ public/ dev/ docs/studio-transformation/
```
*(Expected: `0` test failures, `100%` smoke pass, `124/124` valid ledger entries, `0` asset/budget violations, clean `dist/` build, and `0` long-dash matches.)*

### 4.2 Operator Authority Gates (Never Bypassed by Agents)
1. **ATLAS-01 Host Sudo (`PERF-018`)**: Installing OS shared libraries (`sudo npx playwright install-deps chromium`) and adding `render,video` groups (`sudo usermod -aG render,video orion`) on `ATLAS-01` requires operator sudo approval; agents prepare the exact verification script and run hardware benchmarks locally on `ASTRAEUS-01` (`RTX 5060 Ti` + `Intel DEV_7D67`) in the interim.
2. **Human Listening & Subjective Playtest Acceptance (`SND-030`, Family/Veteran UX)**: Subjective acceptance remains strictly with **Dan & Elisabeth**.
3. **Protected `main` Merge & Static Hosting Deployment**: Merging `codex/nc-studio-transformation-20261125` into `/home/orion/src/play/night-chopper` (`main`) and publishing `dist/` to `.openai/hosting.json` requires explicit operator merge/deploy authorization.

### 4.3 Monitoring & Rollback Procedure
- **Runtime Health Signals**: Zero console/page errors, `gl.getError() === 0`, `saveStatus === 'ready'` (`v7` schema compatibility), `0` steady-state frames `> 33.3 ms` (`window.__ncPerf`), and clean `webglcontextlost -> webglcontextrestored` recovery.
- **Rollback**:
  - **Per-Work-Package**: Every `WP-01`..`WP-24` lands as clean, vertical-slice commits on `codex/nc-studio-transformation-20261125` and can be reverted individually via `git revert <merge-or-slice-sha>` without corrupting `save-store.js` (`SAVE_SCHEMA_VERSION = 7` additive optional fields only).
  - **Full Program Baseline Rollback**: Baseline commit `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0-baseline-4d15f59`) remains untouched on canonical `main` until final Wave 6 operator sign-off.
