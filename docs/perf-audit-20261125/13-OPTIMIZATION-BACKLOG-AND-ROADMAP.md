# Deliverables 15 and 16: Prioritized Optimization Backlog and Implementation Roadmap

This document provides the **Phased Implementation & Validation Roadmap (Deliverable 16)** and the full **26-item Prioritized Optimization Backlog (`PERF-001` through `PERF-026`, `P0` - `P3`, Deliverable 15)**. The authoritative machine-readable companion is [`backlog.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/backlog.json). Every recommendation below carries all 14 required engineering fields and explicitly distinguishes **Measured Findings**, **Measured Code Defects + Calculated Impacts**, and **Architectural Hypotheses**.

---

## Deliverable 16: Comprehensive Implementation and Validation Roadmap

### Phase 1: Emergency Frame-Pacing, Leak & HiDPI Stabilization (`Weeks 1 - 2`, Targets `P0`: `PERF-001`, `PERF-002`, `PERF-003` + Quick `P1`: `PERF-005`, `PERF-008`, `PERF-010`)
- **Primary Objective**: Eliminate multi-second mid-flight shader stalls, close the `+181 MiB` cross-stage campaign leak, stop `1440p DPR 1.7` VRAM collapse (`-224 MiB` verified), and fix catch-up input double-firing.
- **Sequencing**:
  1. Ship `PERF-003` (`non-MSAA renderTarget2` + HiDPI pixel cap, [`exp-a.patch`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/experiments/exp-a.patch)) and `PERF-008` (single-step discrete input consume in [`main.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/main.js)) first as small PRs with instant safety wins.
  2. Ship `PERF-002` (`csm-shadows.js` `'dispose'` cleanup, [`exp-b.patch`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/experiments/exp-b.patch)) + `PERF-010` (`drawRadar` cached static layer) + `PERF-005` (`30 Hz` Three-Layer water reflection).
  3. Ship `PERF-001` (`checkShaderErrors = Boolean(import.meta.env?.DEV)` + `renderer.compileAsync()` gate pre-play).
- **Phase 1 Exit Criteria**:
  - `604/604+` tests pass + regression unit tests for CSM material dispose and multi-tick rocket/flare trigger consume.
  - RTX 5060 Ti `Stage 7 1080p DPR 1.7` VRAM `<= 825 MiB` and `1% low >= 50 FPS`.
  - Stage 1 & Stage 7 `1080p High` `0` frames > `50 ms` after `t = 2s`.
  - 6-stage campaign sweep JS heap growth `<= +30 MiB`.

### Phase 2: VRAM/Asset Pipeline Modernization & Integrated GPU Scalability (`Weeks 3 - 5`, `P1`: `PERF-004`, `PERF-006`, `PERF-007`, `PERF-009`, `PERF-011`, `PERF-012`)
- **Primary Objective**: Cut uncompressed `RGBA8` texture VRAM by `~250 - 300 MiB`, lift physical Intel `DEV_7D67` iGPU from `22 - 38 FPS` cleanly to `>= 60 FPS`, cut Hangar boot latency in half, and reduce listener/texture retention to near-zero.
- **Sequencing**:
  1. Ship `PERF-009` (AbortController per-run listeners + root-cause secondary `+117` texture retention) and `PERF-012` (decouple dynamic `carMeshes` from static tower batches).
  2. Install `ktx` + `gltfpack`, execute `PERF-006` (KTX2 UASTC+Zstd for all `51` `gp01/tex` + `59` `src/textures` assets) and `PERF-007` (`EXT_meshopt_compression` + drop `toNonIndexed()`).
  3. Ship `PERF-004` (`5`-tier preset w/ `Balanced` iGPU target, bidirectional `AdaptiveQuality` hysteresis, fix `(pointer:coarse)` lockout) + `PERF-011` (remove `1200ms` boot timer).
- **Phase 2 Exit Criteria**:
  - Intel `DEV_7D67` achieves `>= 60 FPS` avg / `>= 45 FPS` 1% low at `720p Balanced`.
  - 10-stage campaign sweep ends within `+25 MiB` heap, `+15` textures, `+15` listeners vs initial Hangar; `20x` retry listener drift `<= 0`.
  - Warm `deckReadyMs <= 650 ms`.

### Phase 3: Frame-Pacing Polish, Estate CI & Observability Hardening (`Weeks 6 - 8`, `P2`: `PERF-013` through `PERF-022`)
- **Primary Objective**: Smooth high-Hz motion (`alpha` interpolation), optimize outer CSM/VFX shading & dense-city spatial lookups (`N >= 24`), eliminate duplicate fallback assets (`-2.51 MiB`), unblock `ATLAS-01` RTX 3090 CI, and enforce automated PR perf gates.
- **Sequencing**:
  1. Ship `PERF-016` (fix `/dev/gpu-review.html` `devTris = 1` + timer queries) & `PERF-018` (`ATLAS-01` `playwright install-deps` + `render`/`video` groups + automated soak/benchmark CI).
  2. Ship `PERF-014` (`alpha` pose interpolation), `PERF-015` (dense-map spatial hash `N >= 24` + compaction + zero-alloc `target`), and `PERF-021` (portrait `390x844 DPR 3` startup fix).
  3. Ship `PERF-013`, `PERF-017`, `PERF-019`, `PERF-020`, `PERF-022` backed by the newly active CI regression harness.
- **Phase 3 Exit Criteria**: All budgets in [`12-TOOLING-GAP-ANALYSIS-AND-BUDGETS.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/12-TOOLING-GAP-ANALYSIS-AND-BUDGETS.md) green on `ASTRAEUS-01` & `ATLAS-01`.

### Phase 4: Structural Maintainability & Exploratory R&D (`Weeks 9+`, `P3`: `PERF-023` through `PERF-026`)
- **Primary Objective**: Split `view.js` monolith (`PERF-023`), unify `onBeforeCompile` shader patches (`PERF-024`), add smooth internal resolution scaling (`PERF-025`), and evaluate opt-in `WebGPURenderer` + TSL prototype (`PERF-026`) once WebGL2 production budgets are locked.

---

## Deliverable 15: Prioritized Optimization Backlog (`PERF-001` to `PERF-026`)

### PERF-001 [P0] (Measured Finding): Eliminate synchronous shader compilation and driver info-log stalls in production

- **Current Measured Behavior**: Three.js default renderer.debug.checkShaderErrors=true triggers synchronous gl.getProgramInfoLog() and gl.getProgramParameter(LINK_STATUS) stalls on ANGLE D3D11, consuming 71.22% (18,406.7 ms) of Stage 1 CPU time, 48.66% (7,708.4 ms) of Stage 7 CPU time, and 2,706 ms + 1,915 ms + 940 ms main-thread freezes mid-flight.
- **Supporting Evidence**: data/cpu-profile-and-pacing.json, data/diagnostics-anomalies.json, experiments/ab-results.json (Exp B cut Stage 1 cpuMax from 2,733.7 ms to 1,271.3 ms and gpuP95 from 71.40 ms to 11.90 ms, while exposing 4,883.02 ms / 73.92% remaining in gl.getProgramParameter).
- **Root Cause**: src/view.js leaves renderer.debug.checkShaderErrors=true in production; async gp01/living-world/atlas-pbr loads flip material.needsUpdate=true post-launch; warmMissionShaders() compiles synchronously without KHR_parallel_shader_compile gating; 3x onBeforeCompile hooks produce 232-341 shader variants.
- **Proposed Optimization**: Set renderer.debug.checkShaderErrors = Boolean(import.meta.env?.DEV), pre-warm async PBR/GLB shader variants during mission load via renderer.compileAsync() guarded by KHR_parallel_shader_compile, and reduce unused multi-light/CSM shader permutations.
- **Expected Benefit**: Eliminates 18.4s Stage 1 / 7.7s Stage 7 info-log CPU stalls and drops mid-flight frames >50 ms to zero; lifts 1% low FPS from 7.6-42 FPS toward 60+ FPS on RTX 5060 Ti.
- **Confidence**: High (checkShaderErrors half verified in Exp B; compileAsync + permutation cut supported by native gl.getProgramParameter trace)
- **Implementation Complexity**: Medium (4-7 days across renderer init, asset prewarm, and loading gate)
- **Visual or Gameplay Tradeoffs**: None visually; delays initial loading screen dismissal by ~100-300 ms while async shader links settle in parallel.
- **Affected Systems**: src/view.js, src/csm-shadows.js, src/multi-light.js, src/gp01-assets.js, src/atlas-pbr.js
- **Dependencies**: PERF-024 (for deepest permutation reduction)
- **Regression Risks**: Suppressing checkShaderErrors in production requires CI/dev runs to keep checkShaderErrors=true so GLSL syntax errors are still caught pre-merge.
- **Acceptance Criteria**: Zero frames > 50 ms after t=2s on Stage 1 and Stage 7 (1080p High RTX 5060 Ti); 0.1% low FPS >= 45 FPS; zero WebGL shader link errors in dev/CI.
- **Benchmark Methodology**: Run bench-deep-profile.mjs CDP Profiler (250us) and LongTask observer on Stage 1 & Stage 7 (1080p High, cold and warm blob cache) comparing pre/post gl.getProgramInfoLog and gl.getProgramParameter ms.
- **Rollback Considerations**: Revert checkShaderErrors guard behind a single boolean flag; async prewarm can fall back cleanly to synchronous compile().

### PERF-002 [P0] (Measured Finding): Break cross-stage CSM material retention leak and close secondary texture cache leak

- **Current Measured Behavior**: Stepping across Stages 1 -> 10 -> 1 in a single session leaks JS heap from 56.71 MiB to 238.18 MiB (+181.47 MiB), live WebGL textures from 76 to 238 (+162), listeners from 179 to 373, and compiled programs from 227 to 1,980.
- **Supporting Evidence**: data/lifecycle-soak.json (campaignTransitionSweep) and experiments/ab-results.json (Exp B 6-stage sweep cut final JS heap from 197.67 MiB to 65.30 MiB (-132.37 MiB / -67%) and listeners from 288 to 210, while proving liveTextures still grew 76 -> 193).
- **Root Cause**: Primary root cause: src/csm-shadows.js:44,75 retains every bound material in bound (Set) and csm.shaders (Map) until view.dispose(), pinning disposed materials and closures across missions. Secondary root cause: renderer/PMREM/ktx2/world disposal leaves +117 textures alive across transitions.
- **Proposed Optimization**: Land Exp B per-material 'dispose' event listener cleanup in src/csm-shadows.js, audit and dispose world DataTextures, envRT/PMREM targets, and shared-depth/PBR texture refs in clearMissionModels() / world.dispose(), and dispose KTX2 temp intermediates.
- **Expected Benefit**: Verified -132.37 MiB JS heap and -78 listeners over 6 stage transitions; targeting <= +15 live textures and <= +25 MiB heap across an entire 10-stage campaign.
- **Confidence**: High (primary -132.37 MiB fix directly measured in Exp B; secondary +117 texture delta isolated)
- **Implementation Complexity**: Low-Medium (2-4 days)
- **Visual or Gameplay Tradeoffs**: None.
- **Affected Systems**: src/csm-shadows.js, src/world.js, src/view.js, src/mission-lighting.js, src/atlas-pbr.js
- **Dependencies**: None
- **Regression Risks**: Prematurely disposing a shared fallback texture could black-out shared materials if ref-counting is bypassed.
- **Acceptance Criteria**: 604/604 unit tests pass including CSM dispose test; 10-stage campaign transition sweep shows <= +25 MiB net heap growth and <= +15 live WebGL textures vs Stage 1.
- **Benchmark Methodology**: Run bench-deep-profile.mjs campaignTransitionSweep with HeapProfiler.collectGarbage() before every sample.
- **Rollback Considerations**: Isolated per-file listener and dispose calls can be reverted without schema or gameplay impact.

### PERF-003 [P0] (Measured Finding): Replace duplicate MSAA/Depth on EffectComposer.renderTarget2 and enforce HiDPI internal pixel cap

- **Current Measured Behavior**: EffectComposer clones renderTarget1 (4x MSAA HalfFloat + 32-bit DepthTexture) into renderTarget2 for fullscreen quad passes. On Stage 7 at 1080p DPR 1.7 VRAM hits 1,036.97 MiB (1% low 32.20 FPS); at 1440p DPR 1.7 (4352x2448 internal) RTX 5060 Ti collapses to 6.42 FPS (gpuP50 1,220 ms).
- **Supporting Evidence**: src/view.js:888-900, data/baseline-benchmarks.json (matrix), and experiments/ab-results.json (Exp A cut stage7_1080p_dpr1_7 VRAM from 1,036.97 MiB to 812.52 MiB (-224.45 MiB), gpuP50 from 7.46 ms to 6.12 ms (-18.0%), and raised 1% low FPS from 32.20 to 55.94 (+73.8%)).
- **Root Cause**: Post-processing ping-pong passes draw full-screen quads that neither need multisampling nor a depth attachment, while render-quality.js allows uncapped pixelRatio=1.7 on QHD/4K screens (10.65M px x 4x MSAA).
- **Proposed Optimization**: Dispose cloned EffectComposer.renderTarget2 and replace with { type: THREE.HalfFloatType, samples: 0, depthBuffer: false }; enforce an internal WebGL pixel cap (e.g., max ~2.6M px for High / ~3.69M px for Ultra) while keeping native CSS/HTML HUD sharp.
- **Expected Benefit**: Verified -224.45 MiB VRAM, -18.0% GPU frame time, and +73.8% 1% low FPS at HiDPI 1080p DPR 1.7; prevents 1440p/4K HiDPI GPU/VRAM collapse.
- **Confidence**: High (directly verified in Exp A on RTX 5060 Ti)
- **Implementation Complexity**: Low (1-2 days including composer resize verification)
- **Visual or Gameplay Tradeoffs**: Edge anti-aliasing on 3D geometry remains 4x MSAA on renderTarget1; optional SMAA handles non-MSAA tiers.
- **Affected Systems**: src/view.js, src/render-quality.js, src/post-effects.js
- **Dependencies**: None
- **Regression Risks**: Verify EffectComposer.setSize() and DepthAoPass read/write buffer indices on window resize and context restore.
- **Acceptance Criteria**: Stage 7 1080p DPR 1.7 VRAM <= 825 MiB and 1% low FPS >= 50; Stage 7 1440p DPR 1.7 stays >= 60 FPS without OOM; 5/5 context-loss restore cycles pass.
- **Benchmark Methodology**: Run run-ab-experiments.mjs stage7_1080p_dpr1_7 plus bench-core.mjs 1440p DPR 1.7 scenario.
- **Rollback Considerations**: Single block in initPostProcessing() and pixel-ratio clamp in setQuality().

### PERF-004 [P1] (Measured Finding): Fix coarse-pointer lockout, one-way AdaptiveQuality ratchet, and add Balanced 5-tier preset

- **Current Measured Behavior**: Physical Intel DEV_7D67 iGPU runs 22.08-38.57 FPS in High vs 78.68-86.43 FPS in Low; (pointer:coarse) forces touch laptops straight to 'low'; AdaptiveQuality ratchets permanently downward on startup shader spikes and never upgrades back.
- **Supporting Evidence**: data/baseline-benchmarks.json (intelIgpu runs), src/view.js:774, src/adaptive-quality.js:1-26, src/render-quality.js.
- **Root Cause**: Binary gap between Heavy High (MSAA 4x + half-res GTAO + 3x2048 CSM + 60Hz reflection) and Stripped Low; coarse pointer heuristic ignores hover/GPU capability; AdaptiveQuality ignores frame compile flags and has no upgrade path.
- **Proposed Optimization**: Introduce 5 visual-preserving tiers (Ultra, High, Balanced, Performance, Low-Power) where Balanced uses SMAA (samples=0), 2x1024 CSM, 256px 15Hz reflection, and skips half-res GTAO; replace (pointer:coarse) hard lockout with pointer:coarse && hover:none + GPU adapter heuristic; make AdaptiveQuality ignore compile frames and support bidirectional hysteresis.
- **Expected Benefit**: Brings Intel DEV_7D67 iGPU from 22-38 FPS (unplayable) cleanly above 60 FPS while preserving shadows, bloom, film grade, and water reflections; prevents RTX desktops from getting trapped in Low.
- **Confidence**: High for iGPU Balanced target (calculated from 3.7 ms Low + 5 ms SMAA/1024 shadow overhead < 12 ms); Provisional for physical phones pending real device test.
- **Implementation Complexity**: Medium (3-5 days + tier visual review)
- **Visual or Gameplay Tradeoffs**: Balanced reduces shadow resolution and omits half-res GTAO vs High, retaining core artistic lighting, bloom, and reflections cleanly.
- **Affected Systems**: src/render-quality.js, src/adaptive-quality.js, src/view.js, src/perf-budget.js
- **Dependencies**: PERF-001 (prevents compile spikes triggering false downgrades)
- **Regression Risks**: Oscillating adaptive quality if upgrade/downgrade thresholds sit too close (< 4 ms deadband).
- **Acceptance Criteria**: Intel DEV_7D67 achieves >= 60 FPS avg / >= 45 FPS 1% low at 720p Balanced; RTX 5060 Ti stays locked in High/Ultra across 120s play without false downgrades.
- **Benchmark Methodology**: Run bench-core.mjs intel_igpu + rtx5060ti quality verification suites logging active tier switches over 60s.
- **Rollback Considerations**: Keep legacy quality aliases mapped cleanly to new tier names for saved localStorage prefs.

### PERF-005 [P1] (Measured Finding): Throttle water reflection to 30 Hz and cull VFX/stars/traffic via Three.js Render Layers

- **Current Measured Behavior**: HIGH preset runs the 512px Reflector water pass at 60 Hz (maxHz=60) rendering all scene objects including VFX particles, stars, pad rings, and tiny traffic props.
- **Supporting Evidence**: src/render-quality.js (waterReflectionHz: 60), src/water-reflection.js:67, experiments/ab-results.json (Exp A reduced Stage 1 p50 draws 419.5 -> 394.5 when hiding VFX/stars/traffic).
- **Root Cause**: Reflector camera copies camera.layers.mask verbatim and triggers every 16.6 ms instead of 33.3 ms (30 Hz); manual scene.traverse adds CPU overhead if done naively.
- **Proposed Optimization**: Set default HIGH waterReflectionHz to 30 and assign non-reflective micro-objects (VFX system, stars, tiny street vehicles, pad rings) a Three.js REFLECTION_SKIP_LAYER excluded by reflector.camera.layers in O(1) without scene.traverse().
- **Expected Benefit**: Halves water reflection pass CPU/GPU frequency (60 Hz -> 30 Hz) and cuts ~20-35 superfluous draws per reflection capture with zero scene traversal cost.
- **Confidence**: High (draw reduction observed in Exp A; Layer bitmask removes scene.traverse overhead)
- **Implementation Complexity**: Low (1-2 days)
- **Visual or Gameplay Tradeoffs**: Water reflection ripples remain smooth at 30 Hz; tiny street cars/smoke particles omitted from blurred 512px planar water reflection.
- **Affected Systems**: src/water-reflection.js, src/render-quality.js, src/view.js, src/vfx.js, src/living-world-props.js
- **Dependencies**: None
- **Regression Risks**: Forgetting to enable layer 0 + custom layers carefully could hide buildings/landmarks in reflection if inverted.
- **Acceptance Criteria**: waterReflection stats report <= 30 updates/sec on High and -20 to -35 draws on Stage 1 reflection pass; waterfront buildings and sky reflections remain intact.
- **Benchmark Methodology**: Capture waterReflection.stats.lastPassDraws and frame timestamps via cpu-profile-and-pacing harness on Stage 1 and Stage 7.
- **Rollback Considerations**: Restore reflector.camera.layers.mask = camera.layers.mask and waterReflectionHz: 60.

### PERF-006 [P1] (Measured Code Defect + Calculated Impact): Convert all 51 gp01 WebPs and 59 src WebPs to mipmapped KTX2 (UASTC + Zstd)

- **Current Measured Behavior**: 138 public/atlas/tex assets ship KTX2 (27.47 MiB desktop BC7 VRAM vs 109.87 MiB RGBA8), while 51 gp01/tex/*.webp (88.00 MiB RGBA8 VRAM) and 59 src/textures/*.webp (up to 301.33 MiB RGBA8 VRAM incl. 12x 1024px VFX sheets) load uncompressed into GPU memory.
- **Supporting Evidence**: data/asset-census.json (gp01UncoveredRgba8VramBytes = 92,274,675 B; srcBundledWebpRgba8VramBytes = 315,970,890 B) and src/ktx2-loader.js:31 (/atlas/tex/ regex only).
- **Root Cause**: ktx2UrlFromWebpUrl() ignores /gp01/tex/ and bundled src/textures/; pipeline lacks KTX-Software CLI automation.
- **Proposed Optimization**: Install Khronos KTX-Software (Apache-2.0) in offline build tooling, encode gp01/tex and src/textures (VFX, foliage, biome facades) to UASTC KTX2 with pre-generated mipmaps + Zstd supercompression, and extend ktx2-loader.js URL resolution.
- **Expected Benefit**: Reduces decoded GPU texture VRAM by ~250-300 MiB (~4:1 BC7 on desktop, ASTC/ETC2 on mobile) and shifts decompression + mipmapping off the main UI thread into Basis WASM workers.
- **Confidence**: High (calculated 4:1 BC7 block ratio matching already-measured 138 public KTX2 textures in asset-census.json)
- **Implementation Complexity**: Medium (4-6 days pipeline scripting + visual QA on normal/ORM/sRGB flags)
- **Visual or Gameplay Tradeoffs**: Minimal with UASTC RDO-off/high-quality settings; verify linear ORM/normal maps do NOT use sRGB colorSpace.
- **Affected Systems**: src/ktx2-loader.js, src/gp01-assets.js, src/vfx.js, src/world.js, package.json build scripts
- **Dependencies**: None (requires installing OSS ktx tool)
- **Regression Risks**: Wrong sRGB vs Linear colorSpace flag on KTX2 normal/ORM/6-way basis textures alters lighting response.
- **Acceptance Criteria**: 100% of gp01/tex and major >256px src textures load as KTX2 in Chrome; Stage 7 estTextureBytes drops >= 120 MiB vs baseline.
- **Benchmark Methodology**: Run audit-assets.mjs and inspect WebGL glResources.estTextureBytes on Stage 1 & Stage 7.
- **Rollback Considerations**: Keep ktx2-loader fallback to WebP or feature-flag URL rewrite.

### PERF-007 [P1] (Measured Code Defect + Calculated Impact): Remove toNonIndexed() vertex bloat in gp01-assets.js and add EXT_meshopt_compression to 70 GLBs

- **Current Measured Behavior**: All 70 GLBs use KHR_mesh_quantization (6.12 MiB raw / 2.68 MiB gzip, 136k tris) with 0/70 EXT_meshopt_compression; gp01-assets.js calls geometry.toNonIndexed() at load time expanding vertex buffers up to 3x.
- **Supporting Evidence**: data/asset-census.json (glbTotals: meshoptCount=0, quantizedCount=70) and src/gp01-assets.js optimizeGp01Template().
- **Root Cause**: Historical flat/faceted normal helper forced non-indexed vertices instead of authoring split creases offline in Blender/gltfpack; missing MeshoptDecoder registration.
- **Proposed Optimization**: Preprocess GLBs offline with gltfpack -cc (MIT, retains quantization + adds EXT_meshopt_compression while baking sharp normals into compact indexed buffers), wire THREE MeshoptDecoder into GLTFLoader, and delete runtime toNonIndexed().
- **Expected Benefit**: Reduces GLB download size ~30-50% over HTTP, shrinks vertex buffer VRAM/upload up to 2.5x on hero/boss aircraft, and restores GPU post-transform vertex cache reuse.
- **Confidence**: High for download/VBO byte reductions; Medium for overall GPU ms impact (~0.2-0.5 ms)
- **Implementation Complexity**: Medium (3-4 days)
- **Visual or Gameplay Tradeoffs**: None if Blender/gltfpack tangent/normal creases match existing shading.
- **Affected Systems**: src/gp01-assets.js, src/atlas-pbr.js, public/**/*.glb
- **Dependencies**: OSS gltfpack binary installation
- **Regression Risks**: Unverified shading seam changes on curved fuselage hulls if gltfpack merges across intentional hard edges (-kn preserves normals).
- **Acceptance Criteria**: 70/70 GLBs pass audit-assets.mjs with meshoptCount=70; 604/604 tests pass; Stage 1/7 boss fixtures match baseline silhouettes.
- **Benchmark Methodology**: Compare audit-assets.mjs GLB compressed/transfer bytes and runtime live buffer bytes pre/post.
- **Rollback Considerations**: Commit clean quantized/unpacked GLB backups or re-export from source blend files.

### PERF-008 [P1] (Measured Finding): Fix multi-tick catch-up control replay bug duplicating edge-triggered actions

- **Current Measured Behavior**: During any frame >33.4 ms (or stall clamp up to 120 ms = 7 ticks), main.js passes the identical sampled controls object across every fixed tick iteration, re-triggering rocket/flare/shield/suppress/wingmateCmd multiple times from one input.
- **Supporting Evidence**: src/main.js:1560-1569 and src/input.js:485-558; verified safely fixed inside Exp C (604/604 tests pass).
- **Root Cause**: Discrete one-shot triggers queued by input.sample() are not cleared after the first fixed-step tick consumes them.
- **Proposed Optimization**: Zero discrete edge/one-shot fields (rocket, shield, flare, suppress, wingmateCmd, wingmateDoctrine, radioChoice, wheelTrimDelta) on controls immediately after tick 0 inside the while(accumulator >= 1/60) loop.
- **Expected Benefit**: Prevents unintended multi-rocket/multi-flare consumption and score/ammo desync during frame hiccups on low-end GPUs or slow tabs.
- **Confidence**: High (verified patch in exp-c.patch, 604/604 tests passing)
- **Implementation Complexity**: Trivial (< 0.5 day, including dedicated multi-tick regression unit test)
- **Visual or Gameplay Tradeoffs**: Strictly fixes an input bug; held fire/boost continue cleanly.
- **Affected Systems**: src/main.js
- **Dependencies**: None
- **Regression Risks**: Ensure continuous hold inputs (firing, boost, moveX/moveZ, rocketHold) remain untouched across sub-steps.
- **Acceptance Criteria**: New unit test feeding dt=0.05 (3 ticks) with queued rocket:true fires exactly 1 rocket; 604/604+ tests pass.
- **Benchmark Methodology**: Unit test assertion on multi-step tick count vs rocket/flare ammo decrement.
- **Rollback Considerations**: Single conditional line in src/main.js.

### PERF-009 [P1] (Measured Finding): Eliminate per-retry +2 JSEventListeners leak and audit secondary texture/render cache disposal

- **Current Measured Behavior**: 20 consecutive Stage 7 Pause -> Retry cycles monotonically leak +2 JSEventListeners per retry (196 -> 234), and stage transitions still retain +117 textures even after CSM material cleanup (Exp B).
- **Supporting Evidence**: data/lifecycle-soak.json (retry20x) and experiments/ab-results.json (Exp B leakSweep: hangar_initial 76 tex -> hangar_final 193 tex).
- **Root Cause**: UI/HUD/pause retry teardown re-attaches listeners without AbortController/removeEventListener, and renderer/loader/mission-lighting/world leave un-disposed textures or RenderTargets across transitions.
- **Proposed Optimization**: Track event listeners per mission/retry lifecycle with an AbortController; instrument Texture allocations cleanly in a dev/test sweep to trace exact source of the +117 retained textures across Stages 1-5 and invoke .dispose() on mission teardown.
- **Expected Benefit**: Brings per-retry listener delta to 0 and reduces multi-stage live WebGL texture retention from +117 to <= +15.
- **Confidence**: High for listener leak (linear +2.0/retry signal); High for secondary texture trace feasibility
- **Implementation Complexity**: Low-Medium (2-3 days)
- **Visual or Gameplay Tradeoffs**: None.
- **Affected Systems**: src/main.js, src/view.js, src/world.js, src/mission-lighting.js, src/atlas-pbr.js
- **Dependencies**: PERF-002
- **Regression Risks**: Unregistering a persistent window/canvas listener instead of per-run listeners would break retry UI controls; test pause/retry interaction.
- **Acceptance Criteria**: 20x retry soak shows <= +0 net listener drift after R2; 10-stage sweep shows <= +15 live textures after returning to Hangar.
- **Benchmark Methodology**: Run bench-deep-profile.mjs retry20x and campaignTransitionSweep using CDP Performance.getMetrics and glResources.
- **Rollback Considerations**: Localized listener cleanup via AbortController and disposal helpers.

### PERF-010 [P1] (Measured Finding): Cache drawRadar() static map background onto an offscreen canvas

- **Current Measured Behavior**: view.js drawRadar() is the #1 application JavaScript CPU hotspot (4.74% / 468.6 ms on Stage 10, 2.13% / 337.3 ms on Stage 7), re-stroking every road segment and building rectangle on Canvas2D every rendered frame.
- **Supporting Evidence**: data/cpu-profile-and-pacing.json (Stage 7 & Stage 10 CDP self-time profiles) and experiments/exp-a.patch implementation.
- **Root Cause**: drawRadar() calls clearRect(), redraws radarLand, iterates roads.segments, and draws all tall obstacles from scratch at 60-200 FPS.
- **Proposed Optimization**: Cache static landmass, road segments, and static building rectangles per world/canvas size on an offscreen HTMLCanvasElement (_radarBg), then blit with c.drawImage(this._radarBg, 0, 0) plus only dynamic unit blips/pings per frame (optionally throttled to 30 Hz).
- **Expected Benefit**: Cuts Canvas2D main-thread radar CPU draw work ~60-80% (~0.4-1.0 ms saved per frame on slower CPUs/laptops).
- **Confidence**: High (implementation validated in Exp A; 604/604 tests pass)
- **Implementation Complexity**: Trivial (< 1 day)
- **Visual or Gameplay Tradeoffs**: Zero visible change; invalidate _radarBg whenever this.world or radar canvas dimensions change.
- **Affected Systems**: src/view.js
- **Dependencies**: None
- **Regression Risks**: Stale radar background if a mission dynamically modifies static terrain obstacles without invalidating _radarBg.
- **Acceptance Criteria**: CDP Profiler drawRadar self% on Stage 10 drops below 1.5%; radar visuals match baseline across all 10 stages.
- **Benchmark Methodology**: Run bench-deep-profile.mjs CDP Profiler on Stage 10 pre/post patch.
- **Rollback Considerations**: Revert drawRadar caching in src/view.js.

### PERF-011 [P1] (Measured Finding): Remove hardcoded 1200ms setTimeout deferral on Hangar WebGL boot

- **Current Measured Behavior**: First WebGL context waits 1,249.5 ms (warm) to 1,341.2 ms (cold) before initializing, holding deckReadyMs at 1.58s - 1.82s even when local assets load in <70 ms.
- **Supporting Evidence**: data/baseline-benchmarks.json (startup cold/warm runs) and src/main.js deferred view.js import timer.
- **Root Cause**: main.js uses a hardcoded 1200ms timeout before importing ./view.js instead of scheduling immediately after first interactive Hangar paint.
- **Proposed Optimization**: Preload view chunks with Vite modulepreload and trigger view.js import via double-requestAnimationFrame / requestIdleCallback({ timeout: 150 }) immediately after #menu renders.
- **Expected Benefit**: Reduces time-to-first-WebGL-frame and deckReadyMs by ~900-1,100 ms (~2x faster Hangar readiness) while keeping HTML menu interactive at ~25 ms.
- **Confidence**: High (1200ms delay directly observed in source and firstGlContextMs telemetry)
- **Implementation Complexity**: Low (1 day + verify early-#launch unit test #6)
- **Visual or Gameplay Tradeoffs**: None; existing early-#launch handler must stay intact.
- **Affected Systems**: src/main.js, index.html
- **Dependencies**: PERF-001 (prevents immediate Hangar compile stall while user hovers menu)
- **Regression Risks**: Test #6 in unit suite tests early #launch before FlightView completes; verify timer/idle mock still satisfies test contract.
- **Acceptance Criteria**: Warm deckReadyMs <= 650 ms; menuVisibleMs remains <= 50 ms; test #6 and all 604+ tests pass.
- **Benchmark Methodology**: Run bench-core.mjs runStartupBenchmarks cold & warm.
- **Rollback Considerations**: Restore 1200ms timeout constant.

### PERF-012 [P1] (Measured Code Defect + Calculated Impact): Decouple dynamic carMeshes from static tower/building batches and suppress zero-matrix legacy draws

- **Current Measured Behavior**: world.js packs dynamic traffic cars into static box:white/box:glass/box:warm/box:red InstancedMeshes, disabling frustum culling (frustumCulled=false) and forcing DynamicDrawUsage on static lights/towers; living-world-props.js zeroes car matrices instead of disabling unused draws.
- **Supporting Evidence**: src/world.js:1066-1090 and src/living-world-props.js:167-176.
- **Root Cause**: Shared material batching reused static instanced boxes for dynamic traffic transforms.
- **Proposed Optimization**: Split moving cars into dedicated carMeshes InstancedMesh batches separated from static box markings so static batches stay StaticDrawUsage with frustumCulled=true, and set dedicated carMeshes.visible = false once atlas PBR vehicles upgrade.
- **Expected Benefit**: Restores hardware/Three frustum culling on static white/glass/warm/red city boxes and removes 4 wasted shadow+main InstancedMesh draws once GLB traffic loads.
- **Confidence**: High (verified in world.js/living-world-props.js source)
- **Implementation Complexity**: Low (1-2 days)
- **Visual or Gameplay Tradeoffs**: Zero visual loss; preserves static tower red strobes cleanly (which Exp A analysis caught).
- **Affected Systems**: src/world.js, src/living-world-props.js
- **Dependencies**: None
- **Regression Risks**: If car upgrade partially fails, only unset carMeshes.visible=false when all car entries report upgraded=true.
- **Acceptance Criteria**: Static box:* meshes have frustumCulled=true; dedicated carMeshes hide automatically after livingWorldReady; tower strobes still blink.
- **Benchmark Methodology**: Inspect scene draw counts and visual strobe visibility on Stage 1 and Stage 2.
- **Rollback Considerations**: Keep legacy merged batching behind flag if needed.

### PERF-013 [P2] (Architectural Hypothesis): Stagger far CSM cascade updates and exclude small peripheral clutter from shadow maps

- **Current Measured Behavior**: 3x 2048x2048 CSM shadow cascades render 187-313 draws and 268k-368k triangles every frame across all 10 stages even when outer cascade 2 (maxFar=280) shifts negligibly.
- **Supporting Evidence**: data/cpu-profile-and-pacing.json pass breakdowns (fbo 1..3 draws/tris) and src/csm-shadows.js:141-159.
- **Root Cause**: All 3 CSM light frustums update every frame and traverse the full scene; small bushes, low props, and distant clutter keep castShadow=true across all cascades.
- **Proposed Optimization**: Update CSM Cascade 2 at half rate (30 Hz / alternating frames) using camera displacement threshold, remove bindScene() full scene.traverse() per frame (use scene dirty flag / Object3D added event), and restrict castShadow on sub-2m clutter.
- **Expected Benefit**: Estimated -60 to -100 shadow draw calls on alternating frames (~0.4-1.0 ms GPU/CPU savings on Intel iGPU and dense Stage 6/7).
- **Confidence**: Medium (hypothesis backed by measured pass breakdown: CSM consumes ~50% of all scene draws)
- **Implementation Complexity**: Medium (3-4 days, requires WebGLRenderer shadow.autoUpdate coordination)
- **Visual or Gameplay Tradeoffs**: Outer-ring (>140m) shadows lag by at most 16.6 ms during rapid high-speed camera pans.
- **Affected Systems**: src/csm-shadows.js, src/view.js, src/world.js
- **Dependencies**: PERF-002
- **Regression Risks**: Moving entities passing outer cascade could briefly show stale shadow if frustum cadence is too slow.
- **Acceptance Criteria**: Stage 6/7 average offscreen shadow draws drop >= 20% with zero visible near-field shadow detachment.
- **Benchmark Methodology**: Compare fbo 1..3 draw counts and gpuP50 on Stage 6 & Stage 7 High/Balanced.
- **Rollback Considerations**: Reset outer cascade update cadence to every frame.

### PERF-014 [P2] (Measured Code Defect + Calculated Impact): Add sub-tick render pose interpolation (alpha) for smooth 120/144+ Hz motion

- **Current Measured Behavior**: Simulation runs fixed 1/60s ticks while view renders directly at last integer tick position without interpolating accumulator remainder (accumulator * 60), causing 16.7 ms cadence judder on high-Hz panels.
- **Supporting Evidence**: src/main.js:1558-1570 and high native rAF rate (>140-200 Hz measured in benchmark runs).
- **Root Cause**: main.js computes accumulator remainder cleanly yet discards alpha when updating Three.js transforms in view.update().
- **Proposed Optimization**: Expose alpha = Math.min(1, Math.max(0, accumulator * 60)) to view update so helicopter/aircraft, enemies (already storing previousPosition), projectiles, and camera target render interpolated positions.
- **Expected Benefit**: Eliminates beat judder between 60 Hz simulation and 90/120/144/240 Hz monitors without altering deterministic 1/60s physics.
- **Confidence**: High (standard fixed-step render interpolation pattern; previousPosition already maintained)
- **Implementation Complexity**: Medium (2-3 days)
- **Visual or Gameplay Tradeoffs**: Adds at most 16.67 ms visual-vs-sim trail latency vs discrete snap while making motion continuous.
- **Affected Systems**: src/main.js, src/view.js
- **Dependencies**: PERF-008
- **Regression Risks**: Ensure pause, retry, death, and hitstop snap alpha cleanly to 1.0 so entities never lerp across respawn teleports.
- **Acceptance Criteria**: Visual entity transforms interpolate smoothly across two 120 Hz frames between ticks; zero teleport streaks on respawn/retry.
- **Benchmark Methodology**: Record per-frame camera/helicopter delta variance at 120 Hz uncapped rAF; unit test interpolation reset on teleport.
- **Rollback Considerations**: Pass alpha = 1 constant to disable interpolation.

### PERF-015 [P2] (Measured Finding): Deploy dense-map spatial hash (N >= 24), in-place array compaction, and zero-alloc get target()

- **Current Measured Behavior**: Exp C proved bare FlightGame.tick() takes 58.90 us (0.36% of frame) when obstaclesCount=5, so naive WeakMap grid lookup adds +6.8 us on small maps; meanwhile per-tick .filter() calls and rescues.filter().sort() in get target() create avoidable GC pressure in dense world.js maps (40-150 obstacles).
- **Supporting Evidence**: experiments/ab-results.json (control nodeSim5k 58.90 us vs expC 65.73 us on N=5; tests/boss.test.mjs exposed time-cache bug cleanly) and src/game.js:229,1136,1252.
- **Root Cause**: Repeated .filter() allocations on enemies/shots/hazards/pickups and O(N_obstacles) linear scans in altitude.js/air-combat.js/los-occlusion.js scale poorly when world.js injects dense obstacle arrays.
- **Proposed Optimization**: Keep zero-alloc live linear scan in game.target (without stale time cache) and in-place array compaction from Exp C, rebuild the 2D uniform obstacle grid inside game.setObstacles() directly on the object when obstacles.length >= 24 (zero WeakMap overhead), and avoid terrainEntry cuts.sort() allocation.
- **Expected Benefit**: Zero per-tick array filter/target allocations and O(1) cell lookup during heavy 100+ building combat without regressing sparse test arenas.
- **Confidence**: High (604/604 pass proven; WeakMap cost eliminated by higher N>=24 threshold and setObstacles prebuild)
- **Implementation Complexity**: Low-Medium (2 days)
- **Visual or Gameplay Tradeoffs**: None (exact deterministic parity with linear scan).
- **Affected Systems**: src/game.js, src/altitude.js, src/air-combat.js, src/los-occlusion.js
- **Dependencies**: None
- **Regression Risks**: Stale spatial grid if callers push onto game.obstacles without calling setObstacles() (guard via length check).
- **Acceptance Criteria**: 604/604+ tests pass; 5,000-tick benchmark with 120 world obstacles runs faster than baseline with < 2 MiB heap delta.
- **Benchmark Methodology**: Extend runNodeSimBenchmark to include 120 injected city obstacles alongside Stage 7 bare harness.
- **Rollback Considerations**: Bypass spatial grid lookup and keep standard loops.

### PERF-016 [P2] (Measured Finding): Fix /dev/gpu-review.html renderer.info.triangles=1 blind spot and wire live GPU timer queries

- **Current Measured Behavior**: Dev GPU review tool reports renderer.info.render.triangles = 1 because EffectComposer resets renderer.info per pass, obscuring true 488k - 693k full-frame triangle counts.
- **Supporting Evidence**: data/cpu-profile-and-pacing.json (bossStressFixture across all 10 stages: devTris=1 vs fullWrapTrisP50=487,972 - 692,911).
- **Root Cause**: Three.js renderer.info.autoReset=true clears counters before each EffectComposer pass, leaving only the final OutputPass quad visible after composer.render().
- **Proposed Optimization**: Set renderer.info.autoReset = false during composed frame capture, reset once at frame begin, and add optional EXT_disjoint_timer_query_webgl2 elapsed GPU ms readout into /dev/gpu-review.html.
- **Expected Benefit**: Restores accurate per-frame draw, triangle, and GPU pass visibility for artists and engineers reviewing boss and biome builds.
- **Confidence**: High (defect verified across 10 stages)
- **Implementation Complexity**: Trivial (1 day)
- **Visual or Gameplay Tradeoffs**: Dev-only tooling improvement; zero production runtime overhead.
- **Affected Systems**: dev/gpu-review.html, src/view.js, src/perf-budget.js
- **Dependencies**: None
- **Regression Risks**: Forgetting to restore autoReset=true after capture keeps totals accumulating across frames.
- **Acceptance Criteria**: /dev/gpu-review.html reports full-frame ~488k-693k triangles matching wrapped WebGL totals rather than 1.
- **Benchmark Methodology**: Compare dev GPU review reported totals against scripts/bench-deep-profile.mjs wrapped totals on Stage 1 & 2.
- **Rollback Considerations**: Revert dev helper change cleanly.

### PERF-017 [P2] (Measured Finding): De-duplicate 138 atlas/tex WebPs (2.51 MiB) and enforce asset-manifest CI check

- **Current Measured Behavior**: dist/ ships 138 public/atlas/tex/*.webp files (2,635,030 B) 100% duplicated by 138 /ktx2/*.ktx2 siblings, inflating total build weight unnecessarily without a manifest validation gate.
- **Supporting Evidence**: data/asset-census.json (duplicationAndGaps: atlasTexWebpCount=138, duplicatedByKtx2Count=138, rawBytes=2,635,030 B).
- **Root Cause**: Vite copies public/ verbatim without stripping redundant WebP fallbacks after KTX2 generation; no CI build gate validates asset formats or budgets.
- **Proposed Optimization**: Once PERF-006 establishes universal KTX2 UASTC/ETC1S coverage across desktop BC7 & mobile ASTC/ETC2/RGBA fallback via Basis WASM, exclude duplicated WebPs from dist/ (or route optional legacy fallback via manifest), and run audit-assets.mjs --check in CI.
- **Expected Benefit**: Cuts build artifact & cache storage by -2.51 MiB immediately and guarantees zero uncompressed >512px textures or non-quantized GLBs slip into future PRs.
- **Confidence**: High (exact bytes measured in asset-census.json)
- **Implementation Complexity**: Low (2 days)
- **Visual or Gameplay Tradeoffs**: Requires functional basis_transcoder.wasm (already mandatory in dist/basis/) on devices lacking compressed GPU formats (Basis transcodes cleanly to RGBA fallback).
- **Affected Systems**: public/atlas/tex/, vite.config.js, package.json, docs/perf-audit-20261125/scripts/audit-assets.mjs
- **Dependencies**: PERF-006
- **Regression Risks**: If basis_transcoder.wasm fails offline CSP/MIME or older environments, fallback WebP is absent unless retained behind a build flag.
- **Acceptance Criteria**: dist/ size decreases by >= 2.5 MiB; KTX2 assets load with zero 404s across RTX 5060 Ti, Intel iGPU, and software backends.
- **Benchmark Methodology**: Run audit-assets.mjs and inspect Network requests during 10-stage load test.
- **Rollback Considerations**: Restore public/atlas/tex/*.webp copy in Vite config.

### PERF-018 [P2] (Measured Finding): Unblock ATLAS-01 RTX 3090 headless Chromium and automate CI perf + lifecycle gates

- **Current Measured Behavior**: ATLAS-01 houses a physical RTX 3090 (24576 MiB, driver 580.178.04) and Playwright chrome-headless-shell, yet browser benchmarks fail to start due to missing libnspr4.so and missing render/video groups on /dev/dri/renderD128.
- **Supporting Evidence**: data/hardware-inventory.json (atlas01HeadlessCheck) and ASTRAEUS-01 probe verification.
- **Root Cause**: playwright install-deps chromium was never executed on ATLAS-01, and user orion lacks render/video supplementary group membership.
- **Proposed Optimization**: Install Playwright OS libs on ATLAS-01, grant user orion render/video group membership, verify hardware RTX 3090 ANGLE/Vulkan WebGL2 via probe script, and wire scripts/bench-core.mjs + lifecycle checks as a nightly/PR CI job.
- **Expected Benefit**: Unlocks continuous Linux NVIDIA RTX 3090 automated headless regression testing without tying up the primary Windows workstation or running software rasterizers.
- **Confidence**: High (exact missing library and DRI group permissions verified directly on ATLAS-01)
- **Implementation Complexity**: Low (1 day sysadmin + CI YAML)
- **Visual or Gameplay Tradeoffs**: None.
- **Affected Systems**: ATLAS-01 host config, package.json, CI workflows
- **Dependencies**: Operator sudo on ATLAS-01
- **Regression Risks**: Running CI benchmarks while GPU-heavy Atlas workloads execute creates noisy p95 comparisons; schedule or lock GPU.
- **Acceptance Criteria**: ATLAS-01 probe returns NVIDIA RTX 3090 renderer string (non-llvmpipe/SwiftShader) and completes Stage 1/7 + lifecycle soak cleanly.
- **Benchmark Methodology**: Run probe-hardware-and-backends.mjs and lifecycle soak suite on ATLAS-01.
- **Rollback Considerations**: Local ASTRAEUS-01 Windows harness remains functional independently.

### PERF-019 [P2] (Architectural Hypothesis): Gate 32-light dynamic loop by mesh eligibility/tier and optimize 6-tap VFX flipbook overdraw

- **Current Measured Behavior**: multi-light.js injects a MAX_DYNAMIC_LIGHTS=32 loop into every scene MeshStandardMaterial, while vfx.js ncSampleFlipbook() performs 6 RGBA texture lookups (2 temporal frames x col/pos/neg 1024px WebP) per fragment on dense overlapping billboards.
- **Supporting Evidence**: src/multi-light.js, src/vfx.js:80-90, and Stage 6/7 heavy fragment times on Intel iGPU (26.3-40.2 ms).
- **Root Cause**: Unconditional 32-light shader loop across background/rooftop/minor materials and full temporal dual-frame 6-way texture fetches on distant or low-tier smoke particles.
- **Proposed Optimization**: Scale active loop max lights by quality tier (32/16/8), skip multi-light shader hook on static distant facade/roof clutter, and use single-frame 3-tap sampling on distant/Balanced VFX particles paired with PERF-006 KTX2 textures.
- **Expected Benefit**: Estimated -15% to -30% fragment ALU & texture bandwidth in heavy combat explosions on integrated GPUs and mobile devices.
- **Confidence**: Medium-High (fragment shader sample counts verified in vfx.js/multi-light.js)
- **Implementation Complexity**: Medium (3-4 days)
- **Visual or Gameplay Tradeoffs**: Subtle stepping on distant smoke fade when temporal mix is disabled below Ultra/High.
- **Affected Systems**: src/multi-light.js, src/vfx.js, src/render-quality.js
- **Dependencies**: PERF-004, PERF-006
- **Regression Risks**: Uniform vs define mismatch could re-trigger shader recompilation if light count changes dynamically; keep fixed per tier.
- **Acceptance Criteria**: Combat explosion burst on Stage 7 Intel iGPU Balanced tier holds <= 15 ms gpuP95.
- **Benchmark Methodology**: Run combat VFX burst benchmark on Stage 7 measuring gpuP50/gpuP95 on Intel DEV_7D67.
- **Rollback Considerations**: Revert quality gating define/uniform to 32 lights and 6-tap sampling.

### PERF-020 [P2] (Measured Code Defect + Calculated Impact): Replace eager refs===0 eviction in atlas-pbr.js with bounded LRU texture/material cache

- **Current Measured Behavior**: atlas-pbr.js SHARED_CACHE immediately disposes and deletes KTX2/WebP texture sets as soon as refs drops to zero during stage unload or retry, forcing redundant WASM KTX2 transcodes on retry or return visits.
- **Supporting Evidence**: src/atlas-pbr.js inspect lines (SHARED_CACHE refs===0 immediate dispose) and data/lifecycle-soak.json retry/sweep KTX2 churn.
- **Root Cause**: Zero-capacity hysteresis in reference-counted asset cache.
- **Proposed Optimization**: Add a small bounded LRU cache (e.g., max 48 unused texture sets / ~96 MiB budget) retaining recently used textures across rapid Retry and adjacent stage loads while deterministically evicting beyond cap or on context loss.
- **Expected Benefit**: Cuts Retry and repeat-stage reload times and prevents redundant Basis WASM CPU spikes on restart.
- **Confidence**: Medium-High
- **Implementation Complexity**: Low-Medium (2 days)
- **Visual or Gameplay Tradeoffs**: Holds up to bounded ~64-96 MiB warm LRU VRAM cap instead of full immediate purge.
- **Affected Systems**: src/atlas-pbr.js, src/view.js (prepareGraphicsRecovery)
- **Dependencies**: PERF-002, PERF-009 (only add LRU after leak tracking distinguishes intentional LRU from leaks!)
- **Regression Risks**: Must flush entire LRU cache cleanly inside prepareGraphicsRecovery() and fail CI leak test ONLY if cache grows past bounded cap.
- **Acceptance Criteria**: Retry after mission pause completes < 350 ms with zero Basis re-transcode; bounded LRU never exceeds configured cap across 10 stages.
- **Benchmark Methodology**: Time Pause -> Retry restart latency and liveTextures stability over 10 transitions.
- **Rollback Considerations**: Set LRU max entries to 0 to restore immediate eviction.

### PERF-021 [P2] (Measured Finding): Fix mobile portrait (390x844 DPR 3) zero-draw / console error startup path

- **Current Measured Behavior**: Under Chrome headless mobile portrait emulation (390x844, dpr=3, mobile=true), Stage 1 & 7 reported 7 runtime errors and 0 wrapped draws / 300x150 default canvas backing size despite HUD becoming visible, whereas landscape emulated mobile ran cleanly at 135.58 FPS.
- **Supporting Evidence**: data/diagnostics-anomalies.json (mobilePortraitCheck: drawingBufferWidth=300, drawingBufferHeight=150, framesLen=0, errors=7).
- **Root Cause**: Portrait-specific framePortraitHangar / canvas resize or WebGL initialization sequence throws or stalls on initial portrait mount when resize/aspect triggers synchronously.
- **Proposed Optimization**: Reproduce with Chrome Console capture to isolate the 7 portrait exceptions, guard resize/framebuffer setup when canvas rect settles asynchronously, and validate touch portrait playability end to end.
- **Expected Benefit**: Eliminates portrait startup failure and ensures accurate mobile-portrait telemetry and playable phone layouts.
- **Confidence**: High (defect directly captured in diagnostics-anomalies.json; root cause error text needs console trace)
- **Implementation Complexity**: Low (1-2 days)
- **Visual or Gameplay Tradeoffs**: None.
- **Affected Systems**: src/view.js, src/main.js
- **Dependencies**: None
- **Regression Risks**: May affect portrait camera framing in framePortraitHangar if canvas CSS layout changes.
- **Acceptance Criteria**: 390x844 DPR 3 portrait Stage 1 & Stage 7 launch with 0 exceptions, non-zero drawingBufferWidth (~1170 px or capped), and valid draw calls.
- **Benchmark Methodology**: Extend diag-anomalies.mjs logging exact console exception messages on 390x844 DPR 3.
- **Rollback Considerations**: Localized guard in view.resize()/initPostProcessing().

### PERF-022 [P2] (Measured Code Defect + Calculated Impact): Offload bakeShorelineSdf() distance field generation and Basis/Meshopt decode cleanly to Web Workers

- **Current Measured Behavior**: world.js:40-87 bakeShorelineSdf() executes a synchronous 384x384 CPU distance-to-land/base grid loop (~147,456 cells) on mission construction while GLTFLoader/KTX2Loader share main-thread coordination.
- **Supporting Evidence**: src/world.js:80, asset-census.json (basis_transcoder.wasm), and baseline startup/transition timings.
- **Root Cause**: Procedural shoreline SDF calculation runs synchronously on UI thread during world initialization instead of pre-baking per fixed map layout or running in a worker.
- **Proposed Optimization**: Cache baked shoreline DataTexture per static mapKind (maps 0-9 have static land/base shapes!) OR pre-bake / offload to an asynchronous worker transferring an ArrayBuffer zero-copy, and configure KTX2Loader worker pool concurrency to Math.min(4, hardwareConcurrency/2).
- **Expected Benefit**: Eliminates ~15-40 ms mission-switch CPU spike and speeds concurrent KTX2 texture readiness.
- **Confidence**: High (static map land geometries mean per-map SDF cache hits 100% on retries/repeats)
- **Implementation Complexity**: Low-Medium (2 days)
- **Visual or Gameplay Tradeoffs**: Zero if cached/computed identically.
- **Affected Systems**: src/world.js, src/ktx2-loader.js
- **Dependencies**: PERF-006
- **Regression Risks**: Ensure cached shoreline DataTexture is not disposed across retries if shared, or clone cheap Uint8Array buffer.
- **Acceptance Criteria**: Zero synchronous >10 ms SDF loop on mission load; shoreline foam matches baseline pixel-for-pixel.
- **Benchmark Methodology**: Time createWorld() execution duration across Stages 1-10 cold and on retry.
- **Rollback Considerations**: Call synchronous bakeShorelineSdf() directly.

### PERF-023 [P3] (Architectural Hypothesis): Split src/view.js (3,156 LOC) monolith into decoupled rendering, HUD, radar, and lifecycle modules

- **Current Measured Behavior**: src/view.js combines WebGL2 renderer setup, EffectComposer passes, DOM HUD locks/callouts, Canvas2D radar, camera chase physics, and context recovery into one 3,156-line file.
- **Supporting Evidence**: Source line audit (view.js=3,156 LOC, main.js=1,860 LOC, vfx.js=2,031 LOC, game.js=2,007 LOC) and CDP profile showing mixed DOM/Canvas2D/GL costs.
- **Root Cause**: Organic feature growth across v1-v7 without submodule extraction or read-only HUD view-model boundaries.
- **Proposed Optimization**: Incrementally extract src/render/post-pipeline.js, src/render/scene-lifecycle.js, src/ui/radar-canvas.js, and src/ui/hud-locks.js (with dirty-threshold transform guards >0.25 px) without breaking public FlightView API.
- **Expected Benefit**: Reduces DOM style-recalc jitter, isolates WebGL pass testing, and improves onboarding/review speed across rendering & UI disciplines.
- **Confidence**: High (maintainability) / Low-Medium (direct FPS gain beyond PERF-010)
- **Implementation Complexity**: Medium-High (1-2 weeks incremental refactor)
- **Visual or Gameplay Tradeoffs**: None.
- **Affected Systems**: src/view.js, src/main.js, tests/
- **Dependencies**: PERF-001, PERF-002, PERF-003, PERF-010
- **Regression Risks**: Breaking internal method bindings expected by existing tests or dev/gpu-review.html.
- **Acceptance Criteria**: 604/604+ tests pass, dev/gpu-review.html and FlightView API remain 100% compatible, view.js < 1,200 LOC.
- **Benchmark Methodology**: Full regression suite + Chrome Stage 1/7 verification.
- **Rollback Considerations**: Incremental ES module re-exports allow trivial per-PR revert.

### PERF-024 [P3] (Architectural Hypothesis): Consolidate CSM, multi-light, and height-fog shader patches cleanly to slash program permutations

- **Current Measured Behavior**: Three independent onBeforeCompile patches (heightFog, csm-shadows, multi-light) produce 232-341 unique WebGLProgram variants per stage and fragile hook ordering.
- **Supporting Evidence**: data/baseline-benchmarks.json (Stage 7 progs=341), src/csm-shadows.js:68, src/multi-light.js, src/world.js:1022.
- **Root Cause**: Material-by-material string injection + customProgramCacheKey combinations across materials that could share common Uber-shader uniforms or conditional light loops.
- **Proposed Optimization**: Unify shared world PBR shader extensions through one ordered compositing helper with shared Uniform Buffer / uniform flags rather than multiplicative #define permutations.
- **Expected Benefit**: Shrinks total shader programs linked per mission by ~40-60%, cutting first-load compile time and program memory.
- **Confidence**: Medium-High (requires empirical GLSL/program count verification after refactor)
- **Implementation Complexity**: High (1-2 weeks)
- **Visual or Gameplay Tradeoffs**: None if lighting/fog math remains bit-identical.
- **Affected Systems**: src/csm-shadows.js, src/multi-light.js, src/world.js
- **Dependencies**: PERF-001, PERF-002
- **Regression Risks**: GLSL regex replacement breakage on future Three.js upgrades.
- **Acceptance Criteria**: Stage 7 linked WebGLPrograms drop <= 160 (vs 341 baseline) with visual parity verified by screenshot diff.
- **Benchmark Methodology**: Compare glResources.totalProgramsLinked and cold-cache launchToPlayMs on Stage 1 & Stage 7.
- **Rollback Considerations**: Maintain legacy onBeforeCompile chain behind module adapter.

### PERF-025 [P3] (Architectural Hypothesis): Add dynamic scene render resolution scaling (0.70x-1.0x) independent of native HTML HUD

- **Current Measured Behavior**: Reducing canvas pixelRatio blurs crisp HUD text/SVG overlays or requires full EffectComposer teardown and recreation in view.setQuality().
- **Supporting Evidence**: src/view.js:976-979, 1051-1061.
- **Root Cause**: HTML HUD overlays live nicely in crisp DOM above <canvas>, yet render-scale adjustments inside WebGL rebuild post targets via full disposePostProcessing().
- **Proposed Optimization**: Allow composer/render target viewport scaling between 0.70x and 1.0x smoothly within a pre-allocated max target size so dynamic thermal/load scaling reacts seamlessly without shader/FBO reallocation stalls.
- **Expected Benefit**: Keeps 60 FPS stable during worst combat bursts on Intel iGPU / laptops with zero micro-freeze during scale step.
- **Confidence**: Medium-High
- **Implementation Complexity**: Medium (3-4 days)
- **Visual or Gameplay Tradeoffs**: Slight softness in 3D geometry only during sustained overload while HUD/radar remain razor-sharp.
- **Affected Systems**: src/view.js, src/adaptive-quality.js, src/post-effects.js
- **Dependencies**: PERF-003, PERF-004
- **Regression Risks**: DepthAoPass UV scaling bugs if internal renderScale diverges from viewport bounds.
- **Acceptance Criteria**: Dynamic scale shift completes in < 1 ms without FBO reallocation or depth-AO alignment artifacts.
- **Benchmark Methodology**: Automated resize/scale sweep on Intel DEV_7D67 measuring frame interval continuity across scale step.
- **Rollback Considerations**: Pin renderScale = 1.0.

### PERF-026 [P3] (Architectural Hypothesis): R&D prototype for Three.js WebGPURenderer + TSL node materials and GPU compute particles

- **Current Measured Behavior**: RTX 5060 Ti and Intel DEV_7D67 Chrome 157 both expose full WebGPU support (25-26 features incl. timestamp-query, shader-f16, subgroups, texture-compression-bc), while WebGL2 stays submission-bound at 450-778 draws/frame.
- **Supporting Evidence**: data/hardware-inventory.json (secureContextAndBackendChecks) and data/baseline-benchmarks.json (Stage 6/7 draws).
- **Root Cause**: WebGL2 lacks RenderBundles and compute shaders; current custom shaders rely on WebGL2 raw GLSL onBeforeCompile.
- **Proposed Optimization**: After P0-P2 WebGL2 stabilization ships cleanly, prototype a feature-flagged WebGPURenderer + Three Shading Language (TSL) branch on Stage 1 / Stage 7 evaluating RenderBundle CPU submission savings and GPU particle update kernels, retaining WebGL2 as primary universal path.
- **Expected Benefit**: Potential 30-50% CPU draw-submission reduction on future 1,000+ draw cities if WebGPU browser support stabilizes.
- **Confidence**: Low-Medium (unimplemented exploratory R&D; high migration cost across custom passes)
- **Implementation Complexity**: Very High (8-14 weeks for full parity)
- **Visual or Gameplay Tradeoffs**: Risk of cross-browser driver quirks (iOS Safari/Firefox WebGPU coverage) requiring dual maintenance unless TSL abstracts cleanly.
- **Affected Systems**: src/view.js, src/csm-shadows.js, src/multi-light.js, src/post-effects.js, src/vfx.js, src/water-reflection.js
- **Dependencies**: PERF-001 through PERF-015 completed first
- **Regression Risks**: Visual parity drift across AgX tone mapping, 6-way VFX lighting, and custom water Fresnel/foam.
- **Acceptance Criteria**: Side-by-side ?renderer=webgpu prototype matches WebGL2 visual parity on Stage 1 and beats WebGL2 CPU submission ms on 1,000-draw stress test.
- **Benchmark Methodology**: Controlled comparison on Chrome 157 RTX 5060 Ti & Intel DEV_7D67 using WebGPU timestamp-query.
- **Rollback Considerations**: Remains strictly behind opt-in ?renderer=webgpu URL flag; WebGL2 production path untouched.

