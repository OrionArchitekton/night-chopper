# Night Chopper: Afterlight 3D

A browser 3D arcade rescue-action game built for Niko and Kyrie. Originally rebuilt from Night Chopper as a modular Three.js WebGL 2 experience, **Version 7.0.0** delivers the complete Afterlight transformation across ten signature missions, tactical search-and-rescue (SAR) cabin extraction, branching Rank-3 Specialist Keystones, an offline hybrid Opus acoustic bank, KTX2 Basis Universal GPU textures, and split-chunk cold startup under 250 ms.

## What Changed in Version 7.0.0

- **Tactical SAR Multi-Seat Extraction**: Both Helicopter (`4` base cabin seats, up to `6`) and Airplane (`4` base Skyhook harnesses, up to `6`) board grouped crisis shelters (`1-3` evacuees per shelter, preserving all **75 campaign survivors** across Stages 1-10 without repetitive single-stop fatigue). Offload at Home Base, captured Forward FARPs, Stage 1 Coast Guard Cutter, Stage 3 Lifeboat Station, or via mid-air **Wingmate Rescue Relay** (`[G]`) across all 10 stages. Rookie remains forgiving with zero cargo-inertia penalty.
- **Smart Collective Altitude Assist & Flight Ergonomics**: Gentle altitude contour assist (`src/smart-flight.js`, toggleable in Settings) glides smoothly toward rescue hover/skyhook heights and always yields immediately to manual `R` / `F`, mouse-wheel trim, or touch `UP` / `DOWN` controls. Helicopter ground-effect cushion, airplane coordinated banking, and soft arena perimeter pressure complete the feel pass.
- **Interlocking Tactical Subsystems & Ten Interactive Bosses**: Destroying `radar` stations suppresses SAM locks for 45s and opens radar-sealed LZs; destroying `capacitor` pylons clears Grid Blackout barriers or drops boss hardpoint shields by 35%; destroying `flak` batteries clears high-altitude `> 24m` danger zones; clearing rail/convoy barricades unblocks stranded rescue routes. Every stage features a telegraphed boss fight (`Harbor Warden`, `Crosswind`, `Blackout`, `Ridgekeeper`, `Whiteout`, `Daybreak`, `Downpour`, `Firebrand`, `Borealis`, `Tempest`), `1.35s` spinning enemy crash spirals, and a `42ms` boss-armour break hitstop.
- **Tactical Diorama Visual Overhaul**: Batched `InstancedMesh` beveled foundation plinths + multiply contact-AO skirts (`G-01`), continuous outer terrain relief and horizon collars (`G-02`), 3-tier value contrast + hero/evacuee/boss Fresnel rim lighting (`G-03`), stochastic dual-tap hex-tiling removing periodic ground repetition (`G-04`), animated shoreline surf foam + vessel wakes + wind-swayed foliage (`G-05`), and clean single-exit `missionSkyRadiance` shaders with `HDRLoader` IBL probes.
- **Hybrid Acoustic + Procedural 4-Bus Audio Engine**: `15` offline-generated CC0/1st-party Opus `.ogg` cues (`412,144` bytes total, `-2.17 dBFS` peak headroom) decoded lazily after first user gesture (`0` pre-gesture audio network calls or `AudioContext`s), routed through independent `Master`, `Music`, `SFX`, and `Ambience` buses with `-3 dB` / `-5 dB` warning sidechain ducking and midrange `500 Hz-2.2 kHz` pocket clarity.
- **Rank-3 Specialist Keystones, Save v7 & Storm Surge Mode**: All four upgrade tracks (`Armor`, `Cannons`, `Rotor`, `Rockets`) expand from `max: 2` (`8` ranks) to `max: 3` (`12` total ranks through Stage 10 victory), unlocking two swappable Specialist Keystones per track in the Hangar plus **Storm Surge** elite remix mode (`+35%` score bonus, stronger winds, denser SAM corridors, armored bosses). Legacy `v3`, `v4`, and `v6` local saves and exported JSON backups migrate forward to `v7` without losing unlocked stages, records, or legacy track aliases (`cannon -> guns`, `bay -> rockets`).
- **Performance & Compatibility**: Vite chunk splitting cuts initial Hangar JS from `626.27 kB` gzipped to **`147.65 kB` gzipped** (`index` + `game-shared`, lazy-loading `view`, `world-scenery`, and `vendor-three`), dropping cold `1280x720` menu interactivity from `20.76 s` to **`222 ms`**. `138` compressed KTX2 Basis Universal textures (`/ktx2/*.ktx2` + `/basis/basis_transcoder.{js,wasm}`) load on WebGL 2 with transparent `.webp` fallback, and `?renderer=2d` (or hardware without WebGL 2) runs cleanly on the Canvas2D compatibility renderer.

## Play & Controls

Choose Niko / Sunbird or Kyrie / Bluejay, Helicopter (hover + winch) or Airplane (continuous forward flight + Skyhook), difficulty (`Rookie`, `Pilot`, `Ace`), Tactical Mod, Risk Modifier, and Mode (`Campaign`, `Night-Shift`, `Daily`, `Storm Surge`).

| Level | Map | Survivors | Shelters | Boss | Key Set-Piece & Challenge |
| --- | --- | ---: | ---: | --- | --- |
| 1 | Harbor Lights | 3 | 3 | Harbor Warden | Interactive Hot Launch onboarding, radar jammer, cutter offload |
| 2 | Neon Crossing | 4 | 4 | Crosswind | Runaway Express train, rail blockade demolition, crossing traffic |
| 3 | Afterlight | 5 | 5 | Blackout | Grid Blackout event, Capacitor restore vs Stealth Lifeboat Station |
| 4 | Ember Ridge | 6 | 5 | Ridgekeeper | Copper gorge radar corridor (`> 22m` ceiling), industrial convoy |
| 5 | Frostline | 7 | 6 | Whiteout | Swinging alpine cableway gondola, north-south train, whiteout fronts |
| 6 | Dawn Citadel | 8 | 6 | Daybreak | Outer seawall breach, terraced citadel defenses, multi-wing escort |
| 7 | Rainfall Basin | 9 | 6 | Downpour | Spillway flood-gate surge timer, boat loop, lightning cells |
| 8 | Wildfire Reach | 10 | 6 | Firebrand | Advancing fireline, `[V]` coolant/retardant drops, tender escort |
| 9 | Polar Crown | 11 | 6 | Borealis | Icebreaker convoy cut, EMP blackout storm rings, Borealis gunship |
| 10 | Stormbreak Caldera | 12 | 7 | Tempest | Three-phase volcanic evacuation finale, ash storms, mass extraction |

### Controls

| Control | Action |
| --- | --- |
| `WASD` / Arrow keys (Helicopter) | Fly in any direction; release to hover and auto-winch over green zones |
| `A` / `D` or Left / Right (Airplane) | Bank and turn |
| `W` / `S` or Up / Down (Airplane) | Airspeed throttle |
| `R` / `F` or Mouse Wheel | Climb / descend / altitude trim |
| Mouse + `LMB` / `Space` | Manual aim and cannon fire (`Space` adds target assist) |
| `E` / `RMB` | Guided rocket salvo |
| `Shift` / `Q` / `X` / `V` | Boost / Emergency Shield / Flares / Coolant or Supply Drop |
| `G` / `B` / `N` / `C` | Wingmate Relay (`G`), Wingmate Doctrine (`B`), NVG Visor (`N`), Camera (`C`) |
| `1` / `2` | Select dynamic branching radio objective |
| `Esc` / `P` / `M` | Pause / Mute (`M`) |
| `?renderer=2d` | Force Canvas2D compatibility renderer via URL query string |

Touch devices receive a 4-zone ergonomic layout (`>= 44x44px` hit targets for stick, vertical climb/descend, tactical flares/shield/relay, and boost/rocket/fire) with portrait and landscape safe-area spacing.

## Progress, Saves & Graphics Recovery

Saves (`night-chopper-afterlight-3d-v1` + `-backup` in `localStorage`) track per-craft/difficulty campaigns, Score/Wing medals (`30` wings total), Rank-3 track upgrades, Specialist Keystones, Storm Surge clears, Audio bus volumes, and Smart Altitude settings (`SAVE_SCHEMA_VERSION = 7`). Portable JSON export/import in Settings validates every record and confirms before overwriting local state. On WebGL `webglcontextlost` -> `webglcontextrestored`, flight pauses safely with held inputs cleared and recovers cleanly without requiring reload.

## Development & Verification

Requires Node.js `v22.12+` (`v22.22.0` pinned in `.nvmrc`; verified on both `v22.22.0` and `v24.22.1`). Zero runtime dependencies beyond `three`.

```sh
npm ci
npm run dev
npm test                    # 604/604 unit & invariant tests (Node 22 & Node 24)
node tests/campaign-smoke.mjs  # 60/60 full-campaign simulations (3 difficulties x 2 aircraft x 10 stages)
npm run build               # Vite production build -> dist/
```

## Documentation & Release Artifacts

- Transformation Specification: [`specs/afterlight-transformation-spec.md`](./specs/afterlight-transformation-spec.md)
- Executive Release Report (16 sections): [`docs/game-transformation/release-report.md`](./docs/game-transformation/release-report.md)
- Verbatim Source Audit: [`docs/game-transformation/source-audit.md`](./docs/game-transformation/source-audit.md)
- Audit Recommendation Disposition Matrix: [`docs/game-transformation/recommendation-coverage.md`](./docs/game-transformation/recommendation-coverage.md)
- Audio License & Provenance: [`public/licenses/AUDIO-PROVENANCE.md`](./public/licenses/AUDIO-PROVENANCE.md)

## Third-Party Notices

Three.js (`three` MIT License), Basis Universal WASM transcoder (`Apache 2.0`), and Open Sans fonts (`Apache 2.0`) carry notices under `public/licenses/`. All gameplay code, 3D procedural/baked geometry, textures, music themes, and Opus/Web Audio assets are original or locally baked CC0/1st-party assets bundled inside `dist/` with zero external runtime calls.
