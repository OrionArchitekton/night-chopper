# NC-09 · Wildfire Reach at High

Keep the combined graphics. The physical capture shows a repeatable increase in submitted work and an inconsistent increase in elapsed GPU time. It does show a higher sampled GPU p99 for the candidate in both comparisons. It does not identify which GPU pass took the time or establish a displayed hitch. Run the timer-scope control before changing a material, triangle budget or shadow setting.

## Inputs and physical conditions

| Role | Identity |
|---|---|
| Baseline | Recovered Three.js v6 `4f3a23d36ea6e3bd2e3dc27bf8022ac237554eeb` |
| Intermediate source and prebuilt game | GP01 `5908f3d64ff9845830af61f3ca8f4adf2386d603` |
| Measured candidate and game for both diagnostic arms | NC-10-PRE `db1318a49c3f25040b58e0c568e0f7b7a6dc4269`, tree `c7df51a8bac472e147f06db38e808090e094090e` |
| Recorder and kit | Base `a76dc2e1beaf7d62f9838dfa39ec19f0b0d7b6fd`, combined kit `4b2d5180eff7dbfe8f4fa326ce6019cf9a8f774c` |
| Supplied capture | `20261112-182732-1e408d`, ZIP SHA-256 `b570e177bf719cd584223dc4c2351e9c7dd707d21f964db6bcee820ae9f951bb` |
| Supplied kit | ZIP SHA-256 `76c60b091999b00a5cbe7bd051d2a478c46673f70e6c48bde05d6c6607d162cc` |

The stock analyzer accepted all twelve receipts. Replay reproduced `runs.csv` and `comparison.csv` byte for byte. The three-way source comparison uses the same GP01 models in GP01 and combined. The supplied physical series measures v6 and combined only.

ASTRAEUS-01 ran Windows 11 Pro Insider Preview 10.0.26340, Chrome 157.0.8103.39, ANGLE/D3D11 on an RTX 5060 Ti, driver 610.88, AC High performance. The display was a 1920 × 1080 Samsung S27C390 at 60 Hz. The game viewport and drawing buffer were 1296 × 649 at DPR 1, with WebGL2 antialiasing, High shadows and reduced motion off. Each slot flew Niko’s stock Rookie helicopter at the Wildfire Reach home pad. The 30 s warmup preceded 60 s of scripted hover, fire, shield and rocket actions. The simulated clock advanced from 00:29 to 01:29 in all four slots. The capture records one focused, visible game loop per slot.

## Raw GPU timing

The timer wraps GL commands issued inside one game rAF callback every eighth frame. Its asynchronous result is attached to the originating frame. The interval stored in that row ends at callback arrival. The following row measures the next arrival. Neither row identifies physical presentation. Quantiles use the kit’s nearest-rank rule.

| Slot | GPU p50 / p95 / p99 / max, ms | Samples <1 ms | Samples ≥15 ms | CPU p95, ms | Max rAF interval, ms |
|---|---:|---:|---:|---:|---:|
| 05 · v6 | 0.272 / 0.307 / 0.507 / 17.091 | 446 | 3 | 3.7 | 17.3 |
| 06 · combined | 4.414 / 5.956 / 6.563 / 7.029 | 2 | 0 | 3.6 | 17.0 |
| 07 · combined | 0.283 / 0.322 / 16.566 / 16.779 | 444 | 6 | 3.6 | 17.2 |
| 08 · v6 | 4.305 / 6.000 / 6.775 / 7.036 | 5 | 0 | 3.6 | 17.5 |

Each slot supplied 3,601 frame intervals and 450 completed GPU queries out of 451 attempts. One query per slot was recorded as lost or unready, with zero disjoint or skipped-busy queries. All four rAF p50 / p95 / p99 values rounded to 16.7 / 16.8 / 16.8 ms. Zero Long Tasks overlapped capture.

| Candidate minus baseline | GPU p50, ms | GPU p95, ms | GPU p99, ms | CPU p95, ms |
|---|---:|---:|---:|---:|
| 06−05 | +4.142 | +5.649 | +6.056 | −0.1 |
| 07−08 | −4.022 | −5.678 | +9.790 | 0.0 |

The first pair changed across most of the distribution. The second pair had a low candidate median plus six refresh-length samples, enough to move p99. With only 450 completed queries, nearest-rank p99 is the fifth-highest sample. Averaging the p95 differences to −0.015 ms hides the reversal. Harbor and Rain also showed both builds in each timing regime. For example, Harbor v6/combined slots 01/02 each had 449 of 450 queries below 1 ms, while combined/v6 slots 03/04 had 16/19. Rain Low, which disables shadows, had a ≥15 ms combined sample. The same-build change in timing regime is present across scenes and quality tiers.

![Measured GPU query timeline by slot](fire-high-query-timeline.png)

### The six slot 07 samples

| Query (1-based) | Capture elapsed, s | GPU 07, ms | GPU 06 at same ordinal, ms | Following rAF 07, ms | New cached program on 07 frame |
|---:|---:|---:|---:|---:|---|
| 1 | 0.0166 | 16.649 | 4.992 | 16.7 | First sampled frame, 46 programs |
| 16 | 2.0166 | 16.566 | 5.130 | 16.6 | No |
| 31 | 4.0165 | 16.779 | 4.997 | 16.7 | Yes, 46 → 47 on first assisted fire |
| 149 | 19.7496 | 16.665 | 4.414 | 16.6 | No |
| 309 | 41.0825 | 16.543 | 2.806 | 16.7 | No |
| 324 | 43.0825 | 16.579 | 5.710 | 16.7 | No |

All five renderer counters matched between slots 06 and 07 for these six query ordinals, and for 367 of 450 ordinals overall. Both candidates acquired program 47 at the first shot. Slot 05 produced three ≥15 ms readings with the v6 program count fixed at 26. All six 07 readings were within 0.124 ms of one 60 Hz period, only one strictly above it. The gaps between them were 15, 15, 118, 160 and 15 query intervals. Alignment with refresh and a fixed sampling cadence is a lead. A scheduling stall, clock change or specific sampling artifact cannot be identified from this trace.

## Rendering and attribution

`src/main.js` runs simulation and calls `FlightView.update`. That updates the camera and visible scene, effects, particles, HUD-related labels and radar before the scene render. Three submits the directional shadow and color work. The recorder disables Three’s automatic reset and resets counters at the callback boundary, so physical counts include both passes. Its GPU timer covers the callback’s GL command stream. Browser presentation, per-pass durations, fragment counts, GPU clocks, external GPU load and driver compilation events are absent.

The same physical p95 changes appeared in both paired comparisons. Calls rose from 623 to 646, submitted triangles from 63,636 to 77,692 and cached programs from 26 to 47. Resident geometries fell from 248 to 229. Texture count stayed at one. Geometry and program counts are resource counts, not time or per-frame shader invocations.

The portable CPU census reuses the actual Wildfire world, v6 helicopter factory, GLB adapter, Niko GLB and installed Three.js r180. It reconstructs the settled landscape home-pad camera and light frusta at the captured resolution. It omits dynamic common objects and assumes rest pose, zero bob and camera kick. The physical receipts have no per-object timing or camera matrix. The reconstructed total agrees exactly with both observed p95 differences and with the first recorded frame in each pair.

| Source delta at home hover | Color draw / triangle delta | Shadow draw / triangle delta | Full draw / triangle delta |
|---|---:|---:|---:|
| v6 → GP01, Niko helicopter | +2 / +4,432 | +12 / +4,544 | +14 / +8,976 |
| v6 → GP01, 17 instanced roof boxes | +1 / +204 | +1 / +204 | +2 / +408 |
| GP01 → combined, Wildfire art | +6 / +3,198 | +1 / +1,474 | +7 / +4,672 |
| **Total** | **+9 / +7,834** | **+14 / +6,222** | **+23 / +14,056** |

The NC-03 software fixture supplies an independent check from another camera, at player (−40, −18), tick 435. It measured GP01 → NC-03 at 306 → 311 color draws and 42,582 → 45,774 color triangles. Shadow-inclusive counts went from 681 → 687 draws and 74,748 → 79,414 triangles. Shadow work alone increased by one draw and 1,474 triangles there as well. The different camera admits one fewer new color batch. [NC-03 fixture and evidence](https://github.com/OrionArchitekton/night-chopper/blob/c967dc4017251ec036deb9fc56038342f2505a8c/docs/nc03-review/README.md)

| Possible cause | Evidence and remaining scope |
|---|---|
| Aircraft and shadow geometry | The GP01 Niko has 59 opaque mesh instances, eight material definitions and 6,376 triangles in each of its color and shadow passes at home hover. v6 contributes 57 color submissions/1,944 triangles and 47 shadow submissions/1,832 triangles. Its translucent double-sided rotor disc contributes twice in color. Both builds retain one 2048² PCF soft directional shadow map. The GLB replaces v6’s non-shadow-casting aircraft spotlight with an emissive mesh. The new casters explain steady work. The counts do not identify the cause of a particular slow sample. |
| Wildfire structures, smoke and fill | Six baked Wildfire color batches use solid, glow and mist materials. Only solid/all casts a shadow. Eight static smoke columns contribute two unlit translucent batches, 320 triangles, one pass per batch, no depth writes, no shadow draws. The CPU projection gives 1,219 square pixels of summed geometric coverage before occlusion, about 0.145% of the home-hover viewport. That weakens large steady smoke overdraw at this pose. Other camera positions can cover more pixels. Dynamic hazard smoke and instanced ember weather predate GP01 and use the same source. |
| Surface shaders and shader compilation | Combined adds a procedural soot finish to six ground, seven road and 16 roof instances. It adds vertex interpolation and fragment shading to existing draws, without another texture, light or render pass. The fragment source uses three sine evaluations, a smoothstep and tint mixing. GPU instruction cost and driver shader compilation were unmeasured. The one first-fire program transition cannot explain all six spikes. |
| Asset streaming, bosses or context recovery | Combined had all seven expected model transfers and one ready active helicopter before sampling. v6 requested none. No boss appeared in the capture HUD. No context loss or restoration was recorded. Deferred driver work remains possible. Recovery’s guarded extra render cannot explain these slots. |
| CPU, HUD and visible pacing | CPU p95 was flat or 0.1 ms lower in combined, long-task overlap was zero and the following rAF was 16.6–16.7 ms for every 07 spike. The extra DOM HUD can affect browser work outside this GL query. The capture has no compositor timestamps or operator hitch annotations. |
| Query scope, driver scheduling, clock/power state and background work | Both builds produced both timing regimes. Identical combined frames had different timings and the slow 07 readings clustered near a refresh period. These facts motivate a negative control. Nothing in the capture independently measured a clock transition, preemption, driver stall or missed present. |

[Flight loop](https://github.com/OrionArchitekton/night-chopper/blob/db1318a49c3f25040b58e0c568e0f7b7a6dc4269/src/main.js#L503-L518) · [Scene submission](https://github.com/OrionArchitekton/night-chopper/blob/db1318a49c3f25040b58e0c568e0f7b7a6dc4269/src/view.js#L140-L170) · [GP01 asset adapter](https://github.com/OrionArchitekton/night-chopper/blob/5908f3d64ff9845830af61f3ca8f4adf2386d603/src/gp01-assets.js) · [Wildfire art](https://github.com/OrionArchitekton/night-chopper/blob/db1318a49c3f25040b58e0c568e0f7b7a6dc4269/src/nc03-highlands.js) · [Material assembly](https://github.com/OrionArchitekton/night-chopper/blob/db1318a49c3f25040b58e0c568e0f7b7a6dc4269/src/environment-art.js) · [Procedural surfaces](https://github.com/OrionArchitekton/night-chopper/blob/db1318a49c3f25040b58e0c568e0f7b7a6dc4269/src/environment-surfaces.js)

## Physical follow-up for the graphics and performance reviewer

Use protocol `NC-09-FIRE-QUERY-v1`. Both arms load the identical combined production game, assets, shaders, HUD, High settings and inputs. The only experimental variable is where the timer ends. Full (A) measures commands issued within the game callback. Empty (B) calls begin/end back to back before the game callback and renders the full game afterwards. Both retain the same one-in-eight cadence and results collection. The diagnostic retains legitimate zero-duration results and counts them distinctly from unresolved queries.

From the extracted NC-09 handoff directory, with its bundled, extracted `NC-10-KIT` subdirectory, run in PowerShell. The same relative paths work from a review checkout with the extracted original kit beside `dev/`. Python 3.9+ and local Chrome are sufficient to run the physical capture.

```powershell
py -3 dev/nc09/fire_probe.py --kit .\NC-10-KIT --check
py -3 dev/nc09/fire_probe.py --kit .\NC-10-KIT
```

1. Match the original ASTRAEUS-01 configuration. Use the same GPU, AC profile, driver, browser, fixed 60 Hz monitor, 1296 × 649 viewport/drawing buffer, DPR 1 and zoom. Verify actual hardware acceleration before attesting. Record any version change. One foreground review tab and one game loop throughout.
2. Start each slot in order. Keep the controls still during each 30 s warmup and 60 s capture. Slots 01/04 are full and 02/03 are empty. Four slots take six minutes of timed flight plus setup. A rejected slot requires a fresh complete series. The original record remains available for comparison.
3. Return the complete new `nc09-results/<session>` folder and any visible hitch notes with the slot and elapsed time. Check `summary.md`, coverage, query losses, raw order and both empty-minus-full differences (02−01 and 03−04). The inherited columns A1/B1/B2/A2 mean full/empty/empty/full. Check draw/triangle distributions and mission clocks across all four. Reanalyze only this diagnostic’s session with `py -3 dev/nc09/fire_probe.py --kit .\NC-10-KIT --analyze <session-directory>` using the actual folder path.

| Physical outcome | Decision |
|---|---|
| Empty queries also show refresh-length readings | Timings of this size can occur with no game draw between the markers. Prioritize timer/queue/driver investigation before changing content. Earlier or concurrent work can still affect the GPU. |
| Both full repeats reproduce the tail, empties stay small and sampling coverage is comparable | The tail depends on the measured scope in this experiment. A subsequent pass-level investigation could distinguish scene rendering, shadows or materials. The current control alone cannot blame any one effect. |
| The tail fails to recur, flips between repeats, or query coverage is poor | Record the outcome as inconclusive. Keep the full visual settings and preserve the samples. A zero-duration empty result can reflect timer resolution. |

The local review instrument changes the temporary recorder only. Close its browser window and stop its launcher to return to the original capture workflow. The new session folder is independent of the stock pacing series.

## Verification and evidence

Fresh Linux x86-64 builds used Node 24.22.1, npm 11.9.0, Vite 7.3.7 and Three.js 0.180.0. v6 passed 100/100 game tests and matched all 10 packaged runtime files. GP01 passed 104/104 and matched all 18 files. Combined passed 128/128 and matched all 18 files. Vite emitted its existing chunk-size warning. The CPU census reproduced byte-identical JSON on repeated runs. Six Python diagnostic tests and ten JavaScript recorder fixture tests passed. Headed Chromium 156 with SwiftShader also exercised four shortened flights through the review UI and rejected the physical-mode attempt before frame one. The RTX timer control and hands-on hitch observation are still open.

The handoff contains the four-slot table, all 1,800 time-ordered completed queries, the nine ≥15 ms rows across both builds, the CPU census, a timeline plot, test and build logs and software browser QA. The CSV timestamps distinguish elapsed capture time from the page rAF clock. Query and frame indices are one-based. The complete original physical receipts and stock kit are linked below.

[Original physical archive](https://chatgpt.com/library?file_id=libfile_fde3_f-485bd9f8ea648191b77eea23761cd2aa_3262671304888191993850a939227420&account_id=personal) · [Original combined kit](https://chatgpt.com/library?file_id=libfile_fde3_f-e3e6c2c33f488191b13fc96f839e606e_3262671304888191993850a939227420&account_id=personal)
