# Night Chopper: Afterlight 3D - Wave 6 Release Readiness and Evidence Gate Checklist (`v8.0.0`)

This release gate checklist under `docs/studio-transformation/release/` records the final Wave 6 verification state for Release Candidate **`v8.0.0`** on `codex/nc-studio-transformation-20261125`.

## 1. Automated Technical & Hardware GPU Gates (100% Green on `v8.0.0` RC)

- [x] **Master Findings Ledger Gate**: `node dev/validate-master-findings.mjs` exits `0` across all `124` findings (`GAME-01..26`, `GFX-001..042`, `SND-001..030`, `PERF-001..026`) with `0` `PENDING`, `0` `IN_PROGRESS`, `0` `IMPLEMENTED_NOT_VERIFIED`, `0` `BLOCKED`, `122` `VERIFIED`, `1` `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION` (`PERF-018`), and `1` `INTEGRATED_NOT_VERIFIED` (`SND-030`, strictly reserved for `HUMAN_REQUIRED` operator physical transducer listening).
- [x] **Acceptance Matrix Gate**: `node dev/validate-acceptance-matrix.mjs` exits `0` (`124/124` finding gates present, `0` banned Unicode long dashes across newly authored studio-transformation and QA files).
- [x] **Unit, Contract & Regression Suite**: `npm test` passes **`731 / 731`** (`0` failures, including `PERF-NEG-DT` launch-frame negative-`dt` clamp and `PERF-023` `view.js` `< 1,200 LOC` modular split contracts) on Node `v22.22.0` with zero external network fetches.
- [x] **Production Campaign Smoke Gate**: `node tests/campaign-smoke.mjs` and `wave6-production-smoke.json` pass **`60 / 60`** `missionOverhaul: true` sorties + **`60 / 60`** legacy sorties + **`20 / 20`** Storm Surge sorties (`0 / 53` Wave 0 defects remaining, `75 / 75` campaign evacuees preserved, `>= 5.0m` safe altitude corridors, `0` Frame-1 sling hijacks, `maxConcurrentCrises <= 1`).
- [x] **Production Vite Bundle & Perf Budget Gate**: `npm run build && node dev/perf-budget-gate.mjs` exits `0` (`violations = 0`, `three` sole runtime dependency, `eagerThree = false`, `initialJsGzip = 197,910 B <= 350,000 B`, `coreTransferGzip = 1,073,141 B`, `distWebpDedup = 209` saving `-4,333,634 B`, `maxStaticRenderables = 137 <= 220`).
- [x] **Strict Asset & License Provenance Gate**: `node dev/validate-assets.mjs --strict --require-arch-uv2` exits `0` (`85/85` quantized indexed GLBs, `47` with `TEXCOORD_1` UV2, `271/271` KTX2 parity, `147` `UASTC` + Zstd, `0` `ETC1S` `-orm.ktx2`, `bc7MiB = 129.06 <= 180 MiB`, `10` RGBE `.hdr` probes, `100%` SPDX `public/licenses/ASSET-PROVENANCE.md`).
- [x] **Audio Bank & Runtime Signal Gate**: `python3 dev/audio_bake/verify_audio_bank.py` exits `0` (`28` `CC0-1.0` core Opus files `1,380,000 B <= 1.60 MiB`, `16` MIT VHF radio clips `59,211 B <= 240 KiB`, `maxTruePeak <= -1.90 dBTP <= -1.5 dBTP`, loop `wrapStepDelta <= 0.015`, `sam_lock_alert` correlation `+0.9991`, `145/145` wired gameplay events, `canarySelfTestPassed: true`, `100%` SHA-256 parity in `public/licenses/AUDIO-PROVENANCE.md`).
- [x] **Multi-Backend Live Browser & Physical GPU Gate (`wave6-live-browser-final.json`)**: `overallPass: true`, `totalDefectsReproduced: 0` across physical `NVIDIA GeForce RTX 5060 Ti` (`10/10` stages + Hangar, `0` WebGL errors, `<= 0.01%` clipped white, `0` launch scanlines), physical `Intel(R) Graphics 0x7D67` iGPU (`Balanced` tier routing), `SwiftShader ?highEffects=1` (`rowOscRatio = 0.97x <= 1.35x`, `GFX-036`/`GFX-042` PASS), `?renderer=2d` Canvas2D fallback (`0` WebGL contexts, `100%` non-black), Desktop `15.35%` & Mobile `24.76%` / `27.09%` HUD occupancy (`>= 44x44px` touch controls including `#touch-suppress`), and live `44.1 kHz` WebAudio PCM (`rms = -18.21 dBFS`, `peak = -3.21 dBFS`, `clippedSamples = 0`).
- [x] **Typography & Secret Hygiene Gate**: Zero banned Unicode long dashes (`U+2013`, `U+2014`, `U+2015`) across live UI, newly authored `src/`, `tests/`, `docs/studio-transformation/`, `README.md`, and `CHANGELOG.md`; `gitleaks` clean.

## 2. Operator & Physical Hardware Gate (Explicitly Reserved for Dan and Elisabeth)

Per `PROGRAM-DIRECTIVE.md` Sections 10, 16, and 20, automated signal/emulation metrics never substitute for human taste or physical transducer/handheld playtesting:

- [ ] **`SND-030` Physical Listening Sign-Off (`HUMAN_REQUIRED`)**: 30-minute physical listening session by Dan and Elisabeth across (1) studio/open-back headphones, (2) desktop speakers, and (3) `< 180 Hz` laptop/phone speakers confirming musical warmth, clear life-safety alert priority, VHF radio intelligibility, and zero ear fatigue (`MASTER-FINDINGS.json` keeps `SND-030` at `INTEGRATED_NOT_VERIFIED` until human sign-off).
- [ ] **Physical Handheld Touch & USB/Bluetooth Gamepad Check**: Real phone/tablet portrait & landscape touch feel check (`#touch-suppress` Coolant thumb reachability) and physical standard controller thumbstick/bumper flight check (automated CDP touch & gamepad emulation already verified green).
- [ ] **Family + Veteran Subjective Playtest Sign-Off**: Final subjective fun and pacing sign-off across Rookie / Co-Pilot Assist and Ace / Storm Surge modes before merging `codex/nc-studio-transformation-20261125` to `main`.

## 3. Rollback Anchor & Save Compatibility

- **Baseline Tag**: `v7.0.0-baseline-4d15f59` (`4d15f5905ea6d9090221573881b4846c6dc89bc7`)
- **Save Compatibility**: LocalStorage `night-chopper-afterlight-3d-v1` and `-backup` retain backward- and rollback-compatible `SAVE_SCHEMA_VERSION = 7` JSON structure.
