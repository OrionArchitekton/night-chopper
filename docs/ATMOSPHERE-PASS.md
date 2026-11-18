# Ten-mission landscape and sky pass

This branch is stacked on rendering candidate `8c6cf22edee19424a0ca7ee5ffa5d081b471611c`. It isolates the surrounding landscape and visible sky while the accepted candidate is being played on target hardware. Merge, production deployment, and hardware acceptance remain separate from creating this source candidate.

## Why the previous scenery still looked artificial

Actual stock-camera renders exposed three prominent problems. Most missions shared a generic enclosing mountain ring, so coastal water, river valleys and volcanic terrain had weak geographic identity. Several older decorative mountain builders used large flat-shaded triangles or seven-sided cones, which remained conspicuous even with better material lighting. The procedural sky lacked the cloud structure needed to establish distance and believable weather.

The first scenery preview also exposed mistakes in this pass: the new Stormbreak rim became an enclosing wall, and some inner landscape skirts rose too uniformly. Those were corrected using the same camera and world-space raycasts. Ember's distant peaks competed with its cliff town, so only that distant decorative contour was lowered and reshaped. A later actual render showed that smooth alpine normals alone left a clay-like surface. The correction adds photographic mineral detail to explicitly masked natural surfaces while preserving the surrounding architecture. Camera, fog, and exposure were not adjusted to conceal these issues.

## Art changes

| Mission | Surrounding geography | Visible sky |
| --- | --- | --- |
| Harbor Lights | Coastal headlands and substantial open sea | Broken marine blue-hour cloud |
| Neon Crossing | River valley with wooded escarpments | Navy twilight cloud and cirrus |
| Afterlight | Separate basalt islands and offshore stacks | Moonlit maritime cloud banks |
| Ember Ridge | Eroded mesas, benches, drainage cuts and a lower distant escarpment | High-desert cloud and cirrus |
| Frostline | Layered alpine ridges, snowfields and forest line | Winter frontal cloud deck |
| Dawn Citadel | Limestone coastal terraces and smoother distant mountain surfaces | Warm high cloud |
| Rainfall Basin | Folded forest uplands around a broad delta | Layered storm shelf |
| Wildfire Reach | Asymmetric ridges and patchy burn scars | Smoke-filtered dusk |
| Polar Crown | Glacial horns, troughs and smooth snow/rock ridge surfaces | Alpine ice cloud |
| Stormbreak Caldera | Broken caldera rim, three outlets and separate volcanic vents | Ash-veiled cloud layers |

The ten image assets are generated photographic-style **LDR backgrounds**. They are not calibrated HDRIs or volumetric clouds. Their actual native resolution is 1774 × 887; reduced variants are 1280 × 640. All twenty variants together occupy 889,032 transfer bytes. Full provenance and exact prompts are in [SKY-ATLAS-ASSETS.md](SKY-ATLAS-ASSETS.md).

## Rendering boundaries and cost

The new photograph is compiled only into the visible sky shader. The previous PMREM inputs, mission light profiles, exposure, fog, shadows and water-light settings remain unchanged. A planar water reflection can naturally show the new visible background. The sky adds no draw call or render pass, but it adds a resident texture and sampling work; zero frame-time impact is not claimed.

One selected sky texture is retained, plus at most one current pending request. Mission changes restore the proper fallback immediately, stale callbacks cannot repaint a later mission, and replaced/discarded textures are disposed. Same-mission quality changes retain the current image while the replacement loads. Estimated RGBA8 storage with mipmaps is about 8.00 MiB at full resolution or 4.17 MiB for the reduced image, excluding CPU storage and driver overhead.

The shared horizon stays outside radius 150 m, with its outer limit at 350 m. Its two existing High meshes still contain 19,136 triangles; Performance retains one 8,832-triangle mesh. The material/texture ownership and quality toggles stay in the existing scenery system. The adjacent alpine smoothing uses existing material batches. Frostline adds 8,904 authored triangles on High (8,946 on Performance); Polar adds 7,028 on High (7,110 on Performance), with no extra material or draw in either mission. Final attribute-buffer sizes, including the explicit terrain/snow masks, are recorded in the geometry evidence. Rendered totals can include these triangles again in reflection/shadow passes and are recorded separately. Ember's distant escarpment retains its 2,640 triangles and exact horizontal footprint. Its near cliff output is preserved.

Frostline, Polar and Citadel reuse the existing 768 × 768 mineral photograph through a terrain-only mask in their existing solid material. World-space triplanar sampling uses neutral luminance at 12 m and 39 m scales, preserving each mission's authored colors. Snow suppresses rock contrast and relief. Unmasked buildings, rails and props retain their original diffuse and roughness path. This adds one selected texture (about 3.00 MiB RGBA with mipmaps) and shader sampling work in those missions; it adds no new bitmap to the build and no render pass. The existing image is 214,692 transfer bytes. Readiness, failure, cancellation, context recovery and final disposal remain explicit.

## Gameplay isolation and verification

The independent audit compares each mission's obstacles, base, rescue sites, roads, radar land, runway and metadata against the exact baseline. It compares both aircraft's initialized simulation state, status/navigation getters, rescue altitude and lock rules, collision probes and RNG continuation. Scenery construction, quality changes and disposal are checked for mutation. Existing camera and update methods retain their original function sources.

Run the verification from the project root, with an exact baseline checkout available:

```bash
npm test
npm run build
node dev/audit-atmosphere-invariance.mjs --baseline ../atmosphere-baseline --candidate . --output ../atmosphere-evidence/gameplay-invariance.json
node dev/build-lifelike-review.mjs . ../atmosphere-evidence/candidate-web
```

The development review's **Capture ten missions** control renders actual game scenes at a fixed pose, time, viewport, quality and aircraft. Every PNG is paired with a receipt recording asset readiness, errors, source commit, a hash of actual production inputs, camera pose, renderer identity and workload counts. A batch stops if readiness, viewport, source, visibility or persistence fails. Dirty work is identified as dirty rather than presented as an exact commit.

Software-WebGL renders verify appearance and shader execution. They do not establish RTX 5060 frame times, input feel or completed gameplay. The separate target-hardware playtest owns those observations. The source and packaged candidate can be reviewed without replacing that running instance.

## Remaining visual limits

Buildings, aircraft silhouettes, vegetation, foreground terrain and gameplay hazard geometry retain the existing style. The round polygonal storm/whiteout forms in some missions are gameplay signals and remain intact. Static photographic clouds provide distant structure but do not supply cloud parallax, evolving volume or calibrated illumination. These are explicit limits of this isolated pass; the foreground world and gameplay can be advanced in their own next round.
