/**
 * Per-tier active dynamic light budgets, material shader eligibility filter, and
 * 6-tap vs 3-tap VFX basis overdraw scaling (PERF-019).
 */

export const TIER_LIGHT_CAPS = Object.freeze({
  ultra: 32,
  high: 24,
  balanced: 16,
  performance: 8,
  low: 4,
  low_power: 0,
});

export function getTierLightCap(tier = 'high') {
  const key = typeof tier === 'string' ? tier.trim().toLowerCase() : 'high';
  if (key === 'medium') return TIER_LIGHT_CAPS.balanced;
  if (key === 'reduced') return TIER_LIGHT_CAPS.performance;
  if (key === 'low-power') return TIER_LIGHT_CAPS.low_power;
  return Object.hasOwn(TIER_LIGHT_CAPS, key) ? TIER_LIGHT_CAPS[key] : TIER_LIGHT_CAPS.high;
}

const SKIP_MULTILIGHT_MESH_RE = /(sky|horizon|backdrop|cloud|starfield|far-silhouette|perimeter)/i;

/**
 * Skip dynamic 32-light fragment loop on unlit materials and distant horizon/sky
 * backdrop meshes that lie outside tactical dynamic light range.
 */
export function isMaterialMultiLightEligible(material, mesh = null) {
  if (!material) return false;
  if (material.userData?.skipMultiLight === true) return false;
  if (
    !(
      material.isMeshStandardMaterial ||
      material.isMeshPhysicalMaterial ||
      material.isMeshLambertMaterial ||
      material.isMeshPhongMaterial
    )
  ) {
    return false;
  }
  let cur = mesh;
  while (cur) {
    if (cur.userData?.skipMultiLight === true) return false;
    const name = cur.name || '';
    if (name && SKIP_MULTILIGHT_MESH_RE.test(name)) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * PERF-019: Scale VFX flipbook texture taps and overdraw opacity by tier and camera
 * distance so integrated GPUs and distant smoke plumes use 3-tap single-frame basis
 * fetches instead of 6-tap dual-frame blends.
 */
export function resolveVfxSamplingBudget(tier = 'high', distanceMeters = 0) {
  const key = typeof tier === 'string' ? tier.trim().toLowerCase() : 'high';
  const dist = Number.isFinite(distanceMeters) ? Math.max(0, distanceMeters) : 0;
  const highTier = key === 'ultra' || key === 'high';
  const dualFrame = highTier && dist < 85;

  if (key === 'low' || key === 'low_power' || key === 'low-power') {
    return {
      textureTaps: 1,
      temporalBlend: false,
      directionalBasis: false,
      maxOverdrawAlpha: 0.55,
      particleCap: 128,
    };
  }
  if (key === 'performance' || key === 'reduced') {
    return {
      textureTaps: 3,
      temporalBlend: false,
      directionalBasis: true,
      maxOverdrawAlpha: 0.68,
      particleCap: 180,
    };
  }
  if (!dualFrame) {
    return {
      textureTaps: 3,
      temporalBlend: false,
      directionalBasis: true,
      maxOverdrawAlpha: highTier ? 0.82 : 0.75,
      particleCap: highTier ? 360 : 260,
    };
  }
  return {
    textureTaps: 6,
    temporalBlend: true,
    directionalBasis: true,
    maxOverdrawAlpha: 0.92,
    particleCap: 360,
  };
}
