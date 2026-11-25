# 11. Visual Regression and Automated Acceptance Framework

**Baseline Commit:** `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`)  
**Verification Surfaces:** Three.js `r180.0`, Playwright Headless Chrome + WebGL2, Khronos KTX2 / glTF Binary Validators

---

## 1. Purpose

Night Chopper regression suites currently verify game logic (`tests/*.test.mjs`, `604/604` passing) and coarse presence checks, yet allowed glaring visual regressions to ship (`10.42m` shoreline water Z-clipping, `toNonIndexed()` faceted terrain, `applyAlbedo: false` biome map stripping, `0.74` opaque rotors obscuring the blur disc, ETC1S compression on 36 ORM textures, and the landscape depth-attachment feedback loop under `?highEffects=1`).

This framework defines **deterministic visual, geometric, shader, and performance acceptance gates** so every future `GFX-` change proves visual improvement before merge.

---

## 2. Deterministic Camera & State Presets

Every PR touching rendering, shaders, assets, or HUD runs through `audit-harness.html` (`window.__ncAudit.configureScene(...)`) capturing standardized views at `1280x720` (`dpr=1`) desktop and `390x844` / `844x390` (`dpr=2`) touch viewports:

| Preset ID | Mission / Target | Camera Position / Framing | What It Guards Against |
| :--- | :--- | :--- | :--- |
| **`CAM-WATER-01`** | Stage 01 Harbor + Stage 07 Rain | Low grazing angle (`elevation 11m`) across quay edge and flooded tarmac | Water-vs-terrain Z-clipping checkerboards (`GFX-001`), shoreline foam discontinuity |
| **`CAM-CANAL-02`** | Stage 02 Canal District | Mid-altitude (`24m`) spanning central canal & truss bridge | Planar reflection aliasing/seams (`GFX-003`), repeating circle ripple tiling artifacts |
| **`CAM-RELIEF-04`** | Stage 04 Ember Ridge | Open valley overlooking canyon walls & cliff skyline (`camera clear of boulders`) | `9-sided` flat polygon silhouettes (`GFX-002`), disabled albedo flatness (`GFX-014`) |
| **`CAM-SNOW-05/09`** | Stage 05 Frostline + Stage 09 Polar | Valley + fjord + distant peaks (`fog` + `AgX` stress test) | Dynamic range whiteout (`GFX-022`), 8-sided iceberg prisms (`GFX-002`) |
| **`CAM-CITADEL-06`** | Stage 06 Dawn Citadel | Plaza + keep wall closeup (`35deg` down-angle) | Raw `CylinderGeometry` towers (`GFX-005`), floating legacy window squares (`GFX-012`), scale collisions |
| **`CAM-VFX-10`** | Stage 10 Stormbreak Caldera | Active boss + caldera magma + explosion plumes | Pre-composer double tone-mapping (`GFX-006`), bloom blow-out, crater faceting |
| **`CAM-HERO-HELI`** | `helicopter-niko.glb` + active rotors & shield | Close orbit (`[+8.5, +3.2, +9.2]` relative to player) | Merged matte plastic PBR (`GFX-008`), frozen `0.74`-alpha blade sticks (`GFX-023`), milky shield globe (`GFX-024`) |
| **`CAM-HUD-DESK/MOB`** | Live gameplay HUD (`Stage 01`, `Stage 07`, NVG Visor) | Unobstructed full viewport (`1280x720`, `390x844`, `844x390`) + Settings modal | Depth feedback horizontal striping (`GFX-036`), HUD footprint bloat (`>18%` desktop / `>28%` mobile), modal footer clipping (`GFX-033`) |

---

## 3. Quantitative Acceptance Thresholds

### 3.1 Image & Radiometric Gates (Per Frame Capture)

| Metric | Current Failing Baseline Range | Target Studio Threshold | Enforcement Check |
| :--- | :--- | :--- | :--- |
| **Dynamic Range (`P95 / P05` Luminance)** | Compressed snow/fog (`< 6x`) or clipped fire peaks | **`>= 9.0x`** across all biomes; **`>= 11.0x`** dusk/night levels | Computed on Rec.709 luminance in `capture_runner.py` |
| **Highlight Clipping (`L > 0.96`)** | Broad washed speculars / bloom halos on double-tonemapped emissives | **`<= 2.5%`** pixels (snow/glacier **`<= 4.5%`**) | Computed via numpy luminance mask |
| **Crushed Shadow Loss (`L < 0.03`)** | Night horizon crush or fogged flats | **`<= 18.0%`** desktop vista pixels | Computed via numpy luminance mask |
| **Water Z-Clipping Checkerboard Metric** | Sawtooth alternating wet/dry triangles in `Stage 01`, `03`, `05`, `07`, `09` | **Zero alternating triangle discontinuities** along shoreline/flood zones; minimum vertical seabed/flood clearance **`>= 0.55m`** below max wave trough | Automated geometry invariant (`seaY - maxTrough >= floodTop + 0.50m`) + SSIM ROI mask |
| **Landscape Post-Pass Artifact Check** | Horizontal sinusoidal brightness banding under `?highEffects=1` (`GFX-036`) | **Zero high-frequency horizontal row-FFT spikes**; `gl.getError() === 0` (`NO_ERROR`) | FFT row-variance detector on captured canvas + WebGL error assertion |
| **HUD Playfield Occlusion Area** | Stacked `#rescue-strip` + `.flight-shortcuts` + weapon blocks + mobile overlays | **Desktop `<= 16%`** viewport area; **Mobile `<= 28%`** after tutorial fade | DOM `getBoundingClientRect()` union area telemetry |

### 3.2 Geometry, Scale & Asset Pipeline CI Gates

1. **Zero `toNonIndexed()` on Organic / Horizon / Architectural Curved Meshes**: AST/module unit test fails if `horizon-perimeter.js` or smooth rock/ice builders drop shared vertex indices without intentional crease-split angles (`> 35deg`).
2. **Metric Proportions Invariant (`1 WU = 1.0 m`)**: Automated bounding-box test in Node validates `shipLen >= 2.2 * heliLen`, `buildingHeight >= 1.5 * heliLen`, `survivorHeight in [1.65, 1.95]` (`sizeDeckCrew` clamped `<= 1.05x`), and `landmarkHeight >= 18.0m` (where applicable).
3. **KTX2 Codec Integrity Gate**: Static binary check inspects every `-orm.ktx2` header offset `0x10..0x24` (`supercompressionScheme` / `vkFormat`) and **fails CI if ANY ORM map uses ETC1S** (`must be UASTC`). Also asserts every texture `> 128px` referenced by runtime bundles resolves to a `.ktx2` companion.
4. **glTF Validation & Optional Lightmap (`TEXCOORD_1`) Budget Gate**: Runs `gltf_validator` across `public/**/*.glb` and enforces zero validation errors, `drawCalls <= 160` per vista, and target triangle budgets (`hero <= 25k`, `props <= 3.5k`).
5. **House Style Cleanliness Gate**: Rejects `U+2013`, `U+2014`, `U+2015` across `src/` public UI strings (`AIRCRAFT`, HUD callouts, toast alerts, briefing/settings text) matching estate rules.

---

## 4. Runtime Performance Validation Protocol

Because Linux WSL2 Chrome executes on SwiftShader/llvmpipe (`0.5 - 4 FPS` under full post-processing), visual acceptance and frame-timing acceptance MUST stay separated:

1. **Deterministic Visual & Functional CI (Linux Headless Chrome)**: Verifies WebGL2 shader compilation (`0` console errors, `gl.getError() === 0`), pixel parity / SSIM (`>= 0.96` vs blessed golden PNGs, or intentional delta verification on upgrade PRs), DOM layout rects, and static KTX2/GLB integrity on every PR.
2. **Real-GPU Frame-Time Benchmark (Native Windows Chrome on RTX 5060 Ti + Mid-Tier Throttle)**: Captures 120-second automated sortie sweeps via `dev/nc12-flight-capture.py` / FPS telemetry logging **`P50`, `P95`, and `P99` frame times**:
   - **Desktop High (`RTX 5060 Ti`, `1080p`, MSAA 4x + Full Post)**: `P50 <= 6.5 ms` (`>= 150 FPS`), **`P99 <= 11.1 ms` (`>= 90 FPS`)**, **Zero shader-hitch spikes `> 22 ms`**.
   - **Mid/Laptop Integrated GPU (`Medium`, `720p/1080p`, SMAA)**: `P95 <= 16.6 ms` (`>= 60 FPS`).
   - **Browser VRAM Peak (`renderer.info.memory` + decoded textures)**: **`<= 180 MiB`** total GPU texture + geometry resident memory (down from current `~508 MiB` uncompressed RGBA8 ceiling).
