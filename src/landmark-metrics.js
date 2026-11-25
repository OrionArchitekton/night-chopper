export const LANDMARK_METRIC_HEIGHTS_M = Object.freeze({
  harbor: 32,
  canal: 28,
  islands: 30,
  canyon: 38,
  snow: 24,
  citadel: 36,
  rain: 30,
  wildfire: 28,
  glacier: 26,
  volcano: 34,
});

export function getLandmarkMetricScale(kind = 'harbor', rawHeightM = 8.0) {
  const targetHeightM = LANDMARK_METRIC_HEIGHTS_M[kind] ?? 30;
  const denom = Number.isFinite(rawHeightM) && rawHeightM > 0.05 ? rawHeightM : 8.0;
  return targetHeightM / denom;
}

export function resolveLandmarkAssetUrl(kind = 'harbor', lod = 'lod0') {
  const safeKind = Object.hasOwn(LANDMARK_METRIC_HEIGHTS_M, kind) ? kind : 'harbor';
  if (lod === 'lod1') {
    return `/atlas/landmarks/lod1/${safeKind}-hero-lod1.glb`;
  }
  return `/atlas/landmarks/${safeKind}-hero.glb`;
}
