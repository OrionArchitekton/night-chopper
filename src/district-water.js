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

const CAPILLARY_FBM_GLSL = `
  float ncCapHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float ncCapNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(ncCapHash(i), ncCapHash(i + vec2(1.0, 0.0)), u.x),
      mix(ncCapHash(i + vec2(0.0, 1.0)), ncCapHash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float ncCapillaryFbm(vec2 p, float phase) {
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    float w = ncCapNoise(p * 0.65 + vec2(phase * 0.42, -phase * 0.31)) - 0.5;
    vec2 q = p + vec2(w, -w * 0.78) * 0.85;
    float o1 = ncCapNoise(q + vec2(phase * 0.85, -phase * 0.55));
    float o2 = ncCapNoise(rot * q * 2.17 - vec2(phase * 1.35, phase * 0.92));
    return (o1 * 0.64 + o2 * 0.36) * 2.0 - 1.0;
  }
`;

// Rain adds local capillary normals to the same lit/reflected water shader used
// by the other waterfronts. It must not replace that shader with unlit color.
export function finishBasinWater(material) {
  if (!material?.uniforms) return;
  material.uniforms.uRainMotion = { value: 1 };
  const prevCompile = material.userData?.districtWaterEnhanced ? material.onBeforeCompile : null;
  const prevKey = material.userData?.districtWaterEnhanced ? material.customProgramCacheKey : null;
  material.customProgramCacheKey = () => (prevKey ? prevKey() + '|' : '') + 'basin-physical-rain-water-v4';
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer);
    const needCapillaryHelper = !shader.fragmentShader.includes('ncCapillaryFbm(');
    shader.fragmentShader = `
      uniform float uRainMotion;
      ${needCapillaryHelper ? CAPILLARY_FBM_GLSL : ''}
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('float t=uTime;', 'float t=uTime*uRainMotion;');
    shader.fragmentShader = shader.fragmentShader.replace('vec3 V=normalize(cameraPosition-vWorldPos);', `
      // Continuous dual-octave domain-warped FBM storm capillary ripples with
      // distance mip attenuation (replaces tiled circular ring grid).
      float rainDistFade = 1.0 - smoothstep(42.0, 145.0, length(cameraPosition.xz - vWorldPos.xz));
      float rainCrest = 0.0;
      if (rainDistFade > 0.005) {
        vec2 rainUv = vWorldPos.xz * 1.35;
        float rainF0 = ncCapillaryFbm(rainUv, t * 1.15);
        float rainFx = ncCapillaryFbm(rainUv + vec2(0.18, 0.0), t * 1.15) - rainF0;
        float rainFz = ncCapillaryFbm(rainUv + vec2(0.0, 0.18), t * 1.15) - rainF0;
        vec2 rainSlope = vec2(rainFx, rainFz) * rainDistFade;
        rainCrest = smoothstep(0.32, 0.86, rainF0) * rainDistFade;
        n = normalize(n + vec3(-rainSlope.x, 0.0, -rainSlope.y) * 0.24);
      }
      vec3 V=normalize(cameraPosition-vWorldPos);
    `);
    const specLine = shader.fragmentShader.includes('col+=uSunColor*spec*cloudFactor;')
      ? 'col+=uSunColor*spec*cloudFactor;'
      : 'col+=uSunColor*spec;';
    shader.fragmentShader = shader.fragmentShader.replace(specLine, `
      ${specLine}
      col+=uHorizonColor*rainCrest*.038;
    `);
  };
}

function rebuildRadiallyDensifiedWaterGeometryInPlace(geometry, extent = 1000, segs = 192) {
  if (!geometry?.isBufferGeometry) return 10.42;
  const cols = segs + 1;
  const vertCount = cols * cols;
  const half = extent * 0.5;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);

  // Radial-concentrated signed mapping: concentrates ~1.65m cell pitch inside
  // the playable [-145..145]m shore arena while smoothly reaching +-500m rim.
  const warpCoord = (uNorm) => {
    const s = uNorm * 2 - 1;
    const a = Math.abs(s);
    const mapped = 0.31 * a + 0.69 * Math.pow(a, 2.65);
    return Math.sign(s) * mapped * half;
  };

  for (let iy = 0; iy < cols; iy++) {
    const v = iy / segs;
    const py = -warpCoord(v);
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segs;
      const px = warpCoord(u);
      const idx = iy * cols + ix;
      positions[idx * 3] = px;
      positions[idx * 3 + 1] = py;
      positions[idx * 3 + 2] = 0;
      normals[idx * 3] = 0;
      normals[idx * 3 + 1] = 0;
      normals[idx * 3 + 2] = 1;
      uvs[idx * 2] = (px + half) / extent;
      uvs[idx * 2 + 1] = (py + half) / extent;
    }
  }

  const triCount = segs * segs * 2;
  const indices = vertCount > 65535 ? new Uint32Array(triCount * 3) : new Uint16Array(triCount * 3);
  let ptr = 0;
  for (let iy = 0; iy < segs; iy++) {
    for (let ix = 0; ix < segs; ix++) {
      const a = iy * cols + ix;
      const b = iy * cols + ix + 1;
      const c = (iy + 1) * cols + ix;
      const d = (iy + 1) * cols + ix + 1;
      indices[ptr++] = a;
      indices[ptr++] = c;
      indices[ptr++] = b;
      indices[ptr++] = c;
      indices[ptr++] = d;
      indices[ptr++] = b;
    }
  }

  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const centerIdx = Math.floor(segs * 0.5);
  const x0 = warpCoord(centerIdx / segs);
  const x1 = warpCoord((centerIdx + 1) / segs);
  return Math.abs(x1 - x0);
}

/**
 * Enforces >= 0.55m vertical seabed/flood clearance beneath open-water wave troughs
 * and upgrades near-shore water tessellation in-place without changing obstacle colliders.
 */
export function stabilizeWorldWaterClearance(world, mission, options = {}) {
  const water = world?.group?.getObjectByName?.('Animated open water');
  const waterY = Number.isFinite(water?.position?.y) ? water.position.y : -0.75;
  const maxWaveTrough = 0.49;
  const troughY = waterY - maxWaveTrough;
  const minClearanceTarget = 0.72;
  const safeSubmergedTop = troughY - minClearanceTarget;

  let adjustedInstances = 0;
  let minObservedClearance = 1.25;
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();

  if (water?.visible && world?.group) {
    for (const batchName of ['box:flood', 'box:sand', 'box:ground', 'box:rock']) {
      const mesh = world.group.getObjectByName(batchName);
      if (!mesh?.isInstancedMesh) continue;
      let dirty = false;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m4);
        m4.decompose(pos, quat, scl);
        const topY = pos.y + Math.abs(scl.y) * 0.5;
        // Only lower submerged floor slabs whose top already sits below mean waterY
        if (batchName === 'box:flood' || topY <= waterY - 0.005) {
          if (topY > safeSubmergedTop) {
            const newTopY = safeSubmergedTop;
            pos.y = newTopY - Math.abs(scl.y) * 0.5;
            m4.compose(pos, quat, scl);
            mesh.setMatrixAt(i, m4);
            dirty = true;
            adjustedInstances++;
          }
          const finalTop = pos.y + Math.abs(scl.y) * 0.5;
          minObservedClearance = Math.min(minObservedClearance, troughY - finalTop);
        }
      }
      if (dirty) {
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    }
  }

  let nearFieldCellPitch = 10.42;
  const quality = options?.quality ?? 'high';
  if (water?.visible && water.geometry && !options?.compatibility && !options?.softwareGl && quality !== 'low') {
    if (!water.geometry.userData?.radiallyDensified) {
      const segs = quality === 'high' ? 192 : 128;
      nearFieldCellPitch = rebuildRadiallyDensifiedWaterGeometryInPlace(water.geometry, 1000, segs);
      water.geometry.userData.radiallyDensified = true;
      water.geometry.userData.nearFieldCellPitch = nearFieldCellPitch;
    } else {
      nearFieldCellPitch = water.geometry.userData.nearFieldCellPitch ?? 1.65;
    }
  }

  return {
    waterY,
    troughY,
    adjustedInstances,
    minFloodClearanceBelowTrough: Number(minObservedClearance.toFixed(3)),
    nearFieldCellPitch: Number(nearFieldCellPitch.toFixed(3))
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
  material.customProgramCacheKey = () => `${prevKey ? prevKey() + '|' : ''}district-water-surf-v2-${kind}`;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer);
    if (!shader?.fragmentShader?.includes('float shoreEdge=')) return;
    if (!shader.uniforms) shader.uniforms = {};
    Object.assign(shader.uniforms, uniforms);
    const needCapHelper = !shader.fragmentShader.includes('ncCapillaryFbm(');
    shader.fragmentShader = `
      uniform float uWaterTime;
      uniform float uWaterDetail;
      uniform vec3 uShallowTint;
      uniform float uSurfStrength;
      ${needCapHelper ? CAPILLARY_FBM_GLSL : ''}
    ` + shader.fragmentShader
      .replace(
        `            vec2 rCell=fract(vWorldPos.xz*0.72)-0.5;
            vec2 rId=floor(vWorldPos.xz*0.72);
            float rPhase=fract(t*1.85+fract(sin(dot(rId,vec2(12.9898,78.233)))*43758.5453));
            float rRing=sin((length(rCell)-rPhase*0.45)*28.0)*exp(-pow((length(rCell)-rPhase*0.45)*14.0,2.0))*(1.0-rPhase);
            rainSplash=rRing*nearFade*smoothstep(0.15,0.85,uWet);
            vec2 rDir=normalize(rCell+vec2(1e-4));
            n=normalize(n+vec3(rDir.x*rainSplash*0.22,0.,rDir.y*rainSplash*0.22));`,
        `            float wetAmp = nearFade * smoothstep(0.15, 0.85, uWet);
            if (wetAmp > 0.005) {
              vec2 capP = vWorldPos.xz * 0.92;
              float cap0 = ncCapillaryFbm(capP, t * 0.95);
              float capX = ncCapillaryFbm(capP + vec2(0.22, 0.0), t * 0.95) - cap0;
              float capZ = ncCapillaryFbm(capP + vec2(0.0, 0.22), t * 0.95) - cap0;
              rainSplash = max(0.0, cap0) * wetAmp * 0.38;
              n = normalize(n + vec3(-capX * wetAmp * 0.28, 0.0, -capZ * wetAmp * 0.28));
            }`
      )
      .replace(
        'float valid=edge.x*edge.y*uReflectionStrength;',
        'float grazingMask=smoothstep(0.035,0.22,abs(V.y))*(0.32+0.68*fresnel);\n          float valid=edge.x*edge.y*uReflectionStrength*grazingMask;'
      )
      .replace(
        'vec3 col=mix(base,skyRef,',
        `if (uWaterDetail > 0.5) {
          float fineFade = 1.0 - smoothstep(28.0, 115.0, length(cameraPosition.xz - vWorldPos.xz));
          if (fineFade > 0.005) {
            vec2 fineCapP = vWorldPos.xz * 0.62;
            float fineCap0 = ncCapillaryFbm(fineCapP, uWaterTime * 0.52);
            float fineCapX = ncCapillaryFbm(fineCapP + vec2(0.28, 0.0), uWaterTime * 0.52) - fineCap0;
            float fineCapZ = ncCapillaryFbm(fineCapP + vec2(0.0, 0.28), uWaterTime * 0.52) - fineCap0;
            n = normalize(n + vec3(-fineCapX, 0.0, -fineCapZ) * (0.14 * fineFade));
          }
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
