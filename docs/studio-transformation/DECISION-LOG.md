# Night Chopper: Afterlight 3D - Architectural Decision Log

**Baseline**: `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7`
**Owner**: `integration-arch` (Agent 08)

This log records the binding architectural decisions resolving cross-discipline conflicts among the Gameplay (`GAME-01..26`), Graphics (`GFX-001..042`), Audio (`SND-001..030`), and Performance (`PERF-001..026`) audits.

---

## ADR-001: `missionOverhaul: true` as the Canonical Campaign Runtime Path
- **Status**: Accepted (Wave 0 / Enforced in Wave 1 `WP-01`)
- **Findings Resolved**: `GAME-01`, `GAME-02`, `GAME-03`, `GAME-04`, `GAME-06`, `GAME-14`, `GAME-20`
- **Context & Tension**: `src/main.js` launches all Campaign, Daily, and Storm Surge sorties with `missionOverhaul: true, urgentRescues: true, hotExtraction: true`, whereas `tests/campaign-smoke.mjs` ran `60/60` simulations with `missionOverhaul: false`. This allowed Tick-1 sling-load hijacks (`GAME-02`), Stage 9 altitude traps (`GAME-03`), unwired stage slices (`GAME-07..11`), and alert overload (`GAME-06`) to ship under green tests.
- **Decision**:
  1. `missionOverhaul: true` (paired with `urgentRescues: true`, `hotExtraction: true`, `fromInputController: true`, and active `specializations`) is the **canonical campaign runtime path**.
  2. `tests/campaign-smoke.mjs` (and `tests/campaign-production-smoke.mjs`) MUST run full 10-stage x 2-aircraft x difficulty sweeps on `missionOverhaul: true` as the primary gate, retaining a lightweight `missionOverhaul: false` pass only to guard Endless / minimal unit-test backward compatibility.
- **Consequences**: Every simulation invariant (`>= 5.0 m` safe altitude corridor, `0` frame-1 sling loads, `maxConcurrentCrises <= 1`, `75` total rescues) is enforced continuously against the actual shipped game.

---

## ADR-002: Incremental Three.js WebGL2 Modernization Over Engine Rewrite; Opt-In WebGPU R&D Only
- **Status**: Accepted (Wave 0 / Executed across Waves 1-5)
- **Findings Resolved**: `GFX-006`, `GFX-036`, `PERF-001`..`PERF-003`, `PERF-023`..`PERF-026`
- **Context & Tension**: Audit D measured severe `1% low FPS` drops (`7.6-42 FPS`), `2.7 s` shader stalls, `+181 MiB` cross-stage heap leaks, and `3,156 LOC` coupling in `src/view.js`, raising the question of rewriting on a new engine (Babylon/PlayCanvas/WASM) or switching immediately to Three.js `WebGPURenderer` + TSL.
- **Decision**:
  1. **Reject full engine rewrite**: `FlightGame` (`src/game.js`) already runs headless in `58.9 us/tick` with `604` passing deterministic unit tests.
  2. **Keep Three.js (`^0.180.0`) `WebGLRenderer` (WebGL2) + `?renderer=2d` (`SoftwareRenderer`) as the universal production renderers** across desktop, Intel iGPU, iOS Safari, Android, and headless CI.
  3. **Modularize incrementally in Wave 5 (`PERF-023`, `PERF-024`)** once P0-P2 WebGL2 fixes stabilize, and ship `WebGPURenderer` + TSL strictly as an **opt-in `?renderer=webgpu` R&D prototype (`PERF-026`)** in Wave 5 without risking WebGL2 parity.
- **Consequences**: Zero throwaway rewrites; immediate `50-75%` frame-time tail and VRAM improvements in Wave 1 via proven Exp A/B patches.

---

## ADR-003: Reconciling Graphics Post-Processing, Shadows & Water Reflections Against GPU/VRAM Budgets
- **Status**: Accepted (Wave 0 / Executed in `WP-03`, `WP-06`, `WP-12`, `WP-21`)
- **Findings Resolved**: `GFX-001`, `GFX-003`, `GFX-006`, `GFX-008`, `GFX-011`, `GFX-029`, `GFX-036` vs `PERF-001`, `PERF-002`, `PERF-003`, `PERF-004`, `PERF-005`, `PERF-013`, `PERF-019`
- **Context & Tension**: Audit B requests a dedicated opaque-depth copy pass (`GFX-036`, `+0.20 ms`), `180x180` subdivided ocean (`GFX-001`, `+0.35 ms`), `1024px` planar `Reflector` (`GFX-003`, `+0.45 ms`), 3-4 material splits on hero airframes (`GFX-008`, `+3 draws`), and `6k-14k`-tri landmarks (`GFX-011`), while Audit D caps `High` at `<= 400 p50 / 520 p95` draws, `<= 420 MiB` VRAM, and `Balanced` iGPU at `<= 250` draws / `>= 60 FPS`.
- **Decision**:
  1. **Fund visual upgrades out of reclaimed waste first**: Non-MSAA `composer.renderTarget2` + HiDPI pixel caps (`PERF-003`) reclaim `-224.45 MiB` VRAM and `-18%` GPU time; full KTX2 UASTC+Zstd (`PERF-006`/`GFX-020`) reclaims `~250-300 MiB` RGBA8 VRAM; `checkShaderErrors = false` + `compileAsync` (`PERF-001`) eliminates multi-second CPU stalls.
  2. **Planar Water Reflector Compromise (`GFX-003` + `PERF-005`)**: Upgrade `Reflector` resolution to `1024px` ONLY on `Ultra`/`High`, **throttle update cadence from `60 Hz` to `30 Hz`**, and exclude VFX/stars/street-cars/rings in `O(1)` via `REFLECTION_SKIP_LAYER = 2` (`-25` draws/pass). Set `Balanced` to `256px @ 15 Hz` and `Performance`/`Low-Power` to `0 Hz` (analytic Fresnel + PMREM sky reflection).
  3. **Depth Copy Pass (`GFX-036`)**: Mandatory on tiers where `uDepthTex` consumers (`DepthAoPass`, `ContactShadowPass`, soft water/VFX) are enabled (`Ultra`/`High`); bypassed on `Balanced`/`Performance`/`Low-Power` where analytic shoreline SDF (`uShoreTex`) handles water edge foam at `0` extra FBO cost.
  4. **Shadow & Light Scaling (`PERF-013`, `PERF-019`)**: Update outer CSM Cascade 2 at `30 Hz`, cull sub-`2 m` clutter from shadow maps, and tier-gate `MAX_DYNAMIC_LIGHTS` (`32 / 16 / 8 / 0`).
- **Consequences**: Desktop `High`/`Ultra` achieves full studio visual fidelity within `<= 400` p50 draws and `<= 420 MiB` VRAM, while Intel `DEV_7D67` `Balanced` climbs from `22-38 FPS` to `>= 60 FPS` without stripping shadows, bloom, or water reflections.

---

## ADR-004: Single Sortie Director & 4-Tier HUD Notification Priority Architecture
- **Status**: Accepted (Wave 0 / Foundation in `WP-02`, Slice Card in `WP-08`, Director in `WP-13`, Layout in `WP-20`)
- **Findings Resolved**: `GAME-06`, `GAME-11`, `GAME-12`, `GAME-22`, `GFX-030`, `GFX-031`, `GFX-032`, `GFX-034`, `SND-027`, `PERF-023`
- **Context & Tension**: Four uncoordinated simulation layers (`game.js`, `mission-overhaul.js`, `mission-expansion.js`, `missions-*`) emit `6-11` interrupting alerts in `45 s` into one overwritten `#toast` node while `#rescue-strip` wraps `18+` badges across `38.25%` of desktop screen area (`> 55%` on mobile).
- **Decision**:
  1. Separate HUD telemetry into **four non-competing channels**:
     - `#toast` driven exclusively by `HudNotificationQueue` (`P0_SURVIVAL > P1_MISSION_CRITICAL > P2_TACTICAL_REWARD > P3_AMBIENT_CHATTER`, `>= 2.5 s` dwell, zero lower-priority overwrites).
     - `#mission-mechanic-card` driven by `getMissionSliceHudState(game)` (`GAME-11`, max `56 px` height) for continuous stage meters (Flood Crest, Tender %, Gate/SAM status).
     - Compact `#rescue-strip` (`<= 6` persistent indicators, `< 48 px` height, desktop HUD `<= 16%`, mobile HUD+touch `<= 28%`).
     - `#radio-caption` paired 1:1 with `AudioEngine` radio voice queue (`SND-027`).
  2. Upstream in simulation, `SortieDirector` (`src/sortie-director.js`) caps active optional side crises at `maxConcurrentCrises = 1` with `>= 18 s` spacing and mutes `altWeatherShift` during active boss fights.
- **Consequences**: Zero alert clobbering, calm readable *Kishotenketsu* sortie pacing, zero `390x844` mobile clipping, and zero per-frame DOM layout thrashing.

---

## ADR-005: 4-Bus Audio Routing (`aircraftBus -> sfxBus`), Limiter Safety & Hybrid Opus Budget
- **Status**: Accepted (Wave 0 / Executed in `WP-05`, `WP-10`, `WP-11`, `WP-16`, `WP-18`, `WP-22`)
- **Findings Resolved**: `SND-001`..`SND-008`, `SND-011`, `SND-023`..`SND-028`, `GAME-23`
- **Context & Tension**: `rotorBus` was wired into `ambienceBus` (`ambienceDuckGain`), muting the player's helicopter when `Ambience = 0%` and pumping engine volume `-5 dB` on every warning (`SND-001`), while `GAME-23` asked for crisis priority ducking so warnings cut through rotor noise. Meanwhile, `SND-024` and `SND-027` proposed new sampled music stems and VHF voice packs that must respect Audit D's memory/network budgets.
- **Decision**:
  1. **Bus Routing**: Keep the 4 user-facing volume sliders (`Master`, `Music`, `SFX`, `Ambience`), route `rotorBus -> aircraftBus -> sfxBus` (matching the UI label `"Weapons, engines and alerts"`), and keep `weatherBus` + biome beds on `ambienceBus`.
  2. **Non-Pumping Crisis Ducking (`SND-001` + `GAME-23`)**: P0/P1 survival alerts duck `musicDuckGain` (`-3.5 dB`), `ambienceDuckGain` (`-5.0 dB`), and a gentle midrange dynamic EQ dip (`-2.5 dB @ 1.4 kHz`, never full-band gain pumping) on `aircraftBus` so RWR/GPWS warnings cut cleanly through rotor harmonics while engine power feels rock-solid.
  3. **Master Limiter & Polyphony Budgets**: Add a post-compressor brickwall safety limiter (`-1.5 dBFS`, `20:1`, `1 ms` attack), cap `AcousticSampleBank._oneShots` at `16` voices (exempting P0 survival alerts from voice stealing), cap ambient vehicle proximity loops at `2`, and enforce **`<= 1.60 MiB` core Opus disk budget** (`~680 KiB` SFX/loops + `~750 KiB` music stems = `~1.43 MiB`) plus **`<= 240 KiB` optional lazy-loaded MIT `chatterbox-tts` radio pack** (skipped completely when `radioVoice === 'off'`).
- **Consequences**: Clean bus isolation, mono-safe survival alerts (`Side/Mid <= -4 dB`), `LRA 5.5-9.0 LU` cinematic music score, `Spk180 >= -3.2 dB` laptop speaker translation, and `<= 12 MiB` decoded PCM RAM.

---

## ADR-006: Universal KTX2 (UASTC Data Maps + Zstd), Indexed Meshopt GLBs & Phased WebP De-Duplication
- **Status**: Accepted (Wave 0 / Executed in `WP-04`, `WP-07`, `WP-12`, `WP-21`)
- **Findings Resolved**: `GFX-002`, `GFX-019`, `GFX-020`, `GFX-038`, `GFX-039`, `GFX-040`, `PERF-002`, `PERF-006`, `PERF-007`, `PERF-009`, `PERF-017`, `PERF-020`
- **Context & Tension**: `36` `-orm.ktx2` files used lossy ETC1S (`GFX-019`), `113` WebPs lacked KTX2 (`GFX-020`/`PERF-006`), `gp01-assets.js` expanded indexed GLBs via `toNonIndexed()` (`PERF-007`), `dist/` shipped `2.51 MiB` of duplicated `.webp`s (`PERF-017`), and `atlas-pbr.js` eagerly evicted textures at `refs === 0` (`PERF-020`).
- **Decision**:
  1. Encode ALL `-orm`, `-normal`, and 6-way VFX directional maps as **UASTC + Zstd** (`NoColorSpace`); encode albedo/sky maps as UASTC or high-quality ETC1S (`SRGBColorSpace`).
  2. Preprocess all `70` GLBs with `@gltf-transform/cli` / `meshoptimizer` (`EXT_meshopt_compression` + `KHR_mesh_quantization` + MikkTSpace tangents) and delete runtime `toNonIndexed()`.
  3. **Sequence Safeguards**:
     - Strip duplicated `public/atlas/tex/*.webp` from `dist/` (`PERF-017`) ONLY in Wave 4 **after** Wave 2 (`PERF-006`) verifies zero-404 universal KTX2 Basis WASM transcoding across hardware and software backends.
     - Enable the `<= 48`-entry bounded LRU cache in `atlas-pbr.js` (`PERF-020`) ONLY in Wave 4 **after** Wave 1/2 (`PERF-002`, `PERF-009`) prove true zero-leak mission teardown, so intentional LRU retention never masks a resource leak.
- **Consequences**: Cuts GPU texture VRAM by `~75%` (`< 180 MiB`), shrinks `dist/` by `-2.51 MiB`, and eliminates retry transcode spikes safely.

---

## ADR-007: True `1 WU = 1.0 m` Metric World Scale & Humanized Rescue Without Giant Scaling
- **Status**: Accepted (Wave 0 / Executed in `WP-09`, `WP-13`, `WP-14`, `WP-20`)
- **Findings Resolved**: `GFX-009`, `GFX-010`, `GFX-011`, `GFX-032`, `GAME-02`, `GAME-13`, `GAME-16`
- **Context & Tension**: `sizeDeckCrew()` (`src/view.js:2534`) scaled `1.75 m` survivors up to `2.8x` (`4.9 m` giants) for high-altitude visibility while naval cutters measured `7.90 m` (shorter than the `7.95 m` helicopter) and urban blocks measured `13x13 m` (`GFX-009`, `GFX-010`). Simultaneously, `GAME-16` demanded stronger human survivor presence and hoist drama.
- **Decision**:
  1. Enforce strict **`1 WU = 1.0 m` physical scale**: naval cutters/barges `22-28 m` (including Forward Extraction Vessels `GAME-13`), trucks/sedans `4.5-9.5 m`, urban rescue footprints `18-32 m` (`14-42 m` tall), hero monuments `24-45 m`, and human survivors locked in **`[1.68, 1.92] m` (`1.80 m` nominal)**.
  2. Retire `sizeDeckCrew()` giant scaling: solve **long-range (> 40 m) readability** via bright hi-vis SAR strobes, colored flare smoke plumes, and clean reticle-edge ticks (`GFX-010`, `GFX-032`), and deliver **close-range (< 35 m) emotional warmth** via waving multi-survivor roof animations, step-by-step partial boarding counts, and an ascending hoist basket along the damped winch cable (`GAME-16`, `GFX-026`).
- **Consequences**: Cohesive studio-grade miniature/diorama proportions from vista altitudes down to low-hover closeups without losing target readability for younger players.

---

## ADR-008: Main-Thread `60 Hz` Deterministic Simulation + Render `alpha` Interpolation + Selective Worker Offload
- **Status**: Accepted (Wave 0 / Executed in `WP-02`, `WP-21`)
- **Findings Resolved**: `PERF-008`, `PERF-014`, `PERF-015`, `PERF-022`
- **Context & Tension**: Moving `FlightGame` into a Web Worker would complicate synchronous tests and event draining while saving `< 0.1 ms` (`0.36%` of frame budget), whereas `120/144 Hz` monitors suffer `60 Hz` cadence judder and `bakeShorelineSdf()` stalls mission load by `15-40 ms` on the UI thread.
- **Decision**:
  1. Keep `FlightGame.tick(1/60)` synchronous on the main thread, accelerating `obstacles.length >= 24` queries via an in-object 2D spatial grid built in `setObstacles()` (`PERF-015`, zero `WeakMap` overhead on sparse arenas).
  2. Interpolate visual transforms in `FlightView` using `alpha = clamp(accumulator * 60, 0, 1)` (`PERF-014`) after fixing discrete edge-trigger replay (`PERF-008`).
  3. Reserve Web Workers for heavy asynchronous data work: Basis WASM KTX2 transcoding (`Math.min(4, hardwareConcurrency / 2)` workers) and cached/worker `bakeShorelineSdf()` (`PERF-022`).
- **Consequences**: Preserves 100% deterministic unit/smoke test simplicity while delivering butter-smooth `120/144+ Hz` visuals and hitch-free stage transitions.

---

## ADR-009: Mandatory `>= 5.0 m` Uninterrupted Safe Altitude Corridor Invariant
- **Status**: Accepted (Wave 0 / Enforced in Wave 1 `WP-01`)
- **Findings Resolved**: `GAME-01`, `GAME-03`, `GAME-08`, `GAME-15`
- **Context & Tension**: Stage 9 Borealis EMP instructed players to climb `> 27 m` directly into `> 23 m` wing icing and `> 24 m` flak batteries, while global `altWeatherShift` could demand `< 22 m` or `> 18 m` regardless of active terrain, flood, or boss lanes.
- **Decision**: Establish a hard cross-stage simulation invariant: on every tick, subtracting all active altitude hazards from `[limits.min, limits.max]` MUST leave a contiguous safe band of **`>= 5.0 m`**, and Stage 9 EMP counterplay routes cleanly to an unobstructed arctic low-cover band (or suppresses flak/icing during high-corridor windows) while `altWeatherShift` yields to active boss/slice ceilings.
- **Consequences**: Obeying urgent HUD survival instructions is 100% fair and survivable on every stage and difficulty.

---

## ADR-010: Unified 10-Boss Telegraph & Encounter Engine
- **Status**: Accepted (Wave 0 / Executed in Wave 3 `WP-13`, Wave 4 `WP-18` & `WP-19`)
- **Findings Resolved**: `GAME-15`, `GAME-20`, `GFX-025`, `SND-026`
- **Context & Tension**: Stages 1, 6, and 10 used `nc27-boss-encounters.js` (skipping `boss.bossTelegraph`, leaving zero 3D ground danger shapes), while `mission-overhaul.js` spawned identical dual cyan relay pylons across maps.
- **Decision**: Converge `nc27-boss-encounters.js` and `boss-signatures.js` behind the single `BossTelegraphState` contract (`SYSTEM-CONTRACTS.md` Section 3.5) rendered via terrain-projected decals (`GFX-025`), paired with 10 distinct per-boss sonic motifs (`SND-026`) and varied environmental shield-break mechanics (no two consecutive stages sharing identical dual-pylon loops).
- **Consequences**: Consistent spatial readability, fair `Core Open` punish windows, and memorable boss identity on all 10 campaign missions.

---

## ADR-011: 5-Tier Quality Presets, Coarse-Pointer Disambiguation & Bidirectional Adaptive Quality
- **Status**: Accepted (Wave 0 / Executed in Wave 2 `WP-12`, Wave 5 `WP-23`)
- **Findings Resolved**: `PERF-004`, `PERF-021`, `PERF-025`
- **Context & Tension**: `matchMedia('(pointer:coarse)')` forced touchscreen Windows laptops with discrete RTX GPUs into `'low'`, `AdaptiveQuality` ratcheted permanently downward on startup shader compile frames, and Intel `DEV_7D67` iGPU had no middle ground between `22 FPS` `High` and stripped `Low`.
- **Decision**: Expand internal render tiers to `ultra`, `high`, `balanced`, `performance`, and `low_power` (keeping saved preference choices backward-compatible), detect mobile/tablet touch via `pointer:coarse && hover:none` + WebGL renderer string, ignore `compiling` frames in `AdaptiveQuality`, and add bidirectional hysteresis (`>= 6 ms` deadband) plus smooth `0.70x-1.0x` viewport render scaling (`PERF-025`).
- **Consequences**: `>= 60 FPS` visual-preserving `Balanced` play on integrated GPUs, zero false desktop downgrades, and stable mobile portrait startup (`PERF-021`).

---

## ADR-012: Zero-Cost Commercial-Safe Licensing & House Typography Enforcement
- **Status**: Accepted (Wave 0 / Enforced across Waves 1-6)
- **Findings Resolved**: `GAME-26`, `GFX-035`, `GFX-039`, `SND-024`, `SND-027`, `SND-029`
- **Context & Tension**: Generative audio/3D tools carry mixed licenses (e.g., `YuE2` and `MusicGen` carry non-commercial `CC-BY-NC` weights), and shipped HTML/JS strings contained raw `U+2013` / `U+2014` characters violating Orion estate house rules.
- **Decision**:
  1. Strictly restrict all offline asset/music/voice generation and build tools to **commercial-safe licenses at `$0` cost**: MIT (`meshoptimizer`/`gltfpack`, `@gltf-transform/cli`, `chatterbox-tts 0.1.7` with PerTh watermark disclosure in `AUDIO-PROVENANCE.md`), Apache-2.0 (`Khronos KTX-Software`, `BasisU`, `ACE-Step v1-3.5B`), BSD-3-Clause (`gltf_validator`), and CC0-1.0 / first-party synthesis. Exclude `YuE2`, `MusicGen`, paid TTS APIs, and runtime CDNs.
  2. Enforce zero `U+2013` / `U+2014` / `U+2015` characters across `index.html`, `src/`, `public/`, `dev/`, and `docs/studio-transformation/` via automated CI checks.
- **Consequences**: 100% auditable commercial IP cleanliness, zero external runtime dependencies beyond `three`, and clean typographic compliance.
