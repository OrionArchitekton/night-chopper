# 12. Comprehensive Studio Graphics Implementation Roadmap

**Scope:** Phased transformation of **Night Chopper - Afterlight 3D** from baseline `v7.0.0` (`4d15f59`) to studio-grade cohesive presentation  
**Work Breakdown:** Organized across 5 sequential engineering + art production phases mapped directly to `GFX-` backlog items in [backlog.json](./backlog.json)

---

## Roadmap Overview & Dependencies

```text
[Phase A: Render Correctness & FBO Hygiene (P0)]
  GFX-036 (Depth Copy Pass) -> GFX-006 (Single Linear HDR -> AgX) -> GFX-001 (Water Z-Clearance & Shore)
         |
         +--> [Phase B: Geometric Fidelity & Multi-Era Purge (P0-P1)]
         |      GFX-002 (Indexed Terrain/Ice/Buttes) + GFX-005 (Cylinder Towers) + GFX-012/013/015/018 (Legacy Purge)
         |
         +--> [Phase C: Scale Law, Surface Binding & Hero Airframes (P1)]
         |      GFX-009/010/011 (1:1 Metric Scale) + GFX-014 (applyAlbedo:true) + GFX-008/023/024 (Clearcoat + Rotor + Shield)
         |
         +--> [Phase D: Lighting, Atmosphere, Sky/IBL & Asset Compression (P1-P2)]
         |      GFX-004/007/021/022 (360deg Sky + Matched PMREM IBL + Contrast) + GFX-019/020 (UASTC ORM + Full KTX2)
         |
         +--> [Phase E: VFX Physicality, UI/HUD Streamlining & Regression Lock (P2-P3)]
                GFX-025..029 (VFX/Decals/Animations) + GFX-030..035 (Diegetic HUD & Modal Fix) + GFX-039..042 (CI Gate)
```

---

## Phase A: Render Correctness & Critical Artifact Elimination (`P0` Blockers)

**Goal:** Eliminate every frame-breaking rendering bug (`horizontal landscape banding`, `double tone-mapping`, `shoreline/flood checkerboard Z-clipping`, `polka-dot canal water`).

- **`GFX-036` (Break WebGL2 Simultaneous Depth Feedback Loop)**: Render opaque pass -> copy scene depth buffer (`copyFramebufferToTexture` or dedicated depth RT) into `sceneDepthTex` before running transparent `waterMaterial`, `DepthAoPass`, `ContactShadowPass`, or soft particles (`src/view.js`, `src/post-effects.js`, `src/world.js`). **Fixes `?highEffects=1` landscape horizontal banding (`bug-high-effects-landscape-artifact.png`).**
- **`GFX-006` (Single Linear HDR Pipeline)**: Remove `#include <tonemapping_fragment>` and `#include <colorspace_fragment>` from `waterMaterial` (`src/world.js:795`) and `installHeightFog()` (`src/view.js:88`) when `EffectComposer` + `OutputPass` runs. Restores unclipped HDR peaks for fire, magma, spotlights, and bloom thresholds.
- **`GFX-001` (Water-Terrain Vertical Clearance & Subdivided Ocean)**: Enforce `seaY - maxTrough >= floodTop + 0.50m` (`src/world.js`, `src/world-themes.js`), raise submerged road approaches with retaining seawalls, densify near-shore water subdivisions (`>=180x180` radial focus), and add soft alpha shoreline foam ribbons.
- **`GFX-003` (Procedural FBM Canal Ripples & 1024px Planar Reflector)**: Replace circular polka-dot ring stamps in `district-water.js` / `world.js` with dual-octave domain-warped FBM normals; raise `HIGH`-tier planar `Reflector` cap to `1024px` with Fresnel-gated intensity.

**Phase A Verification:** Zero checkerboard cutouts across `Stage 01, 03, 05, 07, 09`; `gl.getError() === 0`; zero horizontal row-FFT spikes under `?highEffects=1`.

---

## Phase B: Geometry Quality & Legacy Primitive Purge (`P0-P1`)

**Goal:** Remove flat-shaded low-poly faceted triangles and strip out pre-Afterlight primitive remnants clashing with Cycles assets.

- **`GFX-002` (Eliminate `toNonIndexed()` & Coarse 8-9-Sided Extrusions)**: Refactor `horizon-perimeter.js` (`>=24`-sided creased buttes, eroded tabular mesas, multi-shelf icebergs), `world-remaster.js`, and `rooftop-kitbash.js` to keep shared vertex indices and angle-weighted smooth normals.
- **`GFX-005` & `GFX-012` (Retire Untextured Cylinder Towers & Raw Window Boxes)**: Replace `world-themes.js:180` `CylinderGeometry(4.6, 4.6, 9.3)` castle towers and `world.js:831-842` floating beige window boxes with Cycles-textured masonry tower kits (`diag-06` Gothic arch overlap eliminated).
- **`GFX-013` & `GFX-015` (Rooftop Clutter & Polyhedral Tree Unification)**: Retire flat teal AC boxes on roofs and `280-tri` polyhedral lollipop trees (`vegetation-geometry.js`) in favor of `rooftop-kitbash` GLBs and wind-swayed `foliage-cards.js` conifers/palms/scrub.
- **`GFX-018` (Enemy & Drone Visual Identity Cohesion)**: Replace flying-saucer UFO `shield` drones, solid cyan fuselage triangles, and primitive neon pyramids with cohesive near-future ducted tiltrotors, armored EW jammers, and volumetric lens spotlights.

**Phase B Verification:** `>=85%` vertex-index sharing on curved rocks/icebergs; zero visual overlaps on Citadel arch windows; unified SAR adversary silhouettes.

---

## Phase C: World Metric Scale, Biome Material Binding & Hero Airframes (`P1`)

**Goal:** Restore believable architectural scale and tactile PBR fidelity to both player craft and environments.

- **`GFX-009`, `GFX-010`, `GFX-011` (`1 WU = 1.0 m` Metric Normalization)**: Scale maritime cutters (`7.90m -> 24-28m`), civilian sedans (`3.0m -> 4.5m`), urban blocks (`13m -> 18-32m`, varied `14-42m` heights), hero monuments (`5.8-8.8m -> 24-45m`), and lock `sizeDeckCrew()` survivors at true `1.80m` human height identified by SAR strobes and smoke flares instead of `4.9m` giant stretching.
- **`GFX-014` & `GFX-017` (Biome Albedo & Triplanar Cliff Strata)**: Set `applyAlbedo: true` with luminance-normalized surface tinting in `environment-surfaces.js` and add world-space vertical triplanar rock stratification on canyon/mountain slopes (`abs(vNormal.y) < 0.65`) to eliminate vertically stretched UVs (`diag-04`).
- **`GFX-008`, `GFX-023`, `GFX-024` (Hero Aircraft PBR, Motion-Blurred Rotor & Fresnel Shield)**: Preserve distinct clearcoat paint, brushed metal exhausts/skids, and dark tinted canopy glass inside `optimizeGp01Template()` (`src/gp01-assets.js`); cross-fade opaque blades to a radial motion-blur rotor shader in flight; convert `4.55m` milky shield orb into a sharp Fresnel rim shield (`center alpha <= 0.03`).

**Phase C Verification:** Bounding-box metric CI invariants pass; hero closeup shows clearcoat specular + cockpit canopy depth + unobscured airframe under active shield.

---

## Phase D: Sky/IBL Alignment, Contrast Discipline & KTX2 Pipeline (`P1-P2`)

**Goal:** Deliver atmospheric depth across every time-of-day while cutting texture memory by `~75%` at `$0` cost.

- **`GFX-004`, `GFX-007`, `GFX-021`, `GFX-022` (360deg Sky + Matched PMREM IBL & Contrast)**: Export true 2:1 `1024x512` seamless equirectangular skies (eliminating `canal` 180deg repeat seam and chunky cloud spheres), remove `#ifndef SKY_ENVIRONMENT` decoupling so IBL matches the visible sky, allow `hdrProbe` under `reviewsHighEffects`, and rebalance `HemisphereLight` (`0.45-0.75`) + key sun (`2.6-3.5`) + height-attenuated fog to cure `Frostline` / `Polar Crown` whiteout (`P95/P05 >= 9x`).
- **`GFX-019`, `GFX-020`, `GFX-038`, `GFX-039` (`orion-media-kit` + UASTC KTX2 Asset Pipeline)**: Re-bake all `36` `-orm.ktx2` maps in **UASTC** (`toktx`), transcode remaining `113` WebPs (including 6-way VFX flipbooks & `/gp01/tex/`), wire `@gltf-transform/cli` + `meshoptimizer` (`meshopt`, MikkTSpace tangents, `2`-tier LODs, selective `TEXCOORD_1`), and enforce binary KTX2/GLB gates in `tests/`.

**Phase D Verification:** Zero ETC1S `-orm.ktx2` files; browser VRAM footprint `<= 180 MiB`; dynamic range `>= 9.0x` on Snow/Glacier.

---

## Phase E: Physical VFX, Clean Tactical HUD & Camera Framing (`P2-P3`)

**Goal:** Elevate combat feedback, clean up HUD clutter, and enforce continuous visual CI gates.

- **`GFX-025`, `GFX-026`, `GFX-027`, `GFX-028`, `GFX-029`**: Replace floating danger rings with terrain-projected decals; add damped winch cable inertia & `SF-12` control surface animation; deepen helicopter rotor downwash ripples/dust + depth-softened searchlight shafts; soften Mantaflow explosion intersections with terrain/buildings and replace wireframe `*` snowflake sprites (`stage-05`) with soft depth-faded flake textures.
- **`GFX-030`..`GFX-035`, `GFX-037`**: Collapse HUD into 3 streamlined clusters (`<= 16%` desktop, `<= 28%` mobile); auto-fade `.flight-shortcuts` and mobile tutorial banners; fix Settings dialog footer overlap clipping `Visual quality`; snap camera cleanly on `autostart=1` without spawn collision damage flashes; purge all `U+2013`/`U+2014` characters from UI/model tags; execute Playwright golden-frame CI baselines (`GFX-040`..`GFX-042`).
