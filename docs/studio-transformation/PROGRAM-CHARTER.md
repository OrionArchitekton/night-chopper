# Night Chopper: Afterlight 3D - Complete Studio Transformation Program Charter

## 1. Mission and Scope

This charter governs the complete multi-discipline studio transformation of **Night Chopper: Afterlight 3D** (`OrionArchitekton/night-chopper`), elevating the shipped `v7.0.0` release into a cohesive, studio-grade 3D arcade search-and-rescue action experience across gameplay, 3D rendering, technical art, hybrid acoustic/musical direction, UI/input/accessibility, and cross-device engine performance.

- **Authoritative Executive Directive (Verbatim)**: [`PROGRAM-DIRECTIVE.md`](./PROGRAM-DIRECTIVE.md) (`51,982` bytes, SHA-256 `8bbf9a0a3b9c356ee64bc43109a09ca23604f986b24e10d5ce20a8f3a28b3e2a`)
- **Master Findings Ledger**: [`MASTER-FINDINGS.json`](./MASTER-FINDINGS.json) (`124` findings: `26 GAME + 42 GFX + 30 SND + 26 PERF = 124`, `0` silent deferrals)
- **Architecture & Work-Package DAG (`WP-01..WP-24`)**: [`SYSTEM-CONTRACTS.md`](./SYSTEM-CONTRACTS.md), [`DEPENDENCY-GRAPH.md`](./DEPENDENCY-GRAPH.md), [`SWARM-OWNERSHIP.md`](./SWARM-OWNERSHIP.md), [`MASTER-IMPLEMENTATION-PLAN.md`](./MASTER-IMPLEMENTATION-PLAN.md), and [`DECISION-LOG.md`](./DECISION-LOG.md)

## 2. Baseline, Isolation, and Rollback Anchor

- **Canonical Repository (Read-Only Until Wave 6 Final Merge)**: `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`, untouched on clean `main`)
- **Audited Baseline Version**: `7.0.0` (`SAVE_SCHEMA_VERSION = 7`, `604/604` baseline unit tests passing)
- **Audited Baseline Commit SHA**: `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`Merge pull request #48 from OrionArchitekton/codex/nc-wp14-qa-release`)
- **Immutable Rollback Tag**: `v7.0.0-baseline-4d15f59` -> `4d15f5905ea6d9090221573881b4846c6dc89bc7`
- **Program Integration Worktree & Branch**: `/home/orion/.worktrees/codex/nc-studio-transformation-20261125` on branch `codex/nc-studio-transformation-20261125`
- **Source Audit Worktrees (Strictly Read-Only)**:
  1. Gameplay (`GAME-01..GAME-26`): `/home/orion/.worktrees/codex/night-chopper-gameplay-audit-20261125-agy` (`c8ff9eb6832926775cc7188c143ff757f00d1053`)
  2. Graphics (`GFX-001..GFX-042`): `/home/orion/.worktrees/codex/night-chopper-graphics-audit-20261125` (`18b292405de1c4747d998f1ca538c2fa279aca78`)
  3. Audio (`SND-001..SND-030`): `/home/orion/.worktrees/codex/night-chopper-audio-audit-20261125` (`a7cc74947dc7153ddcd764782a67a9ac08690867`)
  4. Performance (`PERF-001..PERF-026`): `/home/orion/.worktrees/codex/nc-perf-audit-20261125` (`b0a4a547412f63d62230a51be8b44b33b40980b5`)

## 3. Ten-Agent Studio Governance Model

The transformation operates as a 10-specialist swarm coordinated via isolated git worktrees and merged deterministically onto `codex/nc-studio-transformation-20261125`:

| Agent Number | Roster ID | Role | Assigned Worktree Branch | Primary Domain Responsibility |
| --- | --- | --- | --- | --- |
| Agent 01 | `gameplay-dir` | Gameplay and Game Design Director | `codex/nc-studio-gameplay` | `GAME-01..26` simulation integrity, flight feel, progression, combat, bosses, `SortieDirector` |
| Agent 02 | `graphics-dir` | Graphics and Rendering Director | `codex/nc-studio-graphics` | `GFX-001..042` WebGL2 rendering pipeline, FBO/HDR hygiene, water, atmosphere, lighting, VFX |
| Agent 03 | `audio-dir` | Audio and Music Director | `codex/nc-studio-audio` | `SND-001..030` 4-bus mixer, acoustic Opus bank v2, spatial audio, 37 silent events, adaptive score |
| Agent 04 | `perf-arch` | Performance and Engine Architect | `codex/nc-studio-perf` | `PERF-001..026` shader prewarm, CSM/VRAM leak closure, HiDPI targets, 5-tier AdaptiveQuality, CI gates |
| Agent 05 | `ui-input` | UI, Input and Accessibility Specialist | `codex/nc-studio-ui-input` | Touch/Gamepad Coolant & altitude parity, priority HUD notification queue, responsive/modal layout, Assist mode |
| Agent 06 | `tech-art` | Technical Artist and Asset Pipeline Engineer | `codex/nc-studio-tech-art` | UASTC KTX2 transcoding, `orion-media-kit` / `meshopt` GLBs, hero GP01 PBR slots, SPDX/CC0 provenance |
| Agent 07 | `mission-world` | Mission and World Integration Specialist | `codex/nc-studio-missions` | 10-stage mission realization matrix, world geometry/scale invariants, landmarks, Stage 1-10 set-piece hooks |
| Agent 08 | `integration-arch` | Integration and Architecture Engineer | `codex/nc-studio-arch` | Cross-module contracts, `WP-01..WP-24` DAG, shared-file merge serialization (`game.js`, `main.js`, `view.js`) |
| Agent 09 | `qa-lead` | Independent QA and Verification Lead | `codex/nc-studio-qa` | Independent acceptance matrix, `missionOverhaul: true` production smoke, visual/audio/perf verification gates |
| Agent 10 | `release-ev` | Release and Evidence Engineer | `codex/nc-studio-transformation-20261125` | Verbatim audit preservation, `MASTER-FINDINGS.json` ledger governance, evidence audit, release packaging |

### Binding Studio Rules

1. **Independent Verification Separation**: `qa-lead` never authors production `src/` feature code and never approves self-authored features. No finding transitions to `VERIFIED` or `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION` without independent 6-layer verification evidence against integrated code.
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

   Dispositions such as `DEFERRED`, `WONTFIX`, `OUT_OF_SCOPE`, or unlisted omissions are prohibited and rejected automatically by `dev/validate-master-findings.mjs`.

## 4. Phased Execution Waves (`WP-01` .. `WP-24`, Waves 0 - 6)

```mermaid
flowchart LR
  W0["Wave 0: Audits, Ledger &\nContracts (0 items)"] --> W1["Wave 1: WP-01..WP-07\nP0 Foundations (33 items)"]
  W1 --> W2["Wave 2: WP-08..WP-12\nSet-Pieces & Tiers (27 items)"]
  W2 --> W3["Wave 3: WP-13..WP-16\nDirector, Art & Beds (25 items)"]
  W3 --> W4["Wave 4: WP-17..WP-21\nParity, Score & Polish (27 items)"]
  W4 --> W5["Wave 5: WP-22..WP-23\nAssist, CI & Split (11 items)"]
  W5 --> W6["Wave 6: WP-24\nSoak & Human Sign-Off (1 + 124 Gate)"]
```

- **Wave 0 (`0` items - Control Plane)**: Verbatim preservation of all 4 source audits (`201` files) + `PROGRAM-DIRECTIVE.md`, `MASTER-FINDINGS.json` (`124` items), `SYSTEM-CONTRACTS.md`, `DEPENDENCY-GRAPH.md` (`WP-01..WP-24`), `SWARM-OWNERSHIP.md`, `MASTER-IMPLEMENTATION-PLAN.md`, `DECISION-LOG.md`, `ACCEPTANCE-MATRIX.md`, `MISSION-REALIZATION-MATRIX.md`, and `dev/validate-master-findings.mjs`.
- **Wave 1 (`WP-01..WP-07`, `33` findings)**: Production campaign smoke & P0 simulation integrity (`WP-01`), Input parity / priority HUD queue / dash scrub (`WP-02`), FBO depth copy / single-pass HDR / water clearance (`WP-03`), Indexed geometry & primitive purge (`WP-04`), Audio bus isolation / limiter / mono safety (`WP-05`), Shader stall / CSM leak / HiDPI targets / radar cache (`WP-06`), Deterministic asset validator & UASTC ORM rebake (`WP-07`).
- **Wave 2 (`WP-08..WP-12`, `27` findings)**: 10-stage set-piece realization & `#mission-mechanic-card` (`WP-08`), Stage 1 Hot Launch / Forward Vessels / Storm Surge (`WP-09`), 100% gameplay & set-piece audio event wiring (`WP-10`), Acoustic Bank v2 / aircraft identity / Doppler (`WP-11`), 5-tier Balanced AdaptiveQuality / fast boot / retry hygiene / full KTX2+Meshopt (`WP-12`).
- **Wave 3 (`WP-13..WP-16`, `25` findings)**: Single `SortieDirector` / unified 10-boss 3D telegraphs / rescue drama (`WP-13`), `1:1` metric world scale / hero GP01 PBR / biome surfaces & foliage (`WP-14`), 360deg skies / matched PMREM IBL / Snow & Glacier contrast (`WP-15`), 10-stage biome soundscapes / dynamic weather / blackout vacuum / UI micro-audio (`WP-16`).
- **Wave 4 (`WP-17..WP-21`, `27` findings)**: Fixed-wing mastery / co-pilot synergy / 4 mission templates / 3D upgrade kits (`WP-17`), Hybrid sampled adaptive score / silence pockets / 10 boss themes (`WP-18`), Terrain decals / soft VFX / bokeh snow / camera snap (`WP-19`), Streamlined desktop (`<= 16%`) & mobile (`<= 28%`) HUD (`WP-20`), Sub-tick pose `alpha` / `N >= 24` spatial hash / CSM Cascade 2 / WebP dedup / bounded LRU & workers (`WP-21`).
- **Wave 5 (`WP-22..WP-23`, `11` findings)**: Family Co-Pilot Assist / custom keybinds / optional MIT `chatterbox-tts` VHF radio pack / audio presets (`WP-22`), Dev GPU triangle/timer telemetry, deterministic visual/audio/perf CI gates, `view.js` modularization, unified shader hooks, dynamic render scale, and opt-in `?renderer=webgpu` evaluation (`WP-23`).
- **Wave 6 (`WP-24`, `1` item + `124/124` Release Gate)**: Independent full-campaign soak, cross-device verification, **Dan & Elisabeth physical headphone/laptop speaker listening sign-off (`SND-030`)**, complete `124/124` disposition reconciliation, and canonical `main` merge readiness.
