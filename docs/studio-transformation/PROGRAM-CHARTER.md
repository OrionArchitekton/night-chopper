# Night Chopper: Afterlight 3D - Complete Studio Transformation Program Charter

## 1. Mission and Scope

This charter governs the complete multi-discipline studio transformation of **Night Chopper: Afterlight 3D** (`OrionArchitekton/night-chopper`), elevating the shipped `v7.0.0` release into a cohesive, studio-grade 3D arcade search-and-rescue action experience across gameplay, 3D rendering, technical art, hybrid acoustic/musical direction, UI/input/accessibility, and cross-device engine performance.

Every single finding across all four independent 2026-11-25 domain audits (`124` total findings: `26 GAME + 42 GFX + 30 SND + 26 PERF = 124`) is ingested into the authoritative machine-readable ledger ([`MASTER-FINDINGS.json`](./MASTER-FINDINGS.json)) and tracked to verified completion or explicit operator-gated disposition with **zero silent deferrals**.

## 2. Baseline, Isolation, and Rollback Anchor

- **Canonical Repository (Read-Only During Program Execution)**: `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`, untouched on clean `main`)
- **Audited Baseline Version**: `7.0.0` (`SAVE_SCHEMA_VERSION = 7`, `604/604` baseline unit tests passing)
- **Audited Baseline Commit SHA**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`Merge pull request #48 from OrionArchitekton/codex/nc-wp14-qa-release`)
- **Immutable Rollback Tag**: `v7.0.0-baseline-4d15f59` -> `4d15f5905ea6d9090221573881b4846c6dc89bc7`
- **Program Integration Worktree & Branch**: `/home/orion/.worktrees/codex/nc-studio-transformation-20261125` on branch `codex/nc-studio-transformation-20261125`
- **Source Audit Worktrees (Strictly Read-Only)**:
  1. Gameplay (`GAME-01..GAME-26`): `/home/orion/.worktrees/codex/night-chopper-gameplay-audit-20261125-agy` (`c8ff9eb6832926775cc7188c143ff757f00d1053`)
  2. Graphics (`GFX-001..GFX-042`): `/home/orion/.worktrees/codex/night-chopper-graphics-audit-20261125` (`18b292405de1c4747d998f1ca538c2fa279aca78`)
  3. Audio (`SND-001..SND-030`): `/home/orion/.worktrees/codex/night-chopper-audio-audit-20261125` (`a7cc74947dc7153ddcd764782a67a9ac08690867`)
  4. Performance (`PERF-001..PERF-026`): `/home/orion/.worktrees/codex/nc-perf-audit-20261125` (`b0a4a547412f63d62230a51be8b44b33b40980b5`)

Instant deterministic rollback to the pre-transformation state is guaranteed at any point via git tag `v7.0.0-baseline-4d15f59` (`4d15f5905ea6d9090221573881b4846c6dc89bc7`) while preserving backward-compatible `v3/v4/v6/v7` local save schemas.

## 3. Ten-Agent Studio Governance Model

The transformation operates as a 10-specialist swarm coordinated via isolated git worktrees and merged deterministically onto `codex/nc-studio-transformation-20261125`:

| Agent Number | Roster ID | Role | Assigned Worktree Branch | Primary Domain Responsibility |
| --- | --- | --- | --- | --- |
| Agent 01 | `gameplay-dir` | Gameplay and Game Design Director | `codex/nc-studio-gameplay` | `GAME-01..26` simulation integrity, flight feel, progression, combat, bosses, SortieDirector |
| Agent 02 | `graphics-dir` | Graphics and Rendering Director | `codex/nc-studio-graphics` | `GFX-001..042` WebGL2 rendering pipeline, FBO/HDR hygiene, water, atmosphere, lighting, VFX |
| Agent 03 | `audio-dir` | Audio and Music Director | `codex/nc-studio-audio` | `SND-001..030` 4-bus mixer, acoustic Opus bank v2, spatial audio, 37 silent events, adaptive score |
| Agent 04 | `perf-arch` | Performance and Engine Architect | `codex/nc-studio-perf` | `PERF-001..026` shader prewarm, CSM/VRAM leak closure, HiDPI targets, 5-tier AdaptiveQuality, CI gates |
| Agent 05 | `ui-input` | UI, Input and Accessibility Specialist | `codex/nc-studio-ui-input` | Touch/Gamepad Coolant & altitude parity, priority HUD notification queue, responsive/modal layout, Assist mode |
| Agent 06 | `tech-art` | Technical Artist and Asset Pipeline Engineer | `codex/nc-studio-tech-art` | UASTC KTX2 transcoding, `orion-media-kit` / `meshopt` GLBs, hero GP01 PBR slots, SPDX/CC0 provenance |
| Agent 07 | `mission-world` | Mission and World Integration Specialist | `codex/nc-studio-missions` | 10-stage mission realization matrix, world geometry/scale invariants, landmarks, Stage 1-10 set-piece hooks |
| Agent 08 | `integration-arch` | Integration and Architecture Engineer | `codex/nc-studio-arch` | Cross-module contracts, dependency graph, shared-file merge serialization (`game.js`, `main.js`, `view.js`) |
| Agent 09 | `qa-lead` | Independent QA and Verification Lead | `codex/nc-studio-qa` | Independent acceptance matrix, `missionOverhaul: true` production smoke, visual/audio/perf verification gates |
| Agent 10 | `release-ev` | Release and Evidence Engineer | `codex/nc-studio-transformation-20261125` | Verbatim audit preservation, `MASTER-FINDINGS.json` ledger governance, evidence audit, release packaging |

### Binding Studio Rules

1. **Independent Verification Separation**: `qa-lead` never authors production `src/` feature code and never approves self-authored features. No finding transitions to `VERIFIED` or `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION` without independent verification evidence against integrated code.
2. **Vertical-Slice Test-First Discipline**: Every production code change is implemented one vertical slice at a time (`RED -> GREEN`), never batching speculative horizontal test suites ahead of implementation.
3. **Hard Architectural Invariants**:
   - Preserve all **75 campaign survivors** across Stages 1-10 (`[3, 4, 5, 6, 7, 8, 9, 10, 11, 12]`).
   - Zero runtime dependencies beyond `three` (`package.json`).
   - Zero network fetches during headless Node unit tests (`npm test`) and zero pre-gesture `AudioContext` instantiation or audio network fetches in browser runtime.
   - 100% commercial-safe first-party, `MIT`, `Apache-2.0`, `BSD-3-Clause`, or `CC0-1.0` asset provenance (`YuE2` and `MusicGen` `CC-BY-NC` strictly barred).
   - Zero Unicode long dashes (`U+2013`, `U+2014`, `U+2015`) in newly authored code, HTML, CSS, UI strings, JSON ledgers, markdown docs, or commit messages.
4. **Zero Silent Deferrals**: All `124` findings (`23 P0`, `47 P1`, `42 P2`, `12 P3`) must remain continuously accounted for in `MASTER-FINDINGS.json` under one of the seven permitted disposition states:
   - `PENDING`
   - `IN_PROGRESS`
   - `IMPLEMENTED_NOT_VERIFIED`
   - `INTEGRATED_NOT_VERIFIED`
   - `VERIFIED`
   - `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION`
   - `BLOCKED`

   Dispositions such as `DEFERRED`, `WONTFIX`, `OUT_OF_SCOPE`, or unlisted omissions are prohibited and rejected automatically by `dev/validate-master-findings.mjs`. `BLOCKED` may be used only when an item is gated on a concrete external or operator-only action (such as physical speaker/headphone listening in `SND-030` or operator `sudo` host package setup on `ATLAS-01` in `PERF-018`), accompanied by full automated prerequisite completion and an exact operator handoff recipe.

## 4. Phased Execution Waves and Stage Gates (Waves 0 - 6)

```mermaid
flowchart LR
  W0["Wave 0: Audit Preservation,\nLedger & Contracts"] --> W1["Wave 1: P0 Integrity,\nFBO/Mixer/Perf & Input"]
  W1 --> W2["Wave 2: Sortie Director,\n10 Set-Pieces & 37 Cues"]
  W2 --> W3["Wave 3: Studio Art, KTX2,\nBosses & Hybrid Score"]
  W3 --> W4["Wave 4: Fixed-Wing, HUD,\nAssist & Engine Polish"]
  W4 --> W5["Wave 5: Independent QA,\nSoak & Multi-Surface Gate"]
  W5 --> W6["Wave 6: Release Package &\nOperator Hardware Gate"]
```

### Wave 0: Audit Preservation, Master Ledger, Contracts, and Baseline QA
- **Deliverables**: Verbatim copy of all 4 source audit suites (`201` files verified by SHA256), `PROGRAM-CHARTER.md`, `SOURCE-AUDIT-REGISTER.md`, `MASTER-FINDINGS.json` (`124` findings), `IMPLEMENTATION-STATUS.md`, `dev/validate-master-findings.mjs`, `SYSTEM-CONTRACTS.md`, `DEPENDENCY-GRAPH.md`, `SWARM-OWNERSHIP.md`, `MISSION-REALIZATION-MATRIX.md`, `ACCEPTANCE-MATRIX.md`, and unmasked baseline `missionOverhaul: true` QA evidence.
- **Gate**: `node dev/validate-master-findings.mjs` exits `0`; `npm test` (`604+` tests) exits `0`; zero Unicode long dashes across `docs/studio-transformation/`.

### Wave 1: P0 Integrity, Rendering/Audio/Perf Foundations, and Input Parity
- **Deliverables**: `WP-01`..`WP-08` vertical slices across specialist branches: real-campaign smoke harness (`GAME-01`), frame-1 sling guard (`GAME-02`), Stage 9 safe altitude corridor (`GAME-03`), Rank-3 Keystone & `rocketDamageMult` live wiring (`GAME-04`), Touch/Gamepad Coolant + Gamepad climb/descend (`GAME-05`), WebGL2 depth copy pass + single-pass AgX HDR + water Z-clearance + primitive purge (`GFX-001..003, 005, 006, 012, 018, 029, 036`), `aircraftBus -> sfxBus` isolation + paused UI cues + `water_splash`/`blackoutRing` + mono-safe `sam_lock_alert` + scale-locked stingers + `-1.5 dBFS` limiter (`SND-001, 003..008`), production `checkShaderErrors` + `compileAsync` prewarm + CSM material dispose + non-MSAA `renderTarget2` + HiDPI cap + single-tick input consume + cached radar (`PERF-001..003, 008, 010`), deterministic asset validator + UASTC ORM / KTX2 foundations (`GFX-019, 020, 039`, `PERF-006, 007`).
- **Gate**: Clean integration merge onto `codex/nc-studio-transformation-20261125`; `npm test`, `npm run build`, `dev/validate-master-findings.mjs`, `dev/validate-assets.mjs`, and `dev/perf-budget-gate.mjs` pass; all Wave 1 items advance to `INTEGRATED_NOT_VERIFIED` -> `VERIFIED`.

### Wave 2: Cross-Discipline Integration, Set-Piece Realization, and Sortie Orchestration
- **Deliverables**: `WP-09`..`WP-13`: unified `SortieDirector` (`maxConcurrentCrises = 1`, `GAME-06`), live Early/Late HUD Mechanic Card (`GAME-11`), Stage 7 rising 3D floodwater (`GAME-07`), Stage 4 live canyon SAM lock (`GAME-08`), Stage 2 `1.45x` train + barricade (`GAME-09`), Stage 5 default-on swinging gondola (`GAME-10`), 3D Forward Extraction Vessels & radar icons (`GAME-13`), Stage 1 instant Hot Launch + Storm Surge gating & multipliers (`GAME-12, 14`), declarative 37-event audio coverage (`SND-002, 017, 018`), and 5-tier `Balanced` AdaptiveQuality + 30 Hz layered water reflection + AbortController retry listener cleanup + fast Hangar boot + static/dynamic `carMeshes` split (`PERF-004, 005, 009, 011, 012`).
- **Gate**: 10-stage `missionOverhaul: true` production smoke passes 100% across both aircraft and all difficulties; `tests/audio-coverage.test.mjs` verifies 0 unmapped gameplay events.

### Wave 3: Studio Visual Fidelity, Boss/Rescue Spectacle, Soundscapes, and Hybrid Score
- **Deliverables**: `WP-14`..`WP-17`: `1 WU = 1m` metric normalization (`GFX-009..011`), `applyAlbedo: true` + triplanar cliff strata + modular kitbash/foliage cards + `TEXCOORD_1`/LODs (`GFX-013..017, 038`), hero GP01 clearcoat/metal/glass split + swept rotor shader + Fresnel hex shield + matched 360deg sky/IBL + Snow/Glacier contrast + physical decals/downwash/bokeh snow (`GFX-004, 007, 008, 021..028, 042`), unified 10-boss 3D ground telegraphs + animated waving survivors/hoist basket + 3D aim magnetism (`GAME-15..17`), SF-12 jet/prop identity + turbine spool/damage stutter + `Spk180` midrange exciter + velvet rain + pilot weapon timbres + vehicle Doppler + 10-stage ambient beds + blackout vacuum + 5 `musicFamily` harmonic suites (`76-126 BPM`) + `~750 KiB` hybrid Opus stems + 10 boss themes (`SND-009..016, 019..026`, `GAME-23`).
- **Gate**: Browser texture VRAM `<= 180 MiB`; core audio bundle `<= 1.6 MiB`; Snow/Glacier DR `>= 9.0x`; all 10 bosses project 3D ground telegraphs and distinct sonic motifs.

### Wave 4: Fixed-Wing Mastery, Co-Pilot Soul, HUD Streamlining, Accessibility, and Engine Polish
- **Deliverables**: `WP-18`..`WP-19`: `computeArenaSoftBank` + airplane touch-and-go FARP/Sling (`GAME-18`), Niko/Kyrie inverse wingmate pairing + `[G]/[B]` 3D visuals (`GAME-19, 21`), 4 differentiated mission win-condition templates (`GAME-20`), Hangar 3D rank upgrade pods + visual medal debrief (`GAME-24`), compact perimeter HUD (`<= 16%` desktop, `<= 28%` mobile) + Settings modal scroll fix + autostart framing (`GAME-22`, `GFX-030..034, 037`), Co-Pilot Assist switches + custom keybinds (`GAME-25`), optional offline MIT `chatterbox-tts` VHF radio pack + Dynamic Range / Clean Stereo toggles (`SND-027, 028`), staggered outer CSM + high-Hz `alpha` pose interpolation + `N >= 24` spatial hash + `gpu-review` triangle fix + WebP deduplication + tiered dynamic lights + bounded LRU cache + `390x844 DPR 3` portrait fix + cached/worker shoreline SDF + `view.js` modularization + unified shader composer + dynamic render scale + opt-in `?renderer=webgpu` evaluation (`PERF-013..017, 019..026`).
- **Gate**: Zero HUD bounding-box collisions at `1280x800`, `768x1024`, `844x390`, and `390x844`; zero console errors on portrait `390x844 DPR 3`; all feature slices integrated cleanly.

### Wave 5: Independent Full-Campaign QA, Soak, and Multi-Surface Verification
- **Deliverables**: `qa-lead` executes complete acceptance verification (`WP-20`: `GFX-040, 041`, `SND-029`, `PERF-018` local/Atlas checks): full unit/invariant suite on Node 22/24, `missionOverhaul: true` 10-stage campaign + Storm Surge sweeps, 10-stage `1 -> 10 -> 1` transition memory/texture soak + `20x` retry soak, Playwright multi-angle visual DR/clip/FFT suite, Chromium 2ch PCM EBU R128 (`LUFS`, `dBTP`, `LRA`, `Spk180`, bus isolation) suite, and `?renderer=2d` Canvas2D compatibility check.
- **Gate**: Every implemented finding verified with concrete automated + live runtime evidence recorded in `MASTER-FINDINGS.json` and `docs/studio-transformation/evidence/`.

### Wave 6: Release Candidate Packaging, Rollback Proof, and Physical Hardware Gate
- **Deliverables**: `release-ev` audits 100% disposition completeness in `MASTER-FINDINGS.json`, verifies clean build and rollback procedure against `v7.0.0-baseline-4d15f59`, publishes final release dossier and rollout/monitoring/validation/rollback runbook under `docs/studio-transformation/release/`, and batches exact operator-only checks (physical headphone + laptop speaker listening sign-off for `SND-030`, physical mobile/controller playtest, and `ATLAS-01` sudo group/lib setup if still pending for `PERF-018`) for Dan and Elisabeth.
- **Gate**: Zero `PENDING`, `IN_PROGRESS`, `IMPLEMENTED_NOT_VERIFIED`, or `INTEGRATED_NOT_VERIFIED` items remain; release candidate ready for operator acceptance and PR/merge decision.
