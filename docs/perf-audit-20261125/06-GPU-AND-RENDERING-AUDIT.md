# Deliverable 7: GPU and Rendering Performance Audit

This audit breaks down Night Chopper's WebGL2 rendering pipeline pass by pass using wrapped `drawElements`/`drawArrays`/`bindFramebuffer`/`EXT_disjoint_timer_query_webgl2` telemetry (`data/baseline-benchmarks.json`, `data/cpu-profile-and-pacing.json`) and validates primary GPU fixes via Experiment A and Experiment B (`experiments/ab-results.json`).

---

## 1. Frame Pass Architecture & Measured Draw Distribution

Every `HIGH` tier frame traverses **21 WebGL FBO transitions (`35 - 37` FBO switches/frame)** before presenting to `default(0)`. Representative Stage 7 (`Rainfall Basin`) and Stage 6 (`Dawn Citadel`) wrapped per-pass counts:

| Pass Order | Target / Purpose | Resolution & Format (`1080p High` DPR 1) | Measured Draws (Stage 6 / Stage 7) | Measured Tris (Stage 6 / Stage 7) | Cost Driver & Verdict |
| --- | --- | --- | --- | --- | --- |
| **1 - 3 (`fbo 1..3`)** | **CSM Sun Shadows** (3 cascades, `maxFar=280`, `PCFSoftShadowMap`) | `3x` `2048x2048` depth targets | `187` / `203 - 313` draws | `268k` / `315k - 368k` tris (`87 - 90` instanced batches) | Scene rendered **4x total** (`3` shadow + `1` main) before reflection; large cascades re-render every frame even for static buildings |
| **4 (`water` `Reflector`)** | **Water Reflection Pass** (`water-reflection.js`, `maxHz=60` in `HIGH`) | `512x512` `LinearSRGB` color RT | Triggered inside main scene `water.onBeforeRender` | Full mirrored scene (`~130 - 170` draws) | **Cap waste**: `render-quality.js` sets `waterReflectionHz: 60` (ignoring `30Hz` default in `createWaterReflection`), and `reflector.camera.layers.mask = camera.layers.mask` draws `VFX system` particles, stars, and tiny street traffic into a 512px blur! |
| **5 (`fbo 4`)** | **Main 3D Scene Color + Depth** (`EffectComposer.renderTarget1`) | `1920x1080` `HalfFloatType` **4x MSAA** + `UnsignedInt` `DepthTexture` | `167` / `157` draws | `250k` / `246k` tris (`83` instanced) | High dynamic multi-light loop (`MAX_DYNAMIC_LIGHTS = 32` injected on PBR materials), `vfx.js` **6-texture-fetch** flipbook billboards causing heavy overdraw in explosions/rain |
| **6 (`fbo 5..9`)** | **DepthAoPass + ContactShadowPass** (`src/post-effects.js`) | Half-res (`960x540`) GTAO (10 taps) + 2x separable bilateral blur + ContactShadow | `~6` fullscreen quad draws (`fbo 5` occasional scene spillover `130` draws observed on Intel iGPU) | `6` tris (`2` tris/quad) | Runs cleanly on RTX 5060 Ti (~`1.5 - 2.0 ms`); major bandwidth killer on `Intel DEV_7D67` iGPU (`40 ms` total GPU frame) |
| **7 (`fbo 10..20 -> 0`)** | **UnrealBloomPass (5-mip pyramid) + FilmGrade + OutputPass** | Half-to-1/32 mip chain (`RGBA16F`), full-res grade & AgX output | `~12 - 14` quad draws | `~12 - 14` tris | **`EffectComposer` clones `RT1` (with `samples: 4` MSAA + DepthTexture) into `renderTarget2`**, burning `+224 MiB` VRAM at `1080p DPR 1.7` and doubling FBO memory footprint for 2D quad ping-ponging! |

---

## 2. GPU-Bound vs CPU-Submission-Bound Classification

1. **RTX 5060 Ti at `1920x1080 DPR 1`**: **CPU-Submission & Shader-Stall Bound**.
   - Median GPU time (`6.34 - 10.42 ms`) matches median CPU time (`5.6 - 10.4 ms`), while total draws reach `452 - 618` (peaks `778` on Stage 6) across 21 FBO switches and 341 linked shaders.
   - `1080p` vs `720p` increases GPU median by only `0.3 - 1.8 ms`, proving ample raster headroom on RTX 5060 Ti (`HIGH`), while CPU `getProgramInfoLog`/`getProgramParameter` and submission overhead cap `1% low FPS`.
2. **RTX 5060 Ti at `1440p DPR 1.7` (`4352x2448`)**: **VRAM & ROP/Fill-Rate Bound (Cliff)**.
   - Total pixel count reaches `10.65M` px/frame (`5.14x` 1080p), with **2x MSAA 4x RGBA16F + Depth** render targets exhausting `8 GiB` VRAM/bandwidth and collapsing frame rate to **`6.42 FPS`** (`1,220 ms` GPU time).
3. **Intel `DEV_7D67` Integrated GPU (`720p`/`1080p High`)**: **Strictly Fill-Rate & Memory-Bandwidth Bound**.
   - GPU p50 hits **`21.1 - 26.3 ms` at `720p High`** and **`39.5 - 40.2 ms` at `1080p High`** (vs `3.66 - 7.25 ms` in `Low`). Eliminating MSAA 4x on ping-pong targets, capping CSM at `1024px`, culling water reflection, and dropping half-res GTAO restores `60+ FPS` (`Balanced` tier).

---

## 3. Specific GPU & Rendering Optimization Findings

### 3.1 Duplicate MSAA + Depth `EffectComposer.renderTarget2` (`Exp A` Proven)
- **Defect (`src/view.js:888-900`)**: Passing `targetOpts = { type: HalfFloatType, samples: 4, depthBuffer: true, depthTexture }` to `new EffectComposer(this.renderer, target)` causes Three.js to call `target.clone()` internally for `renderTarget2`. Every fullscreen shader pass (`Bloom`, `Grade`, `Output`) renders quads; none need 4x MSAA or 32-bit depth on `renderTarget2`.
- **Verified `Exp A` Result (`stage7_1080p_dpr1_7`)**: Replacing `renderTarget2` with `{ type: HalfFloatType, samples: 0, depthBuffer: false }` (combined with reflection/radar culling):
  - **Est VRAM**: **`1,036.97 MiB -> 812.52 MiB`** (`-224.45 MiB`, **`-21.6%`**)
  - **GPU p50**: **`7.458 ms -> 6.116 ms`** (**`-18.0%`**)
  - **1% Low FPS**: **`32.20 FPS -> 55.94 FPS`** (**`+73.8%`**)
  - **Avg FPS**: `119.89 -> 130.51 FPS` (`+8.9%`)

### 3.2 Water Reflection Over-Budgeting (`src/water-reflection.js` + `src/render-quality.js`)
- `waterReflectionHz: 60` (`HIGH`) captures a full 512x512 scene reflection every single 16.6 ms frame, rendering tiny billboards (`VFX system`), sky star points, yellow pad rings, and tiny cars (`atlas-traffic:*`).
- **Optimization**: Enforce `waterReflectionHz: 30` (smooth enough for rippled normal-mapped water!), and assign scene-wide **Three.js Layers** (`REFLECTION_SKIP_LAYER = 2` disabled on `reflector.camera.layers`) rather than `scene.traverse` every reflection pass (`Exp A` saw `~25` fewer draws on Stage 1 when clutter was skipped).

### 3.3 Mixed Static/Dynamic `carMeshes` (`src/world.js:1066-1089`) & Legacy `ZERO_MATRIX` Draws
- In `src/world.js:1066`, `carMeshes` (`box:white`, `box:glass`, `box:warm`, `box:red`) bundles dynamic primitive car boxes with static architectural/tower strobe markings, forcing `m.frustumCulled = false` and `DynamicDrawUsage` re-uploads across main, shadow, and reflection passes even after `living-world-props.js` upgrades cars to Cycles GLBs (zeroing only the car instance matrices instead of removing/separating the batch).
- **Fix**: Split dynamic legacy cars into a dedicated `InstancedMesh` so static `box:white/glass/warm/red` regain `StaticDrawUsage` + frustum culling, and hide (`visible = false`) legacy `carMeshes` cleanly once `livingWorldReady` completes!

### 3.4 Shader Variant Bloat (`232 - 341` Programs) & Expensive 6-Tap VFX Overdraw
1. **3-System `onBeforeCompile` Permutation Explosion**: Combining `world.js` height fog, `csm-shadows.js` (`USE_CSM`, `CSM_CASCADES`, `CSM_FADE`), and `multi-light.js` (`32` lights unrolled loop on all `MeshStandardMaterial`s) generates up to **`341` distinct GLSL programs** on Stage 7. Adding `renderer.compileAsync(scene, camera)` + `KHR_parallel_shader_compile` polling during loading, gating `multi-light` to lit foreground/city meshes (exempting distant sky/debris/unlit signage), and capping dynamic lights by tier (`32 / 16 / 8`) shrinks compile load dramatically.
2. **`vfx.js` 6-Texture Flipbook Sampling**: `ncSampleFlipbook()` performs `2` bilinear fetches x `3` atlases (`col`, `pos`, `neg`) = **`6` RGBA texture samples per covered fragment** across overlapping translucent smoke/explosion quads (`MAX_SPRITES = 260`, `MAX_SMOKE = 150`). Converting the 12x 1024px VFX WebPs to mipmapped **KTX2 UASTC** (`-75%` VRAM bandwidth) and skipping dual-frame temporal `mix()` when flipbook delta `< 0.15` or on `Balanced`/`Performance` tiers halves texture bandwidth in heavy combat.

### 3.5 Additional Safe GPU Optimizations Evaluated
- **Cascade Shadow Caching / Update Stagger (`PERF-013`)**: Cascade 2 (`maxFar = 280` outer ring) moves negligibly frame-to-frame; updating Cascade 2 at `20-30 Hz` (or snapping frustum updates by texel delta) saves ~`60 - 110` shadow draws per skipped frame without visible flicker.
- **Distance-Based Shadow Casting & LOD1 Integration**: Ensure distant peripheral scenery and small rooftop clutter opt out of `castShadow = true` in Cascades 1-2 (`PERF-019`) and verify `gp01/lod1/*.glb` meshes engage seamlessly beyond 95m.
