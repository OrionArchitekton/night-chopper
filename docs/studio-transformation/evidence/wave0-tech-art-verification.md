# Wave 0 Technical Art and Asset Pipeline Verification Ledger

- **Worktree**: `/home/orion/.worktrees/codex/nc-studio-tech-art`
- **Branch**: `codex/nc-studio-tech-art`
- **Audited Baseline Commit**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`)
- **Verification Date**: `2026-11-25`
- **Baseline Unit Suite**: `604/604` passing on Node `v24.22.1` (`duration_ms: 14080.46`)

---

## 1. Local and Estate Production Tool Inventory

Every local (`astraeus-01`), estate (`orion-media-kit`, `/tmp/ktx2-tools`), and remote GPU (`atlas-01`) production tool was probed directly via CLI and module resolution:

| Surface | Tool / Package | Verified Status & Version | License | Role in Studio Pipeline |
| :--- | :--- | :--- | :--- | :--- |
| **`astraeus-01` (WSL2 Dev)** | `node` (NVM) | Installed: `v24.22.1` and `v22.22.0` (`.nvmrc`); `/usr/bin/node` is legacy `v18.19.1` (must prepend NVM bin) | MIT | Executes Vite `7.3.7` builds, `node:test` (`604` baseline tests), and `dev/validate-assets.mjs` |
| **`astraeus-01` (WSL2 Dev)** | `python3` + `PIL` + `numpy` | Installed: Python `3.12.3` (`/usr/bin/python3`), `Pillow 10.2.0`, `numpy 1.26.4` (`scipy`, `trimesh`, `pygltflib`, `OpenEXR`, `cv2` not installed in system site-packages) | PSF / HPND / BSD-3-Clause | Decodes WebP/PNG/RGBE `.hdr`, inspects binary GLB/KTX2 headers, runs `extract_sidecar_pbr.py` and `quantize_glb.py` |
| **`astraeus-01` (WSL2 Dev)** | `ffmpeg` / `ffprobe` | Installed: `6.1.1-3ubuntu5` | LGPL-2.1+ / GPL-2.0+ | Audio/video stream probing and deterministic format verification |
| **`astraeus-01` (`/tmp/ktx2-tools`)** | `ktx2-encoder@0.6.0` + `@gpu-tex-enc/basis@1.16.4` + `ktx-parse` | Installed and verified at `/tmp/ktx2-tools/node_modules/` | MIT / Apache-2.0 | Deterministic WASM Basis Universal encoder (`encodeToKTX2`) supporting both `UASTC` + Zstd supercompression and `ETC1S` with mipmap generation and `isYFlip` control |
| **`astraeus-01` (`node_modules/three`)** | `three@0.180.0` (`GLTFLoader`, `KTX2Loader`, `RGBELoader`, `MeshoptDecoder`) | Installed in repo (`REVISION 180`); `MeshoptDecoder.supported === true` verified in Node `v24.22.1` | MIT | Runtime & Node-test GLB parsing, Basis Universal WebGL2 transcoding (`public/basis/basis_transcoder.wasm`), and zero-extra-dep `EXT_meshopt_compression` decoding |
| **`astraeus-01` (System CLI)** | `blender`, `toktx`, `ktx`, `basisu`, `cwebp`, `magick`, `gltfpack`, `gltf-transform` | `NOT_FOUND` on global `$PATH` | N/A | Covered offline by `/tmp/ktx2-tools` (`ktx2-encoder`), Python `Pillow` WebP codec, `atlas-01` Blender `5.2.2 LTS`, and estate `orion-media-kit` |
| **Estate (`orion-media-kit`)** | `/home/orion/src/orion-estate/platform/orion-shared/orion-media-kit` | Present in estate (`package.json` specifies `@gltf-transform/cli@4.5.1`, `meshoptimizer@1.3.0`, `sharp@0.35.5`, `svgo@4.1.0`; `sharp` also cached in `~/.local/state/hyperframes-0.9.27-20261110/node_modules`) | MIT / Apache-2.0 | `$0` OSS geometry/texture optimization toolkit targeted by `GFX-039` |
| **`atlas-01` (Remote GPU Node)** | `Blender 5.2.2 LTS` (`OPTIX` + `CUDA`) | Verified via SSH at `/home/orion/opt/blender-5.2.2-linux-x64/blender` (`build date: 2026-09-15`, hash `d13f752e3b9c`) on NVIDIA RTX 3090 (`24576 MiB` VRAM) | GPL-2.0+ (tool only; outputs 100% 1st-party owned) | Executes `dev/atlas_blender/run_atlas.py` (`b0..b8`, `p4`, `p4b`, `p8` Cycles OptiX high-to-low bakes, Mantaflow 6-way VFX flipbooks, Nishita skies + `.hdr` probes) |

---

## 2. Quantitative Baseline Asset & Provenance Audit (`4d15f59`)

Binary inspection across `public/` and `src/textures/` confirmed exact parity with Graphics Audit (`asset-inventory.json`) and Performance Audit (`asset-census.json`):

### 2.1 3D Models (`70` GLBs, `6,415,888 B` raw / `2,814,169 B` gzip, `136,254` triangles)
- **`public/gp01/*.glb` (`17` LOD0 hero/boss models)**: `4` player aircraft (`helicopter-niko`, `helicopter-kyrie`, `airplane-niko`, `airplane-kyrie`) + `3` base boss archetypes + `10` stage bosses (`boss-stage-0-harbor-warden` .. `boss-stage-9-tempest`).
- **`public/gp01/lod1/*-lod1.glb` (`17` LOD1 models)**: Reduced-tier simplified counterparts sharing `/gp01/tex/*` sidecar maps.
- **`public/atlas/fleet/*.glb` (`4` models)**: `fleet-cutter`, `fleet-train`, `fleet-tender`, `fleet-telar`.
- **`public/atlas/landmarks/*-hero.glb` (`10` models)**: Uniformly capped near `~1,258` triangles and `5.8 - 8.86 m` height (`GFX-011`).
- **`public/atlas/enemies/*.glb` (`7` models)**: `enemy-interceptor`, `enemy-gunship`, `enemy-drone`, `enemy-flak`, `enemy-jammer`, `enemy-dropship`, `enemy-pylon`.
- **`public/atlas/props/*.glb` (`14` models) + `public/atlas/crew-survivor.glb` (`1` model)**: Rooftop kitbash (`roof-dish`, `roof-hvac`, `roof-penthouse`, `roof-tank`), destructible props, harbor tug, shipping container, rescue basket, 3 street vehicles (`sedan`, `van`, `truck`), and articulated 2-node SAR survivor (`survivor-body`, `survivor-arm`).
- **Attribute & Extension Invariants**:
  - `70/70` carry `POSITION` (`FLOAT32`), quantized `NORMAL` (`BYTE` normalized, 4-byte stride), quantized `TEXCOORD_0` (`USHORT` normalized), and `TANGENT` (`VEC4`, MikkTSpace).
  - `70/70` declare `KHR_mesh_quantization`; `0/70` use `KHR_draco_mesh_compression`; `0/70` use `EXT_meshopt_compression` (`PERF-007`).
  - `70/70` strip embedded `json.images` into `extras.atlasPbr` sidecars so bare Node `GLTFLoader().parseAsync` succeeds without browser `self.URL`.
  - **`0/70` carry `TEXCOORD_1` (`uv1`)** (`GFX-038`): Three.js r180 `aoMap` defaults to `channel = 0` (`uv`), which works cleanly for single-atlas sidecar `aoMap`, while `MeshStandardMaterial.lightMap` or secondary non-overlapping `aoMap` (`channel = 1`) requires `TEXCOORD_1` generation in Wave 2/3 architectural/landmark bakes.

### 2.2 Raster Textures (`251` WebPs, `138` KTX2s, `10` RGBE HDRs)
- **`251` `.webp` files (`7,365,042 B` disk, `532,889,295 B` / `~508.2 MiB` uncompressed RGBA8+mips)**:
  - Zero filename stem collisions across the entire repository (`251` unique stems).
  - `100%` (`251/251`) have dimensions divisible by `32` (`128px` up to `2048x1024`), satisfying `4x4` BasisU block alignment cleanly.
  - Breakdown by directory:
    1. `public/atlas/tex/` (`138` files, `2,635,030 B`, `128x128`..`512x512`, `flipY = false`): `100%` matched by `public/ktx2/*.ktx2`, **EXCEPT all `36` `-orm.ktx2` files were encoded with lossy `ETC1S`** (`GFX-019`)!
    2. `public/gp01/tex/` (`51` files, `1,617,542 B`, `512x512`..`768x768`, `flipY = false`): **`0/51` have KTX2 siblings** (`88.00 MiB` uncompressed RGBA8+mips VRAM; `GFX-020`, `PERF-006`).
    3. `src/textures/atlas/` (`34` files, `2,531,756 B`, `512x512`..`1024x1024`): `18` biome tiles (`asphalt`, `basalt`, `concrete`, `sandstone`, `snow`, `stone`), `3` foliage maps (`foliage-albedo` RGBA, `normal`, `orm`), `1` `interiors-grid`, `12` Mantaflow 6-way VFX flipbooks (`smoke`, `explosion`, `downwash`, `flare` x `col`/`pos`/`neg`). **`0/34` have KTX2 siblings**.
    4. `src/textures/gp01/` (`5` files, `136,590 B`, `1024x1024`): `airframe-normal`, `airframe-orm`, `boss-armor-normal`, `boss-armor-orm`, `cockpit-mfd`. **`0/5` have KTX2 siblings**.
    5. `src/textures/skies/` (`20` WebP files, `292,114 B`, `2048x1024` high + `1280x640` low across 10 biomes): **`0/20` have KTX2 siblings**.
    6. `src/textures/` root (`3` files, `152,010 B`): `building-facades.webp`, `copper-basin-rock.webp`, `weathered-concrete.webp`. **`0/3` have KTX2 siblings**.
- **`10` `.hdr` Radiance Probes (`src/textures/skies/*-ibl.hdr`, `552,199 B`)**:
  - Valid Radiance `#?RADIANCE` 32-bit RLE RGBE `256x128` equirectangular probes with unclipped `>1.0` linear sky/sun energy.

### 2.3 Material, Finish & Loader Module Defects Verified in Owned Code
1. **`dev/bake-ktx2-atlases.mjs` (`GFX-019`, `GFX-020`, `PERF-006`)**:
   - Line 105 encodes `-orm.webp` with `mode: 'etc1s-linear'` (`isUASTC: false`), corrupting packed `R=AO, G=Roughness, B=Metalness` via chroma subsampling / cross-channel correlation across all `36` `-orm.ktx2` files.
   - Hardcodes `SRC_DIR = public/atlas/tex` only, leaving `113` WebPs (`public/gp01/tex/*` and `src/textures/**`) without KTX2 counterparts and ignoring `isYFlip: true` orientation requirements for non-glTF `src/textures/` maps (`bindBiomeTilePbr`, skies, VFX, foliage).
2. **`src/atlas-pbr.js` (`GFX-020`, `PERF-002`, `PERF-006`, `PERF-020`)**:
   - Line 119 delegates solely to `ktx2UrlFromWebpUrl(url)`, which returns `null` for all `/gp01/tex/*.webp` sidecars (`51` hero/boss maps) and all `BIOME_TILE_URLS` (`18` terrain maps, including Vite-hashed `/assets/biome-*-<hash>.webp` URLs), forcing raw `Image` RGBA8 uploads even when `/ktx2/<stem>.ktx2` exists!
   - `SHARED_CACHE` lacks bounded-LRU retention controls and explicit cache flush/telemetry helpers (`configureAtlasPbrCache`, `flushAtlasPbrCache`, `getAtlasPbrCacheStats`) needed by `PERF-020` and `prepareGraphicsRecovery()` (`PERF-002`), and `registerAtlasRenderer(null)` does not flush idle cached GPU textures.
   - `applySidecarTexture` lacks optional `uv1` (`TEXCOORD_1`, `channel = 1`) lightmap/AO support for Wave 2/3 `GFX-038` meshes.
3. **`src/airframe-finishes.js` (`GFX-008`, `PERF-024`)**:
   - Overwrites `material.customProgramCacheKey` and `material.onBeforeCompile` instead of chaining prior hooks (`PERF-024` fragile hook clobbering), and is non-idempotent if called twice.
   - Leaves `MeshPhysicalMaterial` clearcoat at `0.68 / 0.16` instead of calibrating to the `Afterlight Tactical Nocturne` studio aviation clearcoat spec (`clearcoat: 0.78, clearcoatRoughness: 0.14`) and flattens dark interior cockpit hardware (`MFD_Bezel`, `Seat_Frame`, `Pilot_Helmet`, `Pilot_Harness`) to exterior paint instead of preserving interior cockpit contrast (`GFX-008`).
4. **`src/boss-finishes.js` (`GFX-008`, `PERF-024`)**:
   - `finishBossMaterial` omits `case 'Identity stripe':` even though `public/gp01/boss-*.glb` exports `'Identity stripe'` (`metallicFactor: 0.22, roughnessFactor: 0.40`) and `src/gp01-assets.js:423` classifies `'Identity stripe'` as boss armor!
   - `finishArmor` lacks an idempotency guard (`material.userData.bossArmorKey`), risking duplicate `varying vec3 bossPoint;` GLSL injection if re-applied.
5. **`src/batched-finish.js` (`PERF-024`)**:
   - `usePartFinish` overwrites `customProgramCacheKey` and `onBeforeCompile` without chaining prior hooks or guarding duplicate `attribute vec2 partFinish;` injection, and `setPartFinish` does not clamp `[roughness, metalness]` to `[0, 1]` before `Uint8Array` packing.
6. **`src/dynamic-models.js` (`PERF-007`, `GFX-002`)**:
   - Default `GLTFLoader` in `attachAtlasFleetModel` does not register `MeshoptDecoder`, which blocks loading `EXT_meshopt_compression` GLBs (`PERF-007`).
   - `freezeGroup` unconditionally calls `o.geometry.toNonIndexed()` even when all geometries in a static merge bucket are indexed (`BoxGeometry`, `CylinderGeometry`, `SphereGeometry`, `TorusGeometry`), inflating merged vertex buffers ~3x and discarding vertex sharing (`PERF-007`, `GFX-002`).
7. **`public/licenses/` (`100% SPDX Provenance Mandate`)**:
   - Contains `AUDIO-PROVENANCE.md`, `Apache-2.0.txt`, `Open-Sans.txt`, and `THREE.txt`, but lacks `ASSET-PROVENANCE.md` (and `OFL-1.1.txt` / `CC0-1.0.txt`) accounting for all `70` GLBs, `251` WebPs, `KTX2` transcodes, `10` `.hdr` probes, `public/basis/basis_transcoder.*` (Apache-2.0), and `public/fonts/flight-display.woff2` + `flight-ui.woff2`.

---

## 3. Complete Cross-Audit Finding Mapping (`GFX-*` and `PERF-*`)

Every asset, material, texture, geometry, and pipeline finding across Audit B (`GFX-001..042`) and Audit D (`PERF-001..026`) is mapped below with `tech-art` ownership and wave disposition:

| Finding ID | Priority / Severity | Summary | Role of `tech-art` | Wave Plan |
| :--- | :--- | :--- | :--- | :--- |
| **`GFX-002`** | P0 / BLOCKING | Remove `toNonIndexed()` faceting on cliffs, icebergs, rocks, and merged batches | **Supporting** (`graphics-dir` / `mission-world` primary): preserve indexed buffers in `src/dynamic-models.js` `freezeGroup` when merging indexed primitives | **Wave 1** (`dynamic-models.js`) + Wave 1 (`graphics-dir`) |
| **`GFX-004`** | P1 / WARNING | Align sky dome visuals with PMREM environment probe | **Co-Owner** (`graphics-dir` primary): validate `10` paired `.hdr` + `.webp` sky assets in `dev/validate-assets.mjs` & prepare `bake_skies_hdr.py` calibration | **Wave 1** (validation + KTX2 sky bakes) + **Wave 3** (sky/IBL parity tuning) |
| **`GFX-005`** | P0 / BLOCKING | Retire untextured `CylinderGeometry` castle towers, cooling towers, and red fuel boxes | **Co-Owner** (`graphics-dir` / `mission-world` runtime, `tech-art` Cycles props): validate `public/atlas/props/` PBR kitbash & author Wave 2/3 modular tower/manifold bakes on `atlas-01` | **Wave 1** (`mission-world`/`graphics-dir` swap) + **Wave 2/3** (custom Cycles towers) |
| **`GFX-008`** | P1 / WARNING | Split hero GP01 airframe materials (clearcoat paint, brushed metal, dark canopy glass) | **Primary Tech-Art Owner** (`src/airframe-finishes.js`, `src/boss-finishes.js`; Wave 2 `src/gp01-assets.js` hook): calibrate `MeshPhysicalMaterial` clearcoat (`0.78 / 0.14`), preserve dark cockpit hardware (`MFD_Bezel`, `Seat_Frame`, `Pilot_*`), export `classifyAirframeMaterialSlot` + `finishAirframeHardware`, fix `Identity stripe` boss armor finish | **Wave 1** (`airframe-finishes.js`, `boss-finishes.js`) + **Wave 2** (`gp01-assets.js` multi-slot merge) |
| **`GFX-010`** | P1 / WARNING | Enforce 1:1 metric proportions (`1 WU = 1m`) on vessels, vehicles, and deck survivors | **Supporting** (`graphics-dir` / `mission-world` primary): record exact GLB bounding-box spans in `dev/validate-assets.mjs` and prepare scaled vessel/vehicle bakes for Wave 2/3 | **Wave 1** (metric audit & bounds report) + **Wave 2/3** (22-28m cutter, 4.5-9.5m vehicles) |
| **`GFX-011`** | P2 / WARNING | Increase hero landmark height (`24-45m`) and density (`6k-14k` tris) beyond `1,258`-tri cap | **Primary Asset Author** (`dev/atlas_blender/bake_landmarks_crew.py`, `public/atlas/landmarks/`): stage `atlas-01` Cycles high-poly landmark tier upgrade | **Wave 3** (10 hero landmark re-bakes + `foundation-plinths.js` aprons) |
| **`GFX-013`** | P2 / WARNING | Replace untextured teal rooftop cubes with modular `rooftop-kitbash` PBR props | **Supporting** (`public/atlas/props/roof-*.glb` + UASTC ORM KTX2): re-encode `roof-*-orm.ktx2` to UASTC in Wave 1 so Cycles rooftop props have clean metallic/roughness | **Wave 1** (`roof-*-orm.ktx2` UASTC fix) + **Wave 3** (`rooftop-kitbash.js`) |
| **`GFX-014`** | P1 / WARNING | Enable biome albedo textures (`applyAlbedo: true`) in `environment-surfaces.js` | **Co-Owner** (`src/atlas-pbr.js` + `public/ktx2/biome-*`): encode all `18` `biome-*` WebPs (`albedo`, `normal`, `orm`) to KTX2 (`isYFlip: true`) and resolve Vite-bundled URLs in `src/atlas-pbr.js` so enabling `applyAlbedo: true` costs 4x less VRAM | **Wave 1** (`atlas-pbr.js` + `biome-*.ktx2`) + **Wave 2/3** (`environment-surfaces.js`) |
| **`GFX-015`** | P1 / WARNING | Unify foliage onto wind-animated alpha cards and retire polyhedral blob trees | **Co-Owner** (`src/textures/atlas/foliage-*` + `public/ktx2/foliage-*`): encode `foliage-albedo/normal/orm.ktx2` (UASTC for crisp alpha-cutout needles & ORM/normal) | **Wave 1** (`foliage-*.ktx2` UASTC bake) + **Wave 3** (palm/snag card expansion) |
| **`GFX-018`** | P1 / BLOCKING | Cohesive military-SAR adversary silhouettes (retire UFO saucers and raw cyan pyramids) | **Co-Owner** (`public/atlas/enemies/*.glb`, `src/dynamic-models.js`, `dev/atlas_blender/bake_enemies_pbr.py`): verify `attachAtlasEnemyModel` mounts grounded `enemy-gunship`/`enemy-drone`/`enemy-jammer` GLBs with UASTC ORM maps; plan Wave 2/3 adversary GLB silhouette pass | **Wave 1** (UASTC enemy KTX2 + Meshopt-ready `dynamic-models.js`) + **Wave 2/3** (`bake_enemies_pbr.py`) |
| **`GFX-019`** | P1 / WARNING | Re-encode all `36` `-orm.ktx2` PBR maps from lossy `ETC1S` to lossless-channel `UASTC` | **Primary Owner** (`dev/bake-ktx2-atlases.mjs`, `public/ktx2/*-orm.ktx2`, `dev/validate-assets.mjs`): fix `encodingProfileFor` and re-encode every `-orm.ktx2` to `UASTC` + Zstd (`ktx2OrmEtc1sCount === 0`) | **Wave 1 (COMPLETED IN THIS BRANCH)** |
| **`GFX-020`** | P1 / WARNING | Extend KTX2 transcoding to remaining `113` WebPs (`/gp01/tex`, VFX flipbooks, foliage, skies, biome) | **Primary Owner** (`dev/bake-ktx2-atlases.mjs`, `public/ktx2/`, `src/atlas-pbr.js`): encode all `113` uncovered WebPs (`251/251` total KTX2 parity!) and wire `resolveAtlasKtx2Url` in `src/atlas-pbr.js` for `/gp01/tex/` and `src/textures/` (`ktx2-loader.js` / `vfx.js` / `gp01-assets.js` Wave 2 integration hooks documented) | **Wave 1 (KTX2 assets + `atlas-pbr.js` COMPLETED; Wave 2 `vfx.js`/`sky-backdrop.js` hook)** |
| **`GFX-021`** | P2 / WARNING | Author seamless 360deg equirectangular skies and replace polyhedral cloud spheres | **Co-Owner** (`src/textures/skies/`, `dev/atlas_blender/bake_skies_hdr.py`): validate horizontal wrap seam continuity (`delta < 4.0/255`) across all 20 sky textures in `dev/validate-assets.mjs` | **Wave 1** (seam validation + KTX2 sky bakes) + **Wave 3** (`mission-sky.js` 360deg dome) |
| **`GFX-038`** | P2 / INFO | Generate `TEXCOORD_1` lightmap UVs and two-tier LOD meshes for landmarks and architecture | **Primary Owner** (`dev/validate-assets.mjs`, `src/atlas-pbr.js`, `dev/atlas_blender/common.py`): add `uv1` (`TEXCOORD_1`) audit & optional `aoUvChannel`/`lightmap` binding in `src/atlas-pbr.js`; schedule `Smart UV Project` `TEXCOORD_1` + LOD1 export in Wave 3 landmark re-bake | **Wave 1** (validator + `atlas-pbr.js` UV2 readiness) + **Wave 3** (GLB `TEXCOORD_1` bake) |
| **`GFX-039`** | P1 / WARNING | Integrate `orion-media-kit` + KTX2 UASTC/ETC1S pipeline & deterministic validation | **Primary Owner** (`dev/validate-assets.mjs`, `dev/bake-ktx2-atlases.mjs`): ship reproducible `dev/validate-assets.mjs` + upgraded multi-root `dev/bake-ktx2-atlases.mjs` enforcing UASTC/sRGB/quantization/tangent/provenance gates | **Wave 1 (COMPLETED IN THIS BRANCH)** |
| **`GFX-040`** | P2 / INFO | Add automated binary KTX2/GLB and HDR probe CI test gate | **Primary Owner** (`dev/validate-assets.mjs`, `tests/asset-pipeline-validation.test.mjs`): fast (<1.5s) pure-Node binary inspector failing `npm test` on any `ETC1S` ORM map, missing KTX2 peer, bad sRGB/linear DFD transfer function, unquantized GLB, invalid HDR, or unlicensed asset | **Wave 1 (COMPLETED IN THIS BRANCH)** |
| **`PERF-001`** | P0 / CRITICAL | Eliminate synchronous shader compilation and reduce shader permutations | **Supporting** (`src/airframe-finishes.js`, `src/boss-finishes.js`, `src/batched-finish.js`): deterministic `customProgramCacheKey` chaining and idempotent `onBeforeCompile` guards | **Wave 1** (finish shader cache keys) + **Wave 1/2** (`perf-arch` / `graphics-dir`) |
| **`PERF-002`** | P0 / CRITICAL | Break cross-stage material/texture retention leak (`+117` live textures) | **Co-Owner** (`src/atlas-pbr.js`, `src/dynamic-models.js`): add `flushAtlasPbrCache()`, automatic idle flush on `registerAtlasRenderer(null)`, and leak-free refcount + late-load disposal tests | **Wave 1 (COMPLETED IN `atlas-pbr.js`)** |
| **`PERF-006`** | P1 / HIGH | Convert `51` `gp01/tex` WebPs and `59+` `src/textures` WebPs to mipmapped KTX2 (`UASTC` + Zstd) | **Primary Owner** (`public/ktx2/`, `dev/bake-ktx2-atlases.mjs`, `src/atlas-pbr.js`): bake all `113` missing `.ktx2` files (`251/251` coverage) and resolve `/gp01/tex/*` + `BIOME_TILE_URLS` directly to `/ktx2/*.ktx2` in `src/atlas-pbr.js` (cutting `88 MiB` GP01 + `25 MiB` biome RGBA8 VRAM immediately; `vfx.js` / `sky-backdrop.js` ready to consume `/ktx2/vfx-*.ktx2` and `/ktx2/<sky>.ktx2` in Wave 2) | **Wave 1 (COMPLETED IN THIS BRANCH)** |
| **`PERF-007`** | P1 / HIGH | Remove `toNonIndexed()` vertex bloat and support `EXT_meshopt_compression` on `70` GLBs | **Co-Owner** (`src/dynamic-models.js`, `dev/validate-assets.mjs`): wire built-in `MeshoptDecoder` into `dynamic-models.js` default `GLTFLoader` and preserve indexed buffers in `freezeGroup` when merging indexed primitives (`gp01-assets.js` Wave 2 handoff documented) | **Wave 1** (`dynamic-models.js` Meshopt + indexed merge) + **Wave 2** (`gp01-assets.js` + `gltfpack -cc` pass) |
| **`PERF-009`** | P1 / HIGH | Audit secondary texture/render cache disposal across retries and stage sweeps | **Supporting** (`src/atlas-pbr.js`): expose `getAtlasPbrCacheStats()` (`activeEntries`, `idleEntries`, `inFlightEntries`, `estimatedBytes`) so soak harnesses distinguish live binds from leaks | **Wave 1 (COMPLETED IN `atlas-pbr.js`)** |
| **`PERF-017`** | P2 / MEDIUM | De-duplicate `138` `atlas/tex` WebPs (`2.51 MiB`) and enforce `asset-manifest` CI check | **Co-Owner** (`dev/validate-assets.mjs`): ship deterministic `--json` / `--strict` asset validation gate now; keep WebP files on disk in Wave 1 while `tests/atlas-blender-assets.test.mjs` and fallback paths still read them, ready for Vite build-time exclusion flag in Wave 2/4 | **Wave 1** (CI asset gate) + **Wave 4** (optional build-time WebP strip) |
| **`PERF-020`** | P2 / MEDIUM | Replace eager `refs===0` eviction in `atlas-pbr.js` with bounded LRU texture cache | **Primary Owner** (`src/atlas-pbr.js`): implement bounded LRU (`configureAtlasPbrCache({ maxIdleEntries, maxIdleBytes })`, `flushAtlasPbrCache()`) defaulting `maxIdleEntries = 0` until `PERF-002`/`PERF-009` leak sweeps land, then configurable to `48` entries / `96 MiB` with deterministic eviction and context-loss flush | **Wave 1 (COMPLETED IN `atlas-pbr.js`)** |
| **`PERF-024`** | P3 / LOW | Consolidate `onBeforeCompile` shader hooks cleanly | **Supporting** (`src/airframe-finishes.js`, `src/boss-finishes.js`, `src/batched-finish.js`): preserve upstream `customProgramCacheKey` and `onBeforeCompile` hooks cleanly across all 3 owned finish modules | **Wave 1 (COMPLETED IN OWNED FINISH MODULES)** |

---

## 4. Wave 1 Execution Slices (Strict RED -> GREEN TDD)

1. **Slice 1 (`GFX-039`, `GFX-040`, `PERF-017`, Provenance Gate)**:
   - Write failing tests (`tests/asset-pipeline-validation.test.mjs`) for `dev/validate-assets.mjs` inspecting GLB headers/attributes (`KHR_mesh_quantization`, `TANGENT`, `TEXCOORD_0`, `TEXCOORD_1` readiness, triangle caps, `extras.atlasPbr`), KTX2 binary headers + DFD (`vkFormat`, `dfdColorModel` `UASTC=166` vs `ETC1S=163`, `dfdTransferFunction` `SRGB=2` vs `LINEAR=1`, mip levels, Zstd supercompression), WebP-to-KTX2 `1:1` parity (`251/251`), RGBE `.hdr` validity, VRAM budgets, Unicode long-dash ban, and `100%` SPDX license provenance.
   - Implement `dev/validate-assets.mjs` to satisfy parser/validator unit tests and surface exact baseline violations (`36` `ETC1S` `-orm.ktx2` files, `113` missing `.ktx2` files, and missing `public/licenses/ASSET-PROVENANCE.md`).
2. **Slice 2 (`GFX-019`, `GFX-020`, `PERF-006` -- Multi-Root UASTC/ETC1S KTX2 Pipeline + Full Re-Bake)**:
   - Upgrade `dev/bake-ktx2-atlases.mjs` (test-first) to scan `public/atlas/tex/`, `public/gp01/tex/`, and `src/textures/**`, enforcing:
     - `UASTC` + Zstd (`isUASTC: true, needSupercompression: true`) + Linear transfer (`dfdTransferFunction = 1`) on **all** `-normal`, `-orm`, `vfx-*-pos`, and `vfx-*-neg` maps (`0` `ETC1S` ORM maps!).
     - `UASTC` + Zstd + sRGB transfer (`dfdTransferFunction = 2`) on RGBA / 6-way color sheets (`vfx-*-col`, `foliage-albedo`) to preserve sharp alpha cutouts and smooth gradient fireballs without palette quantization.
     - High-quality `ETC1S` (`qualityLevel: 192`) + sRGB transfer on opaque diffuse/emissive/sky maps.
     - Explicit `isYFlip: false` for glTF sidecars (`public/atlas/tex`, `public/gp01/tex`) and `isYFlip: true` for standard WebGL UV textures (`src/textures/**`) so `CompressedTexture` UV rows match `THREE.Texture` `flipY = true` behavior identically.
   - Run `dev/bake-ktx2-atlases.mjs` using `/tmp/ktx2-tools` (`ktx2-encoder@0.6.0`), bringing `public/ktx2/` to **`251/251` valid KTX2 textures** with **`0` `ETC1S` ORM maps**.
3. **Slice 3 (`GFX-020`, `PERF-002`, `PERF-006`, `PERF-009`, `PERF-020`, `GFX-038` -- `src/atlas-pbr.js` Upgrade)**:
   - Write failing unit tests (`tests/tech-art-wave1.test.mjs`) for `resolveAtlasKtx2Url(url)` (mapping `/atlas/tex/*`, `/gp01/tex/*`, `src/textures/**`, and Vite-fingerprinted `/assets/<stem>-<hash>.webp` to `/ktx2/<stem>.ktx2`), bounded LRU retention + eviction (`configureAtlasPbrCache`, `flushAtlasPbrCache`, `getAtlasPbrCacheStats`), automatic idle cache flush on `registerAtlasRenderer(null)`, and optional `uv1` (`TEXCOORD_1`) lightmap/AO binding.
   - Implement in `src/atlas-pbr.js` and verify `GREEN`.
4. **Slice 4 (`GFX-008`, `PERF-007`, `PERF-024` -- Finishes & Dynamic Models Hardening)**:
   - Write failing unit tests for:
     - `src/airframe-finishes.js`: hook chaining (`customProgramCacheKey` + `onBeforeCompile`), idempotency, `MeshPhysicalMaterial` aviation clearcoat calibration (`clearcoat: 0.78, clearcoatRoughness: 0.14`), interior cockpit hardware preservation (`MFD_Bezel`, `Seat_Frame`, `Pilot_*`), and exported `classifyAirframeMaterialSlot` / `finishAirframeHardware` helpers for Wave 2 `gp01-assets.js` integration.
     - `src/boss-finishes.js`: `Identity stripe` boss armor finish + Fresnel rim attachment and idempotent `finishArmor` compilation.
     - `src/batched-finish.js`: hook chaining, idempotency, and `[0, 1]` byte clamping in `setPartFinish`.
     - `src/dynamic-models.js`: `MeshoptDecoder` registration on default `GLTFLoader` (`EXT_meshopt_compression` readiness) and preserving index buffers in `freezeGroup` when merging indexed static primitives.
   - Implement across owned modules and verify `GREEN`.
5. **Slice 5 (`100% SPDX / CC0 / 1st-Party License Provenance` + Strict Gate Green)**:
   - Author `public/licenses/ASSET-PROVENANCE.md` + `public/licenses/OFL-1.1.txt` + `public/licenses/CC0-1.0.txt` (leaving `public/licenses/AUDIO-PROVENANCE.md` untouched for `audio-dir`) documenting SPDX identifiers, generators, and SHA-256 coverage across every 3D, texture, HDR, WASM transcoder, and `.woff2` font asset.
   - Run `node dev/validate-assets.mjs --strict`, `npm test`, and `npm run build`, confirming `0` violations and `0` Unicode long dashes.

---

## 5. Wave 1 Verified Before-vs-After Results

| Metric / Invariant | Baseline (`4d15f59`) | Wave 1 (`codex/nc-studio-tech-art`) | Delta / Outcome |
| :--- | :--- | :--- | :--- |
| **`dev/validate-assets.mjs --strict` Violations** | `150` (`36` ORM + `113` missing KTX2 + `1` provenance) | **`0`** (`ok=true`) | `-150` violations (fail-closed CI gate active) |
| **`-orm.ktx2` Files Using Lossy `ETC1S` (`GFX-019`)** | `36 / 36` (`100%` broken) | **`0 / 61`** (`100%` lossless-block `UASTC` + Zstd + linear DFD) | Zero cross-channel AO/Roughness/Metalness bleed |
| **WebP Textures With Valid KTX2 Companion (`GFX-020`, `PERF-006`)** | `138 / 251` (`113` uncovered = `45.0%`) | **`251 / 251` (`100.0%` coverage)** | `+113` KTX2 companions (`137` `UASTC`, `114` `ETC1S`) |
| **Full-Library GPU Texture Footprint** | `532,889,295 B` (`508.20 MiB` uncompressed RGBA8+mips) | **`133,222,324 B` (`127.05 MiB` BC7 KTX2+mips)** | **`-381.15 MiB` (`-75.0%` GPU VRAM across library; `<= 180 MiB` budget met)** |
| **`atlas-pbr.js` KTX2 Coverage** | `/atlas/tex/*` only | `/atlas/tex/*` + `/gp01/tex/*` (`51` maps) + `src/textures/**` (`62` maps incl. Vite `/assets/<stem>-<hash>.webp`) | Unlocks immediate 4:1 BC7 VRAM savings on GP01 sidecars and biome tiles |
| **`atlas-pbr.js` Cache Lifecycle (`PERF-002`, `PERF-009`, `PERF-020`)** | Eager `refs===0` delete only; no flush or telemetry | Configurable bounded LRU (`configureAtlasPbrCache`), `flushAtlasPbrCache()`, `getAtlasPbrCacheStats()`, auto-flush on `registerAtlasRenderer(null)` | Ready for `PERF-002` leak sweep (`maxIdleEntries=0` default) and `PERF-020` warm Retry LRU (`48` entries / `96 MiB`) |
| **Hero & Boss Material Finishes (`GFX-008`, `PERF-024`)** | `airframe-finishes` & `batched-finish` clobber prior hooks; `boss-finishes` misses `'Identity stripe'`; cockpit bezels painted | Hook-chaining + idempotent guards on all 3 finish modules; `clearcoat=0.78 / 0.14` on `MeshPhysicalMaterial`; `Identity stripe` boss rim; cockpit interior hardware preserved | Studio PBR specular separation without extra draw calls or samplers |
| **Meshopt & Indexed Batching (`PERF-007`, `GFX-002`)** | `dynamic-models.js` lacks `MeshoptDecoder`; `freezeGroup` forces `toNonIndexed()` | Shared `GLTFLoader` pre-wired with `MeshoptDecoder`; `freezeGroup` preserves index buffers on indexed primitives | Ready for `EXT_meshopt_compression` GLBs and compact indexed VBOs |
| **License Provenance (`public/licenses/`)** | Audio, Open Sans, Three.js, Apache-2.0 only | Added `ASSET-PROVENANCE.md` + `CC0-1.0.txt` covering all `7` asset surfaces (`100%` SPDX documented) | `100%` verified `$0` commercial/open redistribution provenance |

---

## 6. Wave 2 & Wave 3 Hero and Environment 3D Asset Production Plan

### 6.1 Cross-Discipline Integration Hooks Ready for Wave 2 Merge
1. **`src/ktx2-loader.js` / `src/vfx.js` / `src/sky-backdrop.js` / `src/foliage-cards.js` / `src/facade-surfaces.js` (`graphics-dir` & `integration-arch`)**:
   - All `113` previously missing `.ktx2` files are now built and shipped in `public/ktx2/*.ktx2` (`vfx-smoke/explosion/downwash/flare-col/pos/neg.ktx2`, `foliage-albedo/normal/orm.ktx2`, `interiors-grid.ktx2`, `building-facades.ktx2`, `harbor/canal/.../volcano(-low).ktx2`, `airframe-normal/orm.ktx2`, `boss-armor-normal/orm.ktx2`, `cockpit-mfd.ktx2`), and `resolveAtlasKtx2Url(webpUrl)` is exported from `src/atlas-pbr.js`.
   - In Wave 2, `ktx2UrlFromWebpUrl` (or direct `loadAtlasTextureWithKtx2Fallback({ ktx2Url: resolveAtlasKtx2Url(url), webpUrl: url, renderer })` in `vfx.js`, `foliage-cards.js`, `facade-surfaces.js`, `sky-backdrop.js`, and `gp01-assets.js`) can consume these pre-baked KTX2s with zero additional offline encoding needed!
2. **`src/gp01-assets.js` (`GFX-008` + `PERF-007` Wave 2 Wiring)**:
   - Import `classifyAirframeMaterialSlot`, `finishAirframeHardware` from `./airframe-finishes.js` and `getSharedMeshoptGltfLoader` from `./dynamic-models.js`:
     - Bucket `optimizeGp01Template` sub-meshes by `classifyAirframeMaterialSlot(c.material)` (`paint`, `metal`, `cockpitHardware`, `glass`, `avionics`) and preserve index buffers instead of `toNonIndexed()`, retaining 3-4 crisp semantic PBR slots per hero aircraft (`+2-3` draw calls total, `~0.02 ms`).
     - Invoke `finishAirframeHardware(n)` on `'metal'` and `'cockpitHardware'` slots inside `GP01Assets.create()`.
3. **`src/view.js` (`PERF-002` / `PERF-020` Wave 2 Wiring)**:
   - Once `PERF-002` / `PERF-009` transition leak sweeps pass with `maxIdleEntries = 0`, call `configureAtlasPbrCache({ maxIdleEntries: 48, maxIdleBytes: 96 * 1024 * 1024 })` on `FlightView` boot and `flushAtlasPbrCache()` inside `prepareGraphicsRecovery()` / `dispose()`.

### 6.2 Wave 2 & Wave 3 Blender `5.2.2 LTS` (`atlas-01` RTX 3090) Completed Production Receipt
All remote `atlas-01` Cycles OptiX runs executed through `python3 dev/atlas_blender/run_atlas.py` (`flock` + GPU quiet probes), followed locally by `extract_sidecar_pbr.py` -> `quantize_glb.py` -> `node dev/bake-ktx2-atlases.mjs` -> `node dev/validate-assets.mjs --strict --require-arch-uv2`:

| Metric / Gate | Baseline (`4d15f59`) | Wave 1 (`d86f832`) | Wave 2 + Wave 3 (`codex/nc-studio-tech-art`) |
| :--- | :--- | :--- | :--- |
| **Total Validated GLBs (`KHR_mesh_quantization` + `TANGENT`)** | `70` (`136,254` tris) | `70` (`136,254` tris) | **`85` (`197,309` tris; `100%` indexed & quantized)** |
| **GLBs Carrying `TEXCOORD_1` (`uv1`) Lightmap UVs (`GFX-038`)** | `0 / 70` | `0 / 70` | **`47 / 85` (`100%` of landmarks `LOD0+LOD1`, rooftops, towers, props, enemies, survivor)** |
| **WebP -> KTX2 `1:1` Companion Parity (`GFX-019`, `GFX-020`, `PERF-006`)** | `138 / 251` (`36` broken `ETC1S` ORMs) | `251 / 251` (`0` `ETC1S` ORMs) | **`271 / 271` (`147` `UASTC` + Zstd, `124` `ETC1S`, `0` `ETC1S` ORMs)** |
| **Full-Library BC7 KTX2 GPU VRAM (`<= 180 MiB` cap)** | `508.20 MiB` (RGBA8+mips) | `127.05 MiB` (BC7+mips) | **`129.06 MiB` (`50.94 MiB` below budget cap)** |
| **Hero GP01 Runtime (`src/gp01-assets.js`, `GFX-008`, `PERF-007`)** | `toNonIndexed()` single-paint merge; raw WebP maps | Finish helpers ready | **Multi-slot `paint`/`metal`/`cockpitHardware`/`glass`/`avionics` PBR + `100%` indexed VBOs + `MeshoptDecoder` + KTX2 streaming + `airframe-upgrades-visual.js` (`GAME-24`)** |
| **Adversaries & Modular Towers (`GFX-018`, `GFX-005`, `GFX-013`)** | UFO saucers, cyan crystals, untextured cylinders | UASTC KTX2 ready | **7 grounded military-SAR enemy GLBs + ducted rotorcraft/Erieye AWACS/relay mast + 4 modular biome tower GLBs (`prop-bastion-tower`, `prop-lookout-tower`, `prop-cooling-tower`, `prop-fuel-manifold`) + UV2 rooftop kitbash** |
| **Hero Landmarks, Metric Props & Sling Pod (`GFX-011`, `GFX-010`, `GFX-015`, `GFX-021`, `GAME-02`)** | `1,258`-tri `6-8m` landmarks; `3.0m` cars; `1.68m` survivor; `azimuthRepeat=2` canal | Validator & provenance ready | **10 sculpted `5.1k-6.4k`-tri `LOD0` + `<=42%` `LOD1` landmarks (`24-38m` via `src/landmark-metrics.js`), `4.54m/5.80m/9.48m` 1:1 vehicles, `1.80m` survivor, `24.0m` `fleet-cutter` metric scale, `prop-sling-pod.glb` + `src/sling-pod-visual.js`, coastal `'palm'` cards, `azimuthRepeat=1` 360-deg skies** |
| **`validate-assets.mjs --strict --require-arch-uv2`** | `150` violations | `0` violations | **`ok=true, violations=0`** |
