# 01. Executive Visual Quality Assessment

**Project:** Night Chopper - Afterlight 3D (`v7.0.0`, `package.json`)  
**Authoritative Repo:** `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`, `main` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7`)  
**Audit Date:** 2026-11-25  
**Studio Verdict:** **Shippable Core Mechanics, Mid-Grade Hybrid Visuals (`5.6 / 10` Overall Visual Maturity)**

---

## 1. Executive Summary

Night Chopper - Afterlight 3D runs cleanly on modern hardware (`138.97 - 218.08 FPS` RTX 5060 Ti telemetry recorded in `after-metrics.json`, `604/604` unit tests passing) and already contains sophisticated real-time WebGL2 building blocks: a 5-stage `EffectComposer` (`DepthAoPass` half-res GTAO, `ContactShadowPass`, `UnrealBloomPass`, `EnhancedFilmGradeShader`, `OutputPass`), 3-cascade CSM shadows (`2048px`), `AgXToneMapping`, Cycles-baked PBR atlases from `atlas-01`, and procedural parallax room interiors.

Despite those investments, live inspection across all 10 campaign stages, desktop/mobile UI viewports, and hero asset closeups reveals a **fragmented visual presentation** caused by un-harmonized legacy primitives, pipeline bugs that silently neutralize newer shaders, and conflicting spatial scales:

- **`BLOCKING` Render & Geometry Bugs (`P0`)**:
  1. **Shoreline & Flood-Floor Checkerboard Z-Clipping (`GFX-001`)**: Coarse `96x96` ocean waves (`10.42m` grid at `y=-0.75m`, dropping `-0.49m` to `-1.24m`) slice beneath `flood` boxes (`y=-0.78m`) and shallow shorelines, creating bright diagonal checkerboard holes in `Stage 01`, `Stage 03`, `Stage 05`, `Stage 07`, and mobile frames.
  2. **Depth-Attachment Feedback Loop Under `?highEffects=1` (`GFX-036`)**: Binding `view.mainDepthTexture` to `sharedDepthUniforms.uDepthTex` during `RenderPass` while `EffectComposer` writes depth to that same attachment produces severe horizontal brightness banding and frame smear in landscape software WebGL (`bug-high-effects-landscape-artifact.png`).
  3. **Double Tone-Mapping & Forward Color Corruption (`GFX-006`)**: `waterMaterial` (`world.js:795`) and `installHeightFog()` (`view.js:88`) invoke tone-mapping/colorspace macros inside `RenderPass` before `EffectComposer` `AgXToneMapping` (`1.24`) + `OutputPass`, clipping HDR peaks on fire, magma, and bloom highlights.
  4. **Faceted Non-Indexed Perimeter Meshes (`GFX-002`)**: `toNonIndexed()` calls across `horizon-perimeter.js` (`8-9`-sided buttes/icebergs), `world-remaster.js`, and `rooftop-kitbash.js` fracture smooth geological ridges and glacialbergs into coarse angular triangles.
  5. **Multi-Era Art Collisions (`GFX-005`, `GFX-012`, `GFX-018`)**: Cycles interior offices sit beside bare `CylinderGeometry` citadel/cooling towers, legacy `BoxGeometry` window squares pasted straight over Gothic window textures (`stage-06-low-hover-closeup.png`), solid flat orange triangle magma cutouts (`stage-10-clean-vista.png`), wireframe asterisk snow (`stage-05`), and retro UFO flying-saucer `shield` drones.

- **`WARNING` Scale, Material, Texture & UI Gaps (`P1-P2`)**:
  - **Inverted Scale (`GFX-009`, `GFX-010`, `GFX-011`)**: `helicopter-niko.glb` (`7.95m`) dwarfs `fleet-cutter.glb` (`7.90m`), `prop-vehicle-sedan.glb` (`3.0m`), `13m` buildings, and `5.8-8.8m` landmarks while `sizeDeckCrew` inflates `1.75m` humans up to `4.9m`.
  - **Disabled Biome Albedo & Broken KTX2 Compression (`GFX-014`, `GFX-019`, `GFX-020`)**: `environment-surfaces.js:210` passes `applyAlbedo: false`, hiding all 6 Cycles biome albedo maps; `36/36` `-orm.ktx2` maps use lossy ETC1S instead of UASTC; `113/251` WebPs skip KTX2 (`~508.2 MiB` uncompressed RGBA8 mip footprint).
  - **Hero Presentation & Contrast (`GFX-008`, `GFX-022`, `GFX-023`, `GFX-024`, `GFX-030`..`035`)**: Single-material merge turns `NC-07 Sunbird` into pale peach plastic veiled by a `4.55m` milky shield orb and `0.74`-alpha frozen rotor cross; Snow (`DR 1.92x`) and Glacier (`2.87%` clipped, `DR 2.83x`) wash out; desktop HUD stacks `38.25%` bounding-box chrome and Settings modal clips `Visual quality` under the footer.

---

## 2. Studio Visual Scorecard (`10`-Point Scale)

| Assessment Dimension | Baseline Score | Primary Evidence & Defect Drivers | Target Post-Roadmap Score |
| :--- | :---: | :--- | :---: |
| **1. Hero Aircraft Presentation** | **5.5 / 10** | Solid GLB silhouette undercut by single merged material (`GFX-008`), opaque `0.74` rotor cross (`GFX-023`), milky shield bubble (`GFX-024`) | **8.8 / 10** |
| **2. Environment & Terrain Geometry** | **4.2 / 10** | Checkerboard ocean Z-clipping (`GFX-001`), `8-9`-sided faceted buttes/icebergs (`GFX-002`), stretched canyon UVs (`GFX-017`) | **8.5 / 10** |
| **3. Architecture & Environmental Scale** | **4.5 / 10** | World-to-helicopter inversion (`GFX-009`..`011`), untextured cylinder/window boxes colliding with Cycles interiors (`GFX-005`, `GFX-012`) | **8.5 / 10** |
| **4. Water & Coastal Craft** | **3.8 / 10** | Flood-slab Z-fighting (`GFX-001`), polka-dot concentric canal rings (`GFX-003`), Voronoi glacier ice webs, diagonal reflection tear | **8.6 / 10** |
| **5. Material & Texture Pipeline** | **5.2 / 10** | `applyAlbedo: false` (`GFX-014`), ETC1S on `36` ORM maps (`GFX-019`), `113` WebPs un-KTX2 (`~508 MiB` VRAM, `GFX-020`) | **9.0 / 10** |
| **6. Lighting, Shadows & Post-FX** | **5.0 / 10** | Double tone-mapping (`GFX-006`), depth FBO feedback loop smear (`GFX-036`), `hdrProbe` software skip (`GFX-007`), `1.92x` Snow DR (`GFX-022`) | **8.8 / 10** |
| **7. Sky, Horizon & Clouds** | **5.4 / 10** | Decoupled `#ifndef SKY_ENVIRONMENT` (`GFX-004`), `180deg` canal repeat (`GFX-021`), polyhedral cloud blobs (`stage-03`) | **8.4 / 10** |
| **8. Visual Effects & Destruction** | **5.8 / 10** | Solid 6-way flipbooks offset by flat orange triangle lava cones (`stage-10`), `*` snow sprites (`stage-05`), hard telegraph rings (`GFX-025`) | **8.7 / 10** |
| **9. Mechanical Rigging & Animation** | **6.0 / 10** | Functional hover tilt/lights, but rigid winch line & static control surfaces (`GFX-026`) | **8.2 / 10** |
| **10. Artistic Cohesion & Tone** | **4.8 / 10** | Realistic SAR harbor interiors clash directly with flying-saucer UFOs and solid cyan pyramids (`GFX-018`) | **8.8 / 10** |
| **11. UI / HUD & Presentation** | **6.2 / 10** | Sleek hangar deck typography undercut by `38.25%` desktop / `>55%` mobile HUD overlap, Settings footer clipping, live em-dashes (`GFX-030`..`035`) | **8.8 / 10** |
| **12. Production Tooling & Visual QA** | **6.8 / 10** | Strong `atlas-01` Blender bake farm (`atlas_blender/*.py`), missing local `orion-media-kit` optimization & automated KTX2/pixel CI (`GFX-039`..`042`) | **9.2 / 10** |
| **Composite Studio Mean** | **5.3 / 10** | High algorithmic engineering ceiling held back by integration seams and legacy geometry | **8.7 / 10** |

---

## 3. High-Impact Corrective Sequence (Summary)

Investing in targeted WebGL2 pipeline repairs (`Phase A-C`) yields a transformational visual leap without abandoning `Three.js r180` or touching core gameplay mechanics:
1. Break the `sceneDepth` feedback loop & remove forward double tone-mapping (`GFX-036`, `GFX-006`).
2. Fix water vertical clearance (`>= 0.55m`), canal FBM ripples, and indexed creased rock/ice strata (`GFX-001`, `GFX-002`, `GFX-003`).
3. Purge pre-Afterlight cylinder towers, floating beige windows, saucer UFOs, polyhedral trees, and cardboard magma wedges (`GFX-005`, `GFX-012`, `GFX-015`, `GFX-018`, `GFX-029`).
4. Enforce `1:1` metric proportions (`GFX-009`..`011`), set `applyAlbedo: true` (`GFX-014`), split hero `GP01` clearcoat/glass materials (`GFX-008`), convert rotors/shields (`GFX-023`, `GFX-024`), and upgrade ORM maps to UASTC KTX2 (`GFX-019`, `GFX-020`).
