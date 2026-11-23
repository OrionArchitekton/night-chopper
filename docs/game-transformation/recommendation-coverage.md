# Audit Recommendation Coverage Matrix

Tracks every Top 20 audit recommendation and key secondary findings through final verified disposition.
Allowed final states:
- `Implemented and verified`
- `Implemented through a superior alternative and verified`
- `Already satisfied by current source and verified`
- `Rejected with documented evidence and rationale`
- `Externally blocked with specific outstanding dependency`

| ID | Audit Recommendation | Owning WP | Target Status | Evidence Pointer |
| --- | --- | --- | --- | --- |
| `TOP-01` | Hot LZ cabin extraction and skyhook relay | `WP-02`, `WP-03`, `WP-08` | Pending | `src/gameplay-state.js`, `src/game.js` |
| `TOP-02` | Smart collective altitude assistance and input ergonomics | `WP-04`, `WP-09` | Pending | `src/smart-flight.js`, `src/input.js` |
| `TOP-03` | Hybrid acoustic audio and dynamic mixing | `WP-07`, `WP-09` | Pending | `src/audio.js`, `src/audio-samples.js` |
| `TOP-04` | Foundation plinths and contact AO (`G-01`) | `WP-06` | Pending | `src/foundation-plinths.js` |
| `TOP-05` | Tactical Diorama lighting and rim-light calibration (`G-03`) | `WP-08` | Pending | `src/tactical-diorama-lighting.js` |
| `TOP-06` | Multi-survivor shelter groups (75 campaign identity preserved) | `WP-02`, `WP-03`, `WP-08` | Pending | `src/missions/registry.js` |
| `TOP-07` | HUD decluttering and diegetic avionics | `WP-08`, `WP-09` | Pending | `src/main.js`, `src/flight-hud.css` |
| `TOP-08` | Interactive multi-phase boss encounters (all 10) | `WP-05`, `WP-08` | Pending | `src/boss-signatures.js` |
| `TOP-09` | Interlocking radar, SAM and power targets | `WP-03`, `WP-10`, `WP-11` | Pending | `src/mission-overhaul.js` |
| `TOP-10` | Branching specialist hangar upgrades (fixing Stage 8 cap) | `WP-12` | Pending | `src/progression-tree.js` |
| `TOP-11` | Shader prewarming (`compileAsync`) | `WP-13` | Pending | `src/view.js` |
| `TOP-12` | Stage code-splitting (`<= 350 kB` gz initial boot) | `WP-13` | Pending | `vite.config.js`, `src/missions/registry.js` |
| `TOP-13` | GPU texture compression (`KTX2`) | `WP-13` | Pending | `src/ktx2-loader.js`, `public/ktx2/` |
| `TOP-14` | Stochastic terrain blending and continuous horizons (`G-02`, `G-04`) | `WP-06` | Pending | `src/environment-surfaces.js`, `src/terrain-mesh.js` |
| `TOP-15` | Shoreline surf, shallow-water rendering and vessel wakes (`G-05`) | `WP-06` | Pending | `src/world.js`, `src/district-water.js` |
| `TOP-16` | Enemy crash sequences and armor-break feedback | `WP-05`, `WP-08` | Pending | `src/enemy-crash.js`, `src/view.js` |
| `TOP-17` | Harbor Lights interactive onboarding (Hot Launch) | `WP-10` | Pending | `src/missions/missions-early.js` |
| `TOP-18` | Signature mission-specific dynamic set-pieces (all 10) | `WP-09`, `WP-10`, `WP-11` | Pending | `src/missions/*` |
| `TOP-19` | Static district batching and consolidation | `WP-13` | Pending | `src/rooftop-kitbash.js`, `src/foundation-plinths.js` |
| `TOP-20` | Post-campaign Storm Surge and replay incentives | `WP-12` | Pending | `src/progress.js`, `src/main.js` |
| `SEC-01` | Fix Node 24 SHA-256 geometry test failures with invariants | `WP-01` | Pending | `src/geometry-invariants.js` |
| `SEC-02` | Consolidate fragmented `ember-*` canyon scripts | `WP-06`, `WP-10` | Pending | `src/ember-basin.js` |
| `SEC-03` | Activate Frostline swinging gondola in main campaign | `WP-10` | Pending | `src/missions/missions-early.js` |
| `SEC-04` | Differentiate Stage 9 Polar Crown from Stage 5 Frostline | `WP-11` | Pending | `src/missions/missions-late.js` |
| `SEC-05` | Full-building voxel demolition -> Tactical Subsystem Destruction | `WP-03` | Pending (Superior Alternative) | `docs/game-transformation/decisions.md` (`DEC-04`) |
| `SEC-06` | Accessibility: colorblind shape-coding, 4-zone touch, 4-bus sliders | `WP-07`, `WP-09` | Pending | `index.html`, `src/flight-hud.css` |
| `SEC-07` | Foliage wind animation + particle/callout declutter | `WP-06`, `WP-08` | Pending | `src/foliage-cards.js`, `src/vfx.js` |
| `SEC-08` | Unmerged `/home/orion/plane-game` UFO concept | N/A | Rejected (out of family/afterlight scope) | Preserved outside `night-chopper` identity |
