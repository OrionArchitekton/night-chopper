/**
 * Tier performance budgets anchored to the RTX 5060 Ti and Intel DEV_7D67 baselines.
 * Preserves legacy PERF_BUDGETS contracts while adding 5-tier full-frame, bundle,
 * and cross-stage lifecycle gates for Waves 1-6.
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

export const BUNDLE_BUDGETS = Object.freeze({
  maxInitialJsGzipBytes: BOOT_BUDGET.maxInitialJsGzipBytes,
  maxVendorThreeGzipBytes: 280 * 1024,
  maxWorldSceneryGzipBytes: 250 * 1024,
  maxStageBiomesGzipBytes: 140 * 1024,
  maxViewChunkGzipBytes: 160 * 1024,
  maxCssGzipBytes: 40 * 1024,
  maxCoreTransferGzipBytes: 1050 * 1024,
  maxTotalAppGzipBytes: 1280 * 1024,
  maxTotalJsRawBytes: 2850 * 1024,
  maxUncoveredGp01WebpCount: 51,
  maxUncoveredSrcWebpCount: 62,
});

export const LIFECYCLE_BUDGETS = Object.freeze({
  targetCampaignHeapGrowthMiB: 25,
  maxCampaignHeapGrowthMiB: 35,
  targetCampaignTextureDelta: 15,
  maxCampaignTextureDelta: 35,
  maxCampaignListenerDelta: 25,
  maxRetryListenerDelta: 2,
  maxSteadyStateStallsOver50Ms: 0,
  requiredContextRestorePasses: 5,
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

/** Resolve a frozen legacy performance budget for 'high', 'medium', 'reduced', or 'low'. */
export function getPerfBudget(tier = 'high') {
  const key = typeof tier === 'string' ? tier.trim().toLowerCase() : 'high';
  if (key === 'reduced') return PERF_BUDGETS.low;
  return Object.hasOwn(PERF_BUDGETS, key) ? PERF_BUDGETS[key] : PERF_BUDGETS.high;
}

function createStudioTierBudget(spec) {
  return Object.freeze({
    ...spec,
    maxVramBytes: spec.maxVramMiB * 1024 * 1024,
  });
}

export const STUDIO_TIER_BUDGETS = Object.freeze({
  ultra: createStudioTierBudget({
    tier: 'ultra',
    targetAvgFps: 90,
    targetLow1PctFps: 60,
    frameTimeP50Ms: 11.1,
    frameTimeP95Ms: 14.5,
    frameTimeP99Ms: 16.67,
    cpuP50Ms: 6.0,
    cpuP95Ms: 10.0,
    gpuP50Ms: 8.5,
    gpuP95Ms: 11.1,
    simTickP95Ms: 0.5,
    wrappedDrawsP50: 450,
    wrappedDrawsP95: 600,
    staticRenderablesMax: 260,
    trianglesP50: 850_000,
    trianglesP95: 1_000_000,
    maxInternalPixels: 3_686_400,
    maxDpr: 1.7,
    maxVramMiB: 825,
    postKtx2TargetVramMiB: 550,
    maxLiveTextures: 185,
  }),
  high: createStudioTierBudget({
    tier: 'high',
    targetAvgFps: 90,
    targetLow1PctFps: 60,
    frameTimeP50Ms: 11.1,
    frameTimeP95Ms: 14.5,
    frameTimeP99Ms: 16.67,
    cpuP50Ms: 6.5,
    cpuP95Ms: 10.5,
    gpuP50Ms: 8.3,
    gpuP95Ms: 11.1,
    simTickP95Ms: 0.5,
    wrappedDrawsP50: 420,
    wrappedDrawsP95: 560,
    staticRenderablesMax: 220,
    trianglesP50: 700_000,
    trianglesP95: 900_000,
    maxInternalPixels: 2_600_000,
    maxDpr: 1.7,
    maxVramMiB: 600,
    postKtx2TargetVramMiB: 420,
    maxLiveTextures: 175,
  }),
  balanced: createStudioTierBudget({
    tier: 'balanced',
    targetAvgFps: 60,
    targetLow1PctFps: 45,
    frameTimeP50Ms: 14.0,
    frameTimeP95Ms: 16.67,
    frameTimeP99Ms: 22.2,
    cpuP50Ms: 7.5,
    cpuP95Ms: 12.0,
    gpuP50Ms: 12.0,
    gpuP95Ms: 15.5,
    simTickP95Ms: 0.7,
    wrappedDrawsP50: 260,
    wrappedDrawsP95: 340,
    staticRenderablesMax: 140,
    trianglesP50: 400_000,
    trianglesP95: 520_000,
    maxInternalPixels: 1_440_000,
    maxDpr: 1.35,
    maxVramMiB: 320,
    postKtx2TargetVramMiB: 260,
    maxLiveTextures: 140,
  }),
  performance: createStudioTierBudget({
    tier: 'performance',
    targetAvgFps: 60,
    targetLow1PctFps: 35,
    frameTimeP50Ms: 14.5,
    frameTimeP95Ms: 18.0,
    frameTimeP99Ms: 28.5,
    cpuP50Ms: 8.0,
    cpuP95Ms: 13.0,
    gpuP50Ms: 13.5,
    gpuP95Ms: 17.5,
    simTickP95Ms: 0.85,
    wrappedDrawsP50: 165,
    wrappedDrawsP95: 220,
    staticRenderablesMax: 110,
    trianglesP50: 220_000,
    trianglesP95: 300_000,
    maxInternalPixels: 1_050_000,
    maxDpr: 1.1,
    maxVramMiB: 200,
    postKtx2TargetVramMiB: 160,
    maxLiveTextures: 110,
  }),
  low: createStudioTierBudget({
    tier: 'low',
    targetAvgFps: 45,
    targetLow1PctFps: 30,
    frameTimeP50Ms: 16.67,
    frameTimeP95Ms: 22.2,
    frameTimeP99Ms: 33.3,
    cpuP50Ms: 8.5,
    cpuP95Ms: 14.0,
    gpuP50Ms: 14.0,
    gpuP95Ms: 18.5,
    simTickP95Ms: 1.0,
    wrappedDrawsP50: 100,
    wrappedDrawsP95: 160,
    staticRenderablesMax: 85,
    trianglesP50: 120_000,
    trianglesP95: 180_000,
    maxInternalPixels: 750_000,
    maxDpr: 1.0,
    maxVramMiB: 160,
    postKtx2TargetVramMiB: 120,
    maxLiveTextures: 80,
  }),
});

/** Resolve a frozen 5-tier studio performance budget with legacy alias mapping. */
export function getStudioTierBudget(tier = 'high') {
  const key = typeof tier === 'string' ? tier.trim().toLowerCase() : 'high';
  if (key === 'medium') return STUDIO_TIER_BUDGETS.balanced;
  if (key === 'reduced') return STUDIO_TIER_BUDGETS.performance;
  if (key === 'low-power' || key === 'low_power') return STUDIO_TIER_BUDGETS.low;
  return Object.hasOwn(STUDIO_TIER_BUDGETS, key) ? STUDIO_TIER_BUDGETS[key] : STUDIO_TIER_BUDGETS.high;
}

/**
 * Evaluate runtime frame, GPU, VRAM, and soak telemetry against studio budgets.
 * Fails closed whenever a provided numeric metric exceeds its configured ceiling.
 */
export function evaluatePerfTelemetry(telemetry = {}, tier = telemetry?.tier || 'high') {
  const budget = getStudioTierBudget(tier);
  const violations = [];

  const checkMax = (metric, actual, limit, unit = '') => {
    if (actual === undefined || actual === null) return;
    if (!Number.isFinite(actual) || actual > limit) {
      violations.push({
        metric,
        tier: budget.tier,
        actual,
        limit,
        unit,
        message: `${metric} (${actual}${unit}) exceeds ${budget.tier} ceiling (${limit}${unit})`,
      });
    }
  };

  checkMax('frameTimeP50Ms', telemetry.frameTimeP50Ms, budget.frameTimeP50Ms, 'ms');
  checkMax('frameTimeP95Ms', telemetry.frameTimeP95Ms, budget.frameTimeP95Ms, 'ms');
  checkMax('frameTimeP99Ms', telemetry.frameTimeP99Ms, budget.frameTimeP99Ms, 'ms');
  checkMax('cpuP50Ms', telemetry.cpuP50Ms, budget.cpuP50Ms, 'ms');
  checkMax('cpuP95Ms', telemetry.cpuP95Ms, budget.cpuP95Ms, 'ms');
  checkMax('gpuP50Ms', telemetry.gpuP50Ms, budget.gpuP50Ms, 'ms');
  checkMax('gpuP95Ms', telemetry.gpuP95Ms, budget.gpuP95Ms, 'ms');
  checkMax('simTickP95Ms', telemetry.simTickP95Ms, budget.simTickP95Ms, 'ms');
  checkMax('wrappedDrawsP50', telemetry.wrappedDrawsP50, budget.wrappedDrawsP50);
  checkMax('wrappedDrawsP95', telemetry.wrappedDrawsP95, budget.wrappedDrawsP95);
  checkMax('trianglesP50', telemetry.trianglesP50, budget.trianglesP50);
  checkMax('trianglesP95', telemetry.trianglesP95, budget.trianglesP95);
  checkMax('vramMiB', telemetry.vramMiB, budget.maxVramMiB, 'MiB');
  checkMax('liveTextures', telemetry.liveTextures, budget.maxLiveTextures);

  checkMax('stallsOver50MsAfterWarmup', telemetry.stallsOver50MsAfterWarmup, LIFECYCLE_BUDGETS.maxSteadyStateStallsOver50Ms);
  checkMax('campaignHeapDeltaMiB', telemetry.campaignHeapDeltaMiB, LIFECYCLE_BUDGETS.maxCampaignHeapGrowthMiB, 'MiB');
  checkMax('campaignTextureDelta', telemetry.campaignTextureDelta, LIFECYCLE_BUDGETS.maxCampaignTextureDelta);
  checkMax('campaignListenerDelta', telemetry.campaignListenerDelta, LIFECYCLE_BUDGETS.maxCampaignListenerDelta);
  checkMax('retryListenerDelta', telemetry.retryListenerDelta, LIFECYCLE_BUDGETS.maxRetryListenerDelta);

  return {
    ok: violations.length === 0,
    tier: budget.tier,
    budget,
    violations,
  };
}
