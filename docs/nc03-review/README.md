# NC-03 · Environment art review

Four of the ten campaign environments have new architecture, terrain finishes and atmosphere. The runtime comes from `ccb6f323db7575d8388837e06edd1832410cee91` on `graphics/nc03-environment-art`. Its direct review base is GP01 `5908f3d64ff9845830af61f3ca8f4adf2386d603`. Subsequent fixture and evidence commits preserve those game inputs.

| Mission | Visible change |
| --- | --- |
| 01 · Harbor Lights | A marked loading apron, stacked containers, mooring hardware, lattice cranes and a berthed feeder ship. A continuous north quay supports the stepped skyline. Salt-streaked paving and restrained lamps separate the wharf from the water. |
| 05 · Frostline | An undercut ice shelf and fractured floes edge the crossing. Faceted snow ridges, wind-polished snow, capped research frontage and warm window bands sit behind the rescue route. |
| 07 · Rainfall Basin | A water treatment plant anchors the west floodbank. Settling tanks, intake grilles, outfalls and broken reflections sit below the flight corridor. Thin-film surface roughness and localized spray layer with the original falling rain. |
| 08 · Wildfire Reach | A burn scar crosses the valley under the bridge. Wind-sheared smoke, charred trees and ember seams frame the existing thermal warning. Ground markings follow its real descriptor. |

## Matched production-path captures

All captures use a simulation fixture in a temporary build of the real index and main entry point, with FlightGame, FlightView, loaded GP01 aircraft and the normal HUD. No operator flew these screenshots. Chromium 156.0.8078.79 used WebGL2 on ANGLE / SwiftShader. The viewport was 1360 × 820 at device DPR 1. Low selects a 0.9 renderer pixel ratio.

The fixture starts Niko in the helicopter on Rookie. It fixes the world pose, seeds effect randomness, steps simulation and view at 60 Hz, suppresses camera kick, and skips intermediate GPU submissions during fast-forward. Final draws run through the real renderer. The berth is at tick 330. The other four views use tick 435. Camera, look target, player, shots, enemies, rescues, active warnings, labels and canvas size match across each pair. The uninstrumented playable ZIP uses the ordinary frame loop.

![Five High comparisons, GP01 and NC-03](high.jpg)

![Five Low comparisons, GP01 and NC-03](low.jpg)

## Submitted frame geometry

These are full-frame renderer counters, including shadow submissions on High. Hardware frame duration, GPU utilization and foreground pacing require separate measurements. Camera framing affects how many existing objects Three submits.

| View | Quality | GP01 draws → NC-03 | GP01 triangles → NC-03 |
| --- | --- | ---: | ---: |
| Harbor Lights | High | 414 → 421 | 65,566 → 73,180 |
| Harbor Lights | Low | 221 → 224 | 39,534 → 42,765 |
| Frostline | High | 584 → 590 | 62,350 → 64,648 |
| Frostline | Low | 301 → 304 | 35,178 → 36,661 |
| Rainfall Basin | High | 627 → 634 | 72,158 → 75,318 |
| Rainfall Basin | Low | 305 → 308 | 39,838 → 41,032 |
| Wildfire Reach | High | 681 → 687 | 74,748 → 79,414 |
| Wildfire Reach | Low | 306 → 309 | 41,090 → 42,726 |
| Harbor Lights · north skyline | High | 299 → 306 | 60,554 → 68,168 |
| Harbor Lights · north skyline | Low | 95 → 98 | 33,622 → 36,853 |

Reduced motion also ran on both candidate quality tiers for all five views. The optional High spillway spray and the original splash-ring animation are suppressed with reduced motion. Fixed architectural landmarks and gameplay warning geometry stay visible. The WebGL art uses no new fetched assets. The Canvas2D compatibility branch keeps the existing GP01 geometry.

## Checks and packaging

- `npm test` passed 112/112 on NC-03 and 104/104 on a fresh GP01 reference checkout.
- `npm run build` passed. The main JS chunk is 836.82 kB, compared with 818.62 kB on GP01. Both builds emit Vite’s existing 800 kB size warning.
- `node tests/campaign-smoke.mjs` yielded 20 completed mission rows and terminal victory for both Rookie aircraft, with 75 rescues and ten boss defeats per aircraft.
- `python3 dev/package-nc03.py /tmp/NC-03-Playable.zip` packages the uninstrumented production game. The Windows launcher requires Python 3. On macOS or Linux, extract the ZIP and run `python3 play.py`. The launcher binds a fresh loopback port. The included optional review backup opens all ten Rookie missions in the local session.
- A fresh Linux Chromium session verified all 18 packaged game-file hashes, restored the optional review backup and entered Level 5 through the normal menu. Both Rookie aircraft had zero completed mission records. The existing-save guard preserved the previous entry and there were zero page exceptions.

## Reproduce the paired captures

Use two working directories at the base and review revisions. Run `npm ci` in both. The fixture also requires Python 3.10+, Playwright for Python, and Chromium. From the review checkout, run the following commands with an empty output directory.

```sh
python3 dev/nc03-capture.py /path/to/gp01 /tmp/nc03-captures before
python3 dev/nc03-capture.py . /tmp/nc03-captures after
python3 dev/nc03-capture.py . /tmp/nc03-captures after --reduced
```

The final two runs use the same production sources as the playable build. The fixture appends its control hook only in a temporary copy of the main entry. The receipt in each directory includes input SHA-256 values, camera and gameplay state, color-pass and shadow-inclusive counts, filenames, and screenshot hashes.

## Coordination and release state

Only `FlightView.loadWorld` changes in the shared view file. Its three changed lines pass the compatibility flag and tune the scene and sky palettes. The isolated view patch applied cleanly against `src/view.js` from PR #3 at `0f9253a4ef1f9e6263fbaa52572ddb8ada1bdcb4`. The graphics commit history is independent of NC-01. The main entry point, GP01 asset manager and context-loss handlers retain their GP01 code.

The ten mission descriptors, world obstacle sets, sites, moving routes, base, runway and radar land compared equal to GP01 after quality and motion changes. The gameplay, map definitions, save store and progress sources also match byte for byte.

Operator acceptance remains open. Fly the four slots on the intended display and check the aircraft against bright roofs, the moving rescue markers in the rain and snow, enemy projectiles, and the hot-zone boundary with High, Performance and reduced motion. NC-01 recovery and NC-02 physical frame pacing retain their own review gates. For rollback during review, check out the exact GP01 base in a separate worktree.
