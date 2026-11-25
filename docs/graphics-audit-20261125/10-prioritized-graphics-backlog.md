# 10. Prioritized Studio Graphics Improvement Backlog

**Baseline:** `OrionArchitekton/night-chopper` `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7`  
**Total Items:** `42` (`P0`: 8, `P1`: 15, `P2`: 17, `P3`: 2 | `BLOCKING`: 9, `WARNING`: 27, `INFO`: 6)  
**Machine-Readable Source:** [backlog.json](./backlog.json)

---

## Summary Index

| ID | Priority | Severity | Complexity | Title | Affected Systems |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `GFX-001` | `P0` | `BLOCKING` | `M` | Eliminate ocean and flood-slab Z-clipping checkerboards | `src/world.js`, `src/world-themes.js`, `src/terrain-mesh.js` |
| `GFX-002` | `P0` | `BLOCKING` | `M` | Remove toNonIndexed() and 8-9-sided faceting on cliffs, icebergs, and rocks | `src/horizon-perimeter.js`, `src/world-remaster.js`, `src/rooftop-kitbash.js` |
| `GFX-003` | `P0` | `BLOCKING` | `M` | Replace repeating canal polka-dot rings and upgrade 512px planar reflector | `src/district-water.js`, `src/water-reflection.js`, `src/world.js` |
| `GFX-005` | `P0` | `BLOCKING` | `M` | Retire untextured CylinderGeometry towers and industrial fuel boxes | `src/world-themes.js`, `dev/atlas_blender/bake_rooftops_pbr.py` |
| `GFX-006` | `P0` | `BLOCKING` | `S` | Remove double tone-mapping and colorspace macros from forward passes | `src/world.js`, `src/view.js` |
| `GFX-012` | `P0` | `BLOCKING` | `S` | Purge legacy flat window BoxGeometry slabs pasted over modern facades | `src/world.js`, `src/facade-surfaces.js` |
| `GFX-029` | `P0` | `BLOCKING` | `M` | Replace flat cardboard orange volcano magma cones with volumetric crater shader and soft plumes | `src/world-themes.js`, `src/vfx.js`, `src/view.js` |
| `GFX-036` | `P0` | `BLOCKING` | `M` | Break WebGL2 DepthTexture simultaneous read/write feedback loop in EffectComposer | `src/view.js`, `src/post-effects.js`, `src/world.js` |
| `GFX-004` | `P1` | `WARNING` | `M` | Align sky dome visuals with PMREM environment probe | `src/mission-sky.js`, `src/mission-lighting.js`, `src/sky-backdrop.js`, `dev/atlas_blender/bake_skies_hdr.py` |
| `GFX-007` | `P1` | `WARNING` | `S` | Allow MissionHdrProbe under reviewsHighEffects software fallback | `src/view.js`, `src/mission-lighting.js` |
| `GFX-008` | `P1` | `WARNING` | `M` | Split hero GP01 airframe materials (clearcoat paint, brushed metal, dark canopy glass) | `src/gp01-assets.js`, `src/airframe-finishes.js`, `dev/atlas_blender/bake_aircraft_bosses.py` |
| `GFX-009` | `P1` | `WARNING` | `M` | Normalize urban building footprints and multi-story vertical hierarchy | `src/world.js`, `src/map-layouts.js`, `src/facade-surfaces.js` |
| `GFX-010` | `P1` | `WARNING` | `M` | Enforce 1:1 metric proportions on vessels, vehicles, and deck survivors | `src/view.js`, `src/world.js`, `src/living-world-props.js`, `src/map-layouts.js` |
| `GFX-014` | `P1` | `WARNING` | `S` | Enable biome albedo textures (applyAlbedo: true) in environment-surfaces.js | `src/environment-surfaces.js`, `src/terrain-mesh.js` |
| `GFX-015` | `P1` | `WARNING` | `M` | Unify foliage onto wind-animated alpha cards and retire polyhedral blob trees | `src/vegetation-geometry.js`, `src/foliage-cards.js`, `dev/atlas_blender/bake_interiors_foliage.py` |
| `GFX-017` | `P1` | `WARNING` | `M` | Add world-space triplanar cliff projection and remove canyon trench symmetry seams | `src/environment-surfaces.js`, `src/terrain-mesh.js` |
| `GFX-018` | `P1` | `BLOCKING` | `L` | Cohesive military-SAR adversary silhouettes (retire UFO saucers and raw cyan pyramids) | `dev/atlas_blender/bake_enemies_pbr.py`, `dev/atlas_blender/bake_special_enemies_pbr.py`, `src/world-remaster.js` |
| `GFX-019` | `P1` | `WARNING` | `S` | Re-encode all 36 -orm.ktx2 PBR maps from lossy ETC1S to lossless-channel UASTC | `dev/bake-ktx2-atlases.mjs`, `public/atlas/tex/`, `tests/` |
| `GFX-020` | `P1` | `WARNING` | `M` | Extend KTX2 transcoding to 113 remaining WebPs (/gp01/tex, VFX flipbooks, foliage, skies) | `src/ktx2-loader.js`, `src/atlas-pbr.js`, `dev/bake-ktx2-atlases.mjs` |
| `GFX-022` | `P1` | `WARNING` | `S` | Rebalance Hemisphere/Fill/Fog key contrast ratios to cure Frostline and Polar Crown whiteout | `src/view.js`, `src/tactical-diorama-lighting.js`, `src/mission-lighting.js` |
| `GFX-023` | `P1` | `WARNING` | `S` | Cross-fade opaque 0.74 rotor sticks into swept motion-blur shader disc in flight | `src/view.js`, `src/world.js` |
| `GFX-033` | `P1` | `WARNING` | `S` | Fix Settings dialog scroll padding clipping 'Visual quality' behind sticky footer | `src/sortie-dialog.css`, `src/hangar.css` |
| `GFX-039` | `P1` | `WARNING` | `M` | Integrate orion-media-kit (@gltf-transform/cli, meshoptimizer, sharp) + KTX-Software CLI | `dev/bake-ktx2-atlases.mjs`, `dev/atlas_blender/run_atlas.py`, `package.json` |
| `GFX-011` | `P2` | `WARNING` | `M` | Increase hero landmark height and geometric density beyond 1,258-tri cap | `dev/atlas_blender/bake_landmarks_crew.py`, `src/world-remaster.js`, `src/foundation-plinths.js` |
| `GFX-013` | `P2` | `WARNING` | `S` | Replace untextured teal rooftop cubes with modular rooftop-kitbash PBR props | `src/rooftop-kitbash.js`, `src/living-world-props.js` |
| `GFX-016` | `P2` | `INFO` | `S` | Break foliage card repetition via per-instance rotation, tint jitter, and snow-normal caps | `src/foliage-cards.js` |
| `GFX-021` | `P2` | `WARNING` | `M` | Author seamless 360deg equirectangular skies and replace polyhedral cloud spheres | `src/mission-sky.js`, `dev/atlas_blender/bake_skies_hdr.py`, `src/textures/skies/` |
| `GFX-024` | `P2` | `WARNING` | `S` | Convert milky 4.55m additive shield orb into clean Fresnel hexagonal rim shader | `src/view.js` |
| `GFX-025` | `P2` | `WARNING` | `M` | Replace hard floating wireframe danger rings with terrain-conforming projected decals | `src/vfx.js`, `src/view.js` |
| `GFX-027` | `P2` | `WARNING` | `S` | Ground searchlight beams and rotor downwash with soft depth intersections | `src/vfx.js`, `src/flight-effects.js`, `src/view.js` |
| `GFX-028` | `P2` | `WARNING` | `S` | Replace wireframe '*' snowflake sprites and add wet rain puddle specular streaks | `src/world-themes.js`, `src/environment-surfaces.js`, `src/vfx.js` |
| `GFX-030` | `P2` | `WARNING` | `M` | Consolidate #rescue-strip 18-badge stack and BVI clutter into sleek perimeter telemetry | `index.html`, `src/flight-hud.css`, `src/flight-update.css`, `src/main.js` |
| `GFX-031` | `P2` | `WARNING` | `S` | Auto-fade .flight-shortcuts keycap legend and shrink oversized READY weapon cards | `index.html`, `src/flight-hud.css`, `src/main.js` |
| `GFX-032` | `P2` | `WARNING` | `S` | Refine world-space floating pills and oversized offscreen target arrows | `src/view.js`, `src/rescue-labels.js`, `src/flight-hud.css` |
| `GFX-034` | `P2` | `WARNING` | `M` | Streamline mobile portrait and landscape HUD + auto-dismiss tutorial card overlap | `src/mobile-polish.css`, `src/flight-hud.css`, `index.html` |
| `GFX-035` | `P2` | `WARNING` | `S` | Scrub banned Unicode long dashes (U+2013 / U+2014) from live UI and model strings | `src/config.js`, `src/main.js`, `index.html` |
| `GFX-037` | `P2` | `WARNING` | `S` | Snap autostart camera framing immediately and guard spawn collision damage flash | `src/view.js`, `src/game.js` |
| `GFX-038` | `P2` | `INFO` | `M` | Generate TEXCOORD_1 lightmap UVs and two-tier LOD meshes for landmarks and architecture | `dev/atlas_blender/common.py`, `dev/atlas_blender/bake_landmarks_crew.py` |
| `GFX-040` | `P2` | `INFO` | `S` | Add automated binary KTX2/GLB and HDR probe CI test gate | `tests/`, `dev/` |
| `GFX-041` | `P2` | `INFO` | `M` | Establish deterministic Playwright multi-angle visual regression golden suite | `dev/`, `tests/` |
| `GFX-026` | `P3` | `INFO` | `S` | Add damped hoist cable pendulum lag and SF-12 aerodynamic surface deflections | `src/view.js`, `src/world.js` |
| `GFX-042` | `P3` | `INFO` | `S` | Add weathered waterline darkening and rooftop grime decal variation | `src/foundation-plinths.js`, `src/environment-surfaces.js`, `src/facade-surfaces.js` |

---

## Priority P0 Items (8)

### GFX-001: Eliminate ocean and flood-slab Z-clipping checkerboards (`P0` / `BLOCKING`)

- **Evidence:** `evidence/raw/stage-01-clean-vista.png, stage-03-clean-vista.png, stage-07-clean-vista.png, diag-01, diag-03, diag-07; src/world.js:567-568,800-801; src/world-themes.js:196`
- **Current Limitation:** Coarse 96x96 segment 1000x1000m water plane (10.42m cell pitch) sits at y=-0.75m and drops -0.49m in wave troughs (y=-1.24m), clipping underneath flood slabs (y=-0.78m, 0.03m clearance) and shallow island shores to expose sawtooth checkerboard cutouts.
- **Root Cause:** Missing vertical seabed/flood depth clearance invariant and coarse water vertex tessellation.
- **Recommended Improvement:** Enforce seaY - maxTrough >= floorTop + 0.50m across all flooded channels/shores, add seawall curbs around submerged ramps, and subdivide water near camera with radial LOD + alpha shoreline foam.
- **Visual Impact:** Eliminates glaring polygonal checkerboard holes across Stages 01, 03, 05, 07, and mobile views.
- **Expected Performance Cost:** +0.35 ms at 1080p for 180x180 subdivided ocean mesh.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/world.js`, `src/world-themes.js`, `src/terrain-mesh.js`
- **Dependencies:** `GFX-036`
- **Acceptance Criteria:** Minimum >=0.55m clearance below max wave trough everywhere flood or shoreline geometry meets water; zero checkerboard triangle cutouts in CAM-WATER-01 captures.
- **Regression Risks:** Altering water or ground height may shift rescue pad surface altitudes unless altitudeLimits syncs terrain floor.
- **Validation Method:** Unit invariant on minimum water-to-floor clearance + Playwright CAM-WATER-01 ROI pixel check.

### GFX-002: Remove toNonIndexed() and 8-9-sided faceting on cliffs, icebergs, and rocks (`P0` / `BLOCKING`)

- **Evidence:** `stage-03-clean-vista.png, stage-04-clean-vista.png, stage-05-boss-and-vfx.png, stage-09-clean-vista.png, stage-10-clean-vista.png, diag-04, diag-05, diag-09; src/horizon-perimeter.js:58-165; src/world-remaster.js:33-87`
- **Current Limitation:** 9-sided canyon buttes, 8-sided prismatic icebergs, and toNonIndexed() boulders/hills show stark flat polygonal triangle facets and sharp sawtooth mountain teeth.
- **Root Cause:** Calling toNonIndexed() strips vertex sharing (0.43-0.63 index ratio), forcing per-triangle flat normals over coarse segment counts.
- **Recommended Improvement:** Preserve indexed BufferGeometry vertices, bump radial segments >=24 on curved cliffs/icebergs, and compute angle-weighted smooth normals with deliberate crease splits >40deg.
- **Visual Impact:** Transforms angular block geometry across Stages 03, 04, 05, 06, 08, 09, and 10 into natural cohesive geological silhouettes.
- **Expected Performance Cost:** -0.10 to +0.15 ms (indexed buffers reduce duplicate shaded vertices).
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/horizon-perimeter.js`, `src/world-remaster.js`, `src/rooftop-kitbash.js`
- **Dependencies:** None
- **Acceptance Criteria:** Vertex sharing >=85% on curved horizon hills/buttes/icebergs; zero visible flat triangle polygons in CAM-RELIEF-04 and CAM-SNOW-05/09.
- **Regression Risks:** Collision AABBs must preserve identical bounding extents.
- **Validation Method:** Geometry index-sharing unit assertion + Playwright silhouette comparison.

### GFX-003: Replace repeating canal polka-dot rings and upgrade 512px planar reflector (`P0` / `BLOCKING`)

- **Evidence:** `stage-02-clean-vista.png, stage-07-clean-vista.png, diag-02, diag-07; src/district-water.js:1-308; src/water-reflection.js:1-121`
- **Current Limitation:** Canal and rain flood surfaces stamp uniform grids of circular hollow ring ripples while capping planar Reflector RT at <=512px with diagonal seam tearing.
- **Root Cause:** Repeating tiled ring wave pattern in fragment shader and low-res planar target without Fresnel roughness masking.
- **Recommended Improvement:** Replace tiled circular ripples with dual-octave domain-warped FBM capillary normals; bump HIGH-tier Reflector maxSize to 1024px with grazing Fresnel fade.
- **Visual Impact:** Removes distracting artificial polka-dot circles across Stages 02 and 07 and delivers crisp urban canal reflections.
- **Expected Performance Cost:** +0.45 ms at HIGH 1024px Reflector.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/district-water.js`, `src/water-reflection.js`, `src/world.js`
- **Dependencies:** `GFX-001`
- **Acceptance Criteria:** Zero periodic circular ring stamps across canal surfaces in CAM-CANAL-02; crisp 1024px bridge/train reflection on desktop GPU.
- **Regression Risks:** Reflector render pass doubles geometry draw count (99 extra draws in Harbor); keep cascade/LOD cull tight.
- **Validation Method:** Playwright CAM-CANAL-02 visual diff + waterReflectionStats telemetry check.

### GFX-005: Retire untextured CylinderGeometry towers and industrial fuel boxes (`P0` / `BLOCKING`)

- **Evidence:** `stage-06-clean-vista.png, stage-08-boss-and-vfx.png, stage-10-boss-and-vfx.png, diag-06, diag-08, diag-10; src/world-themes.js:180`
- **Current Limitation:** Smooth untextured CylinderGeometry(4.6, 4.6, 9.3) castle towers, polygonal cooling towers, and flat red/white rectangular fuel tanks clash sharply with textured architecture.
- **Root Cause:** Unmigrated v1 procedural geometry in world-themes.js never replaced with Cycles-baked modular structures.
- **Recommended Improvement:** Replace cylinder castle towers, wildfire lookouts, cooling towers, and red box fuel tanks with Cycles PBR modular architectural towers and tank manifolds.
- **Visual Impact:** Eliminates glaring primitive shapes in Stages 06, 08, and 10.
- **Expected Performance Cost:** Neutral (+0.05 ms with instanced GLBs).
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/world-themes.js`, `dev/atlas_blender/bake_rooftops_pbr.py`
- **Dependencies:** None
- **Acceptance Criteria:** Zero untextured smooth CylinderGeometry battlements or boxy flat tanks in CAM-CITADEL-06 or Stage 08/10 frames.
- **Regression Risks:** Obstacle collision cylinders/boxes must preserve exact navigation clearances.
- **Validation Method:** Mesh audit verifying zero non-PBR basic fortress cylinders + visual capture diff.

### GFX-006: Remove double tone-mapping and colorspace macros from forward passes (`P0` / `BLOCKING`)

- **Evidence:** `stage-08-boss-and-vfx.png, stage-10-boss-and-vfx.png, diag-08; src/world.js:795-796; src/view.js:88,612`
- **Current Limitation:** waterMaterial injects #include <tonemapping_fragment> + <colorspace_fragment> and installHeightFog calls linearToOutputTexel(toneMapping(...)) during RenderPass before EffectComposer AgX + OutputPass.
- **Root Cause:** Legacy forward tone-mapping macros remained active when EffectComposer HDR pipeline was introduced.
- **Recommended Improvement:** Disable forward tone-mapping and sRGB output inside RenderPass whenever composer runs, preserving linear HDR values until single AgXToneMapping in OutputPass.
- **Visual Impact:** Restores unclipped HDR glow separation on volcano lava, explosions, water sun glint, and searchlights.
- **Expected Performance Cost:** 0.0 ms (fewer shader ALU instructions per fragment).
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/world.js`, `src/view.js`
- **Dependencies:** None
- **Acceptance Criteria:** Linear HDR peaks >1.0 reach UnrealBloomPass unclipped; single AgXToneMapping conversion occurs cleanly in OutputPass.
- **Regression Risks:** Water/fog brightness must be recalibrated cleanly so exposure=1.08 matches target aesthetic.
- **Validation Method:** Shader source regression check + Stage 01/08/10 bloom luminance comparison.

### GFX-012: Purge legacy flat window BoxGeometry slabs pasted over modern facades (`P0` / `BLOCKING`)

- **Evidence:** `stage-06-low-hover-closeup.png, stage-10-boss-and-vfx.png, diag-06; src/world.js:831-842`
- **Current Limitation:** Raw cream/beige unlit BoxGeometry rectangles float directly on top of texture-mapped Gothic arch windows in Dawn Citadel and Volcano buildings.
- **Root Cause:** Legacy procedural window overlay loop never gated off when facade-surfaces.js PBR windows are active.
- **Recommended Improvement:** Remove legacy window/warm BoxGeometry loops wherever Cycle-baked parallax or relief facades bind, replacing missing bays cleanly in facade-surfaces.js.
- **Visual Impact:** Eliminates glaring double-window artifacts visible on low hover closeups.
- **Expected Performance Cost:** -0.05 ms (fewer geometry parts).
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/world.js`, `src/facade-surfaces.js`
- **Dependencies:** None
- **Acceptance Criteria:** Zero legacy solid-color BoxGeometry rectangles overlapping textured window arches in Stage 06/10 closeups.
- **Regression Risks:** Fallback compatibility paths must retain window glow contrast.
- **Validation Method:** Close-up inspection of CAM-CITADEL-06 and Stage 10 building bays.

### GFX-029: Replace flat cardboard orange volcano magma cones with volumetric crater shader and soft plumes (`P0` / `BLOCKING`)

- **Evidence:** `stage-10-clean-vista.png, stage-08-boss-and-vfx.png, diag-10; src/world-themes.js; src/vfx.js`
- **Current Limitation:** Stage 10 caldera displays flat unshaded solid orange spiky triangles protruding out of an octagonal black floor like paper cutouts; explosion smoke puffs intersect terrain sharply.
- **Root Cause:** Crossed flat emissive spike geometry + missing depth soft-particle intersection on VFX.
- **Recommended Improvement:** Replace spiky cardboard cones with animated black-crust cracked lava shader, turbulent soft depth-faded 6-way ash/ember plumes, and bright magma point-light ground bounce.
- **Visual Impact:** Transforms the campaign climax arena from a flat geometric diagram into a dramatic erupting caldera.
- **Expected Performance Cost:** +0.18 ms.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/world-themes.js`, `src/vfx.js`, `src/view.js`
- **Dependencies:** `GFX-006`, `GFX-036`
- **Acceptance Criteria:** Zero solid flat orange triangle spikes in Stage 10 caldera; soft crater glow illuminates surrounding basalt walls cleanly.
- **Regression Risks:** Bright magma emission must not obscure incoming Tempest projectiles.
- **Validation Method:** Stage 10 clean-vista and boss-and-vfx captures.

### GFX-036: Break WebGL2 DepthTexture simultaneous read/write feedback loop in EffectComposer (`P0` / `BLOCKING`)

- **Evidence:** `bug-high-effects-landscape-artifact.png, diag-13; src/view.js:134,891-926; src/world.js:543`
- **Current Limitation:** sharedDepthUniforms.uDepthTex binds view.mainDepthTexture during RenderPass (for water depth) while EffectComposer attaches mainDepthTexture as its active FBO depth write target, producing severe horizontal stripes and blur smear under SwiftShader ?highEffects=1.
- **Root Cause:** Simultaneous reading and writing of the same depth texture in a single WebGL2 pass is undefined behavior.
- **Recommended Improvement:** Render opaque pass first, copy depth attachment to a separate read-only sceneDepthTex (copyFramebufferToTexture or blit), then run transparent water/VFX/post passes safely reading sceneDepthTex.
- **Visual Impact:** Eliminates horizontal post-pass striping and ghost smear in software/landscape WebGL2 and unlocks bug-free soft particles/water depth.
- **Expected Performance Cost:** +0.20 ms at 1080p.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/view.js`, `src/post-effects.js`, `src/world.js`
- **Dependencies:** None
- **Acceptance Criteria:** Zero WebGL feedback loop warnings; zero horizontal row-FFT striping when ?highEffects=1 runs at 1280x720 or 844x390.
- **Regression Risks:** Handle MSAA resolve before depth copy cleanly on desktop GPU targets.
- **Validation Method:** Playwright capture under ?highEffects=1&autostart=1 at 1280x720 + row-variance FFT assertion.

## Priority P1 Items (15)

### GFX-004: Align sky dome visuals with PMREM environment probe (`P1` / `WARNING`)

- **Evidence:** `stage-01-clean-vista.png, stage-09-clean-vista.png, asset-heli-niko-closeup.png; src/mission-sky.js:1-200; src/sky-backdrop.js:1-163`
- **Current Limitation:** #ifndef SKY_ENVIRONMENT decouples the visible cloud dome from PMREM IBL reflections, causing metallic hulls and water to reflect mismatched horizon hues.
- **Root Cause:** Separate procedural sky-backdrop texture vs PMREM probe pipeline paths.
- **Recommended Improvement:** Generate matched 360deg equirectangular HDR/EXR radiance probes per mission sky dome and bind via PMREMGenerator.fromEquirectangular.
- **Visual Impact:** Unifies water/metal specular colors with dusk/sunset/storm skies across all 10 levels.
- **Expected Performance Cost:** 0.0 ms runtime (load-time PMREM bake).
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/mission-sky.js`, `src/mission-lighting.js`, `src/sky-backdrop.js`, `dev/atlas_blender/bake_skies_hdr.py`
- **Dependencies:** `GFX-007`, `GFX-021`
- **Acceptance Criteria:** Visible horizon tint and water/aircraft sky reflection match within deltaE <= 8 across every stage.
- **Regression Risks:** Bright HDR probes require calibrated exposure to avoid clipping bloom.
- **Validation Method:** Luminance & chrome-sphere IBL parity test in harness.

### GFX-007: Allow MissionHdrProbe under reviewsHighEffects software fallback (`P1` / `WARNING`)

- **Evidence:** `telemetry/live-render-metrics.json (hdrProbeStatus: None on all 13 harness shots); src/view.js:862`
- **Current Limitation:** view.js:862 blocks MissionHdrProbe whenever isSoftwareGl is true without checking || reviewsHighEffects(this), unlike initPostProcessing and waterReflectionAllowed.
- **Root Cause:** Omitted review-mode bypass on the HDR probe guard condition.
- **Recommended Improvement:** Allow HDR probe loading when !isSoftwareGl || reviewsHighEffects(this) and gracefully upgrade fallback PMREM without frame stalls.
- **Visual Impact:** Enables real Cycles HDR radiance reflections during CI visual reviews and software validation.
- **Expected Performance Cost:** 0.0 ms runtime (async load once per level).
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/view.js`, `src/mission-lighting.js`
- **Dependencies:** None
- **Acceptance Criteria:** telemetry.hdrProbeStatus === 'ready' in audit-harness captures on all 10 stages.
- **Regression Risks:** Async HDR probe load delay requires deterministic waitForAssets check in CI.
- **Validation Method:** Telemetry assertion hdrProbeStatus === 'ready' in Playwright suite.

### GFX-008: Split hero GP01 airframe materials (clearcoat paint, brushed metal, dark canopy glass) (`P1` / `WARNING`)

- **Evidence:** `ui-hangar-desktop.png, asset-heli-niko-closeup.png, asset-plane-kyrie-closeup.png, study-03, diag-11; src/gp01-assets.js:106-190`
- **Current Limitation:** optimizeGp01Template collapses airframe meshes into one vertex-colored Standard material (roughness 0.52, metalness 0.05), making Niko look like peach plastic and Kyrie look like pale matte clay.
- **Root Cause:** Over-aggressive draw-call merging flattens distinct PBR surface classes.
- **Recommended Improvement:** Group draw calls by semantic material slot (3-4 materials per hero craft): clearcoat painted cowling (clearcoat 0.78), bare metallic skids/exhausts (metalness 0.82), and dark tinted canopy glass with illuminated interior avionics.
- **Visual Impact:** Transforms hero aircraft closeups in Hangar and flight from matte toys into crisp studio vehicles.
- **Expected Performance Cost:** +3 draw calls per hero aircraft (~0.02 ms).
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/gp01-assets.js`, `src/airframe-finishes.js`, `dev/atlas_blender/bake_aircraft_bosses.py`
- **Dependencies:** None
- **Acceptance Criteria:** Distinct specular response verified between clearcoat cowling, brushed metal exhausts, and recessed dark glass in CAM-HERO-HELI.
- **Regression Risks:** Rotor/turret transform child pivots inside GP01 hierarchy must remain intact.
- **Validation Method:** Unit hierarchy check on rotor/chin-turret nodes + visual diff against study-03.

### GFX-009: Normalize urban building footprints and multi-story vertical hierarchy (`P1` / `WARNING`)

- **Evidence:** `ui-hangar-desktop.png, stage-01-clean-vista.png, stage-07-clean-vista.png; src/world.js:881`
- **Current Limitation:** Foreground rescue blocks at 13x13m footprint look toy-sized relative to 7.95m NC-07 helicopter while background towers drop as featureless dark monoliths.
- **Root Cause:** Pre-afterlight building dimensions never recalibrated to true 1 WU = 1m SAR proportions.
- **Recommended Improvement:** Expand primary urban footprints to 18-32m and vary 2-to-8 story vertical tiers (`14-42m`) with rooftop mechanical tiers.
- **Visual Impact:** Establishes authentic urban canyon scale where aircraft fly convincingly around believable city blocks.
- **Expected Performance Cost:** 0.0 ms (same building count).
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/world.js`, `src/map-layouts.js`, `src/facade-surfaces.js`
- **Dependencies:** `GFX-010`
- **Acceptance Criteria:** Primary rescue buildings >=18m width and varied 14-42m skyline height while preserving obstacle fly-lanes.
- **Regression Risks:** Larger buildings affect rescue site placements & camera obstacle avoidance tests.
- **Validation Method:** Bounding-box scale test + obstacle clearance path tests.

### GFX-010: Enforce 1:1 metric proportions on vessels, vehicles, and deck survivors (`P1` / `WARNING`)

- **Evidence:** `stage-01-clean-vista.png, stage-07-low-hover-closeup.png, diag-01; src/view.js:2534-2550; src/living-world-props.js`
- **Current Limitation:** fleet-cutter.glb measures 7.90m (shorter than 7.95m helicopter), sedans measure 3.0m, and sizeDeckCrew scales 1.75m humans 1.3x-2.8x up to 4.9m giants.
- **Root Cause:** Oversizing human silhouettes as visibility crutches and underscaling naval vessels to compact paths.
- **Recommended Improvement:** Scale rescue cutter/tug to 22-28m, sedans/trucks to 4.5-9.5m, lock survivors at 1.80m (1.0x), and convey pick-up readability via bright hi-vis strobes and rising colored flare smoke.
- **Visual Impact:** Eliminates toy-miniature naval comparisons and 4.9m giant crew illusions immediately.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/view.js`, `src/world.js`, `src/living-world-props.js`, `src/map-layouts.js`
- **Dependencies:** None
- **Acceptance Criteria:** shipLength >= 2.4 * heliLength; survivorHeight in [1.68, 1.92]m across all stages.
- **Regression Risks:** Larger boat hulls require wider navigation loops and adjusted winch ring coordinates.
- **Validation Method:** Unit bounding-box metric assertions + CAM-WATER-01 visual check.

### GFX-014: Enable biome albedo textures (applyAlbedo: true) in environment-surfaces.js (`P1` / `WARNING`)

- **Evidence:** `stage-04-clean-vista.png, stage-08-clean-vista.png, diag-04, study-02; src/environment-surfaces.js:210-214`
- **Current Limitation:** environment-surfaces.js explicitly passes applyAlbedo: false to bindBiomeTilePbr(), discarding all 6 Cycles biome-*-albedo.webp textures and leaving terrain relying on flat tint + normal bumps.
- **Root Cause:** Conservative flag left disabled to avoid dark double-tinting over biome vertex colors.
- **Recommended Improvement:** Set applyAlbedo: true and normalize vertex-color multiply blend so stone strata, concrete aggregate, and sandstone coloration render accurately.
- **Visual Impact:** Unlocks dramatic mineral richness on canyons, ash fields, snow rocks, and asphalt plazas.
- **Expected Performance Cost:** 0.0 ms (textures already bound).
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/environment-surfaces.js`, `src/terrain-mesh.js`
- **Dependencies:** `GFX-022`
- **Acceptance Criteria:** All 6 biome albedo maps visibly modulate ground/cliff coloration without crushing midtones.
- **Regression Risks:** Altering terrain brightness may temporarily affect contrast vs player/rescue beacons; recalibrate palette base factors.
- **Validation Method:** Shader binding test + comparison against study-02.

### GFX-015: Unify foliage onto wind-animated alpha cards and retire polyhedral blob trees (`P1` / `WARNING`)

- **Evidence:** `stage-01-low-hover-closeup.png, stage-06-clean-vista.png, stage-08-clean-vista.png, asset-plane-kyrie-closeup.png; src/vegetation-geometry.js:1-114; src/foliage-cards.js`
- **Current Limitation:** 280-tri icosahedral blob trees, angular green palm trapezoids, and bare stick-figure burnt trunks sit side-by-side with textured foliage-cards.js pines.
- **Root Cause:** Legacy geometric trees never retired when foliage-cards.js atlas shipped.
- **Recommended Improvement:** Remove vegetation-geometry.js from HIGH/MEDIUM stages and expand foliage-cards.js atlas with dedicated palm, cypress, and charred snag card/trunk variations.
- **Visual Impact:** Eliminates toy-like polyhedral tree blobs and cardboard palm wedges across every biome.
- **Expected Performance Cost:** -0.15 ms (instanced alpha cards cheaper than 280-tri meshes).
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/vegetation-geometry.js`, `src/foliage-cards.js`, `dev/atlas_blender/bake_interiors_foliage.py`
- **Dependencies:** `GFX-020`
- **Acceptance Criteria:** Zero icosahedral canopy blobs in Stage 01-08 captures; instanced wind-swayed foliage cards render uniformly.
- **Regression Risks:** Alpha-to-coverage or alphaTest sorting edges near fog require crisp alpha cutoff (0.48).
- **Validation Method:** Asset usage check + close-up Stage 01/04/06 screenshots.

### GFX-017: Add world-space triplanar cliff projection and remove canyon trench symmetry seams (`P1` / `WARNING`)

- **Evidence:** `stage-04-clean-vista.png, stage-09-boss-and-vfx.png, diag-04; src/environment-surfaces.js; src/terrain-mesh.js`
- **Current Limitation:** Vertical cliff walls stretch planar top-down UVs severely into blurry stripes while polar mountains expose vertical texture-mirror seams.
- **Root Cause:** Single planar XZ UV mapping without triplanar blending on steep wall slopes + mirrored horizontal rock tiles.
- **Recommended Improvement:** Blend planar XZ dirt/snow on flat slopes (abs(vNormal.y) >= 0.65) with world-space triplanar horizontal strata on steep walls (abs(vNormal.y) < 0.65); smooth sharp 90deg trench walls into natural stepped terraces.
- **Visual Impact:** Eliminates vertical texture smearing on canyon walls and mirrored mountain lines in Polar Crown.
- **Expected Performance Cost:** +0.25 ms in terrain fragment shader.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/environment-surfaces.js`, `src/terrain-mesh.js`
- **Dependencies:** `GFX-014`
- **Acceptance Criteria:** Zero vertical UV streak artifacts on vertical rock walls in CAM-RELIEF-04 and Stage 09 peaks.
- **Regression Risks:** Triplanar multiplies texture lookups on steep walls; keep on terrain shader only.
- **Validation Method:** Canyon closeup screenshot verification against study-02.

### GFX-018: Cohesive military-SAR adversary silhouettes (retire UFO saucers and raw cyan pyramids) (`P1` / `BLOCKING`)

- **Evidence:** `stage-01-clean-vista.png, stage-01-boss-and-vfx.png, stage-02-boss-and-vfx.png, stage-06-clean-vista.png, stage-09-boss-and-vfx.png; public/atlas/enemies/`
- **Current Limitation:** Grounded rescue cityscapes fight retro flying-saucer UFO shield drones, basic glowing cyan triangles protruding from choppers, and flat cyan pyramid caps.
- **Root Cause:** Legacy arcade enemy silhouettes never re-concepted under grounded Afterlight Tactical Nocturne direction.
- **Recommended Improvement:** Replace saucer shield drones and solid cyan geometry widgets with armored twin-ducted EW rotor drones, gimballed spotlight pods, and gunmetal UAV gunships matching player engineering.
- **Visual Impact:** Restores total art-direction cohesion across combat encounters in all 10 missions.
- **Expected Performance Cost:** 0.0 ms (GLB swaps).
- **Implementation Complexity:** `L`
- **Affected Systems:** `dev/atlas_blender/bake_enemies_pbr.py`, `dev/atlas_blender/bake_special_enemies_pbr.py`, `src/world-remaster.js`
- **Dependencies:** None
- **Acceptance Criteria:** Zero UFO disc meshes or unshaded flat cyan cone protrusions in active enemy pools across Stages 01-10.
- **Regression Risks:** Boss/enemy collider radii and telegraph rings must stay visually obvious against dark backgrounds.
- **Validation Method:** Visual inspection across all 10 boss-and-vfx captures.

### GFX-019: Re-encode all 36 -orm.ktx2 PBR maps from lossy ETC1S to lossless-channel UASTC (`P1` / `WARNING`)

- **Evidence:** `telemetry/asset-inventory.json (ktx2OrmEtc1sCount: 36/36 ETC1S); dev/bake-ktx2-atlases.mjs:105-113`
- **Current Limitation:** All 36 packed 3-channel ORM textures (R=AO, G=Roughness, B=Metalness) use ETC1S supercompression, causing severe cross-channel compression block artifacts and inaccurate specular highlights.
- **Root Cause:** bake-ktx2-atlases.mjs only forced UASTC on -normal maps and defaulted -orm maps to ETC1S.
- **Recommended Improvement:** Encode all -orm and -normal textures with Khronos toktx --encode uastc --zstd 18 and add a CI binary check failing on ETC1S ORM maps.
- **Visual Impact:** Fixes blocky metallic/roughness shimmering across Cycles aircraft, landmarks, and props.
- **Expected Performance Cost:** Negligible GPU runtime cost (~1.8 MB more compressed disk payload, same BC7/ASTC GPU VRAM).
- **Implementation Complexity:** `S`
- **Affected Systems:** `dev/bake-ktx2-atlases.mjs`, `public/atlas/tex/`, `tests/`
- **Dependencies:** `GFX-039`
- **Acceptance Criteria:** 0 of 36 -orm.ktx2 files report ETC1S scheme in KTX2 binary header audit.
- **Regression Risks:** None.
- **Validation Method:** Run inspect-assets-and-ktx2.py asserting ktx2OrmEtc1sCount === 0.

### GFX-020: Extend KTX2 transcoding to 113 remaining WebPs (/gp01/tex, VFX flipbooks, foliage, skies) (`P1` / `WARNING`)

- **Evidence:** `telemetry/asset-inventory.json (webpTotalRgba8VramBytes: 532,889,295 B across 251 WebPs; 113 lack KTX2); src/ktx2-loader.js:9`
- **Current Limitation:** ktx2UrlFromWebpUrl only handles /atlas/tex/ paths, forcing 113 textures (including 64 MiB uncompressed RGBA8 2048x2048 VFX flipbooks and /gp01/tex hero maps) into raw RGBA8 GPU VRAM (~508 MiB total).
- **Root Cause:** Narrow URL rewrite check in ktx2-loader.js and missing batch KTX2 bake across /gp01 and src/textures.
- **Recommended Improvement:** Encode all remaining >128px WebPs as UASTC/ETC1S KTX2 and unify Vite/static KTX2 resolution in ktx2-loader.js.
- **Visual Impact:** Faster texture streaming, higher mip sharpness, zero frame hitches during explosion/weather bursts.
- **Expected Performance Cost:** Cuts texture VRAM footprint by ~75% (from ~508 MiB down under 150 MiB).
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/ktx2-loader.js`, `src/atlas-pbr.js`, `dev/bake-ktx2-atlases.mjs`
- **Dependencies:** `GFX-019`
- **Acceptance Criteria:** webpWithoutKtx2Count === 0 for all runtime maps >128px; total browser texture memory <=180 MiB.
- **Regression Risks:** Transcoded 6-way VFX directional flipbooks must encode cleanly in UASTC without color quantization.
- **Validation Method:** inspect-assets-and-ktx2.py count + renderer.info.memory check.

### GFX-022: Rebalance Hemisphere/Fill/Fog key contrast ratios to cure Frostline and Polar Crown whiteout (`P1` / `WARNING`)

- **Evidence:** `telemetry/live-render-metrics.json (S05 DR 1.92x, S09 clip 2.87% mean 0.644); diag-05, diag-09; src/view.js:618-621`
- **Current Limitation:** Excessive ambient hemisphere/fill intensity + pale exponential fog washes out snow/glacier shadows (DR 1.92x on Frostline) and clips glacier highlights (2.87% on Polar Crown).
- **Root Cause:** Over-bright fill parity erasing key-side directional sculpture.
- **Recommended Improvement:** Clamp HemisphereLight to 0.45-0.75, raise key sun contrast ratio (3.5:1), soften fog onset curve near terrain, and preserve AgX shoulder headroom.
- **Visual Impact:** Restores dramatic blue-hour ridge shadows and snow-ridge readability across snow, glacier, canyon, and citadel maps.
- **Expected Performance Cost:** 0.0 ms (parameter tuning).
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/view.js`, `src/tactical-diorama-lighting.js`, `src/mission-lighting.js`
- **Dependencies:** `GFX-006`, `GFX-014`
- **Acceptance Criteria:** Dynamic range P95/P05 >= 9.0x across Stage 05 and Stage 09; clipped pixels <= 1.0% on Polar Crown.
- **Regression Risks:** Darker shadow areas must retain >=0.06 shadow bounce so enemy projectiles stay legible.
- **Validation Method:** Automated Rec.709 histogram assertions on CAM-SNOW-05/09.

### GFX-023: Cross-fade opaque 0.74 rotor sticks into swept motion-blur shader disc in flight (`P1` / `WARNING`)

- **Evidence:** `ui-hangar-desktop.png, stage-01-clean-vista.png, asset-heli-niko-closeup.png, study-03, diag-11; src/view.js:1674`
- **Current Limitation:** Dark rotor cross blades stay visible at 0.74 opacity over a thin blur disc, freezing rotor rotation into dark X-sticks across screenshots and flight.
- **Root Cause:** Static high minimum opacity on blade meshes regardless of RPM speed.
- **Recommended Improvement:** Cross-fade discrete blade opacity below <=0.10 above 70% rotor spool while driving an anisotropic swept-blade radial motion-blur shader with glowing safety tip stripes.
- **Visual Impact:** Delivers immediate high-RPM rotary realism in both Hangar and active sorties.
- **Expected Performance Cost:** +0.03 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/view.js`, `src/world.js`
- **Dependencies:** None
- **Acceptance Criteria:** Airborne captures show smooth radial swept rotor motion disc with subtle tip arc and zero harsh dark X sticks.
- **Regression Risks:** Idle/spool-down states must smoothly blend back to discrete blades.
- **Validation Method:** Visual inspection of Hangar and CAM-HERO-HELI.

### GFX-033: Fix Settings dialog scroll padding clipping 'Visual quality' behind sticky footer (`P1` / `WARNING`)

- **Evidence:** `evidence/raw/ui-settings-modal.png, diag-13; src/sortie-dialog.css; index.html:185-192`
- **Current Limitation:** At 1280x720 desktop, 'Visual quality' label and control row at the bottom of the Settings modal are horizontally sliced behind the sticky BACK TO HANGAR footer bar.
- **Root Cause:** Missing bottom scroll margin/padding on .sortie-scroll or insufficient modal height headroom.
- **Recommended Improvement:** Add overflow scroll indicator + flex spacing so all primary audio/visual quality controls fit cleanly inside 720p without clipping.
- **Visual Impact:** Delivers clean, unclipped AAA menu polish at standard 1280x720 resolution.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/sortie-dialog.css`, `src/hangar.css`
- **Dependencies:** None
- **Acceptance Criteria:** Visual quality selector completely visible and clickable with zero footer overlap at 1280x720.
- **Regression Risks:** Verify 844x390 landscape phone layout remains scrollable.
- **Validation Method:** Playwright bounding-box overlap assertion between #dialog-content last row and #dialog-actions.

### GFX-039: Integrate orion-media-kit (@gltf-transform/cli, meshoptimizer, sharp) + KTX-Software CLI (`P1` / `WARNING`)

- **Evidence:** `orion-media-kit package.json (@gltf-transform/cli 4.5.1, meshoptimizer 1.3.0, sharp 0.35.5); local environment missing toktx/gltfpack; dev/atlas_blender/quantize_glb.py`
- **Current Limitation:** Night Chopper uses a bespoke Python quantize_glb.py lacking MikkTSpace tangents, meshopt overdraw optimization, or local KTX2 binary verification on astraeus-01.
- **Root Cause:** Production scripts bypassed existing Orion estate MIT/Apache-2.0 media-kit stack.
- **Recommended Improvement:** Standardize post-export on @gltf-transform/cli optimize + meshoptimizer + Khronos toktx (Apache-2.0) + gltf_validator (BSD-3-Clause) at $0 license cost.
- **Visual Impact:** Guarantees crisp tangent-space normal shading across quantized meshes and repeatable asset builds.
- **Expected Performance Cost:** -10% to -25% vertex transform work via meshopt cache optimization.
- **Implementation Complexity:** `M`
- **Affected Systems:** `dev/bake-ktx2-atlases.mjs`, `dev/atlas_blender/run_atlas.py`, `package.json`
- **Dependencies:** None
- **Acceptance Criteria:** Reproducible npm run assets:optimize command validates zero glTF errors and UASTC ORM rules locally.
- **Regression Risks:** Preserve named rotor/turret/glass scene nodes explicitly during gltf-transform prune.
- **Validation Method:** gltf_validator + KTX2 binary audit + 604 unit tests.

## Priority P2 Items (17)

### GFX-011: Increase hero landmark height and geometric density beyond 1,258-tri cap (`P2` / `WARNING`)

- **Evidence:** `stage-05-clean-vista.png, stage-06-clean-vista.png, asset-inventory.json; public/atlas/landmarks/*-hero.glb; dev/atlas_blender/bake_landmarks_crew.py`
- **Current Limitation:** All 10 biome landmarks cap uniformly around 1,258 triangles and stand 5.8-8.86m tall (smaller than single buildings; Snow radar dish appears floating on ridge).
- **Root Cause:** Uniform decimation target in bake_landmarks_crew.py treating monumental silhouettes like small street props.
- **Recommended Improvement:** Elevate hero landmark budget to 6k-14k triangles (`24-45m` height) with grounded concrete foundation aprons (`foundation-plinths.js`).
- **Visual Impact:** Gives each biome an unmistakable iconic anchor visible from panoramic flight altitudes.
- **Expected Performance Cost:** +0.08 ms (1 landmark per level).
- **Implementation Complexity:** `M`
- **Affected Systems:** `dev/atlas_blender/bake_landmarks_crew.py`, `src/world-remaster.js`, `src/foundation-plinths.js`
- **Dependencies:** `GFX-038`
- **Acceptance Criteria:** Each biome hero landmark >=18m tall with anchored base apron and zero floating dish seams.
- **Regression Risks:** Tall monuments must avoid blocking rescue approach paths.
- **Validation Method:** Landmark spot placement collision check + vista screenshot audit.

### GFX-013: Replace untextured teal rooftop cubes with modular rooftop-kitbash PBR props (`P2` / `WARNING`)

- **Evidence:** `stage-01-low-hover-closeup.png, stage-06-low-hover-closeup.png, stage-07-low-hover-closeup.png, stage-09-low-hover-closeup.png; src/rooftop-kitbash.js:52`
- **Current Limitation:** Untextured solid cyan-slate BoxGeometry AC units and vents using toNonIndexed() sit next to high-detail Cycles roof-hvac.glb and roof-dish.glb on the exact same helipad.
- **Root Cause:** Mixed placement between Cycles kitbash GLBs and fallback procedural shapeBuilder boxes.
- **Recommended Improvement:** Decommission procedural untextured box props on HIGH/MEDIUM tiers in favor of instanced Cycles roof-*.glb variants.
- **Visual Impact:** Unifies material fidelity across every rescue helipad closeup.
- **Expected Performance Cost:** Neutral (+instancing reduces draw calls).
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/rooftop-kitbash.js`, `src/living-world-props.js`
- **Dependencies:** None
- **Acceptance Criteria:** All rooftop props near rescue pads use Cycles PBR GLB materials without flat untextured cyan boxes.
- **Regression Risks:** Minimal; helipad landing clearance zone stays unchanged.
- **Validation Method:** Close-up screenshot check across Stages 01, 03, 06, 07, 09.

### GFX-016: Break foliage card repetition via per-instance rotation, tint jitter, and snow-normal caps (`P2` / `INFO`)

- **Evidence:** `stage-05-clean-vista.png, stage-07-clean-vista.png; src/foliage-cards.js:21-100`
- **Current Limitation:** Crossing foliage cards repeat uniform silhouettes and dark spruce green tones aggressively against white snowfields.
- **Root Cause:** Limited per-instance hue/scale randomization and lacking world-up snow accumulation blend.
- **Recommended Improvement:** Inject per-instance scale jitter (0.75-1.35x), yaw randomization, hue shift, and world-up normal snow frosting in foliage-cards shader.
- **Visual Impact:** Turns repetitive uniform pine stands into organic alpine and temperate groves.
- **Expected Performance Cost:** 0.02 ms in vertex shader.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/foliage-cards.js`
- **Dependencies:** `GFX-015`
- **Acceptance Criteria:** Conifer/spruce canopies show organic height/tint variation and snow-capped upper fronds in Stage 05/09.
- **Regression Risks:** Minimal.
- **Validation Method:** Visual inspection of Stage 05 Frostline groves.

### GFX-021: Author seamless 360deg equirectangular skies and replace polyhedral cloud spheres (`P2` / `WARNING`)

- **Evidence:** `stage-02-clean-vista.png, stage-03-clean-vista.png, stage-01-clean-vista.png; src/mission-sky.js`
- **Current Limitation:** Canal sky tiles a 180deg panel horizontally across 360deg creating a visible mirror seam; Stage 03 horizon renders coarse faceted polyhedral cloud spheres.
- **Root Cause:** Half-sphere sky UV repeat + un-textured IcosahedronGeometry volumetric placeholders.
- **Recommended Improvement:** Render continuous seamless 2:1 equirectangular sky textures combined with layered translucent billboard cloud cards.
- **Visual Impact:** Produces sweeping cinematic horizon continuity with zero sky seam or angular grey cloud blobs.
- **Expected Performance Cost:** +0.15 ms for 8-12 alpha cloud deck quads.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/mission-sky.js`, `dev/atlas_blender/bake_skies_hdr.py`, `src/textures/skies/`
- **Dependencies:** `GFX-004`
- **Acceptance Criteria:** Zero visible vertical wrap seam around full 360deg camera yaw on Stage 02 and zero polygonal cloud spheres in Stage 03.
- **Regression Risks:** Sky exposure must avoid blowing out horizon fog transitions.
- **Validation Method:** 360deg panorama yaw sweep verification.

### GFX-024: Convert milky 4.55m additive shield orb into clean Fresnel hexagonal rim shader (`P2` / `WARNING`)

- **Evidence:** `asset-heli-shield-and-rotors.png, study-03, diag-11; src/view.js:685-713`
- **Current Limitation:** Active shield wraps Niko inside a hazy 4.55m milky cyan sphere dotted with flat circles that washes out airframe detail.
- **Root Cause:** Shallow falloff additive sphere blending filling center pixels with haze.
- **Recommended Improvement:** Replace with steep pow(1.0 - abs(dot(N, V)), 3.8) Fresnel rim + crisp animated hex-ripple pulse restricted to silhouette borders.
- **Visual Impact:** Keeps player aircraft razor sharp while communicating active shield state clearly.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/view.js`
- **Dependencies:** None
- **Acceptance Criteria:** Center shield alpha <= 0.04 over fuselage; crisp bright rim outlines 4.55m perimeter in CAM-HERO-HELI.
- **Regression Risks:** Must remain clearly readable against bright snow and glacier backgrounds.
- **Validation Method:** Side-by-side comparison vs study-03.

### GFX-025: Replace hard floating wireframe danger rings with terrain-conforming projected decals (`P2` / `WARNING`)

- **Evidence:** `stage-05-clean-vista.png, stage-08-clean-vista.png, stage-10-clean-vista.png, diag-10; src/view.js`
- **Current Limitation:** Boss and hazard radius rings render as stark solid-color hovering geometry intersecting slanted rocks and sloped snowbanks awkwardly.
- **Root Cause:** Fixed-elevation torus/ring geometry lacking ground surface projection or soft alpha fade.
- **Recommended Improvement:** Project instanced soft-edged ground hazard decals conforming cleanly to terrain height samples with subtle pulse gradients.
- **Visual Impact:** Integrates combat telegraphs directly onto rocky/snowy terrain without floating UI wires.
- **Expected Performance Cost:** +0.08 ms via instanced decals.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/vfx.js`, `src/view.js`
- **Dependencies:** `GFX-036`
- **Acceptance Criteria:** Hazard rings hug sloped terrain with zero mid-air clipping in Stage 05/08/10.
- **Regression Risks:** Danger boundary readability must remain unmistakable under explosions.
- **Validation Method:** Terrain hazard capture check on Stage 08 and Stage 10.

### GFX-027: Ground searchlight beams and rotor downwash with soft depth intersections (`P2` / `WARNING`)

- **Evidence:** `stage-01-low-hover-closeup.png, stage-03-low-hover-closeup.png, stage-05-clean-vista.png, diag-03; src/vfx.js:215-260`
- **Current Limitation:** Searchlight cones clip cleanly at roofs or float brightly over water while low-hover water/dust wash reads subtly on bright biomes.
- **Root Cause:** Analytical clearance approximation instead of true depth-buffer soft fade (wait-bound by depth feedback loop).
- **Recommended Improvement:** Bind read-only sceneDepthTex into createSearchlightCone and vfx-downwash shaders for smooth soft ground fade + brighter water spray foam rings.
- **Visual Impact:** Anchors hovering helicopters convincingly to rooftop pads and ocean surfaces.
- **Expected Performance Cost:** +0.06 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/vfx.js`, `src/flight-effects.js`, `src/view.js`
- **Dependencies:** `GFX-036`
- **Acceptance Criteria:** Zero sharp searchlight polygon slice lines against angled helipad edges; crisp rotor water spray ripples below 14m.
- **Regression Risks:** Depends on read-only copied depth buffer from GFX-036.
- **Validation Method:** Low-hover closeup inspection on Stage 01 & Stage 03.

### GFX-028: Replace wireframe '*' snowflake sprites and add wet rain puddle specular streaks (`P2` / `WARNING`)

- **Evidence:** `stage-05-clean-vista.png, stage-07-low-hover-closeup.png, diag-07; src/world.js; src/vfx.js`
- **Current Limitation:** Stage 05 renders flat white blocky asterisk '*' characters as snowflakes; Stage 07 roofs exhibit diagonal cross-hatch specular glitches without crisp rain puddles.
- **Root Cause:** Coarse sprite texture / procedural asterisk glyph + rough specular normal derivative artifact on wet roof shader.
- **Recommended Improvement:** Replace asterisk snowflakes with soft radially anti-aliased multi-depth ice crystal bokeh sprites and add world-space FBM puddle roughness masks on Rain rooftops/asphalt.
- **Visual Impact:** Eliminates distracting blocky '*' sprites in Frostline and grounds Rainfall Basin storm wetness.
- **Expected Performance Cost:** +0.10 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/world-themes.js`, `src/environment-surfaces.js`, `src/vfx.js`
- **Dependencies:** `GFX-003`
- **Acceptance Criteria:** Soft circular/bokeh snowfall in Stage 05 and smooth puddle reflection contrast without cross-hatching in Stage 07.
- **Regression Risks:** Snow particle alpha must not dim visibility over bright terrain.
- **Validation Method:** Visual inspection of Stage 05 & Stage 07 captures.

### GFX-030: Consolidate #rescue-strip 18-badge stack and BVI clutter into sleek perimeter telemetry (`P2` / `WARNING`)

- **Evidence:** `stage-01-gameplay-hud.png, stage-04-gameplay-hud.png, diag-12; index.html:111-133; src/flight-hud.css`
- **Current Limitation:** Opaque HUD bars occupy 38.25% of desktop viewport (352,533 px^2 / 921,600 px^2), stacking top header + #rescue-strip (18 status badges + live BVI waveform canvas) + stacked Golden Hour alerts.
- **Root Cause:** Additive DOM badge accumulation inside #rescue-strip without contextual auto-hiding.
- **Recommended Improvement:** Condense top telemetry into a single compact <48px glass strip (Rescued, Cabin pips, Objective, Distance) and surface BVI/subsystem alerts only when active.
- **Visual Impact:** Opens unobstructed sky and horizon headroom for flight situational awareness.
- **Expected Performance Cost:** -0.10 ms DOM paint cost.
- **Implementation Complexity:** `M`
- **Affected Systems:** `index.html`, `src/flight-hud.css`, `src/flight-update.css`, `src/main.js`
- **Dependencies:** None
- **Acceptance Criteria:** Combined opaque desktop HUD area <= 16% of 1280x720 viewport.
- **Regression Risks:** All accessibility ARIA counters and colorblind shape icons must remain preserved.
- **Validation Method:** DOM getBoundingClientRect() layout check in capture_runner.py.

### GFX-031: Auto-fade .flight-shortcuts keycap legend and shrink oversized READY weapon cards (`P2` / `WARNING`)

- **Evidence:** `stage-01-gameplay-hud.png, ui-visor-nvg.png, diag-12; index.html:165`
- **Current Limitation:** Persistent keyboard shortcut matrix overlaps lower-left 3D canvas next to huge boxy READY text billboards, while minimap + radar legend stack extra height at bottom-right.
- **Root Cause:** Permanent display of beginner control legend and oversized status word typography.
- **Recommended Improvement:** Fade .flight-shortcuts cleanly after 8s of active input (toggleable via Help), compact weapon slots into slim icon+key pills, and move radar legend to briefing/pause overlay.
- **Visual Impact:** Frees critical bottom-third 3D visibility over approach pads and hazards.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `index.html`, `src/flight-hud.css`, `src/main.js`
- **Dependencies:** `GFX-030`
- **Acceptance Criteria:** Lower-third HUD bars max height <= 88px on 720p desktop; zero persistent floating keycap legend after 10s.
- **Regression Risks:** Ensure new pilots still see concise onboarding prompt on launch.
- **Validation Method:** Playwright HUD layout telemetry test.

### GFX-032: Refine world-space floating pills and oversized offscreen target arrows (`P2` / `WARNING`)

- **Evidence:** `stage-01-gameplay-hud.png, stage-02-gameplay-hud.png, stage-01-clean-vista.png, diag-12; src/view.js:2910-2958`
- **Current Limitation:** World-space opaque CSS tags and large glowing 3D diamonds/cones compete visually with rescue pads and boss silhouettes.
- **Root Cause:** High-opacity pill badges + solid basic-material marker geometry above sites.
- **Recommended Improvement:** Use translucent reticle-edge ticks with micro range numerals and replace bulky 3D cones/diamonds with grounded SAR flare smoke plumes.
- **Visual Impact:** Preserves clear tactical direction while restoring cinematic 3D clarity.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/view.js`, `src/rescue-labels.js`, `src/flight-hud.css`
- **Dependencies:** None
- **Acceptance Criteria:** Clear silhouette legibility on active rescue sites without opaque box occlusion.
- **Regression Risks:** Colorblind shape coding (circle/square/diamond/triangle) must stay distinct.
- **Validation Method:** Playwright Stage 01 & Stage 06 HUD screenshot review.

### GFX-034: Streamline mobile portrait and landscape HUD + auto-dismiss tutorial card overlap (`P2` / `WARNING`)

- **Evidence:** `ui-mobile-portrait-390x844.png, ui-mobile-landscape-844x390.png; src/mobile-polish.css`
- **Current Limitation:** On mobile viewports, top bars + tutorial card centered right on crosshair + bottom integrity/weapon panels + 4-zone touch buttons cover >55% of playable view.
- **Root Cause:** Desktop weapon/hull boxes render full-size alongside touch joysticks without responsive condensation.
- **Recommended Improvement:** Anchor tutorial prompt cleanly above controls away from center reticle, auto-dismiss after stick movement, and merge hull/weapon counters into slim perimeter arcs on <=844px touch screens.
- **Visual Impact:** Restores clear sightlines around player chopper on phones and tablets.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `M`
- **Affected Systems:** `src/mobile-polish.css`, `src/flight-hud.css`, `index.html`
- **Dependencies:** `GFX-030`
- **Acceptance Criteria:** Mobile HUD + touch controls occupy <=28% viewport with clear center crosshair zone.
- **Regression Risks:** Minimum touch target >=44x44px must be preserved.
- **Validation Method:** Playwright captures at 390x844 and 844x390.

### GFX-035: Scrub banned Unicode long dashes (U+2013 / U+2014) from live UI and model strings (`P2` / `WARNING`)

- **Evidence:** `ui-mobile-landscape-844x390.png, stage-01-gameplay-hud.png, bug-high-effects-landscape-artifact.png, diag-13; src/config.js:37-38`
- **Current Limitation:** Live UI toasts emit literal U+2014 em-dashes ('LEVEL 1 · HARBOR LIGHTS [U+2014] HARBOR WARDEN') and model cards render U+2013 en-dashes ('NC[U+2013]07', 'SF[U+2013]12').
- **Root Cause:** Unchecked dash characters inside config and main toast formatters.
- **Recommended Improvement:** Replace U+2013/U+2014 with clean hyphens ('NC-07', 'SF-12') and colons/pipes in public HUD strings and enforce via automated test.
- **Visual Impact:** Enforces Orion estate house-style typographic discipline across public UI.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/config.js`, `src/main.js`, `index.html`
- **Dependencies:** None
- **Acceptance Criteria:** Zero U+2013/U+2014/U+2015 characters across src/ and index.html.
- **Regression Risks:** Update any exact-string test matching 'NC[U+2013]07'.
- **Validation Method:** Unit regex check across src/ and rendered DOM text.

### GFX-037: Snap autostart camera framing immediately and guard spawn collision damage flash (`P2` / `WARNING`)

- **Evidence:** `stage-01-gameplay-hud.png, stage-04-gameplay-hud.png, stage-10-gameplay-hud.png; src/view.js:1248; src/main.js:1646`
- **Current Limitation:** Direct ?autostart=1 entry initializes camera at y+66 zooming down across terrain fog for ~2s while triggering red #damage-vignette pulse on initial frame.
- **Root Cause:** Menu transition camera offset applied blindly to autostart launches without spawn obstacle grace period.
- **Recommended Improvement:** Initialize chase camera directly on spawn framing when autostart/skip-intro is active and clear hitFlash across initial spawn settle.
- **Visual Impact:** Delivers immediate crisp 3D aircraft framing from frame 1 during instant play and automated QA.
- **Expected Performance Cost:** 0.0 ms.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/view.js`, `src/game.js`
- **Dependencies:** None
- **Acceptance Criteria:** Frame 1 under ?autostart=1 frames player craft and target pad cleanly with hitFlash === 0.
- **Regression Risks:** Preserve smooth fly-in transition when clicking FLY from the Hangar menu.
- **Validation Method:** Playwright ?autostart=1 screenshot check at 500ms settle.

### GFX-038: Generate TEXCOORD_1 lightmap UVs and two-tier LOD meshes for landmarks and architecture (`P2` / `INFO`)

- **Evidence:** `telemetry/asset-inventory.json (glbWithoutTexcoord1: 70/70, 136,254 total tris across 70 GLBs)`
- **Current Limitation:** 0 of 70 GLBs include TEXCOORD_1 for baked architectural bounce/AO, and hero landmarks lack far-distance LOD simplifications.
- **Root Cause:** GLB export scripts strip secondary UV channels and output single-LOD static meshes.
- **Recommended Improvement:** Export packed lightmap TEXCOORD_1 on hero buildings/landmarks plus LOD0/LOD1 chains via meshoptimizer.
- **Visual Impact:** Enables warm architectural AO bounce inside bays/arches without runtime shadow cost.
- **Expected Performance Cost:** -0.25 ms via distance LOD switching.
- **Implementation Complexity:** `M`
- **Affected Systems:** `dev/atlas_blender/common.py`, `dev/atlas_blender/bake_landmarks_crew.py`
- **Dependencies:** `GFX-039`
- **Acceptance Criteria:** Hero monuments & key urban hubs carry valid TEXCOORD_1 and LOD1 <= 40% triangles.
- **Regression Risks:** Slight disk size increase (+15% GLB attributes) mitigated cleanly by meshopt compression.
- **Validation Method:** inspect-assets-and-ktx2.py verifying texcoord1 presence on target hero tier.

### GFX-040: Add automated binary KTX2/GLB and HDR probe CI test gate (`P2` / `INFO`)

- **Evidence:** `tests/ suite (604/604 green yet missed 36 ETC1S ORM maps, 113 raw WebPs, and hdrProbe None)`
- **Current Limitation:** Existing unit suite validates JS logic without inspecting compiled binary KTX2/GLB invariants or shader hooks.
- **Root Cause:** Missing static asset invariant assertions in test suite.
- **Recommended Improvement:** Port inspect-assets-and-ktx2.py assertions into fast Node tests verifying UASTC ORM headers, KTX2 parity, and metric bounds.
- **Visual Impact:** Prevents silent asset compression regressions from landing.
- **Expected Performance Cost:** < 1.5s CI test duration.
- **Implementation Complexity:** `S`
- **Affected Systems:** `tests/`, `dev/`
- **Dependencies:** `GFX-019`, `GFX-020`
- **Acceptance Criteria:** npm test fails immediately if any -orm.ktx2 uses ETC1S or metric invariants break.
- **Regression Risks:** None.
- **Validation Method:** Run npm test with intentional canary violation check.

### GFX-041: Establish deterministic Playwright multi-angle visual regression golden suite (`P2` / `INFO`)

- **Evidence:** `docs/graphics-audit-20261125/harness/capture_runner.py + audit-harness.js`
- **Current Limitation:** No fixed-camera golden SSIM or luminance-DR regression check guards visual releases across all 10 stages.
- **Root Cause:** Ad-hoc per-milestone review scripts replaced per-PR without unified deterministic camera harness.
- **Recommended Improvement:** Promote deterministic CAM-* presets + Rec.709 DR/clipping/row-FFT gates into scheduled CI review.
- **Visual Impact:** Locks studio contrast, clean water clearance, and HUD discipline permanently.
- **Expected Performance Cost:** ~90s headless CI verification step.
- **Implementation Complexity:** `M`
- **Affected Systems:** `dev/`, `tests/`
- **Dependencies:** `GFX-036`, `GFX-040`
- **Acceptance Criteria:** All 10 stage vista/closeup presets pass DR >= 9.0x, clip <= 2.5%, glError === 0.
- **Regression Risks:** Keep real-GPU frame-time benchmarks cleanly separated from SwiftShader visual parity.
- **Validation Method:** Automated Playwright visual gate execution.

## Priority P3 Items (2)

### GFX-026: Add damped hoist cable pendulum lag and SF-12 aerodynamic surface deflections (`P3` / `INFO`)

- **Evidence:** `stage-01-low-hover-closeup.png, asset-plane-kyrie-closeup.png; src/view.js`
- **Current Limitation:** Rescue hoist cables hang stiffly vertical without airspeed drag curves; SF-12 airplane control surfaces remain frozen during banking turns.
- **Root Cause:** Rigid transform attachment without spring-damper kinematics.
- **Recommended Improvement:** Drive 4-segment winch cable curvature from player velocity/wind vector and animate SF-12 elevons/rudder proportionate to turn rate.
- **Visual Impact:** Elevates mechanical liveliness during close-range extraction and airplane dogfights.
- **Expected Performance Cost:** +0.02 ms CPU.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/view.js`, `src/world.js`
- **Dependencies:** None
- **Acceptance Criteria:** Winch trails smoothly backward under lateral flight and snaps smoothly when hovering still.
- **Regression Risks:** Purely visual animation; ensure basket pickup radius calculation stays unmodified.
- **Validation Method:** Motion sequence frame check during moving rescue.

### GFX-042: Add weathered waterline darkening and rooftop grime decal variation (`P3` / `INFO`)

- **Evidence:** `stage-01-clean-vista.png, stage-02-clean-vista.png, stage-07-clean-vista.png; src/foundation-plinths.js; src/facade-surfaces.js`
- **Current Limitation:** Quay walls, concrete bridges, and rooftop decks meet water and HVAC equipment with clean uniform brightness lacking tidal staining or soot grime.
- **Root Cause:** Missing height-based wet tidal band in foundation/terrain shaders.
- **Recommended Improvement:** Darken albedo 35% and drop roughness to 0.18 within 0-1.2m above local waterline; add subtle helipad oil/exhaust scorch decal under H markings.
- **Visual Impact:** Delivers rich lived-in coastal weathering across Harbor, Canal, Islands, and Delta stages.
- **Expected Performance Cost:** +0.02 ms in fragment shader.
- **Implementation Complexity:** `S`
- **Affected Systems:** `src/foundation-plinths.js`, `src/environment-surfaces.js`, `src/facade-surfaces.js`
- **Dependencies:** `GFX-001`, `GFX-014`
- **Acceptance Criteria:** Distinct damp tidal band visible along harbor/canal quays above shoreline water.
- **Regression Risks:** Minimal.
- **Validation Method:** CAM-WATER-01 closeup inspection.
