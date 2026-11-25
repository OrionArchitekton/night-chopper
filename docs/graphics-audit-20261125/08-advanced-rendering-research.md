# 08. Advanced Real-Time Rendering Research & Feasibility Assessment

**Engine Target:** `Three.js r180.0` (`package.json`), Browser WebGL2 + WebGPU evaluation  
**Performance Reference Baseline:** RTX 5060 Ti (`138.97 - 218.08 FPS` @ `1920x1080`, `after-metrics.json`), Mid-tier Integrated GPUs, Mobile Touch Devices, Headless Software SwiftShader/llvmpipe CI

---

## 1. WebGL2 Architecture Evolution vs. WebGPU Migration (`Three.WebGPURenderer`)

| Architectural Option | Rendering Gains | Three.js `r180` Compatibility & Migration Scope | Verdict |
| :--- | :--- | :--- | :--- |
| **Keep WebGL2 + Targeted Pipeline Repairs** | Fixes **100% of current critical defects**: eliminates depth FBO feedback loop (`GFX-036`), fixes double tone-mapping (`GFX-006`), unlocks crisp HDR bloom + GTAO + contact shadows, enables triplanar terrain & UASTC/BC7 KTX2 | **High Feasibility / Low Risk**: Preserves all existing `onBeforeCompile` GLSL hooks (`world.js`, `environment-surfaces.js`, `facade-surfaces.js`, `multi-light.js`, `csm-shadows.js`), works across Safari/iOS/Firefox/Chrome/SwiftShader with zero WGSL rewrite | **RECOMMENDED (P0-P2)**: Maximum visual ROI per engineering hour |
| **Migrate to `WebGPURenderer` + TSL Node Materials** | Native compute particles, storage-buffer instancing, faster descriptor binding, clean multi-pass render graphs | **High Migration Risk / Low Short-Term ROI**: Breaks every custom GLSL `onBeforeCompile` shader (`8` core files), `EffectComposer` GLSL passes (`DepthAoPass`, `ContactShadowPass`, `EnhancedFilmGradeShader`), requires dual WebGL2/WGSL backend parity testing, and current RTX 5060 Ti WebGL2 headroom already exceeds `138 FPS` | **DEFERRED (`v8.0+`)**: Do not rewrite to WebGPU while fundamental geometry, scale, texture binding, and WebGL2 FBO hygiene are broken |

---

## 2. Technique-by-Technique Feasibility Matrix (WebGL2 `Three.js r180`)

| Technique | Visual Impact | Compatibility (`Chrome/Safari/Mobile/SwiftShader`) | Performance Cost (`1080p` GPU) | Engineering Complexity | Recommendation & Code Target |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Dedicated Copied Depth RT (Break Depth Feedback Loop)** | **CRITICAL**: Eliminates landscape horizontal smear artifacts, stabilizes `DepthAoPass`, `ContactShadowPass`, soft particle fade, and water shore depth | Universal WebGL2 (`copyFramebufferToTexture` or fast minimal depth pre-pass) | `+0.15 - 0.35 ms` | **Low (`S`)** | **ADOPT (`P0`, `GFX-036`)**: Render opaque pass -> copy depth to dedicated `sceneDepthTex` before transparent water/VFX/post passes (`src/view.js`, `src/post-effects.js`) |
| **2. Single Linear HDR Pipeline -> AgX `OutputPass`** | **HIGH**: Restores true fire/lava/searchlight luminance hierarchy & crisp bloom shoulders without double gamma/tone compression | Universal WebGL2 (`HalfFloatType` FBO already active) | `0.0 ms` (saves alu ops!) | **Low (`S`)** | **ADOPT (`P0`, `GFX-006`)**: Strip `#include <tonemapping_fragment>` / `<colorspace_fragment>` from `waterMaterial` (`world.js:795`) & `installHeightFog()` (`view.js:88`) when composer runs |
| **3. Indexed Terrain & Creased Perimeter Meshes** | **HIGH**: Removes flat polygonal cliff facets on canyons, icebergs, volcanoes, mountains | Universal WebGL2 (actually **reduces** vertex count via index buffer!) | `-0.1 to +0.1 ms` (fewer shaded vertices) | **Medium (`M`)** | **ADOPT (`P0`, `GFX-002`)**: Keep indexed geometries in `horizon-perimeter.js`, `world-remaster.js`, `rooftop-kitbash.js`; replace 8-9-sided extrusions with `>=24`-seg creased strata |
| **4. Triplanar + Height-Blended Biome Terrain Splatting** | **HIGH**: Re-enables `applyAlbedo: true` with cliff-slope strata vs horizontal snow/sand/grass accumulation | Universal WebGL2 (`onBeforeCompile` in `environment-surfaces.js`) | `+0.25 ms` (shared `1` terrain draw) | **Medium (`M`)** | **ADOPT (`P1`, `GFX-014`, `GFX-017`)**: Enable albedo blending + world-space vertical triplanar rock projection on steep slopes (`abs(vNormal.y) < 0.65`) |
| **5. Subdivided Gerstner Water + Procedural FBM Normals & Shore Foam** | **CRITICAL**: Fixes `10.4m` shoreline checkerboard clipping & concentric canal polka-dot rings; yields believable maritime motion | Universal WebGL2 (`200x200` radial-ring ocean + shared shader) | `+0.40 ms` | **Medium (`M`)** | **ADOPT (`P0`, `GFX-001`, `GFX-003`)**: Guarantee `>=0.55m` depth under troughs, densify near-shore mesh rings, replace `waveH` circle artifacts with dual-octave domain-warped FBM ripples |
| **6. True `360deg` Seamless Equirectangular Sky + Matched PMREM IBL** | **HIGH**: Eliminates `180deg` horizon seams and binds water/metallic aircraft reflections directly to the visible sky & sun | Universal WebGL2 (`PMREMGenerator.fromEquirectangular`) | `0.0 ms` per-frame (one-time load bake) | **Low (`S`)** | **ADOPT (`P1`, `GFX-004`, `GFX-007`, `GFX-021`)**: Export 2:1 `1024x512` HDR/EXR-baked sky maps, remove `#ifndef SKY_ENVIRONMENT` hacks, enable HDR probe under `reviewsHighEffects` |
| **7. Volumetric-Look Layered Cloud Cards / Rayleigh Scattering Dome** | **HIGH**: Replaces blurry flat sky painting with layered parallax cumulonimbus & illuminated sun silver-lining | Universal WebGL2 (6-12 instanced imposter strips + analytical Rayleigh dome) | `+0.20 ms` (vertex-lightweight) | **Medium (`M`)** | **ADOPT (`P2`, `GFX-021`)**: Reserve full ray-marched volumetric clouds (costly `>2.5ms` at `1080p` mobile/SwiftShader); use instanced multi-plane cloud decks + analytical atmospheric gradient |
| **8. Screen-Space Reflections (SSR) vs. Hybrid Planar + Sky IBL** | **MODERATE**: Real reflections on canals & wet streets; pure SSR suffers edge-cutoff artifacts when helicopter pitches down (`view` angles `35-55deg`) | Planar `Reflector` works cleanly for flat water; SSR expensive + artifact-prone at top-angled camera | Planar `@720p`: `+0.65 ms`; SSR: `+1.4-2.2 ms` | **Low (planar upgrade)** | **HYBRID (`P2`, `GFX-003`)**: Bump `district-water.js` Reflector target from `512px` -> `1024px` (`HIGH` tier) with roughness-modulated reflection fade instead of heavy full-frame SSR |
| **9. KTX2 UASTC for ORM / Flipbooks + Universal KTX2 Loader** | **HIGH (Memory & Load)**: Cuts `~508 MiB` RGBA8 VRAM footprint by `6-8x`, stops 3-channel ORM compression cross-talk (`R=AO, G=Roughness, B=Metalness`) | Universal WebGL2 (`BasisTextureLoader` / `KTX2Loader` already integrated) | **`-1.2 ms` memory bandwidth** & faster upload | **Low (`S`)** | **ADOPT (`P1`, `GFX-019`, `GFX-020`)**: Re-bake `36` ORM maps with `--uastc`, extend `ktx2UrlFromWebpUrl` to `/gp01/tex/` and Vite asset modules (`foliage`, `vfx`, `skies`) |
| **10. GPU Instanced Decals & Mesh-Level LODs (`meshoptimizer`)** | **MODERATE-HIGH**: Scorch marks, helipad markings, wet tarmac puddles, smooth distance LODs (`6k` hero landmark -> `1.5k` far LOD) | Universal WebGL2 (`InstancedMesh` + `EXT_polygon_offset`) | `+0.10 ms` (decals) / `-0.3 ms` (LODs) | **Medium (`M`)** | **ADOPT (`P2`, `GFX-025`, `GFX-038`)**: Replace flat terrain telegraph rings with polygon-offset decals; author 2-tier LODs for hero monuments & enemies |
| **11. Temporal Anti-Aliasing (TAA) vs. `MSAA 4x` + `SMAA`** | Minor aliasing cleanup vs heavy ghosting on fast rotorcraft & small projectiles | `TAA` requires per-object motion vectors across custom shaders (missing on `InstancedMesh` VFX) | TAA: `+0.9 ms` + high complexity | **High (`L`)** | **REJECT TAA (`P3`)**: Keep hardware `MSAA 4x` on HalfFloat WebGL2 targets (desktop GPU) + `SMAA` fallback when `samples === 0`, avoiding rotor/tracer ghosting |
| **12. Baked Lightmap UVs (`TEXCOORD_1`)** | Soft architectural bounce lighting inside bays, bridges, and hangars | Zero runtime cost! Requires `uv2` generation across `70` GLBs + lightmap atlas | `0.0 ms` (sample `lightMap`) | **Medium-High (`M`)** | **SELECTIVE ADOPT (`P2`, `GFX-038`)**: Add `TEXCOORD_1` AO/bounce maps selectively on hero urban architecture & landmarks where static shadows fall short |

---

## 3. Recommended Three-Tier Target Pipeline (WebGL2)

```text
[Opaque + Alpha-Test Pass (Linear HDR HalfFloat RT, MSAA 4x)]
   - Indexed terrain + triplanar biome albedo + CSM 3-cascade shadows
   - Multi-material clearcoat GLBs + Cycles UASTC/ETC1S KTX2 maps
   - ZERO forward tone-mapping / colorspace conversion
        |
        +---> [Depth Copy Pass] -> read-only sceneDepthTex (breaks FBO feedback loop)
        |
[Transparent & Ocean Pass (reads sceneDepthTex safely)]
   - Subdivided Gerstner + FBM ripple water (with >=0.55m floor clearance & shore foam)
   - Motion-blurred rotor disc shader + Fresnel rim shields
   - Soft depth-faded 6-way smoke/fire & spotlight cones
        |
[Post-Processing Chain (EffectComposer)]
   - Half-res Bilateral GTAO (DepthAoPass) + ContactShadowPass (reading sceneDepthTex)
   - UnrealBloomPass (HDR threshold >= 1.05, NaN/Inf sanitization retained)
   - EnhancedFilmGradeShader (subtle S-curve <= 0.10, fixed-tint discipline)
   - Single AgXToneMapping + Linear-to-sRGB conversion via OutputPass
```

This evolution preserves `100%` compatibility with existing gameplay code, headless CI tests, and mid-tier hardware while eliminating every observed rendering artifact.
