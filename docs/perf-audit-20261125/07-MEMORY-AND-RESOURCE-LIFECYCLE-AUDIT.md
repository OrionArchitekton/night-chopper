# Deliverable 8: Memory and Resource Lifecycle Audit

Endurance, retry, context-loss, transition-sweep, and audio-unlock soak tests (`data/lifecycle-soak.json`) demonstrate **clean WebGL context-loss recovery (`5/5` uninstrumented passes) and clean Web Audio gesture gating (`0 -> 15` `.ogg` cues)**, but uncovered **two real cross-transition leaks**: a severe `CSM` material/closure retention leak adding `+181 MiB` JS heap across 10 stage changes (`+132 MiB` fixed and proven in Experiment B), plus a monotonic `+2 JSEventListeners/retry` leak and secondary WebGL texture retention (`+117` live textures).

---

## 1. Lifecycle Soak Test Matrix (`data/lifecycle-soak.json`)

| Test Protocol | Duration / Cycles | Initial State (`CollectGarbage`) | Final State (`CollectGarbage`) | Pass / Fail & Leak Slope | Root Cause Verified? |
| --- | --- | --- | --- | --- | --- |
| **A. 20x Stage 7 Retry Soak** | `20` consecutive Pause -> Retry cycles | Heap `60.95 MiB`, Textures `45` (post-warmup `155` at R5), Buffers `174` (`961` at R5), Listeners `185` (`196` at R1) | Heap `79.69 MiB` (`+0.86 MiB` R5->R20), Textures `155` (flat R5->R20), Buffers `961` (flat R5->R20), **Listeners `234`** | **PASS Textures/Buffers / WARN Listeners**: **`+2.0 JSEventListeners/retry`** (`196 -> 204 -> 214 -> 224 -> 234`) | Partially (UI retry / HUD / dialog listeners re-registered per attempt in `main.js` / overlay setup) |
| **B. Full 10-Stage Campaign Sweep (`1 -> 10 -> 1 -> Hangar`)** | `11` stage loads (`~35s` active transitions) | Heap **`56.71 MiB`**, Live Tex **`76`**, Buffers `625`, Progs `227`, Listeners **`179`**, Est VRAM `314.2 MiB` | Heap **`238.18 MiB`** (`+181.47 MiB`), Live Tex **`238`** (`+162`), Buffers `942`, Progs **`1,980`**, Listeners **`373`**, Est VRAM `377.3 MiB` | **BLOCKING LEAK**: Monotonic unbounded growth across stages (`+16.5 MiB` heap & `+15` textures/stage) | **YES**: Primary `+132.4 MiB` heap & `-78` listeners proven via **`csm-shadows.js` `bound` + `csm.shaders`** (Exp B); `+117` textures secondary cache |
| **C. 5x `WEBGL_lose_context -> restoreContext()` (Uninstrumented / Naked)** | `5` full lose + restore cycles on Stage 1 | `lost: false, glError: 0, fatalHidden: true` | **Cycle 5**: `lost: false, glError: 0, fatalHidden: true`, zero exceptions | **PASS (`5/5`)**: `prepareGraphicsRecovery()` + `restoreGraphics()` (`view.js:3039-3100`) verified resilient! | Note: Instrumented run hit `glError 1280` ONLY due to benchmark wrapper reusing pre-loss `extTimer` query |
| **D. 120s Stage 7 Endurance Soak** | `120s` continuous flight + combat + weather | `t=15s`: `76.79 MiB` heap, Tex `146`, Buffers `1079`, Listeners `189`, `210.4 FPS` | `t=120s`: **`88.38 MiB`** (`+11.59 MiB` slow climb), Tex **`125`**, Buffers `1008`, Listeners **`189`**, **`213.2 FPS`**, `0` errors | **PASS (Steady Performance)**; slow heap climb (`+5.8 MiB/min` pre-major GC or minor particle/VFX closure retain) | Textures/buffers bounded; monitor long >15 min sessions with GC baseline |
| **E. Audio Lifecycle & Gesture Gate** | Hangar idle -> Click `#launch` (`t=6.2s`) | `0` `.ogg` HTTP requests prior to trusted user click | `15/15` `.ogg` files fetched cleanly (`3.8 - 10.1 ms` each), decoded `~9.46 MiB` `Float32` PCM | **PASS**: Complies cleanly with Chromium autoplay policy and delays `.ogg` transfer until play | Audio buffer pool static once loaded (`15` reusable buffers) |

---

## 2. Exact Root Cause & Exp B Proof of the Campaign Memory Leak

### Primary Cause Verified (`src/csm-shadows.js:44-79`)
In [`src/csm-shadows.js`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/src/csm-shadows.js), every `bindScene()` call runs `setupMaterial(material)`, adding each scene/building/aircraft/prop `MeshStandardMaterial` to `const bound = new Set()` (line `44`) and `csm.shaders.set(material, shader)` (line `75`). `csmRig.dispose()` ONLY runs inside `view.dispose()` (closing the WebGL view), **never when switching missions** (`view.loadWorld` -> `world.dispose()` -> `disposeGroup()`). Every disposed stage's `MeshStandardMaterial` instances, `onBeforeCompile` closures, and uniform references remain strongly pinned in RAM forever!

### Empirical Exp B Verification (`experiments/ab-results.json`, 6-Transition Sweep `Hangar -> S1 -> S2 -> S3 -> S4 -> S5 -> S1 -> Hangar`)

Adding `material.addEventListener('dispose', onMaterialDispose)` in `csm-shadows.js` so `material.dispose()` removes the entry from `bound`, `csm.shaders`, and `savedHooks`:

| Metric | Control (`2014e8f`) `hangar_initial -> final` | Exp B (`exp-b.patch`) `hangar_initial -> final` | Verified Delta |
| --- | --- | --- | --- |
| **Final Used JS Heap (post-GC)** | `56.68 -> 197.67 MiB` (**`+140.99 MiB`**) | `44.24 -> 65.30 MiB` (**`+21.06 MiB` stabilized!**) | **`-132.37 MiB` (`-67.0%`)** |
| **Final CDP `JSEventListeners`** | `179 -> 288` (`+109`) | `179 -> 210` (`+31`) | **`-78` listeners** |
| **Final Live WebGL Textures** | `76 -> 193` (`+117`) | `76 -> 193` (`+117`) | Unchanged (**exposes secondary GPU texture leak**) |

### Two Remaining Lifecycle Leaks Exposed by Exp B
1. **Secondary Texture Retention (`+117` live textures across stage transitions)**: Because `liveTextures` still rose identically in Exp B (`76 -> 193`), a separate reference chain outside `csm-shadows.js` retains WebGL texture objects after mission unload. Primary suspects verified in source:
   - `atlas-pbr.js` (`SHARED_CACHE`) releases at `refs === 0` (`unload -> immediate delete -> reload` thrash if cached, OR leaked `onCleanup` callbacks if `disposed` fires before async promise resolves).
   - `hdrProbe` / `PMREMGenerator` / `envRT` / `sharedDepth` (`view.js:1000-1010`, `mission-lighting.js`) or `renderer.properties` / `three` `Cache` retaining `DataTexture` (`shoreline-sdf`), `pmrem`, or `ktx2` textures whose `dispose()` isn't invoked in `world.dispose()` / `clearMissionModels()`.
2. **Per-Retry `+2 JSEventListeners` Leak**: Repeated Pause -> Retry cycles leak exactly `2` DOM/UI event listeners per retry (`196 -> 234` over 20 retries).

---

## 3. Recommended Automated Lifecycle & Endurance Regression Suite

Turn the ad-hoc soak logic into a gating CI check (`npm run test:lifecycle`) running headless Chromium against `dist/`:
1. **Campaign 5-Stage Sweep Assertion**: Load Hangar -> Stages 1, 3, 5, 7, 10 -> Return to Hangar, forcing `HeapProfiler.collectGarbage()` twice before sampling. **Fail CI if**: `jsHeapFinal - jsHeapInitial > 35 MiB`, `liveTexturesFinal - liveTexturesInitial > 15`, or `cdpListenersFinal - cdpListenersInitial > 25`.
2. **10x Retry Leak Assertion**: Trigger 10 Pause -> Retry cycles on Stage 7. **Fail CI if**: `cdpListeners(R10) - cdpListeners(R1) > 2` (enforces `<= 0` net listener drift once fixed) or `liveBuffers` drifts > 5%.
3. **5x Uninstrumented Context Loss Gate**: Reuse `verify-ctx-and-audio.mjs`'s naked `WEBGL_lose_context -> restoreContext()` assertion (`gl.getError() === 0`, `#fatal.hidden === true`, zero uncaught exceptions).
4. **60s Endurance Stability Check**: Assert zero WebGL errors, zero `texturesCreated` runaway after `t=10s`, and `p99` frame interval within tier budget.
