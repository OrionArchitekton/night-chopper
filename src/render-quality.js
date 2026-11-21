// Resolved rendering budgets are separate from the player's Auto/High/Performance
// preference. Switching a tier never changes gameplay or the saved preference.
const HIGH = Object.freeze({
  pixelRatio: 1.7, compatibilityPixelRatio: 1, shadows: true, shadowMapSize: 2048, samples: 4,
  weatherScale: 1, weatherHz: 60, particleLimit: 360, burstScale: 1,
  trailSegments: 22, washArcs: 12, driftCount: 20,
  contactShadows: true, cloudDeck: true, foliageCards: true, kitbashScale: 1,
  waterReflectionHz: 60, multiLights: 32
});
const MEDIUM = Object.freeze({
  pixelRatio: 1.35, compatibilityPixelRatio: 1, shadows: true, shadowMapSize: 1024, samples: 2,
  weatherScale: .82, weatherHz: 48, particleLimit: 280, burstScale: .85,
  trailSegments: 18, washArcs: 10, driftCount: 16,
  contactShadows: false, cloudDeck: true, foliageCards: true, kitbashScale: .75,
  waterReflectionHz: 30, multiLights: 16
});
const REDUCED = Object.freeze({
  pixelRatio: 1.1, compatibilityPixelRatio: 1, shadows: true, shadowMapSize: 1024, samples: 0,
  weatherScale: .65, weatherHz: 36, particleLimit: 220, burstScale: .7,
  trailSegments: 14, washArcs: 8, driftCount: 12,
  contactShadows: false, cloudDeck: false, foliageCards: false, kitbashScale: .4,
  waterReflectionHz: 30, multiLights: 8
});
const LOW = Object.freeze({
  pixelRatio: .9, compatibilityPixelRatio: .65, shadows: false, shadowMapSize: 512, samples: 0,
  weatherScale: .35, weatherHz: 24, particleLimit: 128, burstScale: .45,
  trailSegments: 10, washArcs: 6, driftCount: 6,
  contactShadows: false, cloudDeck: false, foliageCards: false, kitbashScale: 0,
  waterReflectionHz: 0, multiLights: 0
});
export const getRenderQuality = level => level === 'low' ? LOW : level === 'reduced' ? REDUCED : level === 'medium' ? MEDIUM : HIGH;
