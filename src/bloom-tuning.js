/**
 * Per-biome selective HDR bloom profiles for Night Chopper: Afterlight.
 * Night, neon, and volcanic stages carry tighter thresholds so aviation nav
 * strobes, lit room dioramas, rescue flares, and salvo trails glow crisply;
 * bright glacial/alpine/daylight stages raise the threshold so snow and clouds
 * never wash out.
 */
export const BIOME_BLOOM_PROFILES = {
  harbor:   { threshold: 1.02, strength: 0.35, radius: 0.48 },
  canal:    { threshold: 0.98, strength: 0.40, radius: 0.52 },
  rain:     { threshold: 1.00, strength: 0.37, radius: 0.50 },
  islands:  { threshold: 1.06, strength: 0.32, radius: 0.46 },
  canyon:   { threshold: 1.12, strength: 0.28, radius: 0.42 },
  citadel:  { threshold: 1.04, strength: 0.36, radius: 0.48 },
  snow:     { threshold: 1.16, strength: 0.22, radius: 0.38 },
  glacier:  { threshold: 1.18, strength: 0.21, radius: 0.36 },
  wildfire: { threshold: 0.99, strength: 0.43, radius: 0.54 },
  volcano:  { threshold: 0.96, strength: 0.45, radius: 0.55 },
};

const DEFAULT_PROFILE = { threshold: 1.08, strength: 0.31, radius: 0.46 };

export function getBiomeBloomProfile(mapKind) {
  return BIOME_BLOOM_PROFILES[mapKind] || DEFAULT_PROFILE;
}

/**
 * Apply per-biome selective HDR bloom parameters with subtle combat lift
 * during Overdrive (combo >= 6), Boss Core Open windows, and boost.
 */
export function applyBiomeBloom(
  bloomPass,
  mapKind,
  { overdrive = false, coreOpen = false, boosting = false, reduceMotion = false, blackoutLevel = 0, gridBlackout = 0 } = {},
) {
  if (!bloomPass) return null;
  const profile = getBiomeBloomProfile(mapKind);
  const blackout = Math.max(0, Math.min(1, Number(blackoutLevel || gridBlackout) || 0));
  const dynamicLift = reduceMotion
    ? (coreOpen ? 0.03 : 0) + blackout * 0.03
    : (coreOpen ? 0.08 : 0) + (overdrive ? 0.055 : 0) + (boosting ? 0.04 : 0) + blackout * 0.06;
  const thresholdShift = (!reduceMotion && (overdrive || coreOpen) ? -0.04 : 0) - blackout * 0.05;

  bloomPass.threshold = Math.max(0.88, profile.threshold + thresholdShift);
  bloomPass.strength = Math.min(0.64, profile.strength + dynamicLift);
  bloomPass.radius = profile.radius;

  return {
    threshold: bloomPass.threshold,
    strength: bloomPass.strength,
    radius: bloomPass.radius,
  };
}
