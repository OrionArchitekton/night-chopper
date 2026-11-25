# 02. Complete Graphics & Rendering Architecture Inventory

**Repository:** `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`, `v7.0.0`, `main` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7`)  
**Stack:** `Three.js r180.0` (`^0.180.0`), `Vite 7.3.7` / `ES Modules`, WebGL2 Primary Renderer (`FlightView`) + 2D Fallback (`SoftwareRenderer`)

---

## 1. Core Rendering Pipeline (`src/view.js`, `src/render-quality.js`, `src/post-effects.js`)

| Component / Stage | Source Location | Implemented Configuration | Audited Runtime Reality |
| :--- | :--- | :--- | :--- |
| **WebGL2 Context & Tone Mapping** | `src/view.js:600-613` | `WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })`; `SRGBColorSpace`; `THREE.AgXToneMapping` (`exposure: 1.24` default, `0.98-1.00` mission scaled); `PCFSoftShadowMap` | Active in all desktop & capture runs (`glError: 0`). However, forward shaders also inject tone mapping inside `RenderPass` (`GFX-006`) |
| **Quality Tiers** | `src/render-quality.js:1-31` | `high` (`pixelRatio` up to cap, `samples: 4`, `shadowMapSize: 2048`, `multiLights: 32`), `medium`, `reduced`, `low` | `isSoftwareGl` checks GPU renderer string (`detectSoftwareRenderer`, `view.js:117-124`) |
| **EffectComposer Post-Chain** | `src/view.js:879-944`, `src/post-effects.js:1-687` | `HalfFloatType` target (`samples: 4` real GPU / `0` software) with attached `UnsignedIntType DepthTexture` -> `RenderPass` -> `DepthAoPass` (half-res 10-tap GTAO + 5-tap edge blur) -> `ContactShadowPass` (half-res 8-step screen-space raymarch) -> `UnrealBloomPass` (`0.38, 0.48, 1.08`, NaN guard lines `905-913`) -> `EnhancedFilmGradeShader` -> conditional `SMAAPass` -> `OutputPass` | **2 critical defects:** (1) `sharedDepthUniforms.uDepthTex` reads `mainDepthTexture` inside `RenderPass` while attached as depth FBO target -> horizontal banding under SwiftShader `?highEffects=1` (`GFX-036`); (2) `EnhancedFilmGradeShader` applies `smoothstep` S-curve (`0.14`) and `uBiomeTint` (`0.22`) before `OutputPass` |
| **Shadows (`CSM`)** | `src/csm-shadows.js:1-200`, `src/view.js:622,964-974` | `3` frustum cascades up to `maxFar: 280`, `2048px` shadow maps, texel snapping (`view.js:1737`), `normalBias: [0.025, 0.065, 0.125]`, player spotlight `512x512` castShadow | Functional on hardware GPU; disabled cleanly in software/review fallback unless `reviewsHighEffects(this)` |
| **Multi-Light Cluster Uniforms** | `src/multi-light.js:1-250`, `src/view.js:623,2195-2262` | Injects `uDynLightPos[32]` + `uDynLightCol[32]` (`MAX_DYNAMIC_LIGHTS = 32`) into world/water shaders alongside `4` dynamic `PointLight` slots (`biomeLights`) | Supplies beacon, fire, volcano magma, boss, destructible, and weapon transient glows (`2-9.5` intensity) |
| **IBL & Sky Probe** | `src/mission-lighting.js`, `src/mission-sky.js`, `src/sky-backdrop.js`, `src/view.js:839-878` | `PMREMGenerator` from procedural `buildBiomeEnvironment`, upgraded asynchronously by `MissionHdrProbe` (`public/atlas/hdr/<kind>.hdr`, `256x128` RGBE). Sky dome renders 2:1 `/src/textures/skies/<kind>.webp` (`#ifndef SKY_ENVIRONMENT`) | **2 gaps:** (1) `view.js:862` skips `hdrProbe` on `isSoftwareGl` without `reviewsHighEffects` (`hdrProbeStatus: None` across all 13 captures, `GFX-007`); (2) `#ifndef SKY_ENVIRONMENT` decouples visible backdrop from reflected environment (`GFX-004`), and `canal` tiles a `180deg` sky twice (`GFX-021`) |
| **Height Fog Patch** | `src/view.js:88,610` | `installHeightFog()` injects altitude-attenuated exponential fog and calls `linearToOutputTexel(toneMapping(...))` inside `#include <fog_fragment>` override | Corrupts linear HDR buffer inside `RenderPass` when `EffectComposer` + `OutputPass` later applies `AgXToneMapping` (`GFX-006`) |

---

## 2. World, Material & Asset Systems

| System | Source Modules | Technique Details | Audited Deficiencies |
| :--- | :--- | :--- | :--- |
| **Open Ocean Water** | `src/world.js:530-805` | `1000x1000m` plane (`96x96` segments = `10.42m` cell pitch) at `y=-0.75m`; 4-wave vertex displacement dropping to `-0.49m` (`y=-1.24m`), 7-wave fragment analytical normals, `uShoreTex`, rotor downwash `uWashPos`, reads `uDepthTex` | Checkerboard Z-clipping against `flood` slab (`y=-0.78m`, `world-themes.js:196`) & shallow terrain (`GFX-001`), double tone-mapped `#include <tonemapping_fragment>` (`world.js:795`), circular ripple stamps (`GFX-003`) |
| **District Canal Water & Reflections** | `src/district-water.js:1-308`, `src/water-reflection.js:1-121` | Planar `Reflector` (capped `<=512px`, `60Hz`, `99` extra draws on Harbor / `76` on Islands) + `createVesselWakeQuads` + district water surface | Diagonal planar reflection seams (`stage-01`, `stage-02`), uniform concentric polka-dot rings (`stage-02`, `stage-07`, `GFX-003`) |
| **Terrain & Biome Surfaces** | `src/terrain-mesh.js`, `src/environment-surfaces.js:1-240`, `src/foundation-plinths.js` | `roundedBoxSdf` + `fbm2` terrain slabs, hex-tiling GLSL shader in `environment-surfaces.js`, beveled stone masonry plinths in `foundation-plinths.js` | `environment-surfaces.js:210-214` passes **`applyAlbedo: false`** (`GFX-014`); steep walls stretch planar UVs vertically (`stage-04`, `GFX-017`) |
| **Horizon Perimeter & Landmarks** | `src/horizon-perimeter.js:1-220`, `src/world-remaster.js:1-360` | `createSteppedButteGeometry`, `createIcebergGeometry`, sculpted rocks (`bakeStaticGeoParts`), Cycles `/atlas/landmarks/*-hero.glb` | Heavy `toNonIndexed()` usage destroying smooth normals (`share=0.43-0.63`), `8-9`-sided faceted icebergs/buttes (`GFX-002`), tiny `5.8-8.86m` 1258-tri hero monuments (`GFX-011`) |
| **Architecture & Facades** | `src/world.js:830-920`, `src/facade-surfaces.js:1-250`, `src/rooftop-kitbash.js:1-1227` | Parallax 3x2 `interiors-grid.webp` shader + `building-facades.webp` Cycles atlas + `/atlas/props/roof-*.glb` kitbash | Coexists with bare `CylinderGeometry` towers (`world-themes.js:180`, `GFX-005`), raw `BoxGeometry` window squares stamped over Gothic arches (`stage-06-low-hover-closeup.png`, `GFX-012`), and untextured `rooftop-kitbash` `toNonIndexed()` cubes (`GFX-013`) |
| **Hero Airframes & Props** | `src/gp01-assets.js:1-240`, `src/airframe-finishes.js`, `src/boss-finishes.js`, `src/living-world-props.js` | `/gp01/*.glb` aircraft + bosses loaded async over procedural fallbacks; `optimizeGp01Template()` merges airframe parts into `vertexColors: true` single material (`roughness: 0.52, metalness: 0.05` player) | Material merge loses clearcoat paint vs brushed exhaust vs glass (`GFX-008`); opaque `0.74`-alpha rotors obscure thin blur disc (`GFX-023`); `4.55m` additive shield orb veils fuselage (`GFX-024`); scale inversion & saucer UFO `shield` enemies (`GFX-010`, `GFX-018`) |
| **Asset & KTX2 Pipeline** | `src/ktx2-loader.js:1-226`, `src/atlas-pbr.js`, `dev/bake-ktx2-atlases.mjs` | Runtime `KTX2Loader` transcodes `/atlas/tex/*` companion textures (`asset-inventory.json`: `70` GLBs / `136,254` tris / `0` `TEXCOORD_1`; `251` WebPs = `7.36 MB` disk -> `532.89 MB` RGBA8 VRAM; `138` KTX2 = `102` ETC1S + `36` UASTC; `10` HDRs = `552 KB`) | **All `36` `-orm.ktx2` maps encoded as lossy ETC1S** (`GFX-019`); `113/251` WebPs (`/gp01/tex/*`, `foliage-*`, 64 MiB `vfx-*`, `skies/*`) skip KTX2 (`GFX-020`) |

---

## 3. Verified Runtime Capture Metrics (`telemetry/live-render-metrics.json`)

| Stage / Map | Draws | Triangles | Planar Refl (`px` / extra draws) | HDR Probe | Fog Density | Vista Mean Lum | Dynamic Range (`P95/P05`) | Highlight Clip (`>0.96`) |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **S01** Harbor Lights | `525` | `531,820` | `512x288` (`99` draws, `227k` tris) | `None` | `0.0054` | `0.320` | `3.85x` | `0.0%` |
| **S02** Neon Crossing | `365` | `557,932` | `512x288` | `None` | `0.0058` | `0.314` | `5.47x` | `0.01%` |
| **S03** Afterlight | `493` | `405,572` | `512x288` (`76` draws, `158k` tris) | `None` | `0.0054` | `0.319` | `2.77x` | `0.0%` |
| **S04** Ember Ridge | `231` | `220,329` | `False` | `None` | `0.0048` | `0.474` | `2.42x` | `0.0%` |
| **S05** Frostline | `433` | `522,164` | `True` | `None` | `0.0066` | `0.536` | **`1.92x`** | `0.0%` |
| **S06** Dawn Citadel | `510` | `452,854` | `True` | `None` | `0.0055` | `0.466` | `2.47x` | `0.0%` |
| **S07** Rainfall Basin | `473` | `488,650` | `True` | `None` | `0.0083` | `0.388` | `3.28x` | `0.19%` |
| **S08** Wildfire Reach | `379` | `252,865` | `False` | `None` | `0.0067` | `0.390` | `2.52x` | `0.0%` |
| **S09** Polar Crown | `394` | `436,043` | `True` | `None` | `0.0058` | **`0.644`** | `2.83x` | **`2.87%`** |
| **S10** Stormbreak Caldera | `127` | `186,373` | `False` | `None` | `0.0062` | `0.367` | `3.25x` | `0.0%` |
