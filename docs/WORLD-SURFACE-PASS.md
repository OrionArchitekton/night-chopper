# Foreground surfaces, terrain transitions and mission lighting

This pass stacks on the ten-mission landscape/sky revision `4e67d81db5dbd122dcdf2f4b5a34ef1655453feb`. It develops the visible world without changing mission rules, camera behavior or flight geometry. The photographic sky assets from that revision remain unchanged.

## Why the world still looked synthetic

Ordinary facade texture fragments stretched their material grain to the dimensions of each wall or roof. Some glass panes carried painted diagonal reflections. Authored Citadel stone, metal and cloth shared generic surface treatment. Broad ambient/opposing fill and an additive ground-fog term weakened shape and contact separation. Trees used uninterrupted spheres or cones. Several of these weaknesses remained visible even after the surrounding landscape and sky gained detail.

## Changes

| Area | Implementation | Boundary |
| --- | --- | --- |
| Ordinary facades | Metre coordinates for each atlas material; protected, feature-aware filtering; pane-only view-dependent room shading; reveal and foundation shading | Exact original positions, normals, UVs and indices; one existing draw and atlas set |
| Authored buildings | Explicit masonry, brick, concrete, painted metal, steel, timber and fabric semantics where appropriate | Existing colors, layout, dimensions and gameplay colliders retained |
| Architectural edges | Closed 44-triangle inward chamfers replace 108-triangle rounded boxes where bevels were already enabled | Original box bounds retained; no new collision geometry |
| Trees | Unequal broadleaf clusters and gapped conifer branches; snow follows branch tops | Existing placement, random sequence and tree envelope retained |
| Ground | World-scale mineral, soil, sediment, vegetation and snow cover; dampness follows actual water height | All ten terrain position, normal and index buffers remain exact |
| Lighting | Lower opposing fill; restrained mission-specific key, hemisphere and environment energy; cloud-aware water glint | Key direction, complete shadow camera volume and camera/simulation code retained |
| Fog | Bounded height-dependent optical depth replaces the additive ground pool | Uses the existing fog uniforms; no new render target or pass |

The visible LDR sky and the analytic environment probe remain separate. The probe uses the mission's coherent radiance profile; the LDR sky artwork is not treated as a calibrated HDR light source.

## Decisions made from actual renders

Two implementation choices were rejected during the native review:

- Smaller shadow offsets produced curved interference bands on Harbor's quay and striping on Afterlight surfaces. The original depth bias `-0.0006` and normal bias `0.12` were restored. A controlled Harbor render changed only those offsets and removed the artifact.
- Uniform atlas-detail fading erased roof seams that were still resolvable across the roof. Siding and zinc now use the footprint across the seams, and roofing has feature-specific thresholds. Glass keeps its protected original sampling path. No additional texture or geometry was needed.

The new unlit pane treatment is intentionally restrained. The nearest authored rescue buildings' broad emissive window bands still use their inherited shading; this pass does not claim detailed interiors there.

## Ownership and cost

Facade metadata adds 16 bytes per vertex, or 54,144–560,896 bytes per mission. It adds no facade triangles, draws, textures or bitmap assets. Shader arithmetic changes, so unchanged draw counts are not a GPU-time guarantee.

Concrete, masonry and brick share a mission-owned 1,254-square mineral image already in the repository. When a mission newly requests it, estimated decoded RGBA plus mip storage is 8,384,072 bytes. Natural terrain borrows the existing alpine map where present; borrowers are released before the map owner. Elsewhere the terrain owns the existing 768-square mineral map. No global texture cache is introduced.

Remaster pine geometry adds 528–1,040 High-tier triangles in the five missions with those pines, without adding their draw calls. Low keeps its original remaster visibility. Ordinary trees also use the new crowns. Frostline's 13 branch-snow caps add 364 triangles and one ordinary-world draw. Final submission costs must be read from matched render receipts, including shadow/reflection/compositor passes.

Image success, failure, cancellation, context recovery and final owner release are distinct states. A context rebuild retains decoded source images; final disposal cancels late callbacks and releases owned resources.

## Verification

```sh
npm test
npm run build
node dev/audit-world-invariance.mjs --baseline ../night-chopper-atmosphere --candidate . --output ../world-evidence/gameplay-invariance.json
node dev/build-lifelike-review.mjs . ../world-evidence/candidate-web
```

The independent audit compares all ten world contracts, both aircraft, 4,800 real input ticks, active checkpoints, random continuation, terrain buffers, ordinary instance placement and Citadel collider assembly/removal. It also checks every inherited FlightView method and constructor for exact preservation. The old Citadel test now freezes shape/color/tier and complete natural-surface attributes separately from the explicitly authorized shelter material classification.

The render harness records source identity, production-input hash, asset readiness, actual renderer identity, camera/pose/time, runtime shader errors, texture states and actual lighting values. High software WebGL renders exercise the shader path; they do not establish RTX 5060 frame rate or completed gameplay. The production build has no forced software effects or local capture endpoint.

The separate Rainfall bloom-finite-texel fix in PR #15 applies cleanly to this source: `initPostProcessing` is untouched here. This pass does not include or supersede that sibling fix.

## Remaining visual ceiling

The strongest remaining limits are authored shapes: simplified skyline blocks, cranes/ships, large planar rock silhouettes, dark clustered tree crowns and flat emissive rescue windows. Surface work helps material consistency, but those forms still read as a stylized game. The next large visual gain requires richer reusable hero geometry and vegetation assets with suitable LODs, assessed in moving flight. Shadow-map coverage/resolution and material filtering must be evaluated together on the physical GPU before raising detail budgets. The current LDR skies also cannot supply measured high-dynamic-range reflections.

## Integration

Keep this as a reviewable stacked branch until the rendering candidate and landscape/sky base are accepted. A merge or deployment is a separate operation. The active 5060 playtest is unaffected by this isolated checkout. Rollback is the parent landscape/sky revision; no save format or asset migration is required.
