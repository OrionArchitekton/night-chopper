import * as THREE from 'three';
import { Material } from 'three';

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));

export const MIN_DIORAMA_CONTRAST_RATIO = 3.5;

export const uGridBlackout = { value: 0.0 };

export const HERO_RIM_UNIFORMS = {
  uHeroRimColor: { value: new THREE.Color('#9ce5ff') },
  uHeroRimWarmColor: { value: new THREE.Color('#ffd08e') },
  uHeroRimStrength: { value: 0.85 },
  uHeroRimPower: { value: 2.15 },
  uHeroRimKeyDir: { value: new THREE.Vector3(0.45, 0.72, 0.52).normalize() },
  uHeroFillLift: { value: 0.24 },
  uGridBlackout,
};

const _scratchColor = new THREE.Color();
const _scratchTerrain = new THREE.Color();
const _scratchHero = new THREE.Color();
const _scratchRim = new THREE.Color();

export const DIORAMA_LIGHTING_PROFILES = {
  harbor: {
    terrainColor: '#162836',
    terrainAlbedoScale: 0.82,
    terrainRoughnessFloor: 0.68,
    archWindowEmissive: 1.05,
    hazardEmissive: 1.25,
    beaconEmissive: 1.2,
    heroBaseColor: '#3a627d',
    rimColor: '#98e6ff',
    rimWarmColor: '#ffd28e',
    rimStrength: 1.05,
    rimPower: 2.05,
    heroFillLift: 0.28,
    fillTint: '#7ecbff',
    keyLumaRef: 2.8,
    ambientRef: 0.82,
    exposureRef: 1.02,
  },
  canal: {
    terrainColor: '#162231',
    terrainAlbedoScale: 0.78,
    terrainRoughnessFloor: 0.64,
    archWindowEmissive: 1.15,
    hazardEmissive: 1.3,
    beaconEmissive: 1.25,
    heroBaseColor: '#3d637d',
    rimColor: '#90f0ff',
    rimWarmColor: '#ffc884',
    rimStrength: 1.12,
    rimPower: 1.98,
    heroFillLift: 0.3,
    fillTint: '#79d8ff',
    keyLumaRef: 1.88,
    ambientRef: 0.69,
    exposureRef: 0.98,
  },
  islands: {
    terrainColor: '#172534',
    terrainAlbedoScale: 0.8,
    terrainRoughnessFloor: 0.66,
    archWindowEmissive: 1.08,
    hazardEmissive: 1.25,
    beaconEmissive: 1.22,
    heroBaseColor: '#406680',
    rimColor: '#a8e4ff',
    rimWarmColor: '#ffd394',
    rimStrength: 1.04,
    rimPower: 2.08,
    heroFillLift: 0.27,
    fillTint: '#94d3ff',
    keyLumaRef: 2.2,
    ambientRef: 0.66,
    exposureRef: 1.0,
  },
  canyon: {
    terrainColor: '#4c382e',
    terrainAlbedoScale: 0.88,
    terrainRoughnessFloor: 0.74,
    archWindowEmissive: 0.92,
    hazardEmissive: 1.18,
    beaconEmissive: 1.15,
    heroBaseColor: '#324e63',
    rimColor: '#9cebff',
    rimWarmColor: '#ffe0a8',
    rimStrength: 0.92,
    rimPower: 2.15,
    heroFillLift: 0.25,
    fillTint: '#9ddfff',
    keyLumaRef: 3.25,
    ambientRef: 0.58,
    exposureRef: 1.0,
  },
  snow: {
    terrainColor: '#435869',
    terrainAlbedoScale: 0.80,
    terrainRoughnessFloor: 0.66,
    archWindowEmissive: 1.06,
    hazardEmissive: 1.24,
    beaconEmissive: 1.28,
    heroBaseColor: '#25394a',
    rimColor: '#76dcff',
    rimWarmColor: '#ffbe70',
    rimStrength: 1.12,
    rimPower: 2.05,
    heroFillLift: 0.28,
    fillTint: '#84cfff',
    keyLumaRef: 2.75,
    ambientRef: 0.54,
    exposureRef: 0.96,
  },
  citadel: {
    terrainColor: '#423b37',
    terrainAlbedoScale: 0.85,
    terrainRoughnessFloor: 0.72,
    archWindowEmissive: 0.98,
    hazardEmissive: 1.2,
    beaconEmissive: 1.18,
    heroBaseColor: '#304c62',
    rimColor: '#98e2ff',
    rimWarmColor: '#ffd99c',
    rimStrength: 1.02,
    rimPower: 2.1,
    heroFillLift: 0.27,
    fillTint: '#99d5ff',
    keyLumaRef: 2.95,
    ambientRef: 0.56,
    exposureRef: 0.97,
  },
  rain: {
    terrainColor: '#192a33',
    terrainAlbedoScale: 0.78,
    terrainRoughnessFloor: 0.56,
    archWindowEmissive: 1.12,
    hazardEmissive: 1.28,
    beaconEmissive: 1.26,
    heroBaseColor: '#3f6478',
    rimColor: '#a4edff',
    rimWarmColor: '#ffd490',
    rimStrength: 1.16,
    rimPower: 1.95,
    heroFillLift: 0.32,
    fillTint: '#8fdfff',
    keyLumaRef: 1.32,
    ambientRef: 1.0,
    exposureRef: 1.0,
  },
  wildfire: {
    terrainColor: '#261b18',
    terrainAlbedoScale: 0.8,
    terrainRoughnessFloor: 0.72,
    archWindowEmissive: 1.04,
    hazardEmissive: 1.32,
    beaconEmissive: 1.28,
    heroBaseColor: '#385d75',
    rimColor: '#8cecff',
    rimWarmColor: '#ffb86e',
    rimStrength: 1.18,
    rimPower: 1.92,
    heroFillLift: 0.32,
    fillTint: '#7edcff',
    keyLumaRef: 2.35,
    ambientRef: 0.74,
    exposureRef: 0.98,
  },
  glacier: {
    terrainColor: '#415b6d',
    terrainAlbedoScale: 0.78,
    terrainRoughnessFloor: 0.62,
    archWindowEmissive: 1.02,
    hazardEmissive: 1.24,
    beaconEmissive: 1.26,
    heroBaseColor: '#24384a',
    rimColor: '#76e0ff',
    rimWarmColor: '#ffbe6c',
    rimStrength: 1.10,
    rimPower: 2.06,
    heroFillLift: 0.28,
    fillTint: '#82d4ff',
    keyLumaRef: 2.55,
    ambientRef: 0.52,
    exposureRef: 0.92,
  },
  volcano: {
    terrainColor: '#20171b',
    terrainAlbedoScale: 0.76,
    terrainRoughnessFloor: 0.72,
    archWindowEmissive: 1.08,
    hazardEmissive: 1.35,
    beaconEmissive: 1.3,
    heroBaseColor: '#3b617a',
    rimColor: '#8eeeff',
    rimWarmColor: '#ffad64',
    rimStrength: 1.2,
    rimPower: 1.9,
    heroFillLift: 0.34,
    fillTint: '#82dcff',
    keyLumaRef: 2.15,
    ambientRef: 0.7,
    exposureRef: 0.98,
  },
};

export function getTacticalLightingProfile(mapKind = 'harbor') {
  return DIORAMA_LIGHTING_PROFILES[mapKind] || DIORAMA_LIGHTING_PROFILES.harbor;
}

export function srgbChannelToLinear(channel) {
  const c = Math.max(0, Number.isFinite(channel) ? channel : 0);
  if (c <= 0.04045) return c / 12.92;
  return Math.pow((c + 0.055) / 1.055, 2.4);
}

export function computeRelativeLuminance(colorInput) {
  if (typeof colorInput === 'number') {
    return Math.max(0, colorInput);
  }
  if (colorInput && typeof colorInput === 'object' && !colorInput.isColor && 'r' in colorInput) {
    const r = Math.max(0, colorInput.r);
    const g = Math.max(0, colorInput.g);
    const b = Math.max(0, colorInput.b);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  _scratchColor.set(colorInput || '#000000');
  return (
    0.2126 * srgbChannelToLinear(_scratchColor.r) +
    0.7152 * srgbChannelToLinear(_scratchColor.g) +
    0.0722 * srgbChannelToLinear(_scratchColor.b)
  );
}

export function computeContrastRatio(foreground, background) {
  const l1 = computeRelativeLuminance(foreground);
  const l2 = computeRelativeLuminance(background);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function softShoulder(channel) {
  const x = Math.max(0, channel);
  return x / (1 + 0.35 * x);
}

export function evaluateTacticalContrast(mapKind = 'harbor', options = {}) {
  const p = getTacticalLightingProfile(mapKind);
  const blackout = clamp01(options.blackoutLevel ?? options.gridBlackout ?? uGridBlackout.value);
  const exposure = Number.isFinite(options.exposure) ? options.exposure : p.exposureRef;
  const keyPower = Number.isFinite(options.keyPower) ? options.keyPower : p.keyLumaRef;
  const ambient = Number.isFinite(options.ambient) ? options.ambient : p.ambientRef;

  const terrainSrc = options.terrainColor ?? p.terrainColor;
  _scratchTerrain.set(terrainSrc);
  const tR = srgbChannelToLinear(_scratchTerrain.r);
  const tG = srgbChannelToLinear(_scratchTerrain.g);
  const tB = srgbChannelToLinear(_scratchTerrain.b);
  const groundIrradiance = Math.max(
    0.16,
    Math.min(1.15, (ambient * 0.38 + keyPower * 0.14) * exposure * (1 - blackout * 0.34))
  );
  const terrainRgb = {
    r: softShoulder(tR * p.terrainAlbedoScale * groundIrradiance),
    g: softShoulder(tG * p.terrainAlbedoScale * groundIrradiance),
    b: softShoulder(tB * p.terrainAlbedoScale * groundIrradiance),
  };
  const tier1TerrainLuma = computeRelativeLuminance(terrainRgb);

  const rimStrengthBase = Number.isFinite(options.rimStrength) ? options.rimStrength : p.rimStrength;
  const fillLift = Number.isFinite(options.heroFillLift) ? options.heroFillLift : p.heroFillLift;
  _scratchHero.set(options.heroBaseColor ?? p.heroBaseColor);
  _scratchRim.set(options.rimColor ?? p.rimColor);
  const hR = srgbChannelToLinear(_scratchHero.r);
  const hG = srgbChannelToLinear(_scratchHero.g);
  const hB = srgbChannelToLinear(_scratchHero.b);
  const rR = srgbChannelToLinear(_scratchRim.r);
  const rG = srgbChannelToLinear(_scratchRim.g);
  const rB = srgbChannelToLinear(_scratchRim.b);

  const heroIrradiance = Math.max(0.45, Math.min(1.5, (ambient * 0.45 + keyPower * 0.36 + fillLift * 0.75) * exposure));
  const rimFresnelSample = Math.pow(1 - 0.16, Math.max(1.1, p.rimPower));
  const rimGain = rimStrengthBase * rimFresnelSample * (1 + blackout * 0.32) * exposure;

  const heroRgb = {
    r: softShoulder(hR * heroIrradiance + rR * (rimGain + fillLift * 0.24)),
    g: softShoulder(hG * heroIrradiance + rG * (rimGain + fillLift * 0.24)),
    b: softShoulder(hB * heroIrradiance + rB * (rimGain + fillLift * 0.24)),
  };
  const tier3HeroLuma = computeRelativeLuminance(heroRgb);
  const darkSideSilhouette = {
    r: softShoulder(hR * heroIrradiance * 0.42),
    g: softShoulder(hG * heroIrradiance * 0.42),
    b: softShoulder(hB * heroIrradiance * 0.42),
  };
  const ratio = Math.max(
    computeContrastRatio(tier3HeroLuma, tier1TerrainLuma),
    computeContrastRatio(computeRelativeLuminance(darkSideSilhouette), tier1TerrainLuma)
  );

  return {
    mapKind,
    tier1TerrainLuma,
    tier2ArchitecturalLuma: p.archWindowEmissive * (1 - blackout * 0.86),
    tier3HeroLuma,
    contrastRatio: ratio,
    rimStrength: rimStrengthBase,
    blackoutLevel: blackout,
  };
}

export function attachHeroFresnelRim(material, options = {}) {
  if (!material?.isMeshStandardMaterial || material.userData?.previewSurfaceKind === 5 || material.userData?.tacticalRimDisabled) {
    return false;
  }
  const ud = (material.userData = material.userData || {});
  if (ud.heroFresnelRim?.attached) return false;

  const role = options.role || 'hero';
  const warmMix = clamp01(options.warmMix ?? (role === 'boss' ? 0.35 : role === 'evacuee' ? 0.55 : 0.12));
  const rimScale = Math.max(0.25, Number(options.rimScale ?? (role === 'boss' ? 1.08 : role === 'evacuee' ? 1.18 : 1.0)));
  const fillScale = Math.max(0.1, Number(options.fillScale ?? 1.0));

  const prevCacheKey = material.customProgramCacheKey;
  const prevOnBeforeCompile = material.onBeforeCompile;
  const defaultCacheKey = Material.prototype.customProgramCacheKey;
  const defaultCompile = Material.prototype.onBeforeCompile;

  material.customProgramCacheKey = function () {
    const base = prevCacheKey && prevCacheKey !== defaultCacheKey ? prevCacheKey.call(this) : '';
    return (base ? base + '/' : '') + `nc-hero-fresnel-${role}-v1`;
  };

  material.onBeforeCompile = function (shader, renderer) {
    if (prevOnBeforeCompile && prevOnBeforeCompile !== defaultCompile) {
      prevOnBeforeCompile.call(this, shader, renderer);
    }
    if (!shader || typeof shader.fragmentShader !== 'string') return;
    if (!shader.fragmentShader.includes('#include <emissivemap_fragment>')) return;
    if (shader.fragmentShader.includes('ncEvaluateHeroRim(')) return;

    if (shader.uniforms) {
      shader.uniforms.uHeroRimColor = HERO_RIM_UNIFORMS.uHeroRimColor;
      shader.uniforms.uHeroRimWarmColor = HERO_RIM_UNIFORMS.uHeroRimWarmColor;
      shader.uniforms.uHeroRimStrength = HERO_RIM_UNIFORMS.uHeroRimStrength;
      shader.uniforms.uHeroRimPower = HERO_RIM_UNIFORMS.uHeroRimPower;
      shader.uniforms.uHeroRimKeyDir = HERO_RIM_UNIFORMS.uHeroRimKeyDir;
      shader.uniforms.uHeroFillLift = HERO_RIM_UNIFORMS.uHeroFillLift;
      shader.uniforms.uGridBlackout = HERO_RIM_UNIFORMS.uGridBlackout;
    }

    shader.fragmentShader =
      `
      uniform vec3 uHeroRimColor;
      uniform vec3 uHeroRimWarmColor;
      uniform float uHeroRimStrength;
      uniform float uHeroRimPower;
      uniform vec3 uHeroRimKeyDir;
      uniform float uHeroFillLift;
      uniform float uGridBlackout;
      vec3 ncEvaluateHeroRim(vec3 surfNormal, vec3 viewVec) {
        vec3 n = normalize(surfNormal);
        vec3 v = normalize(viewVec);
        float ndv = clamp(abs(dot(n, v)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, max(1.1, uHeroRimPower));
        float keyWeight = clamp(0.45 + 0.55 * dot(n, normalize(uHeroRimKeyDir)), 0.25, 1.0);
        vec3 tint = mix(uHeroRimColor, uHeroRimWarmColor, ${warmMix.toFixed(3)});
        float blackoutBoost = 1.0 + clamp(uGridBlackout, 0.0, 1.0) * 0.32;
        float rimGatedFill = uHeroFillLift * ${fillScale.toFixed(3)} * (0.24 + 0.76 * fresnel) * 0.16;
        return tint * (fresnel * uHeroRimStrength * ${rimScale.toFixed(3)} * keyWeight * blackoutBoost + rimGatedFill);
      }
      ` +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += ncEvaluateHeroRim(normal, vViewPosition);
        `
      );
  };

  ud.heroFresnelRim = {
    attached: true,
    role,
    warmMix,
    rimScale,
    fillScale,
  };
  material.needsUpdate = true;
  return true;
}

function applyRimToObjectGroup(root, role = 'hero') {
  if (!root || typeof root.traverse !== 'function') return;
  root.traverse((obj) => {
    if (!obj?.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m?.isMeshStandardMaterial) continue;
      if (/glass|canopy|lens|lamp|strobe|beacon/i.test(m.name || '')) continue;
      if (m.emissive?.getHex?.() > 0 && (m.emissiveIntensity ?? 1) > 0.4) continue;
      attachHeroFresnelRim(m, { role });
    }
  });
}

const MUNICIPAL_WINDOW_KEYS = new Set(['box:window', 'cylinder:window', 'box:neon']);
const TERRAIN_TIER_KEYS = new Set(['box:ground', 'box:edge', 'box:roof', 'box:road']);

function syncWorldMaterialTiers(view, profile, blackout) {
  const group = view?.world?.group;
  if (!group || typeof group.traverse !== 'function') return;
  group.traverse((obj) => {
    if (!obj || (!obj.isMesh && !obj.isInstancedMesh) || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat?.isMeshStandardMaterial) continue;
      const ud = (mat.userData = mat.userData || {});
      if (mat.userData?.facadeSurface?.interiorUniforms) {
        if (!mat.userData.facadeSurface.interiorUniforms.uGridBlackout) {
          mat.userData.facadeSurface.interiorUniforms.uGridBlackout = uGridBlackout;
        }
        continue;
      }
      if (MUNICIPAL_WINDOW_KEYS.has(obj.name)) {
        if (ud.dioramaBaseEmissiveIntensity === undefined) {
          ud.dioramaBaseEmissiveIntensity = Number.isFinite(mat.emissiveIntensity) ? mat.emissiveIntensity : 1;
        }
        mat.emissiveIntensity = ud.dioramaBaseEmissiveIntensity * profile.archWindowEmissive * (1 - blackout * 0.86);
        continue;
      }
      if (TERRAIN_TIER_KEYS.has(obj.name)) {
        if (!ud.dioramaBaseColor && mat.color) {
          ud.dioramaBaseColor = mat.color.clone();
          ud.dioramaBaseRoughness = mat.roughness;
        }
        if (ud.dioramaBaseColor && mat.color) {
          mat.color.copy(ud.dioramaBaseColor).multiplyScalar(profile.terrainAlbedoScale);
        }
        if (Number.isFinite(ud.dioramaBaseRoughness)) {
          mat.roughness = Math.max(ud.dioramaBaseRoughness, profile.terrainRoughnessFloor);
        }
      }
    }
  });
}

export function setGridBlackout(view, level = 0) {
  const clamped = clamp01(level);
  uGridBlackout.value = clamped;
  const activeKind = view?.dioramaLighting?.mapKind ?? view?.mission?.mapKind ?? 'harbor';
  const profile = getTacticalLightingProfile(activeKind);
  const baseStrength = view?.dioramaLighting?.baseRimStrength ?? profile.rimStrength;
  HERO_RIM_UNIFORMS.uHeroRimStrength.value = baseStrength * (1 + clamped * 0.28);

  if (view) {
    view.gridBlackout = clamped;
    view.uGridBlackout = uGridBlackout;
    syncWorldMaterialTiers(view, profile, clamped);
    if (view.dioramaLighting) {
      view.dioramaLighting.uGridBlackout = clamped;
      view.dioramaLighting.blackoutLevel = clamped;
      view.dioramaLighting.tier2ArchitecturalLuma = profile.archWindowEmissive * (1 - clamped * 0.86);
    }
  }
  return clamped;
}

export function applyTacticalDioramaLighting(view, mission = null, options = {}) {
  const mapKind = options.mapKind ?? mission?.mapKind ?? view?.mission?.mapKind ?? 'harbor';
  const profile = getTacticalLightingProfile(mapKind);
  const blackoutLevel = clamp01(
    options.blackoutLevel ?? options.gridBlackout ?? view?.game?.blackoutLevel ?? view?.game?.gridBlackout ?? view?.gridBlackout ?? uGridBlackout.value
  );

  HERO_RIM_UNIFORMS.uHeroRimColor.value.set(profile.rimColor);
  HERO_RIM_UNIFORMS.uHeroRimWarmColor.value.set(profile.rimWarmColor);
  HERO_RIM_UNIFORMS.uHeroRimPower.value = profile.rimPower;
  HERO_RIM_UNIFORMS.uHeroFillLift.value = profile.heroFillLift;
  if (view?.sun?.position && view.sun.position.lengthSq() > 0.0001) {
    HERO_RIM_UNIFORMS.uHeroRimKeyDir.value.copy(view.sun.position).normalize();
  }

  let calibratedRimStrength = profile.rimStrength;
  const evalBase = {
    blackoutLevel,
    exposure: view?.renderer?.toneMappingExposure,
    keyPower: view?.sun?.intensity,
    ambient: view?.hemisphere?.intensity,
    rimStrength: calibratedRimStrength,
  };
  let metrics = evaluateTacticalContrast(mapKind, evalBase);
  for (let pass = 0; pass < 4 && metrics.contrastRatio < MIN_DIORAMA_CONTRAST_RATIO; pass++) {
    calibratedRimStrength *= 1.28;
    metrics = evaluateTacticalContrast(mapKind, { ...evalBase, rimStrength: calibratedRimStrength });
  }

  HERO_RIM_UNIFORMS.uHeroRimStrength.value = calibratedRimStrength * (1 + blackoutLevel * 0.28);
  uGridBlackout.value = blackoutLevel;

  if (options.syncFillLight && view?.fill && view?.sun) {
    const maxSafeFill = Math.max(0.05, view.sun.intensity * 0.09);
    view.fill.color.set(profile.fillTint);
    view.fill.intensity = Math.min(view.fill.intensity || maxSafeFill, maxSafeFill);
  }

  if (view) {
    syncWorldMaterialTiers(view, profile, blackoutLevel);
    if (view.helicopter) applyRimToObjectGroup(view.helicopter, 'hero');
    view.gridBlackout = blackoutLevel;
    view.uGridBlackout = uGridBlackout;
    const state = {
      mapKind,
      tier1TerrainLuma: metrics.tier1TerrainLuma,
      tier2ArchitecturalLuma: metrics.tier2ArchitecturalLuma,
      tier3HeroLuma: metrics.tier3HeroLuma,
      contrastRatio: metrics.contrastRatio,
      baseRimStrength: calibratedRimStrength,
      rimStrength: HERO_RIM_UNIFORMS.uHeroRimStrength.value,
      uGridBlackout: blackoutLevel,
      blackoutLevel,
      heroRimUniforms: HERO_RIM_UNIFORMS,
    };
    view.dioramaLighting = state;
    if (view.scene?.userData) view.scene.userData.dioramaLighting = state;
    return state;
  }

  return {
    mapKind,
    ...metrics,
    baseRimStrength: calibratedRimStrength,
    rimStrength: HERO_RIM_UNIFORMS.uHeroRimStrength.value,
    uGridBlackout: blackoutLevel,
    heroRimUniforms: HERO_RIM_UNIFORMS,
  };
}
