# Material evaluation against main 21efbc3

## Confirmed source problems

1. The facade color atlas and its generated PBR channels described different objects. The albedo has vertical corrugations at ten-pixel intervals; the former normal map used horizontal sinusoidal ribs. Brick courses, panel seams, window frames, and the low transverse window rail also used different positions. The generated channels ignored the color atlas's four-pixel extruded gutters. Lighting therefore highlighted relief that did not line up with the visible construction.
2. A single metalness scalar of 0.14 covered masonry, glass, paint, zinc, and fan housings. A reflective material model cannot distinguish those surface types if they all receive the same parameters.
3. Unlit glass emitted blue light. This flattened its distinction from the actual illuminated interiors and diminished the role of reflected scene light.
4. The ground, roof, road, shoreline edge, and sidewalk normal maps repeated by the UV coordinates of a unit box. The boxes are instanced at very different dimensions. A pore or slab consequently changed size with the dimensions of the building or ground tile.
5. The sculpted terrain overlay sits at y=1.065 above the underlying world slabs. In Harbor, Neon, and Rainfall its material used the stone PBR pattern, which produced conspicuous embossed masonry across the visible hardstanding. Fixing the hidden slab material alone did not change those foreground pixels. This was confirmed in the first actual baseline/candidate render comparison.
6. Surface polish globally changed roughness and capped metalness after materials were authored. This also multiplied roughness-map values by the global wetness factor, making an already glossy material more glossy and overriding per-surface physical choices.

## Implemented

- Rebuilt facade normal, roughness, metalness, and emission channels against the original 120px tile content coordinates, gutter extrusion, and bottom-up texture convention. Normal gradients clamp at tile boundaries.
- Added per-pixel metalness: brick and glass are dielectrics; zinc and exposed hardware respond as metal; coating remains paint.
- Kept illumination inside the actual lit window panes. Unlit glass receives scene lighting and reflections.
- Applied world-space planar UVs to the existing instanced ground, roof, road, edge, and sidewalk batches across all districts. Texture scale is specified in metres.
- Added a generated weathered concrete diffuse texture to the hardstanding and sidewalks in Harbor Lights, Neon Crossing, and Rainfall Basin. This is a project asset used during rendering, not a picture presented as gameplay. Full prompt/provenance is in `WEATHERED-CONCRETE-ASSET.md`.
- Gave concrete fine pore/aggregate normal variation and matte dry roughness. Corrected the visible sculpted terrain overlay as well as the underlying slabs: four-metre UV scale, 0.16 normal strength, nonmetallic response, and neutral concrete vertex tint. Existing wet surface masks can reduce roughness locally.
- Reduced facade zinc rib relief, raised its roughness to 0.65–0.71 and reduced metalness to 0.38 to represent salt-oxidized roofing and control the broad specular highlight.
- Preserved authored mapped materials from the global polish override. Every added texture remains owned by its world/material disposal path; there is no persistent GPU cache.

## Cost and validation

The changes add no geometry and no draw calls. Facades add one metalness texture sampler and one 512px RGBA map. Concrete is a 1254px WebP (596,246 bytes) shared by the two applicable material batches within a world. Sampling and texture residency costs still need measurement on the target GPU; unchanged draw count is not proof of unchanged frame time.

Focused material/environment tests cover flight-contract preservation, geometry bounds, graphics tiers, missing shader-hook fallback, color-space conventions, painted window-rail emission alignment, dielectric/metal separation, authored-map preservation, and exactly-once release of all four facade channels. Additional tests cover the visible urban overlay’s physical texture scale, shallow normals, asynchronous readiness, and stale-load prevention when the parent remaster disposes the material. A direct byte-array comparison against the untouched main snapshot confirmed unchanged terrain positions, vertex normals, and index arrays in every mission. GPU shader compilation and visual acceptance belong to the integrated rendered review.

## Remaining visual limits

These changes correct material response but cannot turn box silhouettes into scanned architecture. The facade albedo remains a compact hand-painted atlas with 120px usable detail per tile. Hero landmarks still need their own material treatment, silhouettes, scale-specific detail, contact shading, and consistent scene lighting. The procedural normal maps are authored approximations, not measured surface geometry. The generated concrete texture is a diffuse material asset; no photogrammetric accuracy is claimed.
