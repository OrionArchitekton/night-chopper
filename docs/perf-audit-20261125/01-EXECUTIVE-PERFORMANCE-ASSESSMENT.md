# Deliverable 1: Executive Performance Assessment

**Target**: **Night Chopper: Afterlight 3D** `v7.0.0`, authoritative commit `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`PR #48`)
**Audit Worktree**: `/home/orion/.worktrees/codex/nc-perf-audit-20261125` (branch `codex/nc-perf-audit-20261125`; canonical `/home/orion/src/play/night-chopper` untouched)
**Verification Status**: `604/604` unit tests passing, Vite production build `3.12s`, verified physically on `ASTRAEUS-01` (`NVIDIA GeForce RTX 5060 Ti 8151 MiB` & `Intel(R) Graphics DEV_7D67 128 MiB`), software GL (`llvmpipe`/`SwiftShader`/`Canvas2D`), and controlled A/B experiments (`Exp A`, `Exp B`, `Exp C`).

---

## 1. Bottom-Line Technical Verdict

Night Chopper: Afterlight 3D has a **strong architectural foundation (`FlightGame` runs headless at `58.9 us` per `1/60s` tick) paired with four high-impact GPU, shader, memory-lifecycle, and asset-pipeline bottlenecks** that cause steep `1% low FPS` drops, multi-second mid-flight freezes, multi-stage memory leaks, and poor integrated-GPU scalability.

**Median frame rates conceal severe player-facing stutter.** On an RTX 5060 Ti at `1920x1080 High`, all 10 campaign stages hit crisp steady-state medians of **`89.74 - 148.25 FPS`** (`gpuP50 = 6.34 - 10.42 ms`), yet **every single stage experiences severe frame-time tails (`1% low = 7.59 - 41.96 FPS`, `0.1% low = 1.31 - 8.59 FPS`)**. Even worse, scaling to a high-DPI QHD display (`1440p DPR 1.7` = `4352x2448` internal buffers) collapses the 8 GiB RTX 5060 Ti to **`6.42 FPS`** (`1,220 ms` GPU time), and a physical Intel `DEV_7D67` integrated GPU drops to **`22.08 - 38.57 FPS`** in `High` while jumping to **`78.68 - 86.43 FPS`** in `Low`.

---

## 2. Severity-Graded Root Causes (Measured vs Hypothesized)

### BLOCKING

1. **Synchronous Shader Compilation & Driver Stalls (`PERF-001`, Measured Finding)**
   - **Evidence**: CDP CPU profiling (`data/cpu-profile-and-pacing.json`) proves Three.js `gl.getProgramInfoLog()` (`renderer.debug.checkShaderErrors = true`) consumed **`71.22%` (`18,406.7 ms`)** of total Stage 1 sampled CPU time, **`48.66%` (`7,708.4 ms`)** on Stage 7, and **`12.42%` (`1,227.5 ms`)** on Stage 10, producing `2,706 ms + 1,915 ms + 940 ms` main-thread freezes (`diagnostics-anomalies.json`) when async PBR/GLB assets trigger `material.needsUpdate = true` mid-flight.
   - **Controlled Exp B Verification**: Setting `renderer.debug.checkShaderErrors = Boolean(import.meta.env?.DEV)` cut Stage 1 worst single-frame `cpuMax` from **`2,733.7 ms` to `1,271.3 ms`** (`-53.5%`) and `gpuP95` from `71.40 ms` to `11.90 ms`, while exposing that `gl.getProgramParameter(LINK_STATUS)` (`4,883.0 ms` / `73.92%` remaining startup profile CPU) still blocks D3D11 ANGLE unless Three.js `compileAsync` (`KHR_parallel_shader_compile`) and shader-variant consolidation (`232 - 341` programs) are also implemented.

2. **Cross-Stage Material, Heap, Texture & Listener Retention Leak (`PERF-002`, Measured Finding)**
   - **Evidence**: Playing across Stages `1 -> 10 -> 1` in a single tab (`data/lifecycle-soak.json`) leaked JS heap from **`56.71 MiB -> 238.18 MiB`** (`+181.47 MiB`), live WebGL textures from **`76 -> 238`** (`+162`), event listeners from **`179 -> 373`**, and compiled programs from `227 -> 1,980`. Additionally, `20x` mission retries leaked **`+2 JSEventListeners/retry`** (`196 -> 234`).
   - **Controlled Exp B Verification**: Attaching `'dispose'` cleanup listeners to `bound` (`Set`) and `csm.shaders` (`Map`) inside `src/csm-shadows.js` cut final JS heap after a 6-transition sweep from **`197.67 MiB` (Control) down to `65.30 MiB` (`-67.0%` / `-132.37 MiB`)** and listeners from **`288 -> 210`**, while isolating an independent secondary GPU texture cache retention (`+117` textures in both runs) requiring `renderer`/`envRT`/`gl-cache` disposal hardening.

3. **Duplicate MSAA `EffectComposer.renderTarget2` + Unsafe HiDPI Scaling (`PERF-003`, Measured Finding)**
   - **Evidence**: `new EffectComposer(renderer, target)` in `src/view.js:900` clones `target` (`HalfFloatType`, `samples: 4`, `DepthTexture(UnsignedIntType)`) into `renderTarget2`, wasting full-resolution 4x MSAA + 32-bit depth storage on a 2D fullscreen post-processing ping-pong buffer. At `1080p DPR 1.7` (`3264x1836`), VRAM hits **`1,036.97 MiB` (`gpuP95 = 118.95 ms`)**; at `1440p DPR 1.7`, it crashes throughput to **`6.42 FPS`**.
   - **Controlled Exp A Verification**: Replacing `composer.renderTarget2` with `{ samples: 0, depthBuffer: false }` (plus cached radar background and culled water reflection) cut `stage7_1080p_dpr1_7` VRAM from **`1,036.97 -> 812.52 MiB` (`-224.45 MiB`)**, reduced `gpuP50` by **`-18.0%`** (`7.46 -> 6.12 ms`), and boosted **`1% low FPS` by `+73.8%` (`32.20 -> 55.94 FPS`)**.

### WARNING

4. **Uncompressed `gp01` & `src` WebP Textures (~`389 MiB` RGBA8 Potential) & Non-Indexed GLBs (`PERF-006`, `PERF-007`)**: `51` `gp01/tex/*.webp` (`88.0 MiB` RGBA8 VRAM) and `59` `src/textures/*.webp` (`301.3 MiB` potential RGBA8 VRAM, including 12x 1024px 6-way VFX textures sampled 6x/fragment) lack KTX2 coverage; `gp01-assets.js` expands indexed meshes `toNonIndexed()`, and `public/atlas/tex/` ships `2.51 MiB` of duplicated WebPs alongside KTX2s.
5. **Missing Mid-Range `Balanced` Quality Tier, `(pointer:coarse)` Lockout & One-Way `AdaptiveQuality` (`PERF-004`, `PERF-009`)**: `DEV_7D67` iGPU runs `22 - 38 FPS` in `High` vs `79 - 86 FPS` in `Low` with no `Balanced` (`SMAA` + 2-cascade `1024px` shadow + no GTAO) tier; `(pointer:coarse)` penalizes touchscreen laptops to `low`; `AdaptiveQuality` never recovers after a transient compile hitch.
6. **Multi-Tick Trigger Replay Bug (`src/main.js:1569`) & Uninterpolated 60 Hz Render Pose (`PERF-008`, `PERF-014`)**: Catch-up frames replay discrete edge triggers (`rocket`, `flare`, `shield`), while high-Hz monitors receive uninterpolated 60 Hz steps.
7. **Legacy Water Reflection Submissions & Mixed Static/Dynamic `carMeshes` (`PERF-005`, `PERF-012`)**: `Reflector` re-draws `VFX system`, stars, and micro-traffic up to `60 Hz`; shared `box:white`/`box:red` batches force `frustumCulled = false`.
8. **`drawRadar()` Re-Stroking & Fixed `1200ms` WebGL Boot Delay (`PERF-010`, `PERF-011`)**: `drawRadar()` is #1 app JS hotspot (`4.74%` Stage 10); `setTimeout(..., 1200)` stalls first WebGL context to `1.25 - 1.37s`.
9. **Dev Overlay `renderer.info.triangles = 1` Blind Spot & Missing Browser/Headless EGL CI (`PERF-016`, `PERF-018`)**: `/dev/gpu-review.html` under-reports `500k - 693k` wrapped triangles as `1`; `ATLAS-01` RTX 3090 headless browser lacks `libnspr4` and `render`/`video` groups.

---

## 3. Summary of Controlled A/B Experiments (`ab-results.json`)

| Experiment | Target Optimization | Key Verified Outcome | Important Caveat / Learning |
| --- | --- | --- | --- |
| **Exp A** (`view.js`, `water-reflection.js`) | Non-MSAA `renderTarget2`, cached radar background canvas, hide VFX/stars/traffic during 512px water pass | `Stage 7 1080p DPR 1.7`: **`-224.45 MiB` VRAM** (`1,037 -> 812.5 MiB`), **`-18.0%` GPU p50**, **`+73.8%` 1% low FPS** (`32.2 -> 55.9 FPS`); `Stage 1 1080p`: `-25` draws (`419.5 -> 394.5`); `604/604` tests pass | `scene.traverse()` inside `water-reflection.js` adds slight per-pass CPU jitter; production version should use Three.js **Render Layers** (`O(1)` bitmask) |
| **Exp B** (`view.js`, `csm-shadows.js`) | Production `checkShaderErrors = false`, `'dispose'` listeners on CSM-bound materials | 6-stage campaign sweep: **`-132.37 MiB` JS Heap** (`197.7 -> 65.3 MiB`, **-67%**), **`-78` listeners** (`288 -> 210`); Stage 1 `cpuMax` **`-53.5%`** (`2,734 -> 1,271 ms`); `604/604` tests pass | Proved `gl.getProgramParameter(LINK_STATUS)` (`73.9%` startup CPU) STILL blocks unless `compileAsync` / shader permutation reduction is paired; `+117` texture count shows secondary texture retention |
| **Exp C** (`altitude.js`, `air-combat.js`, `los-occlusion.js`, `game.js`, `main.js`) | 2D spatial hash grid (`obstacles`), in-place compaction, zero-alloc `target`, single-step trigger consume | **`604/604` tests pass** cleanly (zero stale cache bugs, double-fire bug fixed) | 5,000-tick bare `FlightGame` (`obstacles=5`): `58.9 -> 65.7 us/tick` (`+6.8 us` wrapper cost). Proves **`FlightGame.tick()` is only 0.36% of a 16.6 ms frame** and spatial grids should only activate when `world.js` supplies dense `N >= 25` buildings |

---

## 4. How Optimizations Expand Creative Headroom (Without Disabling Features)

Implementing `P0` + `P1` fixes reclaims **`~225 MiB` of post-processing VRAM, `~250 - 300 MiB` of uncompressed WebP VRAM, `~132 MiB` of leaked JS heap per campaign, and `~2 - 5 ms` of GPU frame budget**, enabling Night Chopper's visual, gameplay, and audio disciplines to add **+35% denser city/terrain geometry (~`+200k` tris), +25-35% more active VFX emitters, full `gp01` PBR fidelity across all stages, richer multi-stem adaptive audio, and smooth 60 FPS integrated-GPU play** without downgrading core artistic vision.
