# 07. Professional Art Direction Proposal: Afterlight Tactical Nocturne

**Target Identity:** Cohesive AAA-indie Search-and-Rescue Flight Action  
**Visual Pillar:** *"Precision Coastal-Alpine Emergency Operations Under Dramatic Twilights"*  
**Baseline Preservation:** Retains Niko (`NC-07 Sunbird`, amber-coral SAR livery) and Kyrie (`SF-12 / NC-07 Bluejay`, ice-cyan livery), top-down-angled tactical readability, and fast arcade-sim combat responsiveness.

---

## 1. Visual North Star & Genre Cohesion

**Current Identity Tension:** Night Chopper mixes crisp modern Cycles architectural interiors (`Harbor Lights`, `Neon Crossing`) with arcade polyhedral trees, toy-scaled boats, and retro flying-saucer UFO enemies (`shield` drones).  
**Proposed Identity ("Afterlight Tactical Nocturne"):** Anchor the entire visual language in **grounded near-future civil defense and heavy rotorcraft rescue** (referencing the clear silhouette legibility of *Strike* series heli action combined with the atmospheric dusk realism of * Ace Combat 7* / *Stormworks* weathered industrial twilight).

- **Grounded Adversary Silhouettes (`GFX-018`)**: Retire saucer/UFO geometry and solid cyan fuselage cones; redesign aerial interceptors, shield projectors, and bosses as coherent **twin-ducted tiltrotors, heavy gunships, and armored gimballed UAV platforms** sharing gunmetal titanium, hazard striping, and warm amber/magenta optic emitters.
- **Architectural Believability**: Every rescue site should read immediately as a real structure with functional purpose (harbor pilot station, concrete hydro lockhouse, rugged mountain repeater, timber fire lookout, arctic rail depot).

---

## 2. World Metric Law (`1 World Unit = 1.0 Meter`)

All future environment and prop authoring MUST adhere to strict metric proportions relative to `helicopter-niko.glb` (`7.95m` fuselage / `8.7m` rotor span):

| Asset Class | Current Span (`4d15f59`) | Target Studio Span | Visual Readability Rule |
| :--- | :--- | :--- | :--- |
| **Player Helicopter (`NC-07`)** | `6.68 x 2.97 x 7.95 m` | `8.4 m` rotor span, `7.95 m` length | Keep current size as hero focal anchor; increase secondary surface fidelity (`GFX-008`) |
| **Survivors / Deck Crew** | `1.75 m * (1.3-2.8x)` = **`2.3-4.9 m`** | **`1.80 m` fixed (`1.0x`)** + high-vis SAR strobe & flare smoke | Identify crew via orange strobe vest + tall green/amber smoke plume, NOT giant human scale (`GFX-010`) |
| **Patrol / Rescue Vessels** | `7.90 m` (`fleet-cutter.glb`) | **`22-28 m` length**, `5.5 m` beam, `6.5 m` bridge height | True 3:1 length ratio vs rotorcraft; clear stern helideck with `10m` clearance (`GFX-010`) |
| **Urban Mid-Rise Buildings** | `13 m x 13 m` (`6-10 m` tall) | **`18-32 m` footprint**, `14-42 m` varied heights | Clear 2-to-8 story cityscape hierarchy so helicopter flies *between* skyscrapers cleanly (`GFX-009`) |
| **Terrain Hero Landmarks** | `5.8-8.86 m` (`1,258` tris) | **`24-45 m` tall monuments** (`6k-14k` tris) | Landmarks anchor sightlines across the entire map rather than blending into sidewalk props (`GFX-011`) |
| **Vehicles (Sedan/Van/Truck)** | `3.0 m` (`prop-vehicle-sedan`) | **`4.5 m` sedan / `5.8 m` van / `9.5 m` fire tender** | True automotive width along `7m`-wide two-lane asphalt carriageways (`GFX-010`) |

---

## 3. Material & Surface Response Standards (Linear PBR)

Every rendered surface falls into one of six calibrated PBR material classes under single-pass **AgX Tone Mapping (`exposure: 1.08`)**:

1. **Painted Aviation Clearcoat (`NC-07`, `SF-12`, Boss Hulls)**: `baseColor` high-saturation SAR coral-orange (`#d45a33`) / cerulean (`#469eb5`), `metalness: 0.18`, `roughness: 0.34`, `clearcoat: 0.78`, `clearcoatRoughness: 0.14`, subtle panel-line AO darkening (`+0.15` crevice roughness).
2. **Brushed Titanium & Exhaust Mechanics**: `metalness: 0.85`, `roughness: 0.28-0.42`, warm heat-tint anisotropy on turbine exhaust shrouds.
3. **Tinted Recessed Cockpit Glass**: `baseColor: #0a1822`, `metalness: 0.08`, `roughness: 0.05`, `clearcoat: 1.0`, `opacity: 0.52`, revealing emissive interior avionics MFD (`#6af0c8`) and pilot helmet silhouette inside.
4. **Weathered Masonry & Concrete Quays**: `metalness: 0.02`, `roughness: 0.80-0.94`, triplanar/blended Cycles albedo (`applyAlbedo: true`), darkened wet tidal waterline `0-1.2m` above sea level (`roughness: 0.18` in Rain/Harbor).
5. **Natural Rock, Snow & Basalt Strata**: `metalness: 0.0`, `roughness: 0.88-0.96` (`0.42` specular rim sheen on glacier ice); vertex-blended horizontal geological strata + crevice AO multiplying cavity crevices down to `0.45`.
6. **Natural Water Surface**: Deep absorption palette calibrated per biome, `Schlick Fresnel (F0 = 0.02)` reflecting 360deg equirectangular sky IBL directly, smooth dual-octave FBM capillary normals (zero tiled circle rings), and alpha-blended shoreline foam ribbon.

---

## 4. Lighting, Exposure & Color Script

Replace washed-out `HemisphereLight(2.2)` + `Fill(1.2)` parity across maps with a disciplined **Key-to-Fill Architectural Lighting Formula**:
- **Key Directional Sun / Moon**: Intensity `2.6 - 3.6`, low dramatic elevation (`14deg - 32deg`) casting long readable shadows (`2048px` CSM across `280m` frustum) to sculpt canyon terraces, snow drifts, and rooftop HVAC silhouettes.
- **Hemisphere Sky/Ground Fill**: Intensity clamped to `0.45 - 0.72` (never >`0.85` even on snow) so shaded valleys retain `3.5:1 - 6.0:1` luminance contrast vs sunlit ridges.
- **Rim / Backlight Separation**: Opposite-azimuth cool/warm directional fill clamped at `0.35 - 0.55` strictly for aircraft edge separation.
- **Linear Fog Discipline**: Switch close-range exponential fog curves or lower `FogExp2` density (`0.0020 - 0.0042` max) paired with **altitude-attenuated aerial perspective** so tall towers emerge crisply while distant horizon mountains fade smoothly into the 360deg equirectangular sky dome.

### Biome Color & Contrast Targets

| Stage | Biome / Time | Sky Zenith | Horizon Glow | Key Light | Accent Light | Target Dynamic Range (`P95/P05`) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **01** Harbor Lights | Maritime Dusk (`22:14`) | `#091828` Deep Navy | `#df8e5a` Dock Amber | `#ffd4a8` (`3.0`) | `#50d6c2` SAR Cyan | `>= 12x` |
| **02** Neon Crossing | Midnight Rain Canal (`23:06`) | `#060f1c` Midnight Slate | `#1c4a6b` Sodium Mist | `#8cc8ff` (`2.6`) | `#ff9248` Neon Orange | `>= 14x` |
| **03** Afterlight | Moonlit Atoll Storm (`00:42`) | `#0b1224` Indigo Storm | `#5f4b78` Violet Break | `#c8d6ff` (`2.8`) | `#6ff7b2` Beacon Mint | `>= 11x` |
| **04** Ember Ridge | Copper Canyon Sunset (`16:48`) | `#182034` Cobalt | `#f07e3c` Copper Flare | `#ffb466` (`3.5`) | `#72e8ff` Convoy Beacon | `>= 11x` |
| **05** Frostline | Pre-Dawn Blue Hour (`04:27`) | `#0d1d30` Arctic Slate | `#7aa4bf` Ice Pink-Blue | `#ffe4ce` (`2.9`) | `#ff9e52` Rail Lantern | `>= 9x` (fix whiteout) |
| **06** Dawn Citadel | Golden Break (`05:46`) | `#182940` Steel Blue | `#f5b873` Amber Sunbreak | `#ffd799` (`3.4`) | `#56f0c6` Gate Strobe | `>= 12x` |
| **07** Rainfall Basin | Overcast Industrial (`07:12`) | `#111d22` Storm Teal | `#4a6b6e` Mist Horizon | `#bdd6dc` (`2.4`) | `#ff8c44` Flood Sodium | `>= 10x` |
| **08** Wildfire Reach | Smoke-Choked Morning (`09:08`) | `#1c1412` Char Umber | `#e05a28` Crown Ember | `#ffaa64` (`3.1`) | `#ffe078` Ash Bloom | `>= 13x` |
| **09** Polar Crown | High-Latitude Glare (`12:36`) | `#12304d` Glacial Cobalt | `#a4d9ef` Ice Mist | `#fff2e2` (`3.2`) | `#ff6b4a` Arctic Flare | `>= 9x` (fix cyan wash) |
| **10** Stormbreak Caldera | Eruption Ash Twilight (`17:58`) | `#101018` Ash Obsidian | `#d94824` Caldera Glow | `#ff9658` (`3.2`) | `#ff5a22` Magma Up-Bounce | `>= 15x` |

---

## 5. Aircraft, Rotor & Shield Design Standards

- **Dynamic Motion-Blurred Rotor Assembly (`GFX-023`)**: Below 40% spool (`parked`/`startup`), render crisp swept composite blades. Above 70% flight RPM, cross-fade opaque geometry down to `opacity <= 0.12` while driving a custom dual-ring shader disc (`radial motion blur + orange/white safety tip stripes + dynamic specular anisotropy`).
- **Tactical Rim Shield (`GFX-024`)**: Replace the milky `4.55m` translucent sphere with an inward-facing/rim-only `pow(1.0 - abs(dot(N, V)), 3.2)` hexagonal phase-grid shader (`center opacity <= 0.03`, crisp `0.65` rim edge pulsing only on hit impact).
- **Grounded Searchlight Volume (`GFX-027`)**: Pair the Fresnel ground gobo circle (`src/view.js:634`) with a soft depth-faded volumetric shaft (`smoothstep` depth intersection so cones never slice sharply through angled rooftops).

---

## 6. Diegetic VFX & Uncluttered Tactical HUD Proposal

- **VFX Physicality**: Decode Mantaflow 6-way smoke/explosion atlases into GPU-compressed **UASTC KTX2**, copy depth prior to transparent passes so every smoke puff and fire cloud computes soft depth-faded terrain intersections without feedback artifacts, and emit rotor downwash surface rings exclusively where altitude clearance `< 18m` cleanly matches world surface elevation.
- **Clean 3-Cluster HUD (`<= 16%` Desktop Screen Footprint)**:
  1. **Top-Left Compact Mission Strip**: Callsign badge, `0/N` rescued + cabin slot pips, single compact objective line + distance arrow (`< 48px` height). Retire persistent `BVI` wave canvas & stacked status tags into contextual pulse pills shown only on state change.
  2. **Bottom-Left Hull & Countermeasure Pod**: Minimal numeric hull + boost bar + 4 sleek icon counters (`Rockets`, `Shield`, `Flare`, `Coolant`) omitting giant `"READY"` typography billboards (`18px` bold condensed monospace -> `11px` clean indicator pills). Auto-fade `.flight-shortcuts` after `8s` of flight input.
  3. **Bottom-Right Tactical Radar (`168x136px`)**: Crisp vector icons directly on the dark radar glass; move legend to Pause/Briefing screen rather than cluttering live flight space.
- **Unified Diegetic World Indicators**: Replace oversized floating HTML world pills (`RESCUE · 90 M`) and 3D cyan triangle cones with compact diamond/circle perimeter ticks + clean ground SAR smoke flares (`#52f0a8` open rescue, `#ffb648` locked, `#56b8ff` Base H) and scrub every `U+2013`/`U+2014` character from live HUD strings.
