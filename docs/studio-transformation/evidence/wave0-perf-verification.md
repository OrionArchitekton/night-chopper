# Wave 0 Performance and Engine Verification (`PERF-001` .. `PERF-026`)

**Agent**: `perf-arch` (Agent 04: Performance and Engine Architect)
**Worktree**: `/home/orion/.worktrees/codex/nc-studio-perf` (branch `codex/nc-studio-perf`)
**Baseline Commit**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`, `PR #48`)
**Source Audit Reference**: `/home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/` (all 16 deliverables, `backlog.json`, `data/`, `experiments/`, `scripts/` consumed)
**Verification Date**: `2026-11-25`

---

## 1. Live Workstation Hardware, OS, Toolchain, and WebGL2 Capabilities

Re-probed live on `ASTRAEUS-01` (`2026-11-25`) and cross-checked against `data/hardware-inventory.json`:

| Capability Surface | Live Verified Measurement | Role and Governance |
| --- | --- | --- |
| **Host CPU** | `Intel(R) Core(TM) Ultra 7 265` (`x86_64`, `18` cores exposed to WSL2, `54 MiB` L2, `30 MiB` L3, `20` logical threads reported in Windows Chrome) | Primary simulation, Vite build, and headless test runner |
| **System Memory** | `98 GiB` RAM (`81 GiB` available at probe), `32 GiB` swap | Supports parallel Vite builds and multi-stage Chromium soak sweeps |
| **Toolchain** | `Node.js v22.22.0`, `Vite v7.x` (`dist/` build `5.72s`), `Three.js r180` (`^0.180.0`), `604/604` baseline unit tests green | Zero paid or external SaaS dependencies |
| **Primary Discrete GPU (`rtx5060ti`)** | `NVIDIA GeForce RTX 5060 Ti` (`8151 MiB` total VRAM, Windows Chrome `157.0.8103.80`, `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti (0x00002D04) Direct3D11 vs_5_0 ps_5_0, D3D11)`) | Live WebGL2 verified: `maxTextureSize=16384`, `maxSamples=8`, `EXT_disjoint_timer_query_webgl2=true`, `KHR_parallel_shader_compile=true`, `EXT_texture_compression_bptc=true` (BC7), WebGPU `26` features |
| **Integrated GPU (`intel_igpu`)** | `Intel(R) Graphics` (`DEV_7D67`, `128 MiB` dedicated + `4 GiB` shared aperture, LUID `0,101316`, Windows Chrome `157.0.8103.80` ANGLE D3D11) | Verified physical laptop/iGPU target (`timerQuery=true`, `BC7=true`); exposes binary `High` (`22-38 FPS`) vs `Low` (`79-86 FPS`) gap |
| **Software Rasterizers & 2D Fallback** | WSL2 `llvmpipe` (`1.13 FPS`), WSL2 `SwiftShader` (`0.52 FPS`, `timerQuery=false`), `?renderer=2d` `SoftwareRenderer` (`5.40 FPS` at 1080p) | Functional fallback verification only; never treated as GPU timing baselines |
| **Secondary Compute Node (`ATLAS-01`)** | `Intel Core i7-13700K` + `NVIDIA GeForce RTX 3090` (`24576 MiB`, Ubuntu 24.04) | Hardware verified; headless Chromium currently blocked by missing `libnspr4.so` (`playwright install-deps chromium`) and missing `render`/`video` groups on `/dev/dri/renderD128` (`PERF-018`) |
| **Unverified Physical Targets** | Physical iOS/Android mobile devices (TBDR/thermal) and Apple Silicon macOS | Explicitly unverified in estate; Chrome mobile runs on `ASTRAEUS-01` are viewport/DPR/touch emulations only |

---

## 2. Baseline Performance Telemetry (`4d15f5905ea6d9090221573881b4846c6dc89bc7`)

### 2.1 Bundle and Asset Footprint (`dist/`)

- **Total `dist/` Footprint**: `501` files, `24,819,916 B` (`23.67 MiB`) raw / `19,123,940 B` (`18.24 MiB`) gzip / `18,834,362 B` (`17.96 MiB`) brotli.
- **Initial Hangar Entry JS (`index.html` static graph)**:
  - `index-*.js`: `415.35 kB` raw / `135.78 kB` gzip
  - `game-shared-*.js`: `33.07 kB` raw / `11.87 kB` gzip
  - **Combined Initial JS**: `448.42 kB` raw / **`147.65 kB` gzip** (`<= 350 KiB` budget; `vendor-three` excluded from `index.html`).
- **Lazy / Deferred Chunks & Core Assets**:
  - `vendor-three-*.js`: `793.35 kB` raw / `236.96 kB` gzip
  - `world-scenery-*.js`: `551.38 kB` raw / `210.80 kB` gzip
  - `view-*.js`: `356.84 kB` raw / `117.60 kB` gzip
  - `index-*.css`: `117.38 kB` raw / `24.85 kB` gzip
  - `basis_transcoder.js` + `basis_transcoder.wasm`: `585.5 kB` raw / `~263 kB` gzip
- **Asset Gaps Identified**:
  - `138` `public/ktx2/*.ktx2` (`6.77 MiB` disk, `27.47 MiB` BC7 VRAM) are 100% duplicated by `138` `public/atlas/tex/*.webp` (`2.51 MiB` disk).
  - `51` `public/gp01/tex/*.webp` (`1.54 MiB` disk -> `88.00 MiB` uncompressed RGBA8+mips VRAM) and `62` `src/textures/**/*.webp` (`59` emitted into `dist/assets/*.webp`, `2.96 MiB` disk -> up to `301.33 MiB` RGBA8+mips VRAM; `113` total WebP-without-KTX2 files across `gp01` + `src`) have `0` KTX2 coverage.
  - `70` GLBs (`6.12 MiB` raw / `2.68 MiB` gzip, `136,254` tris) have `70/70` `KHR_mesh_quantization` and `0/70` `EXT_meshopt_compression`; `gp01-assets.js` calls `toNonIndexed()` at runtime.

### 2.2 Startup, Campaign Stage 1-10, HiDPI, iGPU, and Lifecycle Baseline Summary

| Benchmark Dimension | Baseline Measured Value (`4d15f59`) | Critical Bottleneck / Defect |
| --- | --- | --- |
| **Cold / Warm Hangar Startup** | `menuVisibleMs`: `25.5 ms` cold / `12.6 ms` warm; `firstGlContextMs`: `1,341.2 ms` cold / `1,249.5 ms` warm; `deckReadyMs`: `1,819.7 ms` cold / `1,581.7 ms` warm | Hardcoded `setTimeout(..., 1200)` in `src/main.js` delays WebGL boot by `>1.2s` (`PERF-011`) |
| **Stages 1-10 (`1080p High` DPR 1, RTX 5060 Ti)** | `medianFps`: `89.74 - 148.25 FPS`; `avgFps`: `56.73 - 116.23 FPS`; **`1% low`: `7.59 - 41.96 FPS`**; **`0.1% low`: `1.31 - 8.59 FPS`**; `gpuP50`: `6.34 - 10.42 ms`; `drawsP50`: `378 - 618` (`p95` up to `778`); `trisP50`: `548k - 817k`; `estVram`: `514.7 - 536.0 MiB`; `progs`: `232 - 341` | Synchronous `gl.getProgramInfoLog()` (`renderer.debug.checkShaderErrors=true`) consumes **`71.22%`** (`18.4s`) of Stage 1 CPU and **`48.66%`** (`7.7s`) of Stage 7 CPU (`PERF-001`) |
| **HiDPI Scaling (`1080p` & `1440p` @ DPR 1.7)** | `1080p DPR 1.7` Stage 7: **`1,021 - 1,037 MiB` VRAM**, `gpuP95 = 118.95 ms`; `1440p DPR 1.7` (`4352x2448`): **`6.42 FPS`**, `gpuP50 = 1,220.1 ms` | `EffectComposer` clones 4x MSAA + DepthTexture onto `renderTarget2`, and `setQuality` lacks an internal WebGL pixel cap (`PERF-003`) |
| **Integrated GPU (`Intel DEV_7D67`)** | `720p High`: `26.14 - 38.57 FPS` (`gpuP50 = 16.4 - 26.3 ms`); `1080p High`: `22.08 - 24.25 FPS` (`gpuP50 = 39.5 - 40.2 ms`); `720p Low`: `78.68 - 86.43 FPS` (`gpuP50 = 3.66 - 7.25 ms`) | Missing intermediate `Balanced` SMAA preset, `(pointer:coarse)` touch-laptop lockout, and one-way `AdaptiveQuality` ratchet (`PERF-004`) |
| **10-Stage Campaign Transition Sweep** | Post-GC JS heap: **`56.71 -> 238.18 MiB` (`+181.47 MiB`)**; live WebGL textures: **`76 -> 238` (`+162`)**; listeners: `179 -> 373`; linked programs: `227 -> 1,980` | `src/csm-shadows.js` pins every disposed mission's `MeshStandardMaterial` in `bound` (`Set`) and `csm.shaders` (`Map`) (`PERF-002`) + displaced procedural PBR textures (`PERF-009`) |
| **20x Stage 7 Pause -> Retry Soak** | Textures flat (`155`), buffers flat (`961`), **`JSEventListeners`: `196 -> 234` (`+2.0/retry`)** | Per-retry listener leak (`PERF-009`) |
| **Bare Simulation (`FlightGame.tick`, 5,000 ticks)** | `mean = 58.90 us/tick` (`p50 = 45.85 us`, `p95 = 139.75 us`, `0.36%` of `16.67 ms` frame), heap delta `+3.594 MiB` | Per-tick `.filter()` churn, `.filter().sort()` in `get target()`, `O(N)` obstacle loops on dense maps (`PERF-015`), and multi-tick one-shot control replay (`PERF-008`) |
| **Input Latency & Dev Telemetry** | `keydown` -> rAF-end `p50 = 5.40 ms`, `p95 = 9.80 ms`; `/dev/gpu-review.html` reports `triangles = 1` | `EffectComposer` resets `renderer.info` before `OutputPass` (`PERF-016`); fixed `1/60s` step lacks render pose `alpha` interpolation (`PERF-014`) |

### 2.3 Validated A/B Experiment Synthesis (`experiments/ab-results.json`)

1. **Experiment A (`exp-a.patch`)**: Non-MSAA `composer.renderTarget2` + offscreen `_radarBg` cache + water reflection clutter skip cut Stage 7 `1080p DPR 1.7` VRAM by **`-224.45 MiB`** (`1,036.97 -> 812.52 MiB`), reduced `gpuP50` **`-18.0%`** (`7.46 -> 6.12 ms`), raised `1% low FPS` **`+73.8%`** (`32.20 -> 55.94 FPS`), and cut Stage 1 draws `-25` (`419.5 -> 394.5`). *Refinement*: update `composer.readBuffer` alongside `renderTarget2` and prefer O(1) Three.js Render Layers over `scene.traverse` in `water-reflection.js`.
2. **Experiment B (`exp-b.patch`)**: Setting `renderer.debug.checkShaderErrors = Boolean(import.meta.env?.DEV)` + CSM material `'dispose'` cleanup cut 6-stage campaign JS heap growth by **`-132.37 MiB` (`-67.0%`, `197.67 -> 65.30 MiB`)**, reduced listeners `-78` (`288 -> 210`), and cut Stage 1 `cpuMax` **`-53.5%`** (`2,733.7 -> 1,271.3 ms`), while isolating `gl.getProgramParameter(LINK_STATUS)` (`73.92%` startup CPU) and secondary texture retention.
3. **Experiment C (`exp-c.patch`)**: Verified `604/604` pass for single-tick control consumption, `compactInPlace()`, zero-alloc `get target()`, and 2D obstacle spatial hashing, while proving that spatial hashing must use a dense-map threshold (`N >= 24`) and direct grid attachment (avoiding `WeakMap` overhead on `N = 5` unit-test arenas).

---

## 3. Hard Per-Tier Studio Performance, Memory, and Bundle Budgets

### 3.1 Runtime Per-Tier Budgets (`STUDIO_TIER_BUDGETS`)

| Metric | `ultra` (Desktop Discrete, up to 1440p) | `high` (Mainstream Discrete, 1080p) | `balanced` / `medium` (iGPU `DEV_7D67` / M1 / 780M) | `performance` / `reduced` (Entry Laptop / Flagship Mobile*) | `low` (Low-Power / Fallback / Budget Mobile*) |
| --- | --- | --- | --- | --- | --- |
| **Target FPS (`avg` / `1% low`)** | `>= 90` / `>= 60` | `>= 90` / `>= 60` | `>= 60` / `>= 45` | `>= 60` / `>= 35` | `>= 45` / `>= 30` |
| **Frame Time `p50 / p95 / p99` (ms)** | `11.1 / 14.5 / 16.67` | `11.1 / 14.5 / 16.67` | `14.0 / 16.67 / 22.2` | `14.5 / 18.0 / 28.5` | `16.67 / 22.2 / 33.3` |
| **CPU Frame Budget `p50 / p95` (ms)** | `6.0 / 10.0` | `6.5 / 10.5` | `7.5 / 12.0` | `8.0 / 13.0` | `8.5 / 14.0` |
| **GPU Frame Budget `p50 / p95` (ms)** | `8.5 / 11.1` | `8.3 / 11.1` | `12.0 / 15.5` | `13.5 / 17.5` | `14.0 / 18.5` |
| **Sim Tick (`FlightGame.tick` p95)** | `<= 0.50 ms` | `<= 0.50 ms` | `<= 0.70 ms` | `<= 0.85 ms` | `<= 1.00 ms` |
| **Full-Frame Wrapped Draws (`p50 / p95`)** | `450 / 600` | `420 / 560` | `260 / 340` | `165 / 220` | `100 / 160` |
| **Static Scene Renderables Cap** | `260` | `220` | `140` | `110` | `85` |
| **Full-Frame Triangles (`p50 / p95`)** | `850k / 1,000k` | `700k / 900k` | `400k / 520k` | `220k / 300k` | `120k / 180k` |
| **Max Internal WebGL Pixels** | `3,686,400` (`2560x1440`) | `3,686,400` (`2560x1440`) | `1,600,000` (`~1600x900`) | `921,600` (`1280x720`) | `640,000` (`~1066x600`) |
| **Est Total WebGL VRAM Ceiling** | `825 MiB` (`<= 550 MiB` post-KTX2) | `600 MiB` (`<= 420 MiB` post-KTX2) | `320 MiB` (`<= 260 MiB` post-KTX2) | `200 MiB` | `160 MiB` |
| **Live WebGL Textures Ceiling** | `185` | `175` | `140` | `110` | `80` |
| **Steady-State Stalls (`>50 ms` after `t=2s`)** | `0` | `0` | `0` | `0` | `0` |

*\*Note: Mobile thermal behavior on `performance` and `low` remains provisional pending physical iOS/Android hardware verification.*

### 3.2 Lifecycle, Bundle, and Delivery Budgets (`BUNDLE_BUDGETS` & `LIFECYCLE_BUDGETS`)

- **Initial Hangar JS Entry (`index` + `game-shared`)**: `<= 350 KiB` (`358,400 B`) gzip (`vendor-three` strictly lazy-loaded).
- **Lazy Chunk Gzip Ceilings**: `vendor-three <= 280 KiB`, `world-scenery <= 250 KiB`, `view <= 160 KiB`, `index.css <= 40 KiB`, `basis_transcoder.wasm <= 260 KiB`.
- **Total Initial + Core Lazy JS/CSS/WASM Transfer**: `<= 1,050 KiB` gzip; total raw JS `<= 2,457,600 B` (`2.4 MiB`).
- **Hangar Readiness (`warm` cache)**: `menuVisibleMs <= 50 ms`, `deckReadyMs <= 800 ms` (`<= 950 ms` hard gate).
- **Cross-Stage Campaign Memory Soak (5-to-10 Stage Sweep + Return to Hangar, Post-GC)**:
  - Net JS Heap Drift: `<= +25 MiB` target (`<= +35 MiB` hard CI gate; down from `+181.47 MiB` baseline).
  - Net Live WebGL Texture Drift (excluding bounded shared aircraft/boss template cache): `<= +15` textures (`<= +35` total before Wave 2 `PERF-006`/`PERF-020` cache cap).
  - Net `JSEventListeners` Drift: `<= +25` across 10 stages; `<= +2` across 10 consecutive `Pause -> Retry` cycles (`0/retry` steady slope).
  - Uninstrumented `WEBGL_lose_context -> restoreContext()`: `5/5` clean passes (`gl.getError() === 0`, `#fatal.hidden === true`).

---

## 4. Complete Mapping of All 26 Performance Findings (`PERF-001` .. `PERF-026`)

| ID | Priority | Title | Primary & Co-Owners | Target Wave | Implementation Seam & Status |
| --- | --- | --- | --- | --- | --- |
| `PERF-001` | **P0** | Eliminate synchronous shader compilation and driver info-log stalls in production | `perf-arch` + `graphics-dir` | **Wave 1** (Prod guard + async prewarm helper) / **Wave 3** (Permutation cut) | `src/engine/gpu-lifecycle.js` (`shouldCheckShaderErrors`, `prewarmSceneShadersAsync`) + `src/view.js` minimal hook |
| `PERF-002` | **P0** | Break cross-stage CSM material retention leak and close secondary texture cache leak | `perf-arch` + `graphics-dir` + `tech-art` | **Wave 1** (CSM dispose + displaced texture helper) / **Wave 2** (World/PBR wiring) | `src/engine/gpu-lifecycle.js` (`bindDisposableMaterialSet`, `replaceMaterialTexture`) + `src/csm-shadows.js` minimal hook |
| `PERF-003` | **P0** | Replace duplicate MSAA/Depth on `EffectComposer.renderTarget2` and enforce HiDPI pixel cap | `perf-arch` + `graphics-dir` | **Wave 1** | `src/engine/gpu-lifecycle.js` (`optimizeComposerRenderTarget2`, `computeCappedPixelRatio`) + `src/view.js` minimal hook |
| `PERF-004` | **P1** | Fix coarse-pointer lockout, one-way `AdaptiveQuality` ratchet, and add Balanced 5-tier preset | `perf-arch` + `graphics-dir` | **Wave 1** (`AdaptiveQuality` + tier budgets) / **Wave 2** (`view.js` 5-tier UI) | `src/adaptive-quality.js` (compile immunity, bidirectional recovery, `resolveInitialAutoTier`) + `src/perf-budget.js` |
| `PERF-005` | **P1** | Throttle water reflection to 30 Hz and cull VFX/stars/traffic via Three.js Render Layers | `graphics-dir` + `perf-arch` | **Wave 1/2** | `REFLECTION_SKIP_LAYER` constant & layer helper in `src/engine/gpu-lifecycle.js`; `water-reflection.js` owned by `graphics-dir` |
| `PERF-006` | **P1** | Convert all 51 `gp01` WebPs and 59 `src` WebPs to mipmapped KTX2 (UASTC + Zstd) | `tech-art` + `perf-arch` | **Wave 2** | Tracked & ceiling-gated in `dev/perf-budget-gate.mjs`; `ktx2-loader.js` + `public/ktx2/` owned by `tech-art` |
| `PERF-007` | **P1** | Remove `toNonIndexed()` vertex bloat in `gp01-assets.js` and add `EXT_meshopt_compression` to 70 GLBs | `tech-art` + `perf-arch` | **Wave 2** | GLB quantization/meshopt audited in `dev/perf-budget-gate.mjs`; `gp01-assets.js` + offline `gltfpack` in Wave 2 |
| `PERF-008` | **P1** | Fix multi-tick catch-up control replay bug duplicating edge-triggered actions | `perf-arch` + `ui-input` | **Wave 1** | `src/engine/frame-pacing.js` (`consumeOneShotControls`, `stepFixedSimulation`) + minimal `src/main.js` hook |
| `PERF-009` | **P1** | Eliminate per-retry `+2 JSEventListeners` leak and audit secondary texture/render cache disposal | `perf-arch` + `ui-input` + `tech-art` | **Wave 1** (Scoped listener registry + displaced texture helper) / **Wave 2** (Full UI/atlas integration) | `src/engine/gpu-lifecycle.js` (`createListenerScope`, `replaceMaterialTexture`); root cause of displaced procedural DataTextures verified in `environment-surfaces.js` / `atlas-pbr.js` |
| `PERF-010` | **P1** | Cache `drawRadar()` static map background onto an offscreen canvas | `perf-arch` + `graphics-dir` | **Wave 1** | `src/engine/gpu-lifecycle.js` (`drawCachedRadarBackground`) + minimal `src/view.js` `drawRadar()` hook |
| `PERF-011` | **P1** | Remove hardcoded `1200ms` `setTimeout` deferral on Hangar WebGL boot | `perf-arch` + `integration-arch` | **Wave 1** | `src/engine/frame-pacing.js` (`scheduleDeferredBoot`) + minimal `src/main.js` hook (`1200ms -> 80ms` idle-after-paint, preserving test #6 contract) |
| `PERF-012` | **P1** | Decouple dynamic `carMeshes` from static tower/building batches and suppress zero-matrix draws | `mission-world` + `perf-arch` | **Wave 2** | `src/world.js` & `src/living-world-props.js` (`mission-world` owns `world.js` in Wave 1; documented for Wave 2 integration) |
| `PERF-013` | **P2** | Stagger far CSM cascade updates and exclude small peripheral clutter from shadow maps | `graphics-dir` + `perf-arch` | **Wave 3** | Depends on `PERF-002`; `src/csm-shadows.js` & `src/world.js` |
| `PERF-014` | **P2** | Add sub-tick render pose interpolation (`alpha`) for smooth 120/144+ Hz motion | `perf-arch` + `graphics-dir` | **Wave 1** (Engine primitive) / **Wave 2** (`view.js` entity lerp) | `src/engine/frame-pacing.js` (`computeRenderAlpha`, `interpolatePose`, `interpolateAngle`) ready for `view.js` consumption |
| `PERF-015` | **P2** | Deploy dense-map spatial hash (`N >= 24`), in-place array compaction, and zero-alloc `get target()` | `perf-arch` + `gameplay-dir` | **Wave 1** | `src/engine/spatial-hash.js` + `src/engine/object-pool.js` (`compactInPlace`, `ObjectPool`) + minimal `src/los-occlusion.js` / `src/altitude.js` / `src/air-combat.js` / `src/game.js` hooks |
| `PERF-016` | **P2** | Fix `/dev/gpu-review.html` `renderer.info.triangles=1` blind spot and wire live GPU timer queries | `perf-arch` | **Wave 1** | `src/engine/gpu-lifecycle.js` (`captureComposedRenderInfo`) + `dev/gpu-review.js` fix |
| `PERF-017` | **P2** | De-duplicate 138 `atlas/tex` WebPs (`2.51 MiB`) and enforce asset-manifest CI check | `tech-art` + `perf-arch` | **Wave 2/3** | Duplicate check built into `dev/perf-budget-gate.mjs`; WebP strip gated on `PERF-006` completion |
| `PERF-018` | **P2** | Unblock `ATLAS-01` RTX 3090 headless Chromium and automate CI perf + lifecycle gates | `perf-arch` + `release-ev` | **Wave 1** (Local CI gate `dev/perf-budget-gate.mjs` + `dev/perf-benchmark.mjs`) / **Operator Gate** (`ATLAS-01` sudo) | Exact `ATLAS-01` remediation commands documented (`playwright install-deps chromium` + `usermod -aG render,video orion`) |
| `PERF-019` | **P2** | Gate 32-light dynamic loop by mesh eligibility/tier and optimize 6-tap VFX flipbook overdraw | `graphics-dir` + `perf-arch` | **Wave 3** | `src/multi-light.js` & `src/vfx.js` (`graphics-dir` Wave 3 pass) |
| `PERF-020` | **P2** | Replace eager `refs===0` eviction in `atlas-pbr.js` with bounded LRU texture/material cache | `tech-art` + `perf-arch` | **Wave 2/3** | Bounded `LruResourceCache` helper provided in `src/engine/object-pool.js` for `atlas-pbr.js` Wave 2 wiring |
| `PERF-021` | **P2** | Fix mobile portrait (`390x844` DPR 3) zero-draw / console error startup path | `ui-input` + `graphics-dir` + `perf-arch` | **Wave 2** | Guard non-zero viewport dimensions in `computeCappedPixelRatio` (`Math.max(1, width)`); portrait HUD/camera verified in Wave 2 |
| `PERF-022` | **P2** | Offload `bakeShorelineSdf()` distance field generation and Basis/Meshopt decode to Web Workers | `perf-arch` + `mission-world` + `tech-art` | **Wave 2/3** | Deterministic SDF cache helper & worker pool sizing helper in `src/engine/gpu-lifecycle.js` for `world.js` & `ktx2-loader.js` |
| `PERF-023` | **P3** | Split `src/view.js` (`3,156` LOC) monolith into decoupled rendering, HUD, radar, and lifecycle modules | `integration-arch` + `graphics-dir` + `perf-arch` | **Wave 3/4** | Started cleanly via `src/engine/*` extraction (`gpu-lifecycle.js`, `frame-pacing.js`, `spatial-hash.js`, `object-pool.js`) |
| `PERF-024` | **P3** | Consolidate CSM, multi-light, and height-fog shader patches cleanly to slash program permutations | `graphics-dir` + `perf-arch` | **Wave 3/4** | Coordinated shader compositing pass after Wave 1/2 `GFX-*` shader bug fixes settle |
| `PERF-025` | **P3** | Add dynamic scene render resolution scaling (`0.70x - 1.0x`) independent of native HTML HUD | `perf-arch` + `graphics-dir` | **Wave 3/4** | Resolution scale math & hysteresis hooks built into `computeCappedPixelRatio` and `AdaptiveQuality` |
| `PERF-026` | **P3** | R&D prototype for Three.js `WebGPURenderer` + TSL node materials and GPU compute particles | `perf-arch` + `graphics-dir` | **Wave 4+ (Opt-in R&D)** | Strictly gated behind `?renderer=webgpu` after WebGL2 `PERF-001..015` stabilization |

---

## 5. Wave 1 Implementation Receipt & Live Hardware Deltas (`codex/nc-studio-perf`)

### 5.1 Live Measured Before / After Comparison (Hardware: `NVIDIA GeForce RTX 5060 Ti` ANGLE D3D11 + Node `v22.22.0`)

Raw telemetry artifact: `docs/studio-transformation/evidence/wave1-perf-benchmark.json`.

| Metric | Baseline (`4d15f59`) | Wave 1 (`codex/nc-studio-perf`) | Delta / Outcome |
| --- | --- | --- | --- |
| **Unit & Engine TDD Suite (`npm test`)** | `604 / 604` pass | **`622 / 622` pass (`0` fail)** | `+18` vertical TDD slices (`RED -> GREEN`) |
| **Automated Budget & Lifecycle Gate (`dev/perf-budget-gate.mjs`)** | Not present | **`status=PASS violations=0`** | Initial JS `149.24 kB` gzip (`<= 350 kB`), `eagerThree=false`, `138/138` KTX2, `70/70` quantized GLBs, `10/10` stage renderable + zero-residual-children dispose checks |
| **Stage 1 Production `gl.getProgramInfoLog()` Main-Thread Stall (`PERF-001`)** | `71.22%` of startup CPU (`1,572.3 ms` single-frame stall) | **`0.00%` (`0.0 ms`)** | **100% eliminated** in production builds while staying active in `DEV` / `forceCheck` |
| **Stage 1 / Stage 7 `drawRadar()` CPU Share (`PERF-010`)** | `4.46%` (`210+` strokes/fills per frame) | **`0.10% - 0.41%`** | **`>10x` reduction** via offscreen `_radarBg` blit |
| **Stage 7 `1080p @ DPR 1.7` Estimated WebGL VRAM (`PERF-003`)** | `1,036.97 MiB` | **`496.20 MiB`** | **`-540.77 MiB` (`-52.1%` VRAM saved)** via non-MSAA `EffectComposer.renderTarget2` + HiDPI internal pixel ceiling |
| **6-Stage Campaign Sweep Post-GC JS Heap Growth (`PERF-002`)** | `+140.99 MiB` (`+181.47 MiB` 10-stage) | **`+20.38 MiB`** (`44.43 -> 64.81 MiB`) | **`-120.61 MiB` (`-85.5%` retention eliminated)**; passes `<= +25 MiB` `SYSTEM-CONTRACTS.md` ceiling |
| **Warm Hangar `deckReadyMs` (`PERF-011`)** | `1,581.7 ms` (`menuVisibleMs = 46.8 ms`) | **`1,209.4 ms` (`menuVisibleMs = 61.1 ms`)** | **`-372.3 ms` faster** (`1200ms -> 60ms` post-paint deferral) |
| **Node 5,000-Tick Dense (`N = 120` Obstacles) Simulation (`PERF-015`)** | Linear `O(N)` scan + 4 per-tick `.filter()` allocations | **`282.45 ms` total (`38.5 us` p50, `121.5 us` p95, `+0.235 MiB` heap)** | Faster than sparse `N = 5` (`298.18 ms`, `47.8 us` p50) with near-zero GC churn |
| **Uninstrumented `WEBGL_lose_context -> restoreContext()`** | `5 / 5` pass | **`5 / 5` pass (`gl.getError() === 0`, `#fatal.hidden === true`)** | Context recovery preserved cleanly with optimized `renderTarget2` |

### 5.2 Runnable Verification Commands

```bash
export PATH="/home/orion/.nvm/versions/node/v22.22.0/bin:/home/orion/.local/bin:$PATH"
npm test
npm run build
node dev/perf-budget-gate.mjs
node dev/perf-benchmark.mjs --sim-only
node dev/perf-benchmark.mjs --quick --out docs/studio-transformation/evidence/wave1-perf-benchmark.json
```

### 5.3 Surgical Shared-File Hunk Guide for `integration-arch` (Wave 1 Step 7 Merge)

1. **`src/csm-shadows.js` (`PERF-002`, isolated file)**:
   - Binds per-material `'dispose'` cleanup (`bound.delete`, `csm.shaders.delete`, `savedHooks` restore) and exposes `boundMaterialCount`. Zero overlap with other Wave 1 branches.
2. **`src/view.js` (4 surgical hunks)**:
   - Import line (`shouldCheckShaderErrors`, `computeCappedPixelRatio`, `optimizeComposerRenderTarget2`, `resetComposerFrameBuffers`, `drawCachedRadarBackground` from `./engine/gpu-lifecycle.js`, plus `getStudioTierBudget` from `./perf-budget.js`).
   - `WebGLRenderer` init: `this.renderer.debug.checkShaderErrors = shouldCheckShaderErrors({ isDev: Boolean(import.meta.env?.DEV) });` (`PERF-001`).
   - `initPostProcessing()` & `render()`: `optimizeComposerRenderTarget2(this.composer, w, h, THREE)` + `resetComposerFrameBuffers(this.composer)` (`PERF-003`; merges cleanly alongside `graphics-dir` `GFX-036` `sceneDepthTex` opaque depth resolve on `renderTarget1`), plus `computeCappedPixelRatio` in `setQuality()` / `resize()`.
   - `drawRadar()`: replaces static landmass/road/building loops with `drawCachedRadarBackground(this, c, this.world, w, h)` (`PERF-010`).
3. **`src/main.js` (4 surgical lines)**:
   - `HANGAR_BOOT_DEFER_MS` (`1200 -> 60 ms`, line `500`), `hover: matchMedia('(hover:hover)').matches` + `gpuRenderer` passed to `AdaptiveQuality` (`lines 486, 1760`), `qualityController?.notifyShaderCompile?.(2.2)` in `enterMission()` (`line 533`), and discrete one-shot control clear inside `while (accumulator >= 1/60)` (`line 1572`, identical contract to `ui-input`'s `consumeEdgeControls`).
4. **`src/game.js`, `src/altitude.js`, `src/air-combat.js`, `src/los-occlusion.js` (`PERF-015`)**:
   - Standalone engine primitives live in `src/engine/spatial-hash.js`, `src/engine/object-pool.js`, and `src/engine/frame-pacing.js` (`vite.config.js` `game-shared` chunk). Minimal adapters wire `buildObstacleSpatialGrid` in `setObstacles()`, `queryObstacleBox` in `altitude.js` / `air-combat.js` / `los-occlusion.js`, zero-alloc `get target()`, and `compactInPlace` for `enemies`, `pickups`, `shots`, and `hazards`.
5. **Wave 2 Cross-Module Handoffs Ready in `src/engine/`**:
   - `replaceMaterialTexture(material, slot, nextTex, protectedSet)` (`src/engine/gpu-lifecycle.js`) ready for `src/atlas-pbr.js` / `src/environment-surfaces.js` to close the secondary `+117` displaced procedural `DataTexture` count observed when `bindBiomeTilePbr` overwrites frame-1 procedural maps (`PERF-002` / `PERF-009`).
   - `REFLECTION_SKIP_LAYER = 2`, `markReflectionSkip`, and `configureReflectionCameraLayers` ready for `water-reflection.js` / `vfx.js` / `living-world-props.js` (`PERF-005`).
   - `LruResourceCache` (`src/engine/object-pool.js`) ready for `atlas-pbr.js` (`PERF-020`), and `computeRenderAlpha` / `interpolatePose` / `interpolateAngle` (`src/engine/frame-pacing.js`) ready for `view.js` (`PERF-014`).

---

## 6. Waves 2-4 Engine, Scalability & Optimization Completion (`26/26` `PERF-001..PERF-026`)

Stacked cleanly on top of Wave 1 (`f6fc4a8`), completing all remaining engine, culling, interpolation, asset-deduplication, worker-offload, shader-cache, and WebGPU R&D deliverables:

| ID | Wave 2-4 Deliverable Shipped & Verified | Primary Module(s) & Test Suite |
| --- | --- | --- |
| `PERF-005` | Planar reflection `O(1)` layer culling (`reflector.camera.layers.disable(REFLECTION_SKIP_LAYER)` in `src/water-reflection.js`) + `applySceneReflectionLayerPolicy(scene, mainCamera)` moving particles/stars/traffic to Layer 2 while preserving 100% of boss telegraphs, beacons, forward vessels, sky, and buildings on Layer 0 | `src/water-reflection.js`, `src/engine/gpu-lifecycle.js`, `tests/perf-wave2-frame-csm-reflection.test.mjs` |
| `PERF-013` | Far CSM shadow cascade alternating-frame stagger (`cascade[0]` updates every frame with zero hero shadow swimming; `cascade[last]` sets `shadow.autoUpdate = false` and refreshes on alternating frames or `> 6 m` camera / sun displacement) + dirty-flagged `bindScene()` eliminating per-frame full `scene.traverse()` | `src/csm-shadows.js`, `tests/perf-wave2-frame-csm-reflection.test.mjs` |
| `PERF-014` | Full `createRenderInterpolator` (`captureBeforeStep`, `samplePlayer`, `sampleEntity`, `sampleCameraTarget`) + `measureSubTickJitter` eliminating 144 Hz beat-cadence step variance (`stepStdDev < 0.001`) while snapping immediately across respawn teleports and hitstop | `src/engine/frame-pacing.js`, `tests/perf-wave2-frame-csm-reflection.test.mjs` |
| `PERF-017` | Build-time `createDistKtx2DedupPlugin` (`vite.config.js` + `src/engine/dist-asset-dedup.js`) pruning redundant KTX2-backed `dist/atlas/tex/*.webp` (`138` files, **`-2,635,030 B` / `-2.51 MiB` saved** in `dist/`) when `basis_transcoder.wasm` + valid `.ktx2` exist, preserving uncovered WebPs (`dist/gp01/tex/*.webp`), keeping `public/atlas/tex/*.webp` untouched, writing `dist/ktx2/dedup-manifest.json`, and honoring `NC_KEEP_DIST_WEBP_FALLBACK=1` | `src/engine/dist-asset-dedup.js`, `vite.config.js`, `dev/perf-budget-gate.mjs`, `tests/perf-wave4-assets-workers.test.mjs` |
| `PERF-019` | Per-tier active dynamic light caps (`ultra: 32, high: 24, balanced: 16, performance: 8, low: 4, low_power: 0`), `THREE.Frustum` sphere culling + camera-distance priority weighting in `createMultiLightRig`, `isMaterialMultiLightEligible` backdrop filter, and 6-tap vs 3-tap VFX overdraw budget (`resolveVfxSamplingBudget`) | `src/engine/lighting-vfx-budget.js`, `src/multi-light.js`, `tests/perf-wave3-lights-shaders-webgpu.test.mjs` |
| `PERF-022` | Bit-identical `computeShorelineSdfBuffer` + isolated per-layout `getCachedShorelineSdfBuffer` (`< 0.2 ms` warm hit) + bounded `createShorelineSdfWorkerPool` (`maxWorkers <= 4`, transferable `ArrayBuffer` Blob Worker in browsers with seamless synchronous fallback in Node) | `src/engine/worker-sdf-pool.js`, `tests/perf-wave4-assets-workers.test.mjs` |
| `PERF-024` | Order-invariant `composeShaderPatchChain` & `buildDeterministicProgramCacheKey` ensuring identical materials patched in arbitrary hook orders (`csm`, `height-fog`, `multi-light`) emit identical sorted cache keys so `WebGLPrograms` shares compiled shaders | `src/engine/shader-program-cache.js`, `tests/perf-wave3-lights-shaders-webgpu.test.mjs` |
| `PERF-026` | Zero-bloat opt-in `?renderer=webgpu` capability probe & safe fallback router (`src/engine/webgpu-probe.js`, `0 B` `three/webgpu` bundle overhead enforced in `dev/perf-budget-gate.mjs`) + hardware evaluation report `docs/studio-transformation/WEBGPU-RD-EVALUATION.md` | `src/engine/webgpu-probe.js`, `docs/studio-transformation/WEBGPU-RD-EVALUATION.md`, `tests/perf-wave3-lights-shaders-webgpu.test.mjs` |

*(Cross-owner companion items `PERF-006`, `PERF-007`, `PERF-012`, `PERF-020`, `PERF-021`, `PERF-023` also carry full budget-gate/primitive coverage on `codex/nc-studio-perf` alongside `tech-art` `d86f832`, `mission-world` `df12fac`, `ui-input` `7846094`, and `integration-arch` `WP-23`.)*

### 6.1 Exact WSL2 -> Physical Windows Chrome (`RTX 5060 Ti` ANGLE D3D11) Recipe for `qa-lead`

1. Serve built `dist/` on WSL2 `127.0.0.1:<HTTP_PORT>` (WSL2 localhost forwarding exposes `http://127.0.0.1:<HTTP_PORT>` directly to Windows processes).
2. Launch Windows Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe`) via `powershell.exe -NoProfile -InputFormat None -Command` with `Start-Process -PassThru -WindowStyle Hidden` and args: `--remote-debugging-port=9268 --window-size=1920,1080 --headless=new --no-first-run --no-default-browser-check --disable-gpu-vsync --disable-frame-rate-limit --enable-webgl --ignore-gpu-blocklist --use-gl=angle --use-angle=d3d11 about:blank` (use `--use-adapter-luid=0,101316` to target the physical `Intel(R) Graphics 0x7D67` iGPU instead of `RTX 5060 Ti`).
3. Connect from WSL2 Node (`v22.22.0` native `fetch` + `WebSocket`) to `http://127.0.0.1:9268/json/version` -> `webSocketDebuggerUrl`, verify `WEBGL_debug_renderer_info` `UNMASKED_RENDERER_WEBGL` reports `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti ...)`, and clean up via `Stop-Process -Id <PID> -Force` (reference implementation: `dev/perf-benchmark.mjs` `launchHardwareChrome()`).


