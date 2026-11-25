# 09. Asset & Production Tooling Gap Analysis and Pipeline Blueprint

**Inspection Date:** 2026-11-25  
**Inventory Source:** [asset-inventory.json](./telemetry/asset-inventory.json) (static inspection of all `70` GLBs, `251` WebPs, `138` KTX2, `10` HDRs)  
**Verified Zero-Cost Mandate:** `$0` paid software, `$0` paid asset packs, `$0` external metered API dependencies.

---

## 1. Audited Estate Production Capabilities

| Node / Repo Surface | Verified Installed Capabilities | Hardware / Storage Capacity | Current Integration With Night Chopper |
| :--- | :--- | :--- | :--- |
| **`astraeus-01` (Primary WSL2 Workstation)** | `node v24.22.1`, `vite/7.3.7`, `python 3.11.14` (`PIL`, `numpy`, `playwright`), `google-chrome 156.0.8078.47`, `ffmpeg 6.1.1`. **NOT installed locally:** `blender`, `gltfpack`, `toktx`, `ktx`, `basisu`, `cwebp`, `magick` | NVIDIA GeForce **RTX 5060 Ti (`8151 MiB`)**, Driver `621.24` (WSL2 Chrome defaults to SwiftShader/llvmpipe unless native Windows GPU Chrome runs benchmarks) | Runs Vite dev server, Node `604` unit tests, Playwright visual verification scripts; relies on remote `atlas-01` for Cycles baking & lacks local KTX2/GLB CLI optimization |
| **`atlas-01` (Estate Compute / GPU Node)** | **Blender 5.2.2 LTS** (Cycles OptiX), SSH remote execution ready | NVIDIA GeForce **RTX 3090 (`24576 MiB`, `24125 MiB` free)**, `/data/raid/library/web-assets/` media vault | Hosts offline `dev/atlas_blender/*.py` bake pipeline (`bake_aircraft_bosses.py`, `bake_biome_tiles.py`, `bake_landmarks_crew.py`, etc.) using 3090 OptiX GPU |
| **`orion-media-kit` (`/home/orion/.worktrees/codex/fe-gpu-3d-pipeline`)** | Audited `package.json`: **`@gltf-transform/cli@4.5.1`** (`MIT`), **`meshoptimizer@1.3.0`** (`MIT`), **`sharp@0.35.5`** (`Apache-2.0`), **`svgo@4.1.0`** (`MIT`), plus `vtracer` (`MIT`), `fonttools`+`brotli` (`MIT`) | Local Node workspace, MIT/Apache-2.0 zero-cost open source | **UNUSED GAP (`GFX-039`)**: Night Chopper relies on a custom Python `quantize_glb.py` (`5120`/`5123` quantization) and custom `bake-ktx2-atlases.mjs` instead of leveraging `orion-media-kit` `gltf-transform optimize`, MikkTSpace tangents, LOD generation, and `sharp` resizing |

---

## 2. Quantitative Asset Audit Findings (`asset-inventory.json`)

Static binary parsing across the entire repository surfaced five high-leverage asset pipeline defects:

1. **Uncompressed RGBA8 Texture Footprint (`532.89 MB` / `~508.2 MiB`)**:
   - `251` `.webp` textures occupy `7,365,042 bytes` on disk (`7.02 MiB`), expanding to **`532,889,295 bytes`** in uncompressed RGBA8+mipmap VRAM.
   - `113` WebPs (`45.0%` of the texture library!) have **zero KTX2 companion** and load raw RGBA8 at runtime, including massive `2048x2048` 6-way Mantaflow VFX flipbooks (`src/textures/atlas/vfx-*.webp`, expanding to `64 MiB` VRAM *each*), `src/textures/skies/*.webp`, `src/textures/atlas/foliage-*.webp`, and `public/gp01/tex/*`.
2. **Lossy ETC1S Compression on Packed 3-Channel PBR ORM Maps (`36/36` Affected)**:
   - Inspection of KTX2 supercompression schemes verified `102` **ETC1S** files and `36` **UASTC** files (`138` total).
   - **All `36` `-orm.ktx2` packed maps** (`AO = R`, `Roughness = G`, `Metalness = B`) were baked with **ETC1S** (`dev/bake-ktx2-atlases.mjs:105-113`), which encodes luminance+chrominance blocks across correlated RGB channels. Because `AO`, `Roughness`, and `Metalness` are mathematically independent scalar channels, ETC1S injects severe specular noise and metalness bleeding across metallic-roughness seams.
3. **Zero Secondary UV Sets (`0/70` GLBs Carry `TEXCOORD_1`)**:
   - None of the `70` GLBs (`6,415,888 bytes`, `136,254` total triangles) contain `TEXCOORD_1`, preventing `MeshStandardMaterial.lightMap` / secondary AO baking on hero architecture and landmarks.
4. **Uniform `1,258`-Triangle Landmark Bottleneck**:
   - All 10 monumental hero landmarks (`public/atlas/landmarks/*-hero.glb`, e.g., `citadel-hero`, `volcano-hero`, `glacier-hero`, `canyon-hero`) sit at an artificially flattened budget (`~1,258` triangles each) while measuring only `5.8 - 8.86m` in bounding height, whereas background clutter and props share similar density.
5. **Broken Path Resolver Scope (`src/ktx2-loader.js:9`)**:
   - `ktx2UrlFromWebpUrl()` only rewrites `/atlas/tex/`, bypassing `/gp01/tex/` and bundled Vite `src/textures/` imports completely.

---

## 3. Recommended Free Open-Source Software & Verified `$0` Asset Stack

All additions below are `$0` open-source with verified permissive redistribution rights:

| Tool / Library | Version / Source | Verified License | Commercial Redistribution & Pipeline Role |
| :--- | :--- | :--- | :--- |
| **Blender LTS** | `5.2.2 LTS` (already on `atlas-01`) | `GNU GPL v2+` (tool only) | **100% Commercial Output Ownership**: `.blend`/`.glb`/`.webp`/`.hdr` outputs carry zero copyleft taint. Upgrade bake scripts from uniform `1258`-tri templates to multi-material hero & `6k-14k`-tri landmark tiers (`GFX-008`, `GFX-011`) |
| **`@gltf-transform/cli` + `meshoptimizer`** | `4.5.1` / `1.3.0` (verified in `orion-media-kit`) | `MIT` | Replaces ad-hoc `quantize_glb.py` post-pass cleanly: `meshopt` vertex-cache & overdraw optimization, MikkTSpace tangent generation (`tangent`), unused-node pruning, and automated LOD/simplification chains while preserving named pivots (`GFX-039`) |
| **Khronos `KTX-Software` (`ktx` / `toktx`)** | Official Khronos Group release (`github.com/KhronosGroup/KTX-Software`) | `Apache-2.0` | Authoritative CLI encoder for **UASTC** (`--encode uastc --zstd 18` for all `-normal` AND `-orm` linear maps) and **ETC1S** (`-albedo`, UI/sky) with clean pre-generated mipmaps (`--genmipmap`) (`GFX-019`, `GFX-020`) |
| **`sharp`** | `0.35.5` (verified in `orion-media-kit`) | `Apache-2.0` | Automated texture channel packing/swizzling, equirectangular `2048x1024` / `1024x512` sky downsampling, and deterministic WebP fallback generation (`GFX-039`) |
| **AmbientCG & Poly Haven (HDRIs + PBR Surfaces)** | `ambientcg.com` / `polyhaven.com` | **`CC0-1.0` Public Domain** | Zero attribution required, commercial redistribution permitted. Use to augment concrete, asphalt, Basalt rock, snow crust, metal diamond-plate, and 360deg dusk/overcast/sunset HDR sky equirectangular probes (`GFX-004`, `GFX-017`). Verify individual file `CC0` license manifest per download |
| **Khronos `glTF-Validator` (`gltf_validator`)** | Official Khronos Group (`BSD-3-Clause`) | `BSD-3-Clause` | Mandatory pre-commit CI schema + accessor + buffer alignment validation on every newly baked GLB (`GFX-039`) |

---

## 4. Target 6-Stage Studio Asset Production Pipeline

```text
[1. Modular Source Modeling (Blender 5.2.2 LTS on atlas-01 RTX 3090)]
    - Enforce 1 WU = 1.0 m scale rule; preserve distinct material slots (Paint / Metal / Glass)
    - Hero aircraft 12k-20k tris; Hero monuments 6k-14k tris; Modular props 400-2.5k tris
         |
         v
[2. Cycles OptiX Baking & MikkTSpace Export]
    - Bake tangent-space Normal (16-bit internal), linear ORM, Albedo, & optional TEXCOORD_1 lightmap
    - Bake seamless 2:1 360deg equirectangular sky PNG/EXR paired with PMREM IBL
         |
         v
[3. Post-Process Optimization (orion-media-kit @gltf-transform/cli + meshoptimizer)]
    - `gltf-transform optimize`: weld, dedup, prune, MikkTSpace tangents, meshopt compression
    - Generate LOD0 (100%) and LOD1 (35%) meshes + validate via `gltf_validator`
         |
         v
[4. Dual-Codec KTX2 Transcode (Khronos toktx / ktx, Apache-2.0)]
    - UASTC + Zstd (`level 2+`): ALL Normal, ORM, and 6-way VFX flipbook maps (ZERO ETC1S on ORM!)
    - ETC1S (`q=192`): Albedo tiles, interior facades, and non-ORM diffuse sheets
    - Keep compact WebP fallbacks only for universal non-KTX2 preview tooling
         |
         v
[5. Automated Asset Budget Gate (Node CI Script in repo tests/)]
    - Fail build if ANY `-orm.ktx2` uses ETC1S, ANY WebP lacks a KTX2 peer (`>128px`),
      total uncompressed RGBA8 fallback > budget, or GLB triangles exceed tier caps
         |
         v
[6. Playwright Multi-Angle Visual Diff Capture]
    - Headless Chrome deterministic camera shots -> luminance/SSIM diff against approved baselines
```

By integrating `orion-media-kit`'s MIT/Apache-2.0 CLI tooling locally on `astraeus-01` alongside `atlas-01`'s RTX 3090 Blender bake farm and `toktx` UASTC encoding, Night Chopper upgrades from ad-hoc one-off bakes to a repeatable, budget-enforced studio art pipeline at `$0` tool cost.
