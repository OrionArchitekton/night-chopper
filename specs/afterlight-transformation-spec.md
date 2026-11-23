# Night Chopper: Afterlight 3D - Full-Game Transformation Spec

> Authoritative target repository: `OrionArchitekton/night-chopper` (`/home/orion/src/play/night-chopper`)
> Baseline commit: `7888eb61a77068c2a54c932ab8377a852d2f757c` (`PR #32`)
> Scope: Complete transformation across core rescue/extraction gameplay, flight feel, all-10 multi-phase bosses, Tactical Diorama rendering, hybrid acoustic audio, all-10 reimagined missions, Tier-3 branching specialist progression, post-campaign Storm Surge replay, stage code-splitting, briefing shader prewarming, and KTX2 GPU texture compression.

## 1. Transformation Pillars

1. **Core Loop Transformation (Tactical SAR Extraction & Aircraft Differentiation)**
   - Limited cabin/skyhook capacity (`4` seats/harnesses base, upgradeable to `5-6`) with visible occupancy pips and sequential boarding (`~0.6s` per survivor).
   - Multi-survivor crisis shelters (`1-3` evacuees per site) preserve the exact **75 campaign survivors** (`[3, 4, 5, 6, 7, 8, 9, 10, 11, 12]`) while reducing repetitive single-stop fatigue across Stages 4-10 (`5-7` sites per stage).
   - Helicopter: precision winch hover, ground-effect cushion, Hot LZ / Forward FARP / Coast Guard Cutter offload, extraction chain multiplier (`1.0x -> 4.0x`).
   - Airplane: continuous forward banking flight, trailing Skyhook harnesses, low-pass Runway/FARP chute drops AND dynamic mid-air Wingmate Rescue Relay handoffs across all 10 missions, plus `[V]` Tactical Supply/Retardant Pod drops.
   - Interlocking battlefield subsystems: destroying `radar` suppresses SAM lock (`45s`) and opens radar-sealed LZs; destroying `capacitor` weakens boss relay pylons (`-35%` HP) and restores blackout power; destroying `flak` clears `> 24m` ceiling locks; destroying rail/route barricades unblocks stalled rescue vehicles.
   - Smart Collective Altitude Assist (`src/smart-flight.js`): gently contours toward beacon/LZ/terrain height without fighting manual `R`/`F`, mouse-wheel trim, or touch altitude controls.

2. **Tactical Diorama Afterlight Visual Direction**
   - Unlock brittle SHA-256 terrain vertex hashes (`ember-horizon.test.mjs`, `citadel-landscape.test.mjs`, `foreground-terrain-vegetation.test.mjs`) and enforce geometric navigability + surface invariants (`src/geometry-invariants.js`).
   - **G-01**: Batched `InstancedMesh` beveled Foundation Plinths + multiply-blended soft Contact AO ground skirts around buildings, landmarks, and towers (`src/foundation-plinths.js`).
   - **G-02**: Deeper continuous heightfield relief outside flat pads and welded horizon fog transitions (`src/terrain-mesh.js`, `src/horizon-landscape.js`).
   - **G-03**: Strict 3-tier luminance value budget (`0.06-0.42` cool ground/facades, `0.35-0.65` warm interactive zones, Fresnel rim-lighting and `> 1.15` HDR emissives on player, threats, and survivors for `>= 3.5:1` silhouette contrast) (`src/tactical-diorama-lighting.js`).
   - **G-04**: Stochastic dual-tap UV blending + macro world-space weathering splat eliminating `512px` periodic ground tiling (`src/environment-surfaces.js`).
   - **G-05**: Animated shoreline surf foam, shallow Beer-Lambert depth tint, V-ribbon boat wakes, and vertex wind sway on foliage (`src/world.js`, `src/district-water.js`, `src/foliage-cards.js`).

3. **Hybrid Acoustic + Procedural Soundscape**
   - Offline physically-modeled CC0/1st-party `.ogg` Opus multi-samples (`<= 1.6 MiB`) loaded lazily post-gesture (`src/audio-samples.js`), layered with Web Audio blade-slap/pitch/throttle modulation.
   - 4-bus mixer (`Master`, `Music`, `SFX`, `Ambience`), `-3 dB / -5 dB` sidechain warning ducking, midrange `500 Hz - 2.2 kHz` pocket de-masking, and distance lowpass + stereo panning (`src/audio.js`).

4. **Ten Signature Missions, Tier-3 Specialist Progression & Performance**
   - Stage 3 (*Afterlight*) serves as the vertical slice (`Grid Blackout` power drop -> searchlight/capacitor tactical choice -> Lifeboat Station forward extraction -> Blackout boss).
   - Every mission `1..10` delivers a distinctive set-piece and interactive multi-phase boss encounter (`Harbor Warden`, `Crosswind`, `Blackout`, `Ridgekeeper`, `Whiteout`, `Daybreak`, `Downpour`, `Firebrand`, `Borealis`, `Tempest`).
   - Expand upgrade tracks from `max: 2` to `max: 3` (`12` total ranks across all 10 stages) with swappable Tier-3 Branching Specialist Keystones, safe save migration (`v3/v4/v6 -> v7`), and post-campaign **Storm Surge** replay mode.
   - Stage code-splitting (`<= 350 kB` gzipped initial Hangar boot), briefing-hidden `renderer.compileAsync()`, KTX2 Basis Universal GPU textures for VFX/facade/foliage atlases (`public/ktx2/`), and static `BatchedMesh`/`InstancedMesh` consolidation.

## 2. Hard Invariants
- Preserve `75` total campaign evacuees (`[3, 4, 5, 6, 7, 8, 9, 10, 11, 12]`).
- Preserve `world.test.mjs` single-dispose (`1` dispose event per resource across `dispose(); dispose();`), land-support, and tall-collider clearance (`>= 10.4m` base, `>= 12.4m` pickup sites).
- Zero network fetches in headless Node tests (`tests/terrain-mesh.test.mjs` fetch mock contract).
- Zero runtime dependencies beyond `three`.
- Preserve `public/atlas-bake-manifest.json` integrity and `public/licenses/` provenance.
- Zero em (`\u2014`), en (`\u2013`), or horizontal-bar (`\u2015`) dashes in public/newly authored docs, commits, or PR metadata.
