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
    float flow = sin(p.x*.39 + p.y*.12 + 1.4*sin(p.y*.13));
    float pool = smoothstep(.22,.70, flow + .5*sin(p.x*.25-p.y*.23));
    surfaceTint = mix(vec3(.89,.94,.96), vec3(.58,.72,.80), pool);
    vec2 slab = abs(fract(p/vec2(6.5,9.5)+.5)-.5);
    float joint=1.-smoothstep(.005,.023+fwidth(slab.x),min(slab.x,slab.y));
    float streak=sin(p.x*2.3+p.y*.7+sin(p.y*.23))*.5+.5;
    float puddleRim = smoothstep(.20, .28, pool) * (1.0 - smoothstep(.32, .45, pool));
    surfaceTint *= 1.-.26*joint;
    surfaceTint += vec3(.12,.15,.16)*smoothstep(.5,.93,pool)*streak + vec3(.06,.10,.12)*puddleRim;
    polished = .28 + .70*pool;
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

export function applyEnvironmentSurfaces(world, kind) {
  const finishKind = { canal: 'harbor', islands: 'harbor', glacier: 'snow', citadel: 'harbor' }[kind] ?? kind;
  const finish = finishes[finishKind];
  if (!finish) return;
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
          applyAlbedo: false,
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
    // The world owns these unique materials. Its existing disposal and WebGL
    // recompile paths also own the finish and attached maps; no global GPU cache.
    material.customProgramCacheKey = () => 'nc03-surface-lifelike-v2-' + kind + '-' + name;
    material.onBeforeCompile = shader => {
      const begin = '#include <begin_vertex>';
      const color = '#include <color_fragment>';
      const roughness = '#include <roughnessmap_fragment>';
      if (!shader.vertexShader.includes(begin) || !shader.fragmentShader.includes(color) ||
          !shader.fragmentShader.includes(roughness)) return;
      shader.vertexShader = 'varying vec3 ncSurface;\n' + shader.vertexShader.replace(begin, begin + `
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
        ncSurface = vec3(ncWorld.xz, max(ncWorldNormal.y, 0.0));
      `);
      shader.fragmentShader = 'varying vec3 ncSurface;\n' + shader.fragmentShader
        .replace(color, color + `
          vec3 surfaceTint = vec3(1.0);
          float polished = 0.0;
          ` + (horizontal ? finish : '') + `
          diffuseColor.rgb *= mix(vec3(1.0),surfaceTint,ncSurface.z);
          ${concreteFinish ? `
          // Normalize the neutral texture around its measured mean so adding
          // physical variation does not multiply the existing palette darker.
          #ifdef USE_MAP
            diffuseColor.rgb *= 2.75;
          #endif` : ''}
        `)
        .replace(roughness, roughness + `
          roughnessFactor = clamp(roughnessFactor, ${name === 'road' || concreteFinish ? '.72' : '.28'}, .98);
          roughnessFactor = mix(roughnessFactor,.20,clamp(polished,0.0,1.0)*ncSurface.z);
        `);
    };
    material.needsUpdate = true;
  }
}
