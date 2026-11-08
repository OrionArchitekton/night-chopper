# Night Chopper v6 / GP01 integration candidate

## Status
Implemented in an isolated clone of published v6; 104 tests and production build pass. Twenty control-driven mission simulations pass, covering both aircraft through all ten stages and 75 rescues each. Candidate remains subject to WebGL/device visual and performance review. No merge or live deployment was performed.

## Provenance and rollback
Original Sites commit: `4f3a23d36ea6e3bd2e3dc27bf8022ac237554eeb` (published v6.0.0).
Private GitHub repository: OrionArchitekton/night-chopper.
Unmodified imported baseline commit: `d45e4e1830c8f9cb27b3289ce5456389f895b7e3`.
Original GitHub main parent: `1b031612f8db84674b36a89bac7f2c45b507071f`.
The two histories are explicitly distinct. See IMPORT-PROVENANCE.md, BASELINE-FILES.json and the preserved RECOVERY-MANIFEST.md, including its nonmatching archive hashes.
GP01 input SHA-256: `b0c728dfc2e2a798bae6e9eded3c1494ac835504325eb654a9239d740e3e6e66` (38 files).
Seven runtime GLBs were copied unchanged. Procedural model, geometry, math and exporter source are under vendor/gp01. Original README and asset manifest are retained. The GP01 renderer and sandbox are not used by the game.
Rollback: use the imported baseline commit on a separate checkout, or revert the graphics integration commit on the review branch. Do not reset main or change the live deployment. Saved-game schemas are unchanged and remain usable by original v6.

## What changed
- Cached Three.js GLTFLoader assets for both Niko/Sunbird and Kyrie/Bluejay aircraft and all three boss silhouettes. Existing boss identity, behavior, health and progression are unchanged.
- Y-up / -Z art aligns with v6. Bounds normalization, pitch and banking are confined to the visual child. Position/yaw remain the existing presentation of authoritative simulation transforms; collision code is unchanged.
- Named main/tail rotors and propellers animate from original local quaternions, including tilted rotor axes. There are no baked animation clips. Simulation time freezes animation on pause; reduced motion slows articulation.
- Original procedural aircraft/boss visuals remain playable while loading or after fetch/parse failure. Seven promises/templates per view cache; instance-private materials, shared geometry, idempotent disposal, and late-load cleanup.
- Exporter cockpit metadata drives restrained glass materials. Emissive detail and hit tint are retained. Roof vent/snow-cap details (48 maximum, 16 in low mode), wet roughness and 24 maximum road ripples respect existing geometry. Rain ripples disable in low/reduced-motion modes.
- Boss-gated final unlock and shield hits use the existing bounded burst pool. Existing downwash, wing trails, winch/skyhook, hazard/weather, muzzle/projectile, explosion and lighting systems remain in use. This patch does not claim those preexisting v6 features as newly authored. No camera/aim mapping changes.

## Commands
Node 20.19+ or 22.12+ required; validated with Node 24.22.1, npm 11.9.0, Vite 7.3.7.

```sh
npm ci
npm test
node tests/campaign-smoke.mjs
npm run build
npm run dev -- --port 4173
```
Open http://localhost:4173/ for the complete game. Use a fresh browser profile for testing. Local previews have their own origin; do not import/clear a personal campaign for testing.
For production output: `python3 -m http.server 8080 --directory dist`, then open http://localhost:8080/. Do not open index.html via file://.
The supplied Build ZIP already contains compiled game files and all runtime assets; extract, enter its folder and run `python3 -m http.server 8080`.
For asset authoring: `cd vendor/gp01 && node tools/export-assets.mjs` writes vendor/gp01/assets; review before copying models to public/gp01. No generated models are silently substituted.

## Verification and scope
Baseline rerun: 100/100 tests passed; build passed. Current rerun: 104/104 tests passed; production build passed. Test/build outputs are in integration-evidence.
Existing tests retained without weakening assertions. New checks parse all seven GLBs through the actual host loader, inspect finite bounds/named animation nodes, preserve transforms, retain fallback after load rejection, prevent async resurrection, verify shared resource lifetime, cockpit metadata, and quality/reduced-motion bounds.
`node tests/campaign-smoke.mjs` is a deterministic controller driving actual flight, combat, rescue and world collisions at 60 Hz in Rookie mode. It uses steering/fire/shield inputs rather than injecting victory or killing bosses. All 20 mission runs completed with one boss kill each. It is not human play, physical-device testing, audio verification, or a WebGL render test.
The full unit suite separately injects controlled states to verify every final-rescue lock before/after boss defeat, every transition and victory/no level 11. Save/Continue namespaces, migrations, import/export, backup recovery, malformed saves, keyboard/mouse and simultaneous touch ownership, focus reset, pause/resume and quality/context recovery are tested using disposable mocks. These are engine/DOM-mock checks, not physical touch or end-to-end browser reload tests.
The full-game entrypoint renders its normal menu with all ten levels and Continue. No personal save was cleared. Browser captures use a separate no-storage review fixture. Fixtures explicitly position the aircraft and spawn a boss; screenshots are not evidence of full manual gameplay.

## Visual and performance evidence
Before/after captures: Harbor Lights, Frostline, Rainfall Basin, Stormbreak Caldera; both aircraft and a boss encounter. See integration-evidence/*.jpg and renderer-observations.json. The fixture runs actual FlightGame/FlightView and original world geometry, with original v6 view available for comparison. Toolbar metrics are deliberately visible. Images are compatibility gameplay renders, not concept art.
This browser provides Canvas compatibility, not hardware GPU or software WebGL. Hardware GPU identity, WebGL shaders/glass/shadows, GPU timings, graphics memory and device FPS were unavailable and remain release gates. No GPU quality/performance or audible sound claim is made.
Matched low-quality paused Harbor snapshots: baseline 6,166 Canvas draw operations / 8,835 triangles / 10.16 ms CPU render sample; integrated about 8,086 / 10,747 / 16.30 ms. Aircraft artwork adds roughly 1,900 visible triangles in this view. Canvas operations are NOT GPU draw calls. These short rolling CPU observations include cloud scheduling/load variance and are not a stable FPS benchmark. See raw observations for snow/rain/fire. Resource ownership/bounds are tested; long-session GPU memory stability remains unmeasured.

## Remaining review
- Required before release: hardware WebGL2 captures at high/low quality for all four environments, both pilots/craft and bosses; rotor orientation in motion; cockpit/shadow contrast; sustained frame timing and GPU memory; physical keyboard/mouse/touch and sound checks.
- The higher-detail meshes increase compatibility rendering cost. Low mode preserves existing pixel/effect/shadow budgets, but does not reduce GLB mesh detail. Further LOD/mesh batching may be warranted after device measurements.
- Extra roof/wet detail is intentionally conservative. Existing mission water, docks/cranes, snow, rain, fire/lava, hazards and lighting were preserved rather than replacing layout with GP01 benchmark worlds. More ambitious environmental art can follow GPU review.
- Production bundle is about 819 kB JavaScript uncompressed (233 kB gzip); Vite's large-chunk warning remains. No dependencies or save schemas changed.
