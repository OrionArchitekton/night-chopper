# 03. Complete Visual Component Audit

**Inspection Basis:** Unmodified `Night Chopper - Afterlight 3D` (`v7.0.0`, `4d15f59`) captured across all 10 stages (`vista`, `closeup`, `boss`, `gameplay-hud`), hangar/settings/briefing UI, mobile portrait/landscape viewports, and 3 hero closeups.

---

## 1. Aircraft, Vehicles & Adversaries

### 1.1 Player Hero Airframes (`NC-07 Sunbird`, `SF-12 Bluejay`)
- **Geometry & Proportions:** `helicopter-niko.glb` (`6.68 x 2.97 x 7.95m`) and `airplane-kyrie.glb` (`8.20m`) exhibit strong silhouette legibility from gameplay angles (`ui-hangar-desktop.png`, `asset-heli-niko-closeup.png`, `asset-plane-kyrie-closeup.png`).
- **`WARNING` Single-Material Merge Downgrade (`GFX-008`):** `optimizeGp01Template()` (`src/gp01-assets.js:106-190`) merges sub-meshes into a single `vertexColors: true` `MeshStandardMaterial` (`roughness: 0.52, metalness: 0.05` player). Close-ups show `NC-07` looking like uniform pale-peach matte plastic and `SF-12` looking like pale cyan clay, lacking clearcoat automotive gloss, metallic engine/skid specular contrast, and dark interior cockpit avionics behind the pale translucent bubble canopy (`asset-plane-kyrie-closeup.png`).
- **`WARNING` Opaque Frozen Rotor Blades (`GFX-023`):** `src/view.js:1674` renders dark rotor blades at `opacity: 0.74` over a faint `rotorBlurDisc` halo (`stage-01-clean-vista.png`, `ui-hangar-desktop.png`, `asset-heli-niko-closeup.png`), breaking motion illusion when airborne.
- **`WARNING` Milky `4.55m` Shield Bubble (`GFX-024`):** `asset-heli-shield-and-rotors.png` shows the additive `4.55m` sphere (`src/view.js:685-713`) veiling the fuselage in hazy cyan opacity with faint circles rather than a sharp edge-only Fresnel shell.
- **`INFO` Secondary Mechanical Animation (`GFX-026`):** Aircraft pitch/bank tilts smoothly, yet landing skids stay rigid, `SF-12` ailerons/elevators never deflect, and hoist cables lack springy pendulum trail lag.

### 1.2 Enemies, Wingmates, Vehicles & Survivors
- **`BLOCKING` Visual Genre Mismatch (`GFX-018`):** Grounded coastal/industrial architecture sits beside retro sci-fi flying saucers (`shield` UFO drones visible in `stage-01`, `stage-02`, `stage-04`, `stage-05`, `stage-06`, `stage-09`, `stage-10`), four-arm quadrotors crowned with unlit glowing cyan pyramids, enemy choppers with solid bright light-blue triangle cones (`stage-01-boss-and-vfx.png`, `stage-06-boss-and-vfx.png`), and opaque purple blocky hull plates (`stage-06-clean-vista.png`).
- **`WARNING` World-to-Aircraft Scale Inversion (`GFX-010`):** `fleet-cutter.glb` (`7.90m` length) is shorter than Niko's helicopter (`7.95m`); `prop-vehicle-sedan.glb` (`3.0m`) looks toy-sized along docks; and `sizeDeckCrew` (`src/view.js:2534-2550`) scales `1.75m` humans up `1.3x-2.8x` (`2.3-4.9m` giants) while rooftop survivors still appear awkward beside giant HVAC boxes and rescue rings (`stage-07-low-hover-closeup.png`).

---

## 2. Environment, Terrain, Water & Architecture

### 2.1 Water, Shores & Maritime Ice
- **`BLOCKING` Checkerboard Water Z-Clipping (`GFX-001`):** Across `stage-01-clean-vista.png`, `stage-03-clean-vista.png`, `stage-05-clean-vista.png`, `stage-07-clean-vista.png`, and `asset-heli-shield-and-rotors.png`, the `96x96` (`10.42m` grid) open water plane (`y=-0.75m`, wave trough `-0.49m` -> `y=-1.24m`) intersects submerged shorelines and the `flood` slab (`y=-0.78m`), stamping glaring diagonal checkerboard cutouts and sawtooth triangles. In `stage-07-clean-vista.png`, an asphalt road ramp drops straight underwater with zero retaining seawall.
- **`BLOCKING` Repeating Polka-Dot Canal Rings (`GFX-003`):** `stage-02-clean-vista.png` and `stage-07-clean-vista.png` exhibit a uniform 2D grid of hollow circular ripple stamps across every meter of water, alongside sharp diagonal `512x288` planar `Reflector` clipping boundaries.
- **`WARNING` Artificial Voronoi Glacier Ice (`GFX-002` / `GFX-017`):** `stage-09-clean-vista.png` covers frozen fjord channels in high-contrast bright white Voronoi web lines rather than stratified sea ice plates and slush.

### 2.2 Terrain, Cliffs, Vegetation & Mountains
- **`BLOCKING` Coarse Non-Indexed Facets (`GFX-002`):** `horizon-perimeter.js` (`9`-sided `createSteppedButteGeometry`, `8`-sided `createIcebergGeometry`) and `world-remaster.js` (`toNonIndexed()`, `share=0.43-0.63`) create razor-sharp flat-shaded triangles across background ridges (`stage-03`, `stage-05`, `stage-06`, `stage-08`, `stage-09`, `stage-10`), angular floating dark rock pancakes (`stage-03`, `stage-01`), and corrugated stepped hills.
- **`WARNING` Rectangular Trench & Stretched Cliff UVs (`GFX-017`):** `stage-04-clean-vista.png` shows a boxy 90-degree rectangular ravine cutout, foreground cliff monolith collision, and vertical UV streaking down sandstone faces. Noticeable symmetrical mirrored rock seams also run vertically down background slopes in `stage-09-boss-and-vfx.png`.
- **`WARNING` Disabled Biome Albedo (`GFX-014`):** `environment-surfaces.js:210-214` sets `applyAlbedo: false`, hiding all 6 Cycles biome albedo textures (`asphalt`, `concrete`, `sandstone`, `snow`, `stone`, `basalt`).
- **`WARNING` Multi-Era Vegetation Mixing (`GFX-015`, `GFX-016`):** `280-tri` polyhedral blob/cone trees (`vegetation-geometry.js`) sit meters away from alpha-tested conifer billboards (`foliage-cards.js`, bypassing KTX2), stick-figure burnt trees (`stage-08`), and flat angular palm planes (`asset-plane-kyrie-closeup.png`).

### 2.3 Urban Architecture, Rooftops & Monuments
- **`BLOCKING` Untextured Cylinders & Overlapping Window Rectangles (`GFX-005`, `GFX-012`):** `stage-06-clean-vista.png` and `stage-06-low-hover-closeup.png` show smooth untextured `CylinderGeometry(4.6, 4.6, 9.3)` castle battlements and legacy flat beige `BoxGeometry` squares hovering directly inside dark texture-mapped Gothic pointed-arch windows (`diag-06`), while `stage-10-boss-and-vfx.png` exposes an untextured hyperboloid cooling tower beside bare beige arch slabs and `stage-08-boss-and-vfx.png` shows giant flat red box tanks.
- **`WARNING` Miniature Landmark & Rooftop Inconsistency (`GFX-009`, `GFX-011`, `GFX-013`):** Urban rescue buildings are squashed at `13x13m` (`world.js:881`); `1,258`-tri hero landmarks (`5.8-8.86m` tall, e.g., `citadel-hero.glb`, snow radar dish floating in `stage-05-clean-vista.png`) read smaller than helicopter scale; and un-textured solid cyan rooftop boxes sit beside detailed Cycles HVAC units (`stage-01`, `stage-03`, `stage-07`, `stage-09`, `stage-10`).

---

## 3. Lighting, Post-Processing, Sky & Atmosphere

- **`BLOCKING` Horizontal Landscape Post-Pass Smear (`GFX-036`):** Under `?highEffects=1&autostart=1` at `1280x720` (`bug-high-effects-landscape-artifact.png`, `stage-01..10-gameplay-hud.png` initial capture) and `844x390`, `sharedDepthUniforms.uDepthTex` creates a WebGL2 read/write depth-attachment feedback loop (`view.js:134,891-926`, `world.js:543`) emitting `~27` horizontal brightness stripes and ghost blur across the entire viewport.
- **`BLOCKING` Double Tone-Mapping (`GFX-006`):** `waterMaterial` (`world.js:795-796`) and `installHeightFog()` (`view.js:88`) run tone-mapping/colorspace macros inside the HDR `RenderPass` fed to `AgXToneMapping` + `OutputPass`.
- **`WARNING` Disabled Software HDR Probe & Sky Decoupling (`GFX-004`, `GFX-007`, `GFX-021`):** `view.js:862` skips `hdrProbe` when `isSoftwareGl` is true without `reviewsHighEffects` (`hdrProbeStatus: None` across all 13 harness telemetry entries); `#ifndef SKY_ENVIRONMENT` decouples sky art from IBL speculars; `canal` tiles a 180deg panel twice; `stage-03-clean-vista.png` shows faceted polyhedral cloud spheres on the horizon.
- **`WARNING` Snow/Glacier Whiteout Compression (`GFX-022`):** `HemisphereLight(2.2)` + `Fill(1.2)` + dense `FogExp2` (`0.0058-0.0083`) flatten `Stage 05 Frostline` down to **`1.92x` dynamic range** (`meanLum 0.536`) and push `Stage 09 Polar Crown` to **`meanLum 0.644` with `2.87%` clipped whites**.

---

## 4. Visual Effects & Destruction

- **`BLOCKING` Flat Paper-Cutout Magma Cones (`GFX-029`):** Inside the central caldera of `stage-10-clean-vista.png`, volcanic fire renders as flat unshaded orange geometric spikes hovering over a flat dark octagonal floor.
- **`WARNING` Hard Telegraph Wires, `*` Snowflakes & Uncompressed Flipbooks (`GFX-020`, `GFX-025`, `GFX-028`):** Boss danger zones draw bright hard wireframe circles floating above uneven rock; `stage-05` & `stage-09` draw flat white blocky `*` snowflake sprites (`stage-05-clean-vista.png`); 6-way VFX flipbooks remain uncompressed WebP (`64 MiB` VRAM each) lacking KTX2 companions; rotor downwash surface rings faintly register at low hover (`GFX-027`).

---

## 5. UI, HUD, Modals & Presentation

- **`WARNING` Desktop & Mobile HUD Intrusion (`GFX-030`, `GFX-031`, `GFX-032`):** While the Hangar deck typography (`ui-hangar-desktop.png`, `FlightDisplay` + `Orbitron`/`mono` aesthetic) is sleek, active gameplay HUD leaves `38.25%` (`352,533 px^2 / 921,600 px^2`) covered across stacked opaque cards (`hud-top`, `rescue-strip` with 18 sub-badges + `BVI` wave canvas, persistent `.flight-shortcuts` keycap ribbon overlapping bottom-left terrain, chunky `READY` weapon billboards, radar + legend). On `390x844` mobile portrait (`ui-mobile-portrait-390x844.png`) and `844x390` landscape (`ui-mobile-landscape-844x390.png`), HUD bars + 4-zone touch controls + centered tutorial popup occupy `>55%` of the frame.
- **`WARNING` Settings Modal Footer Clipping (`GFX-033`):** `ui-settings-modal.png` clearly shows `"Visual quality"` horizontally sliced underneath the sticky `BACK TO HANGAR` action bar at `1280x720`.
- **`WARNING` Spawn Camera & Damage Flash (`GFX-037`):** Direct `?autostart=1` entry starts the camera at `y+66` zooming down through fog while triggering `#damage-vignette` red perimeter borders before settle (`stage-01/04/07/09/10-gameplay-hud.png`).
- **`WARNING` Live Typography Dash-Ban Violation (`GFX-035`):** In-game strings render literal `U+2014` (`"LEVEL 1 · HARBOR LIGHTS [U+2014] HARBOR WARDEN..."`) in HUD toasts and `U+2013` (`"NC[U+2013]07"`, `"SF[U+2013]12"`) in model headers (`src/config.js:37-38`), violating Orion estate long-dash style rules.
