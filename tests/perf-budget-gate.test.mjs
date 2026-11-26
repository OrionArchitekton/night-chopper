import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOOT_BUDGET,
  PERF_BUDGETS,
  STUDIO_TIER_BUDGETS,
  BUNDLE_BUDGETS,
  LIFECYCLE_BUDGETS,
  getPerfBudget,
  getStudioTierBudget,
  evaluatePerfTelemetry,
} from '../src/perf-budget.js';
import { runPerfBudgetGate } from '../dev/perf-budget-gate.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('STUDIO_TIER_BUDGETS defines monotonic 5-tier budgets while preserving legacy PERF_BUDGETS', () => {
  assert.equal(PERF_BUDGETS.high.maxDrawCalls, 220);
  assert.equal(PERF_BUDGETS.medium.maxDrawCalls, 140);
  assert.equal(PERF_BUDGETS.low.maxDrawCalls, 85);
  assert.equal(getPerfBudget('high'), PERF_BUDGETS.high);

  for (const key of ['ultra', 'high', 'balanced', 'performance', 'low']) {
    const b = STUDIO_TIER_BUDGETS[key];
    assert.ok(b, `missing tier ${key}`);
    assert.equal(Object.isFrozen(b), true);
    assert.ok(b.frameTimeP50Ms <= b.frameTimeP95Ms && b.frameTimeP95Ms <= b.frameTimeP99Ms);
    assert.ok(b.gpuP50Ms <= b.gpuP95Ms);
    assert.ok(b.wrappedDrawsP50 <= b.wrappedDrawsP95);
    assert.ok(b.trianglesP50 <= b.trianglesP95);
    assert.ok(b.maxInternalPixels > 0);
    assert.ok(b.maxVramMiB > 0);
  }

  assert.equal(getStudioTierBudget('medium'), STUDIO_TIER_BUDGETS.balanced);
  assert.equal(getStudioTierBudget('reduced'), STUDIO_TIER_BUDGETS.performance);
  assert.equal(getStudioTierBudget('__proto__'), STUDIO_TIER_BUDGETS.high);
  assert.ok(STUDIO_TIER_BUDGETS.ultra.maxVramMiB >= STUDIO_TIER_BUDGETS.high.maxVramMiB);
  assert.ok(STUDIO_TIER_BUDGETS.high.wrappedDrawsP50 > STUDIO_TIER_BUDGETS.balanced.wrappedDrawsP50);
  assert.ok(STUDIO_TIER_BUDGETS.balanced.wrappedDrawsP50 > STUDIO_TIER_BUDGETS.low.wrappedDrawsP50);
  assert.equal(BUNDLE_BUDGETS.maxInitialJsGzipBytes, BOOT_BUDGET.maxInitialJsGzipBytes);
  assert.ok(LIFECYCLE_BUDGETS.maxCampaignHeapGrowthMiB <= 35);
});

test('evaluatePerfTelemetry passes compliant runtime/soak metrics and fails closed on breaches', () => {
  const clean = evaluatePerfTelemetry({
    tier: 'high',
    frameTimeP50Ms: 6.2,
    frameTimeP95Ms: 11.4,
    frameTimeP99Ms: 15.8,
    gpuP50Ms: 6.5,
    gpuP95Ms: 10.4,
    wrappedDrawsP50: 410,
    wrappedDrawsP95: 530,
    trianglesP50: 620_000,
    vramMiB: 540,
    stallsOver50MsAfterWarmup: 0,
    campaignHeapDeltaMiB: 18.5,
    campaignTextureDelta: 12,
    retryListenerDelta: 0,
  }, 'high');
  assert.equal(clean.ok, true);
  assert.deepEqual(clean.violations, []);

  const failing = evaluatePerfTelemetry({
    frameTimeP99Ms: 48.0,
    vramMiB: 980,
    wrappedDrawsP95: 790,
    stallsOver50MsAfterWarmup: 3,
    campaignHeapDeltaMiB: 140,
    retryListenerDelta: 18,
  }, 'high');
  assert.equal(failing.ok, false);
  assert.ok(failing.violations.some((v) => v.metric === 'frameTimeP99Ms'));
  assert.ok(failing.violations.some((v) => v.metric === 'vramMiB'));
  assert.ok(failing.violations.some((v) => v.metric === 'wrappedDrawsP95'));
  assert.ok(failing.violations.some((v) => v.metric === 'stallsOver50MsAfterWarmup'));
  assert.ok(failing.violations.some((v) => v.metric === 'campaignHeapDeltaMiB'));
  assert.ok(failing.violations.some((v) => v.metric === 'retryListenerDelta'));
});

test('runPerfBudgetGate validates dist chunks, KTX2/GLB assets, all-10-stage static renderables + disposal, and fails closed on canary breach', async () => {
  const report = await runPerfBudgetGate({
    rootDir: ROOT,
    checkDist: true,
    checkAssets: true,
    checkStaticRenderables: true,
    checkLongDashes: true,
  });
  assert.equal(report.ok, true, `unexpected gate failures: ${JSON.stringify(report.violations)}`);
  assert.ok(report.bundle.initialJsGzipBytes > 0 && report.bundle.initialJsGzipBytes <= BUNDLE_BUDGETS.maxInitialJsGzipBytes);
  assert.equal(report.bundle.eagerVendorThree, false);
  assert.ok(report.bundle.coreChunks.some((c) => c.startsWith('vendor-three-')), 'coreChunks must include vendor-three');
  assert.ok(report.bundle.coreChunks.some((c) => c.startsWith('world-scenery-')), 'coreChunks must include world-scenery');
  assert.equal(report.bundle.coreChunks.some((c) => c.startsWith('stage-biomes-')), false, 'stage-biomes must remain lazy');
  assert.ok(report.bundle.totalAppGzipBytes > report.bundle.coreTransferGzipBytes, 'totalAppGzipBytes must exceed coreTransferGzipBytes');
  assert.equal(report.assets.ktx2ValidCount, report.assets.ktx2TotalCount);
  assert.ok(report.assets.ktx2ValidCount >= 271, `expected >= 271 valid KTX2s, found ${report.assets.ktx2ValidCount}`);
  assert.equal(report.assets.glbQuantizedCount, 85);
  assert.equal(report.stages.length, 10);
  for (const stage of report.stages) {
    assert.ok(stage.staticRenderables <= PERF_BUDGETS.high.maxDrawCalls, `${stage.name} exceeded static draw budget`);
    assert.equal(stage.residualSceneChildrenAfterDispose, 0, `${stage.name} leaked scene children after dispose`);
  }

  const canary = await runPerfBudgetGate({
    rootDir: ROOT,
    checkDist: false,
    checkAssets: false,
    checkStaticRenderables: false,
    checkLongDashes: false,
    telemetry: {
      tier: 'high',
      vramMiB: 1024,
      campaignHeapDeltaMiB: 181.47,
    },
  });
  assert.equal(canary.ok, false, 'canary telemetry violation must fail the gate');
  assert.ok(canary.violations.length >= 2);
});
