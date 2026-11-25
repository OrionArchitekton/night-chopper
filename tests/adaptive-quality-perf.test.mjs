import test from 'node:test';
import assert from 'node:assert/strict';
import { AdaptiveQuality, resolveInitialAutoTier } from '../src/adaptive-quality.js';
import { getRenderQuality } from '../src/render-quality.js';

test('PERF-004: resolveInitialAutoTier avoids locking touchscreen hover laptops into low and selects balanced for Intel iGPUs', () => {
  // Pure mobile touch (coarse pointer, no hover) -> low
  assert.equal(resolveInitialAutoTier({ coarsePointer: true, hover: false }), 'low');
  assert.equal(resolveInitialAutoTier({ touch: true, hover: false }), 'low');
  assert.equal(resolveInitialAutoTier({ compatibility: true, hover: true }), 'low');
  assert.equal(resolveInitialAutoTier({ softwareGl: true, hover: true }), 'low');

  // 2-in-1 touchscreen laptop with hover (mouse/trackpad) + discrete GPU -> high (not forced to low!)
  assert.equal(
    resolveInitialAutoTier({
      coarsePointer: true,
      hover: true,
      gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Ti Direct3D11)',
    }),
    'high'
  );

  // Physical Intel DEV_7D67 / Iris / UHD integrated GPU -> balanced
  assert.equal(
    resolveInitialAutoTier({
      coarsePointer: false,
      hover: true,
      gpuRenderer: 'ANGLE (Intel, Intel(R) Graphics (0x00007D67) Direct3D11)',
    }),
    'balanced'
  );
});

test('PERF-004: getRenderQuality supports 5 studio tiers (ultra, high, balanced, performance, low) with gameplay telegraphs preserved', () => {
  const ultra = getRenderQuality('ultra');
  const high = getRenderQuality('high');
  const balanced = getRenderQuality('balanced');
  const performance = getRenderQuality('performance');
  const low = getRenderQuality('low');

  assert.equal(ultra.samples, 4);
  assert.equal(high.samples, 4);
  assert.equal(balanced.samples, 0, 'balanced uses SMAA (samples=0) instead of MSAA to save iGPU bandwidth');
  assert.equal(balanced.shadows, true);
  assert.equal(balanced.shadowMapSize, 1024);
  assert.equal(balanced.contactShadows, false);
  assert.equal(balanced.multiLights, 16);
  assert.equal(performance.shadows, true);
  assert.equal(low.shadows, false);
  assert.equal(getRenderQuality('low_power'), low);
  assert.equal(getRenderQuality('low-power'), low);
  assert.equal(new AdaptiveQuality('low_power').level, 'low');
  assert.ok(low.particleLimit >= 128, 'essential combat/hazard particles remain visible even on low');
});

test('PERF-004: AdaptiveQuality ignores shader compilation spikes so RTX desktops do not ratchet down during async asset loads', () => {
  const aq = new AdaptiveQuality('auto');
  // Burn 1.5s warmup
  for (let i = 0; i < 100; i++) aq.observe(16.6, true, 5.0);
  assert.equal(aq.level, 'high');

  // Simulate 90 frames of heavy shader compilation stalls via both 4-arg and 3-arg { renderMs, compiling } contract
  for (let i = 0; i < 45; i++) {
    assert.equal(aq.observe(55.0, true, 50.0, { compiling: true, compileMs: 42.0 }), null);
    assert.equal(aq.observe(55.0, true, { renderMs: 50.0, compiling: true }), null);
  }
  assert.equal(aq.tier, 0);
  assert.equal(aq.level, 'high');

  // Also test notifyShaderCompile cooldown window
  aq.notifyShaderCompile(1.0);
  for (let i = 0; i < 20; i++) {
    assert.equal(aq.observe(45.0, true, 38.0), null);
  }
  assert.equal(aq.tier, 0);
});

test('PERF-004 & PERF-025: AdaptiveQuality supports bidirectional recovery hysteresis with anti-oscillation lock and dynamic renderScale', () => {
  const aq = new AdaptiveQuality('auto', { allowRecovery: true, dynamicScale: true });
  // Burn warmup
  for (let i = 0; i < 100; i++) aq.observe(16.6, true, 5.0);

  // Sustained overload steps renderScale down first and then steps tiers down
  let tierChange = null;
  for (let i = 0; i < 120; i++) {
    tierChange = aq.observe(42.0, true, 24.0, { gpuMs: 28.0 }) || tierChange;
  }
  assert.ok(aq.renderScale < 1.0, 'dynamic renderScale steps down under sustained GPU load');
  assert.ok(aq.tier >= 1, 'sustained overload steps down tier');
  const degradedTier = aq.tier;

  // Sustained genuine headroom (gpuMs=4.5ms, renderMs=4.0ms, frameMs=10ms) for >8.5s recovers one step up
  let recoveredTo = null;
  for (let i = 0; i < 950; i++) {
    const up = aq.observe(10.0, true, 4.0, { gpuMs: 4.5 });
    if (up) {
      recoveredTo = up;
      break;
    }
  }
  assert.ok(recoveredTo !== null, 'sustained fast GPU headroom should recover quality upward');
  assert.ok(aq.tier < degradedTier);

  // Repeated flip-flopping locks recovery to prevent oscillation
  for (let cycle = 0; cycle < 3; cycle++) {
    for (let i = 0; i < 150; i++) aq.observe(42.0, true, 24.0, { gpuMs: 28.0 });
    for (let i = 0; i < 1000; i++) aq.observe(10.0, true, 4.0, { gpuMs: 4.5 });
  }
  assert.equal(aq.oscillationLocked, true, 'anti-oscillation guard locks after repeated reversals');
});
