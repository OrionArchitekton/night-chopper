# Deliverable 5: Level-by-Level Performance Scorecards (Stages 1 to 10)

Every accessible campaign stage in Night Chopper: Afterlight 3D was benchmarked on **ASTRAEUS-01** (`NVIDIA GeForce RTX 5060 Ti`, Chrome `157.0.8103.80` ANGLE D3D11, `HIGH` quality preset, `dpr=1`) across `1920x1080` (`N=3` runs/stage) and `1280x720` (`N=2` runs/stage), supplemented by our **10-Stage Boss Stress Fixture** (`/dev/gpu-review.html?stage=<0..9>&boss=1&benchmark=1`) capturing boss spawning and phase-telegraph overhead.

Raw datasets: [`data/baseline-benchmarks.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/baseline-benchmarks.json) and [`data/cpu-profile-and-pacing.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/cpu-profile-and-pacing.json).

---

## 1. Cross-Stage Summary Scorecard (`1920x1080 High`, RTX 5060 Ti, Helicopter, N=3)

| Stage | Map / Biome | Boss Asset | Avg FPS | Median FPS | 1% Low FPS | 0.1% Low FPS | CPU p50 / max-p99 (ms) | GPU p50 / p95 (ms) | Draws p50 / p95 | Tris p50 / p95 | Est VRAM (MiB) | Progs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Stage 1** | Harbor Lights | Harbor Warden | `116.23` | `148.25` | `41.96` | `8.59` | `5.6 / 319.4` | `6.34 / 11.11` | `452 / 627` | `676k / 929k` | `531.19` | `232` |
| **Stage 2** | Neon Crossing | Crosswind | `80.09` | `140.20` | `11.12` | `1.32` | `6.3 / 152.8` | `6.76 / 12.98` | `378 / 543` | `693k / 985k` | `532.42` | `254` |
| **Stage 3** | Afterlight | Blackout | `87.65` | `129.94` | `29.88` | `2.34` | `6.8 / 217.7` | `7.12 / 12.51` | `459 / 627` | `561k / 760k` | `530.79` | `310` |
| **Stage 4** | Ember Ridge | Ridgekeeper | `82.59` | `139.24` | `14.18` | `1.31` | `6.3 / 152.9` | `6.58 / 10.84` | `443 / 495` | `548k / 583k` | `533.86` | `313` |
| **Stage 5** | Frostline | Whiteout | **`59.49`** | `105.64` | `9.75` | `2.03` | `8.7 / 644.1` | `8.63 / 17.15` | `429 / 613` | `559k / 820k` | `514.65` | `262` |
| **Stage 6** | Dawn Citadel | Daybreak | `61.50` | **`89.74`** | `9.81` | `2.05` | `10.4 / 435.3` | **`10.42 / 19.35`** | `565 / 778` | `761k / 873k` | **`536.01`** | `327` |
| **Stage 7** | Rainfall Basin | Downpour | **`56.73`** | `112.76` | **`7.59`** | `1.33` | `7.5 / 532.7` | `8.29 / 15.71` | **`618 / 747`** | **`817k / 866k`** | `519.28` | **`341`** |
| **Stage 8** | Wildfire Reach | Firebrand | `95.64` | `142.44` | `8.07` | `2.36` | `5.9 / 160.5` | `6.61 / 10.09` | `439 / 536` | `562k / 625k` | `530.09` | `328` |
| **Stage 9** | Polar Crown | Borealis | `85.20` | `122.84` | `38.88` | `2.86` | `6.9 / 174.5` | `7.70 / 12.44` | `533 / 719` | `601k / 829k` | `534.66` | `253` |
| **Stage 10** | Stormbreak Caldera | Tempest | `95.77` | `137.11` | `26.73` | `2.38` | `6.4 / 122.6` | `6.86 / 10.54` | `500 / 550` | `588k / 621k` | `533.61` | `329` |

---

## 2. `1280x720 High` Companion Scorecard (RTX 5060 Ti, N=2)

| Stage | Avg FPS | Median FPS | 1% Low FPS | 0.1% Low FPS | CPU p50 (ms) | GPU p50 / p95 (ms) | Draws p50 / p95 | Tris p50 | Est VRAM (MiB) | Est Tex (MiB) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Stage 1** | `77.50` | `133.55` | `4.36` | `2.29` | `6.6` | `6.47 / 11.96` | `433 / 618` | `664k` | `384.29` | `239.45` |
| **Stage 2** | `87.19` | `148.23` | `23.11` | `8.19` | `5.8` | `6.34 / 10.63` | `390 / 569` | `705k` | `386.33` | `240.17` |
| **Stage 3** | `90.36` | `126.77` | `27.37` | `13.41` | `6.8` | `6.89 / 12.54` | `461 / 645` | `556k` | `368.52` | `225.04` |
| **Stage 4** | `105.33` | `154.70` | `19.98` | `1.60` | `6.3` | `5.62 / 8.42` | `468 / 490` | `564k` | `370.20` | `223.39` |
| **Stage 5** | **`56.01`** | `116.53` | `8.97` | `1.28` | `7.8` | `7.36 / 20.14` | `387 / 611` | `539k` | `367.33` | `222.35` |
| **Stage 6** | `69.60` | `102.26` | `7.28` | `2.31` | `10.6` | `8.62 / 14.94` | `511 / 708` | `620k` | `388.88` | `241.34` |
| **Stage 7** | `74.14` | `126.03` | `15.95` | `2.93` | `7.2` | `7.26 / 13.04` | `531 / 751` | `614k` | `388.90` | `243.23` |
| **Stage 8** | `89.57` | `129.69` | `22.10` | `4.68` | `7.2` | `6.86 / 11.58` | `521 / 551` | `616k` | `368.01` | `222.65` |
| **Stage 9** | `57.54` | `129.94` | `6.40` | `1.21` | `7.8` | `6.75 / 13.07` | `519 / 742` | `593k` | `371.64` | `224.60` |
| **Stage 10** | `95.30` | `139.87` | `11.39` | `2.50` | `6.1` | `6.21 / 9.69` | `499 / 565` | `586k` | `386.38` | `239.80` |

Notice how `1080p` (`2.07M` px) vs `720p` (`0.92M` px) increases framebuffer/renderbuffer VRAM by **`~147 MiB`** (`~531 MiB` vs `~384 MiB`), yet median GPU frame time only rises by `0.3 - 1.8 ms` on RTX 5060 Ti, proving steady-state RTX 5060 Ti is **submission/CPU-bound and shader-stall-bound**, not fill-rate-bound at `1080p DPR 1` (unlike Intel iGPU or `1440p DPR 1.7`).

---

## 3. Boss Stress Fixture Across All 10 Maps (`/dev/gpu-review.html`, RTX 5060 Ti `1920x1080`)

| Stage | Map | Boss Model (`ready`) | `configureMs` | `devTris` (HUD bug) | True Full-Frame Wrapped Tris (p50) | Wrapped Draws (p50) | Avg FPS During Fixture | Programs Linked |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Stage 1** | Harbor Lights | `boss-stage-0-harbor-warden` | `19,577 ms` | `1` | `649,915` | `443` | `90.83` | `181` |
| **Stage 2** | Neon Crossing | `boss-stage-1-crosswind` | `8,951 ms` | `1` | **`692,911`** | `421` | `96.34` | `153` |
| **Stage 3** | Afterlight | `boss-stage-2-blackout` | `6,052 ms` | `1` | `523,142` | `415` | `124.08` | `163` |
| **Stage 4** | Ember Ridge | `boss-stage-3-ridgekeeper` | `5,949 ms` | `1` | `556,259` | `469` | `154.30` | `166` |
| **Stage 5** | Frostline | `boss-stage-4-whiteout` | `5,487 ms` | `1` | `544,555` | `410` | `133.94` | `165` |
| **Stage 6** | Dawn Citadel | `boss-stage-5-daybreak` | `4,611 ms` | `1` | `626,400` | **`564`** | **`80.83`** | `177` |
| **Stage 7** | Rainfall Basin | `boss-stage-6-downpour` | `8,367 ms` | `1` | `566,071` | `464` | `112.75` | `170` |
| **Stage 8** | Wildfire Reach | `boss-stage-7-firebrand` | `4,880 ms` | `1` | `516,369` | `403` | `171.85` | `164` |
| **Stage 9** | Polar Crown | `boss-stage-8-borealis` | `6,233 ms` | `1` | `520,113` | `446` | `117.32` | `165` |
| **Stage 10** | Stormbreak Caldera | `boss-stage-9-tempest` | `3,994 ms` | `1` | `487,972` | `381` | `155.40` | `163` |

---

## 4. Per-Stage Technical Diagnostic Cards

1. **Stage 1: Harbor Lights (`harbor`)**: Coastal open water + harbor vessels + moving boats + dynamic `Reflector` 512px pass. Best steady-state average (`116.23 FPS` 1080p) yet worst first-load shader link stall (`71.22%` CPU in `getProgramInfoLog`) and `19.58s` boss configure time (`cpu-profile-and-pacing.json`).
2. **Stage 2: Neon Crossing (`canal`)**: Dense suspended highway/rail spans (`tris p95 = 985,247`, highest 1080p/boss geometry peak `692,911` tris) + canal water reflections + neon signage. Severe mid-flight hitching drops `1% low` to `11.12 FPS` (`0.1% low = 1.32 FPS`).
3. **Stage 3: Afterlight (`blackout` / city grid)**: Searchlight beams + `Blackout` radar jam FX (`syncBlackout`) + city tower canyons. `310` shader programs compiled (`gpu p50 = 7.12 ms`), tested cleanly on Intel iGPU (`38.57 FPS` 720p High).
4. **Stage 4: Ember Ridge (`canyon`)**: Dry canyon slabs (`water.visible = false`), multi-height `terrainEntry` ray clipping for low shots, high-elevation thermal geometry (`313` programs). `82.59 FPS` 1080p avg; `1% low = 14.18 FPS` (`0.1% low = 1.31 FPS`).
5. **Stage 5: Frostline (`glacier` / cableway)**: Dynamic `CABLE_PYLONS` moving gondola (`frostline-cable.js`), white snow glare + AO contrast, high CPU spikes (`cpu p99 max = 644.1 ms`, `avg = 59.49 FPS` 1080p, `56.01 FPS` 720p).
6. **Stage 6: Dawn Citadel (`citadel`)**: Highest steady-state **GPU frame time** across all 10 stages (`gpuP50 = 10.42 ms`, `gpuP95 = 19.35 ms`, lowest `medianFps = 89.74 FPS`, highest `draws p95 = 778`) driven by monumental citadel blocks, multi-tier lighting slots, and dense obstacle shadows.
7. **Stage 7: Rainfall Basin (`rain` / weather front)**: **Heaviest overall stage**: lowest 1080p avg (`56.73 FPS`), lowest `1% low` (`7.59 FPS`), highest `draws p50` (`618`), highest `tris p50` (`816,590`), and highest program churn (`341` programs). Active rain sheets + translucent wet billboards + water reflection + storm lighting saturate CPU submission and fragment overdraw (`754` draws peak / `27.84 FPS` on Intel iGPU 720p High).
8. **Stage 8: Wildfire Reach (`wildfire`)**: Dry wildfire terrain (`water.visible = false`) + heavy orange/amber particle plume + dynamic tender crossing hazard (`wildfire-tender-crossing.js`). High median FPS (`142.44 FPS`) punctuated by heavy async compile stalls (`1% low = 8.07 FPS`).
9. **Stage 9: Polar Crown (`snow`)**: Blizzard wind streaks + polar ice reflections (`draws = 533 / 719`, `38.88 FPS` 1% low at 1080p, drops to `6.40 FPS` 1% low / `57.54 FPS` avg in 720p run due to async compile placement inside sampling window).
10. **Stage 10: Stormbreak Caldera (`volcano`)**: Lava/caldera glow (`329` programs), elevated obstacle & combat density (`drawRadar` peaked at `4.74%` self CPU time in CDP sampling), strong steady-state throughput (`95.77 FPS` 1080p, `29.75 FPS` Intel iGPU 720p High).
