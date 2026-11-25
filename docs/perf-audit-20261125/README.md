# Night Chopper: Afterlight 3D - Performance, Optimization and Architecture Audit

**Version Evaluated**: `v7.0.0` (`PR #48`)
**Authoritative Commit SHA**: `4d15f5905ea6d9090221573881b4846c6dc89bc7`
**Audit Worktree**: `/home/orion/.worktrees/codex/nc-perf-audit-20261125` (branch `codex/nc-perf-audit-20261125`; canonical `/home/orion/src/play/night-chopper` untouched)
**Date**: 2026-11-25

---

## Deliverable Index (All 16 Required Deliverables)

| # | Required Deliverable | Document |
| --- | --- | --- |
| **1** | Executive Performance Assessment | [`01-EXECUTIVE-PERFORMANCE-ASSESSMENT.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/01-EXECUTIVE-PERFORMANCE-ASSESSMENT.md) |
| **2** | Verified Hardware and Software Inventory | [`02-HARDWARE-AND-SOFTWARE-INVENTORY.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/02-HARDWARE-AND-SOFTWARE-INVENTORY.md) |
| **3** | Reproducible Benchmark Methodology | [`03-BENCHMARK-METHODOLOGY-AND-BASELINE.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/03-BENCHMARK-METHODOLOGY-AND-BASELINE.md) |
| **4** | Current Performance Baseline | [`03-BENCHMARK-METHODOLOGY-AND-BASELINE.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/03-BENCHMARK-METHODOLOGY-AND-BASELINE.md) |
| **5** | Level-by-Level Performance Scorecards (Stages 1 - 10) | [`04-LEVEL-BY-LEVEL-SCORECARDS.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/04-LEVEL-BY-LEVEL-SCORECARDS.md) |
| **6** | CPU Bottleneck and Simulation Analysis | [`05-CPU-AND-SIMULATION-AUDIT.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/05-CPU-AND-SIMULATION-AUDIT.md) |
| **7** | GPU Bottleneck and Rendering Pipeline Audit | [`06-GPU-AND-RENDERING-AUDIT.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/06-GPU-AND-RENDERING-AUDIT.md) |
| **8** | Memory and Resource Lifecycle Assessment | [`07-MEMORY-AND-RESOURCE-LIFECYCLE-AUDIT.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/07-MEMORY-AND-RESOURCE-LIFECYCLE-AUDIT.md) |
| **9** | Asset Pipeline and Delivery Optimization | [`08-ASSET-PIPELINE-AND-DELIVERY-AUDIT.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/08-ASSET-PIPELINE-AND-DELIVERY-AUDIT.md) |
| **10** | Frame Pacing and Input Responsiveness Assessment | [`09-FRAME-PACING-AND-INPUT-RESPONSIVENESS.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/09-FRAME-PACING-AND-INPUT-RESPONSIVENESS.md) |
| **11** | Cross-Device Scalability Proposal | [`10-CROSS-DEVICE-SCALABILITY-PROPOSAL.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/10-CROSS-DEVICE-SCALABILITY-PROPOSAL.md) |
| **12** | Engine Architecture Recommendations | [`11-ENGINE-ARCHITECTURE-AND-FUTURE-SCALABILITY.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/11-ENGINE-ARCHITECTURE-AND-FUTURE-SCALABILITY.md) |
| **13** | Performance Tooling Gap Analysis | [`12-TOOLING-GAP-ANALYSIS-AND-BUDGETS.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/12-TOOLING-GAP-ANALYSIS-AND-BUDGETS.md) |
| **14** | Proposed Performance Budgets & CI Gates | [`12-TOOLING-GAP-ANALYSIS-AND-BUDGETS.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/12-TOOLING-GAP-ANALYSIS-AND-BUDGETS.md) |
| **15** | Prioritized Optimization Backlog (`PERF-001`..`PERF-026`, P0-P3) | [`13-OPTIMIZATION-BACKLOG-AND-ROADMAP.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/13-OPTIMIZATION-BACKLOG-AND-ROADMAP.md) & [`backlog.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/backlog.json) |
| **16** | Comprehensive Implementation and Validation Roadmap | [`13-OPTIMIZATION-BACKLOG-AND-ROADMAP.md`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/13-OPTIMIZATION-BACKLOG-AND-ROADMAP.md) |

## Evidence Artifacts (`data/`, `experiments/`, `scripts/`)

- **Hardware & Assets**: [`data/hardware-inventory.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/hardware-inventory.json), [`data/asset-census.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/asset-census.json)
- **Benchmarks & Profiles**: [`data/baseline-benchmarks.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/baseline-benchmarks.json), [`data/cpu-profile-and-pacing.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/cpu-profile-and-pacing.json), [`data/lifecycle-soak.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/lifecycle-soak.json), [`data/diagnostics-anomalies.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/data/diagnostics-anomalies.json)
- **Isolated A/B Experiment Suite**: [`experiments/ab-results.json`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/experiments/ab-results.json), [`experiments/exp-a.patch`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/experiments/exp-a.patch), [`experiments/exp-b.patch`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/experiments/exp-b.patch), [`experiments/exp-c.patch`](file:///home/orion/.worktrees/codex/nc-perf-audit-20261125/docs/perf-audit-20261125/experiments/exp-c.patch)

## Reproducing Benchmarks

```bash
export PATH="/home/orion/.nvm/versions/node/v22.22.0/bin:/home/orion/.local/bin:$PATH"
npm test
npm run build
node docs/perf-audit-20261125/scripts/audit-assets.mjs
node docs/perf-audit-20261125/scripts/probe-hardware-and-backends.mjs
node docs/perf-audit-20261125/scripts/bench-core.mjs
node docs/perf-audit-20261125/scripts/bench-deep-profile.mjs
node docs/perf-audit-20261125/scripts/verify-ctx-and-audio.mjs
```
