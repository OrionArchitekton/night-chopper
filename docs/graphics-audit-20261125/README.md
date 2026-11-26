# Night Chopper - Afterlight 3D: Graphics, Art Direction & Rendering Audit

**Repository:** `/home/orion/src/play/night-chopper` (`OrionArchitekton/night-chopper`)  
**Audited Baseline:** `v7.0.0`, `main` @ `4d15f5905ea6d9090221573881b4846c6dc89bc7`  
**Audit Worktree:** `/home/orion/.worktrees/codex/night-chopper-graphics-audit-20261125` (`codex/night-chopper-graphics-audit-20261125`)  
**Audit Date:** 2026-11-25

---

## Executive Snapshot

- **Composite Studio Visual Score:** **`5.3 / 10`** (target post-roadmap: **`8.7 / 10`**)
- **Measured Unit Test Baseline:** `604 / 604` passing (`npm test`)
- **Asset Inventory (`telemetry/asset-inventory.json`):** `70` GLBs (`136,254` tris, `0/70` with `TEXCOORD_1`), `251` WebPs (`532.89 MB` / `~508.2 MiB` RGBA8+mips VRAM), `138` KTX2 (`102` ETC1S + `36` UASTC; **`36/36` `-orm.ktx2` in lossy ETC1S**), `113` WebPs lacking KTX2, `10` HDR probes
- **Live Render Capture (`telemetry/live-render-metrics.json`):** `50` raw gameplay/UI/closeup screenshots + `1` reproduced `?highEffects=1` landscape depth-feedback bug frame (`bug-high-effects-landscape-artifact.png`), `13` annotated diagnostic plates, and `3` isolated Three.js `r180` real-time WebGL2 before/after concept studies
- **Backlog Scope:** `42` tracked items (`GFX-001` through `GFX-042`: `P0`: 8, `P1`: 15, `P2`: 17, `P3`: 2 | `BLOCKING`: 9, `WARNING`: 27, `INFO`: 6)

---

## Required Audit Deliverables Index

1. [01. Executive Visual Quality Assessment](./01-executive-visual-quality-assessment.md)
2. [02. Complete Graphics Architecture Inventory](./02-graphics-architecture-inventory.md)
3. [03. Complete Visual Component Audit](./03-complete-visual-component-audit.md)
4. [04. Level-by-Level Scorecards & Art Direction](./04-level-by-level-scorecards-and-art-direction.md)
5. [05. Annotated Screenshot Evidence & Visual Studies](./05-annotated-screenshot-evidence.md)
6. [06. Root-Cause Analysis](./06-root-cause-analysis.md)
7. [07. Professional Art Direction Proposal](./07-professional-art-direction-proposal.md)
8. [08. Advanced Rendering Research](./08-advanced-rendering-research.md)
9. [09. Asset & Production Pipeline Audit](./09-asset-and-production-pipeline-audit.md)
10. [10. Prioritized Graphics Improvement Backlog](./10-prioritized-graphics-backlog.md) ([Machine-Readable backlog.json](./backlog.json))
11. [11. Visual Regression & Acceptance Framework](./11-visual-regression-and-acceptance-framework.md)
12. [12. Comprehensive Implementation Roadmap](./12-comprehensive-implementation-roadmap.md)

### Reproducible Harness & Telemetry

- [00. Audit Checkpoint & Baseline Log](./00-AUDIT-CHECKPOINT.md)
- [Asset Binary Inspector](./harness/inspect-assets-and-ktx2.py) -> [asset-inventory.json](./telemetry/asset-inventory.json)
- [Playwright Capture Suite](./harness/capture-audit-suite.mjs) -> [live-render-metrics.json](./telemetry/live-render-metrics.json)
- [Diagnostic Plate Annotator](./harness/annotate-evidence.py) -> `evidence/annotated/diag-01..13.png`
- [Isolated WebGL2 Study Renderer](./harness/render-visual-studies.mjs) -> `evidence/studies/study-01..03.png`
- [Automated Deliverable Gate](./harness/validate-audit-deliverables.mjs)
