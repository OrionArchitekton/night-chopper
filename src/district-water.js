import * as THREE from 'three';

const WATER_BIOME_STYLES = {
  harbor: { shallowTint: '#1f838e', surfStrength: 0.56 },
  canal: { shallowTint: '#1c7782', surfStrength: 0.46 },
  islands: { shallowTint: '#2597a1', surfStrength: 0.68 },
  snow: { shallowTint: '#3b8498', surfStrength: 0.44 },
  citadel: { shallowTint: '#2b7a7c', surfStrength: 0.50 },
  rain: { shallowTint: '#226b74', surfStrength: 0.54 },
  glacier: { shallowTint: '#48a4b8', surfStrength: 0.48 }
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

// Rain adds local capillary normals to the same lit/reflected water shader used
// by the other waterfronts. It must not replace that shader with unlit color.
export function finishBasinWater(material) {
  if (!material?.uniforms) return;
  material.uniforms.uRainMotion = { value: 1 };
  const prevCompile = material.userData?.districtWaterEnhanced ? material.onBeforeCompile : null;
  const prevKey = material.userData?.districtWaterEnhanced ? material.customProgramCacheKey : null;
  material.customProgramCacheKey = () => (prevKey ? prevKey() + '|' : '') + 'basin-physical-rain-water-v3';
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer);
    shader.fragmentShader = `
      uniform float uRainMotion;
      float basinRainHash(vec2 p) {
        vec3 h=fract(vec3(p.xyx)*.1031);
        h+=dot(h,h.yzx+19.19);
        return fract((h.x+h.y)*h.z);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('float t=uTime;', 'float t=uTime*uRainMotion;');
    shader.fragmentShader = shader.fragmentShader.replace('vec3 V=normalize(cameraPosition-vWorldPos);', `
      // Each cell has an independent impact time and location. Mip-scale
      // antialiasing prevents distant ripples turning into sparkling dots.
      // Cells are 48cm wide: a mature ring is about 32cm across, rather
      // than the metre-scale circles that made the basin read as a toy.
      vec2 rainP=vWorldPos.xz*2.1, rainCell=floor(rainP);
      float seed=basinRainHash(rainCell);
      vec2 center=vec2(.5)+.22*vec2(seed-.5,basinRainHash(rainCell.yx+9.)-.5);
      vec2 rainDelta=fract(rainP)-center;
      float radius=length(rainDelta*vec2(.91,1.13));
      float age=fract(t*(.58+.23*seed)+seed);
      float band=radius-(.035+.30*age);
      float aa=max(.012,fwidth(radius));
      float envelope=(1.-age)*smoothstep(0.,.14,age);
      float rainRing=(1.-smoothstep(aa,aa*2.+.012,abs(band)))*envelope;
      float rainSlope=sin(band*72.)*exp(-abs(band)*28.)*envelope;
      vec2 rainDir=rainDelta/max(length(rainDelta),.03);
      n=normalize(n+vec3(rainDir.x,0.,rainDir.y)*rainSlope*.10);
      vec3 V=normalize(cameraPosition-vWorldPos);
    `);
    const specLine = shader.fragmentShader.includes('col+=uSunColor*spec*cloudFactor;')
      ? 'col+=uSunColor*spec*cloudFactor;'
      : 'col+=uSunColor*spec;';
    shader.fragmentShader = shader.fragmentShader.replace(specLine, `
      ${specLine}
      col+=uHorizonColor*rainRing*.045;
    `);
  };
}

/**
 * Enhances the shared water shader with shallow-water depth absorption tint
 * and animated shoreline surf foam crests without perturbing reflection layout.
 */
export function enhanceDistrictWater(material, kind = 'harbor', options = {}) {
  if (!material?.uniforms || material.userData?.districtWaterEnhanced) return material;
  const style = WATER_BIOME_STYLES[kind] ?? WATER_BIOME_STYLES.harbor;
  const uniforms = {
    uWaterTime: { value: 0 },
    uWaterDetail: { value: options?.quality === 'low' ? 0 : 1 },
    uShallowTint: { value: new THREE.Color(style.shallowTint) },
    uSurfStrength: { value: style.surfStrength }
  };
  Object.assign(material.uniforms, uniforms);
  material.userData.districtWaterUniforms = uniforms;
  material.userData.districtWaterEnhanced = true;

  const prevKey = material.customProgramCacheKey?.bind(material);
  const prevCompile = material.onBeforeCompile?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() + '|' : ''}district-water-surf-v1-${kind}`;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer);
    if (!shader?.fragmentShader?.includes('float shoreEdge=')) return;
    if (!shader.uniforms) shader.uniforms = {};
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = `
      uniform float uWaterTime;
      uniform float uWaterDetail;
      uniform vec3 uShallowTint;
      uniform float uSurfStrength;
    ` + shader.fragmentShader
      .replace(
        'vec3 col=mix(base,skyRef,',
        `if (uWaterDetail > 0.5) {
          float shoreTintMask = 1.0 - smoothstep(0.025, 0.34, shore);
          base = mix(base, uShallowTint, clamp(combinedShallow * 0.42 + shoreTintMask * 0.28, 0.0, 0.68));
        }
        vec3 col=mix(base,skyRef,`
      )
      .replace(
        'float shoreEdge=1.-smoothstep(.008,.085,shore);',
        `float shoreEdge=1.-smoothstep(.008,.085,shore);
        if (uWaterDetail > 0.5) {
          float surfWave = pow(max(0.0, sin(shore * 29.0 - uWaterTime * 3.1 + sin(p.x * 0.21 - p.y * 0.17) * 1.4)), 3.0);
          float surfHighlight = (1.0 - smoothstep(0.014, 0.29, shore)) * surfWave * (0.45 + 0.55 * foamNoise) * uSurfStrength;
          col = mix(col, vec3(0.92, 0.98, 1.0), clamp(surfHighlight, 0.0, 0.72));
        }`
      );
  };
  return material;
}

function createWakeTexture(size = 64) {
  const bytes = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size; // 0 = trailing stern, 1 = bow apex
    for (let px = 0; px < size; px++) {
      const u = ((px + 0.5) / size) * 2 - 1;
      const distFromBow = clamp(1 - v, 0, 1);
      const halfAngle = 0.14 + distFromBow * 0.68;
      const armDist = Math.abs(Math.abs(u) - halfAngle);
      const kelvinArm = Math.exp(-Math.pow(armDist / 0.12, 2)) * (1 - distFromBow * 0.65);
      const centerWash = Math.exp(-Math.pow(u / (0.14 + distFromBow * 0.22), 2)) * 0.52 * (1 - distFromBow * 0.45);
      const bowCrest = Math.exp(-Math.pow((v - 0.86) / 0.12, 2)) * Math.exp(-Math.pow(u / 0.28, 2));
      const rib = 0.74 + 0.26 * Math.sin(v * 34 + Math.abs(u) * 12);
      const edgeFade = smooth01(0.0, 0.14, v) * smooth01(1.0, 0.92, v) * (1 - smooth01(0.65, 1.0, Math.abs(u)));
      const alpha = clamp((kelvinArm * 0.85 + centerWash * 0.55 + bowCrest * 0.9) * rib * edgeFade, 0, 1);
      const idx = (py * size + px) * 4;
      bytes[idx] = 232;
      bytes[idx + 1] = 246;
      bytes[idx + 2] = 252;
      bytes[idx + 3] = Math.round(alpha * 255);
    }
  }
  const tex = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
  tex.name = 'vessel-wake-foam';
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function smooth01(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Builds batched trailing vessel V-wake quads tagged with `userData.wake` so
 * land-support accounting excludes water wake planes cleanly.
 */
export function createVesselWakeQuads(vessels = [], options = {}) {
  const group = new THREE.Group();
  group.name = 'district-water-vessel-wakes';
  group.userData.wake = true;
  if (options?.tier) group.userData.tier = options.tier;

  const wakeGeo = new THREE.PlaneGeometry(1, 1);
  wakeGeo.rotateX(-Math.PI / 2);
  const wakeTex = createWakeTexture(64);
  const wakeTime = { value: 0 };
  const baseOpacity = options?.opacity ?? 0.42;

  const wakeMat = new THREE.MeshBasicMaterial({
    color: '#e8f7fc',
    map: wakeTex,
    transparent: true,
    opacity: baseOpacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  wakeMat.name = 'vessel-wake-mat';
  wakeMat.userData.uWakeTime = wakeTime;
  wakeMat.customProgramCacheKey = () => 'district-vessel-wake-v1';
  wakeMat.onBeforeCompile = (shader) => {
    if (!shader?.fragmentShader?.includes('#include <map_fragment>')) return;
    if (!shader.uniforms) shader.uniforms = {};
    shader.uniforms.uWakeTime = wakeTime;
    shader.fragmentShader = 'uniform float uWakeTime;\n' + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        vec2 wakeUv = vMapUv;
        wakeUv.y = fract(wakeUv.y - uWakeTime * 0.36);
        vec4 sampledWake = texture2D(map, wakeUv);
        diffuseColor.rgb *= sampledWake.rgb;
        diffuseColor.a *= sampledWake.a * (0.78 + 0.22 * sin(uWakeTime * 2.2 + vMapUv.y * 9.0));
      #endif`
    );
  };

  const entries = [];
  const baseY = options?.waterY ?? -0.71;
  for (let i = 0; i < (vessels?.length ?? 0); i++) {
    const v = vessels[i];
    if (!v) continue;
    const obj = v.ship ?? v.group ?? (v.isObject3D ? v : null);
    const x = obj ? obj.position.x : v.x;
    const z = obj ? obj.position.z : v.z;
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    const width = Math.max(4.5, (v.bw ?? v.beam ?? 3.4) * 2.35);
    const length = Math.max(12, (v.bl ?? v.length ?? 11) * 1.9);
    const ry = obj ? obj.rotation.y : (v.ry ?? 0);
    entries.push({ obj, x, z, ry, width, length, phase: v.phase ?? i * 0.9 });
  }

  let wakeMesh = null;
  const dummy = new THREE.Object3D();
  function syncInstances(time = 0) {
    if (!wakeMesh) return;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const cx = e.obj ? e.obj.position.x : e.x;
      const cz = e.obj ? e.obj.position.z : e.z;
      const ry = e.obj ? e.obj.rotation.y : e.ry;
      const pulse = 1 + Math.sin(time * 1.8 + e.phase) * 0.04;
      dummy.position.set(
        cx - Math.sin(ry) * (e.length * 0.24),
        baseY,
        cz - Math.cos(ry) * (e.length * 0.24)
      );
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(e.width * pulse, 1, e.length);
      dummy.updateMatrix();
      wakeMesh.setMatrixAt(i, dummy.matrix);
    }
    wakeMesh.instanceMatrix.needsUpdate = true;
  }

  if (entries.length > 0) {
    wakeMesh = new THREE.InstancedMesh(wakeGeo, wakeMat, entries.length);
    wakeMesh.name = 'vessel-wake-quads';
    wakeMesh.userData.wake = true;
    wakeMesh.castShadow = false;
    wakeMesh.receiveShadow = false;
    wakeMesh.renderOrder = 2;
    syncInstances(0);
    wakeMesh.computeBoundingSphere();
    group.add(wakeMesh);
  }

  let disposed = false;
  function update(time = 0, opts = {}) {
    if (disposed) return;
    const quality = opts?.quality ?? 'high';
    const reduceMotion = !!opts?.reduceMotion;
    group.visible = quality !== 'low' && entries.length > 0;
    if (!group.visible) return;
    if (reduceMotion) return;
    const t = Number.isFinite(time) ? time : 0;
    wakeTime.value = t;
    wakeMat.opacity = baseOpacity * (0.86 + 0.14 * Math.sin(t * 1.4));
    syncInstances(t);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    wakeMesh?.dispose();
    wakeGeo.dispose();
    wakeTex.dispose();
    wakeMat.dispose();
    group.clear();
    group.removeFromParent();
  }

  group.userData.update = update;
  group.userData.dispose = dispose;

  return {
    group,
    mesh: wakeMesh,
    stats: {
      wakeCount: entries.length,
      drawCalls: wakeMesh ? 1 : 0
    },
    update,
    dispose
  };
}

/**
 * Updates shader water uniforms and/or animated vessel wake quads consistently.
 */
export function updateWater(target, time = 0, options = {}) {
  if (!target) return;
  const t = Number.isFinite(time) ? time : 0;
  const detail = options?.quality === 'low' ? 0 : 1;
  if (typeof target.update === 'function') {
    target.update(t, options);
    return;
  }
  const u = target.uniforms;
  if (u) {
    if (u.uWaterTime) u.uWaterTime.value = options?.reduceMotion ? 0 : t;
    if (u.uWaterDetail) u.uWaterDetail.value = detail;
    if (u.uTime && options?.syncTime) u.uTime.value = options?.reduceMotion ? 0 : t;
  }
}
