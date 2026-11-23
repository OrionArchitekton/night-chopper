/**
 * Tier performance budgets anchored to the Phase 0 RTX 5060 Ti baseline.
 * Keeps target ceilings explicit without hardcoding runtime GPU drivers.
 */

export const PHASE_0_BASELINE = Object.freeze({
  revision: '7888eb61a77068c2a54c932ab8377a852d2f757c',
  renderer: 'NVIDIA GeForce RTX 5060 Ti',
  bootJsRawBytes: 1893051,
  bootJsGzipBytes: 626268,
  hangarVisibleMs: 20760.6,
  quietStage1MainCallsP50: 573,
  quietStage1P99Ms: 22.2,
  combatStage1P99Ms: 46.2,
});

export const BOOT_BUDGET = Object.freeze({
  maxInitialJsGzipBytes: 350 * 1024,
  maxHangarBootMs: 950,
  targetHangarBootMs: 800,
  maxFrameTimeP99Ms: 16.67,
});

function createTierBudget({
  tier,
  maxDrawCalls,
  maxTriangles,
  maxVramMiB,
  targetGpuMs,
  maxDpr,
}) {
  return Object.freeze({
    tier,
    maxBootBundleGzipBytes: BOOT_BUDGET.maxInitialJsGzipBytes,
    maxHangarBootMs: BOOT_BUDGET.maxHangarBootMs,
    maxDrawCalls,
    maxTriangles,
    maxVramMiB,
    maxVramBytes: maxVramMiB * 1024 * 1024,
    maxFrameTimeP99Ms: BOOT_BUDGET.maxFrameTimeP99Ms,
    targetGpuMs,
    targetFps: 60,
    maxDpr,
  });
}

export const PERF_BUDGETS = Object.freeze({
  high: createTierBudget({
    tier: 'high',
    maxDrawCalls: 220,
    maxTriangles: 350000,
    maxVramMiB: 160,
    targetGpuMs: 8.3,
    maxDpr: 2.0,
  }),
  medium: createTierBudget({
    tier: 'medium',
    maxDrawCalls: 140,
    maxTriangles: 180000,
    maxVramMiB: 96,
    targetGpuMs: 12.0,
    maxDpr: 1.5,
  }),
  low: createTierBudget({
    tier: 'low',
    maxDrawCalls: 85,
    maxTriangles: 90000,
    maxVramMiB: 64,
    targetGpuMs: 14.0,
    maxDpr: 1.25,
  }),
});

/** Resolve a frozen performance budget for 'high', 'medium', 'reduced', or 'low'. */
export function getPerfBudget(tier = 'high') {
  const key = typeof tier === 'string' ? tier.trim().toLowerCase() : 'high';
  if (key === 'reduced') return PERF_BUDGETS.low;
  return Object.hasOwn(PERF_BUDGETS, key) ? PERF_BUDGETS[key] : PERF_BUDGETS.high;
}
