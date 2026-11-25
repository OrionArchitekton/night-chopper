import * as THREE from 'three';
import { HEX_TILING_GLSL } from './environment-surfaces.js';

const clamp = value => Math.max(0, Math.min(1, value));
const smooth = (a, b, value) => { const t = clamp((value - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, z, seed) => { const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), u = smooth(0, 1, x - ix), v = smooth(0, 1, z - iz);
  return (hash(ix, iz, seed) * (1 - u) + hash(ix + 1, iz, seed) * u) * (1 - v) +
    (hash(ix, iz + 1, seed) * (1 - u) + hash(ix + 1, iz + 1, seed) * u) * v;
}

const PALETTES = {
  islands: { rock: '#45575a', soil: '#727364', plant: '#4b664c' },
  canyon: { rock: '#a77557', soil: '#c19a72' },
  snow: { rock: '#687c83', soil: '#9aadae', snow: '#dae6e8' },
  citadel: { rock: '#929588', soil: '#a39d83', plant: '#6a7b55' },
  wildfire: { rock: '#60584e', soil: '#857b63', plant: '#5b674e', char: '#45413d' },
  glacier: { rock: '#6c8992', soil: '#a4b8bc', snow: '#e3eef0' },
  volcano: { rock: '#58575b', soil: '#777065' }
};

export function sampleTerrainCover({ kind, x, z, normalY, dLand, dPad, seed = 47 }) {
  const slope = clamp(1 - normalY);
  const patch = noise(x * .075, z * .075, seed + 709);
  const shoulder = smooth(.25, 1.4, dPad) * (1 - smooth(2.4, 5.0, dPad));
  const shore = smooth(-2.7, -.3, dLand) * (1 - smooth(.7, 3.2, dLand));
  const sediment = clamp((shoulder * .76 + shore * .42) * (.45 + patch * .55));
  const snow = ['snow', 'glacier'].includes(kind)
    ? smooth(.42, .94, normalY) * (1 - smooth(.15, 2.2, dLand)) *
      clamp(.97 + (patch - .5) * .10 - sediment * .22)
    : 0;
  const plant = ['islands', 'citadel', 'wildfire'].includes(kind)
    ? smooth(.73, .98, normalY) * smooth(.4, 2.1, dPad) *
      (1 - smooth(-2.5, -.2, dLand)) * smooth(.22, .76, patch)
    : 0;
  const rock = clamp(smooth(.10, .58, slope) * .84 + smooth(-.8, 2.4, dLand) * .83);
  return { snow, sediment, plant, rock, patch };
}

// Extra attributes describe material boundaries only. The flight world's
// original position, index and normal arrays are left byte-for-byte intact.
export function applyTerrainTransitions(geometry, kind, masks, seed = 47) {
  const p = geometry.attributes.position, n = geometry.attributes.normal, colors = geometry.attributes.color;
  const palette = PALETTES[kind];
  const c = palette && Object.fromEntries(Object.entries(palette).map(([name, hex]) => [name, new THREE.Color(hex)]));
  const color = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const cover = sampleTerrainCover({ kind, x: p.getX(i), z: p.getZ(i), normalY: n.getY(i),
      dLand: masks[i * 4], dPad: masks[i * 4 + 1], seed });
    masks[i * 4 + 2] = cover.snow;
    masks[i * 4 + 3] = cover.sediment;
    if (!c) continue;
    color.copy(c.soil).lerp(c.rock, cover.rock);
    if (c.plant) color.lerp(c.plant, cover.plant * (kind === 'wildfire' ? .45 : .78));
    if (c.char) color.lerp(c.char, smooth(.44, .78, cover.patch) * .53);
    if (c.snow) color.lerp(c.snow, cover.snow);
    // Large coherent patches describe mineral/soil exposure; fine detail is
    // supplied by the photographed mineral at a separate physical scale.
    color.multiplyScalar(.96 + cover.patch * .08);
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  colors.needsUpdate = true;
  geometry.setAttribute('terrainTransition', new THREE.BufferAttribute(masks, 4));
}

export function attachTerrainTransitionFinish(material, { kind, layout, createImage, mineralSource, quality } = {}) {
  const natural = !!PALETTES[kind];
  const water = !['dry', 'lava'].includes(layout.terrain);
  const waterY = layout.waterY ?? -.75;
  const cloudUniform = { value: 0 };
  const detailUniform = { value: quality === 'low' ? 0 : 1 };
  const state = { kind, mineralTileMetres: 3.6, broadTileMetres: 23, waterY: water ? waterY : null,
    natural, sharedMineral: false, status: natural ? 'fallback' : 'concrete', shaderReady: false, cloudUniform, detailUniform };
  material.userData.terrainTransitions = state;
  material.userData.uCloudTime = cloudUniform;
  material.userData.uDetailQuality = detailUniform;
  material.userData.authoredPhysicalFinish = true;
  const previousHook = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  const cloudStrength = kind === 'rain' ? 0.14 : kind === 'canyon' || kind === 'citadel' ? 0.22 : kind === 'snow' || kind === 'glacier' ? 0.18 : 0.16;
  material.customProgramCacheKey = () => previousKey + '/terrain-transitions-v3-' + kind;
  material.onBeforeCompile = function(shader, renderer) {
    previousHook.call(this, shader, renderer);
    const begin = '#include <begin_vertex>', map = '#include <map_fragment>';
    const color = '#include <color_fragment>', roughness = '#include <roughnessmap_fragment>';
    const normals = '#include <normal_fragment_maps>';
    if (!shader.vertexShader.includes(begin) || ![map, color, roughness, normals].every(h => shader.fragmentShader.includes(h))) {
      if (natural) shader.fragmentShader = shader.fragmentShader.replace(map, '');
      state.shaderReady = false; return;
    }
    if (!shader.uniforms) shader.uniforms = {};
    shader.uniforms.uCloudTime = cloudUniform;
    shader.uniforms.uDetailQuality = detailUniform;
    const varyings = 'varying vec3 vTerrainWorld, vTerrainNormal;\nvarying vec4 vTerrainTransition;\n';
    shader.vertexShader = 'attribute vec4 terrainTransition;\n' + varyings + shader.vertexShader.replace(begin, begin + `
      vTerrainWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vTerrainNormal = normalize(mat3(modelMatrix) * normal);
      vTerrainTransition = terrainTransition;
    `);
    shader.fragmentShader = 'uniform float uCloudTime;\nuniform float uDetailQuality;\n' + varyings + HEX_TILING_GLSL + '\n' + shader.fragmentShader;
    if (natural) shader.fragmentShader = shader.fragmentShader.replace(map, `
      float terrainMineral = .2603;
      float terrainRelief = 0.0;
      #ifdef USE_MAP
        if (uDetailQuality > 0.5) {
          vec3 terrainWeights = pow(abs(normalize(vTerrainNormal)), vec3(4.0));
          terrainWeights /= max(dot(terrainWeights, vec3(1.0)), .0001);
          vec3 terrainP = vTerrainWorld / 3.6;
          vec3 topHex = orionHexSample(map, terrainP.xz).rgb;
          vec3 sideZy = terrainWeights.x > 0.06 ? orionHexSample(map, vec2(terrainP.z, terrainP.y * 1.25)).rgb : vec3(0.26);
          vec3 sideXy = terrainWeights.z > 0.06 ? orionHexSample(map, vec2(terrainP.x, terrainP.y * 1.25) + vec2(.53,.39)).rgb : vec3(0.26);
          vec3 terrainPhoto = sideZy * terrainWeights.x
            + topHex * terrainWeights.y
            + sideXy * terrainWeights.z;
          terrainMineral = dot(terrainPhoto, vec3(.2126,.7152,.0722));
          float terrainBroad = dot(orionHexSample(map, vTerrainWorld.xz / 23.0).rgb,
            vec3(.2126,.7152,.0722));
          float terrainMacro = orionMacroSplat(vTerrainWorld.xz);
          float terrainSnow = clamp(vTerrainTransition.z, 0.0, 1.0);
          float terrainDetail = mix(.74, .07, terrainSnow);
          float terrainContrast = clamp(1.0 + (terrainMineral-.2603)*2.7 + (terrainBroad-.2603)*.55 + (terrainMacro-.5)*.16, .48, 1.65);
          diffuseColor.rgb *= mix(1.0, terrainContrast, terrainDetail);
          terrainRelief = (terrainMineral-.2603) * mix(.075,.006,terrainSnow);
        } else {
          vec3 singleTap = texture2D(map, vTerrainWorld.xz / 3.6 + vec2(.31,.17)).rgb;
          terrainMineral = dot(singleTap, vec3(.2126,.7152,.0722));
          float terrainSnow = clamp(vTerrainTransition.z, 0.0, 1.0);
          float terrainDetail = mix(.65, .06, terrainSnow);
          diffuseColor.rgb *= mix(1.0, clamp(1.0 + (terrainMineral-.2603)*2.2, .55, 1.5), terrainDetail);
        }
      #endif
    `);
    else shader.fragmentShader = shader.fragmentShader.replace(map, `
      #ifdef USE_MAP
        vec4 terrainUrban = (uDetailQuality > 0.5)
          ? orionHexSample(map, vTerrainWorld.xz / 4.0)
          : texture2D(map, vMapUv);
        #ifdef DECODE_VIDEO_TEXTURE
          terrainUrban = sRGBTransferEOTF(terrainUrban);
        #endif
        diffuseColor.rgb *= terrainUrban.rgb;
        diffuseColor.a *= terrainUrban.a;
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader
      .replace(color, color + `
        float terrainSoil = clamp(vTerrainTransition.w, 0.0, 1.0);
        float terrainWet = ${water ? `
          (1.0-smoothstep(${(waterY + .10).toFixed(3)}, ${(waterY + .82).toFixed(3)}, vTerrainWorld.y))
          * smoothstep(-2.1, -.15, vTerrainTransition.x)` : '0.0'};
        // Subtle crevice/slope ambient depth and drifting cloud shadows ground the landscape.
        float terrainSlopeAo = 1.0 - smoothstep(0.18, 0.72, 1.0 - clamp(vTerrainNormal.y, 0.0, 1.0)) * 0.14;
        float terrainSlopeMask = smoothstep(0.16, 0.54, 1.0 - clamp(vTerrainNormal.y, 0.0, 1.0));
        if (uDetailQuality > 0.5) {
          float macroVar = orionMacroSplat(vTerrainWorld.xz);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(mix(0.92, 1.08, macroVar)), 1.0 - terrainSlopeMask * 0.7);
        }
        ${natural ? `float strata = sin(vTerrainWorld.y * 2.8 + (terrainMineral - .26) * 14.0) * 0.5 + 0.5;
        diffuseColor.rgb *= 1.0 + (strata - 0.5) * terrainSlopeMask * 0.14;
        float snowSparkle = pow(max(0.0, sin(vTerrainWorld.x * 18.7 + vTerrainWorld.z * 11.3) * cos(vTerrainWorld.z * 21.1 - vTerrainWorld.x * 9.7)), 14.0);
        diffuseColor.rgb += vec3(0.24, 0.30, 0.36) * snowSparkle * clamp(vTerrainTransition.z, 0.0, 1.0) * (1.0 - terrainSlopeMask);` : ''}
        vec2 cloudUv = vTerrainWorld.xz * 0.017 + vec2(uCloudTime * 0.018, uCloudTime * 0.011);
        float cloudWave = sin(cloudUv.x * 2.1 + sin(cloudUv.y * 1.7 + uCloudTime * 0.04)) * cos(cloudUv.y * 2.4 - cloudUv.x * 0.9);
        float cloudShade = 1.0 - smoothstep(0.12, 0.78, cloudWave * 0.5 + 0.5) * ${cloudStrength.toFixed(3)};
        diffuseColor.rgb *= terrainSlopeAo * cloudShade;
        // Dampness occupies the actual waterline. It cannot spread across an
        // entire inland slab or redefine the road/pickup geometry.
        diffuseColor.rgb *= mix(vec3(1.0), vec3(.54,.62,.65), terrainWet * .78);
        ${natural ? '' : 'diffuseColor.rgb *= mix(vec3(1.0), vec3(.88,.85,.77), terrainSoil * .42);'}
      `)
      .replace(roughness, roughness + `
        if (uDetailQuality > 0.5) {
          roughnessFactor += (orionMacroSplat(vTerrainWorld.xz * 1.19 + vec2(4.1, 7.3)) - 0.5) * 0.12;
        }
        roughnessFactor = mix(clamp(roughnessFactor, .76, .98), .22, terrainWet);
      `);
    if (natural) shader.fragmentShader = shader.fragmentShader.replace(normals, normals + `
      #ifdef USE_MAP
        vec3 terrainDx=dFdx(-vViewPosition), terrainDy=dFdy(-vViewPosition);
        vec3 terrainSx=cross(terrainDy,normal), terrainSy=cross(normal,terrainDx);
        float terrainDet=dot(terrainDx,terrainSx);
        vec3 terrainSlope=(terrainSx*dFdx(terrainRelief)+terrainSy*dFdy(terrainRelief))*sign(terrainDet)/max(abs(terrainDet),.00001);
        float terrainFade=1.0-smoothstep(75.0,210.0,length(vViewPosition));
        normal=normalize(normal-terrainSlope*terrainFade/max(1.0,length(terrainSlope)));
      #endif
    `);
    state.shaderReady = true;
  };

  const textures = [];
  let image = null, texture = null, disposed = false, settle = null;
  const finish = value => { settle?.(value); settle = null; };
  const release = () => {
    if (disposed) return;
    disposed = true;
    if (image) { image.onload = null; image.onerror = null; }
    if (natural && material.map === texture) material.map = null;
    state.status = 'disposed'; finish(false); image = null;
  };
  if (!natural) return { textures, release };
  material.userData.textureReady = new Promise(resolve => { settle = resolve; });
  if (mineralSource?.userData?.textureReady) {
    state.sharedMineral = true; state.status = 'loading';
    Promise.resolve(mineralSource.userData.textureReady).then(ready => {
      if (disposed) return;
      if (!ready || !mineralSource.map) { state.status = 'fallback'; finish(false); return; }
      texture = mineralSource.map; material.map = texture; material.needsUpdate = true;
      state.status = 'ready'; finish(true);
    }, () => { if (!disposed) { state.status = 'fallback'; finish(false); } });
    return { textures, release };
  }
  if (!createImage && typeof Image === 'undefined') { finish(false); return { textures, release }; }
  try {
    texture = new THREE.Texture(); textures.push(texture);
    texture.name = 'Terrain mineral luminance / 3.6 metre physical scale';
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = true; texture.anisotropy = 4;
    image = createImage ? createImage() : new Image(); state.status = 'loading';
    image.onload = () => {
      if (disposed || state.status !== 'loading') return;
      texture.image = image; texture.needsUpdate = true; material.map = texture;
      material.needsUpdate = true; state.status = 'ready'; finish(true);
    };
    image.onerror = () => { if (!disposed) { state.status = 'fallback'; finish(false); } };
    image.src = new URL('./textures/copper-basin-rock.webp', import.meta.url).href;
  } catch { state.status = 'fallback'; finish(false); }
  return { textures, release };
}
