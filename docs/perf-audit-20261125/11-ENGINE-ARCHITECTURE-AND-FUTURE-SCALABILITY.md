# Deliverable 12: Engine Architecture and Future Scalability Recommendations

Night Chopper: Afterlight 3D (`v7.0.0`, `4d15f59`) demonstrates strong architectural discipline in one crucial area: **strict separation between simulation (`src/game.js`, `2,007` lines, zero Three.js imports) and presentation (`src/view.js`, `3,156` lines, plus `src/world.js`, `1,093` lines)**. Because `604` Node tests run directly against headless `FlightGame` without DOM or WebGL mocks, an engine rewrite would discard a healthy core. Instead, **targeted and incremental modernizations** eliminate today's god-object coupling and unlock multi-fold visual/gameplay headroom.

---

## 1. Architectural Assessment Across 13 Evaluation Dimensions

| Dimension | Current State | Strengths | Bottlenecks & Technical Debt | Rating |
| --- | --- | --- | --- | --- |
| **1. Module Boundaries** | Clean split `game.js` <-> `view.js`, but mega-files inside `src/` (`view.js` 3,156 LOC, `vfx.js` 2,031 LOC, `game.js` 2,007 LOC, `main.js` 1,860 LOC) | `game.js` is pure simulation, `604` unit tests run headless in `11-17s` | `view.js` mixes Three renderer init, composer passes, HUD DOM manipulation, Canvas2D radar, camera chase math, asset spawning, and context recovery | **Mixed (Simulation Strong / View Coupled)** |
| **2. System Coupling** | `main.js` acts as central glue between `input.js`, `game.js`, `view.js`, `audio.js`, and DOM dialogs | Clear top-level game loop ownership | Audio, DOM HUD, camera target lock, and radar draw read deep mutable fields on `game` directly without read-only frame snapshot contracts | **Needs Decoupling** |
| **3. Rendering Abstraction** | Direct Three.js `WebGLRenderer` (`0.170.0`) + manual `onBeforeCompile` shader hooks (`csm-shadows.js`, `multi-light.js`, height fog) | High visual quality (AgX, CSM, GTAO, Bloom, HDR probes, 6-way smoke) | Three distinct subsystems (`csm-shadows.js`, `multi-light.js`, `world.js` height fog) mutate `material.onBeforeCompile` in fragile order; no `RenderGraph` / uniform-buffer sharing | **Fragile** |
| **4. Simulation Architecture** | Fixed `dt = 1/60s` step inside `FlightGame.tick()`; pure JS arrays & objects | Deterministic testable mechanics (`tests/*.test.mjs`) | Linear `O(N)` scans over `obstacles` and `enemies`, array `.filter()` GC reallocations per tick, uncached `get target()` sorting, no pose `alpha` interpolation | **Good Core / Needs Spatial Index & Zero-Alloc Loops** |
| **5. Asset Management** | Dual loaders (`atlas-pbr.js` with `SHARED_CACHE`, `gp01-assets.js`, `ktx2-loader.js`) | Reference counting in `atlas-pbr.js` and lazy audio unlock | `atlas-pbr.js` evicts at `refs === 0` causing reload thrashing on retry/stage hop; `gp01-assets.js` ignores `.ktx2` and expands geometries `toNonIndexed()`; zero build manifest validation | **Fragmented** |
| **6. Configuration** | Data-driven `MISSIONS`, `render-quality.js`, `missions/registry.js`, `save-store.js` | Easy mission tuning and difficulty modifiers | `(pointer:coarse)` -> `low` override and uncalibrated `pixelRatio: 1.7` bypass pixel caps; runtime lacks dynamic render-scale slider | **Partial** |
| **7. Scene Lifecycle** | Explicit `disposeGroup`, `prepareGraphicsRecovery`, `restoreGraphics`, `clearMissionModels` | Context loss recovery (`5/5` naked cycles pass!) and clean test hooks | `csm-shadows.js` `bound` Set + `csm.shaders` Map leaks every disposed stage's materials & PBR textures across missions (`76 -> 238` textures); `+2 JSEventListeners/retry` leak | **Critical Leak on Mission Transitions** |
| **8. Testability** | `604` fast `node:test` suites | Exceptional coverage of mission states, physics bounds, skyhook, and disposal mocks | **Zero** real-browser performance, VRAM, frame-pacing, or shader-stall CI gates; `/dev/gpu-review.html` `renderer.info` bug reports `1` triangle | **Strong Unit / Missing Runtime Telemetry CI** |
| **9. Observability** | `/dev/gpu-review.html` + `src/perf-budget.js` + `window.__ncPerf` | Diagnostic hooks exist in dev | `renderer.info.render.triangles` resets inside `EffectComposer` showing `1` triangle instead of `500k-800k`; no `EXT_disjoint_timer_query_webgl2` pass telemetry built into dev HUD | **Misleading in Dev Overlay** |
| **10. Extensibility** | Modular stage configs (`missions/*`, `boss-signatures.js`, `living-world-props.js`) | Adding a new mission or boss config requires small additive slices | Adding >`32` lights hits uniform-array recompiles (`multi-light.js`); merging static + dynamic instances in `world.js` (`box:white`, `box:red`) breaks frustum culling (`frustumCulled = false`) | **Moderate** |
| **11. Reliability** | Context loss recovery, Canvas2D fallback, Web Audio gesture gate | Survives 5x `WEBGL_lose_context`; zero pre-gesture audio fetches | Unbounded VRAM growth over multi-stage campaigns + `1440p DPR 1.7` OOM (`6.42 FPS`) + multi-second `getProgramInfoLog` hitches | **At Risk on Long Sessions & HiDPI** |
| **12. Debugging** | `?renderer=2d`, `?autostart=1`, `/dev/gpu-review.html` | Instant CLI/URL reproduction of stages & bosses | `checkShaderErrors = true` enabled in production builds, penalizing players with `48-71%` startup CPU overhead that only belongs in dev/CI | **Needs Dev/Prod Split** |
| **13. Development Workflows** | Vite 7 fast HMR (`3.12s` prod build), Blender `dev/atlas_blender` python tooling | Clean modern ESM toolchain (`Node v22`, `Vite`) | Missing automated `gltfpack` / `ktx` build step cleanly wired into `package.json`, and `ATLAS-01` RTX 3090 headless browser deps/permissions are unconfigured | **Needs CI/Asset Automation** |

---

## 2. Evaluation of Future Architecture Paths

### Do We Recommend Rewriting the Game or Switching Engines?
**No.** A full engine rewrite (e.g., migrating off Three.js to Babylon.js, PlayCanvas, or Rust/WASM/Bevy) would invalidate `3,156` lines of tuned stage visuals, custom 6-way volumetric flipbooks, bespoke shader passes, and `604` passing tests for **no structural win** over fixing Night Chopper's concrete bottlenecks (`getProgramInfoLog`, `csm-shadows.js` leak, unculled water reflection, MSAA `renderTarget2` duplication, and WebP-to-KTX2 gaps).

### Architecture Comparison Matrix

| Architecture Strategy | Scope & Complexity | Expected Benefit (Verified / Projected) | Migration Risk & Browser Compatibility | Recommendation |
| --- | --- | --- | --- | --- |
| **Option 1: Targeted Fixes + Lightweight Sub-Module Split** *(P0 - P1)* | Small-to-Medium (`2 - 4` weeks incremental) | **Verified via Exp A/B/C**: eliminates `48-71%` shader-log stall, stops `~180 MiB` campaign memory leak, cuts `50%` EffectComposer MSAA VRAM, slashes sim tick CPU & GC, adds `30 Hz` culled water reflection | **Very Low** risk; `100%` WebGL2 compatible (desktop, Intel iGPU, iOS/Android, Safari/Firefox/Chrome); zero breaking API changes | **ADOPT IMMEDIATELY** |
| **Option 2: Incremental Three.js Modernization** *(Split `view.js`/`vfx.js`, Shared Uniform `UBO`, Custom Shader Prewarm, Bidirectional Tiers, `Meshopt` + `KTX2` All-Textures, Web Worker Offload)* | Medium (`4 - 8` weeks in safe slices) | Unlocks `~250 - 300 MiB` WebP->KTX2 VRAM, splits `view.js` HUD/Canvas2D radar cleanly into `src/ui/` (`OffscreenCanvas` or cached layers), enables `5` visual-preserving quality tiers + dynamic resolution scaling (`Balanced` reaches `60+ FPS` on Intel iGPU), allows `100k+` additional scene triangles cleanly | **Low-to-Moderate** risk; stays pure WebGL2 across all browsers (`OffscreenCanvas` optional with main-thread fallback) | **ADOPT AS PHASE 2 - 3 ROADMAP** |
| **Option 3: `Three.js` `WebGPURenderer` + TSL Hybrid Backend** *(P3 Exploratory)* | High (`8 - 14` weeks; full rewrite of `csm-shadows.js`, `multi-light.js`, `DepthAoPass`, `ContactShadowPass`, `vfx.js`, `water` GLSL `onBeforeCompile` patches into Three Shading Language nodes) | Future-proofed lower CPU draw-call submission overhead (`RenderBundles`), `WGSL` compute culling / GPU particle simulation, native hardware multi-draw / storage buffers (verified supported on Chrome 157 RTX 5060 Ti & Intel `DEV_7D67`!) | **High** risk today: Three.js `0.170.0` TSL/WebGPU APIs still churn across minor versions; Safari iOS & older Android WebGPU coverage lags WebGL2; requires maintaining **dual** shader paths or relying on WebGPU's WebGL2 fallback backend | **DEFER TO R&D PROTOTYPE (`P3`) AFTER WEBGL2 STABILIZATION** |
| **Option 4: Full Engine Rewrite (New Engine / WASM ECS)** | Very High (`4 - 9` months) | Marginal CPU ECS gain (~`0.2 ms` savings when sim tick is already `< 0.5 ms` post-Exp C) | **Unacceptable** rewrite risk; freezes content roadmap; loses `604` battle-tested specs | **REJECT** |

---

## 3. Worker-Based Computation & OffscreenCanvas Evaluation

1. **Web Worker for `FlightGame` Simulation?**
   - **Verdict: Not justified now (`Low ROI`)**. After `Exp C` spatial hashing + in-place compaction (verified measured below `~0.1 - 0.3 ms/tick`), `FlightGame` consumes **< 2%** of a 16.6 ms frame. Moving `FlightGame` to a Worker adds `postMessage` serialization latency and forces async snapshot synchronization for minimal gain.
2. **Web Workers for Asset Transcode & Decode (`KTX2` + `Meshopt` + Procedural Noise/SDF Baking)?**
   - **Verdict: High ROI (`P2`)**. `basis_transcoder.wasm` already supports multi-worker pools; moving `bakeShorelineSdf` (`384x384` terrain distance field currently synchronous on `world.js` load!) and GLB Meshopt decode off the main thread removes synchronous mission-load hitches cleanly.
3. **`OffscreenCanvas` for HUD / Radar?**
   - **Verdict: Unnecessary once `drawRadar` static background is cached (`Exp A`)**. Caching the static landmass, roads, and tall-building footprint onto an offscreen canvas (`this._radarBg`) turns per-frame `drawRadar` work into a single `drawImage` blit plus ~15 vector blips (`< 0.1 ms` main thread), achieving 90% of the benefit of an `OffscreenCanvas` worker with zero Chromium/Safari cross-browser synchronization complexity.
