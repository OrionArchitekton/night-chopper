import * as THREE from 'three';
import { getRenderQuality } from './render-quality.js';
import { SOFT_DEPTH_PARS_GLSL, sharedDepthUniforms } from './post-effects.js';

const MAX_SPRITES = 260;
const MAX_SMOKE = 150;
const MAX_RINGS = 32;
const MAX_DEBRIS = 96;
const MAX_DECALS = 48;
const MAX_WRECKS = 24;
const MAX_HEAT = 28;
const MAX_DOWNWASH = 96;
const MAX_DOWNWASH_RINGS = 24;
const MAX_FLARES = 96;
const LIGHT_POOL = 5;

const VFX_FLIPBOOK_SPECS = {
  smoke: {
    grid: [8, 8],
    col: new URL('./textures/atlas/vfx-smoke-col.webp', import.meta.url).href,
    pos: new URL('./textures/atlas/vfx-smoke-pos.webp', import.meta.url).href,
    neg: new URL('./textures/atlas/vfx-smoke-neg.webp', import.meta.url).href
  },
  explosion: {
    grid: [8, 8],
    col: new URL('./textures/atlas/vfx-explosion-col.webp', import.meta.url).href,
    pos: new URL('./textures/atlas/vfx-explosion-pos.webp', import.meta.url).href,
    neg: new URL('./textures/atlas/vfx-explosion-neg.webp', import.meta.url).href
  },
  downwash: {
    grid: [8, 8],
    col: new URL('./textures/atlas/vfx-downwash-col.webp', import.meta.url).href,
    pos: new URL('./textures/atlas/vfx-downwash-pos.webp', import.meta.url).href,
    neg: new URL('./textures/atlas/vfx-downwash-neg.webp', import.meta.url).href
  },
  flare: {
    grid: [4, 4],
    col: new URL('./textures/atlas/vfx-flare-col.webp', import.meta.url).href,
    pos: new URL('./textures/atlas/vfx-flare-pos.webp', import.meta.url).href,
    neg: new URL('./textures/atlas/vfx-flare-neg.webp', import.meta.url).href
  }
};

const SIX_WAY_PARTICLE_VERT = `
  attribute float aFlipPhase;
  varying vec2 vUv;
  varying vec3 vColor;
  varying vec3 vWorldPos;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vFwd;
  varying float vFlipPhase;
  void main() {
    vUv = uv;
    vFlipPhase = aFlipPhase;
    #ifdef USE_INSTANCING_COLOR
      vColor = instanceColor;
    #else
      vColor = vec3(1.0);
    #endif
    mat4 inst = mat4(1.0);
    #ifdef USE_INSTANCING
      inst = instanceMatrix;
    #endif
    vec4 worldPos = modelMatrix * inst * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vRight = normalize((modelMatrix * inst * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
    vUp = normalize((modelMatrix * inst * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
    vFwd = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SIX_WAY_GLSL_HELPERS = `
  vec2 ncFlipbookUv(vec2 uv, float frameIdx, vec2 grid) {
    float col = mod(frameIdx, grid.x);
    float row = floor(frameIdx / grid.x);
    vec2 cellUv = clamp(uv, 0.004, 0.996);
    return vec2((col + cellUv.x) / grid.x, 1.0 - (row + 1.0 - cellUv.y) / grid.y);
  }
  vec4 ncSampleFlipbook(sampler2D tex, vec2 uv, float phase, vec2 grid) {
    float totalFrames = max(1.0, grid.x * grid.y);
    float f = clamp(phase, 0.0, 0.9999) * max(0.0, totalFrames - 1.0);
    float f0 = floor(f);
    float f1 = min(totalFrames - 1.0, f0 + 1.0);
    return mix(
      texture2D(tex, ncFlipbookUv(uv, f0, grid)),
      texture2D(tex, ncFlipbookUv(uv, f1, grid)),
      fract(f)
    );
  }
  float ncSixWayBasis(vec3 L, vec3 posSample, vec3 negSample) {
    return max(0.0, L.x) * posSample.r + max(0.0, -L.x) * negSample.r
         + max(0.0, L.y) * posSample.g + max(0.0, -L.y) * negSample.g
         + max(0.0, L.z) * posSample.b + max(0.0, -L.z) * negSample.b;
  }
  vec3 ncEvalSixWayColor(
    vec3 baseCol, float alpha, vec3 posSample, vec3 negSample,
    vec3 rightAxis, vec3 upAxis, vec3 fwdAxis,
    vec3 sunDir, vec3 sunCol, vec3 skyCol, vec3 groundCol,
    vec3 underCol, float underInt
  ) {
    vec3 L = normalize(sunDir);
    vec3 Llocal = vec3(dot(L, rightAxis), dot(L, upAxis), dot(L, fwdAxis));
    vec3 skyWorld = vec3(0.0, 1.0, 0.0);
    vec3 skyLocal = vec3(dot(skyWorld, rightAxis), dot(skyWorld, upAxis), dot(skyWorld, fwdAxis));
    float sunBasis = ncSixWayBasis(Llocal, posSample, negSample);
    float skyBasis = ncSixWayBasis(skyLocal, posSample, negSample);
    float groundBasis = ncSixWayBasis(-skyLocal, posSample, negSample);
    vec3 ambient = skyCol * (skyBasis * 0.62 + 0.16) + groundCol * (groundBasis * 0.45 + 0.12);
    vec3 lit = baseCol * (ambient + sunCol * sunBasis * 1.18);
    lit += underCol * (underInt * groundBasis * 1.10 * alpha);
    return lit;
  }
`;

function radialTexture(stops, size = 64) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function billowySmokeTexture(size = 96) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const lobes = [
    [0.50, 0.50, 0.44, 0.52],
    [0.34, 0.42, 0.31, 0.40],
    [0.65, 0.40, 0.30, 0.38],
    [0.42, 0.64, 0.29, 0.36],
    [0.62, 0.62, 0.28, 0.34],
    [0.50, 0.32, 0.26, 0.32]
  ];
  for (const [lx, ly, lr, alpha] of lobes) {
    const cx = lx * size, cy = ly * size, r = lr * size;
    const g = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    g.addColorStop(0.0, `rgba(226,232,240,${alpha})`);
    g.addColorStop(0.55, `rgba(148,158,172,${(alpha * 0.52).toFixed(3)})`);
    g.addColorStop(1.0, 'rgba(42,50,62,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function billowySmokeNormalTexture(size = 96) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const lobes = [
    [0.50, 0.50, 0.44, 0.62],
    [0.35, 0.41, 0.31, 0.48],
    [0.65, 0.40, 0.30, 0.46],
    [0.41, 0.64, 0.29, 0.44],
    [0.62, 0.61, 0.28, 0.42],
    [0.50, 0.31, 0.25, 0.38]
  ];
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      let nx = 0, ny = 0, weight = 0;
      for (let i = 0; i < lobes.length; i++) {
        const [lx, ly, lr, str] = lobes[i];
        const dx = (u - lx) / lr;
        const dy = (v - ly) / lr;
        const r2 = dx * dx + dy * dy;
        if (r2 < 1.0) {
          const w = (1.0 - r2) * (1.0 - r2) * str;
          nx += dx * w;
          ny -= dy * w; // flip Y for OpenGL normal convention
          weight += w;
        }
      }
      const gx = (u - 0.5) * 1.35;
      const gy = (0.5 - v) * 1.35;
      nx = nx * 0.72 + gx * 0.48;
      ny = ny * 0.72 + gy * 0.48;
      const nz = Math.sqrt(Math.max(0.08, 1.0 - Math.min(0.92, nx * nx + ny * ny)));
      const inv = 1.0 / Math.hypot(nx, ny, nz);
      const idx = (py * size + px) * 4;
      d[idx] = Math.round(((nx * inv) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((ny * inv) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((nz * inv) * 0.5 + 0.5) * 255);
      d[idx + 3] = Math.round(Math.min(1, weight * 1.15) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createSearchlightCone() {
  const geo = new THREE.ConeGeometry(7.6, 23, 28, 1, true);
  geo.translate(0, -11.5, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color('#d8f2f8') },
      uIntensity: { value: 0.095 },
      uTime: { value: 0 },
      uBoost: { value: 0 },
      uClearance: { value: 18.0 },
      uWet: { value: 0.0 },
      uDepthTex: sharedDepthUniforms.uDepthTex,
      uInvRes: sharedDepthUniforms.uInvRes,
      uCamNear: sharedDepthUniforms.uCamNear,
      uCamFar: sharedDepthUniforms.uCamFar,
      uHasDepth: sharedDepthUniforms.uHasDepth
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uTime;
      uniform float uBoost;
      uniform float uClearance;
      uniform float uWet;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      ${SOFT_DEPTH_PARS_GLSL}
      void main() {
        float beamDist = (1.0 - vUv.y) * 23.0;
        // Depth-aware ground termination combining analytical clearance + read-only sceneDepthTex soft fade
        float groundClip = (1.0 - smoothstep(max(2.5, uClearance - 2.4), max(4.0, uClearance + 1.2), beamDist)) * computeSoftDepthFade(2.15);
        float vertical = smoothstep(0.0, 0.68, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y)) * groundClip;
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 1.48);
        // Volumetric Tyndall dust motes & rain streaks drifting inside the frustum
        float dust = 0.70 + 0.30 * sin(vUv.y * 28.0 + uTime * 3.4 + sin(vUv.x * 22.0) * 1.6);
        float motes = pow(max(0.0, sin(vLocalPos.x * 3.8 + uTime * 1.7) * cos(vLocalPos.y * 2.9 + uTime * 2.3) * sin(vLocalPos.z * 3.5 - uTime * 1.5)), 5.0);
        float rainStreaks = uWet * 0.42 * pow(max(0.0, sin(vUv.x * 84.0 + sin(vUv.y * 12.0)) * cos(vUv.y * 22.0 + uTime * 18.0)), 4.0);
        float shaft = 0.78 + 0.22 * sin(vUv.x * 37.699 + uTime * 0.8) * cos(vUv.y * 8.0 - uTime * 1.2);
        float haze = 0.68 + 0.32 * (1.0 - vUv.y);
        float scatter = (dust * shaft * haze + motes * 0.55 + rainStreaks);
        float alpha = vertical * edge * scatter * uIntensity * (1.0 + 0.34 * uBoost);
        vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), motes * 0.45 + (1.0 - vUv.y) * 0.15);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Searchlight beam cone';
  mesh.position.set(0, -0.7, -1.4);
  mesh.rotation.order = 'YXZ';
  mesh.rotation.x = -0.18;
  mesh.frustumCulled = false;
  return mesh;
}

export function createVfxManager(scene, { compatibility = false, quality = 'high', createImage } = {}) {
  const group = new THREE.Group();
  group.name = 'VFX system';
  scene.add(group);
  let activeQuality = quality;

  const glowTex = radialTexture([
    [0.0, 'rgba(255,255,255,1)'],
    [0.18, 'rgba(255,244,206,0.96)'],
    [0.48, 'rgba(255,152,74,0.46)'],
    [0.78, 'rgba(255,94,32,0.14)'],
    [1.0, 'rgba(255,70,20,0)']
  ], 96);
  const smokeTex = billowySmokeTexture(96);
  const smokeNormTex = compatibility ? null : billowySmokeNormalTexture(96);

  const lightingUniforms = {
    uSunDir: { value: new THREE.Vector3(-0.6, 0.7, -0.35).normalize() },
    uSunColor: { value: new THREE.Color('#ffe6c8') },
    uSkyColor: { value: new THREE.Color('#9ab4cc') },
    uGroundColor: { value: new THREE.Color('#32404f') },
    uUnderGlowColor: { value: new THREE.Color('#ff6a2b') },
    uUnderGlowIntensity: { value: 0 },
    uTime: { value: 0 },
    uGroundY: { value: 0.4 }
  };

  function makeSixWayUniforms(grid) {
    return {
      uFlipCol: { value: null },
      uFlipPos: { value: null },
      uFlipNeg: { value: null },
      uUse6Way: { value: 0.0 },
      uGridSize: { value: new THREE.Vector2(grid[0], grid[1]) }
    };
  }

  function makeInstancedQuadGeo(capacity) {
    const g = new THREE.PlaneGeometry(1, 1);
    const phaseAttr = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1);
    phaseAttr.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFlipPhase', phaseAttr);
    return { geo: g, phaseAttr };
  }

  const quadGeo = new THREE.PlaneGeometry(1, 1);
  const { geo: spriteGeo, phaseAttr: spritePhaseAttr } = makeInstancedQuadGeo(MAX_SPRITES);
  const { geo: smokeGeo, phaseAttr: smokePhaseAttr } = makeInstancedQuadGeo(MAX_SMOKE);
  const { geo: downwashGeo, phaseAttr: downwashPhaseAttr } = makeInstancedQuadGeo(MAX_DOWNWASH);
  const { geo: flareGeo, phaseAttr: flarePhaseAttr } = makeInstancedQuadGeo(MAX_FLARES);

  const spriteMat = compatibility
    ? new THREE.MeshBasicMaterial({
        map: glowTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    : new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uMap: { value: glowTex },
          uTime: lightingUniforms.uTime,
          uGroundY: lightingUniforms.uGroundY,
          uSunDir: lightingUniforms.uSunDir,
          uSunColor: lightingUniforms.uSunColor,
          uSkyColor: lightingUniforms.uSkyColor,
          uGroundColor: lightingUniforms.uGroundColor,
          uUnderGlowColor: lightingUniforms.uUnderGlowColor,
          uUnderGlowIntensity: lightingUniforms.uUnderGlowIntensity,
          uDepthTex: sharedDepthUniforms.uDepthTex,
          uInvRes: sharedDepthUniforms.uInvRes,
          uCamNear: sharedDepthUniforms.uCamNear,
          uCamFar: sharedDepthUniforms.uCamFar,
          uHasDepth: sharedDepthUniforms.uHasDepth,
          ...makeSixWayUniforms(VFX_FLIPBOOK_SPECS.explosion.grid)
        },
        vertexShader: SIX_WAY_PARTICLE_VERT,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform sampler2D uFlipCol;
          uniform sampler2D uFlipPos;
          uniform sampler2D uFlipNeg;
          uniform float uUse6Way;
          uniform vec2 uGridSize;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform vec3 uSkyColor;
          uniform vec3 uGroundColor;
          uniform vec3 uUnderGlowColor;
          uniform float uUnderGlowIntensity;
          uniform float uTime;
          uniform float uGroundY;
          varying vec2 vUv;
          varying vec3 vColor;
          varying vec3 vWorldPos;
          varying vec3 vRight;
          varying vec3 vUp;
          varying vec3 vFwd;
          varying float vFlipPhase;
          ${SIX_WAY_GLSL_HELPERS}
          ${SOFT_DEPTH_PARS_GLSL}
          void main() {
            float softGround = smoothstep(uGroundY - 0.35, uGroundY + 0.85, vWorldPos.y) * computeSoftDepthFade(1.25);
            if (uUse6Way > 0.5 && vFlipPhase >= 0.0) {
              vec4 colSample = ncSampleFlipbook(uFlipCol, vUv, vFlipPhase, uGridSize);
              if (colSample.a < 0.015) discard;
              vec3 posSample = ncSampleFlipbook(uFlipPos, vUv, vFlipPhase, uGridSize).rgb;
              vec3 negSample = ncSampleFlipbook(uFlipNeg, vUv, vFlipPhase, uGridSize).rgb;
              vec3 lit = ncEvalSixWayColor(
                colSample.rgb * vColor, colSample.a, posSample, negSample,
                vRight, vUp, vFwd, uSunDir, uSunColor, uSkyColor, uGroundColor,
                uUnderGlowColor, uUnderGlowIntensity
              );
              vec3 fireCol = mix(lit, colSample.rgb * vColor * 1.35, 0.55);
              float lifeFade = 1.0 - smoothstep(0.75, 1.0, vFlipPhase);
              gl_FragColor = vec4(fireCol, colSample.a * 0.92 * softGround * lifeFade);
              return;
            }
            vec2 centered = vUv * 2.0 - 1.0;
            float r = length(centered);
            if (r > 1.0) discard;
            vec4 tex = texture2D(uMap, vUv);
            // Blackbody core incandescence: hot white-yellow core shifting to rich ember rim
            float core = exp(-r * r * 5.2);
            float corona = pow(max(0.0, 1.0 - r), 1.65);
            float flicker = 0.92 + 0.08 * sin(uTime * 19.0 + vWorldPos.y * 3.1);
            vec3 hotCore = mix(vColor, vec3(1.0, 0.98, 0.88), core * 0.68);
            vec3 emberRim = vColor * (0.85 + 0.35 * corona);
            vec3 col = mix(emberRim, hotCore, core) * flicker;
            float alpha = tex.a * corona * 0.96 * softGround;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });

  const smokeMat = compatibility
    ? new THREE.MeshBasicMaterial({
        map: smokeTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.5,
        depthWrite: false
      })
    : new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: smokeTex },
          uNormalMap: { value: smokeNormTex },
          uSunDir: lightingUniforms.uSunDir,
          uSunColor: lightingUniforms.uSunColor,
          uSkyColor: lightingUniforms.uSkyColor,
          uGroundColor: lightingUniforms.uGroundColor,
          uUnderGlowColor: lightingUniforms.uUnderGlowColor,
          uUnderGlowIntensity: lightingUniforms.uUnderGlowIntensity,
          uTime: lightingUniforms.uTime,
          uGroundY: lightingUniforms.uGroundY,
          uDepthTex: sharedDepthUniforms.uDepthTex,
          uInvRes: sharedDepthUniforms.uInvRes,
          uCamNear: sharedDepthUniforms.uCamNear,
          uCamFar: sharedDepthUniforms.uCamFar,
          uHasDepth: sharedDepthUniforms.uHasDepth,
          ...makeSixWayUniforms(VFX_FLIPBOOK_SPECS.smoke.grid)
        },
        vertexShader: SIX_WAY_PARTICLE_VERT,
        fragmentShader: `
          uniform sampler2D uMap;
          uniform sampler2D uNormalMap;
          uniform sampler2D uFlipCol;
          uniform sampler2D uFlipPos;
          uniform sampler2D uFlipNeg;
          uniform float uUse6Way;
          uniform vec2 uGridSize;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform vec3 uSkyColor;
          uniform vec3 uGroundColor;
          uniform vec3 uUnderGlowColor;
          uniform float uUnderGlowIntensity;
          uniform float uTime;
          uniform float uGroundY;
          varying vec2 vUv;
          varying vec3 vColor;
          varying vec3 vWorldPos;
          varying vec3 vRight;
          varying vec3 vUp;
          varying vec3 vFwd;
          varying float vFlipPhase;
          ${SIX_WAY_GLSL_HELPERS}
          ${SOFT_DEPTH_PARS_GLSL}
          void main() {
            float softGround = smoothstep(uGroundY - 0.55, uGroundY + 1.35, vWorldPos.y) * computeSoftDepthFade(1.45);
            float lifeFade = clamp(length(vColor) * 1.45, 0.0, 1.0);
            if (uUse6Way > 0.5) {
              vec4 colSample = ncSampleFlipbook(uFlipCol, vUv, vFlipPhase, uGridSize);
              if (colSample.a < 0.015) discard;
              vec3 posSample = ncSampleFlipbook(uFlipPos, vUv, vFlipPhase, uGridSize).rgb;
              vec3 negSample = ncSampleFlipbook(uFlipNeg, vUv, vFlipPhase, uGridSize).rgb;
              vec3 lit6 = ncEvalSixWayColor(
                colSample.rgb * vColor, colSample.a, posSample, negSample,
                vRight, vUp, vFwd, uSunDir, uSunColor, uSkyColor, uGroundColor,
                uUnderGlowColor, uUnderGlowIntensity
              );
              float heat6 = smoothstep(0.45, 0.92, 1.0 - vUv.y) * smoothstep(0.12, 0.45, length(vColor));
              lit6 += vec3(1.0, 0.46, 0.14) * heat6 * 0.10 * colSample.a;
              gl_FragColor = vec4(lit6, colSample.a * 0.72 * softGround * lifeFade);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
              return;
            }
            vec4 mask = texture2D(uMap, vUv);
            if (mask.a < 0.015) discard;
            vec4 nSample = texture2D(uNormalMap, vUv);
            vec3 localN = normalize(nSample.xyz * 2.0 - 1.0);
            vec3 worldN = normalize(vRight * localN.x + vUp * localN.y + vFwd * localN.z);
            vec3 L = normalize(uSunDir);
            vec3 V = normalize(cameraPosition - vWorldPos);
            // Half-Lambert directional key wrap + hemisphere ambient + forward scattering silver lining
            float halfLambert = dot(worldN, L) * 0.5 + 0.5;
            float keyTerm = pow(halfLambert, 1.45);
            float hemi = worldN.y * 0.5 + 0.5;
            vec3 ambient = mix(uGroundColor, uSkyColor, hemi) * 0.68;
            float phase = pow(clamp(dot(-V, L), 0.0, 1.0), 3.0) * (1.0 - mask.a * 0.55);
            float rim = pow(1.0 - clamp(localN.z, 0.0, 1.0), 2.0);
            // Internal residual heat glow at base of dense dark smoke plumes
            float heat = smoothstep(0.45, 0.92, 1.0 - vUv.y) * smoothstep(0.12, 0.45, length(vColor));
            vec3 lit = vColor * (ambient + uSunColor * (keyTerm * 0.78 + (phase + rim * 0.32) * 0.45));
            lit += vec3(1.0, 0.46, 0.14) * heat * (1.0 - localN.z) * 0.14;
            float underMask = smoothstep(0.92, 0.10, vUv.y) * clamp(0.45 - worldN.y * 0.55, 0.0, 1.0);
            lit += uUnderGlowColor * (uUnderGlowIntensity * underMask * (0.55 + 0.45 * (1.0 - localN.z)));
            // Soft depth/height contact fade near rooftops and water surfaces
            float alpha = mask.a * 0.58 * softGround * lifeFade;
            gl_FragColor = vec4(lit, alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      });

  const ringGeo = new THREE.RingGeometry(0.68, 1.0, 36);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = compatibility
    ? new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.74,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        toneMapped: false
      })
    : new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        vertexShader: `
          varying vec2 vLocalXZ;
          varying vec3 vColor;
          void main() {
            vLocalXZ = position.xz;
            #ifdef USE_INSTANCING_COLOR
              vColor = instanceColor;
            #else
              vColor = vec3(1.0);
            #endif
            vec4 localPos = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              localPos = instanceMatrix * localPos;
            #endif
            gl_Position = projectionMatrix * modelViewMatrix * localPos;
          }
        `,
        fragmentShader: `
          varying vec2 vLocalXZ;
          varying vec3 vColor;
          void main() {
            float r = length(vLocalXZ);
            // Sharp refractive shock-front leading edge with secondary inner pulse and trailing Mach wake
            float leading = exp(-pow((r - 0.93) * 18.0, 2.0));
            float innerEcho = exp(-pow((r - 0.68) * 15.0, 2.0)) * 0.48;
            float wake = smoothstep(0.68, 0.90, r) * (1.0 - smoothstep(0.90, 1.0, r)) * 0.45;
            vec3 col = mix(vColor, vec3(1.0, 0.98, 0.95), max(leading * 0.65, innerEcho * 0.85));
            float alpha = (leading * 0.95 + innerEcho + wake) * 0.84;
            gl_FragColor = vec4(col, alpha);
          }
        `
      });
  const debrisGeo = new THREE.OctahedronGeometry(0.42, 0);
  const debrisMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    toneMapped: false
  });

  const spriteMesh = new THREE.InstancedMesh(spriteGeo, spriteMat, MAX_SPRITES);
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
  const ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, MAX_RINGS);
  const debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, MAX_DEBRIS);
  // Keep child indices [0]=spriteMesh, [1]=smokeMesh, [2]=ringMesh for callers/tests.
  for (const m of [spriteMesh, smokeMesh, ringMesh, debrisMesh]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    group.add(m);
  }
  const heatMat = compatibility ? null : new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: { uTime: lightingUniforms.uTime },
    vertexShader: `
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vAlpha = instanceColor.r;
        #else
          vAlpha = 1.0;
        #endif
        vec4 localPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * localPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying float vAlpha;
      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float r = length(c);
        if (r > 1.0) discard;
        float waveA = sin(c.y * 15.0 - uTime * 16.0 + sin(c.x * 7.0 + uTime * 9.0) * 1.4);
        float waveB = cos(c.y * 23.0 - uTime * 21.0 - c.x * 9.0);
        float mirage = smoothstep(0.15, 0.95, waveA * 0.55 + waveB * 0.45);
        float envelope = pow(max(0.0, 1.0 - r), 1.9);
        vec3 col = mix(vec3(1.0, 0.72, 0.44), vec3(1.0, 0.94, 0.82), mirage) * 0.24;
        gl_FragColor = vec4(col, mirage * envelope * vAlpha * 0.34);
      }
    `
  });
  const heatGroup = new THREE.Group();
  heatGroup.name = 'VFX heat shimmer';
  scene.add(heatGroup);
  const heatMesh = heatMat ? new THREE.InstancedMesh(quadGeo, heatMat, MAX_HEAT) : null;
  if (heatMesh) {
    heatMesh.frustumCulled = false;
    heatMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    heatMesh.count = 0;
    heatMesh.visible = false;
    heatGroup.add(heatMesh);
  }

  // Pooled dynamic lights for explosions, rockets, flares, and impact flashes.
  const lights = [];
  if (!compatibility) {
    for (let i = 0; i < LIGHT_POOL; i++) {
      const light = new THREE.PointLight('#ffaa60', 0, 48, 1.55);
      light.castShadow = false;
      scene.add(light);
      lights.push({ light, life: 0, max: 1, baseIntensity: 0 });
    }
  }

  const sprites = [];
  const smokes = [];
  const rings = [];
  const debris = [];
  const heats = [];
  const decals = [];
  const delayedBursts = [];
  const decalGroup = new THREE.Group();
  decalGroup.name = 'VFX surface decals';
  scene.add(decalGroup);
  const decalTex = radialTexture([
    [0.0, 'rgba(255,255,255,0.92)'],
    [0.38, 'rgba(255,255,255,0.68)'],
    [0.74, 'rgba(255,255,255,0.22)'],
    [1.0, 'rgba(255,255,255,0)']
  ], 64);
  const decalGeo = new THREE.PlaneGeometry(1, 1);
  decalGeo.rotateX(-Math.PI / 2);
  const decalMat = new THREE.MeshBasicMaterial({
    map: decalTex,
    color: '#ffffff',
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const decalMesh = new THREE.InstancedMesh(decalGeo, decalMat, MAX_DECALS);
  decalMesh.frustumCulled = false;
  decalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  decalMesh.count = 0;
  decalMesh.visible = false;
  decalGroup.add(decalMesh);
  const wrecks = [];
  const wreckGroup = new THREE.Group();
  wreckGroup.name = 'VFX wreckage';
  scene.add(wreckGroup);
  const wreckGeo = new THREE.DodecahedronGeometry(0.95, 0);
  const wreckMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.92,
    metalness: 0.25
  });
  const wreckMesh = new THREE.InstancedMesh(wreckGeo, wreckMat, MAX_WRECKS);
  wreckMesh.frustumCulled = false;
  wreckMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wreckMesh.count = 0;
  wreckMesh.visible = false;
  wreckGroup.add(wreckMesh);

  function createSixWayPuffMaterial(opacity, grid) {
    if (compatibility) {
      return new THREE.MeshBasicMaterial({
        map: smokeTex,
        color: '#ffffff',
        transparent: true,
        opacity,
        depthWrite: false
      });
    }
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uMap: { value: smokeTex },
        uOpacity: { value: opacity },
        uSunDir: lightingUniforms.uSunDir,
        uSunColor: lightingUniforms.uSunColor,
        uSkyColor: lightingUniforms.uSkyColor,
        uGroundColor: lightingUniforms.uGroundColor,
        uUnderGlowColor: lightingUniforms.uUnderGlowColor,
        uUnderGlowIntensity: lightingUniforms.uUnderGlowIntensity,
        uDepthTex: sharedDepthUniforms.uDepthTex,
        uInvRes: sharedDepthUniforms.uInvRes,
        uCamNear: sharedDepthUniforms.uCamNear,
        uCamFar: sharedDepthUniforms.uCamFar,
        uHasDepth: sharedDepthUniforms.uHasDepth,
        ...makeSixWayUniforms(grid)
      },
      vertexShader: SIX_WAY_PARTICLE_VERT,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform sampler2D uFlipCol;
        uniform sampler2D uFlipPos;
        uniform sampler2D uFlipNeg;
        uniform float uUse6Way;
        uniform float uOpacity;
        uniform vec2 uGridSize;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uSkyColor;
        uniform vec3 uGroundColor;
        uniform vec3 uUnderGlowColor;
        uniform float uUnderGlowIntensity;
        varying vec2 vUv;
        varying vec3 vColor;
        varying vec3 vWorldPos;
        varying vec3 vRight;
        varying vec3 vUp;
        varying vec3 vFwd;
        varying float vFlipPhase;
        ${SIX_WAY_GLSL_HELPERS}
        ${SOFT_DEPTH_PARS_GLSL}
        void main() {
          float softDepth = computeSoftDepthFade(1.15);
          if (uUse6Way > 0.5) {
            vec4 colSample = ncSampleFlipbook(uFlipCol, vUv, vFlipPhase, uGridSize);
            if (colSample.a < 0.015) discard;
            vec3 posSample = ncSampleFlipbook(uFlipPos, vUv, vFlipPhase, uGridSize).rgb;
            vec3 negSample = ncSampleFlipbook(uFlipNeg, vUv, vFlipPhase, uGridSize).rgb;
            vec3 lit = ncEvalSixWayColor(
              colSample.rgb * vColor, colSample.a, posSample, negSample,
              vRight, vUp, vFwd, uSunDir, uSunColor, uSkyColor, uGroundColor,
              uUnderGlowColor, uUnderGlowIntensity
            );
            float lifeFade = (0.18 + 0.82 * smoothstep(0.0, 0.08, vFlipPhase)) * (1.0 - smoothstep(0.72, 1.0, vFlipPhase));
            gl_FragColor = vec4(lit, colSample.a * uOpacity * lifeFade * softDepth);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            return;
          }
          vec4 mask = texture2D(uMap, vUv);
          if (mask.a < 0.015) discard;
          gl_FragColor = vec4(mask.rgb * vColor, mask.a * uOpacity * softDepth);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
  }

  const downwashPuffs = [];
  const downwashRings = [];
  const downwashGroup = new THREE.Group();
  downwashGroup.name = 'VFX rotor downwash';
  scene.add(downwashGroup);
  const downwashMat = createSixWayPuffMaterial(0.62, VFX_FLIPBOOK_SPECS.downwash.grid);
  const downwashRingMat = compatibility
    ? new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.56,
        blending: THREE.NormalBlending,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
        toneMapped: false
      })
    : new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
        uniforms: {
          uOpacity: { value: 0.64 },
          uDepthTex: sharedDepthUniforms.uDepthTex,
          uInvRes: sharedDepthUniforms.uInvRes,
          uCamNear: sharedDepthUniforms.uCamNear,
          uCamFar: sharedDepthUniforms.uCamFar,
          uHasDepth: sharedDepthUniforms.uHasDepth
        },
        vertexShader: `
          varying vec2 vLocalXZ;
          varying vec3 vColor;
          void main() {
            vLocalXZ = position.xz;
            #ifdef USE_INSTANCING_COLOR
              vColor = instanceColor;
            #else
              vColor = vec3(1.0);
            #endif
            vec4 localPos = vec4(position, 1.0);
            #ifdef USE_INSTANCING
              localPos = instanceMatrix * localPos;
            #endif
            gl_Position = projectionMatrix * modelViewMatrix * localPos;
          }
        `,
        fragmentShader: `
          uniform float uOpacity;
          varying vec2 vLocalXZ;
          varying vec3 vColor;
          ${SOFT_DEPTH_PARS_GLSL}
          void main() {
            float r = length(vLocalXZ);
            float crest = exp(-pow((r - 0.88) * 14.0, 2.0)) * 0.92 + smoothstep(0.68, 0.86, r) * (1.0 - smoothstep(0.88, 1.0, r)) * 0.48;
            float softFade = computeSoftDepthFade(0.85);
            gl_FragColor = vec4(mix(vColor, vec3(0.92, 0.98, 1.0), crest * 0.42), crest * uOpacity * softFade);
          }
        `
      });
  const downwashMesh = new THREE.InstancedMesh(downwashGeo, downwashMat, MAX_DOWNWASH);
  const downwashRingMesh = new THREE.InstancedMesh(ringGeo, downwashRingMat, MAX_DOWNWASH_RINGS);
  for (const m of [downwashMesh, downwashRingMesh]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    downwashGroup.add(m);
  }

  const flares = [];
  const flareTimers = new Map();
  const flareGroup = new THREE.Group();
  flareGroup.name = 'VFX survivor smoke flares';
  scene.add(flareGroup);
  const flareMat = createSixWayPuffMaterial(0.78, VFX_FLIPBOOK_SPECS.flare.grid);
  const flareMesh = new THREE.InstancedMesh(flareGeo, flareMat, MAX_FLARES);
  flareMesh.frustumCulled = false;
  flareMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flareMesh.count = 0;
  flareMesh.visible = false;
  flareGroup.add(flareMesh);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const lastCamQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.68, 0, 0));
  let disposed = false;

  const flipbookTargets = compatibility ? {} : {
    smoke: { mat: smokeMat, spec: VFX_FLIPBOOK_SPECS.smoke, ready: false, textures: [] },
    explosion: { mat: spriteMat, spec: VFX_FLIPBOOK_SPECS.explosion, ready: false, textures: [] },
    downwash: { mat: downwashMat, spec: VFX_FLIPBOOK_SPECS.downwash, ready: false, textures: [] },
    flare: { mat: flareMat, spec: VFX_FLIPBOOK_SPECS.flare, ready: false, textures: [] }
  };
  const flipbookImages = [];
  const flipbookCancelers = [];

  function syncUse6Way() {
    const allow = !compatibility && !disposed && activeQuality !== 'low';
    for (const entry of Object.values(flipbookTargets)) {
      if (entry.mat?.uniforms?.uUse6Way) {
        entry.mat.uniforms.uUse6Way.value = (allow && entry.ready) ? 1.0 : 0.0;
      }
    }
  }

  function setQuality(nextQuality = 'high') {
    if (typeof nextQuality !== 'string') return;
    activeQuality = nextQuality;
    syncUse6Way();
  }

  function loadFlipbookSet(key, entry) {
    return new Promise(resolve => {
      const channels = ['col', 'pos', 'neg'];
      const imgs = {};
      let loaded = 0;
      let settled = false;
      const finish = ok => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      flipbookCancelers.push(() => finish(false));
      for (const ch of channels) {
        if (disposed || settled) return;
        let img;
        try {
          img = createImage ? createImage(entry.spec[ch], key, ch) : new Image();
        } catch {
          finish(false);
          return;
        }
        imgs[ch] = img;
        flipbookImages.push(img);
        img.onload = () => {
          if (disposed || settled) return;
          loaded++;
          if (loaded < channels.length) return;
          const texList = [];
          for (const c of channels) {
            const tex = new THREE.Texture(imgs[c]);
            tex.name = `vfx-${key}-${c}`;
            tex.colorSpace = c === 'col' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.generateMipmaps = true;
            tex.anisotropy = 4;
            tex.needsUpdate = true;
            texList.push(tex);
            entry.textures.push(tex);
          }
          entry.mat.uniforms.uFlipCol.value = texList[0];
          entry.mat.uniforms.uFlipPos.value = texList[1];
          entry.mat.uniforms.uFlipNeg.value = texList[2];
          entry.ready = true;
          syncUse6Way();
          finish(true);
        };
        img.onerror = () => {
          for (const c of Object.keys(imgs)) {
            imgs[c].onload = null;
            imgs[c].onerror = null;
          }
          finish(false);
        };
        img.src = entry.spec[ch];
      }
    });
  }

  const flipbooksReady = (!compatibility && activeQuality !== 'low' && (createImage || typeof Image !== 'undefined'))
    ? Promise.all(Object.entries(flipbookTargets).map(([k, entry]) => loadFlipbookSet(k, entry))).then(results => results.every(Boolean))
    : Promise.resolve(false);

  function flashLight(x, y, z, hex, intensity = 38, distance = 48, duration = 0.28) {
    if (!lights.length) return;
    let slot = lights[0];
    for (const l of lights) if (l.life <= 0 || l.life < slot.life) slot = l;
    slot.light.position.set(x, y, z);
    slot.light.color.set(hex);
    slot.baseIntensity = intensity;
    slot.light.distance = distance;
    slot.life = duration;
    slot.max = duration;
    slot.light.intensity = intensity;
  }

  function pushSprite(p) {
    if (sprites.length >= MAX_SPRITES) sprites.shift();
    sprites.push(p);
  }
  function pushSmoke(p) {
    if (smokes.length >= MAX_SMOKE) smokes.shift();
    smokes.push(p);
  }
  function pushRing(p) {
    if (rings.length >= MAX_RINGS) rings.shift();
    rings.push(p);
  }
  function pushDebris(p) {
    if (debris.length >= MAX_DEBRIS) debris.shift();
    debris.push(p);
  }
  function spawnHeatShimmer(x, y, z, scale = 2.6, duration = 0.48) {
    if (!heatMesh) return;
    if (heats.length >= MAX_HEAT) heats.shift();
    heats.push({ x, y, z, vy: 2.8 + Math.random() * 1.6, scale, life: duration, max: Math.max(0.1, duration) });
  }
  function spawnDecal(x, y, z, radius = 4.5, colorHex = '#1c1816', duration = 12) {
    if (decals.length >= MAX_DECALS) decals.shift();
    decals.push({
      x, y: y + 0.08, z, radius: Math.max(1.2, radius),
      color: colorHex, life: duration, max: Math.max(0.5, duration),
      yaw: Math.random() * Math.PI * 2
    });
  }
  function spawnScorchDecal(x, y, z, radius = 4.2, colorHex = '#191412', duration = 28) {
    spawnDecal(x, y, z, radius, colorHex, duration);
  }
  function spawnWreckage(x, y, z, scale = 1, kind = 'wreck') {
    const s = Math.max(0.5, Math.min(2.5, Number(scale) || 1));
    if (wrecks.length >= MAX_WRECKS) wrecks.shift();
    wrecks.push({
      x, y: y + 0.35 * s, z, scale: s, kind,
      life: 55, max: 55,
      yaw: Math.random() * Math.PI * 2,
      pitch: (Math.random() - 0.5) * 0.45,
      roll: (Math.random() - 0.5) * 0.45,
      smokeTimer: Math.random() * 0.25
    });
    spawnDecal(x, y, z, s * 3.8, kind === 'radar' ? '#241a2e' : '#161312', 45);
  }
  function spawnDownwashPuff(x, y, z, surfaceKind = 'dust') {
    const colors = {
      water: '#c8f4ff',
      snow: '#e6f7ff',
      canyon: '#d89b6e',
      ash: '#b88464',
      roof: '#b8b0a0',
      dust: '#c2b498'
    };
    const hex = colors[surfaceKind] || colors.dust;
    for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4.5 + Math.random() * 5.5;
      const life = 0.42 + Math.random() * 0.24;
      pushSmoke({
        x: x + Math.cos(a) * 1.4,
        y: y + 0.25,
        z: z + Math.sin(a) * 1.4,
        vx: Math.cos(a) * spd,
        vy: 0.9 + Math.random() * 1.1,
        vz: Math.sin(a) * spd,
        life, max: life,
        size0: 0.85,
        size1: 3.1,
        color: hex
      });
    }
    if (surfaceKind === 'water' || surfaceKind === 'snow') {
      const a = Math.random() * Math.PI * 2;
      pushSprite({
        x: x + Math.cos(a) * 1.2,
        y: y + 0.3,
        z: z + Math.sin(a) * 1.2,
        vx: Math.cos(a) * 7,
        vy: 2.2 + Math.random() * 2,
        vz: Math.sin(a) * 7,
        life: 0.26, max: 0.26,
        size0: 0.9, size1: 0.2,
        color: hex,
        gravity: 10
      });
    }
  }
  function pushDownwashPuff(p) {
    if (downwashPuffs.length >= MAX_DOWNWASH) downwashPuffs.shift();
    downwashPuffs.push(p);
  }
  function pushDownwashRing(r) {
    if (downwashRings.length >= MAX_DOWNWASH_RINGS) downwashRings.shift();
    downwashRings.push(r);
  }
  function spawnDownwash(x, y, z, surfaceKind = 'dust', intensity = 1, windX = 0, windZ = 0) {
    if (disposed) return;
    const inten = Math.max(0.15, Math.min(2.2, Number.isFinite(intensity) ? intensity : 1));
    const wx = Number.isFinite(windX) ? windX : 0;
    const wz = Number.isFinite(windZ) ? windZ : 0;
    const kind = surfaceKind || 'dust';

    if (kind === 'water') {
      pushDownwashRing({
        x, y: y + 0.1, z,
        radius: 1.5,
        maxRadius: (7.5 + Math.random() * 2.5) * Math.min(1.5, 0.75 + inten * 0.45),
        life: 0.55,
        max: 0.55,
        color: '#cdf6ff'
      });
      const count = 4;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
        const spd = (5.5 + Math.random() * 4.5) * (0.7 + inten * 0.3);
        const life = 0.42 + Math.random() * 0.2;
        pushDownwashPuff({
          x: x + Math.cos(a) * 1.5,
          y: y + 0.22,
          z: z + Math.sin(a) * 1.5,
          vx: Math.cos(a) * spd + wx * 0.45,
          vy: 0.9 + Math.random() * 1.3,
          vz: Math.sin(a) * spd + wz * 0.45,
          swirl: 0,
          life, max: life,
          size0: 0.95 * (0.75 + inten * 0.25),
          size1: 2.75 * (0.75 + inten * 0.35),
          color: i % 2 ? '#e6fbff' : '#bceeff'
        });
      }
      return;
    }

    if (kind === 'snow') {
      pushDownwashRing({
        x, y: y + 0.12, z,
        radius: 1.8,
        maxRadius: 6.8 * Math.min(1.5, 0.75 + inten * 0.45),
        life: 0.62,
        max: 0.62,
        color: '#dff4ff'
      });
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = (4.2 + Math.random() * 4.6) * (0.7 + inten * 0.3);
        const life = 0.62 + Math.random() * 0.32;
        pushDownwashPuff({
          x: x + Math.cos(a) * 1.6,
          y: y + 0.3,
          z: z + Math.sin(a) * 1.6,
          vx: Math.cos(a) * spd + wx * 0.55,
          vy: 1.5 + Math.random() * 1.8,
          vz: Math.sin(a) * spd + wz * 0.55,
          swirl: (i % 2 ? 1 : -1) * 0.4,
          life, max: life,
          size0: 1.35 * (0.8 + inten * 0.25),
          size1: 4.3 * (0.8 + inten * 0.35),
          color: i % 2 ? '#eff9ff' : '#d5eefc'
        });
      }
      return;
    }

    const isCanyon = kind === 'canyon';
    const isAsh = kind === 'ash';
    const count = isAsh || isCanyon ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.7;
      const spd = (4.0 + Math.random() * 4.8) * (0.7 + inten * 0.3);
      const life = 0.56 + Math.random() * 0.32;
      const tang = isAsh ? 2.6 : 0;
      const colHex = isCanyon
        ? (i % 2 ? '#da955f' : '#c27b48')
        : isAsh
          ? (i % 2 ? '#786662' : '#c07a52')
          : (kind === 'roof' ? '#b8b0a0' : '#c4b496');
      pushDownwashPuff({
        x: x + Math.cos(a) * 1.4,
        y: y + 0.25,
        z: z + Math.sin(a) * 1.4,
        vx: Math.cos(a) * spd - Math.sin(a) * tang + wx * 0.5,
        vy: 1.1 + Math.random() * 1.4,
        vz: Math.sin(a) * spd + Math.cos(a) * tang + wz * 0.5,
        swirl: isAsh ? 1.8 : 0.35,
        life, max: life,
        size0: 1.1 * (0.75 + inten * 0.25),
        size1: 3.7 * (0.75 + inten * 0.35),
        color: colHex
      });
    }
  }
  function syncFlareMesh(time) {
    let fCount = 0;
    const pulse = 0.55 + 0.45 * Math.sin((Number.isFinite(time) ? time : 0) * 6.5);
    for (let i = 0; i < flares.length; i++) {
      const f = flares[i];
      if (f.life <= 0) continue;
      flares[fCount] = f;
      const t = 1 - f.life / f.max;
      const size = f.size0 + (f.size1 - f.size0) * t;
      const alphaCurve = Math.min(1, t * 5.0) * Math.max(0, 1 - t);
      dummy.position.set(f.x, f.y, f.z);
      dummy.quaternion.copy(lastCamQuat);
      dummy.scale.setScalar(Math.max(0.05, size));
      dummy.updateMatrix();
      flareMesh.setMatrixAt(fCount, dummy.matrix);
      flareMesh.setColorAt(
        fCount,
        color.set(f.color).multiplyScalar((0.35 + 0.65 * alphaCurve) * (f.locked ? (0.62 + 0.38 * pulse) : 1.0))
      );
      flarePhaseAttr.setX(fCount, t);
      fCount++;
    }
    flares.length = fCount;
    flareMesh.count = fCount;
    flareMesh.visible = fCount > 0;
    if (fCount) {
      flareMesh.instanceMatrix.needsUpdate = true;
      flarePhaseAttr.needsUpdate = true;
      if (flareMesh.instanceColor) flareMesh.instanceColor.needsUpdate = true;
    }
  }
  function updateFlares(dt = 0.016, time = 0, rescues = [], finalLocked = false, windX = 0, windZ = 0, quality = 'high') {
    if (disposed) return;
    if (typeof quality === 'string' && quality !== activeQuality) {
      setQuality(quality);
    }
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.25, dt)) : 0;
    const tNow = Number.isFinite(time) ? time : 0;
    const wx = Number.isFinite(windX) ? windX : 0;
    const wz = Number.isFinite(windZ) ? windZ : 0;
    const isLow = quality === 'low';
    const emitInterval = isLow ? 0.34 : 0.16;

    for (let i = 0; i < flares.length; i++) {
      const f = flares[i];
      f.life -= safeDt;
      if (f.life <= 0) continue;
      f.x += (f.vx + wx * 0.65) * safeDt;
      f.y += f.vy * safeDt;
      f.z += (f.vz + wz * 0.65) * safeDt;
      f.vx *= Math.max(0, 1 - safeDt * 1.2);
      f.vz *= Math.max(0, 1 - safeDt * 1.2);
    }

    if (Array.isArray(rescues)) {
      for (let i = 0; i < rescues.length; i++) {
        const r = rescues[i];
        if (!r || (r.status != null && r.status !== 'waiting')) continue;
        if (!Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
        const ry = Number.isFinite(r.y) ? r.y : 0;
        const locked = Boolean(r.locked || finalLocked);
        const prevT = flareTimers.get(i);
        const due = prevT == null || (tNow - prevT) >= emitInterval || tNow < prevT;
        if (due) {
          flareTimers.set(i, tNow);
          const colHex = locked
            ? ((i + Math.floor(tNow * 4)) % 2 ? '#ffae36' : '#ffc85c')
            : ((i + Math.floor(tNow * 4)) % 2 ? '#2ee896' : '#58ffc4');
          const life = isLow ? 0.95 : 1.35;
          if (flares.length >= MAX_FLARES) flares.shift();
          flares.push({
            x: r.x + (Math.random() - 0.5) * 0.45,
            y: ry + 0.75,
            z: r.z + (Math.random() - 0.5) * 0.45,
            vx: (Math.random() - 0.5) * 0.9 + wx * 0.35,
            vy: 2.6 + Math.random() * 1.4,
            vz: (Math.random() - 0.5) * 0.9 + wz * 0.35,
            life,
            max: life,
            size0: 0.78,
            size1: isLow ? 2.4 : 3.2,
            color: colHex,
            locked
          });
        }
      }
    }

    syncFlareMesh(tNow);
  }
  function spawnChainArc(x1, y1, z1, x2, y2, z2) {
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jitter = i === 0 || i === steps ? 0 : 1.1;
      pushSprite({
        x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter,
        y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter * 0.6,
        z: z1 + (z2 - z1) * t + (Math.random() - 0.5) * jitter,
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        vz: (Math.random() - 0.5) * 3,
        life: 0.18, max: 0.18,
        size0: i === 0 || i === steps ? 2.4 : 1.35,
        size1: 0.25,
        color: i % 2 ? '#aef8ff' : '#78f4ff',
        gravity: 0
      });
    }
    flashLight((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5, '#78f4ff', 32, 36, 0.18);
  }
  function spawnWaterSpray(x, y, z, big = false) {
    pushRing({
      x, y: y + 0.12, z, radius: big ? 2.2 : 1.2, maxRadius: big ? 16 : 9.5,
      life: big ? 0.65 : 0.45, max: big ? 0.65 : 0.45, color: '#d2f4fc'
    });
    const drops = big ? 12 : 7;
    for (let i = 0; i < drops; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 11 : 6.5) * (0.3 + Math.random() * 0.7);
      const life = 0.35 + Math.random() * 0.32;
      pushSprite({
        x: x + (Math.random() - 0.5) * 1.4,
        y: y + 0.4,
        z: z + (Math.random() - 0.5) * 1.4,
        vx: Math.cos(a) * spd,
        vy: (big ? 9 : 6) + Math.random() * 6,
        vz: Math.sin(a) * spd,
        life, max: life,
        size0: big ? 1.8 : 1.15,
        size1: 0.35,
        color: i % 2 ? '#e8fbff' : '#bfefff',
        gravity: 22
      });
    }
  }

  function spawnExplosion(x, y, z, big = false, kind = 'explosion', quality = 'high', reduceMotion = false) {
    const budget = getRenderQuality(quality);
    const scale = budget.burstScale * (reduceMotion ? 0.45 : 1);
    if (kind === 'rescue') {
      pushRing({ x, y: y + 0.4, z, radius: 1.5, maxRadius: 8.5, life: 0.45, max: 0.45, color: '#8effd2' });
      const sparks = Math.max(4, Math.round(12 * scale));
      for (let i = 0; i < sparks; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * 6;
        pushSprite({
          x, y, z, vx: Math.cos(a) * spd, vy: 5 + Math.random() * 7, vz: Math.sin(a) * spd,
          life: 0.45 + Math.random() * 0.25, max: 0.7, size0: 1.4, size1: 0.3,
          color: '#b8ffdf', gravity: 4
        });
      }
      flashLight(x, y + 2, z, '#7af5c6', 24, 34, 0.32);
      return;
    }

    if (kind === 'hit') {
      pushSprite({
        x, y, z, vx: 0, vy: 0, vz: 0, life: 0.14, max: 0.14,
        size0: 2.2, size1: 4.5, color: '#ff9c6e', gravity: 0
      });
      const sparks = Math.max(3, Math.round(8 * scale));
      for (let i = 0; i < sparks; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 6 + Math.random() * 11;
        pushSprite({
          x, y, z, vx: Math.cos(a) * spd, vy: (Math.random() - 0.3) * 8, vz: Math.sin(a) * spd,
          life: 0.2 + Math.random() * 0.2, max: 0.4, size0: 1.1, size1: 0.15,
          color: '#ffd08e', gravity: 10
        });
      }
      flashLight(x, y, z, '#ff7744', 22, 28, 0.16);
      return;
    }

    // Core fireball + expanding shockwave ring + smoke + hot sparks + tumbling shrapnel
    const coreSize = big ? 13.5 : 7.0;
    pushSprite({
      x, y, z, vx: 0, vy: 1.5, vz: 0, life: big ? 0.44 : 0.28, max: big ? 0.44 : 0.28,
      size0: coreSize * 0.35, size1: coreSize, color: '#fff3c4', gravity: -1, flipbook: true
    });
    pushRing({
      x, y, z, radius: big ? 2.5 : 1.2, maxRadius: big ? 23 : 11.5,
      life: big ? 0.56 : 0.36, max: big ? 0.56 : 0.36, color: big ? '#ffb86b' : '#ff9854'
    });
    if (big) {
      pushRing({
        x, y: y + 0.3, z, radius: 1.4, maxRadius: 14,
        life: 0.38, max: 0.38, color: '#fff0bd'
      });
    }

    const fireballs = Math.max(4, Math.round((big ? 18 : 9) * scale));
    for (let i = 0; i < fireballs; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 16 : 9) * (0.25 + Math.random() * 0.85);
      const life = 0.28 + Math.random() * (big ? 0.45 : 0.25);
      pushSprite({
        x: x + (Math.random() - 0.5) * 2, y: y + (Math.random() - 0.5) * 1.5, z: z + (Math.random() - 0.5) * 2,
        vx: Math.cos(a) * spd, vy: (Math.random() - 0.2) * (big ? 11 : 6), vz: Math.sin(a) * spd,
        life, max: life, size0: big ? 4.4 : 2.6, size1: 0.4,
        color: Math.random() > 0.35 ? '#ff9f4d' : '#ff5f3d', gravity: 3, flipbook: true
      });
    }

    const debrisCount = Math.max(3, Math.round((big ? 12 : 6) * scale));
    for (let i = 0; i < debrisCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 18 : 11) * (0.4 + Math.random() * 0.8);
      const life = 0.45 + Math.random() * (big ? 0.65 : 0.4);
      pushDebris({
        x, y, z,
        vx: Math.cos(a) * spd, vy: 5 + Math.random() * (big ? 14 : 9), vz: Math.sin(a) * spd,
        rx: Math.random() * 6, ry: Math.random() * 6, spin: (Math.random() - 0.5) * 14,
        life, max: life, size: big ? (0.85 + Math.random() * 0.75) : (0.55 + Math.random() * 0.45),
        color: Math.random() > 0.4 ? '#ff9955' : '#4f5866', gravity: 24
      });
    }

    const smokeCount = Math.max(3, Math.round((big ? 14 : 6) * scale));
    for (let i = 0; i < smokeCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (big ? 8 : 4.5) * Math.random();
      const life = 0.7 + Math.random() * (big ? 1.1 : 0.65);
      pushSmoke({
        x: x + (Math.random() - 0.5) * 2.2, y, z: z + (Math.random() - 0.5) * 2.2,
        vx: Math.cos(a) * spd, vy: 2.5 + Math.random() * 4.5, vz: Math.sin(a) * spd,
        life, max: life, size0: big ? 2.8 : 1.7, size1: big ? 8.5 : 4.8,
        color: big ? '#3e3842' : '#4a525e'
      });
    }

    flashLight(x, y, z, '#ff944d', big ? 68 : 42, big ? 72 : 46, big ? 0.48 : 0.28);
    spawnHeatShimmer(x, y + 0.5, z, big ? 4.4 : 2.5, big ? 0.65 : 0.42);
  }

  function spawnMuzzle(x, y, z, angle, hex = '#9fffe4', isRocket = false) {
    const fx = x + Math.sin(angle) * 2.5;
    const fz = z - Math.cos(angle) * 2.5;
    pushSprite({
      x: fx, y, z: fz, vx: Math.sin(angle) * 6, vy: 0, vz: -Math.cos(angle) * 6,
      life: isRocket ? 0.16 : 0.09, max: isRocket ? 0.16 : 0.09,
      size0: isRocket ? 3.4 : 1.9, size1: isRocket ? 1.2 : 0.6,
      color: hex, gravity: 0
    });
    if (isRocket) {
      pushSmoke({
        x: fx, y, z: fz, vx: -Math.sin(angle) * 4, vy: 1.2, vz: Math.cos(angle) * 4,
        life: 0.45, max: 0.45, size0: 1.0, size1: 3.4, color: '#a8b6c4'
      });
      flashLight(fx, y, fz, '#ffad66', 28, 32, 0.16);
    }
  }

  function spawnRocketTrail(x, y, z, quality = 'high', sam = false) {
    if (quality === 'low' && Math.random() > 0.5) return;
    pushSprite({
      x, y, z, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, vz: (Math.random() - 0.5) * 1.5,
      life: 0.16, max: 0.16, size0: sam ? 1.85 : 1.45, size1: 0.25, color: sam ? '#ff5944' : '#ffbb6b', gravity: 0
    });
    pushSmoke({
      x, y, z, vx: (Math.random() - 0.5) * 1.2, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 1.2,
      life: sam ? 0.54 : 0.42, max: sam ? 0.54 : 0.42, size0: sam ? 1.05 : 0.85, size1: sam ? 3.2 : 2.7, color: sam ? '#6c494e' : '#8f9cab'
    });
  }

  function spawnScrape(x, y, z, hex = '#ffd485') {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 10;
      pushSprite({
        x, y, z, vx: Math.cos(a) * spd, vy: 1 + Math.random() * 6, vz: Math.sin(a) * spd,
        life: 0.22 + Math.random() * 0.15, max: 0.37, size0: 0.9, size1: 0.15,
        color: hex, gravity: 14
      });
    }
  }

  function spawnEvade(x, y, z) {
    pushRing({ x, y, z, radius: 1.8, maxRadius: 8.5, life: 0.34, max: 0.34, color: '#7eefff' });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      pushSprite({
        x, y, z, vx: Math.cos(a) * 11, vy: (Math.random() - 0.3) * 4, vz: Math.sin(a) * 11,
        life: 0.28, max: 0.28, size0: 1.5, size1: 0.2, color: '#8df4ff', gravity: 2
      });
    }
    flashLight(x, y, z, '#7eefff', 26, 36, 0.22);
  }

  function spawnFlare(x, y, z, angle = 0) {
    pushRing({ x, y, z, radius: 2.0, maxRadius: 22, life: 0.46, max: 0.46, color: '#ffe5a3' });
    const bx = -Math.sin(angle), bz = Math.cos(angle);
    const rx = Math.cos(angle), rz = Math.sin(angle);
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const spread = 8 + (i >> 1) * 4.5;
      const vx = bx * 9 + rx * side * spread;
      const vz = bz * 9 + rz * side * spread;
      const vy = 2 + (i >> 1) * 1.4;
      pushSprite({
        x, y, z, vx, vy, vz, life: 0.65, max: 0.65, size0: 2.7, size1: 0.4, color: '#fff1b5', gravity: 8
      });
      pushSmoke({
        x, y, z, vx: vx * 0.55, vy: 1.5, vz: vz * 0.55, life: 0.85, max: 0.85, size0: 1.2, size1: 3.6, color: '#d5e4ee'
      });
      pushDebris({
        x, y, z, vx, vy: vy + 3, vz, rx: i, ry: i * 0.5, spin: 12,
        life: 0.65, max: 0.65, size: 0.72, color: '#ffe89c', gravity: 14
      });
    }
    flashLight(x, y + 1, z, '#ffe69e', 56, 60, 0.34);
    spawnHeatShimmer(x, y, z, 3.0, 0.48);
  }

  function spawnWingmateOrder(x, y, z) {
    pushRing({ x, y: y + 0.3, z, radius: 1.6, maxRadius: 12.5, life: 0.4, max: 0.4, color: '#8fffd8' });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      pushSprite({
        x, y, z, vx: Math.cos(a) * 9, vy: 3, vz: Math.sin(a) * 9,
        life: 0.32, max: 0.32, size0: 1.6, size1: 0.25, color: '#a8ffdf', gravity: 1
      });
    }
    flashLight(x, y + 1, z, '#80ffce', 34, 42, 0.25);
  }

  function spawnDamageSmoke(x, y, z, intensity = 1) {
    const s = Math.max(0.5, Math.min(1.8, intensity));
    pushSmoke({
      x: x + (Math.random() - 0.5) * 0.8,
      y: y + (Math.random() - 0.5) * 0.4,
      z: z + (Math.random() - 0.5) * 0.8,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 1.8 + Math.random() * 2.4,
      vz: (Math.random() - 0.5) * 2.2,
      life: 0.65 + Math.random() * 0.45,
      max: 1.1,
      size0: 1.15 * s,
      size1: 3.9 * s,
      color: s > 1.35 ? '#1c2026' : '#2b3038'
    });
    if (Math.random() < 0.42 * s) {
      pushSprite({
        x, y, z,
        vx: (Math.random() - 0.5) * 4.8,
        vy: 1.5 + Math.random() * 3.8,
        vz: (Math.random() - 0.5) * 4.8,
        life: 0.22 + Math.random() * 0.16,
        max: 0.38,
        size0: 0.95 * s,
        size1: 0.16,
        color: s > 1.35 ? '#ff5f3d' : '#ff9447',
        gravity: 9
      });
    }
    if (s > 1.35 && Math.random() < 0.5) {
      pushDebris({
        x, y, z,
        vx: (Math.random() - 0.5) * 7,
        vy: -1 + Math.random() * 4,
        vz: (Math.random() - 0.5) * 7,
        rx: x, ry: z, spin: 14,
        life: 0.32, max: 0.32, size: 0.28, color: '#ffae52', gravity: 16
      });
    }
  }

  function spawnRetardant(x, y, z, radius = 24) {
    pushRing({ x, y: Math.max(1.5, y - 2.2), z, radius: 2.2, maxRadius: Math.min(28, radius), life: 0.62, max: 0.62, color: '#8ef5ff' });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 6 + Math.random() * 14;
      pushSmoke({
        x: x + Math.cos(a) * 1.4,
        y: y - 0.5 + (Math.random() - 0.5) * 1.2,
        z: z + Math.sin(a) * 1.4,
        vx: Math.cos(a) * spd,
        vy: -3.2 + Math.random() * 2.2,
        vz: Math.sin(a) * spd,
        life: 0.85 + Math.random() * 0.45,
        max: 1.3,
        size0: 2.2,
        size1: 7.4,
        color: i % 2 ? '#c4f7ff' : '#8ee2f5'
      });
    }
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 11;
      pushSprite({
        x, y, z,
        vx: Math.cos(a) * spd,
        vy: -2 + Math.random() * 4,
        vz: Math.sin(a) * spd,
        life: 0.34 + Math.random() * 0.2,
        max: 0.54,
        size0: 1.9,
        size1: 0.35,
        color: '#b8fbff',
        gravity: 5
      });
    }
    flashLight(x, y, z, '#7eefff', 44, 52, 0.36);
  }

  function spawnHardpointBreak(x, y, z) {
    pushRing({ x, y, z, radius: 1.5, maxRadius: 15, life: 0.45, max: 0.45, color: '#ffe08a' });
    pushSprite({
      x, y, z, vx: 0, vy: 1, vz: 0, life: 0.32, max: 0.32,
      size0: 3.6, size1: 9.2, color: '#fff4cf', gravity: 0
    });
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 10 + Math.random() * 14;
      pushSprite({
        x, y, z,
        vx: Math.cos(a) * spd,
        vy: 2 + Math.random() * 10,
        vz: Math.sin(a) * spd,
        life: 0.3 + Math.random() * 0.25,
        max: 0.55,
        size0: 1.5,
        size1: 0.2,
        color: i % 2 ? '#ffd27a' : '#7ef4ff',
        gravity: 12
      });
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 9 + Math.random() * 12;
      pushDebris({
        x, y, z,
        vx: Math.cos(a) * spd,
        vy: 5 + Math.random() * 11,
        vz: Math.sin(a) * spd,
        rx: i, ry: i * 0.8, spin: (Math.random() - 0.5) * 16,
        life: 0.6 + Math.random() * 0.45, max: 1.05,
        size: 0.72 + Math.random() * 0.5,
        color: i % 2 ? '#ffaa58' : '#586474',
        gravity: 22
      });
    }
    flashLight(x, y, z, '#ffd178', 58, 60, 0.38);
  }

  function spawnRicochet(x, y, z, color = '#9ee2ff') {
    pushRing({ x, y, z, radius: 0.7, maxRadius: 4.8, life: 0.22, max: 0.22, color });
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 12 + Math.random() * 14;
      pushSprite({
        x, y, z, vx: Math.cos(a) * spd, vy: 2 + Math.random() * 7, vz: Math.sin(a) * spd,
        life: 0.16 + Math.random() * 0.12, max: 0.28, size0: 0.95, size1: 0.12,
        color, gravity: 12
      });
    }
  }

  function spawnShockwave(x, y, z, color = '#7fe7ff', maxRadius = 28) {
    const sy = y ?? 18;
    let merged = false;
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i];
      if (!r.rx && r.max - r.life <= 0.025 && Math.hypot(r.x - x, r.z - z) < 1.5 && Math.abs(r.y - sy) < 2.5) {
        r.maxRadius = Math.max(r.maxRadius, maxRadius);
        r.life = r.max = Math.max(r.max, 0.52);
        r.color = color;
        merged = true;
        break;
      }
    }
    if (!merged) {
      pushRing({ x, y: sy, z, radius: 2.2, maxRadius, life: 0.56, max: 0.56, color });
    }
    const burstCount = merged ? 8 : (maxRadius >= 28 ? 16 : 12);
    for (let i = 0; i < burstCount; i++) {
      const a = (i / burstCount) * Math.PI * 2;
      const spd = Math.max(8, maxRadius * 0.55);
      pushSprite({
        x, y: sy, z, vx: Math.cos(a) * spd, vy: (Math.random() - 0.5) * 3.5, vz: Math.sin(a) * spd,
        life: 0.38, max: 0.38, size0: maxRadius >= 28 ? 2.3 : 1.9, size1: 0.3, color, gravity: 0
      });
    }
    if (!merged) flashLight(x, sy, z, color, maxRadius >= 30 ? 74 : 48, Math.max(44, maxRadius * 1.6), 0.38);
  }

  function spawnBossChainReaction(x, y, z, radius = 9.5, reduceMotion = false) {
    const sy = y ?? 18;
    spawnExplosion(x, sy, z, true, 'explosion', activeQuality, reduceMotion);
    pushRing({ x, y: sy, z, radius: 3.0, maxRadius: 46, life: 0.68, max: 0.68, color: '#ffe49e' });
    pushRing({ x, y: sy, z, radius: 2.2, maxRadius: 38, life: 0.56, max: 0.56, color: '#88f3ff', rx: 0.86, ry: 0.5, rz: -0.45 });
    flashLight(x, sy + 1, z, '#ffcb74', 110, 96, 0.72);
    if (reduceMotion) return;
    const offsets = [
      [0.14, 0.75, 0.3, -0.55, '#ff9d4a'],
      [0.28, -0.82, 0.5, 0.45, '#7ef4ff'],
      [0.44, 0.45, -0.2, 0.78, '#ff7842'],
      [0.62, -0.55, 0.7, -0.68, '#ffd478'],
      [0.82, 0.0, 0.4, 0.0, '#fff0ba'],
    ];
    for (const [delay, ox, oy, oz, col] of offsets) {
      if (delayedBursts.length >= 24) delayedBursts.shift();
      delayedBursts.push({
        delay,
        x: x + ox * radius,
        y: sy + oy * 3.5,
        z: z + oz * radius,
        big: delay > 0.7,
        color: col,
      });
    }
  }

  function spawnFirework(x, y, z, palette = 'sunbird') {
    const sy = y ?? 32;
    const schemes = {
      sunbird: ['#ffe28a', '#ff9c42', '#fff6d8'],
      bluejay: ['#6ef2ff', '#7affd4', '#d8fcff'],
      starlight: ['#ff78a2', '#ffd670', '#c48eff'],
    };
    const cols = schemes[palette] || schemes.sunbird;
    pushRing({ x, y: sy, z, radius: 1.2, maxRadius: 15, life: 0.52, max: 0.52, color: cols[0], rx: 0.55, ry: Math.random() * Math.PI, rz: 0.3 });
    pushSprite({ x, y: sy, z, vx: 0, vy: 0.5, vz: 0, life: 0.24, max: 0.24, size0: 2.4, size1: 7.2, color: cols[2], gravity: 0 });
    const count = activeQuality === 'low' ? 14 : 26;
    for (let i = 0; i < count; i++) {
      const phi = Math.acos(1 - 2 * ((i + 0.5) / count));
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const spd = 11 + Math.random() * 7;
      const vx = Math.sin(phi) * Math.cos(theta) * spd;
      const vy = Math.cos(phi) * spd * 0.85 + 3.2;
      const vz = Math.sin(phi) * Math.sin(theta) * spd;
      const life = 0.85 + Math.random() * 0.55;
      pushSprite({
        x, y: sy, z, vx, vy, vz, life, max: life,
        size0: 1.9, size1: 0.22, color: cols[i % cols.length], gravity: 7.2
      });
      if (i % 3 === 0) {
        pushDebris({
          x, y: sy, z, vx: vx * 0.85, vy: vy * 0.85, vz: vz * 0.85,
          rx: i, ry: i * 0.7, spin: 12, life: life * 0.9, max: life * 0.9,
          size: 0.32, color: cols[(i + 1) % cols.length], gravity: 8.5
        });
      }
    }
    pushSmoke({
      x, y: sy, z, vx: 0, vy: 1.4, vz: 0, life: 1.2, max: 1.2,
      size0: 2.5, size1: 9.5, color: '#394658'
    });
    flashLight(x, sy, z, cols[0], 54, 78, 0.52);
  }

  function spawnRescueFlare(x, y, z, locked = false) {
    const col = locked ? '#ffb570' : '#7bffc8';
    const smokeCol = locked ? '#6e5245' : '#8fd6c6';
    pushSprite({
      x: x + (Math.random() - 0.5) * 0.6, y: y + 1.1, z: z + (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 0.9, vy: 3.4 + Math.random() * 1.8, vz: (Math.random() - 0.5) * 0.9,
      life: 0.55, max: 0.55, size0: 1.1, size1: 0.28, color: col, gravity: -0.8
    });
    pushSmoke({
      x: x + (Math.random() - 0.5) * 0.8, y: y + 1.5, z: z + (Math.random() - 0.5) * 0.8,
      vx: (Math.random() - 0.5) * 1.4, vy: 2.8 + Math.random() * 1.6, vz: (Math.random() - 0.5) * 1.4,
      life: 0.95, max: 0.95, size0: 0.95, size1: 3.1, color: smokeCol
    });
  }

  function spawnHardpointDamage(x, y, z) {
    pushSmoke({
      x: x + (Math.random() - 0.5) * 0.5, y, z: z + (Math.random() - 0.5) * 0.5,
      vx: (Math.random() - 0.5) * 2.5, vy: 2 + Math.random() * 2, vz: (Math.random() - 0.5) * 2.5,
      life: 0.6, max: 0.6, size0: 1.0, size1: 3.2, color: '#242933'
    });
    if (Math.random() < 0.65) {
      pushSprite({
        x, y, z,
        vx: (Math.random() - 0.5) * 7, vy: (Math.random() - 0.2) * 6, vz: (Math.random() - 0.5) * 7,
        life: 0.16, max: 0.16, size0: 1.1, size1: 0.18,
        color: Math.random() > 0.45 ? '#84f3ff' : '#ffd27a', gravity: 10
      });
    }
  }

  function setLighting({ sunDir, sunColor, skyColor, groundColor, groundY, underGlowColor, underGlowIntensity, quality: nextQuality } = {}) {
    if (sunDir) {
      if (sunDir.isVector3) lightingUniforms.uSunDir.value.copy(sunDir).normalize();
      else if (Array.isArray(sunDir)) lightingUniforms.uSunDir.value.set(sunDir[0], sunDir[1], sunDir[2]).normalize();
    }
    if (sunColor) lightingUniforms.uSunColor.value.set(sunColor);
    if (skyColor) lightingUniforms.uSkyColor.value.set(skyColor);
    if (groundColor) lightingUniforms.uGroundColor.value.set(groundColor);
    if (Number.isFinite(groundY)) lightingUniforms.uGroundY.value = groundY;
    if (underGlowColor) lightingUniforms.uUnderGlowColor.value.set(underGlowColor);
    if (Number.isFinite(underGlowIntensity)) lightingUniforms.uUnderGlowIntensity.value = Math.max(0, underGlowIntensity);
    if (typeof nextQuality === 'string') setQuality(nextQuality);
  }

  function update(dt, camera, nextQuality) {
    if (disposed) return;
    if (typeof nextQuality === 'string' && nextQuality !== activeQuality) setQuality(nextQuality);
    lightingUniforms.uTime.value += dt;
    if (delayedBursts.length && dt > 0) {
      let keep = 0;
      for (let i = 0; i < delayedBursts.length; i++) {
        const b = delayedBursts[i];
        b.delay -= dt;
        if (b.delay <= 0) {
          spawnExplosion(b.x, b.y, b.z, b.big, 'explosion', activeQuality, false);
          spawnShockwave(b.x, b.y, b.z, b.color, b.big ? 38 : 20);
        } else {
          delayedBursts[keep++] = b;
        }
      }
      delayedBursts.length = keep;
    }
    for (const slot of lights) {
      if (slot.life <= 0) continue;
      slot.life = Math.max(0, slot.life - dt);
      const t = slot.life / slot.max;
      slot.light.intensity = slot.baseIntensity * t * t;
    }

    const camQuat = camera.quaternion;
    lastCamQuat.copy(camQuat);
    let sCount = 0;
    for (let i = 0; i < sprites.length; i++) {
      const p = sprites[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      sprites[sCount] = p;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vy -= dt * (p.gravity ?? 0);
      const t = 1 - p.life / p.max;
      const size = p.size0 + (p.size1 - p.size0) * t;
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(camQuat);
      dummy.scale.setScalar(Math.max(0.01, size));
      dummy.updateMatrix();
      spriteMesh.setMatrixAt(sCount, dummy.matrix);
      spriteMesh.setColorAt(sCount, color.set(p.color).multiplyScalar(Math.max(0, 1 - t * 0.85)));
      spritePhaseAttr.setX(sCount, p.flipbook ? t : -1.0);
      sCount++;
    }
    sprites.length = sCount;
    spriteMesh.count = sCount;
    spriteMesh.visible = sCount > 0;
    if (sCount) {
      spriteMesh.instanceMatrix.needsUpdate = true;
      spritePhaseAttr.needsUpdate = true;
      if (spriteMesh.instanceColor) spriteMesh.instanceColor.needsUpdate = true;
    }

    let kCount = 0;
    for (let i = 0; i < smokes.length; i++) {
      const p = smokes[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      smokes[kCount] = p;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.vx *= Math.max(0, 1 - dt * 1.4);
      p.vz *= Math.max(0, 1 - dt * 1.4);
      const t = 1 - p.life / p.max;
      const size = p.size0 + (p.size1 - p.size0) * t;
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(camQuat);
      dummy.scale.setScalar(Math.max(0.01, size));
      dummy.updateMatrix();
      smokeMesh.setMatrixAt(kCount, dummy.matrix);
      smokeMesh.setColorAt(kCount, color.set(p.color).multiplyScalar(Math.max(0, 1 - t)));
      smokePhaseAttr.setX(kCount, t);
      kCount++;
    }
    smokes.length = kCount;
    smokeMesh.count = kCount;
    smokeMesh.visible = kCount > 0;
    if (kCount) {
      smokeMesh.instanceMatrix.needsUpdate = true;
      smokePhaseAttr.needsUpdate = true;
      if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;
    }

    let rCount = 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) continue;
      rings[rCount] = r;
      const t = 1 - r.life / r.max;
      const rad = r.radius + (r.maxRadius - r.radius) * (1 - (1 - t) * (1 - t));
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(r.rx || 0, r.ry || 0, r.rz || 0);
      dummy.scale.set(rad, 1, rad);
      dummy.updateMatrix();
      ringMesh.setMatrixAt(rCount, dummy.matrix);
      ringMesh.setColorAt(rCount, color.set(r.color).multiplyScalar(Math.max(0, 1 - t)));
      rCount++;
    }
    rings.length = rCount;
    ringMesh.count = rCount;
    ringMesh.visible = rCount > 0;
    if (rCount) {
      ringMesh.instanceMatrix.needsUpdate = true;
      if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    }

    let dCount = 0;
    for (let i = 0; i < debris.length; i++) {
      const d = debris[i];
      d.life -= dt;
      if (d.life <= 0) continue;
      debris[dCount] = d;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      d.vy -= dt * (d.gravity ?? 20);
      d.rx += dt * d.spin;
      d.ry += dt * d.spin * 0.7;
      const fade = Math.min(1, (d.life / d.max) * 2.2);
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(d.rx, d.ry, 0);
      dummy.scale.setScalar(Math.max(0.05, d.size * fade));
      dummy.updateMatrix();
      debrisMesh.setMatrixAt(dCount, dummy.matrix);
      debrisMesh.setColorAt(dCount, color.set(d.color).multiplyScalar(0.35 + 0.65 * (d.life / d.max)));
      dCount++;
    }
    debris.length = dCount;
    debrisMesh.count = dCount;
    debrisMesh.visible = dCount > 0;
    if (dCount) {
      debrisMesh.instanceMatrix.needsUpdate = true;
      if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true;
    }
    let decCount = 0;
    for (let i = 0; i < decals.length; i++) {
      const dec = decals[i];
      dec.life -= dt;
      if (dec.life <= 0) continue;
      decals[decCount] = dec;
      const fade = Math.min(1, (dec.life / dec.max) * 2.4);
      dummy.position.set(dec.x, dec.y, dec.z);
      dummy.rotation.set(0, dec.yaw, 0);
      dummy.scale.set(dec.radius * 2, 1, dec.radius * 2);
      dummy.updateMatrix();
      decalMesh.setMatrixAt(decCount, dummy.matrix);
      decalMesh.setColorAt(decCount, color.set(dec.color).multiplyScalar(0.35 + 0.65 * fade));
      decCount++;
    }
    decals.length = decCount;
    decalMesh.count = decCount;
    decalMesh.visible = decCount > 0;
    if (decCount) {
      decalMesh.instanceMatrix.needsUpdate = true;
      if (decalMesh.instanceColor) decalMesh.instanceColor.needsUpdate = true;
    }

    let wCount = 0;
    for (let i = 0; i < wrecks.length; i++) {
      const w = wrecks[i];
      w.life -= dt;
      if (w.life <= 0) continue;
      wrecks[wCount] = w;
      w.smokeTimer -= dt;
      if (w.smokeTimer <= 0 && smokes.length < MAX_SMOKE - 8) {
        w.smokeTimer = 0.35 + Math.random() * 0.25;
        pushSmoke({
          x: w.x + (Math.random() - 0.5) * 0.8 * w.scale,
          y: w.y + 0.3 * w.scale,
          z: w.z + (Math.random() - 0.5) * 0.8 * w.scale,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 1.8 + Math.random() * 1.8,
          vz: (Math.random() - 0.5) * 1.4,
          life: 0.75 + Math.random() * 0.4, max: 1.15,
          size0: 0.85 * w.scale,
          size1: 2.9 * w.scale,
          color: w.kind === 'radar' ? '#362d42' : '#2c2f36'
        });
      }
      const fade = Math.min(1, w.life / 4);
      dummy.position.set(w.x, w.y - (1 - fade) * 0.5, w.z);
      dummy.rotation.set(w.pitch, w.yaw, w.roll);
      dummy.scale.set(w.scale * 1.4, Math.max(0.05, w.scale * 0.55 * fade), w.scale * 1.1);
      dummy.updateMatrix();
      wreckMesh.setMatrixAt(wCount, dummy.matrix);
      wreckMesh.setColorAt(wCount, color.set(w.kind === 'boss' ? '#2a2224' : w.kind === 'radar' ? '#2d2838' : '#262428'));
      wCount++;
    }
    wrecks.length = wCount;
    wreckMesh.count = wCount;
    wreckMesh.visible = wCount > 0;
    if (wCount) {
      wreckMesh.instanceMatrix.needsUpdate = true;
      if (wreckMesh.instanceColor) wreckMesh.instanceColor.needsUpdate = true;
    }

    if (heatMesh) {
      let hCount = 0;
      for (let i = 0; i < heats.length; i++) {
        const h = heats[i];
        h.life -= dt;
        if (h.life <= 0) continue;
        heats[hCount] = h;
        h.y += h.vy * dt;
        const t = 1 - h.life / h.max;
        const s = h.scale * (0.75 + t * 0.7);
        dummy.position.set(h.x, h.y, h.z);
        dummy.quaternion.copy(camQuat);
        dummy.scale.set(s, s * 1.25, s);
        dummy.updateMatrix();
        heatMesh.setMatrixAt(hCount, dummy.matrix);
        heatMesh.setColorAt(hCount, color.setRGB(Math.sin(t * Math.PI), 0, 0));
        hCount++;
      }
      heats.length = hCount;
      heatMesh.count = hCount;
      heatMesh.visible = hCount > 0;
      if (hCount) {
        heatMesh.instanceMatrix.needsUpdate = true;
        if (heatMesh.instanceColor) heatMesh.instanceColor.needsUpdate = true;
      }
    }

    let dwCount = 0;
    for (let i = 0; i < downwashPuffs.length; i++) {
      const p = downwashPuffs[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      downwashPuffs[dwCount] = p;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.swirl) {
        const sx = -p.vz * p.swirl * dt;
        const sz = p.vx * p.swirl * dt;
        p.vx += sx;
        p.vz += sz;
      }
      p.vx *= Math.max(0, 1 - dt * 1.6);
      p.vz *= Math.max(0, 1 - dt * 1.6);
      const t = 1 - p.life / p.max;
      const size = p.size0 + (p.size1 - p.size0) * t;
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.copy(camQuat);
      dummy.scale.setScalar(Math.max(0.05, size));
      dummy.updateMatrix();
      downwashMesh.setMatrixAt(dwCount, dummy.matrix);
      downwashMesh.setColorAt(dwCount, color.set(p.color).multiplyScalar(Math.max(0, 1 - t)));
      downwashPhaseAttr.setX(dwCount, t);
      dwCount++;
    }
    downwashPuffs.length = dwCount;
    downwashMesh.count = dwCount;
    downwashMesh.visible = dwCount > 0;
    if (dwCount) {
      downwashMesh.instanceMatrix.needsUpdate = true;
      downwashPhaseAttr.needsUpdate = true;
      if (downwashMesh.instanceColor) downwashMesh.instanceColor.needsUpdate = true;
    }

    let dwrCount = 0;
    for (let i = 0; i < downwashRings.length; i++) {
      const r = downwashRings[i];
      r.life -= dt;
      if (r.life <= 0) continue;
      downwashRings[dwrCount] = r;
      const t = 1 - r.life / r.max;
      const rad = r.radius + (r.maxRadius - r.radius) * (1 - (1 - t) * (1 - t));
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(r.rx || 0, r.ry || 0, r.rz || 0);
      dummy.scale.set(rad, 1, rad);
      dummy.updateMatrix();
      downwashRingMesh.setMatrixAt(dwrCount, dummy.matrix);
      downwashRingMesh.setColorAt(dwrCount, color.set(r.color).multiplyScalar(Math.max(0, 1 - t)));
      dwrCount++;
    }
    downwashRings.length = dwrCount;
    downwashRingMesh.count = dwrCount;
    downwashRingMesh.visible = dwrCount > 0;
    if (dwrCount) {
      downwashRingMesh.instanceMatrix.needsUpdate = true;
      if (downwashRingMesh.instanceColor) downwashRingMesh.instanceColor.needsUpdate = true;
    }

    if (flares.length) {
      syncFlareMesh(lightingUniforms.uTime.value);
    }
  }

  function clear() {
    sprites.length = smokes.length = rings.length = debris.length = decals.length = wrecks.length = heats.length = downwashPuffs.length = downwashRings.length = flares.length = delayedBursts.length = 0;
    flareTimers.clear();
    spriteMesh.count = smokeMesh.count = ringMesh.count = debrisMesh.count = decalMesh.count = wreckMesh.count = downwashMesh.count = downwashRingMesh.count = flareMesh.count = 0;
    spriteMesh.visible = smokeMesh.visible = ringMesh.visible = debrisMesh.visible = decalMesh.visible = wreckMesh.visible = downwashMesh.visible = downwashRingMesh.visible = flareMesh.visible = false;
    if (heatMesh) {
      heatMesh.count = 0;
      heatMesh.visible = false;
    }
    for (const slot of lights) { slot.life = 0; slot.light.intensity = 0; }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const cancel of flipbookCancelers) cancel();
    flipbookCancelers.length = 0;
    for (const img of flipbookImages) {
      img.onload = null;
      img.onerror = null;
    }
    flipbookImages.length = 0;
    for (const entry of Object.values(flipbookTargets)) {
      if (entry.mat?.uniforms) {
        entry.mat.uniforms.uUse6Way.value = 0.0;
        entry.mat.uniforms.uFlipCol.value = null;
        entry.mat.uniforms.uFlipPos.value = null;
        entry.mat.uniforms.uFlipNeg.value = null;
      }
      for (const tex of entry.textures) tex.dispose();
      entry.textures.length = 0;
      entry.ready = false;
    }
    clear();
    for (const slot of lights) slot.light.removeFromParent();
    lights.length = 0;
    for (const m of [spriteMesh, smokeMesh, ringMesh, debrisMesh, decalMesh, wreckMesh, heatMesh, downwashMesh, downwashRingMesh, flareMesh]) m?.dispose();
    quadGeo.dispose();
    spriteGeo.dispose();
    smokeGeo.dispose();
    downwashGeo.dispose();
    flareGeo.dispose();
    ringGeo.dispose();
    debrisGeo.dispose();
    decalGeo.dispose();
    wreckGeo.dispose();
    spriteMat.dispose();
    smokeMat.dispose();
    ringMat.dispose();
    debrisMat.dispose();
    decalMat.dispose();
    wreckMat.dispose();
    downwashMat.dispose();
    downwashRingMat.dispose();
    flareMat.dispose();
    heatMat?.dispose();
    glowTex?.dispose();
    smokeTex?.dispose();
    smokeNormTex?.dispose();
    decalTex?.dispose();
    group.removeFromParent();
    heatGroup.removeFromParent();
    decalGroup.removeFromParent();
    wreckGroup.removeFromParent();
    downwashGroup.removeFromParent();
    flareGroup.removeFromParent();
  }

  return {
    group,
    heatGroup,
    decalGroup,
    wreckGroup,
    downwashGroup,
    flareGroup,
    lightingUniforms,
    flipbooksReady,
    setQuality,
    setLighting,
    spawnExplosion,
    spawnMuzzle,
    spawnRocketTrail,
    spawnScrape,
    spawnEvade,
    spawnFlare,
    spawnWingmateOrder,
    spawnDamageSmoke,
    spawnRetardant,
    spawnHardpointBreak,
    spawnRicochet,
    spawnShockwave,
    spawnBossChainReaction,
    spawnFirework,
    spawnRescueFlare,
    spawnHardpointDamage,
    spawnDecal,
    spawnScorchDecal,
    spawnWaterSpray,
    spawnWreckage,
    spawnDownwashPuff,
    spawnDownwash,
    updateFlares,
    spawnChainArc,
    spawnHeatShimmer,
    flashLight,
    update,
    clear,
    dispose
  };
}

export const createVfx = createVfxManager;
