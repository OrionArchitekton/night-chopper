# 04. Level-by-Level Visual Scorecards & Art Direction Briefs

**Scope:** All 10 campaign missions (`01 Harbor Lights` through `10 Stormbreak Caldera`) evaluated at deterministic gameplay camera angles (`vista`, `closeup`, `boss`) plus live `gameplay-hud`.

---

## Stage-by-Stage Visual Scorecard Matrix

| Stage | Map | Scene Telemetry (`calls / tris`) | Mean Lum / DR | Visual Score | Core Identity Verdict |
| :--- | :--- | :--- | :---: | :---: | :--- |
| **01 Harbor Lights** | `harbor` | `525` calls / `531,820` tris | `0.320` / `3.85x` | **5.8 / 10** | Best foreground storefronts undercut by shoreline Z-clipping (`GFX-001`), tiny `7.9m` cutter (`GFX-010`), UFO drones |
| **02 Neon Crossing** | `canal` | `365` calls / `557,932` tris | `0.314` / `5.47x` | **6.1 / 10** | Strongest nocturnal contrast (`5.47x`) & interior windows, broken by polka-dot circular canal ripples (`GFX-003`) & 180deg sky repeat |
| **03 Afterlight** | `islands` | `493` calls / `405,572` tris | `0.319` / `2.77x` | **4.9 / 10** | Moody twilight ruined by open-bay water checkerboard patches, polyhedral mountain triangles, & chunky cloud blobs |
| **04 Ember Ridge** | `canyon` | `231` calls / `220,329` tris | `0.474` / `2.42x` | **4.6 / 10** | Boxy 90deg canyon pit, stretched vertical wall UVs, `applyAlbedo:false` flat tan surfaces, low `2.42x` dynamic range |
| **05 Frostline** | `snow` | `433` calls / `522,164` tris | `0.536` / **`1.92x`** | **4.1 / 10** | Severe whiteout compression (`1.92x` DR), faceted low-poly ridge walls, floating radar dish, `*` wireframe snowflakes |
| **06 Dawn Citadel** | `citadel` | `510` calls / `452,854` tris | `0.466` / `2.47x` | **4.5 / 10** | Sharpest multi-era clash: bare `CylinderGeometry` towers & floating beige window slabs pasted over Gothic arches |
| **07 Rainfall Basin** | `rain` | `473` calls / `488,650` tris | `0.388` / `3.28x` | **4.0 / 10** | Heavy flood-slab Z-fighting checkerboard across roads/channels, polka-dot water floor, flooded street ramps with zero retaining walls |
| **08 Wildfire Reach** | `wildfire` | `379` calls / `252,865` tris | `0.390` / `2.52x` | **5.0 / 10** | Warm smoky dusk spoiled by corrugated staircase slope stripes, zigzag river bands, stick trees, & flat red fuel tanks |
| **09 Polar Crown** | `glacier` | `394` calls / `436,043` tris | **`0.644`** / `2.83x` | **4.3 / 10** | **`2.87%` clipped whites**, glowing Voronoi web glacier ice, `8`-sided prismatic icebergs, mirrored mountain UV seam |
| **10 Stormbreak Caldera** | `volcano` | `127` calls / `186,373` tris | `0.367` / `3.25x` | **4.8 / 10** | Evocative obsidian basalt ruined by flat paper-cutout orange magma cones inside the crater, smooth playdough rim, bare cooling tower |

---

## Individual Mission Art Audits & Direction Briefs

### 01. Harbor Lights (`SOUTH QUAY / 22:14`)
- **Evidence:** [diag-01](./evidence/annotated/diag-01-harbor-water-clipping.png), [stage-01-clean-vista](./evidence/raw/stage-01-clean-vista.png), [stage-01-low-hover-closeup](./evidence/raw/stage-01-low-hover-closeup.png), [stage-01-boss-and-vfx](./evidence/raw/stage-01-boss-and-vfx.png)
- **Intended Identity:** Wet twilight commercial port with sodium dock lamps, harbor cranes, moving patrol tug (`4.6 m/s`), and coastal patrol ambiance.
- **Strengths:** Readable 3x2 Cycles interior rooms on foreground brick offices; warm amber dock beacons contrasting steel-navy shadows.
- **Realism Gaps:** `10.42m` ocean grid Z-clips along seawalls & diagonal reflection edge; `fleet-cutter.glb` (`7.90m`) reads smaller than `NC-07` (`7.95m`); oversized grey boulders line quays; bare silhouette towers in distance lack window variation; UFO shield drones & solid cyan wings (`stage-01-boss-and-vfx`) fracture tone.
- **Revised Art Direction & Signature Moment:** Elevate seawall coping `+0.9m` above max wave trough with darkened wet tidal bands; triple patrol ship & cargo warehouse proportions; make the rescue boat extract **illuminated by panning harbor gantry searchlights reflecting cleanly across dark oil-sheen swells** (`study-01` prototype).
- **Implementation Path:** Fix `GFX-001`, `GFX-010`, `GFX-013`, `GFX-018`, `GFX-036`.

### 02. Neon Crossing (`CANAL DISTRICT / 23:06`)
- **Evidence:** [diag-02](./evidence/annotated/diag-02-canal-backdrop-and-reflections.png), [stage-02-clean-vista](./evidence/raw/stage-02-clean-vista.png), [stage-02-boss-and-vfx](./evidence/raw/stage-02-boss-and-vfx.png)
- **Intended Identity:** Wet midnight industrial-transit metropolis split by shipping canals, arched elevated railway viaduct, and bright sodium/cyan lighting.
- **Strengths:** Highest dynamic range in the campaign (`5.47x`); steel truss bridge + moving elevated train create authentic vertical urban framing.
- **Realism Gaps:** Repeating circular polka-dot ring grid blankets the entire canal water floor; diagonal planar reflector seam tears at bridge pier shadows; `180deg` sky tiles twice horizontally; miniature train width vs helicopter.
- **Revised Art Direction & Signature Moment:** Replace dot-ring water with directional multi-octave FBM dark mirror swells catching crisp `1024px` bridge/train reflections; illuminate viaduct trusses with alternating cool/amber clearance strobes as the skytrain passes underneath `Crosswind`.
- **Implementation Path:** `GFX-003`, `GFX-021`, `GFX-009`, `GFX-018`.

### 03. Afterlight (`OFFSHORE ISLANDS / 00:42`)
- **Evidence:** [diag-03](./evidence/annotated/diag-03-islands-foliage-and-shoreline.png), [stage-03-clean-vista](./evidence/raw/stage-03-clean-vista.png), [stage-03-low-hover-closeup](./evidence/raw/stage-03-low-hover-closeup.png)
- **Intended Identity:** Stormy midnight volcanic archipelago dotted with offshore wind turbines, power substations, and rugged surf coasts.
- **Strengths:** Deep indigo/slate palette (`DR 2.77x` base silhouette potential) with glowing amber substation & `FARP` pads guiding navigation cleanly.
- **Realism Gaps:** Open bay water shows multiple floating checkerboard patches; background peaks are low-poly faceted triangle walls next to giant coarse polyhedral grey cloud spheres; flat dark pancake rocks spot beaches; untextured geodesic dome & substation pylons sit beside detailed rooftop props.
- **Revised Art Direction & Signature Moment:** Carve continuous sloping bathymetry under water (`>= 0.7m` clearance at bay depth); replace polyhedral cloud balls with backlit storm cloud cards flashing lightning from horizon behind turning wind turbines.
- **Implementation Path:** `GFX-001`, `GFX-002`, `GFX-015`, `GFX-021`, `GFX-027`.

### 04. Ember Ridge (`COPPER BASIN / 16:48`)
- **Evidence:** [diag-04](./evidence/annotated/diag-04-canyon-faceted-buttes.png), [stage-04-clean-vista](./evidence/raw/stage-04-clean-vista.png), [stage-04-low-hover-closeup](./evidence/raw/stage-04-low-hover-closeup.png), [stage-04-boss-and-vfx](./evidence/raw/stage-04-boss-and-vfx.png)
- **Intended Identity:** Golden-hour arid copper quarry terraces & sandstone mesas spanned by steel catwalk bridges.
- **Strengths:** Quarry crane (`ridge-cargo`) and sandstone aqueduct arches (`stage-04-boss-and-vfx.png`) establish strong industrial-desert scale concepts.
- **Realism Gaps:** Straight 90-degree rectangular trench walls with stretched vertical UVs; foreground rock monolith blocks `35%` of vista camera; `applyAlbedo: false` strips sandstone color contrast; low `2.42x` dynamic range washes foreground and horizon into flat beige-peach (`meanLum 0.474`).
- **Revised Art Direction & Signature Moment:** Author smoothly indexed tiered sandstone strata (`study-02` model) binding `biome-sandstone-albedo` + vertical triplanar projection + `3.5:1` low-elevation sunset shadow relief carving deep amber crevices across quarry ramps.
- **Implementation Path:** `GFX-002`, `GFX-014`, `GFX-017`, `GFX-022`.

### 05. Frostline (`GLACIER RESEARCH LINE / 04:27`)
- **Evidence:** [diag-05](./evidence/annotated/diag-05-snow-haze-and-contrast.png), [stage-05-clean-vista](./evidence/raw/stage-05-clean-vista.png), [stage-05-boss-and-vfx](./evidence/raw/stage-05-boss-and-vfx.png)
- **Intended Identity:** Pre-dawn blue-hour alpine research fjord bisected by an elevated steel railway and avalanche snowfields.
- **Strengths:** Elevated railway fjord crossing creates clear navigational landmarking.
- **Realism Gaps:** **Worst dynamic range in the game (`1.92x`)**: bright hemisphere fill + grey fog turn peaks, ground, and buildings into monochrome chalk; faceted low-poly mountain triangles wall in the horizon; a giant radar dish floats over ridges (`top center-left`); blocky white snow capsule lumps litter asphalt crosswalks; coarse white `*` wireframe asterisk sprites fake falling snow; bay water leaks checkerboard triangles behind the bridge.
- **Revised Art Direction & Signature Moment:** Drop hemisphere fill to `0.50`, paint cool cobalt twilight shadow sides against crisp warm pre-dawn peach ridge rims (`DR >= 9x`), anchor the dish onto a concrete radar bunker plinth, and frame the arctic train punching orange headlamps through swirling volumetric valley drift mist.
- **Implementation Path:** `GFX-022`, `GFX-002`, `GFX-001`, `GFX-011`, `GFX-028`.

### 06. Dawn Citadel (`CROWN ISLAND / 05:46`)
- **Evidence:** [diag-06](./evidence/annotated/diag-06-citadel-primitive-cylinders.png), [stage-06-clean-vista](./evidence/raw/stage-06-clean-vista.png), [stage-06-low-hover-closeup](./evidence/raw/stage-06-low-hover-closeup.png), [stage-06-boss-and-vfx](./evidence/raw/stage-06-boss-and-vfx.png)
- **Intended Identity:** Sunbreak over an ancient radial stone fortress & civic plazas converted for emergency evacuation.
- **Strengths:** Radial promenade plan and arched central pavilion outline a unique level silhouette distinct from Harbor/Canal grids.
- **Realism Gaps:** Smooth untextured `CylinderGeometry` towers (`world-themes.js:180`); **legacy cream `BoxGeometry` window squares hovering straight inside dark Gothic arch textures (`stage-06-low-hover-closeup.png`)**; flat grey/teal rooftop boxes; asphalt roads slicing raw across stone plazas; `citadel-hero.glb` scaled sub-9m beside polyhedral trees; purple blocky hull plates on Daybreak (`stage-06-clean-vista.png` right).
- **Revised Art Direction & Signature Moment:** Unify citadel masonry using Cycles beveled ashlar stone towers & crenellated parapets (`applyAlbedo: true`), replace asphalt cuts across the keep with damp cobblestone paver strips, and backlight rising dawn sunbeams across central vaulted arches.
- **Implementation Path:** `GFX-005`, `GFX-012`, `GFX-011`, `GFX-013`, `GFX-018`.

### 07. Rainfall Basin (`DELTA WORKS / 07:12`)
- **Evidence:** [diag-07](./evidence/annotated/diag-07-rain-flood-checkerboard.png), [stage-07-clean-vista](./evidence/raw/stage-07-clean-vista.png), [stage-07-low-hover-closeup](./evidence/raw/stage-07-low-hover-closeup.png)
- **Intended Identity:** Storm-swept hydroelectric flood basin & inundated industrial delta factories under heavy downpour.
- **Strengths:** Massive concrete spillway dam (`top-left stage-07-clean-vista`) establishes heroic scale potential.
- **Realism Gaps:** **Worst water geometry score (`4.0/10`)**: `flood` slab (`y=-0.78m`) clips through ocean wave troughs (`-1.24m`), filling foreground channels with rectilinear black/blue checkerboards and sawtooth edges; repeating polka-dot rain circle grid blankets the entire basin; asphalt streets slope straight underwater with zero guard barriers; diagonal cross-hatch specular artifact appears on wet rooftops (`stage-07-low-hover-closeup.png`).
- **Revised Art Direction & Signature Moment:** Drop submerged delta channels to `-1.5m` with concrete culvert embankments, animate turbulent spillway foam plunging off the upper hydro gates, and turn flat rain puddles into anisotropic wind-blown ripples reflecting warm floodlights.
- **Implementation Path:** `GFX-001`, `GFX-003`, `GFX-028`, `GFX-006`.

### 08. Wildfire Reach (`CINDER FOREST / 09:08`)
- **Evidence:** [diag-08](./evidence/annotated/diag-08-wildfire-smoke-and-embers.png), [stage-08-clean-vista](./evidence/raw/stage-08-clean-vista.png), [stage-08-boss-and-vfx](./evidence/raw/stage-08-boss-and-vfx.png)
- **Intended Identity:** Ash-choked morning timber basin riven by active forest firefronts, burnt snags, and timber depot rescue stations.
- **Strengths:** Warm amber-smoky sky atmosphere & active smoke columns create compelling emergency mood.
- **Realism Gaps:** Zigzag flat geometric orange fissures along the river gully; staircase-corrugated terrain normal stripes across burned hillsides; stick-figure bare `Y` burnt trees; two flat red box fuel tanks (`stage-08-boss-and-vfx` right) next to smooth faceted background peaks; forward tonemapping clips fire bloom luminance.
- **Revised Art Direction & Signature Moment:** Repair single-pass HDR bloom (`GFX-006`) so ember canopies glow with warm orange under-lighting on drifting smoke columns, replace corrugated slope terraces with displaced basalt-ash soil, and add textured charred snag trunks + industrial cylindrical tank manifolds.
- **Implementation Path:** `GFX-006`, `GFX-002`, `GFX-005`, `GFX-015`, `GFX-029`.

### 09. Polar Crown (`ARCTIC RING / 12:36`)
- **Evidence:** [diag-09](./evidence/annotated/diag-09-glacier-facets-and-probe.png), [stage-09-clean-vista](./evidence/raw/stage-09-clean-vista.png), [stage-09-low-hover-closeup](./evidence/raw/stage-09-low-hover-closeup.png), [stage-09-boss-and-vfx](./evidence/raw/stage-09-boss-and-vfx.png)
- **Intended Identity:** High-latitude glacial lagoon & ice-shelf observatory under harsh midday polar glare and blizzard gusts.
- **Strengths:** Lagoon + truss railway bridge + arctic shelf color triad has clean compositional potential.
- **Realism Gaps:** **Brightest & most clipped level (`meanLum 0.644`, `2.87%` clipped whites, `DR 2.83x`)**: frozen lagoon looks like bright white Voronoi soap-bubble webs between `8`-sided polygonal grey iceberg blocks; mirrored mountain texture symmetry line cuts vertically down center peaks (`stage-09-boss-and-vfx.png`); grey untextured cone spikes pierce through rooftop edge (`stage-09-low-hover-closeup.png`); HDR IBL probe disabled on software captures.
- **Revised Art Direction & Signature Moment:** Replace `8`-sided prism blocks and Voronoi webs with fractured multi-shelf tabular bergs (`>=24` verts creased), sub-surface glacier blue absorption (`#185b7a`), non-mirrored mountain rock blending, and controlled AgX snow exposure (`meanLum <= 0.46`, `<0.8%` clip).
- **Implementation Path:** `GFX-002`, `GFX-007`, `GFX-017`, `GFX-022`.

### 10. Stormbreak Caldera (`BASALT CALDERA / 17:58`)
- **Evidence:** [diag-10](./evidence/annotated/diag-10-volcano-and-boss-vfx.png), [stage-10-clean-vista](./evidence/raw/stage-10-clean-vista.png), [stage-10-low-hover-closeup](./evidence/raw/stage-10-low-hover-closeup.png), [stage-10-boss-and-vfx](./evidence/raw/stage-10-boss-and-vfx.png)
- **Intended Identity:** Erupting obsidian basalt caldera at ash-stained sunset, crowning the campaign finale against `Tempest`.
- **Strengths:** Strong dark obsidian-vs-magma color theme and multi-tiered industrial intake station silhouette (`West Transfer Hall`).
- **Realism Gaps:** **Cardboard triangle fire spikes** in center caldera (`stage-10-clean-vista.png`) hovering inside a smooth clay-maroon rim and flat octagonal floor; bright wireframe danger rings; jagged spiky brown mountain teeth (`stage-10-low-hover-closeup.png`); untextured polygonal cooling tower cylinder & solid flat beige window arch plates (`stage-10-boss-and-vfx.png`).
- **Revised Art Direction & Signature Moment:** Replace cardboard fire wedges with glowing crust-cracked animated magma pool shaders + rising soft-depth Mantaflow ash & ember plumes illuminated dynamically from below (`multiLightRig` `#ff5a22` intensity `12.0` -> real HDR bloom!), framed by fractured columnar basalt ridges.
- **Implementation Path:** `GFX-029`, `GFX-006`, `GFX-002`, `GFX-005`, `GFX-012`, `GFX-025`.
