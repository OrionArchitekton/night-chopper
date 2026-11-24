import { attachHeroFresnelRim } from './tactical-diorama-lighting.js';

// The GP01 paint was partly metallic, making yellow rescue paint read as gold.
// Keep the authored livery and geometry. Paint is a dielectric coating; bare
// hardware retains its metal response. Local-metre variation needs no invented
// UV layout and remains attached to the model through flight and rotor motion.
export function finishAirframePaint(material) {
  if (!material?.isMeshStandardMaterial || material.userData.previewSurfaceKind === 5 ||
      /glass/i.test(material.name) || material.metalness >= .55 ||
      material.emissive?.getHex() > 0) return false;
  const dark = material.color.r + material.color.g + material.color.b < .12;
  material.metalness = .02;
  material.roughness = dark ? .59 : .48;
  material.userData.airframeFinish = 'paint';
  material.customProgramCacheKey = () => 'night-chopper-airframe-paint-v1';
  material.onBeforeCompile = shader => {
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
        roughnessFactor=clamp(roughnessFactor+(ncPaintWear-.5)*.07+(ncPaintGrain-.5)*.025,.42,.68);
      `);
  };
  attachHeroFresnelRim(material, { role: 'hero', warmMix: 0.14, rimScale: 1.0 });
  material.needsUpdate = true;
  return true;
}
