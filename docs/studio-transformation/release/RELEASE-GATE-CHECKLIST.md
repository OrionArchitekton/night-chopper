# Night Chopper: Afterlight 3D - Wave 6 Release Readiness and Evidence Gate Checklist

This release gate checklist lives under `docs/studio-transformation/release/` from Wave 0 onward so every wave builds auditable release evidence incrementally rather than retroactively.

## 1. Automated Technical Gates (Must Be 100% Green Before Release Candidate)

- [ ] **Master Findings Ledger Gate**: `node dev/validate-master-findings.mjs` exits `0` with `0` `PENDING`, `0` `IN_PROGRESS`, `0` `IMPLEMENTED_NOT_VERIFIED`, and `0` `INTEGRATED_NOT_VERIFIED` items across all `124` findings (`GAME-01..26`, `GFX-001..042`, `SND-001..030`, `PERF-001..026`).
- [ ] **Unit & Invariant Suite**: `npm test` passes 100% on Node `v22.22.0` and `v24.22.1` with zero network fetches.
- [ ] **Production Campaign Smoke Gate**: `node tests/campaign-smoke.mjs` (including mandatory `missionOverhaul: true, urgentRescues: true, hotExtraction: true, fromInputController: true` sweeps) passes 100% across all 10 stages, Helicopter & Airplane, Rookie/Pilot/Ace, and unlocked Storm Surge, preserving all `75` campaign rescues and `>= 5.0m` safe altitude corridors.
- [ ] **Production Vite Bundle & Dependency Gate**: `npm run build` succeeds cleanly with `three` as the sole runtime dependency, initial Hangar JS gzip within budget, and zero missing KTX2/GLB/Opus/basis assets.
- [ ] **Asset & License Provenance Gate**: `node dev/validate-assets.mjs` verifies 0 ETC1S `-orm.ktx2` files, KTX2/GLB compression parity, and 100% commercial-safe SPDX/CC0-1.0/1st-party provenance (`public/licenses/`).
- [ ] **Performance & Lifecycle Leak Gate**: `node dev/perf-budget-gate.mjs` and Chromium CDP soak verify Stage 1/7 frame-time budgets, HiDPI VRAM cap (`<= 825 MiB` at `1080p DPR 1.7`), 10-stage campaign transition sweep (`<= +25 MiB` heap, `<= +15` live textures), and `20x` retry listener stability (`<= 0` drift).
- [ ] **Visual & Accessibility Gate**: Headless/hardware Chromium captures verify zero checkerboard water Z-clipping, zero `?highEffects=1` depth feedback striping, Snow/Glacier `DR >= 9.0x`, `?renderer=2d` compatibility fallback, and zero HUD bounding-box collisions across `1280x800`, `768x1024`, `844x390`, and `390x844`.
- [ ] **Audio Engineering Gate**: Static `emit()` coverage parity (`0` unmapped gameplay events), decoded Opus loop seam `wrapJump <= 0.015`, `sam_lock_alert.ogg` `Side/Mid <= -4.0 dB`, live Chromium PCM `-16 to -14 LUFS`, True Peak `<= -1.5 dBTP`, `Spk180 >= -3.2 dB`, and strict `sfxBus` vs `ambienceBus` isolation.
- [ ] **Typography Discipline Gate**: Zero Unicode long dashes (`U+2013`, `U+2014`, `U+2015`) across `index.html`, `src/`, `docs/studio-transformation/`, and commit messages.

## 2. Operator & Physical Hardware Gate (Explicitly Reserved for Dan and Elisabeth)

Automated metrics never substitute for human taste or physical transducer/touch verification:

- [ ] **`SND-030` Physical Listening Sign-Off**: 30-minute physical listening check on open-back/studio headphones AND bare laptop/phone speakers confirming musical warmth, clear alert priority, and zero ear fatigue.
- [ ] **Physical Touch & Gamepad Playtest**: Real phone/tablet portrait & landscape touch check (`#touch-suppress` Coolant reachability) and physical standard controller flight/altitude/coolant check.
- [ ] **Family + Veteran Playtest Acceptance**: Subjective playability and fun sign-off across Rookie/Co-Pilot Assist and Ace/Storm Surge modes.

## 3. Rollback Anchor

- **Baseline Tag**: `v7.0.0-baseline-4d15f59` (`4d15f5905ea6d9090221573881b4846c6dc89bc7`)
- **Save Compatibility**: LocalStorage `night-chopper-afterlight-3d-v1` and `-backup` retain backward-compatible `SAVE_SCHEMA_VERSION = 7` JSON structure.
