# Night Chopper: Afterlight 3D

A browser 3D arcade search-and-rescue action game built for Niko and Kyrie. **Version 9.0.0-rc** builds a hardened local two-player co-op experience (Dual Wingman & Pilot/Gunner, aligned camera-relative steering, shared 22 m cutter/Home rescues, symmetric sibling revive, dynamic seat setup with live input highlight & seat swap, exact-once Twin Salvo, sim-time idle escort, and an optional Harbor Lights paired team rescue) atop **Version 8.0.0**'s ten distinct biome missions, tactical multi-seat SAR extraction, linear AgX HDR + depth-isolated rendering pipeline, `271` Basis Universal KTX2 textures + `85` quantized Cycles GLBs, hybrid `CC0-1.0` Opus + procedural adaptive score, and `SAVE_SCHEMA_VERSION = 7` local-save compatibility.

## What Changed in Version 8.0.0 (Complete Studio Transformation)

- **Unified Campaign Pacing, 10 Realized Set-Pieces & Co-Pilot Agency (`GAME-01..GAME-26`)**:
  - Production `missionOverhaul: true` campaign architecture verified across `60/60` full-campaign sorties and `20/20` post-campaign **Storm Surge** sorties (`0` Frame-1 sling-load hijacks, `>= 5.0m` safe altitude corridors across all 10 stages, and unified `SortieDirector` enforcing `maxConcurrentCrises = 1` with `>= 18s` crisis spacing).
  - Realized physical 3D set-pieces and live `#mission-mechanic-card` telemetry across all 10 missions: Stage 1 frictionless Hot Launch & offshore Coast Guard Cutter, Stage 2 `1.45x` Runaway Express Skytrain & East Viaduct rail barricade, Stage 3 Grid Blackout capacitor grid & Lifeboat Cutter, Stage 4 `< 22m` canyon radar ceiling & armored ore convoy, Stage 5 swaying Frostline cableway gondola, Stage 6 ashlar bastion breach, Stage 7 rising `1.5m -> 9.5m` 3D floodwater crest, Stage 8 `[V]` coolant firebreaks & Fire Tender escort, Stage 9 safe low-lagoon EMP counterplay & icebreaker convoy, and Stage 10 three-phase volcanic caldera evacuation.
  - All **8 Rank-3 Specialist Keystones** fire bespoke tactical procs, `SF-12` fixed-wing sorties gain `>= 25 m/s` FARP flyover capture and Fulton Skyhook snatch passes, Niko (`SUNBIRD`) and Kyrie (`BLUEJAY`) swap asymmetric pilot/wingmate roles with `[G]`/`[B]` 3D intercept & guardian passes, and **Family Co-Pilot Assist Mode** (`Infinite Lives`, `Calm Hazards`, `Auto-Guard`, `Steady Gondola`, `Winch Assist`) makes every stage welcoming without diluting veteran `Ace` or `Storm Surge` mastery.
- **Linear HDR Post-Processing, 1:1 Metric Diorama & 271-KTX2 Asset Pipeline (`GFX-001..GFX-042`)**:
  - `SceneDepthRenderPass` isolates opaque depth writes from read-only `sceneDepthTexture` consumers (`SOFT_DEPTH_PARS_GLSL` searchlights, smoke, explosions, and rotor downwash), feeding unclipped linear HDR into `UnrealBloomPass` and a single `AgXToneMapping` `OutputPass` (`?highEffects=1` supported in production builds).
  - Enforced `1:1` metric world proportions (`1.80m` waving evacuees, `22.4-24.0m` rescue cutters, `4.54-9.48m` street vehicles, `24-38m` sculpted `LOD0`/`LOD1` hero landmarks across all 10 biomes), multi-slot `GP01` clearcoat/metal/cockpit PBR, swept flight-RPM rotor blur discs, `3.8`-power Fresnel hex-rim shields, terrain-conforming 3D boss danger decals, FBM shoreline/canal water with `1024px` layer-culled planar reflections, and balanced Snow/Glacier tonal contrast.
  - `85/85` quantized indexed GLBs (`47` carrying `TEXCOORD_1` UV2s, `0` runtime `toNonIndexed()` expansions) and `271/271` KTX2 GPU textures (`147` lossless-channel `UASTC` + Zstd including `100%` of ORM maps, `124` `ETC1S`, `209` duplicate WebPs pruned from `dist/`) verified by `dev/validate-assets.mjs --strict --require-arch-uv2`.
- **Hybrid Sampled Adaptive Score, 100% Event Coverage & VHF Dispatch (`SND-001..SND-030`)**:
  - Dedicated `Master`, `Music`, `SFX`, `Rotor`, `Ambience`, and pause-proof `UI` buses guarded by a `-1.5 dBTP` brickwall safety limiter, near-field `< 2m` panner bypass, mono-compatible RWR/life-safety alerts (`Spk180` correlation `+0.9991`), and `100%` (`145/145`) wired gameplay/set-piece audio events.
  - `28` first-party `CC0-1.0` Opus cues & multi-instrument stems (`1.316 MiB` `<= 1.60 MiB` budget) power 5 modal harmonic suites (`78-126 BPM`), Hangar Nocturne, 10 multi-phase boss encounter beds, 2-bar post-rescue exhale pockets, 5 district ambience beds, and a 4-slot ambient vehicle Doppler sorter, paired with `16` optional VoIP-tuned VHF radio callouts (`57.8 KiB`, `on` | `brief` | `off`) synced `1:1` to `#radio-caption` plus `Theater` / `Night` dynamic range and `HRTF` / `Stereo` spatial presets.
- **Streamlined HUD, Full Input Remapping & 5-Tier Engine Performance (`PERF-001..PERF-026`)**:
  - Perimeter HUD condensation brings desktop `1280x720` occupancy to **`15.35%`** (`<= 16%`) and mobile `390x844` / `844x390` HUD+touch occupancy to **`24.76%` / `27.09%`** (`<= 28%`) with `>= 44x44px` touch hit targets (including `#touch-suppress` `COOLANT`) and full keyboard/gamepad remapping.
  - Eliminated production `gl.getProgramInfoLog()` shader-compile stalls (`71.22% -> 0.00%`), cut Stage 7 HiDPI VRAM by `-52.1%` (`1,036.97 -> 496.20 MiB`) and 6-stage heap retention by `-85.5%` (`+140.99 -> +20.38 MiB`), modularized `src/view.js` below `1,200` LOC (`988` LOC across 5 focused view modules), added 5-tier adaptive quality (`Ultra`, `High`, `Balanced`, `Performance`, `Low Power`) with dynamic `0.70x-1.0x` scene resolution scaling, off-main-thread shoreline SDF workers, and `144 Hz` sub-tick render interpolation.

## Play & Controls

Choose Niko / Sunbird (`+10%` winch speed & hover stability) or Kyrie / Bluejay (`+10%` boost recharge & faster salvo lock), Helicopter (hover + winch) or Airplane (`SF-12` continuous forward flight + Fulton Skyhook), difficulty (`Rookie`, `Pilot`, `Ace`), Tactical Mod, Risk Modifier, optional **Co-Pilot Assist**, and Mode (`Campaign`, `Night-Shift`, `Daily`, and post-campaign `Storm Surge`).

| Level | Map | Survivors | Shelters | Boss | Key Set-Piece & Challenge |
| --- | --- | ---: | ---: | --- | --- |
| 1 | Harbor Lights | 3 | 3 | Harbor Warden | Frictionless Hot Launch, radar jammer, offshore Coast Guard Cutter `[H]` |
| 2 | Neon Crossing | 4 | 4 | Crosswind | `1.45x` Runaway Express Skytrain, East Viaduct barricade, Canal Launch |
| 3 | Afterlight | 5 | 5 | Blackout | Grid Blackout surge, 4-node Capacitor restore, Lifeboat Cutter offload |
| 4 | Ember Ridge | 6 | 5 | Ridgekeeper | Copper gorge `< 22m` radar ceiling, rim SAM batteries, ore convoy escort |
| 5 | Frostline | 7 | 6 | Whiteout | Swinging alpine cableway gondola, Fjord Support Cutter, whiteout fronts |
| 6 | Dawn Citadel | 8 | 6 | Daybreak | Ashlar bastion breach, terraced citadel defenses, `Daybreak` beam lane |
| 7 | Rainfall Basin | 9 | 6 | Downpour | Rising `1.5m -> 9.5m` 3D flood surge, spillway drain, Delta Barge |
| 8 | Wildfire Reach | 10 | 6 | Firebrand | Advancing fireline, `[V]` coolant drops, east-road Fire Tender escort |
| 9 | Polar Crown | 11 | 6 | Borealis | Safe `[5.0m, 16.5m]` lagoon pocket, icebreaker convoy, Borealis EMP rings |
| 10 | Stormbreak Caldera | 12 | 7 | Tempest | Three-phase volcanic evacuation finale, magma plumes, mass extraction |

### Default Controls (Remappable in Settings)

| Control | Action |
| --- | --- |
| `WASD` / Arrow keys (Helicopter) | Fly in any direction; release to hover and auto-winch over green zones |
| `A` / `D` or Left / Right (Airplane) | Coordinated bank and turn (`computeArenaSoftBank` guards perimeter) |
| `W` / `S` or Up / Down (Airplane) | Airspeed throttle |
| `R` / `F`, Mouse Wheel, or `LT`/`RT` / Bumpers | Climb / descend / altitude trim |
| Mouse + `LMB` / `Space` | Manual 3D ground-projected aim and cannon fire (`Space` adds target assist) |
| `E` / `RMB` | Guided multi-lock rocket salvo |
| `Shift` / `Q` / `X` / `V` | Boost / Emergency Shield / Flares / Coolant or Sling Supply Drop (`#touch-suppress` on touch) |
| `G` / `B` / `N` / `C` | Wingmate Relay (`G`), Wingmate Doctrine (`B`), NVG Visor (`N`), Camera (`C`) |
| `1` / `2` | Select dynamic branching radio objective |
| `Esc` / `P` / `M` | Pause / Mute (`M`) |
| `?renderer=2d` / `?highEffects=1` | Force Canvas2D compatibility fallback or linear HDR post-FX pipeline |

## Progress, Saves & Graphics Recovery

Saves (`night-chopper-afterlight-3d-v1` + `-backup` in `localStorage`) maintain `SAVE_SCHEMA_VERSION = 7` backward compatibility across `v3`, `v4`, `v6`, and `v7/v8` profiles, persisting per-craft/difficulty campaigns, Bronze/Silver/Gold mastery medals, `30` wings, Rank-3 upgrades, Specialist Keystones, Storm Surge clears, 5-tier quality preferences, Audio/VHF/Dynamic-Range presets, Co-Pilot Assist flags, and custom key/gamepad bindings. Portable JSON export/import in Settings validates every record before applying. On WebGL `webglcontextlost` -> `webglcontextrestored`, flight pauses safely with held inputs cleared and recovers cleanly without reload.

## Development & Studio Verification Suite

Requires Node.js `v22.12+` (`v22.22.0` pinned in `.nvmrc`). Zero runtime dependencies beyond `three`.

```sh
npm ci
npm run dev
npm run build                                           # Vite production build -> dist/ (with KTX2 WebP dedup)
npm test                                                # 731/731 unit, contract & regression tests
node tests/campaign-smoke.mjs                           # 60/60 production missionOverhaul:true campaign sweeps
node tests/campaign-smoke.mjs --storm-surge pilot       # 20/20 post-unlock Storm Surge campaign sweeps
node dev/perf-budget-gate.mjs                           # Bundle gzip, 271 KTX2, 85 GLB & 10-stage renderable budgets
node dev/validate-assets.mjs --strict --require-arch-uv2
python3 dev/audio_bake/verify_audio_bank.py             # 28 core Opus + 16 VHF clips LUFS/dBTP/loop/provenance gate
node dev/validate-master-findings.mjs                   # 124/124 master audit ledger & WP-01..WP-24 DAG validator
node dev/validate-acceptance-matrix.mjs                 # 124/124 acceptance matrix & zero-long-dash gate
```

## Studio Transformation Documentation & Release Dossier

- Program Charter: [`docs/studio-transformation/PROGRAM-CHARTER.md`](./docs/studio-transformation/PROGRAM-CHARTER.md)
- Master 124-Finding Ledger: [`docs/studio-transformation/MASTER-FINDINGS.json`](./docs/studio-transformation/MASTER-FINDINGS.json)
- Live Disposition Status: [`docs/studio-transformation/IMPLEMENTATION-STATUS.md`](./docs/studio-transformation/IMPLEMENTATION-STATUS.md)
- Independent Studio-Quality Review (`5.3 -> 8.9` Visual, `6.6 -> 9.0` Gameplay): [`docs/studio-transformation/STUDIO-QUALITY-REVIEW.md`](./docs/studio-transformation/STUDIO-QUALITY-REVIEW.md)
- v8.0.0 Release Manifest: [`docs/studio-transformation/release/RELEASE-MANIFEST.md`](./docs/studio-transformation/release/RELEASE-MANIFEST.md)
- Final 124/124 Recommendation Coverage: [`docs/studio-transformation/release/FINAL-RECOMMENDATION-COVERAGE.md`](./docs/studio-transformation/release/FINAL-RECOMMENDATION-COVERAGE.md)
- Rollback & Release Runbook: [`docs/studio-transformation/release/ROLLBACK-AND-RELEASE-RUNBOOK.md`](./docs/studio-transformation/release/ROLLBACK-AND-RELEASE-RUNBOOK.md)
- Asset & Audio Provenance: [`public/licenses/ASSET-PROVENANCE.md`](./public/licenses/ASSET-PROVENANCE.md) & [`public/licenses/AUDIO-PROVENANCE.md`](./public/licenses/AUDIO-PROVENANCE.md)
- Changelog: [`CHANGELOG.md`](./CHANGELOG.md)

## License

The code is released under the [MIT License](./LICENSE). The art and audio made for this game are `CC0-1.0` or MIT, listed file group by file group in the two provenance documents linked above. The third-party parts below keep their own licenses.

## Third-Party Notices

Three.js (`three` MIT License), Basis Universal WASM transcoder (`Apache 2.0`), and Open Sans fonts (`Apache 2.0`) carry notices under `public/licenses/`. All gameplay code, 3D procedural/Cycles-baked geometry, KTX2/HDR textures, adaptive music stems, and Opus/VHF audio assets are original first-party or `CC0-1.0` / MIT-generated assets bundled inside `dist/` with zero external runtime network calls.
