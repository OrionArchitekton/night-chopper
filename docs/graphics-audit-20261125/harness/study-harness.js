import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const canvas = document.getElementById('study-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setSize(1280, 720, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
const texLoader = new THREE.TextureLoader();
const glbLoader = new GLTFLoader();
let activeScene = null;
let activeCamera = null;
let activeComposer = null;

async function loadTex(url, { srgb = false, repeat = null, flipY = true } = {}) {
  const tex = await texLoader.loadAsync(url);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.flipY = flipY;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repeat) tex.repeat.set(repeat[0], repeat[1]);
  tex.needsUpdate = true;
  return tex;
}

async function loadAtlasGlb(glbUrl, texPrefix, { clearcoat = 0.0, roughnessScale = 1.0 } = {}) {
  const [gltf, albedo, normal, orm] = await Promise.all([
    glbLoader.loadAsync(glbUrl),
    loadTex(`${texPrefix}-albedo.webp`, { srgb: true, flipY: false }),
    loadTex(`${texPrefix}-normal.webp`, { srgb: false, flipY: false }),
    loadTex(`${texPrefix}-orm.webp`, { srgb: false, flipY: false })
  ]);
  const root = gltf.scene;
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const oldMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const name = (obj.name || '').toLowerCase();
    const matName = (oldMat?.name || '').toLowerCase();
    if (name.includes('glass') || matName.includes('glass') || name.includes('canopy') || name.includes('windshield')) {
      obj.material = new THREE.MeshPhysicalMaterial({
        color: '#0e2536',
        metalness: 0.14,
        roughness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        transparent: true,
        opacity: 0.54
      });
    } else if (name.includes('rotor') || name.includes('blade')) {
      obj.visible = false;
    } else if (name.includes('skid') || name.includes('gear') || name.includes('exhaust')) {
      obj.material = new THREE.MeshStandardMaterial({
        color: '#46525c',
        map: albedo,
        normalMap: normal,
        roughnessMap: orm,
        metalnessMap: orm,
        aoMap: orm,
        metalness: 0.75,
        roughness: 0.34
      });
    } else {
      obj.material = new THREE.MeshPhysicalMaterial({
        color: '#ffffff',
        map: albedo,
        normalMap: normal,
        roughnessMap: orm,
        metalnessMap: orm,
        aoMap: orm,
        metalness: 1.0,
        roughness: roughnessScale,
        clearcoat,
        clearcoatRoughness: 0.14
      });
    }
  });
  return root;
}

function buildSkyDome(topHex, midHex, horizonHex, sunDir, sunColorHex) {
  const geo = new THREE.SphereGeometry(420, 48, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(topHex) },
      uMid: { value: new THREE.Color(midHex) },
      uHorizon: { value: new THREE.Color(horizonHex) },
      uSunDir: { value: sunDir.clone().normalize() },
      uSunColor: { value: new THREE.Color(sunColorHex) }
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTop, uMid, uHorizon, uSunDir, uSunColor;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.26, h));
        col = mix(col, uTop, smoothstep(0.20, 0.85, h));
        float az = atan(vDir.z, vDir.x);
        float cBand = smoothstep(0.03, 0.14, h) * (1.0 - smoothstep(0.25, 0.55, h));
        float cloud = smoothstep(0.45, 0.82, 0.5 + 0.35 * sin(az * 7.0 + h * 26.0) + 0.25 * cos(az * 13.0 - h * 41.0));
        float mu = max(dot(normalize(vDir), uSunDir), 0.0);
        vec3 cloudCol = mix(uMid * 0.72, uSunColor * 0.95, pow(mu, 4.0) * 0.75 + 0.15);
        col = mix(col, cloudCol, cloud * cBand * 0.65);
        float halo = pow(mu, 18.0) * 0.45 + pow(mu, 220.0) * 2.1;
        col += uSunColor * halo;
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  return new THREE.Mesh(geo, mat);
}

function buildTargetWaterMesh(size = 380, segs = 220, seaY = -0.65, shoreCenter = [999, 999], foamMinR = 14.0, foamMaxR = 17.5) {
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    transparent: false,
    toneMapped: false, // Single-pass AgX in OutputPass, never pre-tonemap
    uniforms: {
      uTime: { value: 4.2 },
      uSunDir: { value: new THREE.Vector3(-0.62, 0.34, -0.71).normalize() },
      uDeepColor: { value: new THREE.Color('#092033') },
      uShallowColor: { value: new THREE.Color('#134b5c') },
      uSkyColor: { value: new THREE.Color('#39698e') },
      uSunColor: { value: new THREE.Color('#ffd3a6') },
      uShorePos: { value: new THREE.Vector2(shoreCenter[0], shoreCenter[1]) },
      uFoamBounds: { value: new THREE.Vector2(foamMinR, foamMaxR) }
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      float gerstner(vec2 p, vec2 d, float amp, float freq, float speed) {
        return amp * sin(dot(p, d) * freq + uTime * speed);
      }
      void main() {
        vec3 pos = position;
        float w1 = gerstner(pos.xz, normalize(vec2(0.85, 0.52)), 0.13, 0.32, 1.5);
        float w2 = gerstner(pos.xz, normalize(vec2(-0.55, 0.83)), 0.08, 0.51, 2.0);
        float w3 = gerstner(pos.xz, normalize(vec2(0.24, -0.97)), 0.04, 0.92, 2.7);
        pos.y += w1 + w2 + w3;
        float dx = 0.13*0.32*0.85*cos(dot(pos.xz, normalize(vec2(0.85,0.52)))*0.32 + uTime*1.5)
                 - 0.08*0.51*0.55*cos(dot(pos.xz, normalize(vec2(-0.55,0.83)))*0.51 + uTime*2.0);
        float dz = 0.13*0.32*0.52*cos(dot(pos.xz, normalize(vec2(0.85,0.52)))*0.32 + uTime*1.5)
                 + 0.08*0.51*0.83*cos(dot(pos.xz, normalize(vec2(-0.55,0.83)))*0.51 + uTime*2.0);
        vec3 nrm = normalize(vec3(-dx, 1.0, -dz));
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * nrm);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir, uDeepColor, uShallowColor, uSkyColor, uSunColor;
      uniform vec2 uShorePos, uFoamBounds;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        float r1 = sin(vWorldPos.x * 2.1 + uTime * 2.1) * cos(vWorldPos.z * 2.3 - uTime * 1.7);
        float r2 = sin(vWorldPos.x * 4.7 - vWorldPos.z * 3.9 + uTime * 3.2);
        vec3 N = normalize(vNormalW + vec3(r1 * 0.08 + r2 * 0.04, 0.0, r2 * 0.07 - r1 * 0.04));
        float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        float dBox = max(abs(vWorldPos.x - uShorePos.x) * 0.78, abs(vWorldPos.z - uShorePos.y));
        float shallowMask = 1.0 - smoothstep(uFoamBounds.x, uFoamBounds.y + 18.0, dBox);
        vec3 waterCol = mix(uDeepColor, uShallowColor, shallowMask);
        vec3 col = mix(waterCol, uSkyColor * 0.85, clamp(fresnel * 0.9, 0.0, 0.85));
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 180.0);
        col += uSunColor * spec * 1.85;
        if (uFoamBounds.y > uFoamBounds.x + 0.05) {
          float warp = sin(vWorldPos.x * 0.42 + vWorldPos.z * 0.37) * 0.8 + cos(vWorldPos.z * 0.61 - vWorldPos.x * 0.29) * 0.45;
          float band = smoothstep(uFoamBounds.y, uFoamBounds.x, dBox + warp) * smoothstep(uFoamBounds.x - 1.5, uFoamBounds.x, dBox + warp);
          float foamMask = smoothstep(0.2, 0.9, 0.55 + 0.45 * sin(vWorldPos.x * 1.4 + warp) * cos(vWorldPos.z * 1.3 - warp));
          col = mix(col, vec3(0.84, 0.90, 0.94), band * foamMask * 0.58);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = seaY;
  return mesh;
}

async function makeSceneStudy1() {
  const scene = new THREE.Scene();
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.85;
  scene.fog = new THREE.FogExp2('#1c3348', 0.0032);

  const sunDir = new THREE.Vector3(-0.62, 0.34, -0.71).normalize();
  scene.add(buildSkyDome('#0a1829', '#1c3c5c', '#df8f5d', sunDir, '#ffd4a1'));
  scene.add(new THREE.HemisphereLight('#78a6cc', '#182430', 0.55));

  const sun = new THREE.DirectionalLight('#ffd6ad', 2.9);
  sun.position.copy(sunDir).multiplyScalar(80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45;
  sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45;
  sun.shadow.camera.bottom = -45;
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  scene.add(buildTargetWaterMesh(380, 220, -0.65, [0, 0], 11.2, 13.8));

  const [concAlb, concNrm, concOrm] = await Promise.all([
    loadTex('/src/textures/atlas/biome-concrete-albedo.webp', { srgb: true, repeat: [0.18, 0.18] }),
    loadTex('/src/textures/atlas/biome-concrete-normal.webp', { repeat: [0.18, 0.18] }),
    loadTex('/src/textures/atlas/biome-concrete-orm.webp', { repeat: [0.18, 0.18] })
  ]);

  // Beveled stone quay rising cleanly from seabed to y=+0.30m (+0.95m over mean water -> zero Z-clipping!)
  const shape = new THREE.Shape();
  shape.moveTo(-14 + 0.5, -11);
  shape.lineTo(14 - 0.5, -11);
  shape.quadraticCurveTo(14, -11, 14, -11 + 0.5);
  shape.lineTo(14, 11 - 0.5);
  shape.quadraticCurveTo(14, 11, 14 - 0.5, 11);
  shape.lineTo(-14 + 0.5, 11);
  shape.quadraticCurveTo(-14, 11, -14, 11 - 0.5);
  shape.lineTo(-14, -11 + 0.5);
  shape.quadraticCurveTo(-14, -11, -14 + 0.5, -11);
  const quayGeo = new THREE.ExtrudeGeometry(shape, { depth: 1.85, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 3 });
  quayGeo.rotateX(-Math.PI / 2);
  const quay = new THREE.Mesh(
    quayGeo,
    new THREE.MeshStandardMaterial({ color: '#4c5b67', map: concAlb, normalMap: concNrm, roughnessMap: concOrm, roughness: 0.88, metalness: 0.06 })
  );
  quay.position.set(0, -1.65, 0);
  quay.castShadow = true;
  quay.receiveShadow = true;
  scene.add(quay);

  const padMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 6.0, 0.34, 48),
    new THREE.MeshStandardMaterial({ color: '#27343f', roughness: 0.62, metalness: 0.14 })
  );
  padMesh.position.set(1.5, 0.42, 1.5);
  padMesh.receiveShadow = true;
  padMesh.castShadow = true;
  scene.add(padMesh);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), new THREE.MeshBasicMaterial({ color: '#ff9d42', toneMapped: false }));
    beacon.position.set(1.5 + Math.cos(a) * 5.2, 0.62, 1.5 + Math.sin(a) * 5.2);
    scene.add(beacon);
  }

  // True 1:1 scaled Harbor Tug / Cutter (~21m vs 7.95m Niko helicopter) + Shipping Containers + Warehouse
  const [tug, container, heli] = await Promise.all([
    loadAtlasGlb('/atlas/props/prop-harbor-tug.glb', '/atlas/tex/prop-harbor-tug', { clearcoat: 0.35 }),
    loadAtlasGlb('/atlas/props/prop-shipping-container.glb', '/atlas/tex/prop-shipping-container'),
    loadAtlasGlb('/gp01/helicopter-niko.glb', '/gp01/tex/helicopter-niko', { clearcoat: 0.78 })
  ]);
  tug.scale.setScalar(2.4);
  tug.position.set(-15, -0.35, -16);
  tug.rotation.y = 0.28;
  scene.add(tug);

  container.scale.setScalar(1.3);
  container.position.set(-8.5, 0.42, -5.5);
  container.rotation.y = 0.08;
  scene.add(container);

  heli.scale.setScalar(0.85);
  heli.position.set(1.5, 1.9, 1.5);
  heli.rotation.y = -0.7;
  scene.add(heli);

  const bldg = new THREE.Mesh(
    new THREE.BoxGeometry(16, 18, 12),
    new THREE.MeshStandardMaterial({ roughness: 0.78, color: '#394652' })
  );
  bldg.position.set(16.5, 8.6, -15.5);
  bldg.castShadow = true;
  bldg.receiveShadow = true;
  scene.add(bldg);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 1.8, 0.2),
        new THREE.MeshStandardMaterial({ color: '#18242e', emissive: '#ffab5c', emissiveIntensity: row % 2 === 0 ? 1.5 : 0.35, roughness: 0.15 })
      );
      win.position.set(11.9 + col * 4.6, 3.4 + row * 3.8, -9.45);
      scene.add(win);
    }
  }

  const camera = new THREE.PerspectiveCamera(44, 1280 / 720, 0.5, 600);
  camera.position.set(-14, 13.5, 29);
  camera.lookAt(0, 2.0, -6);
  return { scene, camera };
}

async function makeSceneStudy2() {
  const scene = new THREE.Scene();
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.75;
  scene.fog = new THREE.FogExp2('#4b3529', 0.0026);

  const sunDir = new THREE.Vector3(0.76, 0.26, -0.59).normalize();
  scene.add(buildSkyDome('#141c2c', '#584145', '#f28b49', sunDir, '#ffbe7a'));
  scene.add(new THREE.HemisphereLight('#9ab2cc', '#291b14', 0.44));

  const sun = new THREE.DirectionalLight('#ffb56b', 3.4);
  sun.position.copy(sunDir).multiplyScalar(110);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -80;
  sun.shadow.camera.right = 80;
  sun.shadow.camera.top = 80;
  sun.shadow.camera.bottom = -80;
  scene.add(sun);

  const [sandAlb, sandNrm, sandOrm] = await Promise.all([
    loadTex('/src/textures/atlas/biome-sandstone-albedo.webp', { srgb: true, repeat: [14, 14] }),
    loadTex('/src/textures/atlas/biome-sandstone-normal.webp', { repeat: [14, 14] }),
    loadTex('/src/textures/atlas/biome-sandstone-orm.webp', { repeat: [14, 14] })
  ]);

  const rockGeo = new THREE.PlaneGeometry(240, 240, 160, 160);
  rockGeo.rotateX(-Math.PI / 2);
  const pos = rockGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color('#c99474');
  const cBand = new THREE.Color('#f0b68a');
  const cDark = new THREE.Color('#4a2d20');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const riverMeander = Math.sin(z * 0.045) * 8.0;
    const distRiver = Math.abs(x - riverMeander);
    const channelT = Math.max(0, Math.min(1, (distRiver - 8.5) / 15.0));
    const ridgeNoise = Math.sin(z * 0.065) * 6.5 + Math.cos(x * 0.075 + z * 0.04) * 5.2 + Math.sin(x * 0.22 + z * 0.18) * 1.4;
    const wallRise = Math.pow(channelT, 1.35) * 32.0 + Math.max(0, -z - 68) * 0.25;
    const rawH = Math.min(38, wallRise + Math.max(0, ridgeNoise) * channelT);
    const strata = Math.floor(rawH / 3.2) * 3.2 + (rawH % 3.2) * 0.42;
    const h = channelT < 0.05 ? -0.45 : strata + Math.sin(x * 0.42 + z * 0.37) * 0.28;
    pos.setY(i, h);
    const bandT = 0.5 + 0.5 * Math.sin(h * 1.65 + x * 0.05);
    tmp.copy(cSand).lerp(cBand, bandT);
    const ao = Math.min(1.0, 0.38 + (Math.max(0, h) / 16.0) * 0.62);
    tmp.lerp(cDark, (1.0 - ao) * 0.62);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  rockGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  rockGeo.computeVertexNormals();

  // Proves applyAlbedo:true + sandstone normal + crevice AO vs baseline flat tan canyon!
  const rockMat = new THREE.MeshStandardMaterial({
    map: sandAlb,
    normalMap: sandNrm,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: sandOrm,
    aoMap: sandOrm,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02
  });
  const canyonMesh = new THREE.Mesh(rockGeo, rockMat);
  canyonMesh.receiveShadow = true;
  canyonMesh.castShadow = true;
  scene.add(canyonMesh);

  scene.add(buildTargetWaterMesh(240, 120, 0.35, [999, 999], 0, 0));

  const camera = new THREE.PerspectiveCamera(46, 1280 / 720, 0.5, 600);
  camera.position.set(0, 26, 56);
  camera.lookAt(0, 8, -14);
  return { scene, camera };
}

async function makeSceneStudy3() {
  const scene = new THREE.Scene();
  scene.environment = envRT.texture;
  scene.environmentIntensity = 1.25;
  scene.fog = new THREE.FogExp2('#0d1c2b', 0.0022);

  const sunDir = new THREE.Vector3(-0.55, 0.45, 0.70).normalize();
  scene.add(buildSkyDome('#08131f', '#17344f', '#547b96', sunDir, '#ffe2bd'));
  scene.add(new THREE.HemisphereLight('#90b8db', '#1a2736', 0.65));

  const key = new THREE.DirectionalLight('#fff0d9', 2.8);
  key.position.copy(sunDir).multiplyScalar(40);
  key.castShadow = true;
  scene.add(key);

  const heli = await loadAtlasGlb('/gp01/helicopter-niko.glb', '/gp01/tex/helicopter-niko', { clearcoat: 0.78 });
  heli.position.set(0, 1.5, 0);
  heli.rotation.y = 0.62;
  scene.add(heli);
  scene.add(buildTargetWaterMesh(240, 120, -4.5, [999, 999], 0, 0));

  // Swept radial motion-blur rotor disc shader (replaces opaque 0.74 sticks)
  const discGeo = new THREE.CircleGeometry(4.35, 64);
  discGeo.rotateX(-Math.PI / 2);
  const discMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: { value: 1.4 } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0 || r < 0.08) discard;
        float ang = atan(vUv.y, vUv.x) + uTime * 14.0;
        float sweep = pow(abs(sin(ang * 2.0)), 6.0) * 0.45 + 0.14;
        float tipBand = smoothstep(0.84, 0.94, r) * smoothstep(1.0, 0.95, r);
        float edgeFade = smoothstep(1.0, 0.88, r) * smoothstep(0.08, 0.18, r);
        vec3 col = mix(vec3(0.28, 0.33, 0.38), vec3(0.95, 0.58, 0.28), tipBand);
        float alpha = (sweep * 0.52 + tipBand * 0.42) * edgeFade;
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  const rotorDisc = new THREE.Mesh(discGeo, discMat);
  rotorDisc.position.set(0, 3.06, 0.05);
  scene.add(rotorDisc);

  // Fresnel energy shield shell with near-zero center veil and crisp rim
  const shieldGeo = new THREE.SphereGeometry(4.55, 48, 32);
  const shieldMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 2.1 }, uColor: { value: new THREE.Color('#5ef0ff') } },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewDir;
      varying vec3 vLocal;
      void main() {
        vLocal = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalV = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec3 vNormalV, vViewDir, vLocal;
      void main() {
        float rim = pow(1.0 - abs(dot(vNormalV, vViewDir)), 3.8);
        float scan = 0.72 + 0.28 * sin(vLocal.y * 6.0 - uTime * 3.0);
        float alpha = rim * 0.58 * scan;
        gl_FragColor = vec4(uColor * (0.85 + rim * 0.7), alpha);
      }
    `
  });
  const shield = new THREE.Mesh(shieldGeo, shieldMat);
  shield.position.set(0, 1.85, 0);
  scene.add(shield);

  const camera = new THREE.PerspectiveCamera(40, 1280 / 720, 0.3, 600);
  camera.position.set(6.2, 4.8, 8.2);
  camera.lookAt(0, 1.8, 0);
  return { scene, camera };
}

window.renderStudy = async (studyName) => {
  if (studyName === 'water') {
    ({ scene: activeScene, camera: activeCamera } = await makeSceneStudy1());
  } else if (studyName === 'canyon') {
    ({ scene: activeScene, camera: activeCamera } = await makeSceneStudy2());
  } else {
    ({ scene: activeScene, camera: activeCamera } = await makeSceneStudy3());
  }

  renderer.render(activeScene, activeCamera);
  const sceneCalls = renderer.info.render.calls;
  const sceneTris = renderer.info.render.triangles;
  activeComposer = new EffectComposer(renderer);
  activeComposer.addPass(new RenderPass(activeScene, activeCamera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.34, 0.55, 0.92);
  activeComposer.addPass(bloom);
  activeComposer.addPass(new OutputPass());
  activeComposer.render();
  return {
    study: studyName,
    calls: sceneCalls,
    triangles: sceneTris
  };
};

window.__studyHarnessReady = true;
