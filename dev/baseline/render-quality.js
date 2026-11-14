// Resolved rendering budgets are separate from the player's Auto/High/Performance
// preference. Switching a tier never changes gameplay or the saved preference.
const HIGH = Object.freeze({
  pixelRatio: 1.7, compatibilityPixelRatio: 1, shadows: true,
  weatherScale: 1, weatherHz: 60, particleLimit: 360, burstScale: 1,
  trailSegments: 22, washArcs: 12, driftCount: 20
});
const LOW = Object.freeze({
  pixelRatio: .9, compatibilityPixelRatio: .65, shadows: false,
  weatherScale: .35, weatherHz: 24, particleLimit: 128, burstScale: .45,
  trailSegments: 10, washArcs: 6, driftCount: 6
});
export const getRenderQuality = level => level === 'low' ? LOW : HIGH;
