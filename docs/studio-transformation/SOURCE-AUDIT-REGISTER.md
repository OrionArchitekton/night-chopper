# Night Chopper: Afterlight 3D - Source Audit and Program Directive Provenance Register

This register records the immutable provenance, branch/commit lineage, file counts, byte totals, and SHA-256 cryptographic checksums of the verbatim Master Program Directive (`PROGRAM-DIRECTIVE.md`) and the four independent 2026-11-25 domain audits preserved verbatim into `/home/orion/.worktrees/codex/nc-studio-transformation-20261125/docs/`.

- **Audited Game Baseline**: `Night Chopper: Afterlight 3D` `v7.0.0` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7` (`v7.0.0-baseline-4d15f59`)
- **Preservation Policy**: Source audit directories (`docs/*-audit-20261125/`) and `docs/studio-transformation/PROGRAM-DIRECTIVE.md` are preserved verbatim byte-for-byte as immutable source inputs (excluding only `3` transient `.pyc` files under `graphics-audit-20261125/harness/__pycache__/`). All newly authored files under `docs/studio-transformation/` enforce zero Unicode long dashes (`U+2013`, `U+2014`, `U+2015`), while verbatim source inputs are locked by exact SHA-256 verification in `dev/validate-master-findings.mjs`.
- **Complete 201-File + Directive Machine Manifest**: [`docs/studio-transformation/evidence/wave0-source-audit-sha256.json`](./evidence/wave0-source-audit-sha256.json)

## 1. Master Directive and Source Audit Lineage Table

| Artifact Key | Domain / Role | Finding IDs | Count | Source Branch / Origin | Source Commit SHA | Source Path | Persisted Integration Path | Estate Vault Synthesis Path | Persisted Files | Total Bytes |
| --- | --- | --- | ---: | --- | --- | --- | --- | --- | ---: | ---: |
| **Directive** | Master Swarm Orchestration Directive (Sections 1-23) | `All 124` | `N/A` | Swarm Orchestrator Brief | `4d15f59` baseline | `/home/orion/.gemini/antigravity/brain/cf1bf2e0-de55-4992-9b23-fbae736d4078/scratch/MASTER-DIRECTIVE-COMPLETE.md` | `docs/studio-transformation/PROGRAM-DIRECTIVE.md` | N/A | `1` | `51,982` |
| **Audit A** | Gameplay, Game Design & Creative Direction | `GAME-01`..`GAME-26` | `26` | `codex/night-chopper-gameplay-audit-20261125-agy` | `c8ff9eb6832926775cc7188c143ff757f00d1053` | `/home/orion/.worktrees/codex/night-chopper-gameplay-audit-20261125-agy` | `docs/gameplay-audit-20261125/` | N/A (repo-local suite) | `27` | `9,330,349` |
| **Audit B** | Graphics, Art Direction & Rendering | `GFX-001`..`GFX-042` | `42` | `codex/night-chopper-graphics-audit-20261125` | `18b292405de1c4747d998f1ca538c2fa279aca78` | `/home/orion/.worktrees/codex/night-chopper-graphics-audit-20261125` | `docs/graphics-audit-20261125/` | N/A (repo-local suite; 3 `.pyc` excluded) | `97` | `53,085,399` |
| **Audit C** | Audio, Sound Design & Musical Direction | `SND-001`..`SND-030` | `30` | `codex/night-chopper-audio-audit-20261125` | `a7cc74947dc7153ddcd764782a67a9ac08690867` | `/home/orion/.worktrees/codex/night-chopper-audio-audit-20261125` | `docs/audio-audit-20261125/` | `/home/orion/src/orion-estate/knowledge-vault/research/2026-11-25-night-chopper-afterlight-audio-audit.md` | `42` | `2,290,832` |
| **Audit D** | Performance, Optimization & Engine Architecture | `PERF-001`..`PERF-026` | `26` | `codex/nc-perf-audit-20261125` | `b0a4a547412f63d62230a51be8b44b33b40980b5` | `/home/orion/.worktrees/codex/nc-perf-audit-20261125` | `docs/perf-audit-20261125/` | N/A (repo-local suite) | `35` | `1,882,649` |
| **Total** | **Directive + All 4 Studio Audits** | **`124` Unique IDs** | **`124`** | **4 Isolated Branches** | **All Rooted on `4d15f59`** | **Read-Only Sources** | **`docs/`** | **1 Vault Synthesis Note (`12,032` B)** | **`202`** | **`66,641,211`** |

## 2. Priority and Severity Distribution Across Source Audits

| Audit Suite | Total | `P0` | `P1` | `P2` | `P3` | `BLOCKING` | `WARNING` | `INFO` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `gameplay-audit-20261125` (`GAME-01..26`) | `26` | `6` | `11` | `7` | `2` | `7` | `15` | `4` |
| `graphics-audit-20261125` (`GFX-001..042`) | `42` | `8` | `15` | `17` | `2` | `9` | `27` | `6` |
| `audio-audit-20261125` (`SND-001..030`) | `30` | `6` | `12` | `8` | `4` | `6` | `20` | `4` |
| `perf-audit-20261125` (`PERF-001..026`) | `26` | `3` | `9` | `10` | `4` | `3` | `19` | `4` |
| **Combined Master Ledger** | **`124`** | **`23`** | **`47`** | **`42`** | **`12`** | **`25`** | **`81`** | **`18`** |

## 3. SHA-256 Manifest of Directive, Primary Backlogs, and Executive Documents

| Source | Artifact Role | Persisted / Vault Path | SHA-256 Checksum |
| --- | --- | --- | --- |
| **Directive** | Verbatim Master Swarm Directive (Sections 1-23) | `docs/studio-transformation/PROGRAM-DIRECTIVE.md` | `8bbf9a0a3b9c356ee64bc43109a09ca23604f986b24e10d5ce20a8f3a28b3e2a` |
| **Gameplay** | Machine Backlog (`26` items) | `docs/gameplay-audit-20261125/backlog.json` | `1e4eae8e8ceff228c7fe280ea515256d8dc6611aa690fee653bc84726996ed31` |
| **Gameplay** | Executive Assessment & Inventory | `docs/gameplay-audit-20261125/README.md` | `584d1b5879bd23c17e4a0a3ef1c699ee39cd0913d8d63e9baa90f3d94eb21e62` |
| **Gameplay** | Evidence-Backed Findings Catalog | `docs/gameplay-audit-20261125/01-findings-catalog.md` | `d9a27c34788579fe5b51a35e461f19e836c142e839e3b3ed28abffe618d3a00c` |
| **Gameplay** | 10-Stage Mission Scorecards | `docs/gameplay-audit-20261125/02-level-mission-scorecards.md` | `29979f3acdfbdce409a6ee09c3f85539c1e6ea640fa312d84b852ed7681af7a8` |
| **Gameplay** | Roadmap, Dependencies & Validation | `docs/gameplay-audit-20261125/05-roadmap-dependencies-validation.md` | `3b94fffd53cf100a4f639b8205421bc6eb0245611e8004b8a99643da0df79524` |
| **Graphics** | Machine Backlog (`42` items) | `docs/graphics-audit-20261125/backlog.json` | `99cbb50e14ed6c8dc5f67ff4c6bd58293577dbbd347f6973b48018729c29b646` |
| **Graphics** | Suite Index & Overview | `docs/graphics-audit-20261125/README.md` | `714367ea27dd5c1aa6c295e572c9f2b28956702352b779cf5994e8ef546dda8c` |
| **Graphics** | Executive Visual Quality Assessment | `docs/graphics-audit-20261125/01-executive-visual-quality-assessment.md` | `8277e25ff1113309b20d06777ace124915f2864657af87f022ccb1fcce872303` |
| **Graphics** | Prioritized Graphics Backlog | `docs/graphics-audit-20261125/10-prioritized-graphics-backlog.md` | `9cf4e1d6a791c4e925a0cb4e92d68efd2fbd00532f709714b975e309124f97f6` |
| **Graphics** | Comprehensive Implementation Roadmap | `docs/graphics-audit-20261125/12-comprehensive-implementation-roadmap.md` | `753e3ff719c8626347deb40b91dbde1510e7a8228de1c319bc12e984ec281f3c` |
| **Audio** | Machine Backlog (`30` items) | `docs/audio-audit-20261125/backlog.json` | `2b2e4c92028f14d6eabf7e2097198d0e138ea3331a41f3a8ad3bd88e7b321215` |
| **Audio** | Audio Audit Index (`00`..`12`) | `docs/audio-audit-20261125/00-AUDIO-AUDIT-INDEX.md` | `391ddd80e8fc729f2bbd456413a6a5f20d1f03b9d3b9281d05a3a90bf3247f04` |
| **Audio** | Executive Audio Quality Assessment | `docs/audio-audit-20261125/01-EXECUTIVE-AUDIO-QUALITY-ASSESSMENT.md` | `bf1cf23d28b1aa32262efba5d09a8e0a3d82ea36ffa3cfdc795aa8109522ad87` |
| **Audio** | Prioritized Audio Backlog | `docs/audio-audit-20261125/10-PRIORITIZED-AUDIO-BACKLOG.md` | `cb6083e40382f1ff7de98604a539c039e85e87565892c35b58b1e4192b6c785e` |
| **Audio** | Comprehensive Implementation Roadmap | `docs/audio-audit-20261125/12-COMPREHENSIVE-IMPLEMENTATION-ROADMAP.md` | `8e5afa97acfd9fe8d0c8657f719a74005382032c6a87ee3197ab81e901dc058e` |
| **Audio (Vault)** | Estate Research Vault Synthesis | `/home/orion/src/orion-estate/knowledge-vault/research/2026-11-25-night-chopper-afterlight-audio-audit.md` | `ad657103fb55d4b5e164858eda2b250522e4fb73bc5a94078c744545882a1a0a` |
| **Performance** | Machine Backlog (`26` items) | `docs/perf-audit-20261125/backlog.json` | `35737fea24c47da8c98f541ab56b30489410883b82d3f5f8337ffcd181b6224e` |
| **Performance** | Deliverable Index & Benchmark Recipes | `docs/perf-audit-20261125/README.md` | `86c757a4b79f081e32670bfeaf601b1d8865c8ec7df2255297bdb97c19521116` |
| **Performance** | Executive Performance Assessment | `docs/perf-audit-20261125/01-EXECUTIVE-PERFORMANCE-ASSESSMENT.md` | `9c51732c51855bbbcbfda878cf47322317dab484fe9fd528925e8fc369980e18` |
| **Performance** | Optimization Backlog & Roadmap | `docs/perf-audit-20261125/13-OPTIMIZATION-BACKLOG-AND-ROADMAP.md` | `3550b06d1ff7ed2a40d009f8fc4078cfd3dd7dff36b217237126d82cd4a8bfaa` |

## 4. Verification Command

To re-verify verbatim checksums of `PROGRAM-DIRECTIVE.md`, all `201` persisted audit files, and 1-to-1 `WP-01..WP-24` alignment across all `124` master ledger entries:

```bash
node dev/validate-master-findings.mjs
```
