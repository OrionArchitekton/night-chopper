import * as THREE from 'three';
import { getMapLayout } from './map-layouts.js';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { createSculptedTerrain } from './terrain-mesh.js';

const TAU = Math.PI * 2;

function rng(seed = 101) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, z, seed = 17) {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x, z, seed = 17) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function ridgeFbm(x, z, seed = 17, octaves = 4) {
  let sum = 0, amp = 0.55, freq = 1, weight = 1;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(noise2(x * freq, z * freq, seed + i * 31) * 2 - 1);
    n = n * n * weight;
    weight = Math.max(0.25, Math.min(1, n * 1.6));
    sum += n * amp;
    freq *= 2.08;
    amp *= 0.48;
  }
  return sum;
}

function smoothRange(a, b, value) {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function createSculptedRockGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 0.72 + 0.44 * hash2(Math.round(x * 10), Math.round(z * 10 + y * 5), 59);
    pos.setXYZ(i, x * n, y * (y < 0 ? 0.55 : n * 0.85), z * n);
  }
  geo.computeVertexNormals();
  return geo;
}

function createShipHullGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.5);
  shape.quadraticCurveTo(0.46, -0.25, 0.5, 0.25);
  shape.lineTo(0.42, 0.5);
  shape.lineTo(-0.42, 0.5);
  shape.lineTo(-0.5, 0.25);
  shape.quadraticCurveTo(-0.46, -0.25, 0, -0.5);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.08,
    bevelSegments: 2
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildHorizonRing({
  innerR, outerR, angSegs, radSteps, maxHeight, baseY, seed, palette, ownedGeos, ownedMats, kind
}) {
  const cols = angSegs + 1;
  const rows = radSteps;
  const positions = new Float32Array(cols * rows * 3);
  const colors = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  const lowC = new THREE.Color(palette.low);
  const midC = new THREE.Color(palette.mid);
  const highC = new THREE.Color(palette.high);
  const snowC = new THREE.Color(palette.crest);
  const tmpC = new THREE.Color();

  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1);
    const radius = innerR + v * (outerR - innerR);
    for (let c = 0; c < cols; c++) {
      const u = (c % angSegs) / angSegs;
      const theta = u * TAU;
      const wx = Math.cos(theta) * radius;
      const wz = Math.sin(theta) * radius;
      // Sample a continuous landscape in world metres. Warping and anisotropic
      // ridges form separate foothills and drainage valleys; a radial sine or
      // quantized height would make the whole skyline a terraced doughnut.
      const px = wx + (noise2(wx * .006, wz * .006, seed + 23) - .5) * 38;
      const pz = wz + (noise2(wx * .006, wz * .006, seed + 67) - .5) * 38;
      const massif = noise2(px * .0075, pz * .0075, seed + 41);
      const ridge = ridgeFbm(px * .022, pz * .015, seed, 4);
      const shoulder = noise2(px * .017, pz * .012, seed + 81);
      const detail = noise2(px * .075, pz * .075, seed + 99) - .5;
      const interior = .13 + massif * .45 + ridge * .47 + shoulder * .14 + detail * .035;
      // Fade only at the hidden boundaries; the middle is a freely varying
      // height field. The inner edge stays outside the entire playable map.
      const innerFade = smoothRange(0, .22 + massif * .09, v);
      const outerFade = 1 - smoothRange(.82, 1, v);
      const wy = baseY + Math.max(0, interior) * maxHeight * innerFade * outerFade;

      const idx = r * cols + c;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = wy;
      positions[idx * 3 + 2] = wz;
      // A 14 m tile has the same size at every azimuth and radius. Polar UVs
      // stretched normals into the bright concentric bands seen behind Harbor.
      uvs[idx * 2] = wx / 14;
      uvs[idx * 2 + 1] = wz / 14;
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const normals = geometry.getAttribute('normal');
  const seamNormal = new THREE.Vector3();
  // The UV seam duplicates a vertex but belongs to one continuous surface.
  for (let r = 0; r < rows; r++) {
    const a = r * cols, b = a + cols - 1;
    seamNormal.set(normals.getX(a) + normals.getX(b), normals.getY(a) + normals.getY(b),
      normals.getZ(a) + normals.getZ(b)).normalize();
    normals.setXYZ(a, seamNormal.x, seamNormal.y, seamNormal.z);
    normals.setXYZ(b, seamNormal.x, seamNormal.y, seamNormal.z);
  }
  const winter = kind === 'snow' || kind === 'glacier';
  for (let i = 0; i < cols * rows; i++) {
    const x = positions[i * 3], y = positions[i * 3 + 1], z = positions[i * 3 + 2];
    const elev = Math.max(0, Math.min(1, (y - baseY) / maxHeight));
    const slope = 1 - Math.max(0, normals.getY(i));
    const patch = noise2(x * .032, z * .032, seed + 131);
    const weathering = noise2(x * .009, z * .009, seed + 211);
    // Broad altitude and aspect changes, with lighter exposed stone on steep
    // faces. No height contours or painted light/shadow stripes.
    tmpC.copy(lowC).lerp(midC, smoothRange(.02, .53, elev + (patch - .5) * .13));
    tmpC.lerp(highC, smoothRange(.18, .62, slope) * .52 + smoothRange(.4, .85, elev) * .22);
    if (winter) {
      const snowLine = smoothRange(.32, .66, elev + (weathering - .5) * .15);
      tmpC.lerp(snowC, snowLine * (1 - smoothRange(.35, .75, slope)));
    } else {
      tmpC.lerp(snowC, smoothRange(.64, .96, elev) * .22);
    }
    tmpC.multiplyScalar(.94 + weathering * .09);
    colors[i * 3] = tmpC.r;
    colors[i * 3 + 1] = tmpC.g;
    colors[i * 3 + 2] = tmpC.b;
  }
  ownedGeos.push(geometry);

  const pbr = createSurfacePbrMaps(palette.surface ?? 'rock', 128, 1);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: palette.roughness ?? 0.88,
    metalness: 0,
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(.24, .24),
    roughnessMap: pbr.roughnessMap,
    side: THREE.DoubleSide
  });
  ownedMats.push(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return { mesh, textures: [pbr.normalMap, pbr.roughnessMap] };
}

function installGlacierParallaxIce(material) {
  if (!material?.isMeshStandardMaterial) return;
  material.customProgramCacheKey = () => 'nc-glacier-parallax-ice';
  material.onBeforeCompile = shader => {
    const begin = '#include <project_vertex>';
    const color = '#include <color_fragment>';
    const roughness = '#include <roughnessmap_fragment>';
    if (!shader.vertexShader.includes(begin) || !shader.fragmentShader.includes(color) ||
        !shader.fragmentShader.includes(roughness)) return;
    shader.vertexShader = 'varying vec3 vIceWorld;\n' + shader.vertexShader.replace(begin, begin + `
      vec4 icePos = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        icePos = instanceMatrix * icePos;
      #endif
      vIceWorld = (modelMatrix * icePos).xyz;
    `);
    shader.fragmentShader = 'varying vec3 vIceWorld;\n' + shader.fragmentShader
      .replace(color, color + `
        vec3 iv = normalize(cameraPosition - vIceWorld);
        vec2 p0 = vIceWorld.xz;
        vec2 p1 = p0 - iv.xz / max(.25, abs(iv.y)) * .65;
        vec2 p2 = p0 - iv.xz / max(.25, abs(iv.y)) * 1.45;
        float c0 = abs(sin(p0.x*.29 + sin(p0.y*.21)*1.4) + cos(p0.y*.34 - p0.x*.12));
        float c1 = abs(sin(p1.x*.43 - sin(p1.y*.37)*1.2) + cos(p1.y*.51 + p1.x*.19));
        float c2 = abs(sin(p2.x*.61 + cos(p2.y*.44)*1.1));
        float crackSurf = 1.0 - smoothstep(.02, .16, c0);
        float crackMid = (1.0 - smoothstep(.02, .22, c1)) * .65;
        float crackDeep = (1.0 - smoothstep(.03, .28, c2)) * .45;
        vec3 iceDeep = vec3(.14, .42, .62);
        vec3 iceFrost = vec3(.78, .94, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, iceDeep, clamp(crackMid + crackDeep, 0., .78));
        diffuseColor.rgb = mix(diffuseColor.rgb, iceFrost, clamp(crackSurf * .75, 0., .85));
      `)
      .replace(roughness, roughness + `
        roughnessFactor = mix(.14, .68, clamp(crackSurf, 0., 1.));
      `);
  };
  material.needsUpdate = true;
}

const MOUNTAIN_THEMES = {
  snow: { low: '#2a455a', mid: '#56758c', high: '#a9c5d4', crest: '#eff8fc', height: 66, baseY: -5, surface: 'snow', roughness: 0.72 },
  glacier: { low: '#234a62', mid: '#4e88a3', high: '#9cd2e0', crest: '#f2fbff', height: 74, baseY: -6, surface: 'ice', roughness: 0.56 },
  canyon: { low: '#5d382c', mid: '#9c5a3f', high: '#cf885a', crest: '#ecc293', height: 54, baseY: -15, surface: 'rock', roughness: 0.94 },
  volcano: { low: '#26232b', mid: '#493c42', high: '#6c514d', crest: '#c86a44', height: 62, baseY: -4.5, surface: 'basalt', roughness: 0.88 },
  wildfire: { low: '#2b282b', mid: '#524943', high: '#7e6f5c', crest: '#b89b79', height: 50, baseY: -4.5, surface: 'rock', roughness: 0.92 },
  harbor: { low: '#343e36', mid: '#535b48', high: '#6b6a58', crest: '#817e6e', height: 42, baseY: -3, surface: 'rock', roughness: 0.94 },
  canal: { low: '#132238', mid: '#253c56', high: '#3f5a75', crest: '#6a87a1', height: 40, baseY: -3, surface: 'rock', roughness: 0.88 },
  rain: { low: '#223842', mid: '#3a575e', high: '#58787b', crest: '#83a1a0', height: 44, baseY: -3.5, surface: 'rock', roughness: 0.72 },
  islands: { low: '#13273a', mid: '#284556', high: '#486b74', crest: '#7ea1a3', height: 38, baseY: -3.5, surface: 'rock', roughness: 0.86 },
  citadel: { low: '#435152', mid: '#6e7c76', high: '#a8a391', crest: '#dfd3b5', height: 52, baseY: -4, surface: 'stone', roughness: 0.86 }
};

export function createWorldRemaster(world, mission = {}) {
  const kind = mission.mapKind ?? 'harbor';
  const layout = getMapLayout(kind, mission.base);
  const sites = mission.sites ?? [];
  const basePos = mission.base ?? layout.base ?? { x: 0, z: 0 };
  const obstacles = world?.obstacles ?? [];
  const random = rng((mission.seed ?? 47) + 991);
  const root = new THREE.Group();
  root.name = 'World remaster / ' + kind;

  const ownedGeometries = [];
  const ownedMaterials = [];
  const ownedTextures = [];
  const ownedInstanced = [];
  const animatedBoats = [];
  const foamStrips = [];

  const registerGeo = g => { ownedGeometries.push(g); return g; };
  const registerMat = m => { ownedMaterials.push(m); return m; };

  const addInstanced = (name, geometry, material, items, tier = 'all', castShadow = false, dynamic = false) => {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.name = name;
    mesh.userData.tier = tier;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    if (dynamic) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let hasColor = false;
    items.forEach((v, i) => {
      dummy.position.set(v.x, v.y, v.z);
      dummy.rotation.set(v.rx ?? 0, v.ry ?? 0, v.rz ?? 0);
      dummy.scale.set(v.sx ?? 1, v.sy ?? 1, v.sz ?? 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      if (v.color) {
        hasColor = true;
        color.set(v.color);
        mesh.setColorAt(i, color);
      } else {
        mesh.setColorAt(i, color.set('#ffffff'));
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (hasColor && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    ownedInstanced.push(mesh);
    root.add(mesh);
    return mesh;
  };

  // 0. Sculpted SDF terrain eliminating tabletop slab corners & adding coastal/lawn relief
  const sculptedTerrain = createSculptedTerrain(world, mission);
  ownedGeometries.push(sculptedTerrain.mesh.geometry);
  ownedMaterials.push(sculptedTerrain.mesh.material);
  sculptedTerrain.textures.forEach(t => ownedTextures.push(t));
  root.add(sculptedTerrain.mesh);

  if (kind === 'glacier') {
    installGlacierParallaxIce(world?.group?.getObjectByName('box:frozen')?.material);
  }

  // 1. 360-degree dual-ring parallax horizon mountain ranges framing all 10 maps
  const mTheme = MOUNTAIN_THEMES[kind] ?? MOUNTAIN_THEMES.harbor;
  const ringConfigs = [
    { innerR: 150, outerR: 232, angSegs: 192, radSteps: 24, maxHeight: mTheme.height * 0.72, baseY: mTheme.baseY, tier: 'all' },
    { innerR: 220, outerR: 350, angSegs: 224, radSteps: 24, maxHeight: mTheme.height * 1.15, baseY: mTheme.baseY - 1, tier: 'high' }
  ];
  ringConfigs.forEach((cfg, idx) => {
    const { mesh, textures } = buildHorizonRing({
      ...cfg,
      seed: (mission.seed ?? 47) + idx * 173,
      palette: mTheme,
      ownedGeos: ownedGeometries,
      ownedMats: ownedMaterials,
      kind
    });
    mesh.name = 'remaster-mountain-' + idx;
    mesh.userData.tier = cfg.tier;
    textures.forEach(t => ownedTextures.push(t));
    root.add(mesh);
  });

  // 2. Grounded coastlines, riprap boulders, snow berms, ice shelves & shoreline foam
  const rockGeo = registerGeo(createSculptedRockGeometry());
  const boxGeo = registerGeo(new THREE.BoxGeometry(1, 1, 1));
  const coneGeo = registerGeo(new THREE.ConeGeometry(1, 1, 10));
  const cylGeo = registerGeo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const discGeo = registerGeo(new THREE.CircleGeometry(1, 18));
  discGeo.rotateX(-Math.PI / 2);

  const rockPbr = createSurfacePbrMaps(kind === 'snow' || kind === 'glacier' ? 'ice' : 'rock', 128, 2);
  ownedTextures.push(rockPbr.normalMap, rockPbr.roughnessMap);

  const snowPbr = createSurfacePbrMaps('snow', 128, 4);
  ownedTextures.push(snowPbr.normalMap, snowPbr.roughnessMap);

  const shoreRockMat = registerMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: kind === 'rain' ? 0.42 : 0.88,
    metalness: kind === 'glacier' ? 0.14 : 0.04,
    normalMap: rockPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: rockPbr.roughnessMap
  }));

  const snowMat = registerMat(new THREE.MeshStandardMaterial({
    color: kind === 'glacier' ? '#e7f6fa' : '#dcecf2',
    roughness: 0.62,
    metalness: 0.06,
    normalMap: snowPbr.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: snowPbr.roughnessMap
  }));

  const foamMat = registerMat(new THREE.MeshBasicMaterial({
    color: kind === 'volcano' ? '#ff8b4a' : kind === 'glacier' ? '#bfefff' : '#ccecf2',
    transparent: true,
    opacity: kind === 'volcano' ? 0.55 : 0.28,
    depthWrite: false
  }));

  const roadRect = r => ({ x: r.x, z: r.z, w: r.axis === 'x' ? r.length : r.width, d: r.axis === 'z' ? r.length : r.width });
  const nearRect = (x, z, r, m = 1) => Math.abs(x - r.x) < r.w / 2 + m && Math.abs(z - r.z) < r.d / 2 + m;

  const rockItems = [];
  const foamItems = [];
  const snowBermItems = [];

  const waterLevel = layout.waterY ?? -0.75;
  const isWaterBiome = !['dry', 'lava'].includes(layout.terrain);
  const shoreColors = kind === 'snow' ? ['#6b8ea3', '#84a8ba', '#b7d4de']
    : kind === 'glacier' ? ['#427d9b', '#69adc4', '#a7dde8']
    : kind === 'canyon' ? ['#7e4d3a', '#9c6244', '#b87c54']
    : kind === 'volcano' ? ['#3a3338', '#4f4042', '#644a45']
    : kind === 'wildfire' ? ['#4a4540', '#5e564c', '#746a5a']
    : kind === 'citadel' ? ['#5d6a66', '#7b877d', '#969c8e']
    : ['#2c4352', '#3a5763', '#4c6872'];

  const baseShoreY = layout.terrain === 'lava' ? -3.15 : layout.terrain === 'dry' ? -3.9 : waterLevel + 0.18;

  for (const land of layout.land) {
    if (land.style === 'carrier' || land.style === 'platform') continue;
    const perimeterPts = [];
    const step = kind === 'islands' ? 5.2 : 7.5;
    for (let x = land.x - land.w / 2 + 2.5; x <= land.x + land.w / 2 - 2.5; x += step) {
      perimeterPts.push([x, land.z - land.d / 2, 0, -1]);
      perimeterPts.push([x, land.z + land.d / 2, 0, 1]);
    }
    for (let z = land.z - land.d / 2 + 2.5; z <= land.z + land.d / 2 - 2.5; z += step) {
      perimeterPts.push([land.x - land.w / 2, z, -1, 0]);
      perimeterPts.push([land.x + land.w / 2, z, 1, 0]);
    }

    for (const [px, pz, nx, nz] of perimeterPts) {
      const probeX = px + nx * 2.8, probeZ = pz + nz * 2.8;
      if (layout.land.some(other => other !== land && nearRect(probeX, probeZ, other, 0.2))) continue;
      if (layout.roads.some(r => r.bridge && nearRect(px, pz, roadRect(r), 2.5))) continue;

      const s = 1.6 + random() * 2.2;
      rockItems.push({
        x: px + nx * (0.4 + random() * 0.9),
        y: baseShoreY + 0.25 + random() * 0.4,
        z: pz + nz * (0.4 + random() * 0.9),
        ry: random() * TAU,
        rx: (random() - 0.5) * 0.3,
        sx: s * (nx !== 0 ? 0.9 : 1.45),
        sy: 0.75 + random() * 0.8,
        sz: s * (nz !== 0 ? 0.9 : 1.45),
        color: shoreColors[Math.floor(random() * shoreColors.length)]
      });

      if (isWaterBiome || layout.terrain === 'lava') {
        foamItems.push({
          x: px + nx * (1.8 + random() * 0.9),
          y: (layout.terrain === 'lava' ? -3.18 : waterLevel + 0.08),
          z: pz + nz * (1.8 + random() * 0.9),
          ry: nx !== 0 ? Math.PI / 2 : 0,
          sx: step * 0.65,
          sy: 0.06,
          sz: 1.4 + random() * 0.9
        });
      }
    }
  }

  if (kind === 'snow' || kind === 'glacier') {
    for (let i = 0; i < 38; i++) {
      const fx = -108 + random() * 216, fz = -92 + random() * 184;
      if (layout.land.some(r => nearRect(fx, fz, r, 4.5))) continue;
      if (sites.some(s => s.platform && s.platform.path?.some(p => Math.hypot(p.x - fx, p.z - fz) < 16))) continue;
      snowBermItems.push({
        x: fx,
        y: waterLevel + 0.16,
        z: fz,
        ry: random() * TAU,
        sx: 1.6 + random() * 3.2,
        sy: 0.28 + random() * 0.25,
        sz: 1.3 + random() * 2.5
      });
    }
  }

  addInstanced('remaster-shore-rocks', rockGeo, shoreRockMat, rockItems, 'all', false);
  const foamMesh = addInstanced('remaster-shore-foam', boxGeo, foamMat, foamItems, 'high', false);
  if (foamMesh) foamStrips.push(foamMesh);

  // 3. Unified Road Curbs, Sloped Bridge Approach Ramps, 4-Way Crosswalks & Streetlamps
  const curbItems = [];
  const lightPoolItems = [];
  const bridgeTrussItems = [];
  const rampRoadItems = [];
  const rampDeckItems = [];
  const rampStripeItems = [];
  const crosswalkItems = [];
  const lampPostItems = [];
  const lampArmItems = [];
  const lampBulbItems = [];

  const curbMat = registerMat(new THREE.MeshStandardMaterial({
    color: kind === 'canyon' ? '#c89e76' : kind === 'snow' || kind === 'glacier' ? '#9cb9c6' : '#586e7a',
    roughness: 0.72,
    metalness: 0.12
  }));
  const rampAsphaltPbr = createSurfacePbrMaps('asphalt', 128, 4);
  ownedTextures.push(rampAsphaltPbr.normalMap, rampAsphaltPbr.roughnessMap);
  const rampRoadMat = registerMat(new THREE.MeshStandardMaterial({
    color: kind === 'canyon' ? '#5c4a43' : kind === 'snow' ? '#4f6979' : kind === 'glacier' ? '#547d92' : '#182f3e',
    roughness: kind === 'rain' ? 0.24 : 0.65,
    metalness: kind === 'rain' ? 0.35 : 0.12,
    normalMap: rampAsphaltPbr.normalMap,
    roughnessMap: rampAsphaltPbr.roughnessMap
  }));
  const crossPaintMat = registerMat(new THREE.MeshStandardMaterial({
    color: '#dce8e1',
    roughness: 0.58,
    metalness: 0.08
  }));
  const poolColor = kind === 'canal' ? '#58e8e6' : kind === 'citadel' ? '#ffe09c' : '#ffcf8a';
  const poolMat = registerMat(new THREE.MeshBasicMaterial({
    color: poolColor,
    transparent: true,
    opacity: ['harbor', 'canal', 'islands', 'rain', 'snow'].includes(kind) ? 0.18 : 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  // These are light falloff decals, not opaque colored pavement disks. Keep
  // the existing instances and cheap tier budget, but lose the hard perimeter.
  poolMat.customProgramCacheKey = () => 'night-chopper-soft-lamp-pool-v1';
  poolMat.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 ncLampUv;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nncLampUv = uv;');
    shader.fragmentShader = 'varying vec2 ncLampUv;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ncLampRadius=length(ncLampUv*2.0-1.0);
        diffuseColor.a*=pow(1.0-smoothstep(.04,1.0,ncLampRadius),2.0);
      `);
  };
  const lampBulbMat = registerMat(new THREE.MeshBasicMaterial({ color: poolColor }));
  const trussMat = registerMat(new THREE.MeshStandardMaterial({
    color: kind === 'canyon' ? '#91634c' : kind === 'canal' ? '#3d6f7b' : '#4a6473',
    roughness: 0.45,
    metalness: 0.65
  }));

  const isSupportedPoint = (x, z) => layout.land.some(l => nearRect(x, z, l, 2)) ||
    layout.roads.some(o => !o.bridge && nearRect(x, z, roadRect(o), 2));

  for (const r of layout.roads) {
    const y = r.y ?? 1.2;
    if (r.bridge) {
      const spans = Math.max(3, Math.floor(r.length / 6));
      for (let i = 1; i < spans; i++) {
        const t = -r.length / 2 + (r.length * i) / spans;
        bridgeTrussItems.push({
          x: r.x + (r.axis === 'x' ? t : 0),
          y: y - 0.65,
          z: r.z + (r.axis === 'z' ? t : 0),
          ry: r.axis === 'x' ? 0 : Math.PI / 2,
          sx: 0.45,
          sy: 0.75,
          sz: r.width + 0.9
        });
      }
      // Sloped approach ramps connecting street level (y=1.2) smoothly to bridge deck (y=3.2)
      const rampLen = 7.4;
      const dy = Math.max(0.2, y - 1.2);
      const slopeAngle = Math.atan2(dy, rampLen);
      const hyp = Math.hypot(rampLen, dy);
      for (const endSign of [-1, 1]) {
        const distOut = r.length / 2 + rampLen / 2 - 0.35;
        const rx = r.x + (r.axis === 'x' ? endSign * distOut : 0);
        const rz = r.z + (r.axis === 'z' ? endSign * distOut : 0);
        if (!isSupportedPoint(rx, rz)) continue;
        const pitchSign = endSign * -1;
        const rotX = r.axis === 'z' ? -pitchSign * slopeAngle : 0;
        const rotZ = r.axis === 'x' ? pitchSign * slopeAngle : 0;
        rampDeckItems.push({
          x: rx, y: 1.2 + dy * 0.5 - 0.3, z: rz,
          rx: rotX, rz: rotZ,
          sx: r.axis === 'x' ? hyp : r.width + 0.9,
          sy: 0.55,
          sz: r.axis === 'z' ? hyp : r.width + 0.9
        });
        rampRoadItems.push({
          x: rx, y: 1.2 + dy * 0.5, z: rz,
          rx: rotX, rz: rotZ,
          sx: r.axis === 'x' ? hyp : r.width,
          sy: 0.06,
          sz: r.axis === 'z' ? hyp : r.width
        });
        rampStripeItems.push({
          x: rx, y: 1.2 + dy * 0.5 + 0.04, z: rz,
          rx: rotX, rz: rotZ,
          sx: r.axis === 'x' ? hyp * 0.7 : 0.14,
          sy: 0.03,
          sz: r.axis === 'z' ? hyp * 0.7 : 0.14
        });
        // Concrete abutment pier anchoring each bridge head
        const ax = r.x + (r.axis === 'x' ? endSign * (r.length / 2 - 0.4) : 0);
        const az = r.z + (r.axis === 'z' ? endSign * (r.length / 2 - 0.4) : 0);
        bridgeTrussItems.push({
          x: ax, y: 0.5, z: az,
          sx: r.axis === 'x' ? 1.4 : r.width + 1.2,
          sy: 4.8,
          sz: r.axis === 'z' ? 1.4 : r.width + 1.2
        });
      }
      continue;
    }

    const w = r.width;
    for (const side of [-1, 1]) {
      const cx = r.x + (r.axis === 'z' ? side * (w / 2 + 0.22) : 0);
      const cz = r.z + (r.axis === 'x' ? side * (w / 2 + 0.22) : 0);
      curbItems.push({
        x: cx,
        y: y + 0.06,
        z: cz,
        sx: r.axis === 'x' ? r.length : 0.34,
        sy: 0.16,
        sz: r.axis === 'z' ? r.length : 0.34
      });

      if (kind === 'snow' || kind === 'glacier') {
        const count = Math.max(2, Math.floor(r.length / 7));
        for (let k = 0; k < count; k++) {
          const t = -r.length / 2 + 3 + (k / count) * (r.length - 6);
          const bx = r.x + (r.axis === 'x' ? t : side * (w / 2 + 0.85));
          const bz = r.z + (r.axis === 'z' ? t : side * (w / 2 + 0.85));
          if (layout.roads.some(o => o !== r && nearRect(bx, bz, roadRect(o), 0.7))) continue;
          if (!layout.land.some(l => nearRect(bx, bz, l, -0.4))) continue;
          snowBermItems.push({
            x: bx,
            y: y + 0.16,
            z: bz,
            ry: r.axis === 'x' ? 0 : Math.PI / 2,
            sx: 3.1 + random() * 1.4,
            sy: 0.48 + random() * 0.35,
            sz: 1.05 + random() * 0.45
          });
        }
      }
    }

    // Streetlight ground glow pools along BOTH z-axis and x-axis avenues
    if (r.axis === 'z') {
      for (let t = -r.length / 2 + 10; t < r.length / 2; t += 29) {
        const lx = r.x + r.width / 2 + 1.1;
        const lz = r.z + t;
        if (!layout.land.some(l => nearRect(lx, lz, l, -0.5))) continue;
        lightPoolItems.push({ x: lx - 0.6, y: y + 0.04, z: lz, sx: 4.4, sy: 1, sz: 4.4 });
      }
    } else if (r.axis === 'x') {
      for (let t = -r.length / 2 + 14; t < r.length / 2 - 6; t += 32) {
        const lx = r.x + t;
        const lz = r.z - r.width / 2 - 1.1;
        if (!layout.land.some(l => !['carrier', 'platform'].includes(l.style) && nearRect(lx, lz, l, -0.8))) continue;
        if (Math.hypot(lx - basePos.x, lz - basePos.z) < 19) continue;
        if (sites.some(s => Math.hypot(s.x - lx, s.z - lz) < 11)) continue;
        if (layout.roads.some(o => o !== r && nearRect(lx, lz, roadRect(o), 1.4))) continue;
        if (obstacles.some(o => nearRect(lx, lz, o, 1.4))) continue;
        lampPostItems.push({ x: lx, y: 3.55, z: lz, sx: 0.09, sy: 5.0, sz: 0.09 });
        lampArmItems.push({ x: lx, y: 6.02, z: lz + 0.5, sx: 0.13, sy: 0.1, sz: 1.1 });
        lampBulbItems.push({ x: lx, y: 5.98, z: lz + 0.96, sx: 0.34, sy: 0.12, sz: 0.42 });
        lightPoolItems.push({ x: lx, y: y + 0.04, z: lz + 0.6, sx: 4.4, sy: 1, sz: 4.4 });
      }
    }
  }

  // Complete 4-way crosswalks & stop bars at road intersections (world.js placed only +Z side)
  const xRoads = layout.roads.filter(r => r.axis === 'x' && !r.bridge);
  const zRoads = layout.roads.filter(r => r.axis === 'z' && !r.bridge);
  for (const a of xRoads) {
    for (const b of zRoads) {
      if (Math.abs(b.x - a.x) > a.length / 2 || Math.abs(a.z - b.z) > b.length / 2) continue;
      // North side (-z)
      for (let j = -2; j <= 2; j++) {
        crosswalkItems.push({ x: b.x + j * 0.7, y: 1.25, z: a.z - a.width / 2 - 1.1, sx: 0.32, sy: 0.025, sz: 1.5 });
      }
      // East and West sides (±x)
      for (const side of [-1, 1]) {
        for (let j = -2; j <= 2; j++) {
          crosswalkItems.push({ x: b.x + side * (b.width / 2 + 1.1), y: 1.25, z: a.z + j * 0.7, sx: 1.5, sy: 0.025, sz: 0.32 });
        }
      }
    }
  }

  addInstanced('remaster-curbs', boxGeo, curbMat, curbItems, 'high', false);
  addInstanced('remaster-bridge-ribs', boxGeo, trussMat, bridgeTrussItems, 'all', true);
  addInstanced('remaster-bridge-ramp-decks', boxGeo, trussMat, rampDeckItems, 'all', true);
  addInstanced('remaster-bridge-ramps', boxGeo, rampRoadMat, rampRoadItems, 'all', false);
  addInstanced('remaster-bridge-ramp-stripes', boxGeo, crossPaintMat, rampStripeItems, 'high', false);
  addInstanced('remaster-crosswalks', boxGeo, crossPaintMat, crosswalkItems, 'high', false);
  addInstanced('remaster-lamp-posts', cylGeo, trussMat, lampPostItems, 'high', true);
  addInstanced('remaster-lamp-arms', boxGeo, trussMat, lampArmItems, 'high', false);
  addInstanced('remaster-lamp-bulbs', boxGeo, lampBulbMat, lampBulbItems, 'high', false);
  addInstanced('remaster-light-pools', discGeo, poolMat, lightPoolItems, 'high', false);

  // 4. Snow-capped building roof drifts (Snow / Glacier)
  const roofSnowItems = [];
  if (kind === 'snow' || kind === 'glacier') {
    for (const b of layout.blocks) {
      if (b.h > 15) continue;
      if (sites.some(s => Math.hypot(s.x - b.x, s.z - b.z) < 11)) continue;
      roofSnowItems.push({
        x: b.x,
        y: b.h + 0.14,
        z: b.z,
        ry: (random() - 0.5) * 0.08,
        sx: b.w * 0.88,
        sy: 0.36,
        sz: b.d * 0.88
      });
    }
  }
  addInstanced('remaster-snow-berms', rockGeo, snowMat, [...snowBermItems, ...roofSnowItems], 'all', false);

  // 5. Layered 3D evergreen pine trees
  if (['snow', 'glacier', 'harbor', 'rain', 'citadel'].includes(kind)) {
    const foliageColor = kind === 'snow' || kind === 'glacier' ? '#2c5b63'
      : kind === 'rain' ? '#36635a'
      : kind === 'citadel' ? '#497b5f' : '#2b5f62';
    const pineMat = registerMat(new THREE.MeshStandardMaterial({
      color: foliageColor,
      roughness: 0.82,
      metalness: 0.04
    }));
    const pineTrunkMat = registerMat(new THREE.MeshStandardMaterial({
      color: '#463935',
      roughness: 0.92
    }));
    const coneTiers = [];
    const snowCaps = [];
    const trunks = [];
    const winter = kind === 'snow' || kind === 'glacier';

    for (let i = 0; i < 42; i++) {
      const tx = -94 + random() * 188, tz = -78 + random() * 148;
      if (!layout.land.some(l => !['carrier', 'platform'].includes(l.style) && nearRect(tx, tz, l, -2.5))) continue;
      if (Math.hypot(tx - basePos.x, tz - basePos.z) < 20) continue;
      if (sites.some(s => Math.hypot(s.x - tx, s.z - tz) < 12)) continue;
      if (layout.roads.some(r => nearRect(tx, tz, roadRect(r), 3.2))) continue;
      if (obstacles.some(o => nearRect(tx, tz, o, 2.6))) continue;

      const scale = 0.85 + random() * 0.55;
      trunks.push({ x: tx, y: 1.9, z: tz, sx: 0.2 * scale, sy: 1.8 * scale, sz: 0.2 * scale });
      for (let tier = 0; tier < 3; tier++) {
        const y = 2.7 + tier * 1.15 * scale;
        const r = (1.45 - tier * 0.34) * scale;
        const h = (1.85 - tier * 0.25) * scale;
        coneTiers.push({ x: tx, y, z: tz, ry: tier * 0.7, sx: r, sy: h, sz: r });
        if (winter) {
          snowCaps.push({ x: tx, y: y + h * 0.22, z: tz, ry: tier * 0.7, sx: r * 0.82, sy: h * 0.55, sz: r * 0.82 });
        }
      }
    }
    addInstanced('remaster-pine-trunks', cylGeo, pineTrunkMat, trunks, 'high', true);
    addInstanced('remaster-pine-boughs', coneGeo, pineMat, coneTiers, 'high', true);
    if (winter) addInstanced('remaster-pine-snow', coneGeo, snowMat, snowCaps, 'high', false);
  }

  // 6. 2-Axis Z-Avenue Living Traffic Vehicles & Interior Street Fabric
  const zTrafficRoads = zRoads.filter(r => r.length > 36);
  const zCars = [];
  if (zTrafficRoads.length && kind !== 'islands') {
    const zCarCount = Math.min(8, Math.max(3, zTrafficRoads.length * 2));
    for (let i = 0; i < zCarCount; i++) {
      const r = zTrafficRoads[i % zTrafficRoads.length];
      const z = r.z + (random() - 0.5) * (r.length - 8);
      const x = r.x + (i % 2 ? 1.4 : -1.4);
      const dir = i % 2 ? 1 : -1;
      zCars.push({
        x, z, dir, speed: 3.4 + random() * 3.2,
        min: r.z - r.length / 2 + 3, max: r.z + r.length / 2 - 3,
        color: ['#d98c62', '#6ea3ab', '#d8e2dc', '#4b687c'][i % 4]
      });
    }
  }

  // Ground-level micro-dressing inside empty inland lots (containers, parked cars, utility cabinets, bollards)
  const crateItems = [];
  const parkedCarBodyItems = [];
  const parkedCarCabItems = [];
  const cabinetItems = [];
  const canPlaceProp = (px, pz, w, d) =>
    layout.land.some(l => !['carrier', 'platform'].includes(l.style) && nearRect(px, pz, l, -3.0)) &&
    Math.hypot(px - basePos.x, pz - basePos.z) >= 21 &&
    !sites.some(s => Math.hypot(s.x - px, s.z - pz) < 12) &&
    !layout.roads.some(r => nearRect(px, pz, roadRect(r), 2.4)) &&
    !(layout.paths ?? []).some(p => Math.hypot(px - (p.x1 + p.x2) * 0.5, pz - (p.z1 + p.z2) * 0.5) < 12) &&
    !obstacles.some(o => nearRect(px, pz, o, Math.max(w, d) * 0.5 + 1.8));

  const crateColors = kind === 'harbor' || kind === 'canal' || kind === 'rain'
    ? ['#c86f49', '#3a7a82', '#315472', '#c8a656']
    : kind === 'canyon' || kind === 'wildfire' || kind === 'volcano'
    ? ['#8c644c', '#546668', '#a86b42', '#6a5b54']
    : ['#28526c', '#d46936', '#4a6b7c', '#cbdce2'];

  if (kind !== 'islands') {
    for (let i = 0; i < 42; i++) {
      const px = -92 + random() * 184;
      const pz = -76 + random() * 150;
      const ry = (Math.floor(random() * 4) * Math.PI) / 2;
      const mode = i % 3;
      if (mode === 0 && canPlaceProp(px, pz, 4.4, 2.4)) {
        crateItems.push({
          x: px, y: 1.85, z: pz, ry,
          sx: 3.6 + random() * 1.1, sy: 1.5 + random() * 0.6, sz: 1.8 + random() * 0.4,
          color: crateColors[i % crateColors.length]
        });
      } else if (mode === 1 && canPlaceProp(px, pz, 2.8, 1.5)) {
        const dir = random() > 0.5 ? 1 : -1;
        parkedCarBodyItems.push({
          x: px, y: 1.46, z: pz, ry,
          sx: 2.6, sy: 0.64, sz: 1.28,
          color: crateColors[(i + 1) % crateColors.length]
        });
        parkedCarCabItems.push({
          x: px - Math.cos(ry) * 0.16 * dir, y: 1.88, z: pz + Math.sin(ry) * 0.16 * dir, ry,
          sx: 1.3, sy: 0.42, sz: 1.08
        });
      } else if (canPlaceProp(px, pz, 1.8, 1.8)) {
        cabinetItems.push({
          x: px, y: 1.72, z: pz, ry,
          sx: 1.2 + random() * 0.5, sy: 1.3 + random() * 0.4, sz: 0.9 + random() * 0.3
        });
      }
    }
  }

  const propStdMat = registerMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.56,
    metalness: 0.25
  }));
  const propGlassMat = registerMat(new THREE.MeshStandardMaterial({
    color: '#224a5e',
    roughness: 0.18,
    metalness: 0.65
  }));
  const headlightMat = registerMat(new THREE.MeshBasicMaterial({ color: '#ffdf9e' }));
  const taillightMat = registerMat(new THREE.MeshBasicMaterial({ color: '#ff5268' }));

  addInstanced('remaster-yard-containers', boxGeo, propStdMat, crateItems, 'high', true);
  addInstanced('remaster-parked-cars', boxGeo, propStdMat, parkedCarBodyItems, 'high', true);
  addInstanced('remaster-parked-cabins', boxGeo, propGlassMat, parkedCarCabItems, 'high', false);
  addInstanced('remaster-utility-cabinets', boxGeo, trussMat, cabinetItems, 'high', true);

  let zCarBodyMesh = null, zCarCabinMesh = null, zCarHeadMesh = null, zCarTailMesh = null;
  if (zCars.length) {
    const zBodies = zCars.map(c => ({ x: c.x, y: 1.76, z: c.z, sx: 1.3, sy: 0.66, sz: 2.7, color: c.color }));
    const zCabins = zCars.map(c => ({ x: c.x, y: 2.18, z: c.z - 0.18 * c.dir, sx: 1.12, sy: 0.42, sz: 1.32 }));
    const zHeads = zCars.map(c => ({ x: c.x, y: 1.72, z: c.z + c.dir * 1.38, sx: 1.04, sy: 0.14, sz: 0.07 }));
    const zTails = zCars.map(c => ({ x: c.x, y: 1.74, z: c.z - c.dir * 1.38, sx: 0.98, sy: 0.13, sz: 0.07 }));
    zCarBodyMesh = addInstanced('remaster-z-traffic-body', boxGeo, propStdMat, zBodies, 'all', true, true);
    zCarCabinMesh = addInstanced('remaster-z-traffic-cabin', boxGeo, propGlassMat, zCabins, 'all', false, true);
    zCarHeadMesh = addInstanced('remaster-z-traffic-head', boxGeo, headlightMat, zHeads, 'all', false, true);
    zCarTailMesh = addInstanced('remaster-z-traffic-tail', boxGeo, taillightMat, zTails, 'all', false, true);
  }

  // 7. Sculpted scenic ocean/harbor/fjord ships anchored safely clear of land & rescue lanes
  const scenicShipCoords = kind === 'harbor' ? [[122, 72, 0.35, 19], [-118, 22, -0.4, 15]]
    : kind === 'islands' ? [[-98, 4, 0.7, 14], [104, -18, -0.6, 16]]
    : kind === 'snow' ? [[-28, -94, 0.2, 18], [32, 92, 2.8, 15]]
    : kind === 'rain' ? [[-34, 88, 1.2, 13]]
    : [];

  if (scenicShipCoords.length) {
    const shipGeo = registerGeo(createShipHullGeometry());
    const hullPbr = createSurfacePbrMaps('plate', 128, 3);
    ownedTextures.push(hullPbr.normalMap, hullPbr.roughnessMap);
    const shipHullMat = registerMat(new THREE.MeshStandardMaterial({
      color: '#274254',
      roughness: 0.45,
      metalness: 0.35,
      normalMap: hullPbr.normalMap,
      roughnessMap: hullPbr.roughnessMap
    }));
    const deckMat = registerMat(new THREE.MeshStandardMaterial({ color: '#d17b4e', roughness: 0.65, metalness: 0.1 }));
    const cabinMat = registerMat(new THREE.MeshStandardMaterial({ color: '#e6eee6', roughness: 0.48, metalness: 0.12 }));
    const beaconMat = registerMat(new THREE.MeshBasicMaterial({ color: '#ffd98a' }));

    for (const [sx, sz, ry, length] of scenicShipCoords) {
      if (layout.land.some(r => nearRect(sx, sz, r, length * 0.65))) continue;
      if (sites.some(s => s.platform && s.platform.path?.some(p => Math.hypot(p.x - sx, p.z - sz) < 22))) continue;
      const ship = new THREE.Group();
      ship.position.set(sx, waterLevel + 0.1, sz);
      ship.rotation.y = ry;

      const beam = length * 0.34;
      const hull = new THREE.Mesh(shipGeo, shipHullMat);
      hull.scale.set(beam, 2.2, length);
      hull.castShadow = true; hull.receiveShadow = true;

      const deck = new THREE.Mesh(boxGeo, deckMat);
      deck.position.set(0, 2.28, length * 0.03);
      deck.scale.set(beam * 0.72, 0.22, length * 0.74);

      const bridge = new THREE.Mesh(boxGeo, cabinMat);
      bridge.position.set(0, 3.35, length * 0.16);
      bridge.scale.set(beam * 0.56, 1.9, length * 0.26);
      bridge.castShadow = true;

      const mast = new THREE.Mesh(cylGeo, trussMat);
      mast.position.set(0, 4.9, length * 0.16);
      mast.scale.set(0.12, 1.7, 0.12);

      const lamp = new THREE.Mesh(boxGeo, beaconMat);
      lamp.position.set(0, 5.85, length * 0.16);
      lamp.scale.set(0.32, 0.22, 0.32);

      ship.add(hull, deck, bridge, mast, lamp);
      root.add(ship);
      animatedBoats.push({ ship, baseY: waterLevel + 0.12, phase: sx * 0.13 + sz * 0.07 });
    }
  }

  const carDummy = new THREE.Object3D();
  const lavaMats = ['box:lava', 'cylinder:lava', 'box:lavaCore', 'cylinder:lavaCore']
    .map(name => world?.group?.getObjectByName(name)?.material)
    .filter(m => m?.userData?.uTime);

  let disposed = false;
  let lastTrafficTime = 0;
  root.userData = {
    update(time, settings) {
      if (disposed) return;
      const low = settings?.quality === 'low';
      const reduced = !!settings?.reduceMotion;
      for (const child of root.children) {
        if (child.userData.tier === 'high') child.visible = !low;
      }
      for (const lm of lavaMats) lm.userData.uTime.value = reduced ? 0 : time;

      if (!reduced) {
        for (const b of animatedBoats) {
          b.ship.position.y = b.baseY + Math.sin(time * 1.1 + b.phase) * 0.14;
          b.ship.rotation.z = Math.sin(time * 0.8 + b.phase) * 0.025;
        }
        for (const f of foamStrips) {
          if (f.material) f.material.opacity = (kind === 'volcano' ? 0.48 : 0.22) + 0.09 * Math.sin(time * 2.1);
        }
        const dt = Math.max(0, Math.min(0.1, time - lastTrafficTime));
        if (dt > 0 && zCars.length) {
          for (let i = 0; i < zCars.length; i++) {
            const c = zCars[i];
            c.z += c.dir * c.speed * dt;
            if (c.z > c.max) c.z = c.min;
            if (c.z < c.min) c.z = c.max;
            carDummy.rotation.set(0, 0, 0);
            carDummy.position.set(c.x, 1.76, c.z);
            carDummy.scale.set(1.3, 0.66, 2.7);
            carDummy.updateMatrix();
            zCarBodyMesh?.setMatrixAt(i, carDummy.matrix);
            carDummy.position.set(c.x, 2.18, c.z - 0.18 * c.dir);
            carDummy.scale.set(1.12, 0.42, 1.32);
            carDummy.updateMatrix();
            zCarCabinMesh?.setMatrixAt(i, carDummy.matrix);
            carDummy.position.set(c.x, 1.72, c.z + c.dir * 1.38);
            carDummy.scale.set(1.04, 0.14, 0.07);
            carDummy.updateMatrix();
            zCarHeadMesh?.setMatrixAt(i, carDummy.matrix);
            carDummy.position.set(c.x, 1.74, c.z - c.dir * 1.38);
            carDummy.scale.set(0.98, 0.13, 0.07);
            carDummy.updateMatrix();
            zCarTailMesh?.setMatrixAt(i, carDummy.matrix);
          }
          if (zCarBodyMesh) zCarBodyMesh.instanceMatrix.needsUpdate = true;
          if (zCarCabinMesh) zCarCabinMesh.instanceMatrix.needsUpdate = true;
          if (zCarHeadMesh) zCarHeadMesh.instanceMatrix.needsUpdate = true;
          if (zCarTailMesh) zCarTailMesh.instanceMatrix.needsUpdate = true;
        }
      }
      lastTrafficTime = time;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const im of ownedInstanced) im.dispose();
      for (const g of ownedGeometries) g.dispose();
      for (const t of ownedTextures) t.dispose();
      for (const m of ownedMaterials) m.dispose();
      root.clear();
      root.removeFromParent();
    }
  };

  return root;
}
