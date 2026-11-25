import { Material } from 'three';
import { attachHeroFresnelRim } from './tactical-diorama-lighting.js';

export function classifyAirframeMaterialSlot(material) {
  if (!material?.isMeshStandardMaterial) return 'other';
  const name = String(material.name || '');
  if (material.userData?.previewSurfaceKind === 5 || /glass/i.test(name)) {
    return 'glass';
  }
  if (/\bmfd\b/i.test(name) && !/bezel/i.test(name)) {
    return 'avionics';
  }
  if (/(flight suit|visor)/i.test(name)) {
    return 'crew';
  }
  if (material.emissive?.getHex() > 0) {
    return 'emissive';
  }
  if ((material.metalness ?? 0) >= 0.55 || /(huballoy|seat_alloy|exhaust|titanium|skid)/i.test(name)) {
    return 'metal';
  }
  if (/(bezel|seat_frame|pilot_|harness|helmet)/i.test(name)) {
    return 'cockpitHardware';
  }
  return 'paint';
}

export function finishAirframeHardware(material) {
  const slot = classifyAirframeMaterialSlot(material);
  if (slot === 'metal') {
    material.metalness = Math.max(0.85, material.metalness ?? 0.85);
    material.roughness = Math.min(0.34, Math.max(0.24, material.roughness ?? 0.30));
    material.userData = material.userData || {};
    material.userData.airframeFinish = 'metal';
    attachHeroFresnelRim(material, { role: 'hero', warmMix: 0.22, rimScale: 0.92 });
    material.needsUpdate = true;
    return true;
  }
  if (slot === 'cockpitHardware') {
    material.metalness = Math.min(0.18, material.metalness ?? 0.16);
    material.roughness = Math.max(0.62, material.roughness ?? 0.62);
    material.userData = material.userData || {};
    material.userData.airframeFinish = 'cockpitHardware';
    material.needsUpdate = true;
    return true;
  }
  return false;
}

// The GP01 paint was partly metallic, making yellow rescue paint read as gold.
// Keep the authored livery and geometry. Paint is a dielectric coating; bare
// hardware retains its metal response, and physical hulls get aviation clearcoat.
export function finishAirframePaint(material) {
  if (classifyAirframeMaterialSlot(material) !== 'paint') return false;
  const dark = material.color.r + material.color.g + material.color.b < 0.12;
  material.metalness = 0.02;
  material.roughness = dark ? 0.59 : 0.48;
  if (material.isMeshPhysicalMaterial) {
    material.clearcoat = 0.78;
    material.clearcoatRoughness = 0.14;
  }
  material.userData = material.userData || {};
  if (material.userData.airframeFinish === 'paint') {
    material.needsUpdate = true;
    return true;
  }
  material.userData.airframeFinish = 'paint';

  const prevCacheKey = material.customProgramCacheKey;
  const prevOnBeforeCompile = material.onBeforeCompile;
  const defaultCacheKey = Material.prototype.customProgramCacheKey;
  const defaultCompile = Material.prototype.onBeforeCompile;

  material.customProgramCacheKey = function () {
    const base = prevCacheKey && prevCacheKey !== defaultCacheKey ? prevCacheKey.call(this) : '';
    return (base ? `${base}/` : '') + 'night-chopper-airframe-paint-v2';
  };

  material.onBeforeCompile = function (shader, renderer) {
    if (prevOnBeforeCompile && prevOnBeforeCompile !== defaultCompile) {
      prevOnBeforeCompile.call(this, shader, renderer);
    }
    if (shader.vertexShader.includes('varying vec3 ncPaintPosition;')) return;
    shader.vertexShader = 'varying vec3 ncPaintPosition;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nncPaintPosition = position;');
    shader.fragmentShader = `
      varying vec3 ncPaintPosition;
      float ncPaintHash(vec3 p) {
        p=fract(p*.1031); p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float ncPaintNoise(vec3 p) {
        vec3 cell=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(mix(ncPaintHash(cell),ncPaintHash(cell+vec3(1,0,0)),f.x),
                       mix(ncPaintHash(cell+vec3(0,1,0)),ncPaintHash(cell+vec3(1,1,0)),f.x),f.y),
                   mix(mix(ncPaintHash(cell+vec3(0,0,1)),ncPaintHash(cell+vec3(1,0,1)),f.x),
                       mix(ncPaintHash(cell+vec3(0,1,1)),ncPaintHash(cell+vec3(1,1,1)),f.x),f.y),f.z);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        float ncPaintWear=ncPaintNoise(ncPaintPosition*3.2);
        diffuseColor.rgb *= .96 + .08*ncPaintWear;
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        float ncPaintGrain=ncPaintNoise(ncPaintPosition*22.);
        roughnessFactor=clamp(roughnessFactor+(ncPaintWear-.5)*.07+(ncPaintGrain-.5)*.025,.34,.68);
      `);
  };

  attachHeroFresnelRim(material, { role: 'hero', warmMix: 0.14, rimScale: 1.0 });
  material.needsUpdate = true;
  return true;
}
