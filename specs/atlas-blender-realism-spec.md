# Night Chopper: Atlas GPU + Blender 5.2.2 LTS Realism Pass Spec

> [!IMPORTANT]
> Target branch: follow-on branch off `codex/night-chopper-3phase-realism-20261120` (`110e8a9`) in an isolated worktree. Canonical repo `/home/orion/src/play/night-chopper` remains untouched on `main`. This spec also maps cleanly to `specs/atlas-blender-realism-spec.md` at PR time per estate Spec Persistence policy.

## 1. Live Environment & Hard Constraints

Verified on `atlas-01` and `astraeus-01` on 2026-11-20:

| Surface | Observed Live Capability | Spec Constraint |
| --- | --- | --- |
| `atlas-01` GPU | `NVIDIA GeForce RTX 3090`, driver `580.178.04`, `24576 MiB` total VRAM, `21698 MiB` free (`2380 MiB` used by `elsewhere-local-model-lab` at `100 %` GPU util) | Shared-GPU guard required: abort/wait if free VRAM `< 8192 MiB` or temp `> 84 C`, serialize with single-job `flock`, Cycles `use_auto_tile=True` (`512px`), optional `--max-util 85` quiet check |
| `atlas-01` Host & Blender | `24` CPU threads (`13th Gen Intel Core i7-13700K`), `62 GiB` RAM (`34 GiB` avail), `254 GiB` free on `/`; `Blender 5.2.2 LTS` (`/home/orion/opt/blender-5.2.2-linux-x64/blender`, hash `d13f752e3b9c`, Python `3.13.13`, `numpy`, `io_scene_gltf2`, `OPTIX` + `CUDA` active, `FLUID` Mantaflow, Nishita `ShaderNodeTexSky`, Geometry `NODES`, native `WEBP`/`OPEN_EXR`/`HDR` + glTF `WEBP` output; no `PIL`, `node`, `toktx`, `gltf-transform`, `cwebp`, or `draco_encoder`) | All Blender scripts use pure `bpy` + `numpy` only; zero new Atlas system packages needed; optional image post-processing uses `astraeus-01` (`PIL` + `numpy` + `ffmpeg`) |
| `astraeus-01` & Runtime | Python `PIL` + `numpy`, `ffmpeg`, Node `v22.22.0`; `three@0.180.0` (ships `GLTFLoader`, `RGBELoader`, `HDRLoader`, `EXRLoader`, `DRACOLoader`, `KTX2Loader`, `SkeletonUtils`); current `110e8a9` payload: `public/` `3.6M` (`public/gp01/` `3.1M`), `dist/` `7.4M`, `src/textures/skies/` `908K` (`20` files across `10` missions), `src/textures/gp01/` `148K` (`5` files) | Zero new `npm` dependencies; keep total added static payload `<= 8.5 MiB` (target `dist/ <= 16 MiB`) and runtime active GPU texture delta `<= 48 MiB` on `high` tier, `<= 12 MiB` on `low` tier |
| Existing Engine Contracts | `tests/gp01.test.mjs`, `tests/sky-backdrop.test.mjs`, `tests/sky-radiance.test.mjs`, `tests/facade-surfaces.test.mjs`, `tests/rescue-crew.test.mjs`, `tests/three-phase-realism.test.mjs`, `tests/campaign-smoke.mjs` | Zero simulation, collision, save-schema, or `terrain-mesh.js` hash changes; every baked asset falls back cleanly to the current procedural or Phase 1 to 3 visual on `low` tier or offline failure |

### Canonical Terminology
- **Atlas Bake Runner**: Headless SSH + `flock` job wrapper executing deterministic `blender -b` scripts on `atlas-01` and syncing static deliverables back to `astraeus-01`.
- **Cage-Baked Hero Asset**: A high-poly Blender master (`30k-80k` tris, sculpted/beveled) baked via Cycles OptiX onto a game-ready low-poly mesh (`3.5k-6.5k` tris) with embedded WebP PBR maps (`Albedo`, `Tangent Normal`, `ORM`, `Emissive`).
- **6-Way Lightmap Flipbook**: An `8x8` (or `4x4`) animated sprite sheet paired with directional `+X/+Y/+Z` and `-X/-Y/-Z` light response channels rendered from Mantaflow simulations so smoke and fireballs react to live sun, searchlight, and explosion directions.
- **HDR Radiance Probe**: A compact `256x128` 32-bit RGBE `.hdr` full-sphere render fed into `PMREMGenerator` for physically calibrated metal, glass, and water reflections while keeping `MissionSkyBackdrop`'s LDR backdrop contract intact.

## 2. Architecture & Key Design Decision

```mermaid
flowchart LR
  A["Astraeus Worktree: dev/atlas_blender/*.py"] -->|"rsync scripts"| B["Atlas-01 Scratch: ~/work/night-chopper-atlas-bake/"]
  B --> C["GPU Guard (flock, free VRAM >= 8192 MiB, temp <= 84 C)"]
  C --> D["Blender 5.2.2 LTS Cycles OptiX on RTX 3090"]
  D --> E["Outputs (GLBs, 2K/1K WebP Skies, 256px HDR, Flipbooks, Atlases)"]
  E -->|"rsync artifacts + SHA-256 manifest"| F["Astraeus Worktree: public/ + src/textures/atlas/"]
  F --> G["Node Test Seams + Vite Build + Campaign Smoke + Hardware WebGL"]
```

### Non-Draco Standard GLB with Sidecar WebP PBR Decision
- **Decision**: Export Cycles-baked meshes as **standard non-Draco binary GLBs**, then extract embedded WebP PBR maps (`albedo`, `normal`, `orm`, optional `emissive`) into shared sidecar `.webp` files (`public/gp01/tex/` and `public/atlas/tex/`) via `dev/atlas_blender/extract_sidecar_pbr.py` while attaching `extras.atlasPbr` and calibrated scalar PBR fallbacks on materials (`export_tangents=True`, `export_draco_mesh_compression_enable=False`).
- **Why**: `three@0.180.0`'s `GLTFLoader.js` synchronously accesses `self.URL` whenever a GLB contains any `json.images` entry, which breaks bare Node `GLTFLoader().parseAsync` tests across unmodified baseline suites. Sidecar WebP binding via `src/atlas-pbr.js` (`flipY = false`) keeps all 49 GLBs 100% Node-parseable with zero Draco WASM latency and lets LOD0 and LOD1 share one texture set, saving ~2.4 MiB in `public/gp01/`.

## 3. Six Dependency-Sequenced Vertical Slices (B0 through B5)

Each slice is independently demoable, ships its own Atlas bake script, runtime hook, fallback behavior, and test coverage, and can be merged on its own.

### Slice B0: Atlas Remote Runner, GPU Guard & Provenance Ledger
- **Goal**: Prove repeatable, safe headless Cycles OptiX execution on `atlas-01` with zero risk to co-resident GPU workloads.
- **Deliverables**:
  - `dev/atlas_blender/common.py`: shared Cycles OptiX setup (`compute_device_type='OPTIX'`, `use_auto_tile=True`, tile size `512`, fixed RNG seeds, deterministic glTF exporter helper enforcing `Y-up / -Z forward`, `< 13m` span, `previewSurfaceKind: 5` cockpit glass `extras`, and MikkTSpace tangents).
  - `dev/atlas_blender/run_atlas.py`: Astraeus orchestrator that checks `atlas-01` `nvidia-smi` headroom (`free >= 8192 MiB`, `temp <= 84 C`, optional `--max-util 85` wait), acquires `/tmp/night-chopper-atlas-bake.lock` via `flock`, rsyncs scripts, runs one slice job with a wall-clock timeout, rsyncs outputs back, and updates `public/atlas-bake-manifest.json` (SHA-256, tri counts, byte sizes, Blender build hash `d13f752e3b9c`, seed).
- **Acceptance Criteria**:
  1. Dry-run and smoke tracer-bullet bake run end-to-end on `atlas-01` in `< 30s`, confirm `OPTIX` GPU execution in logs, and refuse launch if free VRAM `< 8192 MiB`.
  2. Output smoke GLB parses cleanly in Node `GLTFLoader().parseAsync` with finite bounds and matching SHA-256 entry in `public/atlas-bake-manifest.json`.
- **Estimated Atlas GPU Time**: `< 1 min`.

### Slice B1: Cycles OptiX High-to-Low Aircraft, 10 Stage Bosses & Optional B1b Hero Fleet GLBs
- **Goal**: Replace blocky procedural Python geometry with beveled, panel-lined, cavity-occluded hero aircraft and bosses that read like miniature scale models in flight and in the hangar portrait view.
- **Scope**:
  - **4 Player Aircraft**: `helicopter-niko`, `helicopter-kyrie`, `airplane-niko`, `airplane-kyrie` (`4.5k-6.5k` tris LOD0, `~1.5k` tris LOD1; sculpted turbine intakes, recessed cockpit instrument hood, landing skid dampers, panel-seam normal maps, exhaust soot AO, emissive glass cockpit MFDs).
  - **10 Stage Bosses**: `boss-stage-0-harbor-warden` through `boss-stage-9-tempest` (`4k-6k` tris LOD0, `~1.5k` tris LOD1; biome-specific heavy hulls, armor plating seams, radar/weapon pods, glowing thermal vents; strict preservation of `armor-l`, `armor-r`, `turret-0`, and rotor/propeller quaternion nodes).
  - **Optional Sub-Pass (B1b, 4 Hero Ground/Sea Targets)**: Coast Guard cutter, 3-car rail locomotive, 6x6 wildfire tender, and TELAR SAM launcher baked as compact (`1.8k-2.5k` tris, `512px` WebP) GLBs with instant fallback to `src/dynamic-models.js`.
- **Runtime Integration**:
  - Drops directly into `public/gp01/*.glb` + `public/gp01/manifest.json` without rewriting loader ownership.
  - Add tier-aware LOD selection in `src/gp01-assets.js` (`high`/`medium` loads LOD0; `reduced`/`low` loads LOD1 when present, falling back to LOD0).
- **Budget**: `~3.8 MiB` net transfer delta over current `public/gp01/` (`3.1M`).
- **Acceptance Criteria**:
  1. All `7` `MODEL_KEYS` + `10` `BOSS_STAGE_KEYS` pass `tests/gp01.test.mjs` and `tests/three-phase-realism.test.mjs` (`< 13m` span, `previewSurfaceKind === 5` at `roughness === 0.16`, rotor quaternion spin, and reversible `armor-l`/`armor-r`/`turret-0` battle damage).
  2. Every baked GLB embeds WebP `NORMAL` + `ORM` textures (`>= 512px`) with non-zero tangent-space normal detail variance verified by automated test.
- **Estimated Atlas GPU Time**: `8-15 min` at `64-128` Cycles OptiX samples (`1024x1024` cage bake per craft).

### Slice B2: Cycles OptiX Volumetric Skies & Calibrated HDR IBL Radiance Probes
- **Goal**: Replace AI-generated LDR sky panoramas (approximate seams and zero true HDR range) with physically simulated Nishita + 3D volumetric cloud skies and matching HDR environment probes across all 10 missions.
- **Scope (All 10 Biomes)**:
  - `harbor` (Harbor Lights), `canal` (Neon Crossing), `islands` (Afterlight), `canyon` (Ember Ridge), `snow` (Frostline), `citadel` (Dawn Citadel), `rain` (Rainfall Basin), `wildfire` (Wildfire Reach), `glacier` (Polar Crown), `volcano` (Stormbreak Caldera).
  - Configure Blender Nishita `ShaderNodeTexSky` (sun elevation, air/dust/ozone matched to `src/mission-lighting.js` bearings) plus 3D `Principled Volume` cloud layers (stratocumulus, cirrus, storm shelf, ember haze, ash plume).
  - Render two calibrated outputs per mission:
    1. **Upper-Hemisphere Sky Backdrop**: `2048x1024` (`high`) and `1280x640` (`low`) `.webp` replacing `src/textures/skies/<kind>.webp` and `<kind>-low.webp` (exact 360-degree wrap, zero ground/celestial discs, quiet zenith; `MissionSkyBackdrop` contract and `lightingProbeChanged: false` preserved).
    2. **Full-Sphere HDR IBL Probe**: `256x128` 32-bit RGBE `.hdr` (`src/textures/skies/<kind>-ibl.hdr`, ~`55 KB` each) capturing >1.0 sun/cloud/horizon luminance peaks.
- **Runtime Integration**:
  - `src/sky-backdrop.js` serves the new Cycles WebP backdrops directly.
  - Optional HDR probe loader in `src/mission-lighting.js` (`high` tier only via `RGBELoader` -> `PMREMGenerator.fromEquirectangular()`, async with request cancellation and single-active-probe disposal, falling back immediately to analytic `buildBiomeEnvironment` on `medium`/`reduced`/`low` or error).
- **Budget**: `~0.8 MiB` net transfer delta (`~1.1 MiB` WebP replacing `908K`, plus `~550 KB` for 10 HDR probes).
- **Acceptance Criteria**:
  1. All `20` sky WebP files wrap cleanly at `u = 0` vs `u = 1` (edge delta `< 4/255` across horizon/mid-sky) and carry SHA-256 hashes in `docs/SKY-ATLAS-ASSETS.md`.
  2. `tests/sky-backdrop.test.mjs` and `tests/sky-radiance.test.mjs` pass `100%`; new test verifies single-resident HDR probe loading, superseded request cancellation, and idempotent disposal on mission switch and context loss.
- **Estimated Atlas GPU Time**: `10-18 min` for all `10` biomes (`64-96` OptiX samples + denoising + `256x128` HDR pass).

### Slice B3: Mantaflow 6-Way Directional Lightmap VFX Flipbooks
- **Goal**: Replace flat radial gradients in explosions, smoke columns, rotor downwash, and rescue flares with volumetric Blender `FLUID` (Mantaflow) simulations lit from all 6 axes by live sun, searchlights, and explosion under-glow.
- **Scope (`4` Fluid Simulations in Blender `FLUID` Mantaflow + Cycles OptiX)**:
  1. `vfx-smoke-6way` (`1024x1024` WebP, `8x8` frames): billowing dark/grey plume Color+Alpha + `+XYZ` / `-XYZ` directional lightmaps.
  2. `vfx-explosion-6way` (`1024x1024` WebP, `8x8` frames): expanding fireball with hot emission channel + directional smoke wrap.
  3. `vfx-downwash-6way` (`1024x1024` WebP, `8x8` frames): toroidal rotor-wash spray/dust/snow vortex ring.
  4. `vfx-flare-6way` (`512x512` WebP, `4x4` frames): helical distress flare smoke plume.
- **Runtime Integration**:
  - Load lazily into `src/vfx.js` on `high`/`medium` tiers (`src/textures/atlas/vfx-*.webp`); `reduced`/`low` and headless Node remain on existing procedural `billowySmokeTexture()` fallback.
  - Shader hook blends adjacent flipbook frames by particle age and reconstructs 6-way directional irradiance (`dot(L, +XYZ) * texPos + dot(L, -XYZ) * texNeg`) against mission sun and dynamic explosion `uUnderGlow*`.
  - Preserves exact 4-child `vfx.group` invariant and sibling pool structure (`downwashGroup`, `decalGroup`, `flareGroup`).
- **Budget**: `<= 1.2 MiB` WebP transfer across all `4` flipbook sets; `<= 14 MiB` active GPU VRAM.
- **Acceptance Criteria**:
  1. Flipbook atlases decode cleanly, have exact power-of-two grid cell alignment, non-empty alpha across active frames, and zero gutter bleed.
  2. `tests/vfx-gameplay-upgrade.test.mjs` and `tests/three-phase-realism.test.mjs` pass `100%` (4-child `vfx.group` invariant, pool caps, idempotent double-dispose, headless Node fallback).
- **Estimated Atlas GPU Time**: `12-20 min` (Mantaflow `96-128^3` voxel cache + 6-directional orthographic Cycles batch).

### Slice B4: Ray-Traced Interior Parallax Atlas & Geometry Nodes Botanical Cards
- **Goal**: Replace synthetic box-gradient building interiors and painted 2D foliage strokes with Cycles-lit 3D room interiors and normal-mapped Geometry Nodes botanical cards.
- **Scope**:
  - **Ray-Traced Room Interiors (`src/textures/atlas/interiors-grid.webp`, `1024x1024`, ~`180 KB`)**: `6` Cycles-rendered 3D mini-room dioramas (harbor dispatch, neon cyber loft, sandstone citadel hall, arctic research lab, turbine plant, stairwell) sampled by `src/facade-surfaces.js`'s parallax raycast shader while keeping biome tint modulation and Fresnel glazing.
  - **Geometry Nodes Botanical Cards (`src/textures/atlas/foliage-albedo.webp`, `foliage-normal.webp`, `foliage-orm.webp`, `1024x1024` each, ~`450 KB` total)**: `4` quadrants (`pine`, `broadleaf`, `cypress`, `spruce/charred`) rendered orthographically from high-poly Blender Geometry `NODES` trees with baked needle/leaf clusters, crisp alpha cutout, tangent normal depth, and translucency/roughness mask wired into `src/foliage-cards.js`.
- **Budget**: `<= 0.7 MiB` total WebP; `<= 16 MiB` GPU VRAM.
- **Acceptance Criteria**:
  1. `src/facade-surfaces.js` and `src/foliage-cards.js` retain full procedural fallback when `quality === 'low'` or texture load fails.
  2. `tests/facade-surfaces.test.mjs`, `tests/world-remaster.test.mjs`, and `tests/three-phase-realism.test.mjs` pass `100%` with zero obstacle mutations and idempotent disposal.
- **Estimated Atlas GPU Time**: `4-8 min`.

### Slice B5: Sculpted Hero Biome Landmarks & Baked SAR Survivor
- **Goal**: Anchor every mission silhouette with a Cycles-baked focal landmark and sharpen survivor readability during low-chase winch tilts.
- **Scope**:
  - **10 Biome Hero Landmarks** (`public/atlas/landmarks/<kind>-hero.glb`, `1.2k-2.4k` tris + `512px` baked WebP normal/ORM each, `<= 1.6 MiB` total): zero-collision decorative assemblies mounted additively via `src/rooftop-kitbash.js` / `src/world-remaster.js` (harbor crane cab & lighthouse cupola, neon holographic transit arch, coastal radar mast, ember stratified cliff spire, frostline ski-lift terminal, citadel dome finial, spillway floodgate housing, wildfire lookout tower, polar icebreaker bow/dome, stormbreak basalt vent).
  - **Baked SAR Survivor Mesh** (`public/atlas/crew-survivor.glb`, `~1,400` tris + `512px` baked WebP normal/ORM, `~140 KB`): 2-mesh sculpted survivor (body + articulated waving/bracing arm) with optional `high`-tier `SkeletonUtils` idle/wave/hoist clip attached asynchronously inside `createSurvivor()`, preserving the synchronous 2-mesh procedural survivor for first-frame draw and `tests/rescue-crew.test.mjs` parity.
- **Budget**: `~1.8 MiB` transfer total across landmarks + crew.
- **Acceptance Criteria**:
  1. Zero mutations to `world.obstacles` or `terrain-mesh.js` hash-pinned geometry; all `10` landmark GLBs load within clearance bounds and dispose idempotently.
  2. `tests/rescue-crew.test.mjs` passes unmodified; new test verifies async survivor GLB attachment, pose continuity, load-rejection fallback, and double-dispose safety.
- **Estimated Atlas GPU Time**: `6-10 min`.

## 4. Test Seams & Verification Gate

Exercise all slices at the **fewest, highest existing seams**:
1. **Asset Integrity Seam**: New `tests/atlas-blender-assets.test.mjs` verifying `public/atlas-bake-manifest.json` SHA-256 digests, transfer byte budgets (`dist/ <= 16 MiB` target), WebP/`HDR` headers, sky wrap edge delta (`u=0` vs `u=1`), and bare Node `GLTFLoader().parseAsync` parse of every new GLB.
2. **Existing Engine Contract Seams** (`0` regressions allowed against the `432` passing baseline tests on `110e8a9`):
   - `tests/gp01.test.mjs` & `tests/three-phase-realism.test.mjs` (aircraft, `10` stage bosses, VFX pools, foliage, kitbash)
   - `tests/sky-backdrop.test.mjs` & `tests/sky-radiance.test.mjs` (skies & lighting probes)
   - `tests/facade-surfaces.test.mjs` & `tests/rescue-crew.test.mjs` (interiors & SAR crew)
3. **Full Simulation, Build & Hardware GPU Gates**:
   - `PATH="/home/orion/.nvm/versions/node/v22.22.0/bin:$PATH" npm run build`
   - `node tests/campaign-smoke.mjs` (`20/20` stages reaching `victory`)
   - Headless preview smoke (`npx vite preview`) + **Hardware WebGL Visual Review** (`dev/verify-webgl.mjs` + `dev/lifelike-review.html` before/after captures on GPU browser + mobile playtest for frame pacing and thermal comfort).

## 5. Total Budgets, Risks & Rollback

| Slice | Added Transfer Size | Est. Atlas 3090 Time | Visual ROI | Rollback Unit |
| --- | ---: | ---: | --- | --- |
| B0 Runner & Guard | `< 20 KB` | `< 1 min` | Enabler | Delete `dev/atlas_blender/` |
| B1 Hero Craft & 10 Bosses | `~3.8 MiB` net | `8-15 min` | Very High | Revert `public/gp01/` to `110e8a9` |
| B2 Volumetric Skies + HDR IBL | `~0.8 MiB` net | `10-18 min` | Very High | Revert `src/textures/skies/` + probe flag |
| B3 Mantaflow 6-Way VFX | `~1.2 MiB` | `12-20 min` | High | Flip `vfx` flipbook flag off (procedural intact) |
| B4 Interiors + Foliage Atlases | `~0.7 MiB` | `4-8 min` | High | Remove atlas URLs (procedural shaders intact) |
| B5 Hero Landmarks + Crew | `~1.8 MiB` | `6-10 min` | Medium-High | Disable `atlas` mount in `world-remaster`/`rescue-crew` |
| **Total (B0-B5)** | **`~8.3 MiB`** | **`~41-72 min`** | **Studio Bake Look** | **Each slice independently revertible** |

### Key Risks & Mitigations
- **Atlas GPU Contention**: `elsewhere-local-model-lab` was observed running at `100 %` GPU util (`2380 MiB` VRAM). **Mitigation**: B0's guard enforces `free VRAM >= 8192 MiB`, `temp <= 84 C`, `flock` serialization, and optional `--max-util 85` quiet check before firing heavy Cycles frames.
- **Mobile VRAM / Load Time**: Caching all `10` biome skies, HDR probes, and landmarks simultaneously would overload mobile Safari. **Mitigation**: Strict single-active-mission residency (`MissionSkyBackdrop` + single-probe disposal + per-mission lazy landmark fetch) and `low`/`reduced` tier automatic fallback to LOD1 or procedural paths.
- **Node Test Breakage from Draco/KTX2**: Adding Draco or KTX2 without Node WASM shims would break bare `GLTFLoader().parseAsync` tests. **Mitigation**: Standard WebP-embedded non-Draco GLBs + standard `.webp`/`.hdr` maps keep the runtime zero-dependency and Node-testable out of the box.

## 6. Recommended Execution Order & Operator Decisions

Two clean execution options are ready depending on how aggressively you want to run Atlas GPU time:
- **Option A (Recommended, Two Passes)**:
  - **Pass 1 (`B0 + B1 + B2`, ~`25 min` GPU)**: Atlas runner + Cycles-baked hero player/boss GLBs + volumetric Nishita skies & HDR IBL probes.
  - **Pass 2 (`B3 + B4 + B5`, ~`25 min` GPU)**: Mantaflow 6-way VFX flipbooks + ray-traced interior rooms + Geometry Nodes foliage atlases + sculpted biome landmarks & SAR crew.
- **Option B (Single Queued Run)**: Execute all slices `B0-B5` sequentially (`~41-72 min` GPU).

### Decisions Needed Before Starting Implementation
1. **Execution Scope**: Run **Pass 1 (`B0 + B1 + B2`)** first or queue **full `B0-B5`**?
2. **Optional `B1b`**: Include Cycles-baked GLBs for the `4` hero ground/sea vehicles (cutter, rail train, wildfire tender, TELAR SAM)?
3. **Atlas GPU Contention Policy**: Wait for `elsewhere-local-model-lab` to drop below `85 %` GPU util (`--max-util 85`), or run immediately alongside it using only the `8192 MiB` free VRAM + `84 C` thermal guard?

## 7. Approved Operator Decisions (2026-11-20)
1. **Execution Scope**: Queue full `B0-B5`.
2. **Optional `B1b`**: Included (`fleet-cutter.glb`, `fleet-train.glb`, `fleet-tender.glb`, `fleet-telar.glb`).
3. **Atlas GPU Contention Policy**: Strict GPU0 wait (`--wait-gpu0`); wait until `lantern-G04` (`orion-art-wan-film` / `WanGP`) releases GPU0 and 3 consecutive quiet probes pass before firing Cycles OptiX jobs.
4. **Blender 5.2.2 LTS API Correction**: `ShaderNodeTexSky.sky_type` uses `'MULTIPLE_SCATTERING'` in Blender 5.2.2 (not `'NISHITA'`).
5. **Node Test Compatibility Revision**: All 49 Cycles-baked GLBs use extracted sidecar `.webp` PBR maps (`extras.atlasPbr` + `src/atlas-pbr.js`) so `three@0.180.0` `GLTFLoader` parses cleanly in bare Node without `globalThis.self`.

## 8. Pass 2 Execution & Look-Dev Refinement (2026-11-21)

1. **Slice B6 (Seamless 512x512 Cycles PBR Biome Tiles)**: Added `dev/atlas_blender/bake_biome_tiles.py` baking `18` periodic 512x512 WebP PBR maps (`asphalt`, `concrete`, `sandstone`, `snow`, `stone`, `basalt` x `{albedo,normal,orm}`, `272,978 B` total) via 4D torus + 3x3 periodic displacement + Cycles OptiX Selected-to-Active (`ao.samples=24`, deterministic AO, phase-offset mortar/fissures, periodic wrap verification). Wired browser-only tiled PBR binding via `BIOME_TILE_URLS` and `bindBiomeTilePbr` in `src/atlas-pbr.js`, `src/terrain-mesh.js`, `src/environment-surfaces.js`, and `src/horizon-landscape.js` (`RepeatWrapping`, `flipY=true`, refcounted cache, `normalScale <= 0.2` on urban concrete).
2. **Slice B4b (Botanical Geometry & Silhouettes)**: Fixed GeoNodes curve sweep artifacts in `dev/atlas_blender/bake_interiors_foliage.py` with exact-radius tapered `bmesh` bark tubes, realized `GeometryNodeRealizeInstances` leaf/needle sprigs, calibrated `cypress` height clearance, and silhouette/border/chroma gates (`border=0.0000`, green mean foliage RGBs across `pine`, `broadleaf`, `cypress`, `spruce`).
3. **Slice B3b (True Mantaflow 6-Way VFX)**: Switched `dev/atlas_blender/bake_vfx_6way.py` to `res=80`, `cache_type='ALL'` (`OPENVDB`), `noise_scale=2`, `bpy.ops.fluid.bake_all()`, directional light energy `4.5`, and strict non-fallback guard (`fallback_cells=0` across all 4 flipbook sheets; `1,487,942 B` / `1.419 MiB` at `quality=66`).
4. **Slice B2b (Sky Crispness, Stars & Polar Aurora)**: Upgraded `dev/atlas_blender/bake_skies_hdr.py` (`Detail=10` eroded clouds, `pow 180` solar halo, Voronoi F1 starfield, `RGB_ALBEDO_NORMAL` denoising, `samples=48`, and an organic localized polar aurora veil on `glacier` and `snow` replacing wave contour bands; `303,526 B` WebP + `530,977 B` HDR across 10 biomes, `wrap <= 1/255`).
5. **Slice B5b (All-Polygon Landmark & Survivor Baking)**: Fixed multi-material cage baking in `dev/atlas_blender/bake_landmarks_crew.py` so every polygon on dual-resolution landmarks and `crew-survivor.glb` receives baked color, normal, ORM, and emissive maps (`107` sidecars total under `public/{gp01,atlas}/tex/`, including non-empty `-emissive.webp` sidecars on `canal`, `harbor`, `snow`, `glacier`, `rain`, `volcano`).
6. **Zero-Decoder `KHR_mesh_quantization` & Look-Dev Fixes**: Added `dev/atlas_blender/quantize_glb.py` quantizing `INDICES` (`UNSIGNED_SHORT`), `NORMAL` (normalized `BYTE`, stride `4`), and `TEXCOORD_0` (normalized `UNSIGNED_SHORT`) across `49` GLBs (`6,712,652 B -> 5,431,580 B`) with both `extensionsUsed` and `extensionsRequired` declared for native Three.js parsing without Draco/Meshopt decoders. Applied Look-Dev runtime refinements in `src/view.js` (Fresnel/Gaussian searchlights), `src/horizon-perimeter.js` (smooth shading + grounded skyline towers + lit window bands), `src/district-landmarks.js` (ribbed waterfront Ferris pier + pilasters + ticket windows), `src/world-themes.js` / `src/nc18-stormbreak.js` (smooth welded crater/escarpment normals), and `src/water-reflection.js` / `src/world.js` (`LinearFilter` + reflection clamp).
