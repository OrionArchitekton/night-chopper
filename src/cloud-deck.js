import * as THREE from 'three';

export const cloudShadowUniforms = {
  uCloudShadowOffset: { value: new THREE.Vector2() },
  uCloudShadowStrength: { value: 0 }
};

const BIOME_CLOUD_PROFILES = {
  harbor: { light: '#8ea8bd', shade: '#243a52', sun: '#ffe3bf', cover: 0.52, opacity: 0.42, shadow: 0.24 },
  canal: { light: '#7b92ad', shade: '#1a2b46', sun: '#dce7f5', cover: 0.50, opacity: 0.40, shadow: 0.22 },
  islands: { light: '#7388a3', shade: '#14233b', sun: '#dbe8fa', cover: 0.44, opacity: 0.36, shadow: 0.20 },
  canyon: { light: '#e8dfd0', shade: '#6e899f', sun: '#fff1d6', cover: 0.36, opacity: 0.32, shadow: 0.18 },
  snow: { light: '#c9d4dd', shade: '#4d647f', sun: '#e8f1f8', cover: 0.68, opacity: 0.48, shadow: 0.28 },
  citadel: { light: '#dec7b4', shade: '#5c6b84', sun: '#ffe3bf', cover: 0.46, opacity: 0.38, shadow: 0.22 },
  rain: { light: '#a3b5bc', shade: '#334b5c', sun: '#dce8ee', cover: 0.76, opacity: 0.54, shadow: 0.34 },
  wildfire: { light: '#cca78e', shade: '#564751', sun: '#ffc394', cover: 0.60, opacity: 0.44, shadow: 0.28 },
  glacier: { light: '#e4f0f5', shade: '#6a8ba0', sun: '#f4f8fa', cover: 0.48, opacity: 0.38, shadow: 0.22 },
  volcano: { light: '#c2a2a3', shade: '#494558', sun: '#ffb899', cover: 0.64, opacity: 0.46, shadow: 0.30 }
};

function makeCloudLayerMaterial({ altitude, scale, speedMul, opacityScale, profile, sharedUniforms }) {
  return new THREE.ShaderMaterial({
    name: `Procedural cloud deck y=${altitude}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uOffset: sharedUniforms.uOffset,
      uSunDir: sharedUniforms.uSunDir,
      uSunColor: { value: new THREE.Color(profile.sun) },
      uLightColor: { value: new THREE.Color(profile.light) },
      uShadeColor: { value: new THREE.Color(profile.shade) },
      uCoverage: { value: profile.cover },
      uOpacity: { value: profile.opacity * opacityScale },
      uScale: { value: scale },
      uSpeedMul: { value: speedMul },
      uLayerSeed: { value: altitude === 82 ? 1.7 : 9.4 }
    },
    vertexShader: `
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;
      void main() {
        vLocalXZ = position.xz;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uOffset;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uLightColor;
      uniform vec3 uShadeColor;
      uniform float uCoverage;
      uniform float uOpacity;
      uniform float uScale;
      uniform float uSpeedMul;
      uniform float uLayerSeed;
      varying vec2 vLocalXZ;
      varying vec3 vWorldPos;

      float cdHash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }

      float cdNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(cdHash(i), cdHash(i + vec2(1.0, 0.0)), u.x),
          mix(cdHash(i + vec2(0.0, 1.0)), cdHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float cdFbm(vec2 p) {
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        float sum = 0.0;
        float amp = 0.54;
        for (int i = 0; i < 4; i++) {
          sum += amp * cdNoise(p);
          p = rot * p * 2.03 + vec2(11.3, 7.1);
          amp *= 0.5;
        }
        return sum;
      }

      void main() {
        float radial = length(vLocalXZ);
        float radialFade = 1.0 - smoothstep(240.0, 340.0, radial);
        if (radialFade <= 0.002) discard;

        vec2 uvPos = vLocalXZ * uScale + uOffset * uSpeedMul + vec2(uLayerSeed, -uLayerSeed * 0.65);
        vec2 warp = vec2(
          cdNoise(uvPos * 0.55 + vec2(uTime * 0.012, 0.0)),
          cdNoise(uvPos * 0.55 + vec2(4.2, -uTime * 0.010))
        );
        float baseFbm = cdFbm(uvPos + (warp - 0.5) * 0.85);
        float threshold = mix(0.68, 0.30, clamp(uCoverage, 0.0, 1.0));
        float density = smoothstep(threshold, threshold + 0.24, baseFbm);
        if (density <= 0.003) discard;

        vec3 L = normalize(uSunDir);
        vec3 V = normalize(vWorldPos - cameraPosition);
        float sunSample = cdFbm(uvPos + L.xz * 0.32 + (warp - 0.5) * 0.85);
        float relief = clamp((baseFbm - sunSample) * 2.6 + 0.52, 0.08, 0.96);

        // Forward-scattering Henyey-Greenstein-like backlit silver-lining phase
        float cosTheta = clamp(dot(V, L), 0.0, 1.0);
        float silverPhase = pow(cosTheta, 5.0) * 0.55 + pow(cosTheta, 16.0) * 0.95;
        float edgeTranslucency = smoothstep(0.02, 0.38, density) * (1.0 - smoothstep(0.36, 0.94, density));

        vec3 col = mix(uShadeColor, uLightColor, relief);
        col += uSunColor * (silverPhase * (0.35 + 0.85 * edgeTranslucency) + edgeTranslucency * 0.16);

        float alpha = density * radialFade * uOpacity;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
}

export function createCloudDeck(mission, { compatibility = false } = {}) {
  const kind = mission?.mapKind ?? 'harbor';
  const profile = BIOME_CLOUD_PROFILES[kind] || BIOME_CLOUD_PROFILES.harbor;

  const group = new THREE.Group();
  group.name = 'Procedural cloud deck';
  group.visible = !compatibility;

  const sharedUniforms = {
    uTime: { value: 0 },
    uOffset: { value: new THREE.Vector2() },
    uSunDir: { value: new THREE.Vector3(-0.6, 0.65, -0.35).normalize() }
  };

  const lowerGeo = new THREE.PlaneGeometry(720, 720, 1, 1);
  lowerGeo.rotateX(-Math.PI / 2);
  const upperGeo = new THREE.PlaneGeometry(720, 720, 1, 1);
  upperGeo.rotateX(-Math.PI / 2);

  const lowerMat = makeCloudLayerMaterial({
    altitude: 82,
    scale: 0.0145,
    speedMul: 1.0,
    opacityScale: 1.0,
    profile,
    sharedUniforms
  });
  const upperMat = makeCloudLayerMaterial({
    altitude: 108,
    scale: 0.0205,
    speedMul: 1.38,
    opacityScale: 0.72,
    profile,
    sharedUniforms
  });

  const lowerMesh = new THREE.Mesh(lowerGeo, lowerMat);
  lowerMesh.name = 'Cloud deck lower layer';
  lowerMesh.position.y = 82;
  lowerMesh.frustumCulled = false;
  lowerMesh.castShadow = false;
  lowerMesh.receiveShadow = false;

  const upperMesh = new THREE.Mesh(upperGeo, upperMat);
  upperMesh.name = 'Cloud deck upper layer';
  upperMesh.position.y = 108;
  upperMesh.frustumCulled = false;
  upperMesh.castShadow = false;
  upperMesh.receiveShadow = false;

  group.add(lowerMesh, upperMesh);

  let disposed = false;
  let lastTime = NaN;

  function update(time = 0, windX = 0, windZ = 0, sunDir = null, quality = 'high', reduceMotion = false) {
    if (disposed) return;

    const hidden = compatibility || quality === 'low';
    group.visible = !hidden;
    if (hidden) {
      cloudShadowUniforms.uCloudShadowStrength.value = 0;
      return;
    }

    if (sunDir) {
      const u = sharedUniforms.uSunDir.value;
      if (sunDir.isVector3 || (typeof sunDir.x === 'number' && typeof sunDir.y === 'number' && typeof sunDir.z === 'number')) {
        u.set(sunDir.x, sunDir.y, sunDir.z);
      } else if (Array.isArray(sunDir) && sunDir.length >= 3) {
        u.set(sunDir[0], sunDir[1], sunDir[2]);
      }
      if (u.lengthSq() > 1e-8) u.normalize();
      else u.set(-0.6, 0.65, -0.35).normalize();
    }

    const qScale = quality === 'medium' ? 0.8 : 1.0;
    cloudShadowUniforms.uCloudShadowStrength.value = profile.shadow * qScale;

    if (reduceMotion) return;

    const t = Number.isFinite(time) ? time : 0;
    const dt = Number.isFinite(lastTime) ? (t >= lastTime ? Math.min(20, t - lastTime) : 0) : Math.max(0, Math.min(20, t));
    lastTime = t;

    sharedUniforms.uTime.value = t;
    const wx = Number.isFinite(windX) ? windX : 0;
    const wz = Number.isFinite(windZ) ? windZ : 0;
    const stepX = (0.012 + wx * 0.0022) * dt;
    const stepZ = (0.005 + wz * 0.0022) * dt;

    sharedUniforms.uOffset.value.x += stepX;
    sharedUniforms.uOffset.value.y += stepZ;
    cloudShadowUniforms.uCloudShadowOffset.value.set(
      sharedUniforms.uOffset.value.x,
      sharedUniforms.uOffset.value.y
    );
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    lowerGeo.dispose();
    upperGeo.dispose();
    lowerMat.dispose();
    upperMat.dispose();
    group.clear();
    group.removeFromParent();
    cloudShadowUniforms.uCloudShadowStrength.value = 0;
    cloudShadowUniforms.uCloudShadowOffset.value.set(0, 0);
  }

  const api = {
    group,
    layers: [lowerMesh, upperMesh],
    uniforms: sharedUniforms,
    update,
    dispose
  };
  group.userData = {
    layers: api.layers,
    uniforms: sharedUniforms,
    update,
    dispose
  };
  return api;
}
