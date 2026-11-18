// Average a bounded exponential atmosphere along the camera-to-surface height
// interval. Keep Three's existing Exp2 presentation curve, but make all haze
// depend on optical depth: there is no additive fog painted over clear ground.
// This is an authored atmosphere approximation, not a measured weather model.
// No material-specific uniforms, render passes or context-owned resources.
export const HEIGHT_FOG_MODEL = 'bounded-height-optical-depth-v1';

// Insert inside the existing FOG_EXP2 branch of the global fog fragment chunk.
// vFogDepth, vFogWorldY, cameraPosition and fogDensity are already available.
export const HEIGHT_FOG_FACTOR_GLSL = `
  float ncFogStartHeight = clamp(cameraPosition.y, -8.0, 192.0);
  float ncFogEndHeight = clamp(vFogWorldY, -8.0, 192.0);
  float ncFogHeightSpan = (ncFogEndHeight - ncFogStartHeight) / 32.0;
  float ncFogHeightMean;
  if (abs(ncFogHeightSpan) < .001) {
    ncFogHeightMean = exp(-(ncFogStartHeight + ncFogEndHeight) / 64.0);
  } else {
    ncFogHeightMean = (exp(-ncFogStartHeight / 32.0) - exp(-ncFogEndHeight / 32.0)) / ncFogHeightSpan;
  }
  float ncFogHeightScale = clamp(.45 + .55 * ncFogHeightMean, .45, 1.16);
  float ncFogOpticalDepth = max(fogDensity, 0.0) * max(vFogDepth, 0.0) * ncFogHeightScale;
  float fogFactor = 1.0 - exp(-ncFogOpticalDepth * ncFogOpticalDepth);
`;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;

// Reference for evidence/test probes; not called by the real-time renderer.
export function heightFogFactor({ density, depth, cameraHeight, surfaceHeight }) {
  const start = clamp(finite(cameraHeight), -8, 192);
  const end = clamp(finite(surfaceHeight), -8, 192);
  const span = (end - start) / 32;
  const mean = Math.abs(span) < .001
    ? Math.exp(-(start + end) / 64)
    : (Math.exp(-start / 32) - Math.exp(-end / 32)) / span;
  const heightScale = clamp(.45 + .55 * mean, .45, 1.16);
  const opticalDepth = Math.max(0, finite(density)) * Math.max(0, finite(depth)) * heightScale;
  return 1 - Math.exp(-opticalDepth * opticalDepth);
}
