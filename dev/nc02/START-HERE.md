# Night Chopper NC-02 · foreground frame pacing

**Hardware capture OPEN.** This kit runs the actual recovered game from a temporary Chrome profile and a loopback server. A complete primary comparison requires twelve visible, focused recordings on one physical device. The ZIP includes all three compiled distributions. On the review branch, build them first with the source recipe below.

## Capture on the workstation

1. Extract the entire ZIP into a writable folder. Open PowerShell in the folder containing `build-identity.json`. Install Python 3.9+ if needed. Use desktop Chrome or Chromium with hardware acceleration enabled. Allow **18 minutes of timed flight plus navigation** for GP01. Use a separate series for PR #3.
2. Record the actual GPU and driver (Windows Task Manager or NVIDIA System Information), monitor name/resolution, refresh rate, OS, browser version and power mode. Use the same GPU, monitor, fixed refresh setting, window size, browser zoom, DPR and AC power throughout. Leave the window entirely visible and unobscured. Close other copies of the game. The historical workstation was an RTX 5060 Ti with driver 610.88. Enter the current values.
3. Verify the distributions and launch the primary series.

   ```powershell
   py -3 runner/review.py --check
   py -3 runner/review.py
   ```

   The launcher asks for the equipment details, prints the results directory and opens one fresh browser window. If Chrome discovery fails, supply its path with `--chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"`. macOS and Linux can use `python3` in place of `py -3`.
4. Click **Start** when enabled, then keep your hands off the controls until the receipt is saved. Each slot warms for 30 s and records for 60 s. Click **Load next build**, then **Start** again. Use one window and one tab. Opening DevTools, moving the pointer during flight, changing focus, hiding the page, resizing or changing display settings can invalidate a slot. A web lock prevents a second game in the same review origin. Ordinary game saves in other profiles/origins are outside the test.
5. Follow the three blocks below. The UI supplies the settings, launches each mission through the game, and navigates fully between slots. The same Niko helicopter, Rookie difficulty, stock loadout, home-pad hover, fixed aim, explicit graphics tier, sound/music off, normal motion, and scripted fire/shield/rocket inputs apply to both builds. Disk distribution hashes are checked at startup. The active GP01/PR3 helicopter must be loaded and drawn.

   | Block | Mission | Quality | Slots |
   |---|---|---|---|
   | Harbor High | Level 1 · Harbor Lights | High | v6, GP01, GP01, v6 |
   | Fire High | Level 8 · Wildfire Reach | High | v6, GP01, GP01, v6 |
   | Rain Low | Level 7 · Rainfall Basin | Performance (Low) | v6, GP01, GP01, v6 |

6. After receipt 12, click **Read series result**. Keep the entire `results/<session>/` folder. It contains operator metadata, per-slot JSON with raw frame samples, per-slot PNGs for completed recordings, `runs.csv`, `comparison.csv`, and both Markdown and JSON summaries. `CAPTURED` means a matched measurement series exists. The Release Desk records the performance decision and operator acceptance. An interrupted or mismatched series stays OPEN. Preserve it and run a fresh series to correct the setup. Close the review browser and stop the server with Ctrl+C.
7. Return that folder with the device, candidate and any visible hitch observations to the [Release Desk conversation](https://chatgpt.com/c/6af52437-d9ac-83e8-ba7e-fde8ea6446ae). To regenerate summaries, run `py -3 runner/review.py --analyze "results/<session>"` using the actual session directory.

### Optional PR #3 comparison

Close the GP01 window and server, then launch the separate series.

```powershell
py -3 runner/review.py --check --candidate pr3
py -3 runner/review.py --candidate pr3
```

This creates a new results directory and repeats the three blocks as v6, PR3, PR3, v6. Its data and acceptance are independent.

## What the recorder measures

- **Frame interval** is the difference between consecutive, unclamped timestamps from the game's own rAF callback. **CPU work** is synchronous elapsed wall time inside that callback, including any blocking browser/driver calls. **GPU work** uses asynchronous WebGL2 elapsed-time queries on commands submitted during selected callbacks. Pending, disjoint and busy counts are retained. An unavailable extension yields a blank GPU metric. These clocks can overlap. The interval does not measure physical scanout.
- Each measured callback records visibility, focus, drawing calls and triangles (including shadow passes), live geometry and texture counts, and shader program count from the active Three.js renderer. The receipt also records renderer/vendor, elapsed capture, viewport/DPR, drawing-buffer dimensions, effective quality, model readiness, long-task support/events and flight-clock boundaries. The explicit operator equipment record supplies the driver and physical display details browsers may omit.
- Each run reports nearest-rank p50/p95/p99. The comparison gives B1−A1 and B2−A2, then their mean. Start/end game clocks must agree across a scene within one second at the HUD’s resolution. Compare pair directions and inspect the longest intervals with their preceding callback, sampled GPU work and overlapping long tasks. A whole-series average can conceal opposite pair results.
- The historical stress fixture used a pinned player and sustained combat, including an airplane in Fire. This protocol uses repeatable, matched helicopter flights through the production game. Historical results and short software diagnostics are kept separately from the workstation recordings.

## Build or inspect from source

The reference environment used Node 24.22.1, npm 11.9.0 and Vite 7.3.7. With a full clone of the private repository that contains the three refs, run this from the directory containing `prepare_builds.py`.

```powershell
py -3 prepare_builds.py --repo "<path-to-clone>"
py -3 runner/review.py --check
py -3 runner/review.py --check --candidate pr3
```

If PR3's immutable ref is missing from the clone, fetch its review ref first or rebuild just the two primary inputs with `--build v6 --build gp01`. For a matching offline dependency cache, add `--installed-deps "<path-to-node_modules>"`. The script builds in temporary directories, runs the source tests and verifies every output. Published v6 lives in the Sites source history. The GitHub import available to a standard clone adds only `docs/IMPORT-PROVENANCE.md` and produces the same v6 distribution.

| Build | Exact source commit | Git tree | Production files |
|---|---|---|---:|
| Published v6 | `4f3a23d36ea6e3bd2e3dc27bf8022ac237554eeb` | `46ad6490e1e71e66d3add8d04a879bccbe7704dc` | 10 |
| GP01 | `5908f3d64ff9845830af61f3ca8f4adf2386d603` | `b38ffa97059681bf557e02d039cb86ee410f6816` | 18 |
| PR3 | `0f9253a4ef1f9e6263fbaa52572ddb8ada1bdcb4` | `7271b1eee7dfeea9ec01e4470df9d38f3ac2d035` | 18 |

The review branch contains the launcher, probe, tests, identities, experiment and selected evidence under `dev/nc02/`. The attached offline ZIP also includes the compiled games and raw evidence. For the recorder tests use `node --test probe/instrument.test.cjs` and `py -3 -m unittest discover -s runner -p "test_*.py"`. The short `--smoke` mode exercises instrumentation and always leaves hardware capture OPEN.

## Isolated HUD experiment

`experiments/hud-labels.patch` demonstrates routing three stable HUD strings through the existing `setText` helper. It applies to a separate GP01 checkout. It is excluded from every graphics reference distribution. To reproduce, create a disposable worktree at the GP01 SHA, apply the patch there with `git apply`, run `npm ci` and `npm run build`, and start the diagnostic.

```powershell
py -3 experiments/hud_probe.py builds/gp01 "<experimental-dist>" --chrome "<Chrome-executable>" --out hud-writes.json
```

This experiment counts DOM writes during actual Harbor flight in Canvas compatibility mode. The four slots are stock, guard, guard, stock. Each observes the same 24 steady-state HUD refreshes, with the aircraft model, callsign and district label values recorded at every refresh. The raw values and counts are in `evidence/hud/actual-label-writes.json`. Measure frame pacing separately before considering this change for integration.
