import * as THREE from 'three';
import { getMapLayout } from './map-layouts.js';
import { createSurfacePbrMaps } from './procedural-textures.js';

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

function buildMountainRibbon(points, depthSteps, maxHeight, baseY, seed, palette, ownedGeos, ownedMats) {
  const cols = points.length;
  const rows = depthSteps;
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
    // Arch envelope peaks around v = 0.52 and tapers smoothly back to baseY
    const crossProfile = Math.sin(Math.pow(v, 0.82) * Math.PI);
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1);
      const [px, pz, nx, nz] = points[c];
      const lateralTaper = Math.sin(u * Math.PI);
      const depthOffset = v * palette.depth;
      const wx = px + nx * depthOffset;
      const wz = pz + nz * depthOffset;
      const ridge = ridgeFbm(wx * 0.017, wz * 0.017, seed, 4);
      const crag = noise2(wx * 0.055, wz * 0.055, seed + 99);
      const hFrac = crossProfile * (0.28 + 0.72 * ridge) * (0.35 + 0.65 * Math.pow(lateralTaper, 0.35));
      const wy = baseY + hFrac * maxHeight + crag * 2.4 * crossProfile;

      const idx = r * cols + c;
      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = wy;
      positions[idx * 3 + 2] = wz;
      uvs[idx * 2] = u * 16;
      uvs[idx * 2 + 1] = v * 4;

      const elev = Math.max(0, Math.min(1, (wy - baseY) / Math.max(1, maxHeight)));
      if (elev < 0.32) tmpC.copy(lowC).lerp(midC, elev / 0.32);
      else if (elev < 0.68) tmpC.copy(midC).lerp(highC, (elev - 0.32) / 0.36);
      else tmpC.copy(highC).lerp(snowC, (elev - 0.68) / 0.32);
      // Subtle ambient occlusion in lower valleys
      tmpC.multiplyScalar(0.84 + 0.22 * elev);
      colors[idx * 3] = tmpC.r;
      colors[idx * 3 + 1] = tmpC.g;
      colors[idx * 3 + 2] = tmpC.b;
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = a + 1;
      const d = (r + 1) * cols + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  ownedGeos.push(geometry);

  const pbr = createSurfacePbrMaps(palette.surface ?? 'rock', 128, 1);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: palette.roughness ?? 0.88,
    metalness: palette.metalness ?? 0.04,
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: pbr.roughnessMap,
    side: THREE.DoubleSide
  });
  ownedMats.push(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return { mesh, textures: [pbr.normalMap, pbr.roughnessMap] };
}

function makeRibbonPath(x0, z0, x1, z1, nx, nz, count) {
  const pts = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    pts.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx, nz]);
  }
  return pts;
}

const MOUNTAIN_THEMES = {
  snow: { low: '#2a455a', mid: '#56758c', high: '#a9c5d4', crest: '#eff8fc', depth: 115, height: 66, baseY: -5, surface: 'snow', roughness: 0.72 },
  glacier: { low: '#234a62', mid: '#4e88a3', high: '#9cd2e0', crest: '#f2fbff', depth: 120, height: 74, baseY: -6, surface: 'ice', roughness: 0.56 },
  canyon: { low: '#5d382c', mid: '#9c5a3f', high: '#cf885a', crest: '#ecc293', depth: 110, height: 54, baseY: -15, surface: 'rock', roughness: 0.94 },
  volcano: { low: '#26232b', mid: '#493c42', high: '#6c514d', crest: '#c86a44', depth: 115, height: 62, baseY: -4.5, surface: 'basalt', roughness: 0.88 },
  wildfire: { low: '#2b282b', mid: '#524943', high: '#7e6f5c', crest: '#b89b79', depth: 110, height: 50, baseY: -4.5, surface: 'rock', roughness: 0.92 },
  harbor: { low: '#15283a', mid: '#264458', high: '#3f6374', crest: '#688995', depth: 105, height: 42, baseY: -3, surface: 'rock', roughness: 0.88 },
  canal: { low: '#132238', mid: '#253c56', high: '#3f5a75', crest: '#6a87a1', depth: 105, height: 40, baseY: -3, surface: 'rock', roughness: 0.88 },
  rain: { low: '#223842', mid: '#3a575e', high: '#58787b', crest: '#83a1a0', depth: 105, height: 44, baseY: -3.5, surface: 'rock', roughness: 0.72 },
  islands: { low: '#13273a', mid: '#284556', high: '#486b74', crest: '#7ea1a3', depth: 95, height: 38, baseY: -3.5, surface: 'rock', roughness: 0.86 },
  citadel: { low: '#435152', mid: '#6e7c76', high: '#a8a391', crest: '#dfd3b5', depth: 110, height: 52, baseY: -4, surface: 'stone', roughness: 0.86 }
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

  const addInstanced = (name, geometry, material, items, tier = 'all', castShadow = false) => {
    if (!items.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.name = name;
    mesh.userData.tier = tier;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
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

  // 1. High-resolution sculpted horizon mountain ranges framing all 10 maps
  const mTheme = MOUNTAIN_THEMES[kind] ?? MOUNTAIN_THEMES.harbor;
  const ranges = [
    makeRibbonPath(-270, -118, 270, -118, 0, -1, 76),
    makeRibbonPath(-122, 115, -122, -135, -1, 0, 56),
    makeRibbonPath(122, -135, 122, 115, 1, 0, 56)
  ];
  ranges.forEach((pts, idx) => {
    const { mesh, textures } = buildMountainRibbon(
      pts, 14, mTheme.height * (idx === 0 ? 1 : 0.72), mTheme.baseY,
      (mission.seed ?? 47) + idx * 173, mTheme, ownedGeometries, ownedMaterials
    );
    mesh.name = 'remaster-mountain-' + idx;
    mesh.userData.tier = idx === 0 ? 'all' : 'high';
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
    for (let x = land.x - land.w / 2 + 2; x <= land.x + land.w / 2 - 2; x += step) {
      perimeterPts.push([x, land.z - land.d / 2, 0, -1]);
      perimeterPts.push([x, land.z + land.d / 2, 0, 1]);
    }
    for (let z = land.z - land.d / 2 + 2; z <= land.z + land.d / 2 - 2; z += step) {
      perimeterPts.push([land.x - land.w / 2, z, -1, 0]);
      perimeterPts.push([land.x + land.w / 2, z, 1, 0]);
    }

    for (const [px, pz, nx, nz] of perimeterPts) {
      // Skip edges directly touching another land slab (seamless joints)
      const probeX = px + nx * 2.8, probeZ = pz + nz * 2.8;
      if (layout.land.some(other => other !== land && nearRect(probeX, probeZ, other, 0.2))) continue;
      // Keep bridge landings clean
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

  // Floating brash ice plates in Snow/Glacier open water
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

  // 3. Upgraded road curbs, plowed snowbanks & illuminated streetlamp ground light pools
  const curbItems = [];
  const lightPoolItems = [];
  const bridgeTrussItems = [];
  const curbMat = registerMat(new THREE.MeshStandardMaterial({
    color: kind === 'canyon' ? '#c89e76' : kind === 'snow' || kind === 'glacier' ? '#9cb9c6' : '#586e7a',
    roughness: 0.72,
    metalness: 0.12
  }));
  const poolColor = kind === 'canal' ? '#58e8e6' : kind === 'citadel' ? '#ffe09c' : '#ffcf8a';
  const poolMat = registerMat(new THREE.MeshBasicMaterial({
    color: poolColor,
    transparent: true,
    opacity: ['harbor', 'canal', 'islands', 'rain', 'snow'].includes(kind) ? 0.16 : 0.08,
    depthWrite: false
  }));
  const trussMat = registerMat(new THREE.MeshStandardMaterial({
    color: kind === 'canyon' ? '#91634c' : kind === 'canal' ? '#3d6f7b' : '#4a6473',
    roughness: 0.45,
    metalness: 0.65
  }));

  for (const r of layout.roads) {
    const y = r.y ?? 1.2;
    if (r.bridge) {
      // Sculpted under-deck bridge ribs & piers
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
      continue;
    }

    // Beveled concrete road curbs along both edges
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

      // Snow & Glacier: plowed winter snow berms framing every road shoulder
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

    // Streetlight ground glow pools along z-axis avenues
    if (r.axis === 'z') {
      for (let t = -r.length / 2 + 10; t < r.length / 2; t += 29) {
        const lx = r.x + r.width / 2 + 1.1;
        const lz = r.z + t;
        if (!layout.land.some(l => nearRect(lx, lz, l, -0.5))) continue;
        lightPoolItems.push({ x: lx - 0.6, y: y + 0.04, z: lz, sx: 4.2, sy: 1, sz: 4.2 });
      }
    }
  }

  addInstanced('remaster-curbs', boxGeo, curbMat, curbItems, 'high', false);
  addInstanced('remaster-bridge-ribs', boxGeo, trussMat, bridgeTrussItems, 'all', true);
  addInstanced('remaster-light-pools', discGeo, poolMat, lightPoolItems, 'high', false);

  // 4. Snow-capped building roof drifts (Snow / Glacier) & rooftop detail accents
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

  // 5. Layered 3D evergreen pine trees (replacing flat/sparse cones in winter, harbor, rain, citadel)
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

  // 6. Sculpted scenic ocean/harbor/fjord ships anchored safely clear of land & rescue lanes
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

  let disposed = false;
  root.userData = {
    update(time, settings) {
      if (disposed) return;
      const low = settings?.quality === 'low';
      const reduced = !!settings?.reduceMotion;
      for (const child of root.children) {
        if (child.userData.tier === 'high') child.visible = !low;
      }
      if (!reduced) {
        for (const b of animatedBoats) {
          b.ship.position.y = b.baseY + Math.sin(time * 1.1 + b.phase) * 0.14;
          b.ship.rotation.z = Math.sin(time * 0.8 + b.phase) * 0.025;
        }
        for (const f of foamStrips) {
          if (f.material) f.material.opacity = (kind === 'volcano' ? 0.48 : 0.22) + 0.09 * Math.sin(time * 2.1);
        }
      }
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
