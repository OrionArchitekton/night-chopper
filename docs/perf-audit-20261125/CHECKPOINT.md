# Night Chopper Performance Audit Checkpoint (2026-11-25)

- Authoritative repo: `/home/orion/src/play/night-chopper` (untouched on `main`)
- Commit SHA: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0`, PR `#48`)
- Isolated worktree: `/home/orion/.worktrees/codex/nc-perf-audit-20261125`
- Isolated branch: `codex/nc-perf-audit-20261125`

## Completed Phases

- **Phase 1 (`bb3e10b`)**: Isolated worktree created, `604/604` unit tests pass (`17.81s`), `npm run build` succeeds (`3.12s`, `24.8 MB` `dist/`).
- **Phase 2 (`bb3e10b`)**: `data/hardware-inventory.json` and `data/asset-census.json` verified across ASTRAEUS-01 (`RTX 5060 Ti`, `Intel DEV_7D67`, `WSL2 llvmpipe/SwiftShader`), ATLAS-01 (`RTX 3090`, headless EGL blockers identified), HERMES-01, and EDGE-01.
- **Phase 3 (`e4be6f3`)**: `data/baseline-benchmarks.json`, `data/cpu-profile-and-pacing.json`, `data/diagnostics-anomalies.json`, and `data/lifecycle-soak.json` captured and committed.
- **Phase 4 (`experiments/ab-results.json`, `/tmp/nc-perf-exp-20261125` removed cleanly)**:
  - `Exp A` (`604/604` pass): Non-MSAA `renderTarget2` + cached radar bg + culled water reflection cut Stage 7 HiDPI VRAM `-224.45 MiB` (`1,036.97 -> 812.52 MiB`), GPU p50 `-18.0%`, and boosted `1% low FPS` `+73.8%` (`32.20 -> 55.94 FPS`).
  - `Exp B` (`604/604` pass): Production `checkShaderErrors=false` + `csm-shadows.js` `'dispose'` cleanup cut 6-stage campaign JS heap leak by `-132.37 MiB` (`197.67 -> 65.30 MiB`, `-67%`), reduced listeners `288 -> 210` (`-78`), cut Stage 1 `cpuMax` `-53.5%` (`2,733.7 -> 1,271.3 ms`), and isolated remaining `gl.getProgramParameter(LINK_STATUS)` (`73.9%` startup CPU) & secondary `+117` texture retention.
  - `Exp C` (`604/604` pass): Proved `FlightGame.tick()` runs in `58.9 us` (`0.36%` of 16.6 ms frame), fixed multi-tick `controls` trigger replay and `.filter()`/`get target()` allocations, and calibrated spatial-hash threshold to dense maps (`N >= 24`).
- **Phase 5 & 6**: Authored `README.md`, Deliverables `1..16` (`01` through `13`), and machine-readable `backlog.json` (`PERF-001`..`PERF-026`, all 14 mandatory fields verified), passed zero long-dash, schema, canonical-diff, and gitleaks checks.
