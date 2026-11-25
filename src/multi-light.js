import * as THREE from 'three';
import { getTierLightCap } from './engine/lighting-vfx-budget.js';

export const MAX_DYNAMIC_LIGHTS = 32;

const attachedMaterials = new WeakMap();

const DYN_LIGHT_FN_GLSL = `
vec3 ncEvalMultiLights(vec3 worldPos, vec3 worldNormal, out vec3 specRadiance, vec3 viewDir, float roughnessVal, bool computeSpec) {
  vec3 diffRadiance = vec3(0.0);
  specRadiance = vec3(0.0);
  if (uDynLightCount <= 0) return diffRadiance;
  for (int i = 0; i < ${MAX_DYNAMIC_LIGHTS}; i++) {
    if (i >= uDynLightCount) break;
    vec4 lp = uDynLightPos[i];
    vec4 lc = uDynLightCol[i];
    vec3 toLight = lp.xyz - worldPos;
    float distSq = dot(toLight, toLight);
    float invR = lp.w;
    float normDistSq = distSq * invR * invR;
    if (normDistSq < 1.0 && lc.w > 0.0001) {
      vec3 lDir = toLight * inversesqrt(max(distSq, 0.0001));
      float win = 1.0 - normDistSq;
      float atten = (win * win) / (1.0 + distSq * 0.025);
      float ndotl = dot(worldNormal, lDir);
      float wrap = clamp((ndotl + 0.35) / 1.35, 0.0, 1.0);
      float diff = max(ndotl, 0.0) * 0.72 + wrap * wrap * 0.28;
      vec3 rad = lc.rgb * (lc.w * atten);
      diffRadiance += rad * diff;
      if (computeSpec) {
        vec3 halfVec = normalize(lDir + viewDir);
        float r = clamp(roughnessVal, 0.08, 1.0);
        float specPow = mix(96.0, 8.0, r * r);
        float spec = pow(max(dot(worldNormal, halfVec), 0.0), specPow) * (1.0 - r * 0.85) * 0.25;
        specRadiance += rad * spec;
      }
    }
  }
  return diffRadiance;
}
`;

function injectMultiLightGlsl(shader) {
  if (typeof shader.vertexShader === 'string' && !shader.vertexShader.includes('vNcDynWorld')) {
    const vDecl = 'varying vec3 vNcDynWorld;\n';
    if (shader.vertexShader.includes('#include <project_vertex>')) {
      shader.vertexShader = vDecl + shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        {
          vec4 ncDynPos = vec4( transformed, 1.0 );
          #ifdef USE_BATCHING
            ncDynPos = batchingMatrix * ncDynPos;
          #endif
          #ifdef USE_INSTANCING
            ncDynPos = instanceMatrix * ncDynPos;
          #endif
          vNcDynWorld = ( modelMatrix * ncDynPos ).xyz;
        }`
      );
    } else if (shader.vertexShader.includes('#include <begin_vertex>')) {
      shader.vertexShader = vDecl + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 ncDynPos = vec4( transformed, 1.0 );
          #ifdef USE_BATCHING
            ncDynPos = batchingMatrix * ncDynPos;
          #endif
          #ifdef USE_INSTANCING
            ncDynPos = instanceMatrix * ncDynPos;
          #endif
          vNcDynWorld = ( modelMatrix * ncDynPos ).xyz;
        }`
      );
    } else if (shader.vertexShader.includes('gl_Position')) {
      shader.vertexShader = vDecl + shader.vertexShader.replace(
        'gl_Position',
        `{
          vec4 ncDynPos = vec4( position, 1.0 );
          #ifdef USE_INSTANCING
            ncDynPos = instanceMatrix * ncDynPos;
          #endif
          vNcDynWorld = ( modelMatrix * ncDynPos ).xyz;
        }
        gl_Position`
      );
    }
  }

  if (typeof shader.fragmentShader === 'string' && !shader.fragmentShader.includes('uDynLightPos')) {
    const fHeader = `uniform vec4 uDynLightPos[${MAX_DYNAMIC_LIGHTS}];\nuniform vec4 uDynLightCol[${MAX_DYNAMIC_LIGHTS}];\nuniform int uDynLightCount;\nvarying vec3 vNcDynWorld;\n${DYN_LIGHT_FN_GLSL}\n`;
    shader.fragmentShader = fHeader + shader.fragmentShader;

    const hasLitStandard =
      shader.fragmentShader.includes('#include <opaque_fragment>') &&
      shader.fragmentShader.includes('#include <lights_fragment_end>') &&
      shader.fragmentShader.includes('outgoingLight');

    if (hasLitStandard) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{
          vec3 ncDynN = normalize(vec3(dot(viewMatrix[0].xyz, normal), dot(viewMatrix[1].xyz, normal), dot(viewMatrix[2].xyz, normal)));
          vec3 ncDynV = normalize(cameraPosition - vNcDynWorld);
          vec3 ncDynSpec = vec3(0.0);
          #ifdef STANDARD
            vec3 ncDynDiff = ncEvalMultiLights(vNcDynWorld, ncDynN, ncDynSpec, ncDynV, roughnessFactor, true);
            outgoingLight += ncDynDiff * diffuseColor.rgb * (1.0 - metalnessFactor * 0.65) + ncDynSpec * mix(vec3(0.04), diffuseColor.rgb, metalnessFactor);
          #else
            vec3 ncDynDiff = ncEvalMultiLights(vNcDynWorld, ncDynN, ncDynSpec, ncDynV, 0.5, false);
            outgoingLight += ncDynDiff * diffuseColor.rgb;
          #endif
        }
        #include <opaque_fragment>`
      );
    } else if (shader.fragmentShader.includes('#include <dithering_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `{
          vec3 ncDx = dFdx(vNcDynWorld);
          vec3 ncDy = dFdy(vNcDynWorld);
          vec3 ncCross = cross(ncDx, ncDy);
          vec3 ncDynN = dot(ncCross, ncCross) > 1e-10 ? normalize(ncCross) : vec3(0.0, 1.0, 0.0);
          vec3 ncDynSpec = vec3(0.0);
          vec3 ncDynDiff = ncEvalMultiLights(vNcDynWorld, ncDynN, ncDynSpec, vec3(0.0, 1.0, 0.0), 0.5, false);
          gl_FragColor.rgb += ncDynDiff;
        }
        #include <dithering_fragment>`
      );
    } else if (shader.fragmentShader.includes('#include <opaque_fragment>')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `{
          vec3 ncDx = dFdx(vNcDynWorld);
          vec3 ncDy = dFdy(vNcDynWorld);
          vec3 ncCross = cross(ncDx, ncDy);
          vec3 ncDynN = dot(ncCross, ncCross) > 1e-10 ? normalize(ncCross) : vec3(0.0, 1.0, 0.0);
          vec3 ncDynSpec = vec3(0.0);
          vec3 ncDynDiff = ncEvalMultiLights(vNcDynWorld, ncDynN, ncDynSpec, vec3(0.0, 1.0, 0.0), 0.5, false);
          outgoingLight += ncDynDiff * diffuseColor.rgb;
        }
        #include <opaque_fragment>`
      );
    } else {
      const lastBrace = shader.fragmentShader.lastIndexOf('}');
      if (lastBrace !== -1) {
        const tail = `
          {
            vec3 ncDx = dFdx(vNcDynWorld);
            vec3 ncDy = dFdy(vNcDynWorld);
            vec3 ncCross = cross(ncDx, ncDy);
            vec3 ncDynN = dot(ncCross, ncCross) > 1e-10 ? normalize(ncCross) : vec3(0.0, 1.0, 0.0);
            vec3 ncDynSpec = vec3(0.0);
            vec3 ncDynDiff = ncEvalMultiLights(vNcDynWorld, ncDynN, ncDynSpec, vec3(0.0, 1.0, 0.0), 0.5, false);
            gl_FragColor.rgb += ncDynDiff;
          }
        }`;
        shader.fragmentShader = shader.fragmentShader.slice(0, lastBrace) + tail + shader.fragmentShader.slice(lastBrace + 1);
      }
    }
  }
}

export function createMultiLightRig() {
  const posArray = Array.from({ length: MAX_DYNAMIC_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0));
  const colArray = Array.from({ length: MAX_DYNAMIC_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 0));
  const uniforms = {
    uDynLightPos: { value: posArray },
    uDynLightCol: { value: colArray },
    uDynLightCount: { value: 0 }
  };

  const candidates = [];
  let candidateCount = 0;
  let culledByFrustum = 0;
  let activeMaxLights = MAX_DYNAMIC_LIGHTS;
  let hasFrustum = false;
  let hasCamPos = false;
  let disposed = false;
  const tmpColor = new THREE.Color();
  const projScreenMatrix = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const lightSphere = new THREE.Sphere();
  const camPos = new THREE.Vector3();
  const trackedMaterials = new Map();

  function setMaxActiveLights(limit = MAX_DYNAMIC_LIGHTS) {
    const n = Number.isFinite(limit) ? Math.floor(limit) : MAX_DYNAMIC_LIGHTS;
    activeMaxLights = Math.max(0, Math.min(MAX_DYNAMIC_LIGHTS, n));
    return activeMaxLights;
  }

  function setTierCap(tier = 'ultra') {
    return setMaxActiveLights(getTierLightCap(tier));
  }

  function setCameraContext(camera) {
    if (!camera) {
      hasFrustum = false;
      hasCamPos = false;
      return;
    }
    if (camera.position) {
      camPos.copy(camera.position);
      hasCamPos = true;
    }
    if (camera.projectionMatrix && camera.matrixWorldInverse) {
      projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreenMatrix);
      hasFrustum = true;
    }
  }

  function beginFrame() {
    if (disposed) return;
    candidateCount = 0;
    culledByFrustum = 0;
  }

  function addLight(x, y, z, colorHexOrVec3, intensity = 1.0, radius = 16.0, priority = null) {
    if (disposed || activeMaxLights <= 0) return false;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
    const intVal = Number(intensity);
    const radVal = Number(radius);
    if (!Number.isFinite(intVal) || intVal <= 0 || !Number.isFinite(radVal) || radVal <= 0.001) return false;

    if (hasFrustum) {
      lightSphere.center.set(x, y, z);
      lightSphere.radius = radVal;
      if (!frustum.intersectsSphere(lightSphere)) {
        culledByFrustum++;
        return false;
      }
    }

    let r = 1;
    let g = 1;
    let b = 1;
    if (colorHexOrVec3?.isColor) {
      r = colorHexOrVec3.r;
      g = colorHexOrVec3.g;
      b = colorHexOrVec3.b;
    } else if (colorHexOrVec3?.isVector3) {
      r = colorHexOrVec3.x;
      g = colorHexOrVec3.y;
      b = colorHexOrVec3.z;
    } else if (typeof colorHexOrVec3 === 'number' || typeof colorHexOrVec3 === 'string') {
      tmpColor.set(colorHexOrVec3);
      r = tmpColor.r;
      g = tmpColor.g;
      b = tmpColor.b;
    } else if (colorHexOrVec3 && typeof colorHexOrVec3 === 'object') {
      if ('r' in colorHexOrVec3 && 'g' in colorHexOrVec3 && 'b' in colorHexOrVec3) {
        r = Number(colorHexOrVec3.r) || 0;
        g = Number(colorHexOrVec3.g) || 0;
        b = Number(colorHexOrVec3.b) || 0;
      } else if ('x' in colorHexOrVec3 && 'y' in colorHexOrVec3 && 'z' in colorHexOrVec3) {
        r = Number(colorHexOrVec3.x) || 0;
        g = Number(colorHexOrVec3.y) || 0;
        b = Number(colorHexOrVec3.z) || 0;
      }
    }

    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return false;

    const peak = Math.max(r, g, b, 0.01);
    const luma = Math.max(0.01, 0.2126 * r + 0.7152 * g + 0.0722 * b);
    let distWeight = 1.0;
    if (hasCamPos) {
      const dx = x - camPos.x;
      const dy = y - camPos.y;
      const dz = z - camPos.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      distWeight = 1.0 / (1.0 + distSq * 0.00025);
    }
    const score = Number.isFinite(priority)
      ? priority
      : intVal * (0.55 * peak + 0.45 * luma) * (0.75 + 0.25 * Math.min(1.0, radVal / 40.0)) * distWeight;

    let slot = candidates[candidateCount];
    if (!slot) {
      slot = { x: 0, y: 0, z: 0, invRadius: 0, r: 0, g: 0, b: 0, intensity: 0, score: 0 };
      candidates.push(slot);
    }
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.invRadius = 1.0 / radVal;
    slot.r = r;
    slot.g = g;
    slot.b = b;
    slot.intensity = intVal;
    slot.score = score;
    candidateCount++;
    return true;
  }

  function commit() {
    if (disposed) return 0;
    const count = Math.min(candidateCount, activeMaxLights, MAX_DYNAMIC_LIGHTS);
    // In-place partial selection sort retains top MAX_DYNAMIC_LIGHTS without allocation.
    for (let i = 0; i < count; i++) {
      let bestIdx = i;
      let bestScore = candidates[i].score;
      for (let j = i + 1; j < candidateCount; j++) {
        if (candidates[j].score > bestScore) {
          bestScore = candidates[j].score;
          bestIdx = j;
        }
      }
      if (bestIdx !== i) {
        const tmp = candidates[i];
        candidates[i] = candidates[bestIdx];
        candidates[bestIdx] = tmp;
      }
      const c = candidates[i];
      posArray[i].set(c.x, c.y, c.z, c.invRadius);
      colArray[i].set(c.r, c.g, c.b, c.intensity);
    }
    for (let i = count; i < MAX_DYNAMIC_LIGHTS; i++) {
      posArray[i].set(0, 0, 0, 0);
      colArray[i].set(0, 0, 0, 0);
    }
    uniforms.uDynLightCount.value = count;
    return count;
  }

  function _trackMaterial(material, state) {
    if (disposed || trackedMaterials.has(material)) return;
    const onDispose = () => {
      trackedMaterials.delete(material);
    };
    material.addEventListener?.('dispose', onDispose);
    trackedMaterials.set(material, { state, onDispose });
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    candidateCount = 0;
    candidates.length = 0;
    for (let i = 0; i < MAX_DYNAMIC_LIGHTS; i++) {
      posArray[i].set(0, 0, 0, 0);
      colArray[i].set(0, 0, 0, 0);
    }
    uniforms.uDynLightCount.value = 0;
    for (const [material, entry] of trackedMaterials) {
      material.removeEventListener?.('dispose', entry.onDispose);
      const state = entry.state;
      state.detached = true;
      if (material.onBeforeCompile === state.wrappedCompile) {
        material.onBeforeCompile = state.prevOnBeforeCompile;
      }
      if (material.customProgramCacheKey === state.wrappedCacheKey) {
        material.customProgramCacheKey = state.prevCacheKey;
      }
      if (material.userData?.ncMultiLight === state) {
        delete material.userData.ncMultiLight;
      }
      attachedMaterials.delete(material);
      material.needsUpdate = true;
    }
    trackedMaterials.clear();
  }

  return {
    maxLights: MAX_DYNAMIC_LIGHTS,
    get activeMaxLights() { return activeMaxLights; },
    get culledByFrustum() { return culledByFrustum; },
    uniforms,
    uDynLightPos: posArray,
    uDynLightCol: colArray,
    get count() { return uniforms.uDynLightCount.value; },
    get disposed() { return disposed; },
    setMaxActiveLights,
    setTierCap,
    setCameraContext,
    beginFrame,
    addLight,
    commit,
    dispose,
    _trackMaterial
  };
}

export function attachMultiLightShader(material, rig) {
  if (!material || !rig || !rig.uniforms || rig.disposed) return material;
  material.userData = material.userData || {};

  const existing = attachedMaterials.get(material);
  if (existing) {
    if (existing.rig === rig && !existing.detached) {
      return material;
    }
    existing.rig = rig;
    existing.detached = false;
    material.userData.ncMultiLight = existing;
    rig._trackMaterial?.(material, existing);
    material.needsUpdate = true;
    return material;
  }

  const prevOnBeforeCompile = typeof material.onBeforeCompile === 'function' ? material.onBeforeCompile : null;
  const prevCacheKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey : null;

  const state = {
    rig,
    prevOnBeforeCompile,
    prevCacheKey,
    detached: false,
    wrappedCompile: null,
    wrappedCacheKey: null
  };

  state.wrappedCacheKey = function () {
    const base = state.prevCacheKey ? state.prevCacheKey.call(this) : '';
    if (state.detached) return base;
    return base ? `${base}/nc-multi-light-v1` : 'nc-multi-light-v1';
  };

  state.wrappedCompile = function (shader, renderer) {
    if (state.prevOnBeforeCompile) {
      state.prevOnBeforeCompile.call(this, shader, renderer);
    }
    if (state.detached || !shader) return;
    const activeRig = state.rig;
    if (!activeRig?.uniforms || activeRig.disposed) return;
    shader.uniforms = shader.uniforms || {};
    shader.uniforms.uDynLightPos = activeRig.uniforms.uDynLightPos;
    shader.uniforms.uDynLightCol = activeRig.uniforms.uDynLightCol;
    shader.uniforms.uDynLightCount = activeRig.uniforms.uDynLightCount;
    injectMultiLightGlsl(shader);
  };

  material.customProgramCacheKey = state.wrappedCacheKey;
  material.onBeforeCompile = state.wrappedCompile;
  material.userData.ncMultiLight = state;
  attachedMaterials.set(material, state);
  rig._trackMaterial?.(material, state);
  material.needsUpdate = true;
  return material;
}
