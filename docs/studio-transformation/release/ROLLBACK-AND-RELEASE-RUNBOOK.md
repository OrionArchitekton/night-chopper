# Night Chopper: Afterlight 3D - Rollback, 6-Layer Verification, and Release Runbook

## 1. Rollback Reference and Procedure

- **Pre-Transformation Baseline Release**: `v7.0.0` (`SAVE_SCHEMA_VERSION = 7`)
- **Pre-Transformation Canonical Commit SHA**: `4d15f5905ea6d9090221573881b4846c6dc89bc7`
- **Immutable Git Tag**: `v7.0.0-baseline-4d15f59`
- **Program Integration Branch**: `codex/nc-studio-transformation-20261125`

### Emergency Rollback Commands

If any integration wave introduces an unrecoverable regression on `codex/nc-studio-transformation-20261125`, inspect diff or reset a clean recovery branch back to the tagged baseline without touching `localStorage` player saves (`night-chopper-afterlight-3d-v1` and `-backup`):

```bash
# Verify immutable baseline tag points to 4d15f5905ea6d9090221573881b4846c6dc89bc7
git rev-parse v7.0.0-baseline-4d15f59^{commit}

# Rebuild clean baseline bundle from tag in an isolated recovery worktree
git worktree add /home/orion/.worktrees/codex/nc-rollback-verify v7.0.0-baseline-4d15f59
npm --prefix /home/orion/.worktrees/codex/nc-rollback-verify test
npm --prefix /home/orion/.worktrees/codex/nc-rollback-verify run build
```

## 2. Six-Layer Studio Verification Protocol (Section 16)

Every finding in `MASTER-FINDINGS.json` (`124/124`) must clear all applicable layers before `disposition` transitions to `VERIFIED` or `VERIFIED_VIA_EQUIVALENT_IMPLEMENTATION`:

1. **Layer 1 - Source Verification**: Confirm production wiring, initialization order, feature flags (`missionOverhaul: true`), event producers, and event consumers in integrated `src/`.
2. **Layer 2 - Automated Verification**: Pass `npm test`, `node dev/validate-master-findings.mjs`, `node tests/campaign-smoke.mjs` (production overhaul + stock sweeps), asset validator, audio coverage/signal checks, and perf budget gates without deleting or weakening existing coverage.
3. **Layer 3 - Built Artifact Verification**: Run `npm run build` and verify `dist/` chunks, KTX2/GLB/Opus/basis assets, version metadata, and `SAVE_SCHEMA_VERSION` migration safety.
4. **Layer 4 - Live Gameplay Verification**: Execute built bundle in live browser paths across Hangar, Stages 1-10, both aircraft (`Helicopter`, `Airplane`), difficulties, bosses, and `?renderer=2d` compatibility fallback with captured screenshots, PCM audio, and frame-time telemetry.
5. **Layer 5 - Physical-Device Verification**: Explicitly separate real discrete GPU (`RTX 5060 Ti` / `RTX 3090`) and physical `Intel DEV_7D67` iGPU measurements from `SwiftShader` software WebGL2, mobile viewport emulation from physical phone/tablet touch testing, and virtual PCM capture from physical headphone/speaker human listening (`SND-030`).
6. **Layer 6 - Independent Acceptance**: Independent review by `qa-lead` (who authors zero `src/` production feature code) confirming every acceptance criterion with persisted evidence under `docs/studio-transformation/evidence/`.

## 3. Section 15 Specialist Implementation Receipt Template

Every wave integration handoff and receipt under `docs/studio-transformation/evidence/` must record:

- Assigned finding IDs
- Original requirements
- Implemented changes
- Files modified
- Assets created (with SPDX/CC0/1st-party provenance)
- Dependencies introduced (`0` new runtime npm packages beyond `three`)
- Commits (`implementation_commit` and `integration_commit`)
- Test results
- Runtime verification evidence
- Before-and-after comparisons
- Cross-system dependencies
- Remaining risks
- Known limitations
- Findings not completed (with exact disposition in `MASTER-FINDINGS.json`)

## 4. Final Program Reconciliation Table (Section 22 Target)

| Discipline | Original Findings | Verified | Equivalent | Blocked | Remaining |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gameplay (`GAME-01..26`) | `26` | `0` | `0` | `0` | `26` |
| Graphics (`GFX-001..042`) | `42` | `0` | `0` | `0` | `42` |
| Audio (`SND-001..030`) | `30` | `0` | `0` | `0` | `30` |
| Performance (`PERF-001..026`) | `26` | `0` | `0` | `0` | `26` |
| **Total** | **`124`** | **`0`** | **`0`** | **`0`** | **`124`** |
