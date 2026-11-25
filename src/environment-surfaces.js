import * as THREE from 'three';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { bindBiomeTilePbr } from './atlas-pbr.js';

const NATURAL_SURFACE_TILES = {
  islands: 'basalt',
  canyon: 'sandstone',
  snow: 'snow',
  citadel: 'stone',
  wildfire: 'sandstone',
  glacier: 'snow',
  volcano: 'basalt'
};

// World-space finishes keep a consistent scale on the game's differently sized
// slabs and roofs. All patterns are static, share the standard light/shadow pass,
// and use the same bounded work at both quality settings.
const finishes = {
  canyon: `
    vec2 p = ncSurface.xy;
    float bed = sin(p.x*.56+p.y*.23+sin(p.y*.45)*1.1)+.45*sin(p.x*1.81+p.y*.7);
    float gravel = fract(sin(dot(floor(p*1.8),vec2(24.53,71.29)))*9714.357);
    float cool = .5+.5*sin(p.x*.093+1.2*sin(p.y*.13));
    float trail = smoothstep(.1,.88,cool);
    surfaceTint = mix(vec3(.80,.81,.78),vec3(1.04,.99,.86),trail)
      * (.88+.07*bed+.13*gravel);
  `,
  harbor: `
    vec2 panel = ncSurface.xy / vec2(8.0, 4.0);
    panel.x += .5 * mod(floor(panel.y), 2.0);
    vec2 cell = abs(fract(panel + .5) - .5);
    vec2 aa = max(fwidth(panel), vec2(.001));
    vec2 joint = 1.0 - smoothstep(vec2(.006), vec2(.015) + aa, cell);
    float salt = .5 + .5 * sin(ncSurface.x*.14 + sin(ncSurface.y*.31)*1.8);
    float laneWear = .5 + .5 * cos(ncSurface.x * .85) * cos(ncSurface.y * .85);
    float damp = smoothstep(.52, .92, salt) * (.55 + .45 * laneWear);
    surfaceTint = vec3(.84,.92,.98) * (1.04 - .28 * max(joint.x,joint.y) + .11*salt - .08*laneWear);
    polished = .14*salt + .36*damp;
  `,
  snow: `
    float wind = ncSurface.x*.48 + ncSurface.y*.21 + 1.5*sin(ncSurface.y*.19);
    float drift = smoothstep(.42,.93,sin(wind)) * (.55+.45*sin(ncSurface.y*.13+ncSurface.x*.08));
    float ice = smoothstep(.30,.84,cos(ncSurface.x*.15 + sin(ncSurface.y*.16)));
    surfaceTint = mix(vec3(.78,.89,.96), vec3(1.07,1.07,1.03), drift);
    polished = ice * (1.0-drift) * .64;
  `,
  rain: `
    vec2 p = ncSurface.xy;
    float fbmA = sin(p.x * 0.31 + sin(p.y * 0.27) * 1.4) * cos(p.y * 0.24 - p.x * 0.19);
    float fbmB = sin(p.x * 0.78 - p.y * 0.64 + sin(p.x * 0.41) * 0.9) * 0.45;
    float pool = smoothstep(-0.08, 0.56, fbmA + fbmB);
    float puddleCore = smoothstep(0.36, 0.82, fbmA + fbmB);
    float puddleRim = smoothstep(0.14, 0.26, pool) * (1.0 - smoothstep(0.30, 0.48, pool));
    surfaceTint = mix(vec3(.88,.93,.95), vec3(.54,.68,.76), pool);
    surfaceTint += vec3(.05,.08,.10) * puddleRim + vec3(.07,.10,.12) * puddleCore;
    polished = mix(0.24, 0.88, pool);
  `,
  volcano: `
    vec2 p = ncSurface.xy;
    vec2 q = p + vec2(1.4*sin(p.y*.18) + .5*sin(p.y*.63), sin(p.x*.27));
    float fold = sin(q.x*.34 + q.y*.41 + .6*sin(q.x*.75));
    float grain = sin(q.x*1.72 - q.y*1.13)*sin(q.y*.81 + q.x*.48);
    float seam = 1.-smoothstep(.04,.21 + fwidth(fold),abs(fold));
    surfaceTint = mix(vec3(.68,.58,.56),vec3(1.08,1.02,.90),.5+.22*fold+.16*grain);
    surfaceTint *= 1.-.18*seam;
  `,
  wildfire: `
    vec2 p = ncSurface.xy;
    float wind = sin(p.x*.27+p.y*.16+.9*sin(p.y*.22));
    float soot = smoothstep(-.15,.84,wind + .54*sin(p.x*.13-p.y*.28));
    vec2 q=p+vec2(sin(p.y*.61)*.46,sin(p.x*.39+p.y*.25)*.65);
    float scar=sin(q.y*.72+q.x*.28)+.6*sin(q.x*.78-q.y*.42);
    float grain=fract(sin(dot(floor(q*3.5),vec2(12.7,45.9)))*4375.3);
    float silt=smoothstep(.62,1.18,scar)*(.45+.23*grain);
    surfaceTint = mix(vec3(1.04,.95,.80),vec3(.46,.45,.48),soot*.86)*(.83+.23*grain);
    surfaceTint = mix(surfaceTint,vec3(.97,.86,.72),silt);
    float darkVein=1.-smoothstep(.008,.08+fwidth(scar),abs(scar+.11*grain));
    surfaceTint *= 1.-.30*darkVein;
    surfaceTint += vec3(.24,.09,.02)*darkVein*soot;
  `
};

export const HEX_TILING_GLSL = `
vec2 orionRot2(vec2 v, float ca, float sa) {
  return vec2(v.x * ca - v.y * sa, v.x * sa + v.y * ca);
}

vec2 orionInvRot2(vec2 v, float ca, float sa) {
  return vec2(v.x * ca + v.y * sa, -v.x * sa + v.y * ca);
}

vec4 orionSampleGrad(sampler2D tex, vec2 uv, vec2 dx, vec2 dy) {
  #if __VERSION__ >= 300
    return textureGrad(tex, uv, dx, dy);
  #else
    return texture2D(tex, uv);
  #endif
}

void orionHexGrid(vec2 uv, out vec2 u1, out vec2 u2, out vec2 u3, out vec2 cs1, out vec2 cs2, out vec2 cs3, out vec3 w) {
  vec2 skew = vec2(uv.x + uv.y * 0.57735027, uv.y * 1.15470054);
  vec2 i = floor(skew);
  vec2 f = fract(skew);
  vec2 i1 = (f.x > f.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec2 v1 = i;
  vec2 v2 = i + i1;
  vec2 v3 = i + vec2(1.0, 1.0);
  vec3 b = (f.x > f.y)
    ? vec3(1.0 - f.x, f.x - f.y, f.y)
    : vec3(1.0 - f.y, f.y - f.x, f.x);
  w = pow(max(b, vec3(0.0001)), vec3(4.0));
  w /= max(dot(w, vec3(1.0)), 0.0001);

  vec3 h1 = fract(sin(vec3(dot(v1, vec2(127.1, 311.7)), dot(v1, vec2(269.5, 183.3)), dot(v1, vec2(419.2, 371.9)))) * 43758.5453);
  vec3 h2 = fract(sin(vec3(dot(v2, vec2(127.1, 311.7)), dot(v2, vec2(269.5, 183.3)), dot(v2, vec2(419.2, 371.9)))) * 43758.5453);
  vec3 h3 = fract(sin(vec3(dot(v3, vec2(127.1, 311.7)), dot(v3, vec2(269.5, 183.3)), dot(v3, vec2(419.2, 371.9)))) * 43758.5453);

  float a1 = h1.z * 6.2831853;
  float a2 = h2.z * 6.2831853;
  float a3 = h3.z * 6.2831853;
  cs1 = vec2(cos(a1), sin(a1));
  cs2 = vec2(cos(a2), sin(a2));
  cs3 = vec2(cos(a3), sin(a3));
  u1 = orionRot2(uv, cs1.x, cs1.y) + h1.xy;
  u2 = orionRot2(uv, cs2.x, cs2.y) + h2.xy;
  u3 = orionRot2(uv, cs3.x, cs3.y) + h3.xy;
}

vec4 orionHexSample(sampler2D tex, vec2 uv) {
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  vec2 u1, u2, u3, cs1, cs2, cs3;
  vec3 w;
  orionHexGrid(uv, u1, u2, u3, cs1, cs2, cs3, w);
  return orionSampleGrad(tex, u1, orionRot2(dx, cs1.x, cs1.y), orionRot2(dy, cs1.x, cs1.y)) * w.x
       + orionSampleGrad(tex, u2, orionRot2(dx, cs2.x, cs2.y), orionRot2(dy, cs2.x, cs2.y)) * w.y
       + orionSampleGrad(tex, u3, orionRot2(dx, cs3.x, cs3.y), orionRot2(dy, cs3.x, cs3.y)) * w.z;
}

vec3 orionHexNormal(sampler2D tex, vec2 uv, vec2 nScale) {
  vec2 dx = dFdx(uv);
  vec2 dy = dFdy(uv);
  vec2 u1, u2, u3, cs1, cs2, cs3;
  vec3 w;
  orionHexGrid(uv, u1, u2, u3, cs1, cs2, cs3, w);
  vec3 n1 = orionSampleGrad(tex, u1, orionRot2(dx, cs1.x, cs1.y), orionRot2(dy, cs1.x, cs1.y)).xyz * 2.0 - 1.0;
  vec3 n2 = orionSampleGrad(tex, u2, orionRot2(dx, cs2.x, cs2.y), orionRot2(dy, cs2.x, cs2.y)).xyz * 2.0 - 1.0;
  vec3 n3 = orionSampleGrad(tex, u3, orionRot2(dx, cs3.x, cs3.y), orionRot2(dy, cs3.x, cs3.y)).xyz * 2.0 - 1.0;
  n1.xy = orionInvRot2(n1.xy, cs1.x, cs1.y);
  n2.xy = orionInvRot2(n2.xy, cs2.x, cs2.y);
  n3.xy = orionInvRot2(n3.xy, cs3.x, cs3.y);
  vec3 n = n1 * w.x + n2 * w.y + n3 * w.z;
  n.xy *= nScale;
  return normalize(n);
}

float orionMacroSplat(vec2 worldXZ) {
  float w1 = sin(worldXZ.x * 0.047 + sin(worldXZ.y * 0.033) * 1.4) * cos(worldXZ.y * 0.041 - worldXZ.x * 0.029);
  float w2 = sin(worldXZ.x * 0.13 + worldXZ.y * 0.11) * cos(worldXZ.y * 0.09 - worldXZ.x * 0.07);
  return clamp((w1 * 0.65 + w2 * 0.35) * 0.5 + 0.5, 0.0, 1.0);
}

vec4 ncTriplanarSample(sampler2D tex, vec3 worldPos, vec3 worldNorm, vec2 topHexUv, float scaleMetres) {
  vec3 absN = abs(normalize(worldNorm));
  float ncCliffBlend = 1.0 - smoothstep(0.42, 0.72, absN.y);
  vec4 topTap = orionHexSample(tex, topHexUv);
  if (ncCliffBlend < 0.01) return topTap;
  vec2 sideWeights = pow(max(absN.xz, vec2(0.001)), vec2(3.0));
  sideWeights /= max(sideWeights.x + sideWeights.y, 0.0001);
  vec2 uvX = vec2(worldPos.z, worldPos.y * 1.35) / scaleMetres;
  vec2 uvZ = vec2(worldPos.x, worldPos.y * 1.35) / scaleMetres + vec2(0.37, 0.19);
  vec4 cliffTap = orionHexSample(tex, uvX) * sideWeights.x + orionHexSample(tex, uvZ) * sideWeights.y;
  return mix(topTap, cliffTap, ncCliffBlend);
}
`;

export function applyEnvironmentSurfaces(world, kind, options = {}) {
  const finishKind = { canal: 'harbor', islands: 'harbor', glacier: 'snow', citadel: 'harbor' }[kind] ?? kind;
  const finish = finishes[finishKind];
  if (!finish) return;
  const detailUniform = { value: options?.quality === 'low' ? 0 : 1 };
  if (world?.group?.userData) {
    world.group.userData.surfaceDetailUniform = detailUniform;
  }
  // One owned albedo shared by the hardstanding and its kerbs. Loading happens
  // only in a browser; offline factory tests retain their established path.
  let concrete = null;
  for (const batch of ['box:ground', 'box:road', 'box:roof', 'box:sidewalk', 'box:edge']) {
    const material = world.group.getObjectByName(batch)?.material;
    if (!material?.isMeshStandardMaterial) continue;
    const name = batch.slice(4);
    const concreteFinish = ['harbor', 'canal', 'rain'].includes(kind) && ['ground', 'sidewalk'].includes(name);
    const horizontal = ['ground', 'road', 'roof', 'sidewalk'].includes(name);
    // A normal/roughness texture describes a material, so its scale must stay
    // in metres when the same unit box is stretched to a 90m quay or 4m roof.
    const metres = name === 'road' ? 1.8 : concreteFinish ? 4 : name === 'roof' ? 5 : name === 'sidewalk' ? 3 : 10;
    if (concreteFinish) {
      material.normalMap?.dispose();
      material.roughnessMap?.dispose();
      const pbr = createSurfacePbrMaps('concrete', 128);
      material.normalMap = pbr.normalMap;
      material.roughnessMap = pbr.roughnessMap;
      material.normalScale.set(.42, .42);
      if (typeof Image !== 'undefined') {
        if (!concrete) {
          concrete = new THREE.TextureLoader().load(new URL('./textures/weathered-concrete.webp', import.meta.url).href);
          concrete.name = 'Owned weathered coastal concrete';
          concrete.colorSpace = THREE.SRGBColorSpace;
          concrete.wrapS = concrete.wrapT = THREE.RepeatWrapping;
          concrete.anisotropy = 8;
        }
        material.map = concrete;
      }
    }
    if (typeof Image !== 'undefined') {
      const batchTile = name === 'road' ? 'asphalt'
        : ['harbor', 'canal', 'rain'].includes(kind) ? 'concrete'
        : (NATURAL_SURFACE_TILES[kind] ?? null);
      if (batchTile) {
        let matDisposed = false;
        const releaseTile = bindBiomeTilePbr(material, batchTile, {
          repeat: 1,
          normalScale: name === 'road' ? .48 : concreteFinish ? .44 : .46,
          applyAlbedo: true,
          isDead: () => matDisposed
        });
        if (releaseTile) {
          material.addEventListener('dispose', () => {
            matDisposed = true;
            releaseTile();
          });
        }
      }
    }
    material.roughness = 1;
    if (name !== 'roof') material.metalness = 0;
    material.userData.authoredPhysicalFinish = true;
    material.userData.uDetailQuality = detailUniform;
    // The world owns these unique materials. Its existing disposal and WebGL
    // recompile paths also own the finish and attached maps; no global GPU cache.
    material.customProgramCacheKey = () => 'nc03-surface-lifelike-v4-' + kind + '-' + name;
    material.onBeforeCompile = shader => {
      const begin = '#include <begin_vertex>';
      const color = '#include <color_fragment>';
      const roughness = '#include <roughnessmap_fragment>';
      if (!shader.vertexShader.includes(begin) || !shader.fragmentShader.includes(color) ||
          !shader.fragmentShader.includes(roughness)) return;
      if (!shader.uniforms) shader.uniforms = {};
      shader.uniforms.uDetailQuality = detailUniform;
      shader.vertexShader = 'varying vec3 ncSurface;\nvarying vec2 ncHexUv;\nvarying vec3 ncWorldPos;\nvarying vec3 ncWorldNorm;\n' + shader.vertexShader.replace(begin, begin + `
        vec4 surfacePosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          surfacePosition = instanceMatrix * surfacePosition;
        #endif
        vec3 ncWorld = (modelMatrix * surfacePosition).xyz;
        vec3 ncWorldNormal = normal;
        #ifdef USE_INSTANCING
          ncWorldNormal = mat3(instanceMatrix) * ncWorldNormal;
        #endif
        ncWorldNormal = normalize(mat3(modelMatrix) * ncWorldNormal);
        vec3 ncAxis = abs(ncWorldNormal);
        vec2 ncPlanarUv = ncAxis.y >= max(ncAxis.x, ncAxis.z) ? ncWorld.xz
          : ncAxis.x > ncAxis.z ? ncWorld.zy : ncWorld.xy;
        ncPlanarUv /= ${metres.toFixed(2)};
        #ifdef USE_NORMALMAP
          vNormalMapUv = ncPlanarUv;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = ncPlanarUv;
        #endif
        #ifdef USE_MAP
          vMapUv = ncPlanarUv;
        #endif
        ncHexUv = ncWorld.xz / ${metres.toFixed(2)};
        ncWorldPos = ncWorld;
        ncWorldNorm = ncWorldNormal;
        ncSurface = vec3(ncWorld.xz, max(ncWorldNormal.y, 0.0));
      `);
      let frag = 'uniform float uDetailQuality;\nvarying vec3 ncSurface;\nvarying vec2 ncHexUv;\nvarying vec3 ncWorldPos;\nvarying vec3 ncWorldNorm;\n' + HEX_TILING_GLSL + '\n' + shader.fragmentShader;
      if (frag.includes('#include <map_fragment>')) {
        frag = frag.replace('#include <map_fragment>', `
          #ifdef USE_MAP
            vec4 ncSampledAlbedo = (uDetailQuality > 0.5)
              ? ncTriplanarSample(map, ncWorldPos, ncWorldNorm, ncHexUv, ${metres.toFixed(2)})
              : texture2D(map, vMapUv);
            #ifdef DECODE_VIDEO_TEXTURE
              ncSampledAlbedo = sRGBTransferEOTF(ncSampledAlbedo);
            #endif
            ${concreteFinish
              ? 'diffuseColor *= ncSampledAlbedo;'
              : `float ncMeanLuma = clamp(mix(dot(ncSampledAlbedo.rgb, vec3(0.299, 0.587, 0.114)), 0.42, 0.58), 0.20, 0.85);
            diffuseColor.rgb *= clamp(ncSampledAlbedo.rgb / ncMeanLuma, vec3(0.62), vec3(1.52));
            diffuseColor.a *= ncSampledAlbedo.a;`}
          #endif
        `);
      }
      frag = frag
        .replace(color, color + `
          vec3 surfaceTint = vec3(1.0);
          float polished = 0.0;
          float ncTidalWet = 0.0;
          ` + (horizontal ? finish : '') + `
          diffuseColor.rgb *= mix(vec3(1.0),surfaceTint,ncSurface.z);
          ${['harbor', 'canal', 'islands', 'rain', 'snow', 'glacier'].includes(kind) ? `
          {
            float ncWaterY = ${kind === 'rain' ? '-0.62' : '-0.75'};
            float ncAboveWater = ncWorldPos.y - ncWaterY;
            float ncWaveJitter = 0.09 * sin(ncWorldPos.x * 0.55 + ncWorldPos.z * 0.42);
            ncTidalWet = smoothstep(-0.35, 0.04, ncAboveWater) * (1.0 - smoothstep(0.45, 1.22 + ncWaveJitter, ncAboveWater));
            diffuseColor.rgb *= mix(1.0, 0.65, ncTidalWet);
          }` : ''}
          if (uDetailQuality > 0.5 && ncSurface.z > 0.25) {
            float ncMacroAlbedo = orionMacroSplat(ncSurface.xy);
            diffuseColor.rgb *= mix(0.91, 1.09, ncMacroAlbedo);
          }
          ${concreteFinish ? `
          // Normalize the neutral texture around its measured mean so adding
          // physical variation does not multiply the existing palette darker.
          #ifdef USE_MAP
            diffuseColor.rgb *= 2.75;
          #endif` : ''}
        `)
        .replace(roughness, `
          float roughnessFactor = roughness;
          #ifdef USE_ROUGHNESSMAP
            vec4 texelRoughness = (uDetailQuality > 0.5 && ncSurface.z > 0.25)
              ? orionHexSample(roughnessMap, ncHexUv)
              : texture2D(roughnessMap, vRoughnessMapUv);
            roughnessFactor *= texelRoughness.g;
          #endif
          if (uDetailQuality > 0.5 && ncSurface.z > 0.25) {
            float ncMacroRough = orionMacroSplat(ncSurface.xy * 1.13 + vec2(9.4, 3.7));
            roughnessFactor += (ncMacroRough - 0.5) * 0.14;
          }
          roughnessFactor = clamp(roughnessFactor, ${name === 'road' || concreteFinish ? '.72' : '.28'}, .98);
          roughnessFactor = mix(roughnessFactor,.20,clamp(polished,0.0,1.0)*ncSurface.z);
          roughnessFactor = mix(roughnessFactor, 0.18, ncTidalWet);
        `);
      if (horizontal && frag.includes('#include <normal_fragment_maps>')) {
        frag = frag.replace('#include <normal_fragment_maps>', `
          #ifdef USE_NORMALMAP_TANGENTSPACE
            if (uDetailQuality > 0.5) {
              vec3 mapN = orionHexNormal(normalMap, ncHexUv, normalScale);
              normal = normalize(tbn * mapN);
            } else {
              vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
              mapN.xy *= normalScale;
              normal = normalize(tbn * mapN);
            }
          #elif defined(USE_NORMALMAP_OBJECTSPACE) || defined(USE_BUMPMAP)
            #include <normal_fragment_maps>
          #endif
        `);
      }
      shader.fragmentShader = frag;
    };
    material.needsUpdate = true;
  }
}
