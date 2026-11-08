# Night Chopper — Graphics Development Preview GP01

**Status: standalone visual-development preview. Not a deployment or replacement of the existing ten-level game.**

Open `Night_Chopper_Graphics_Preview.html` in a desktop browser. It is self-contained: no install, build step, network assets, accounts, or saved-game writes. It starts with a showcase; choose **Fly the preview** for the controls and three test rescues. This preview does not include the ten-level campaign, damage balancing, campaign bosses, or campaign save system.

## Included in this package

- Four art benchmark scenes: Harbor Lights, Frostline, Neon Crossing, and Stormbreak Caldera. These are visual studies, not additional campaign levels or replacements for the existing map layouts.
- Original procedural helicopter and airplane models in both Niko/Sunbird and Kyrie/Bluejay colors. The models have shaped fuselages, cockpit glazing, painted panels, engines, navigation lamps and separately articulated rotors/propellers.
- Three distinct boss models: Heavy Gunship, Storm Wing and Interceptor. These are visual/practice targets here, not replacements for existing boss behavior.
- Directional lighting, shadow-map filtering, roughness/metallic surface shading, water ripples, snow surfaces, wet-road patches, animated lava crust and bounded weather particles on the WebGL2 path.
- Helicopter downwash rings, airplane trails, shield rings, projectile trails, impact bursts, smoke and simple winch/pickup feedback.
- Performance/Balanced/High quality, reduced-effects toggle, responsive showcase, keyboard/mouse flight, touch buttons, and pause on focus loss.
- Seven self-contained `.glb` aircraft/boss model files, plus their reproducible exporter, scene source, render shaders and checks.

## Controls

| Action | Helicopter | Airplane |
|---|---|---|
| Movement | WASD or arrows | A/D turn; W/S throttle |
| Aim | Mouse | Nose direction; Space assists toward practice target |
| Fire | Hold click or Space | Same |
| Rocket | E or right click | Same |
| Shield | Q | Same |
| Boost | Shift | Same |
| Pause | P/Esc or button | Same |
| Rescue | Slow/hover over green marker | Fly through green marker |

Select a boss in **Boss Showcase**, then enter flight for practice. This is an unlimited-hull art test; the target does not run the campaign's combat logic. Selecting scenes or changing aircraft resets the preview flight. No audio has been added in this graphics-only sandbox.

## What was — and was not — changed

The current Sites source and deployment connector were not available in this execution environment. The old single-file upload and a separate ten-level Canvas backup were available, but neither was treated as the authoritative latest Three.js/v6 game. No live-site files, repository branches, deployment settings, progress keys, save data, level rules or difficulty values were modified.

This project's small dependency-free renderer exists to demonstrate the new assets and material direction offline. It is **not a recommendation or implementation of a migration away from the existing Three.js game**. Integrate the assets and selected effects into that existing engine once its current source is accessible; do not replace the existing game with this preview.

## Assets and integration boundary

`assets/manifest.json` inventories the seven model files. Units are nominal meters; right-handed coordinates, Y up, aircraft facing -Z. GLB materials carry roughness, metalness, color and emissive properties. Emissive strength uses `KHR_materials_emissive_strength` when greater than one. The exports have named hierarchy nodes (`main-rotor`, `tail-rotor`, `propeller`, and boss rotor nodes). They do not contain baked animation clips; animate these nodes in the host game.

Keep the gameplay/collision transform on a stable parent and apply visual banking to its child model. Reconcile scale and forward axis against the existing code. Do not change hitboxes just because a mesh is larger. Preserve existing input handlers, save namespaces, mission progression, ten-level ending, final-rescue boss lock and all current tests.

The preview water/lava/wet-road shader code and world geometry live under `src/`. Procedural shader animation is not baked into the model GLBs. Local wetness/specular highlights are an approximation; this preview does not implement ray-traced or screen-space reflections, volumetric smoke, or physically simulated water.

The fallback renderer uses simplified orthographic Canvas geometry with cached static scenery, not the WebGL materials/shadow pipeline. It deliberately labels itself **COMPATIBILITY**. It is suitable for checking controls and viewing the models on a restricted runner, but its occlusion, transparency and appearance are not GPU-equivalent.

## Verification results

1. **33 Node checks passed:** geometry buffers/indices/normals; finite model transforms; scene determinism and distinct layouts; matrix inversion; beam endpoints; rotor transforms; seven GLB structural checks; absence of network and save-writing APIs; and single-file build completeness.
2. **25 Chromium interaction checks passed on the Canvas compatibility backend:** all scene selections; aircraft and pilot selectors; graphics quality; reduced FX; boss selection; launch; keyboard movement for each aircraft; firing; pause/resume; stable paused position; return to showcase; blur auto-pause; mobile layout/touch visibility; no JavaScript errors; and no external network requests.
3. **8 GLSL ES shader stages compiled and 4 programs linked in Mesa EGL.** All four benchmark scenes rendered with zero GL errors, using llvmpipe software rendering. `docs/*-render.png` are actual renders of the source geometry/shaders, not AI illustrations or live-site screenshots.
4. **All seven GLBs independently imported in trimesh** with finite bounds. This is not an official Khronos conformance certification or a completed import test in the live game.

Evidence is in `docs/node-tests.txt`, `docs/browser-validation.json`, `docs/shader-validation.json`, and `docs/glb-import-validation.json`.

**Not verified:** current live deployment, current v6 code, a physical GPU's browser execution, real Android/iPhone performance, thermal/battery behavior, or campaign regression after integration. Compatibility-renderer FPS in the report is only a measurement of the software test runner and must not be presented as a game-device benchmark.

## Reproduce

No npm dependencies are required for the preview, export or Node checks:

```sh
node build.mjs
node tools/export-assets.mjs
node --test tests/graphics.test.mjs
```

`tests/browser_smoke.py` needs Python Playwright and a Chromium executable at `/usr/bin/chromium` (adjust for your machine). It uses local `set_content`, so no server or network is needed. `tests/render_egl.py` needs Linux Mesa EGL/GLES, NumPy and Pillow. Generate its scene input first:

```sh
node tests/export_scenes.mjs
python tests/render_egl.py
python tests/browser_smoke.py
```

## Next integration checkpoint

Obtain the current live source export or repository; capture a before screenshot and existing tests; import the player aircraft into Harbor Lights first; compare playability and draw-call cost on the real WebGL renderer; then port the environment/material approach across snow, rain and fire maps. Release only after both aircraft complete the unchanged ten-level progression and the v6 save/input behaviors pass. Keep the prior deployment as rollback. This package has not created a production rollback requirement because production was not changed.
