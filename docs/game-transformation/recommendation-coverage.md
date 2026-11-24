# Audit Recommendation Coverage Matrix

Tracks every Top 20 audit recommendation and key secondary findings through final verified disposition.
Allowed final states:
- `Implemented and verified`
- `Implemented through a superior alternative and verified`
- `Already satisfied by current source and verified`
- `Rejected with documented evidence and rationale`
- `Externally blocked with specific outstanding dependency`

| ID | Audit Recommendation | Owning WP | Final Disposition | Evidence Pointer |
| --- | --- | --- | --- | --- |
| `TOP-01` | Hot LZ cabin extraction and skyhook relay | `WP-02`, `WP-03`, `WP-08` | `Implemented and verified` | `src/gameplay-state.js`, `src/game.js`, `src/wingmate-relay.js`, `tests/sar-extraction.test.mjs`, `tests/campaign-smoke.mjs` (`60/60`) |
| `TOP-02` | Smart collective altitude assistance and input ergonomics | `WP-04`, `WP-09` | `Implemented and verified` | `src/smart-flight.js`, `src/input.js`, `src/altitude.js`, `tests/smart-flight.test.mjs` |
| `TOP-03` | Hybrid acoustic audio and dynamic mixing | `WP-07`, `WP-09` | `Implemented and verified` | `dev/audio_bake/build_acoustic_bank.py`, `public/audio/*.ogg` (`412,144` B), `src/audio-samples.js`, `src/audio.js`, `tests/hybrid-audio.test.mjs`, live RMS in `after-metrics.json` |
| `TOP-04` | Foundation plinths and contact AO (`G-01`) | `WP-06` | `Implemented and verified` | `src/foundation-plinths.js`, `tests/foundation-plinths.test.mjs`, RTX 5060 Ti `stage-1.png`..`stage-10.png` |
| `TOP-05` | Tactical Diorama lighting and rim-light calibration (`G-03`) | `WP-08` | `Implemented and verified` | `src/tactical-diorama-lighting.js`, `src/mission-lighting.js`, `tests/tactical-lighting.test.mjs`, `docs/game-transformation/evidence/g3-afterlight/` |
| `TOP-06` | Multi-survivor shelter groups (75 campaign identity preserved) | `WP-02`, `WP-03`, `WP-08`, `WP-14` | `Implemented and verified` | `src/missions/registry.js`, `src/game.js`, `src/view.js`, `tests/sar-extraction.test.mjs`, `tests/campaign-smoke.mjs` (`75` rescues/difficulty) |
| `TOP-07` | HUD decluttering and diegetic avionics | `WP-08`, `WP-09`, `WP-14` | `Implemented and verified` | `index.html`, `src/flight-hud.css`, `src/main.js`, `src/view.js`, `tests/afterlight-slice.test.mjs`, `after-metrics.json` |
| `TOP-08` | Interactive multi-phase boss encounters (all 10) | `WP-05`, `WP-08` | `Implemented and verified` | `src/boss-signatures.js`, `src/nc27-boss-encounters.js`, `src/blackout-ring.js`, `tests/boss-encounters-all10.test.mjs` |
| `TOP-09` | Interlocking radar, SAM and power targets | `WP-03`, `WP-10`, `WP-11` | `Implemented and verified` | `src/mission-overhaul.js`, `src/game.js`, `src/missions/missions-early.js`, `src/missions/missions-late.js` |
| `TOP-10` | Branching specialist hangar upgrades (fixing Stage 8 cap) | `WP-12` | `Implemented and verified` | `src/progression-tree.js`, `src/progress.js`, `src/config.js`, `tests/progression-tree.test.mjs`, live keystone swap in `after-metrics.json` |
| `TOP-11` | Shader prewarming (`compile()` / `compileAsync`) | `WP-13`, `WP-14` | `Implemented through a superior alternative and verified` | `src/view.js` (`warmMissionShaders` uses `renderer.compile()` + bounded `isReady` polling with `compileAsync` mock parity to avoid Three r184 null `currentProgram` crashes), `tests/ktx2-fallback.test.mjs` |
| `TOP-12` | Stage code-splitting (`<= 350 kB` gz initial boot) | `WP-13`, `WP-09` | `Implemented and verified` | `vite.config.js`, `src/main.js` (`initFlightView()` lazy `import('./view.js')` + `147,650` B initial JS gz `<= 350,000` B), `after-metrics.json` (`91.7 ms` menu, `222 ms` click ready) |
| `TOP-13` | GPU texture compression (`KTX2`) | `WP-13` | `Implemented and verified` | `dev/bake-ktx2-atlases.mjs`, `public/basis/`, `138` `public/ktx2/*.ktx2` files, `src/ktx2-loader.js`, `src/atlas-pbr.js`, `tests/ktx2-fallback.test.mjs`, `765` HTTP 200 KTX2 loads in `after-metrics.json` |
| `TOP-14` | Stochastic terrain blending and continuous horizons (`G-02`, `G-04`) | `WP-06` | `Implemented and verified` | `src/environment-surfaces.js`, `src/terrain-transitions.js`, `src/terrain-mesh.js`, `src/horizon-landscape.js`, `src/horizon-perimeter.js` |
| `TOP-15` | Shoreline surf, shallow-water rendering and vessel wakes (`G-05`) | `WP-06` | `Implemented and verified` | `src/world.js`, `src/district-water.js`, RTX 5060 Ti `stage-1.png` / `stage-3.png` / `stage-6.png` |
| `TOP-16` | Enemy crash sequences and armor-break feedback | `WP-05`, `WP-08` | `Implemented and verified` | `src/enemy-crash.js`, `src/view.js`, `src/main.js` (`42ms` hitstop), `tests/boss-encounters-all10.test.mjs` |
| `TOP-17` | Harbor Lights interactive onboarding (Hot Launch) | `WP-10` | `Implemented and verified` | `src/missions/missions-early.js`, `src/flight-guide.js`, `tests/missions-early.test.mjs` |
| `TOP-18` | Signature mission-specific dynamic set-pieces (all 10) | `WP-09`, `WP-10`, `WP-11` | `Implemented and verified` | `src/missions/afterlight-slice.js`, `src/missions/missions-early.js`, `src/missions/missions-late.js`, `tests/afterlight-slice.test.mjs`, `tests/missions-early.test.mjs`, `tests/missions-late.test.mjs` |
| `TOP-19` | Static district batching and consolidation | `WP-13` | `Implemented and verified` | `src/rooftop-kitbash.js`, `src/world.js`, `src/world-remaster.js`, `src/gp01-assets.js`, Stage 1 main camera calls reduced `573 -> 200 p50` in `after-metrics.json` |
| `TOP-20` | Post-campaign Storm Surge and replay incentives | `WP-12` | `Implemented and verified` | `src/progression-tree.js`, `src/progress.js`, `src/main.js`, `src/sortie-dialog.css`, live Storm Surge launch verified in `after-metrics.json` |
| `SEC-01` | Fix Node 24 SHA-256 geometry test failures with invariants | `WP-01` | `Implemented and verified` | `.nvmrc`, `src/geometry-invariants.js`, `tests/geometry-invariants.test.mjs`, `604/604` pass on Node `22.22.0` & `24.22.1` |
| `SEC-02` | Consolidate fragmented `ember-*` canyon scripts | `WP-06`, `WP-10` | `Implemented and verified` | `src/ember-basin.js`, `src/missions/missions-early.js`, Stage 4 renders cleanly at `207.87 FPS` |
| `SEC-03` | Activate Frostline swinging gondola in main campaign | `WP-10` | `Implemented and verified` | `src/missions/missions-early.js`, `src/frostline-cable.js`, `tests/frostline-cable.test.mjs` |
| `SEC-04` | Differentiate Stage 9 Polar Crown from Stage 5 Frostline | `WP-11` | `Implemented and verified` | `src/missions/missions-late.js`, `src/nc32-glacier-cut.js`, `stage-5.png` vs `stage-9.png` |
| `SEC-05` | Full-building voxel demolition -> Tactical Subsystem Destruction | `WP-03`, `WP-10`, `WP-11` | `Implemented through a superior alternative and verified` | `docs/game-transformation/decisions.md` (`DEC-04`), `src/mission-overhaul.js`, `src/missions/*` (radar/capacitor/flak/rail blockade targets preserve pad clearance & navigability invariants) |
| `SEC-06` | Accessibility: colorblind shape-coding, 4-zone touch, 4-bus sliders | `WP-07`, `WP-09`, `WP-14` | `Implemented and verified` | `index.html`, `src/flight-hud.css`, `src/mobile-polish.css`, `after-metrics.json` (`12 .cb-shape`, 4-zone `>= 44px` touch buttons, 4 audio sliders) |
| `SEC-07` | Foliage wind animation + particle/callout declutter | `WP-06`, `WP-08` | `Implemented and verified` | `src/foliage-cards.js`, `src/vfx.js`, `src/view.js` |
| `SEC-08` | Unmerged `/home/orion/plane-game` UFO concept | `N/A` | `Rejected with documented evidence and rationale` | Separate UFO/plane experiment outside Night Chopper family-oriented SAR tactical rescue identity; `night-chopper` retains original Sunbird/Bluejay fleet while upgrading flight/skyhook depth |
