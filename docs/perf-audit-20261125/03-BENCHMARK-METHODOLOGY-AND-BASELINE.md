# Deliverables 3 and 4: Reproducible Benchmark Methodology and Current Performance Baseline

All performance measurements in this audit were captured against **Night Chopper: Afterlight 3D** `v7.0.0` at exact git commit SHA `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`PR #48`) using a freshly built production Vite bundle (`dist/`, `npm run build` in `3.12s`, `24.8 MB` raw / `19.1 MB` gzip) served locally with `Cache-Control: no-store`.

---

## Deliverable 3: Reproducible Benchmark Methodology

### 1. Harness Architecture and Reproducibility Scripts

All reproducible capture scripts reside in [`scripts/`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/scripts/):

- [`nc-perf-lib.mjs`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/scripts/nc-perf-lib.mjs): Owns local static HTTP serving (`127.0.0.1:4195`), owned headless Chrome launching across Windows D3D11 ANGLE (`rtx5060ti`, `intel_igpu` via `--use-adapter-luid=0,101316`) and WSL2 Linux software backends (`wsl_llvmpipe`, `wsl_swiftshader`), seeded `localStorage` campaign unlock state (`night-chopper-afterlight-3d-v1`, muted audio, coach off), and Chrome DevTools Protocol (`CDP`) preload hooks.
- [`bench-core.mjs`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/scripts/bench-core.mjs): Captures cold/warm startup, all 10 campaign stages (`1080p High` N=3 and `720p High` N=2), aircraft comparison, quality tiers, DPR `1.7` / `1440p` scaling, emulated mobile viewports, `Canvas2D` compatibility mode, Intel iGPU, and WSL2 software rasterizers -> [`data/baseline-benchmarks.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/baseline-benchmarks.json).
- [`bench-deep-profile.mjs`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/scripts/bench-deep-profile.mjs): Runs CDP `Profiler` (`250us` sampling interval), 10-stage `/dev/gpu-review.html` boss stress fixture, discrete input-to-render-end latency probes, 20x retry soak, 10-stage campaign memory sweep, 5x context-loss recovery, and 120s endurance runs -> [`data/cpu-profile-and-pacing.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/cpu-profile-and-pacing.json), [`data/lifecycle-soak.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/lifecycle-soak.json).
- [`verify-ctx-and-audio.mjs`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/scripts/verify-ctx-and-audio.mjs) & [`diag-anomalies.mjs`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/scripts/diag-anomalies.mjs): Uninstrumented context-loss verification, trusted-gesture audio unlock verification, `PerformanceObserver` (`longtask`) stall diagnosis, and mobile portrait triage -> [`data/diagnostics-anomalies.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/diagnostics-anomalies.json).
- [`audit-assets.mjs`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/scripts/audit-assets.mjs): Parses every `dist/` JS/CSS/WASM/GLB/KTX2/WebP/HDR/OGG artifact on disk -> [`data/asset-census.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/asset-census.json).

### 2. Metric Definitions, Warmup vs Steady State, and Disclosure of Caveats

1. **FPS Percentiles from Frame Intervals**: `avgFps = 1000 / mean(intervalMs)`, `medianFps = 1000 / p50(intervalMs)`, `1% low FPS = 1000 / p99(intervalMs)`, and `0.1% low FPS = 1000 / p99.9(intervalMs)`. Headless Chrome uses `--disable-gpu-vsync --disable-frame-rate-limit` so discrete GPUs report uncapped headroom above 60 Hz rather than VSync ceiling alone.
2. **GPU Frame Time (`EXT_disjoint_timer_query_webgl2`)**: Direct hardware GPU pass timings measured on ANGLE D3D11 (`timerQuery = true`). Marked `null` / unavailable on SwiftShader (`timerQuery = false`). **Important**: Disjoint GPU frame times are direct GPU elapsed measurements for WebGL passes; per-driver total hardware GPU utilization (`nvidia-smi` %) and OS VRAM allocation are OS-level counters, whereas our WebGL `estTotalVramBytes` counter is a **calculated estimate** summing created texture, renderbuffer, and buffer byte footprints minus deleted handles.
3. **Full-Frame Wrapped Draw & Triangle Counting vs In-Game HUD/Review Reporting**:
   - Inside Chrome `drawElements`/`drawArrays` interception across an entire `requestAnimationFrame`, draw calls sum EVERY WebGL pass (`CSM shadows + water reflection + main scene + DepthAoPass + ContactShadowPass + Bloom + Grade + SMAA + OutputPass`).
   - By contrast, reading Three.js `renderer.info.render.triangles` after `EffectComposer.render()` reports `1` triangle (the final full-screen post-processing quad), because `renderer.info.autoReset` resets before each `EffectComposer` pass. Our `/dev/gpu-review.html` audit caught this explicitly (`devTris = 1` vs `487,972 - 692,911` wrapped full-frame triangles).
4. **Warmup vs Steady State**: Gameplay runs wait `2200 ms` after `#hud` becomes visible before recording `5500 ms` of scripted flight + weapons fire (`N=3` at `1080p`, `N=2` at `720p` and matrix runs). As proven in `diagnostics-anomalies.json` and `cpu-profile-and-pacing.json`, async GLB/PBR texture loads (`livingWorldReady`, HDR/PMREM, KTX2 transcodes) frequently finish between `t = 1.6s` and `t = 6.2s`, injecting multi-second `linkProgram` / `getProgramInfoLog` stalls into steady-state windows (`cpuP99` / `0.1% low`).
5. **Instrumentation Interference Disclosure**: Wrapping `EXT_disjoint_timer_query_webgl2` in `nc-perf-lib.mjs` reused a pre-loss query handle after context loss (`glError = 1280` on cycle #2). Re-running `WEBGL_lose_context -> restoreContext()` in **completely uninstrumented** production Chrome (`verify-ctx-and-audio.mjs`) passed **5/5** recovery cycles cleanly (`glError = 0`, `fatalHidden = true`). Always keep failure-mode and context-loss soak verification uninstrumented!
6. **Input Latency Definition**: `cpu-profile-and-pacing.json` measures **DOM `keydown` event timestamp to end of WebGL `requestAnimationFrame` submission** (`N = 40`), NOT physical monitor scanout or mouse-sensor latency.

---

## Deliverable 4: Current Performance Baseline

### 1. Startup Sequence (1280x720, RTX 5060 Ti High)

| Mode | N | Menu Visible (p50 / range) | First WebGL Context (p50 / range) | Deck Ready (p50 / range) | Click `#launch` to Playing | Network Resources / Transfer |
| --- | --- | --- | --- | --- | --- | --- |
| **Cold Cache (New Tab)** | 4 | `25.5 ms` (`25.1 - 27.3 ms`) | `1,341.2 ms` (`1,302.1 - 1,367.8 ms`) | `1,819.7 ms` (`1,772.4 - 2,027.6 ms`) | `1,209 ms` (runs 2-4: `979 - 1,246 ms`; run 1 cold shader compile outlier: `38,533 ms`) | `149` resources / `10.13 MiB` (`10,621,200 B`; run 1 partial `123` / `8.50 MiB`) |
| **Warm Browser Profile** | 4 | `12.6 ms` (`12.2 - 27.3 ms`) | `1,249.5 ms` (`1,243.1 - 1,266.5 ms`) | `1,581.7 ms` (`1,559.7 - 1,609.0 ms`) | Not re-launched | Cached local origin |

**Key Observation**: Even on an NVMe + RTX 5060 Ti desktop with warm cache, the interactive Hangar WebGL scene takes `1.25s - 1.37s` just to open its first WebGL context because [`src/main.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/main.js) executes `setTimeout(..., 1200)` before dynamically importing `view.js`. Meanwhile, first-ever cold shader compilation produced a `38.5s` launch outlier in run 1 before ANGLE's blob shader cache populated.

### 2. Cross-Backend, Aircraft, Quality Tier, and Resolution Matrix

All values below are direct measurements from [`data/baseline-benchmarks.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/baseline-benchmarks.json):

| Scenario | Hardware / Backend | Avg FPS | Median FPS | 1% Low FPS | 0.1% Low FPS | CPU p50 / p99 (ms) | GPU p50 / p95 (ms) | Draws p50 / p95 | Tris p50 / p95 | Est VRAM (MiB) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Stage 1 Heli (`1080p High`, DPR 1)** | RTX 5060 Ti | `116.23` | `148.25` | `41.96` | `8.59` | `5.6 / 319.4` | `6.34 / 11.11` | `452 / 627` | `676k / 929k` | `531.19` |
| **Stage 7 Heli (`1080p High`, DPR 1)** | RTX 5060 Ti | `56.73` | `112.76` | `7.59` | `1.33` | `7.5 / 532.7` | `8.29 / 15.71` | `618 / 747` | `817k / 866k` | `519.28` |
| **Stage 10 Heli (`1080p High`, DPR 1)** | RTX 5060 Ti | `95.77` | `137.11` | `26.73` | `2.38` | `6.4 / 122.6` | `6.86 / 10.54` | `500 / 550` | `588k / 621k` | `533.61` |
| **Stage 1 Airplane (`1080p High`)** | RTX 5060 Ti | `73.09` | `143.07` | `5.83` | `1.60` | `6.2 / 843.7` | `6.40 / 12.47` | `365 / 540` | `626k / 880k` | `515.50` |
| **Stage 7 Airplane (`1080p High`)** | RTX 5060 Ti | `95.56` | `128.95` | `47.73` | `14.21` | `6.5 / 107.5` | `7.45 / 12.04` | `461 / 693` | `593k / 848k` | `519.86` |
| **Stage 10 Airplane (`1080p High`)** | RTX 5060 Ti | `89.59` | `135.25` | `17.45` | `6.29` | `6.3 / 348.0` | `6.86 / 11.63` | `405 / 501` | `522k / 585k` | `517.87` |
| **Stage 1 Heli (`1080p Low`)** | RTX 5060 Ti | `115.09` | `298.82` | `34.33` | `1.26` | `3.5 / 409.4` | `2.26 / 5.24` | `24 / 127` | `17k / 149k` | `150.87` |
| **Stage 7 Heli (`1080p Low`)** | RTX 5060 Ti | `157.06` | `183.63` | `70.12` | `26.14` | `4.5 / 82.1` | `4.06 / 6.45` | `288 / 333` | `176k / 187k` | `139.47` |
| **Stage 7 (`1080p DPR 1.7` = `3264x1836`)** | RTX 5060 Ti | `64.96` | `166.54` | `3.88` | `1.79` | `6.4 / 268.8` | `7.91 / 118.95` | `73 / 735` | `35k / 859k` | **`1,021.12`** |
| **Stage 1 (`1440p High`, DPR 1)** | RTX 5060 Ti | `73.59` | `157.57` | `7.02` | `2.50` | `5.6 / 440.8` | `6.95 / 142.58` | `455 / 632` | `678k / 932k` | `736.33` |
| **Stage 7 (`1440p High`, DPR 1)** | RTX 5060 Ti | `118.75` | `139.00` | `45.68` | `6.67` | `6.5 / 24.4` | `6.73 / 12.37` | `531 / 745` | `612k / 863k` | `726.05` |
| **Stage 7 (`1440p DPR 1.7` = `4352x2448`)** | RTX 5060 Ti | **`6.42`** | `33.05` | **`2.34`** | `1.96` | `100.2 / 1,283.5` | **`1,220.1 / 1,220.1`** | `0 / 73` | `0 / 35k` | OOM/collapse (`5.33` reported) |
| **Emulated Mobile Landscape (`844x390 DPR 2`, Auto->Low)** | RTX 5060 Ti (emulated touch) | `135.58` | `227.75` | `73.47` | `2.68` | `3.7 / 44.2` | `2.74 / 5.31` | `207 / 353` | `168k / 189k` | `139.60` |
| **Canvas2D Compatibility (`1080p`, `?renderer=2d`)** | Software Canvas2D | **`5.40`** | `5.53` | `2.83` | `2.83` | `150.0 / 338.3` | N/A | N/A | N/A | N/A |
| **Stage 1 Heli (`720p High`)** | Physical Intel `DEV_7D67` iGPU | `26.14` | `130.74` | `2.50` | `1.78` | `8.7 / 2,678.9` | `23.84 / 662.21` | `73 / 594` | `55k / 912k` | `384.35` |
| **Stage 1 Heli (`720p Low`)** | Physical Intel `DEV_7D67` iGPU | `78.68` | `506.57` | `6.68` | `1.23` | `3.2 / 227.5` | `7.25 / 888.25` | `22 / 171` | `16k / 166k` | `152.68` |
| **Stage 1 Heli (`1080p High`)** | Physical Intel `DEV_7D67` iGPU | **`22.08`** | `89.12` | `2.08` | `1.82` | `11.8 / 706.5` | **`40.22 / 267.21`** | `392 / 523` | `640k / 891k` | `515.58` |
| **Stage 3 Islands (`720p High`)** | Physical Intel `DEV_7D67` iGPU | `38.57` | `110.51` | `3.71` | `1.80` | `10.4 / 576.3` | `16.39 / 277.50` | `387 / 640` | `525k / 768k` | `385.20` |
| **Stage 7 Rain (`720p High`)** | Physical Intel `DEV_7D67` iGPU | `27.84` | `83.25` | `3.44` | `1.71` | `12.5 / 385.6` | `26.27 / 83.09` | `658 / 754` | `827k / 869k` | `372.90` |
| **Stage 7 Rain (`720p Low`)** | Physical Intel `DEV_7D67` iGPU | **`86.43`** | `400.22` | `12.32` | `1.00` | `4.6 / 81.9` | `3.66 / 29.19` | `25 / 302` | `11k / 184k` | `139.66` |
| **Stage 7 Rain (`1080p High`)** | Physical Intel `DEV_7D67` iGPU | `24.25` | `118.85` | `1.69` | `0.91` | `7.9 / 974.1` | `39.53 / 176.73` | `386 / 557` | `539k / 783k` | `536.25` |
| **Stage 10 Volcano (`720p High`)** | Physical Intel `DEV_7D67` iGPU | `29.75` | `121.22` | `2.42` | `0.55` | `7.1 / 937.7` | `21.13 / 369.52` | `431 / 484` | `549k / 591k` | `370.26` |
| **WSL2 `llvmpipe` (`720p Auto->High`)** | CPU Vulkan Software GL | **`1.13`** | `1.09` | N/A | N/A | CPU-bound (`N=9`) | N/A | `160 / 340` | `262k / 444k` | `125.29` |
| **WSL2 `SwiftShader` (`720p Auto->Low`)** | CPU Subzero Software GL | **`0.52`** | `0.58` | N/A | N/A | CPU-bound (`N=3`) | N/A | `134 / 154` | `144k / 258k` | `173.29` |

### 3. Headline Empirical Anomalies Observed in Baseline

1. **Median FPS Masks Severe Frame-Pacing Collapse**: Even when RTX 5060 Ti achieves `89.7 - 148.3 FPS` median, `1% low` collapses to `7.6 - 14.2 FPS` on Stages 2, 4, 5, 6, 7, and 8 and `0.1% low` drops below `3 FPS` across 9 of 10 stages due to synchronous `gl.getProgramInfoLog` driver stalls (`48.66% - 71.22%` of total Stage 1 & Stage 7 startup/window CPU time).
2. **MSAA + Depth `EffectComposer` VRAM & Fill-Rate Cliff**: On high-DPI monitors (`dpr=1.7`), `1080p` VRAM jumps from `519 MiB` to `1,021.1 MiB` (`gpuP95 = 118.95 ms`), and `1440p` (`4352x2448` internal render targets with dual 4x MSAA RGBA16F buffers + depth textures) completely collapses on an 8 GiB RTX 5060 Ti (`6.42 FPS`, `gpuP50 = 1,220 ms`).
3. **Physical iGPU Unplayable in `HIGH` (`22.1 - 38.6 FPS`) Despite Crisp `LOW` Performance (`78.7 - 86.4 FPS`)**: The `HIGH` tier doubles GPU time on `DEV_7D67` (`39.5 - 40.2 ms` at 1080p, `21.1 - 26.3 ms` at 720p) because `renderTarget` MSAA 4x + half-res GTAO + 3-cascade 2048px shadows + 60Hz water reflection exceed integrated memory bandwidth, whereas an intermediate `Balanced` tier (`samples=0` + SMAA, 1024px CSM) is missing.
4. **Adaptive Quality One-Way Trap**: Because initial async shader compilation pauses exceed `45 ms` during seconds `2 - 6`, `AdaptiveQuality` (`src/adaptive-quality.js`) permanently ratchets desktops down once triggered and has **zero upgrade hysteresis**, while `(pointer:coarse)` forces 2-in-1 touchscreen laptops straight to `LOW`.
5. **Emulated Portrait Mobile Caveat (`diag-anomalies.json`)**: Under `390x844 DPR 3 mobile:true`, the run in `baseline-benchmarks.json` showed `draws=0` / `errors=7` when touch emulation initialized portrait mode at startup without user viewport resize settling; recorded transparently as a test-harness + portrait initialization anomaly (`PERF-021`), whereas landscape emulated mobile (`844x390 DPR 2`) ran cleanly at `135.58 FPS` (`low`).
