# Night Chopper: Afterlight 3D - Version 8.0.0 Release Candidate Manifest

- **Product**: Night Chopper: Afterlight 3D
- **Release Candidate Version**: `8.0.0` (`package.json`, `package-lock.json`, `src/config.js`, `README.md`, `CHANGELOG.md`)
- **Save Schema Compatibility**: `SAVE_SCHEMA_VERSION = 7` (100% forward- and rollback-compatible across `v3`, `v4`, `v6`, `v7`, and `v8.0.0` local saves and JSON backups)
- **Integration Branch**: `codex/nc-studio-transformation-20261125`
- **Audited Baseline**: `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (immutable rollback tag `v7.0.0-baseline-4d15f59`)
- **Verified Integrated Code Commit**: `d40d5de3b2b57e6a7e9820a11c4c639fdfdf9c02`
- **Independent Wave 6 QA Sign-Off Commit**: `b7d5edcd58891f7a29272bceb0c0d826efe51678`
- **Runtime Dependencies**: `three` (`^0.180.0`, MIT) - **`0` new runtime npm dependencies introduced**

---

## 1. Studio Specialist Branch & Integration Provenance

| Agent | Role | Specialist Branch | Tip Commit(s) | Integration Commit(s) | Delivered Scope |
| --- | --- | --- | --- | --- | --- |
| `gameplay-dir` | Agent 01: Gameplay & Combat Director | `codex/nc-studio-gameplay` | `e5af011`, `1f0b484` | `8171880`, `feada8a`, `658db5e` | `26/26` `GAME-01..26` simulation, `SortieDirector`, 8 Keystones, Storm Surge, fixed-wing & co-pilot parity |
| `graphics-dir` / `gfx-lead` | Agent 02: Graphics & Rendering Director | `codex/nc-studio-graphics` | `7c38b80`, `3e37912` | `0258846`, `d40d5de` | `SceneDepthRenderPass` linear AgX HDR, water/shoreline Z-clearance, FBM ripples, triplanar cliffs, Snow/Glacier contrast, soft-depth VFX |
| `audio-dir` | Agent 03: Audio & Music Director | `codex/nc-studio-audio` | `ed5ad83`, `030c50d` | `04fcaab`, `edf0897`, `658db5e` | 6-bus mixer + `-1.5 dBTP` limiter, `145/145` events, `28` CC0 Opus cues/stems (`1.316 MiB`), 5 suites, 10 boss beds, `16` VHF radio clips (`57.8 KiB`) |
| `perf-arch` | Agent 04: Engine Performance Architect | `codex/nc-studio-perf` | `f6fc4a8`, `c707156` | `e26b865`, `374788f` | `0.00%` shader-log stall, `-52.1%` HiDPI VRAM, `-85.5%` heap leak fix, 5-tier quality, `144 Hz` pose alpha, spatial hash, SDF workers, `209` WebP dedup |
| `ui-input` | Agent 05: UI, HUD & Accessibility Lead | `codex/nc-studio-ui-input` | `7846094`, `8718a11` | `072fc96`, `658db5e` | `#touch-suppress` (`>=44px`), full Gamepad + remapping, `#mission-mechanic-card`, Hot Launch, Co-Pilot Assist, `15.35%` desktop / `<=27.09%` mobile HUD |
| `tech-art` | Agent 06: 3D Technical Artist & Pipeline | `codex/nc-studio-tech-art` | `d86f832`, `97b1b19`, `82c47f5`, `0cd5b20` | `841e141`, `374788f` | `85/85` quantized indexed GLBs (`47` UV2), `10` `LOD0/LOD1` landmarks, `1:1` metric crew/vehicles/cutters, `271/271` KTX2s (`0` ETC1S ORM), SPDX provenance |
| `mission-world` | Agent 07: Mission & World Designer | `codex/nc-studio-missions` | `df12fac`, `6fcc226` | `37d02b2`, `4f9e7df`, `0258846` | `src/world-setpieces.js`, `src/rescue-visuals.js`, `10/10` `world.farpPad`, `forwardVessel`, 10 biome roof crowns & Beer-Lambert water |
| `integration-arch` | Agent 08: Lead Systems & Integration Architect | `codex/nc-studio-arch` | `5d7fd3d`..`d40d5de` | `0258846`, `d40d5de` | System contracts, `WP-01..WP-24` DAG, cross-domain `main.js`/`view.js` wiring, `PERF-023` `view.js` split (`988` LOC), `PERF-NEG-DT` clamp |
| `qa-lead` / `qa-verifier` | Agent 09: Independent QA & Verification Lead | `codex/nc-studio-qa` | `3f32382`, `eb36a1a`, `aeb8a3b`, `b7d5edc` | `37e3127`, `787c377`, `b7d5edc` | `ACCEPTANCE-MATRIX.md`, `live-browser-acceptance.mjs`, `PERF-NEG-DT` catch & re-verify, `STUDIO-QUALITY-REVIEW.md` (`0` `src/` edits) |
| `release-ev` | Agent 10: Release & Evidence Engineer | `codex/nc-studio-transformation-20261125` | `bdecc23`..`bde0781` + `v8.0.0` RC | Integration branch | Verbatim 4-audit preservation (`201` files), `MASTER-FINDINGS.json` + validator, `v8.0.0` version & release dossier |

---

## 2. Built Artifact, Asset & Budget Summary (`dist/`)

| Budget / Artifact Metric | Baseline (`v7.0.0`) | `v8.0.0` RC Measured | Studio Budget / Target | Verdict |
| --- | ---: | ---: | --- | :---: |
| Initial Hangar JS Gzip (`index` + `game-shared`) | `147.65 KiB` | `197,910 B` (`193.27 KiB`) | `<= 350,000 B` (`eagerThree = false`) | **PASS** |
| Core Flight Transfer Gzip | - | `1,073,141 B` (`1.023 MiB`) | `<= 1,075,200 B` | **PASS** |
| Total App JS+CSS Gzip | - | `1,123,047 B` (`1.071 MiB`) | `<= 1,187,840 B` | **PASS** |
| `src/view.js` Entry Module Size (`PERF-023`) | `3,156+` LOC | `988` LOC (5 decoupled modules) | `< 1,200` LOC | **PASS** |
| Quantized Indexed 3D GLBs (`public/atlas`, `gp01`) | Mixed / `toNonIndexed` | `85 / 85` (`47` with `TEXCOORD_1` UV2) | `100%` quantized & indexed | **PASS** |
| KTX2 GPU Texture Parity & ORM Fidelity | `138` KTX2 (`36` ETC1S ORM) | `271 / 271` KTX2 (`147` UASTC, `0` ETC1S ORM) | `1:1` parity, `0` ETC1S ORM, `<= 180 MiB` BC7 (`129.06 MiB`) | **PASS** |
| Redundant `dist/` WebP Pruning (`PERF-017`) | `0` pruned (`7.02 MiB` dup) | `209` pruned (`-4,333,634 B`) | Prune KTX2-backed `dist/` WebPs | **PASS** |
| Core Opus Audio Bank (`public/audio/*.ogg`) | `15` files (`402.5 KiB`) | `28` files (`1,380,000 B` / `1.316 MiB`) | `<= 1.60 MiB`, `<= -1.5 dBTP`, `wrap <= 0.015` | **PASS** |
| Optional VHF Radio Dispatch Pack (`public/audio/radio/*.ogg`) | None | `16` files (`59,211 B` / `57.8 KiB`) | `<= 240 KiB`, `0` fetches when `off` | **PASS** |
| Max Static Scene Renderables (Stages 1..10) | Unbounded | `137` | `<= 220` | **PASS** |
| Desktop `1280x720` HUD Union Occupancy | `32.35%` | `15.35%` | `<= 16.0%` | **PASS** |
| Mobile `844x390` / `390x844` HUD+Touch Occupancy | `57.41%` / `51.49%` | `27.09%` / `24.76%` | `<= 28.0%`, `>= 44x44px`, `0` overlaps | **PASS** |
| Composite Studio Visual / Gameplay Scores | `5.3 / 10` / `6.6 / 10` | `8.9 / 10` / `9.0 / 10` | `>= 8.7 / 10` visual, `0` P0/P1 defects | **PASS** |

---

## 3. Master 124-Finding Reconciliation Summary

| Source Audit | Total | `VERIFIED` | `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION` | `INTEGRATED_NOT_VERIFIED` (Human Gate) | `PENDING` / `IN_PROGRESS` / `BLOCKED` |
| --- | ---: | ---: | ---: | ---: | ---: |
| `gameplay-audit-20261125` (`GAME-01..26`) | `26` | `26` | `0` | `0` | `0` |
| `graphics-audit-20261125` (`GFX-001..042`) | `42` | `42` | `0` | `0` | `0` |
| `audio-audit-20261125` (`SND-001..030`) | `30` | `29` | `0` | `1` (`SND-030`) | `0` |
| `perf-audit-20261125` (`PERF-001..026`) | `26` | `25` | `1` (`PERF-018`) | `0` | `0` |
| **Total** | **`124`** | **`122`** | **`1`** | **`1`** | **`0`** |

## 4. Operator Release Gate Before Merging to `main`

1. **`SND-030` Physical Listening Sign-Off (`HUMAN_REQUIRED`)**: Dan and Elisabeth 30-minute listening session on studio headphones + bare laptop/phone speakers (protocol in [`ROLLBACK-AND-RELEASE-RUNBOOK.md`](./ROLLBACK-AND-RELEASE-RUNBOOK.md)).
2. **Subjective Playtest & Physical Handheld/Gamepad Feel**: Operator confirmation of Rookie / Co-Pilot Assist and Ace / Storm Surge feel before tagging `v8.0.0` on `main`.
