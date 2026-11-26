# Night Chopper: Afterlight 3D - Graphics Audit Checkpoint

**Audit Date:** 2026-11-25
**Authoritative Repo:** `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`)
**Baseline Branch / SHA:** `main` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`, PR #48)
**Audit Worktree:** `/home/orion/.worktrees/codex/night-chopper-graphics-audit-20261125`
**Audit Branch:** `codex/night-chopper-graphics-audit-20261125`
**Current Status:** COMPLETE

## Phase Progress

- [x] Step 1: Isolated audit worktree created, canonical repo verified clean at `4d15f59`, Chrome WebGL2 GPU backend probed.
- [x] Step 2: Static asset, GLB, WebP, KTX2, and HDR telemetry (`telemetry/asset-inventory.json`).
- [x] Step 3: Live multi-angle game capture across all 10 levels, aircraft, bosses, VFX, and UI (`evidence/raw/`, `telemetry/live-render-metrics.json`).
- [x] Step 4: Annotated diagnostic plates (`evidence/annotated/diag-01..13.png`) and isolated real-time WebGL2 before/after studies (`evidence/studies/study-01..03.png`).
- [x] Step 5: Author all 12 deliverables (`01`..`12`) + `backlog.json` (`42` GFX items) + `README.md`.
- [x] Step 6: Automated validation (`validate-audit-deliverables.mjs`), zero banned dashes check, and clean git receipt.

## Key Telemetry Recorded (Step 2)

- `glbs`: 70 files, `6,415,888` bytes, `136,254` total triangles, `70/70` missing `TEXCOORD_1`.
- `webps`: 251 files, `7,365,042` bytes compressed (`532,889,295` bytes ~508.2 MiB uncompressed RGBA8+mips).
- `ktx2`: 138 files, `7,100,577` bytes (`102` ETC1S including all `36` `-orm.ktx2` maps, `36` UASTC); `113` WebP assets lack KTX2 counterparts.
- `hdr`: 10 probes, `552,199` bytes, `256x128` RGBE (`islands-ibl.hdr` max `1.94`, `canal-ibl.hdr` max `1.58`, `canyon-ibl.hdr` max `8.20`).
- `npm test`: `604/604` pass on Node `v24.22.1`.

## Commit Ledger

- Baseline: `4d15f5905ea6d9090221573881b4846c6dc89bc7`
