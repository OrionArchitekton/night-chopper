# 05. Annotated Screenshot Evidence & Visual Study Catalog

**Baseline Reference:** `OrionArchitekton/night-chopper` `main` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`)  
**Capture Environment:** Headless Google Chrome `156.0.8078.47` (WebGL2 ANGLE SwiftShader Vulkan `1.3.0`) running Vite dev server over unmodified `src/**` & `public/**` (`telemetry/live-render-metrics.json`)

> [!IMPORTANT]
> This catalog strictly separates **live unmodified game captures** (`evidence/raw/` and `evidence/annotated/`) from **isolated real-time WebGL2 target prototype renders** (`evidence/studies/` right-hand frames built in `harness/study-harness.js`). Study prototypes prove achievable real-time Three.js `r180` rendering quality on the same hardware; they are NOT screenshots of the unpatched game.

---

## 1. Annotated Diagnostic Plates (`evidence/annotated/`)

All 13 plates render full `1280x720` captures alongside `2x-3x` zoomed defect crops, Rec.709 luminance histograms, live draw/triangle telemetry, and linked `GFX-` backlog IDs:

| Plate | Focus & Source Capture | Linked Defect Callouts | Verified Metric Highlights |
| :--- | :--- | :--- | :--- |
| [diag-01](./evidence/annotated/diag-01-harbor-water-clipping.png) | **Stage 01 Harbor Lights** (`stage-01-clean-vista.png`) | `[1] GFX-001` water clipping/tear, `[2] GFX-010` vessel/chopper scale inversion, `[3] GFX-018` UFO/legacy collision | `525` draws, `531,820` tris, `HDR: None`, `DR 3.9x` |
| [diag-02](./evidence/annotated/diag-02-canal-backdrop-and-reflections.png) | **Stage 02 Neon Crossing** (`stage-02-clean-vista.png`) | `[1] GFX-003` polka-dot circular ripple grid, `[2] GFX-001` planar reflector seam, `[3] GFX-018` UFO + rough boulders | `365` draws, `557,932` tris, `Refl: True`, `DR 5.5x` |
| [diag-03](./evidence/annotated/diag-03-islands-foliage-and-shoreline.png) | **Stage 03 Afterlight** (`stage-03-low-hover-closeup.png`) | `[1] GFX-001` shoreline checkerboard waves, `[2] GFX-015` polyhedral vs card trees, `[3] GFX-027` weak downwash contact | `493` vista draws, `DR 2.8x` |
| [diag-04](./evidence/annotated/diag-04-canyon-faceted-buttes.png) | **Stage 04 Ember Ridge** (`stage-04-clean-vista.png`) | `[1] GFX-017` vertical canyon UV stretching, `[2] GFX-002` boxy trench pit, `[3] GFX-022` faceted horizon & `2.42x` DR compression | `231` draws, `220,329` tris, `meanLum 0.474`, `DR 2.42x` |
| [diag-05](./evidence/annotated/diag-05-snow-haze-and-contrast.png) | **Stage 05 Frostline** (`stage-05-clean-vista.png`) | `[1] GFX-022` snow whiteout compression (`DR 1.92x`), `[2] GFX-016` repeating frosted foliage, `[3] GFX-002` blocky snow slabs | `433` draws, `522,164` tris, `meanLum 0.536`, **`DR 1.92x`** |
| [diag-06](./evidence/annotated/diag-06-citadel-primitive-cylinders.png) | **Stage 06 Dawn Citadel** (`stage-06-clean-vista.png`) | `[1] GFX-005` untextured `CylinderGeometry` fortress towers, `[2] GFX-011` `8.8m` monument scale, `[3] GFX-012` raw window boxes | `510` draws, `452,854` tris, `DR 2.47x` |
| [diag-07](./evidence/annotated/diag-07-rain-flood-checkerboard.png) | **Stage 07 Rainfall Basin** (`stage-07-clean-vista.png`) | `[1] GFX-001` severe flood-box Z-fighting & checkerboard, `[2] GFX-028` polka-dot rain floor, `[3] GFX-013` repeating block tiles | `473` draws, `488,650` tris, `fog 0.0083`, `DR 3.28x` |
| [diag-08](./evidence/annotated/diag-08-wildfire-smoke-and-embers.png) | **Stage 08 Wildfire Reach** (`stage-08-boss-and-vfx.png`) | `[1] GFX-006` pre-composer bloom/tone clip, `[2] GFX-029` smoke intersection seams, `[3] GFX-005` bare tower/fuel blocks | `379` vista draws, `252,865` tris, `DR 2.52x` |
| [diag-09](./evidence/annotated/diag-09-glacier-facets-and-probe.png) | **Stage 09 Polar Crown** (`stage-09-clean-vista.png`) | `[1] GFX-002` `8`-sided faceted icebergs + Voronoi web ice, `[2] GFX-007` skipped HDR IBL probe, `[3] GFX-022` cyan compression | `394` draws, `436,043` tris, **`meanLum 0.644`**, **`clip 2.87%`** |
| [diag-10](./evidence/annotated/diag-10-volcano-and-boss-vfx.png) | **Stage 10 Stormbreak Caldera** (`stage-10-clean-vista.png`) | `[1] GFX-029` flat cardboard orange magma triangles, `[2] GFX-002` smooth rim & octagon floor, `[3] GFX-025` hard telegraph wires | `127` draws, `186,373` tris, `DR 3.25x` |
| [diag-11](./evidence/annotated/diag-11-hero-aircraft-rotors-shield.png) | **Hero Airframe** (`asset-heli-shield-and-rotors.png`) | `[1] GFX-024` milky `4.55m` shield globe, `[2] GFX-023` opaque `0.74` rotor cross, `[3] GFX-008` merged matte fuselage finish | `182` draws, `339,882` tris |
| [diag-12](./evidence/annotated/diag-12-hud-desktop-overlay-audit.png) | **Desktop Gameplay HUD** (`stage-01-gameplay-hud.png`) | `[1] GFX-030` 18-badge `#rescue-strip`, `[2] GFX-031` intrusive bottom `.flight-shortcuts` + `READY` blocks, `[3] GFX-032` chunky pills | **`38.25%` visible leaf HUD bar coverage** (`352,533 px^2 / 921,600 px^2`) |
| [diag-13](./evidence/annotated/diag-13-ui-modals-and-webgl-feedback-bug.png) | **Depth Loop & Em-Dash Bug** (`bug-high-effects-landscape-artifact.png`) | `[1] GFX-036` horizontal bands + smear under `?highEffects=1`, `[2] GFX-035` literal `U+2014` in live toast, `[3] GFX-031`/`GFX-033` Settings clip | Reproducible at `1280x720` & `844x390` under SwiftShader |

---

## 2. Isolated Real-Time WebGL2 Visual Studies (`evidence/studies/`)

Generated deterministically via `docs/graphics-audit-20261125/harness/render-visual-studies.mjs` in Three.js `r180.0` (`AgXToneMapping`, `OutputPass`, real Cycles `/atlas` & `/gp01` PBR textures):

1. **[Study 01: Water Clearance, Maritime Scale & Quay Shoreline](./evidence/studies/study-01-water-and-coastline-ab.png)** (`29` draws, `106,624` tris)
   - *Left:* Live `4d15f59` Stage 01 Harbor capture (`10.42m` shoreline water clipping, diagonal reflection tear, `7.90m` toy vessel).
   - *Right (Prototype Study):* Subdivided `220x220` Gerstner + Schlick-Fresnel water at `y=-0.65m`, beveled Cycles concrete quay (`biome-concrete-*`) with `+0.95m` sea clearance (zero Z-clipping), organic perimeter shoreline foam, `2.4x`-scaled `prop-harbor-tug.glb` (`~20m` naval proportion vs `NC-07`), and Cycles interior storefront warehouse.
2. **[Study 02: Indexed Canyon Strata, Albedo Binding & Atmospheric Contrast](./evidence/studies/study-02-canyon-glacier-lighting-relief-ab.png)** (`3` draws, `82,208` tris)
   - *Left:* Live `4d15f59` Stage 04 Canyon capture (foreground cliff monolith occlusion, vertically stretched trench UVs, flat `2.42x` dynamic range).
   - *Right (Prototype Study):* Smoothly indexed `160x160` stratified sandstone canyon geometry binding Night Chopper's real Cycles `biome-sandstone-{albedo,normal,orm}.webp` (`applyAlbedo: true` proof!), vertex crevice AO darkening, `0.44` hemisphere vs `3.4` low-angle golden sun key-to-fill contrast, and continuous winding canyon river.
3. **[Study 03: Hero Airframe Clearcoat PBR, Motion-Blurred Rotor & Fresnel Shield](./evidence/studies/study-03-hero-aircraft-rotor-hud-ab.png)** (`17` draws, `37,418` tris)
   - *Left:* Live `4d15f59` Niko shield closeup (`asset-heli-shield-and-rotors.png`: milky `4.55m` sphere obscuring hull, opaque frozen cross blades, checkerboard water underneath).
   - *Right (Prototype Study):* Unmerged `helicopter-niko.glb` retaining baked Cycles `helicopter-niko-{albedo,normal,orm}.webp` with split `MeshPhysicalMaterial` (`clearcoat: 0.78`), recessed dark cockpit glass, procedural radial motion-blur rotor disc shader, and steep `pow(..., 3.8)` Fresnel rim shield preserving `100%` silhouette clarity.

---

## 3. Raw Capture Repository (`evidence/raw/`)

`50` captured PNG frames + `1` diagnostic bug capture (`1280x720` desktop + `390x844`/`844x390` `dpr=2` mobile):
- **UI & Modals (`7` shots):** `ui-hangar-desktop.png`, `ui-settings-modal.png`, `ui-briefing-modal.png`, `ui-visor-nvg.png`, `ui-mobile-portrait-390x844.png`, `ui-mobile-landscape-844x390.png`, `bug-high-effects-landscape-artifact.png`
- **All 10 Campaign Stages (`40` shots, `4` views per stage):** `stage-{01..10}-{gameplay-hud,clean-vista,low-hover-closeup,boss-and-vfx}.png`
- **Hero Aircraft Closeups (`3` shots):** `asset-heli-niko-closeup.png`, `asset-plane-kyrie-closeup.png`, `asset-heli-shield-and-rotors.png`
