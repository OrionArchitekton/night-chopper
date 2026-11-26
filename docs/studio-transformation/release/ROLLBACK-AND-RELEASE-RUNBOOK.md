# Night Chopper: Afterlight 3D - Rollback, 6-Layer Verification, and Release Runbook (`v8.0.0`)

## 1. Release Candidate & Rollback Reference

- **Target Release Version**: `v8.0.0` (`VERSION = '8.0.0'`, `SAVE_SCHEMA_VERSION = 7`)
- **Program Integration Branch**: `codex/nc-studio-transformation-20261125`
- **Pre-Transformation Baseline Release**: `v7.0.0` (`SAVE_SCHEMA_VERSION = 7`)
- **Pre-Transformation Canonical Commit SHA**: `4d15f5905ea6d9090221573881b4846c6dc89bc7`
- **Immutable Baseline Git Tag**: `v7.0.0-baseline-4d15f59`

### Emergency Rollback Procedure (Zero Save Data Loss)

Because `v8.0.0` preserves `SAVE_SCHEMA_VERSION = 7` with additive optional keys (`assist`, `keyBindings`, `gamepadBindings`, `dynamicRangeMode`, `spatialMode`, `radioVoiceMode`) and tolerant readers in `src/progress.js`, rolling back to `v7.0.0-baseline-4d15f59` preserves all existing unlocked campaign stages, medals, Rank-3 upgrades, Specialist Keystones, and backup JSON exports in `localStorage` (`night-chopper-afterlight-3d-v1` and `night-chopper-afterlight-3d-v1-backup`):

```bash
export PATH="/home/orion/.nvm/versions/node/v22.22.0/bin:/home/orion/.local/bin:$PATH"

# 1. Confirm immutable baseline tag resolves to 4d15f5905ea6d9090221573881b4846c6dc89bc7
git rev-parse v7.0.0-baseline-4d15f59^{commit}

# 2. Materialize isolated rollback verification worktree and build clean v7.0.0 dist/
git worktree add /home/orion/.worktrees/codex/nc-rollback-verify v7.0.0-baseline-4d15f59
npm --prefix /home/orion/.worktrees/codex/nc-rollback-verify test
npm --prefix /home/orion/.worktrees/codex/nc-rollback-verify run build
```

## 2. Reproducible `v8.0.0` Build & 6-Layer Verification Command Suite

Run all automated gates from `/home/orion/.worktrees/codex/nc-studio-transformation-20261125` under Node `v22.22.0`:

```bash
export PATH="/home/orion/.nvm/versions/node/v22.22.0/bin:/home/orion/.local/bin:$PATH"
cd /home/orion/.worktrees/codex/nc-studio-transformation-20261125

# Layer 1-3: Production Vite bundle, asset compression/UV2/VRAM gate, audio bank gate, and perf budget gate
npm run build
node dev/perf-budget-gate.mjs
node dev/validate-assets.mjs --strict --require-arch-uv2
python3 dev/audio_bake/verify_audio_bank.py

# Layer 2 & Governance: 124/124 master findings ledger, acceptance matrix, 731 unit tests, and 60/60 + 20/20 campaign smoke
node dev/validate-master-findings.mjs
node dev/validate-acceptance-matrix.mjs
npm test
node tests/campaign-smoke.mjs
node tests/campaign-smoke.mjs --storm-surge pilot

# Layer 4-6: Sharded multi-backend live browser acceptance (RTX 5060 Ti, Intel 0x7D67, SwiftShader ?highEffects=1, ?renderer=2d, HUD/touch, WebAudio PCM)
node tests/live-browser-acceptance.mjs --stages=1,2,3,4,5 --suite=gpu
node tests/live-browser-acceptance.mjs --stages=6,7,8,9,10 --suite=gpu --merge
node tests/live-browser-acceptance.mjs --suite=swiftshader --merge
```

## 3. Operator Physical Listening & Sign-Off Protocol (`SND-030` + Hardware Feel)

`SND-030` (`1 / 124`) is intentionally kept in `INTEGRATED_NOT_VERIFIED` (`HUMAN_REQUIRED`) until Dan and Elisabeth complete physical transducer listening:

1. Serve the verified production bundle locally:
   ```bash
   export PATH="/home/orion/.nvm/versions/node/v22.22.0/bin:/home/orion/.local/bin:$PATH"
   npx --prefix /home/orion/.worktrees/codex/nc-studio-transformation-20261125 vite preview --host 127.0.0.1 --port 4180
   ```
2. Open `http://127.0.0.1:4180/` in desktop Chrome and listen for ~30 minutes across:
   - **Open-back / studio headphones** (`Spatial Audio: HRTF`, `Dynamic Range: Theater`): verify Hangar Nocturne warmth, Stage 1 Coast Guard Cutter & helicopter vs `SF-12` engine separation, Stage 3 Grid Blackout `1.2s` vacuum drop, Stage 7 velvet rain + flood surge, Stage 10 `Tempest` Phase 1-3 boss stem escalation -> `D Major` Victory coda, and VHF radio callout clarity (`On` / `Brief` / `Off`).
   - **Bare laptop / phone speakers (`< 180 Hz` rolloff)** (`Spatial Audio: Stereo`, `Dynamic Range: Night`): verify SAM lock cadence, low-altitude warning horn, and hoist latch remain unmistakable in mono/small-speaker playback without harsh `2-4 kHz` ear fatigue.
3. Optional secondary remote node setup (`PERF-018` on `ATLAS-01` `RTX 3090`, only if remote Linux GPU CI is desired in addition to primary `ASTRAEUS-01` `RTX 5060 Ti`):
   - Run operator `sudo npx playwright install-deps chromium` and `sudo usermod -aG render,video orion` on `ATLAS-01`.
4. Upon operator approval of `SND-030`, promote `SND-030` from `INTEGRATED_NOT_VERIFIED` to `VERIFIED` in `MASTER-FINDINGS.json`, tag `v8.0.0`, and fast-forward/merge onto `main`.

## 4. Final Program Reconciliation Table (Section 22)

| Discipline | Original Findings | Verified (`VERIFIED`) | Equivalent (`VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION`) | Blocked (`BLOCKED`) | Human Gate (`INTEGRATED_NOT_VERIFIED`) | Silent Deferrals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Gameplay (`GAME-01..26`) | `26` | `26` | `0` | `0` | `0` | `0` |
| Graphics (`GFX-001..042`) | `42` | `42` | `0` | `0` | `0` | `0` |
| Audio (`SND-001..030`) | `30` | `29` | `0` | `0` | `1` (`SND-030`) | `0` |
| Performance (`PERF-001..026`) | `26` | `25` | `1` (`PERF-018`) | `0` | `0` | `0` |
| **Total** | **`124`** | **`122`** | **`1`** | **`0`** | **`1`** | **`0`** |
