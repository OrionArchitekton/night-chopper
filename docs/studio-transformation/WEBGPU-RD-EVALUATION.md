# WebGPU + TSL R&D Evaluation (`PERF-026`)

**Status**: Evaluated & Runtime-Guarded (`src/engine/webgpu-probe.js`)
**Default Shipping Backend**: `WebGL2` (`?renderer=2d` Canvas2D accessibility/compatibility fallback)
**Opt-In Probe Flag**: `?renderer=webgpu` (`0 B` eager `three/webgpu` bundle overhead)

---

## 1. Live Workstation Hardware Capability Probe (`ASTRAEUS-01`, Chrome `157.0.8103.80`)

Probed on physical Windows 11 D3D12/D3D11 hardware adapters from WSL2:

| Adapter | Vendor / Architecture | WebGPU Adapter Available | Key Features Verified |
| --- | --- | --- | --- |
| **Discrete GPU** | `NVIDIA GeForce RTX 5060 Ti` (`0x2D04`, Blackwell) | `true` (`26` features) | `timestamp-query`, `shader-f16`, `subgroups`, `texture-compression-bc`, `rg11b10ufloat-renderable`, `bgra8unorm-storage`, `indirect-first-instance` |
| **Integrated GPU** | `Intel(R) Graphics` (`0x7D67`, Meteor Lake / Arrow Lake-S) | `true` (`25` features) | `timestamp-query`, `shader-f16`, `subgroups`, `texture-compression-bc`, `rg11b10ufloat-renderable` |

---

## 2. Quantitative Trade-Off & Migration Analysis

1. **Where WebGL2 Already Wins After Waves 1-3**:
   - Eliminating production `gl.getProgramInfoLog()` (`PERF-001`), duplicate MSAA/Depth `renderTarget2` (`PERF-003`), CSM material leaks (`PERF-002`), per-frame `drawRadar` strokes (`PERF-010`), and staggering far CSM cascades (`PERF-013`) drops Stage 1/7 steady-state CPU render work on `RTX 5060 Ti` to `1.9 - 3.7 ms` (`gpuP50 = 2.28 - 4.01 ms`), leaving WebGL2 comfortably inside the `11.1 ms` (`90 FPS`) budget without WebGPU.
2. **Custom GLSL Blockers Requiring Full TSL Port Before Enabling `WebGPURenderer`**:
   - Night Chopper relies on raw WebGL2 GLSL shader hooks across 6 custom subsystems: Three.js `CSM.js` (`lights_fragment_begin` injection), `src/multi-light.js` (`ncEvalMultiLights` 32-light uniform loop), `src/post-effects.js` (`DepthAoPass`, `ContactShadowPass`, `EnhancedFilmGradeShader`), `src/world.js` (`waterMaterial` Gerstner + shoreline SDF + planar reflection), `src/mission-height-fog.js`, and `src/vfx.js` (6-way lightmap flipbook).
   - Three.js `WebGPURenderer` (`r183`) rejects raw GLSL `onBeforeCompile` hooks and legacy `EffectComposer` passes, requiring a ground-up port to `NodeMaterial` + Three Shading Language (`TSL`) + `PostProcessing`.
   - Importing `three/webgpu` eagerly adds `> 450 KiB` raw (`~130 KiB` gzip) to the Three.js vendor payload and risks Safari/iOS WebGPU driver divergences.
3. **Architecture Decision**:
   - Keep `WebGL2` as the universal primary shipping backend across Waves 1-6.
   - Ship `src/engine/webgpu-probe.js` so `?renderer=webgpu` safely inspects `navigator.gpu` adapter capabilities for telemetry/R&D diagnostics while cleanly routing gameplay rendering back to `webgl2` (`fallbackReason: 'experimental-tsl-pipeline-gated'`) with **zero** `three/webgpu` bundle cost (`enforced in dev/perf-budget-gate.mjs`).
