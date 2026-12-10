import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WORLD } from './config.js';
import { HORIZON_PROFILES, sampleHorizonSurfaceHeight } from './horizon-landscape.js';
import { createConiferCrownGeometry } from './vegetation-geometry.js';
import { createTerrainSampler } from './terrain-mesh.js';

const TAU = Math.PI * 2;

function bakePerimeterParts(parts) {
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  const geos = parts.map(({ geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color = '#ffffff' }) => {
    const base = geo.clone();
    for (const attrName of Object.keys(base.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal') {
        base.deleteAttribute(attrName);
      }
    }
    if (!base.getAttribute('normal')) base.computeVertexNormals();
    const owned = base.index ? base : mergeVertices(base, 1e-4);
    if (owned !== base) base.dispose();
    p.set(...pos);
    e.set(...rot);
    q.setFromEuler(e);
    s.set(...scale);
    m4.compose(p, q, s);
    owned.applyMatrix4(m4);
    const count = owned.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    c.set(color);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    owned.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return owned;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

function makeRng(seed = 101) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, z, seed = 29) {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothRingJitter(angle, seed, amp = 0.14) {
  return 1.0
    + amp * 0.55 * Math.sin(angle * 3.0 + seed * 1.13)
    + amp * 0.30 * Math.cos(angle * 5.0 - seed * 0.77)
    + amp * 0.15 * Math.sin(angle * 8.0 + seed * 2.05);
}

function buildIndexedLatheWithCreases(bands, sides, { capTop = true, capBottom = false, radialJitter = 0.14, seed = 41 } = {}) {
  // Each band is [r0, y0, r1, y1] or smooth ring sequence; crease splits occur
  // between distinct bands (>40 deg slope steps) while every ring shares 100% of
  // its circumferential vertices across >=3 triangles for silky lateral shading.
  const positions = [];
  const indices = [];

  const pushRing = (r, y, ri) => {
    const baseIdx = positions.length / 3;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU + ri * 0.018;
      const jit = smoothRingJitter(a, seed + ri * 0.35, radialJitter);
      positions.push(Math.cos(a) * r * jit, y, Math.sin(a) * r * jit);
    }
    return baseIdx;
  };

  const stitchRings = (ringA, ringB) => {
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      indices.push(ringA + i, ringB + n, ringB + i);
      indices.push(ringA + i, ringA + n, ringB + n);
    }
  };

  for (let bi = 0; bi < bands.length; bi++) {
    const seg = bands[bi];
    let prevRing = pushRing(seg[0][0], seg[0][1], bi * 3);
    for (let k = 1; k < seg.length; k++) {
      const nextRing = pushRing(seg[k][0], seg[k][1], bi * 3 + k);
      stitchRings(prevRing, nextRing);
      prevRing = nextRing;
    }
  }

  if (capTop) {
    const lastSeg = bands[bands.length - 1];
    const [topR, topY] = lastSeg[lastSeg.length - 1];
    const capRing = pushRing(topR, topY, 99);
    const centerIdx = positions.length / 3;
    positions.push(0, topY + 0.012, 0);
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      indices.push(centerIdx, capRing + i, capRing + n);
    }
  }

  if (capBottom) {
    const [botR, botY] = bands[0][0];
    const botRing = pushRing(botR, botY, 101);
    const botCenter = positions.length / 3;
    positions.push(0, botY, 0);
    for (let i = 0; i < sides; i++) {
      const n = (i + 1) % sides;
      indices.push(botCenter, botRing + n, botRing + i);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createSteppedButteGeometry() {
  // 28 radial segments (>=24) with smooth cliff faces and crisp >42 deg plateau ledges
  const bands = [
    [[1.18, 0.0], [1.08, 0.12], [1.01, 0.23]],
    [[1.01, 0.23], [0.86, 0.28]],
    [[0.86, 0.28], [0.84, 0.43], [0.81, 0.57]],
    [[0.81, 0.57], [0.65, 0.63]],
    [[0.65, 0.63], [0.62, 0.80], [0.59, 0.95]],
    [[0.59, 0.95], [0.54, 1.0]]
  ];
  return buildIndexedLatheWithCreases(bands, 28, { capTop: true, radialJitter: 0.16, seed: 41 });
}

function createSeaArchGeometry() {
  const steps = 18;
  const crossSides = 14;
  const positions = [];
  const indices = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = (t - 0.5) * 2.0;
    const archY = 1.0 - u * u * 1.12;
    const thickness = 0.17 + Math.pow(Math.abs(u), 1.7) * 0.34;
    const depth = 0.29 + Math.pow(Math.abs(u), 1.4) * 0.42;
    const cx = u * 1.0;
    for (let k = 0; k < crossSides; k++) {
      const a = (k / crossSides) * TAU;
      const jag = smoothRingJitter(a + i * 0.22, 73, 0.14);
      positions.push(
        cx + Math.cos(a) * thickness * 0.45 * jag,
        archY + Math.sin(a) * thickness * 0.85 * jag,
        Math.cos(a + 1.1) * depth * jag
      );
    }
  }
  for (let i = 0; i < steps; i++) {
    const aBase = i * crossSides;
    const bBase = (i + 1) * crossSides;
    for (let k = 0; k < crossSides; k++) {
      const n = (k + 1) % crossSides;
      indices.push(aBase + k, bBase + k, bBase + n);
      indices.push(aBase + k, bBase + n, aBase + n);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createCypressCrownGeometry() {
  const geo = new THREE.ConeGeometry(0.42, 1.0, 14, 4);
  geo.translate(0, 0.5, 0);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const bulge = Math.sin(Math.min(1, y * 1.1) * Math.PI) * 0.32 + 0.72;
    const jitter = smoothRingJitter(ang + y * 1.4, 19, 0.10);
    pos.setXYZ(i, x * bulge * jitter, y, z * bulge * jitter);
  }
  geo.computeVertexNormals();
  return geo;
}

function createIcebergGeometry() {
  // 24-sided indexed tabular/sculpted iceberg with crisp upper table crease
  const bands = [
    [[1.06, 0.0], [0.94, 0.34], [0.82, 0.68], [0.72, 0.94]],
    [[0.72, 0.94], [0.66, 1.0]]
  ];
  const geo = buildIndexedLatheWithCreases(bands, 24, { capTop: true, radialJitter: 0.19, seed: 97 });
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    if (y > 0.72) pos.setY(i, y + x * 0.11);
  }
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function createSnagGeometry() {
  const parts = [];
  const trunk = (x0, y0, z0, x1, y1, z1, r0, r1) => {
    const segs = 8;
    const positions = [];
    const indices = [];
    for (let ring = 0; ring < 2; ring++) {
      const cx = ring ? x1 : x0, cy = ring ? y1 : y0, cz = ring ? z1 : z0;
      const rad = ring ? r1 : r0;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * TAU;
        positions.push(cx + Math.cos(a) * rad, cy, cz + Math.sin(a) * rad);
      }
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      indices.push(i, segs + n, segs + i);
      indices.push(i, n, segs + n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    parts.push(g);
  };
  trunk(0, 0, 0, 0.08, 1.0, 0.03, 0.12, 0.03);
  trunk(0.03, 0.44, 0.01, 0.38, 0.72, 0.14, 0.055, 0.015);
  trunk(0.05, 0.62, 0.02, -0.32, 0.86, -0.18, 0.05, 0.015);
  trunk(0.06, 0.75, 0.02, 0.16, 0.94, -0.26, 0.035, 0.012);
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  return merged;
}

function createShipHullGeo() {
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
    bevelThickness: 0.12,
    bevelSize: 0.07,
    bevelSegments: 2
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

function createBeaconPulseMaterial() {
  const uTime = { value: 0 };
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    toneMapped: false,
    vertexShader: `
      varying vec3 vCol;
      varying float vPhase;
      void main() {
        #ifdef USE_INSTANCING_COLOR
          vCol = instanceColor;
        #else
          vCol = vec3(1.0, 0.35, 0.25);
        #endif
        vPhase = 0.0;
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          vPhase = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vCol;
      varying float vPhase;
      void main() {
        float pulse = 0.35 + 1.55 * pow(0.5 + 0.5 * sin(uTime * 3.4 + vPhase), 4.0);
        gl_FragColor = vec4(vCol * pulse, 1.0);
      }`
  });
  mat.userData.uTime = uTime;
  return mat;
}

export function buildHorizonPerimeter(ctx, world, mission) {
  const {
    kind, layout, waterLevel, root,
    registerGeo, registerMat, addInstanced, animatedBoats,
    boxGeo, cylGeo, rockGeo0, rockGeo1, rockGeo2, surfGeo,
    shoreRockMat, snowMat, foamMat, trussMat, curbMat, foamItems
  } = ctx;

  const seed = mission.seed ?? 47;
  const profile = HORIZON_PROFILES[kind] ?? HORIZON_PROFILES.harbor;
  const seaLevel = profile.seaLevel ?? waterLevel ?? -0.75;
  const floorY = layout.terrain === 'lava' ? -3.32
    : layout.terrain === 'dry' ? (kind === 'canyon' ? -14.85 : -4.15)
    : layout.terrain === 'frozen' ? -4.45
    : waterLevel;
  const random = makeRng(seed + 4271);

  const sampleTerrainY = (x, z) => {
    const r = Math.hypot(x, z);
    if (r < 149.5) return floorY;
    if (r <= 222) return sampleHorizonSurfaceHeight(kind, seed, x, z, 0);
    if (r <= 232) {
      return Math.max(
        sampleHorizonSurfaceHeight(kind, seed, x, z, 0),
        sampleHorizonSurfaceHeight(kind, seed, x, z, 1)
      );
    }
    return sampleHorizonSurfaceHeight(kind, seed, x, z, 1);
  };

  const sampleSlope = (x, z) => {
    const c = sampleTerrainY(x, z);
    const dx = (sampleTerrainY(x + 2.5, z) - c) / 2.5;
    const dz = (sampleTerrainY(x, z + 2.5) - c) / 2.5;
    return Math.hypot(dx, dz);
  };

  // Strict flight corridor clearance for elevated structures
  const clearsFlightRect = (x, z, pad = 6) =>
    x < WORLD.minX - pad || x > WORLD.maxX + pad || z < WORLD.minZ - pad || z > WORLD.maxZ + pad;

  const perimeterAnimators = [];
  const perimeterTurbines = [];
  const outerFreighterRecords = [];
  const outerTurbineBases = [];
  const outerTurbineMasts = [];
  const outerTurbineNacelles = [];
  const outerTurbineHubs = [];

  const beaconMat = registerMat(createBeaconPulseMaterial());
  perimeterAnimators.push(t => { beaconMat.userData.uTime.value = t; });

  const archStructMat = registerMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.78,
    metalness: 0.08,
    flatShading: false
  }));

  const glowWindowMat = registerMat(new THREE.MeshBasicMaterial({
    color: '#ffffff'
  }));

  let shipGeo = null;
  let outerTurbineMat = null;
  let outerBladeGeo = null;

  // Batch collectors across systemic & biome builders
  const beaconItems = [];
  const perimeterRock0 = [];
  const perimeterRock1 = [];
  const perimeterRock2 = [];
  const perimeterButtes = [];
  const perimeterArches = [];
  const perimeterBlocks = [];
  const perimeterGlows = [];
  const perimeterTruss = [];
  const outerFoamItems = [];
  const coniferTrunks = [];
  const coniferCrowns = [];
  const coniferSnowCaps = [];
  const snagItems = [];
  const cypressCrowns = [];

  const rockPalette = kind === 'canyon' ? ['#a66242', '#bc7a52', '#864c37', '#cc9065']
    : kind === 'volcano' ? ['#3d383d', '#544647', '#2e2b31', '#695149']
    : kind === 'wildfire' ? ['#4a453f', '#60574a', '#353431', '#776a59']
    : kind === 'snow' ? ['#566d7a', '#6d8591', '#8ba1ab']
    : kind === 'glacier' ? ['#456b7d', '#5c8496', '#84abbc']
    : kind === 'citadel' ? ['#a6a08b', '#8d8b79', '#bab29a']
    : kind === 'islands' ? ['#3e4c54', '#506066', '#677475']
    : ['#3c4e59', '#4d6069', '#617176'];

  // ---------------------------------------------------------------------------
  // A. SYSTEMIC 360° FOOTHILL & COASTAL TRANSITION SCATTER (all 10 missions)
  // Bridges sculptedTerrain (x:-118..118, z:-100..96) & horizon innerR=150
  // ---------------------------------------------------------------------------
  // 1. Transitional talus boulders & outer coastal reef outcrops (r = 114..164)
  for (let i = 0; i < 64; i++) {
    const angle = (i / 64) * TAU + (random() - 0.5) * 0.08;
    const rad = 115 + random() * 48;
    const rx = Math.cos(angle) * rad;
    const rz = Math.sin(angle) * rad;
    if (!clearsFlightRect(rx, rz, 6)) continue;
    // Respect Frostline northern ridges & Polar northern/side walls
    if (kind === 'snow' && rz < -118 && Math.abs(rx) < 175) continue;
    if (kind === 'glacier' && rz < -88) continue;

    const ty = sampleTerrainY(rx, rz);
    const isSubmerged = ty < seaLevel - 0.2;
    if (isWaterBiomeCheck(layout) && isSubmerged && kind !== 'islands' && kind !== 'citadel' && random() > 0.35) continue;

    const y = rad >= 152 ? ty - 0.3 : floorY + 0.25;
    const s = 1.9 + random() * 3.4;
    const item = {
      x: rx, y, z: rz,
      ry: random() * TAU,
      rx: (random() - 0.5) * 0.25,
      sx: s * (0.9 + random() * 0.6),
      sy: (0.65 + random() * 0.95) * s * 0.45,
      sz: s * (0.9 + random() * 0.6),
      color: rockPalette[Math.floor(random() * rockPalette.length)]
    };
    const v = i % 3;
    if (v === 0) perimeterRock0.push(item);
    else if (v === 1) perimeterRock1.push(item);
    else perimeterRock2.push(item);

    if (kind === 'islands' && isSubmerged && y > floorY - 0.5) {
      outerFoamItems.push({ x: rx, y: waterLevel + 0.07, z: rz, ry: angle, sx: s * 2.2, sy: 1, sz: 2.8 });
    }
  }

  // 2. 360° Biome Forests across the outer mountain ring (r = 156..296)
  if (profile.vegetation > 0.2) {
    const targetTrees = kind === 'snow' ? 165
      : kind === 'rain' ? 140
      : kind === 'wildfire' ? 145
      : kind === 'citadel' ? 92
      : kind === 'islands' ? 46
      : 105;
    let attempts = 0;
    while (coniferCrowns.length + cypressCrowns.length + snagItems.length < targetTrees && attempts < targetTrees * 7) {
      attempts++;
      const angle = random() * TAU;
      const rad = 162 + random() * 44;
      const tx = Math.cos(angle) * rad;
      const tz = Math.sin(angle) * rad;
      if (kind === 'snow' && tz < -118 && Math.abs(tx) < 185) continue;
      if ((kind === 'harbor' || kind === 'canal') && tz < -105 && Math.abs(tx) < 195) continue;
      const ty = sampleTerrainY(tx, tz) - 1.35;
      if (ty < seaLevel + 2.4) continue;
      const maxTreeAlt = kind === 'snow' ? 38 : kind === 'citadel' ? 28 : 40;
      if (ty > maxTreeAlt) continue;
      if (sampleSlope(tx, tz) > 0.28) continue;

      const scale = 1.05 + random() * 0.95;
      if (kind === 'citadel') {
        coniferTrunks.push({ x: tx, y: ty + 0.8 * scale, z: tz, sx: 0.22 * scale, sy: 1.6 * scale, sz: 0.22 * scale, color: '#584b3e' });
        cypressCrowns.push({
          x: tx, y: ty + 1.2 * scale, z: tz,
          ry: random() * TAU,
          sx: 1.25 * scale, sy: 4.8 * scale, sz: 1.25 * scale,
          color: ['#2d4732', '#395738', '#425e3b'][Math.floor(random() * 3)]
        });
      } else if (kind === 'wildfire') {
        const burnZone = Math.sin(tx * 0.021 + tz * 0.017) + (random() - 0.5) * 0.45;
        if (burnZone > 0.15) {
          snagItems.push({
            x: tx, y: ty - 0.2, z: tz, ry: random() * TAU,
            rx: (random() - 0.5) * 0.14,
            sx: 1.6 * scale, sy: 5.5 * scale, sz: 1.6 * scale,
            color: burnZone > 0.65 ? '#262426' : '#413834'
          });
        } else {
          coniferTrunks.push({ x: tx, y: ty + 1.2 * scale, z: tz, sx: 0.24 * scale, sy: 2.2 * scale, sz: 0.24 * scale, color: '#463832' });
          coniferCrowns.push({
            x: tx, y: ty + 2.8 * scale, z: tz, ry: random() * TAU,
            sx: 1.75 * scale, sy: 4.6 * scale, sz: 1.75 * scale,
            color: ['#354f34', '#405d3a', '#4a623c'][Math.floor(random() * 3)]
          });
        }
      } else {
        coniferTrunks.push({ x: tx, y: ty + 1.1 * scale, z: tz, sx: 0.22 * scale, sy: 2.1 * scale, sz: 0.22 * scale, color: '#473934' });
        const green = kind === 'snow' ? ['#375852', '#44685e', '#4c6e62'][Math.floor(random() * 3)]
          : kind === 'rain' ? ['#2e5446', '#3a624f', '#466a54'][Math.floor(random() * 3)]
          : ['#385843', '#44684d', '#507253'][Math.floor(random() * 3)];
        const cItem = {
          x: tx, y: ty + 2.65 * scale, z: tz, ry: random() * TAU,
          sx: 1.75 * scale, sy: 4.5 * scale, sz: 1.75 * scale,
          color: green
        };
        coniferCrowns.push(cItem);
        if (kind === 'snow' || kind === 'glacier') {
          coniferSnowCaps.push({ ...cItem, y: cItem.y + 0.04 * scale, sx: cItem.sx * 0.98, sz: cItem.sz * 0.98, sy: cItem.sy * 0.985, color: '#e4eff2' });
        }
      }
    }
  }

  // 3. Distant High-Ridge Aviation Warning Beacons (all 360°)
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * TAU + 0.14;
    const rad = 188 + (i % 3) * 44;
    const bx = Math.cos(angle) * rad;
    const bz = Math.sin(angle) * rad;
    const ty = sampleTerrainY(bx, bz);
    if (ty < seaLevel + 12) continue;
    perimeterTruss.push({ x: bx, y: ty + 2.8, z: bz, sx: 0.35, sy: 6.2, sz: 0.35, color: '#6b7982' });
    beaconItems.push({
      x: bx, y: ty + 6.1, z: bz, sx: 0.55, sy: 0.55, sz: 0.55,
      color: kind === 'glacier' || kind === 'canal' ? '#5fe7ff' : '#ff4d42'
    });
  }

  // ---------------------------------------------------------------------------
  // B. ALL 10 LEVEL-SPECIFIC SURROUNDING WORLD UPGRADES
  // ---------------------------------------------------------------------------
  if (kind === 'harbor') {
    // 1) Twin curved breakwater jetties with range beacon towers
    for (const [cx, cz, len, yaw, beaconCol] of [
      [-126, 78, 38, 0.35, '#ff5949'],
      [130, 88, 44, -0.45, '#5df2a8']
    ]) {
      for (let s = 0; s < 7; s++) {
        const u = (s / 6 - 0.5) * len;
        const jx = cx + Math.cos(yaw) * u;
        const jz = cz + Math.sin(yaw) * u + Math.sin(s * 0.55) * 2.5;
        perimeterRock0.push({ x: jx, y: waterLevel + 0.35, z: jz, ry: yaw + s * 0.4, sx: 5.5, sy: 1.6, sz: 4.8, color: '#45545e' });
        perimeterBlocks.push({ x: jx, y: waterLevel + 0.95, z: jz, ry: yaw, sx: 6.2, sy: 0.7, sz: 3.6, color: '#687982' });
      }
      const headX = cx + Math.cos(yaw) * (len * 0.52);
      const headZ = cz + Math.sin(yaw) * (len * 0.52);
      perimeterBlocks.push({ x: headX, y: waterLevel + 3.1, z: headZ, sx: 2.1, sy: 4.4, sz: 2.1, color: '#dce6e8' });
      beaconItems.push({ x: headX, y: waterLevel + 5.6, z: headZ, sx: 0.6, sy: 0.6, sz: 0.6, color: beaconCol });
    }
    // 2) Two anchored ocean cargo freighters in the outer southern bay
    addOuterFreighter(-136, 122, 0.42, 34);
    addOuterFreighter(146, 114, -0.58, 40);
    // 3) 360° Terraced port skylines (North, West, East benches) & East tank farm
    addSkylineArc([
      { count: 18, x0: -176, z0: -156, x1: 176, z1: -162, baseY: -1, hMin: 18, hMax: 42 },
      { count: 10, x0: -162, z0: -120, x1: -148, z1: 58, baseY: 1, hMin: 14, hMax: 32 },
      { count: 8, x0: 148, z0: -126, x1: 160, z1: 30, baseY: 1, hMin: 12, hMax: 28 }
    ], '#203240', '#ffd28e', '#74e8f5');
    for (const [tx, tz] of [[126, -34], [136, -42], [128, -50], [138, -22]]) {
      perimeterTruss.push({ x: tx, y: 1.8, z: tz, sx: 4.2, sy: 5.2, sz: 4.2, color: '#cdd8dc' });
      perimeterGlows.push({ x: tx, y: 4.5, z: tz, sx: 4.3, sy: 0.32, sz: 4.3, color: '#ff964f' });
    }
  } else if (kind === 'canal') {
    // 1) 360° Metro skyline rings flanking North, West & East canal banks
    addSkylineArc([
      { count: 18, x0: -178, z0: -154, x1: 178, z1: -162, baseY: -1, hMin: 20, hMax: 48 },
      { count: 12, x0: -158, z0: -118, x1: -146, z1: 72, baseY: 1, hMin: 16, hMax: 38 },
      { count: 12, x0: 148, z0: -118, x1: 162, z1: 72, baseY: 1, hMin: 16, hMax: 38 }
    ], '#1a2f3d', '#6ef5ee', '#ffb974');
    // 2) East & West elevated rail tunnel portals into river embankments (clear of x=-92..92)
    for (const side of [-1, 1]) {
      addTunnelPortal(side * 116, 4.2, -21, side > 0 ? Math.PI / 2 : -Math.PI / 2, '#3d5160', '#6ef5ee');
    }
    // 3) Outer southern cable-stayed illuminated bridge across canal mouth (z = 114, well clear of WORLD)
    addCableStayedBridge(0, 114, 96, 6.2);
    // 4) Northern flood lock gates up-river
    for (const x of [-19, 19]) {
      perimeterBlocks.push({ x, y: 2.2, z: -112, sx: 5.5, sy: 7.4, sz: 9.0, color: '#455966' });
      perimeterGlows.push({ x, y: 5.6, z: -112, sx: 5.7, sy: 0.25, sz: 8.6, color: '#6ef5ee' });
    }
  } else if (kind === 'islands') {
    // 1) Sculpted multi-tiered basalt sea stacks + natural sea arches + turquoise reef shoals in all 4 quadrants
    const stackSites = [
      [-136, -86, 1.3], [138, -68, 1.15], [-134, 92, 1.25], [132, 96, 1.2],
      [-42, -126, 1.4], [52, -132, 1.3], [-16, 118, 1.1], [156, 16, 1.25]
    ];
    for (const [sx, sz, sc] of stackSites) {
      // Shallow reef shelf
      perimeterBlocks.push({ x: sx, y: waterLevel - 0.14, z: sz, ry: sx * 0.05, sx: 18 * sc, sy: 0.35, sz: 15 * sc, color: '#2b6f76' });
      perimeterButtes.push({ x: sx, y: waterLevel - 0.5, z: sz, ry: sx * 0.07, sx: 7.5 * sc, sy: 18 * sc, sz: 6.8 * sc, color: '#3b4a52' });
      perimeterRock1.push({ x: sx + 5.5 * sc, y: waterLevel + 0.4, z: sz - 3.2 * sc, ry: sx * 0.1, sx: 4.8 * sc, sy: 6.2 * sc, sz: 4.4 * sc, color: '#4a5a61' });
      outerFoamItems.push({ x: sx, y: waterLevel + 0.09, z: sz, ry: Math.atan2(-sx, -sz), sx: 14 * sc, sy: 1, sz: 3.4 });
    }
    for (const [ax, az, ry, sc] of [
      [-126, 28, 0.45, 9.5], [128, -12, -0.35, 10.5], [22, 118, 1.2, 11.0], [-74, -122, -0.7, 10.0]
    ]) {
      perimeterArches.push({ x: ax, y: waterLevel - 0.5, z: az, ry, sx: sc, sy: sc * 1.15, sz: sc * 0.8, color: '#47575f' });
      outerFoamItems.push({ x: ax, y: waterLevel + 0.09, z: az, ry, sx: sc * 1.4, sy: 1, sz: 3.0 });
    }
    // 2) Anchored research vessel & expanded wind farm south/east
    addOuterFreighter(-56, 120, 0.8, 28);
    addOuterWindTurbine(-152, 118, 0.4);
    addOuterWindTurbine(156, 112, -0.35);
    addOuterWindTurbine(164, 48, -0.5);
  } else if (kind === 'canyon') {
    // 1) Stepped sandstone badland buttes enclosing East, West & South (north owned by ember-escarpment)
    const rimSpecs = [
      // West wall
      [-136, -68, 20, 32, 22], [-142, -24, 24, 38, 26], [-138, 24, 22, 34, 24], [-134, 72, 20, 30, 22],
      // East wall
      [136, -64, 22, 34, 24], [142, -16, 26, 40, 26], [138, 34, 22, 32, 24], [134, 76, 19, 28, 21],
      // South amphitheater closing the valley floor
      [-94, 114, 24, 30, 20], [-42, 122, 26, 36, 22], [18, 126, 28, 38, 22], [78, 118, 24, 32, 20]
    ];
    for (const [bx, bz, bw, bh, bd] of rimSpecs) {
      const tint = ['#9c5d3e', '#b5724b', '#874c34'][Math.abs(Math.round(bx + bz)) % 3];
      perimeterButtes.push({ x: bx, y: -15.2, z: bz, ry: (bx * 0.03 + bz * 0.02), sx: bw, sy: bh, sz: bd, color: tint });
      // Eroded hoodoo spires beside butte shoulders
      perimeterButtes.push({ x: bx * 0.87, y: -15.1, z: bz * 0.89 + 5, ry: bx * 0.1, sx: 3.4, sy: bh * 0.64, sz: 3.4, color: '#c4865a' });
    }
    // 2) Braided dry arroyo boulders across the -14.8 canyon bottom
    for (let i = 0; i < 42; i++) {
      const ax = -125 + random() * 250;
      const az = -92 + random() * 196;
      if (Math.hypot(ax, az) < 25) continue;
      perimeterRock1.push({ x: ax, y: -14.7, z: az, ry: random() * TAU, sx: 2.2 + random() * 3.5, sy: 0.8 + random() * 1.3, sz: 2.0 + random() * 3.0, color: '#7c4c39' });
    }
    // 3) Aerial quarry ore-bucket cableway climbing off East cliff (x = 114..165, z = -16)
    for (const [px, py, ph] of [[116, -15, 23], [138, -8, 25], [160, 4, 24]]) {
      perimeterTruss.push({ x: px, y: py + ph * 0.5, z: -16, sx: 2.4, sy: ph, sz: 2.4, color: '#6b5344' });
      perimeterBlocks.push({ x: px, y: py + ph + 0.4, z: -16, sx: 1.6, sy: 0.7, sz: 6.2, color: '#b56e43' });
    }
    addCableSpan([116, 8.2, -13.6], [138, 17.2, -13.6], 1.6, '#393334');
    addCableSpan([138, 17.2, -13.6], [160, 28.2, -13.6], 1.8, '#393334');
    addCableSpan([116, 8.2, -18.4], [138, 17.2, -18.4], 1.6, '#393334');
    addCableSpan([138, 17.2, -18.4], [160, 28.2, -18.4], 1.8, '#393334');
    // 4) Southern heliostat solar mirror array on canyon shelf
    for (let k = 0; k < 8; k++) {
      const sx = -76 + (k % 4) * 9, sz = 104 + Math.floor(k / 4) * 9;
      perimeterBlocks.push({ x: sx, y: -13.6, z: sz, rx: -0.42, ry: 0.15, sx: 5.5, sy: 0.2, sz: 4.0, color: '#4e8ca6' });
      perimeterTruss.push({ x: sx, y: -14.4, z: sz, sx: 0.55, sy: 1.8, sz: 0.55, color: '#7a7570' });
    }
  } else if (kind === 'snow') {
    // 1) North & South rail tunnel portals anchored into rocky headlands (rail is x=6, z=-80..74)
    addTunnelPortal(6, 9.2, -98, 0, '#5a707e', '#88eaf5');
    addTunnelPortal(6, 9.2, 92, Math.PI, '#5a707e', '#ffba73');
    // Rocky earthen embankments burying the portals smoothly
    for (const pz of [-103, 97]) {
      perimeterButtes.push({ x: 6, y: -1.5, z: pz, ry: 0.2, sx: 16, sy: 19, sz: 12, color: '#586e7b' });
      perimeterRock0.push({ x: -7, y: 3.5, z: pz, ry: 0.4, sx: 7, sy: 6, sz: 7, color: '#dcecf2' });
      perimeterRock0.push({ x: 19, y: 3.5, z: pz, ry: -0.3, sx: 7, sy: 6, sz: 7, color: '#dcecf2' });
    }
    // 2) Warm-lit alpine timber ranger cabins & hillside gondola towers on west flank
    for (const [cx, cz] of [[-128, 22], [-134, 48], [-126, -34]]) {
      const ty = Math.max(1.5, sampleTerrainY(cx, cz));
      perimeterBlocks.push({ x: cx, y: ty + 1.8, z: cz, ry: 0.25, sx: 7.4, sy: 3.4, sz: 5.6, color: '#6e5241' });
      perimeterBlocks.push({ x: cx, y: ty + 4.1, z: cz, ry: 0.25, sx: 8.4, sy: 1.1, sz: 6.6, color: '#e5eff2' });
      perimeterGlows.push({ x: cx + 2.4, y: ty + 2.0, z: cz + 2.75, ry: 0.25, sx: 1.5, sy: 0.9, sz: 0.2, color: '#ffd088' });
    }
    for (const [gx, gz] of [[-144, 14], [-174, 24], [-204, 34]]) {
      const gy = sampleTerrainY(gx, gz);
      perimeterTruss.push({ x: gx, y: gy + 6.5, z: gz, sx: 1.2, sy: 13.5, sz: 1.2, color: '#6b7e8a' });
      perimeterBlocks.push({ x: gx, y: gy + 13.0, z: gz, sx: 1.4, sy: 0.5, sz: 5.4, color: '#b55c47' });
    }
    // 3) Outer fjord drifting ice pans
    for (let i = 0; i < 20; i++) {
      const a = random() * TAU;
      const r = 116 + random() * 34;
      const ix = Math.cos(a) * r, iz = Math.sin(a) * r;
      if (sampleTerrainY(ix, iz) > seaLevel + 0.5) continue;
      perimeterRock2.push({ x: ix, y: waterLevel + 0.14, z: iz, ry: random() * TAU, sx: 5 + random() * 6, sy: 0.45, sz: 4 + random() * 5, color: '#cde5ed' });
    }
  } else if (kind === 'citadel') {
    // 1) Ruined Roman Multi-Arch Stone Aqueduct along the East valley (x = 128, z = -54..38)
    addRomanAqueduct(130, -48, 86, 7);
    // 2) Coastal limestone headland shelves + cylindrical Martello towers + terracotta villas (SW, SE, NE, S)
    for (const [cx, cz] of [[126, 84], [-124, 92], [134, -84], [48, 108], [-48, 112]]) {
      perimeterButtes.push({ x: cx, y: -4.5, z: cz, ry: cx * 0.05, sx: 14, sy: 13, sz: 13, color: '#b5ae96' });
      // Cylindrical Martello tower
      perimeterTruss.push({ x: cx, y: 11.5, z: cz, sx: 3.4, sy: 7.2, sz: 3.4, color: '#cfc5ab' });
      perimeterGlows.push({ x: cx, y: 15.4, z: cz, sx: 1.1, sy: 0.7, sz: 1.1, color: '#ffbb6e' });
    }
    for (const [vx, vz] of [[144, 52], [148, 66], [84, 116], [-86, 114], [138, -66]]) {
      const ty = Math.max(4.5, sampleTerrainY(vx, vz));
      perimeterBlocks.push({ x: vx, y: ty + 1.6, z: vz, ry: vx * 0.03, sx: 6.5, sy: 3.2, sz: 5.5, color: '#d9ceb2' });
      perimeterBlocks.push({ x: vx, y: ty + 3.5, z: vz, ry: vx * 0.03, sx: 7.1, sy: 0.75, sz: 6.1, color: '#a85b42' });
      perimeterGlows.push({ x: vx, y: ty + 1.9, z: vz + 2.8, ry: vx * 0.03, sx: 1.6, sy: 0.85, sz: 0.15, color: '#ffd894' });
    }
    // 3) Moored coastal skiffs in southern cove
    addOuterFreighter(-18, 108, 0.5, 16);
    addOuterFreighter(24, 112, -0.4, 14);
  } else if (kind === 'rain') {
    // 1) Raised flood-polder levees framing East/West/South marshlands
    for (const [lx, lz, w, d] of [
      [-120, -4, 9, 176], [120, -4, 9, 176], [0, 96, 232, 9]
    ]) {
      perimeterBlocks.push({ x: lx, y: 0.55, z: lz, sx: w, sy: 2.9, sz: d, color: '#465d63' });
      perimeterBlocks.push({ x: lx, y: 2.15, z: lz, sx: w * 0.62, sy: 0.45, sz: d * 0.98, color: '#788e8a' });
    }
    for (let z = -76; z <= 76; z += 38) {
      beaconItems.push({ x: -120, y: 2.75, z, sx: 0.42, sy: 0.42, sz: 0.42, color: '#ffbe5c' });
      beaconItems.push({ x: 120, y: 2.75, z, sx: 0.42, sy: 0.42, sz: 0.42, color: '#ffbe5c' });
    }
    // 2) North hydro substation & cooling stacks replacing flat navy boxes
    for (let i = 0; i < 6; i++) {
      const hx = -110 + i * 44, hz = -124 - (i % 2) * 16;
      perimeterBlocks.push({ x: hx, y: 4.5, z: hz, sx: 16, sy: 10, sz: 12, color: '#39525e' });
      perimeterTruss.push({ x: hx + 5, y: 12.5, z: hz, sx: 2.6, sy: 9, sz: 2.6, color: '#6b8287' });
      perimeterGlows.push({ x: hx, y: 7.4, z: hz + 6.1, sx: 11, sy: 0.65, sz: 0.25, color: '#86e8dc' });
      beaconItems.push({ x: hx + 5, y: 17.3, z: hz, sx: 0.48, sy: 0.48, sz: 0.48, color: '#ff5a47' });
    }
    // 3) High-voltage lattice transmission pylons + sagging catenary power lines across flooded basin
    const pylonLineA = [[-148, 108], [-92, 118], [-32, 124], [32, 124], [92, 118], [148, 108]];
    addPowerPylonLine(pylonLineA, 22);
    addPowerPylonLine([[-136, -98], [-146, -42], [-144, 18], [-142, 74]], 20);
    // 4) Partially submerged flooded marsh dead trees
    for (let i = 0; i < 36; i++) {
      const angle = random() * TAU, rad = 114 + random() * 34;
      const sx = Math.cos(angle) * rad, sz = Math.sin(angle) * rad;
      if (!clearsFlightRect(sx, sz, 6)) continue;
      snagItems.push({ x: sx, y: waterLevel - 0.1, z: sz, ry: random() * TAU, sx: 1.5, sy: 4.5 + random() * 2.5, sz: 1.5, color: '#384644' });
    }
  } else if (kind === 'wildfire') {
    // 1) Bulldozed tan-earth firebreak ridge scars winding along East/West/South foothills
    for (const side of [-1, 1]) {
      for (let z = -70; z <= 80; z += 14) {
        const fx = side * (152 + Math.sin(z * 0.04) * 14);
        const fy = sampleTerrainY(fx, z);
        if (fy < 0 || fy > 38) continue;
        perimeterBlocks.push({ x: fx, y: fy + 0.1, z, ry: Math.cos(z * 0.04) * 0.4, sx: 6.5, sy: 0.45, sz: 14.5, color: '#a3815b' });
      }
    }
    // 2) Secondary steel fire-lookout tower on southern ridge
    const lx = 26, lz = 114, ly = Math.max(2.0, sampleTerrainY(lx, lz) - 1);
    perimeterTruss.push({ x: lx, y: ly + 7, z: lz, sx: 3.4, sy: 14, sz: 3.4, color: '#5b5652' });
    perimeterBlocks.push({ x: lx, y: ly + 15.2, z: lz, sx: 5.4, sy: 2.2, sz: 5.4, color: '#8f968a' });
    perimeterGlows.push({ x: lx, y: ly + 15.3, z: lz, sx: 5.55, sy: 0.8, sz: 5.55, color: '#ffca78' });
    beaconItems.push({ x: lx, y: ly + 17.0, z: lz, sx: 0.5, sy: 0.5, sz: 0.5, color: '#ff4f3d' });
    // 3) Basalt boulders breaking up the flat -4.15 valley floor
    for (let i = 0; i < 34; i++) {
      const bx = -124 + random() * 248, bz = -94 + random() * 194;
      if (Math.hypot(bx, bz) < 28) continue;
      perimeterRock0.push({ x: bx, y: -4.05, z: bz, ry: random() * TAU, sx: 2.2 + random() * 2.8, sy: 0.9 + random() * 1.1, sz: 1.9 + random() * 2.5, color: '#453e38' });
    }
  } else if (kind === 'glacier') {
    // 1) Southern calving glacier wall & crevasse slabs closing open southern fjord (nc14-polar covers N/W/E)
    const icebergItems = [];
    for (let x = -138; x <= 138; x += 17) {
      const gz = 104 + Math.sin(x * 0.05) * 14;
      const h = 14 + (Math.cos(x * 0.08) * 0.5 + 0.5) * 14;
      icebergItems.push({ x, y: -5.2, z: gz, ry: x * 0.03, sx: 11.5, sy: h, sz: 9.5, color: '#d7eef5' });
      icebergItems.push({ x: x + 4, y: -5.4, z: gz + 12, ry: x * 0.06, sx: 13, sy: h * 1.35, sz: 11, color: '#b4dce8' });
    }
    // 2) Tabular drifting icebergs in North & South outer fjord with teal underwater bases
    for (const [ix, iz, sc, h] of [
      [-86, 128, 12, 9], [-28, 122, 15, 11], [44, 134, 14, 10], [96, 118, 11, 8],
      [-52, -138, 14, 10], [62, -134, 13, 9]
    ]) {
      icebergItems.push({ x: ix, y: waterLevel - 1.2, z: iz, ry: ix * 0.08, sx: sc, sy: h, sz: sc * 0.82, color: '#cbe9f2' });
      perimeterBlocks.push({ x: ix, y: waterLevel - 0.55, z: iz, ry: ix * 0.08, sx: sc * 1.35, sy: 0.85, sz: sc * 1.1, color: '#2b6a85' });
    }
    if (icebergItems.length) {
      const icebergGeo = registerGeo(createIcebergGeometry());
      addInstanced('remaster-perimeter-icebergs', icebergGeo, archStructMat, icebergItems, 'all', true);
    }
    // 3) Geodesic cryo-radar domes + meteorological lattice towers on high outer polar crests
    const domeGeo = registerGeo(new THREE.IcosahedronGeometry(1, 1));
    const domeItems = [];
    for (const [dx, dz] of [[-142, 108], [144, 104], [12, -186]]) {
      const ty = Math.max(4, sampleTerrainY(dx, dz));
      perimeterBlocks.push({ x: dx, y: ty + 1.5, z: dz, sx: 10, sy: 3.5, sz: 10, color: '#53768c' });
      domeItems.push({ x: dx, y: ty + 4.8, z: dz, sx: 4.6, sy: 4.2, sz: 4.6, color: '#eaf5f8' });
      perimeterTruss.push({ x: dx + 7, y: ty + 7.5, z: dz, sx: 0.7, sy: 14, sz: 0.7, color: '#8ba4b0' });
      beaconItems.push({ x: dx + 7, y: ty + 14.8, z: dz, sx: 0.5, sy: 0.5, sz: 0.5, color: '#61ecff' });
    }
    addInstanced('remaster-perimeter-radar-domes', domeGeo, archStructMat, domeItems, 'high', false);
  } else if (kind === 'volcano') {
    // 1) Stepped caldera walls & parasitic cinder cones enclosing South / SW / SE (nc18-stormbreak covers N/W/E)
    const coneSpecs = [
      [-126, 98, 22, 26, 20], [-74, 114, 24, 30, 22], [-18, 122, 26, 32, 24],
      [42, 118, 25, 29, 22], [96, 106, 22, 27, 20], [134, 88, 20, 24, 20],
      [-186, 174, 34, 48, 32], [194, -148, 36, 52, 34]
    ];
    for (const [vx, vz, vw, vh, vd] of coneSpecs) {
      const baseY = Math.hypot(vx, vz) > 152 ? sampleTerrainY(vx, vz) - 2 : -3.6;
      perimeterButtes.push({ x: vx, y: baseY, z: vz, ry: vx * 0.05, sx: vw, sy: vh, sz: vd, color: '#453c42' });
      // Glowing volcanic fissure vent at crater top
      perimeterGlows.push({ x: vx, y: baseY + vh + 0.1, z: vz, sx: vw * 0.36, sy: 0.35, sz: vd * 0.36, color: '#ff6426' });
    }
    // 2) Meandering braided magma channels & basalt crust plates across the -3.3 caldera floor (replaces random yellow boxes)
    const lavaChannelUniform = { uTime: { value: 0 } };
    perimeterAnimators.push(t => { lavaChannelUniform.uTime.value = t; });
    const lavaStreamMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      uniforms: lavaChannelUniform,
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main() {
          float flow = 0.55 + 0.45 * sin(vUv.x * 16.0 - uTime * 1.4 + sin(vUv.y * 8.0) * 1.2);
          float core = 1.0 - smoothstep(0.12, 0.5, abs(vUv.y - 0.5));
          vec3 col = mix(vec3(0.75, 0.16, 0.03), vec3(1.15, 0.62, 0.14), core * flow);
          gl_FragColor = vec4(col, core * 0.92);
        }`
    }));
    const channelGroup = new THREE.Group();
    channelGroup.name = 'remaster-perimeter-lava-channels';
    channelGroup.userData.tier = 'high';
    const chanGeo = registerGeo(new THREE.PlaneGeometry(1, 1, 20, 2));
    chanGeo.rotateX(-Math.PI / 2);
    const cp = chanGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
      const px = cp.getX(i);
      cp.setZ(i, cp.getZ(i) + Math.sin(px * Math.PI * 2.5) * 0.16);
    }
    for (const [cx, cz, len, wid, ry] of [
      [-118, 42, 46, 5.5, 0.4], [116, -32, 44, 5.2, -0.55], [14, 102, 52, 6.0, 0.15],
      [-58, 96, 38, 4.8, -0.35], [76, 94, 42, 5.0, 0.5]
    ]) {
      const m = new THREE.Mesh(chanGeo, lavaStreamMat);
      m.position.set(cx, -3.18, cz);
      m.rotation.y = ry;
      m.scale.set(len, 1, wid);
      channelGroup.add(m);
    }
    root.add(channelGroup);
    // Cooled ropy basalt crust islands on outer lava floor
    for (let i = 0; i < 24; i++) {
      const bx = -126 + random() * 252, bz = -96 + random() * 204;
      if (Math.hypot(bx, bz) < 38) continue;
      perimeterRock2.push({ x: bx, y: -3.22, z: bz, ry: random() * TAU, sx: 4.5 + random() * 6, sy: 0.45, sz: 3.5 + random() * 5, color: '#2b282d' });
    }
    // 3) Outer geothermal steam-condenser manifolds climbing southern/eastern cliffs
    for (const [gx, gz, ry] of [[116, 48, 0.2], [-114, 72, -0.3], [34, 102, 1.57]]) {
      perimeterBlocks.push({ x: gx, y: -1.8, z: gz, ry, sx: 9.5, sy: 3.6, sz: 7.5, color: '#525b63' });
      perimeterTruss.push({ x: gx - 2, y: 1.6, z: gz, sx: 1.3, sy: 5.5, sz: 1.3, color: '#869096' });
      perimeterTruss.push({ x: gx + 2, y: 1.6, z: gz, sx: 1.3, sy: 5.5, sz: 1.3, color: '#869096' });
      perimeterGlows.push({ x: gx, y: 0.3, z: gz, ry, sx: 9.7, sy: 0.35, sz: 7.7, color: '#ff7c3a' });
    }
  }

  // ---------------------------------------------------------------------------
  // HELPER COMPOSITE BUILDERS
  // ---------------------------------------------------------------------------
  function isWaterBiomeCheck(l) {
    return !['dry', 'lava'].includes(l.terrain);
  }

  function addSkylineArc(bands, wallHex, glowHexA, glowHexB) {
    const wallPalette = [wallHex, '#182634', '#243848', '#1b2d3c', '#293d4d'];
    const crownPalette = ['#2c4254', '#223647', '#324a5c'];
    for (const band of bands) {
      const footY = Math.min(band.baseY, seaLevel - 4.0);
      for (let i = 0; i < band.count; i++) {
        const t = i / Math.max(1, band.count - 1);
        const bx = band.x0 + (band.x1 - band.x0) * t + (random() - 0.5) * 6;
        const bz = band.z0 + (band.z1 - band.z0) * t + (random() - 0.5) * 6;
        const h = band.hMin + random() * (band.hMax - band.hMin);
        const fullH = (band.baseY - footY) + h;
        const archetype = i % 4;
        const w = (archetype === 2 ? 9.5 : 6.2) + random() * 5.8;
        const d = (archetype === 2 ? 9.0 : 6.2) + random() * 5.6;
        const bodyCol = wallPalette[i % wallPalette.length];
        const crownCol = crownPalette[i % crownPalette.length];
        const gCol = i % 3 === 0 ? glowHexB : glowHexA;
        let roofY = band.baseY + h;

        // Main tower mass + varied architectural setback silhouette
        perimeterBlocks.push({ x: bx, y: footY + fullH * 0.5, z: bz, sx: w, sy: fullH, sz: d, color: bodyCol });
        if (archetype === 0) {
          // Setback Art-Deco crown + tapered broadcast spire
          const tier1H = Math.max(3.6, h * 0.22);
          const tier2H = Math.max(2.6, h * 0.14);
          perimeterBlocks.push({ x: bx, y: roofY + tier1H * 0.5, z: bz, sx: w * 0.72, sy: tier1H, sz: d * 0.72, color: crownCol });
          perimeterBlocks.push({ x: bx, y: roofY + tier1H + tier2H * 0.5, z: bz, sx: w * 0.44, sy: tier2H, sz: d * 0.44, color: bodyCol });
          roofY += tier1H + tier2H;
          if (h > 22) {
            const spireH = 5.5 + (i % 3) * 2.2;
            perimeterTruss.push({ x: bx, y: roofY + spireH * 0.5, z: bz, sx: 0.42, sy: spireH, sz: 0.42, color: '#8ba2b0' });
            roofY += spireH;
          }
        } else if (archetype === 1) {
          // Asymmetric twin-wing high-rise with recessed penthouse box
          const wingH = h * 0.74;
          const wingFull = (band.baseY - footY) + wingH;
          const side = i % 2 ? 1 : -1;
          perimeterBlocks.push({ x: bx + side * w * 0.36, y: footY + wingFull * 0.5, z: bz + side * 1.1, sx: w * 0.54, sy: wingFull, sz: d * 0.76, color: crownCol });
          perimeterBlocks.push({ x: bx - side * w * 0.12, y: roofY + 1.6, z: bz, sx: w * 0.52, sy: 3.2, sz: d * 0.52, color: '#2e4456' });
          roofY += 3.2;
        } else if (archetype === 2) {
          // Broad waterfront podium + offset upper loft + mechanical penthouse
          const upperH = Math.max(4.5, h * 0.28);
          perimeterBlocks.push({ x: bx - w * 0.14, y: roofY + upperH * 0.5, z: bz - d * 0.08, sx: w * 0.64, sy: upperH, sz: d * 0.68, color: crownCol });
          perimeterTruss.push({ x: bx + w * 0.22, y: roofY + 2.4, z: bz + d * 0.14, sx: 1.1, sy: 4.8, sz: 1.1, color: '#455c6b' });
          roofY += upperH;
        } else {
          // Chamfered monolith + rooftop helipad crown & twin antennas
          perimeterBlocks.push({ x: bx, y: roofY + 1.4, z: bz, sx: w * 0.84, sy: 2.8, sz: d * 0.84, color: crownCol });
          roofY += 2.8;
          for (const sx of [-1, 1]) {
            perimeterTruss.push({ x: bx + sx * w * 0.24, y: roofY + 3.2, z: bz, sx: 0.28, sy: 6.4, sz: 0.28, color: '#78909e' });
          }
          roofY += 6.4;
        }

        // Varied office-floor window clusters instead of identical full-wrap stripes
        const floorBands = h > 30 ? 4 : h > 20 ? 3 : 2;
        for (let bIdx = 0; bIdx < floorBands; bIdx++) {
          const frac = 0.22 + (bIdx / floorBands) * 0.64;
          const spanFrac = 0.36 + ((i * 5 + bIdx * 3) % 5) * 0.11;
          const xOff = (((i + bIdx) % 3) - 1) * w * (1 - spanFrac) * 0.34;
          const bandCol = (i + bIdx) % 3 === 0 ? glowHexB : glowHexA;
          perimeterGlows.push({
            x: bx + xOff,
            y: band.baseY + h * frac,
            z: bz + d * 0.5 + 0.09,
            sx: w * spanFrac,
            sy: 0.42 + (bIdx % 2) * 0.18,
            sz: 0.16,
            color: bandCol
          });
          // Side return window glow for oblique camera angles
          if ((i + bIdx) % 2 === 0) {
            perimeterGlows.push({
              x: bx + (bx < 0 ? w * 0.5 + 0.09 : -w * 0.5 - 0.09),
              y: band.baseY + h * frac,
              z: bz,
              sx: 0.16,
              sy: 0.42,
              sz: d * spanFrac,
              color: bandCol
            });
          }
        }
        // Subtle crown accent light on tall hero towers
        if (archetype === 0 || archetype === 3) {
          perimeterGlows.push({ x: bx, y: band.baseY + h - 0.7, z: bz, sx: w * 0.78, sy: 0.32, sz: d * 0.78, color: gCol });
        }
        if (i % 2 === 0 || h > 26) {
          beaconItems.push({ x: bx, y: roofY + 0.45, z: bz, sx: 0.46, sy: 0.46, sz: 0.46, color: '#ff4e42' });
        }
      }
    }
  }

  function addOuterFreighter(fx, fz, ry, length) {
    if (!shipGeo) {
      shipGeo = registerGeo(createShipHullGeo());
    }
    const ship = new THREE.Object3D();
    ship.position.set(fx, waterLevel + 0.1, fz);
    ship.rotation.y = ry;
    const beam = length * 0.28;
    const rec = { ship, baseY: waterLevel + 0.12, phase: fx * 0.09 + fz * 0.07, fx, fz, ry, length, beam, idx: outerFreighterRecords.length };
    outerFreighterRecords.push(rec);
    animatedBoats.push(rec);
  }

  function addOuterWindTurbine(tx, tz, ry) {
    if (!outerTurbineMat) {
      outerTurbineMat = registerMat(new THREE.MeshStandardMaterial({ color: '#dbe7ec', roughness: 0.42, metalness: 0.25 }));
      const bladePieces = [];
      for (let b = 0; b < 3; b++) {
        const piece = new THREE.BoxGeometry(0.42, 8.2, 0.14);
        piece.translate(0, 4.1, 0);
        piece.rotateZ((b * TAU) / 3);
        bladePieces.push(piece);
      }
      outerBladeGeo = registerGeo(mergeGeometries(bladePieces, false));
      for (const p of bladePieces) p.dispose();
    }
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const worldPt = (lx, ly, lz) => [tx + lx * cos + lz * sin, waterLevel + ly, tz - lx * sin + lz * cos];
    outerTurbineBases.push({ x: tx, y: waterLevel + 1.8, z: tz, ry, sx: 1.4, sy: 3.6, sz: 1.4 });
    outerTurbineMasts.push({ x: tx, y: waterLevel + 14, z: tz, ry, sx: 0.55, sy: 24, sz: 0.55 });
    const [nx, ny, nz] = worldPt(0, 26.2, -0.3);
    outerTurbineNacelles.push({ x: nx, y: ny, z: nz, ry, sx: 1.5, sy: 1.4, sz: 3.2 });
    const [hx, hy, hz] = worldPt(0, 26.2, 1.5);
    const idx = outerTurbineHubs.length;
    outerTurbineHubs.push({ x: hx, y: hy, z: hz, ry, sx: 1, sy: 1, sz: 1 });
    perimeterTurbines.push({ index: idx, x: hx, y: hy, z: hz, ry, speed: 0.9 + (tx % 3) * 0.12, phase: tx * 0.1 });
  }

  function addTunnelPortal(px, py, pz, ry, stoneCol, lightCol) {
    const cos = Math.cos(ry), sin = Math.sin(ry);
    const place = (lx, ly, lz, sx, sy, sz, list, col) => {
      list.push({
        x: px + lx * cos + lz * sin,
        y: py + ly,
        z: pz - lx * sin + lz * cos,
        ry, sx, sy, sz, color: col
      });
    };
    // Wingwalls, dark tunnel mouth, coping lintel & portal warning lights
    place(-4.2, 1.4, 0, 2.6, 7.6, 5.2, perimeterBlocks, stoneCol);
    place(4.2, 1.4, 0, 2.6, 7.6, 5.2, perimeterBlocks, stoneCol);
    place(0, 4.6, 0, 11.2, 2.4, 5.4, perimeterBlocks, stoneCol);
    place(0, 1.4, 0.8, 5.8, 4.8, 3.8, perimeterBlocks, '#121921');
    place(0, 3.4, -2.6, 6.2, 0.35, 0.3, perimeterGlows, lightCol);
  }

  function addCableStayedBridge(bx, bz, spanX, deckY) {
    // Deck & underside girder
    perimeterBlocks.push({ x: bx, y: deckY, z: bz, sx: spanX, sy: 1.1, sz: 9.2, color: '#394f5c' });
    perimeterGlows.push({ x: bx, y: deckY + 0.55, z: bz - 4.7, sx: spanX, sy: 0.25, sz: 0.25, color: '#6ef5ee' });
    perimeterGlows.push({ x: bx, y: deckY + 0.55, z: bz + 4.7, sx: spanX, sy: 0.25, sz: 0.25, color: '#6ef5ee' });
    // Twin A-frame pylons
    for (const px of [bx - spanX * 0.26, bx + spanX * 0.26]) {
      for (const sideZ of [-4.6, 4.6]) {
        perimeterBlocks.push({ x: px, y: 12.5, z: bz + sideZ, sx: 2.2, sy: 27, sz: 2.2, color: '#b4c6cc' });
        for (const targetX of [px - 22, px - 14, px + 14, px + 22]) {
          addCableSpan([px, 24.5, bz + sideZ], [targetX, deckY + 0.6, bz + sideZ], 0.1, '#7cf2ea');
        }
      }
      perimeterBlocks.push({ x: px, y: 24.8, z: bz, sx: 2.2, sy: 1.8, sz: 11.4, color: '#b4c6cc' });
      beaconItems.push({ x: px, y: 26.4, z: bz, sx: 0.45, sy: 0.45, sz: 0.45, color: '#ff4f42' });
    }
  }

  function addRomanAqueduct(ax, azStart, spanZ, arches) {
    const step = spanZ / arches;
    for (let i = 0; i <= arches; i++) {
      const pz = azStart + i * step;
      perimeterBlocks.push({ x: ax, y: 4.8, z: pz, sx: 4.2, sy: 19.6, sz: 3.4, color: '#b5aa91' });
      if (i < arches) {
        perimeterArches.push({ x: ax, y: 9.2, z: pz + step * 0.5, ry: Math.PI / 2, sx: step * 0.52, sy: 4.8, sz: 2.8, color: '#c4b89d' });
      }
    }
    perimeterBlocks.push({ x: ax, y: 15.2, z: azStart + spanZ * 0.5, sx: 4.4, sy: 2.2, sz: spanZ + 3.4, color: '#cec2a7' });
  }

  function addPowerPylonLine(pts, h) {
    for (let i = 0; i < pts.length; i++) {
      const [px, pz] = pts[i];
      perimeterBlocks.push({ x: px, y: floorY + 0.6, z: pz, sx: 4.4, sy: 2.4, sz: 4.4, color: '#586d75' });
      perimeterTruss.push({ x: px, y: floorY + 1.8 + h * 0.5, z: pz, sx: 1.8, sy: h, sz: 1.8, color: '#758b94' });
      perimeterBlocks.push({ x: px, y: floorY + 1.8 + h * 0.78, z: pz, sx: 6.4, sy: 0.45, sz: 0.6, color: '#758b94' });
      beaconItems.push({ x: px, y: floorY + 2.2 + h, z: pz, sx: 0.42, sy: 0.42, sz: 0.42, color: '#ff5244' });
      if (i < pts.length - 1) {
        const [nx, nz] = pts[i + 1];
        const py = floorY + 1.8 + h * 0.78;
        addCableSpan([px - 2.4, py, pz], [nx - 2.4, py, nz], 1.8, '#2b3a42');
        addCableSpan([px + 2.4, py, pz], [nx + 2.4, py, nz], 1.8, '#2b3a42');
      }
    }
  }

  function addCableSpan(a, b, sag, color) {
    const segs = 5;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs, tm = (t0 + t1) * 0.5;
      const x = a[0] + (b[0] - a[0]) * tm;
      const z = a[2] + (b[2] - a[2]) * tm;
      const y = a[1] + (b[1] - a[1]) * tm - Math.sin(tm * Math.PI) * sag;
      const dx = (b[0] - a[0]) / segs;
      const dy = (b[1] - a[1]) / segs - (Math.sin(t1 * Math.PI) - Math.sin(t0 * Math.PI)) * sag;
      const dz = (b[2] - a[2]) / segs;
      const len = Math.hypot(dx, dy, dz);
      const ry = Math.atan2(dx, dz);
      const horiz = Math.hypot(dx, dz);
      const rx = -Math.atan2(dy, horiz);
      perimeterBlocks.push({ x, y, z, rx, ry, sx: 0.14, sy: 0.14, sz: len + 0.08, color });
    }
  }

  // ---------------------------------------------------------------------------
  // EMIT SHARED INSTANCED BATCHES
  // ---------------------------------------------------------------------------
  addInstanced('remaster-perimeter-rocks-1', rockGeo1, shoreRockMat, [...perimeterRock0, ...perimeterRock1], 'all', false);
  addInstanced('remaster-perimeter-rocks-2', rockGeo2, shoreRockMat, perimeterRock2, 'high', false);
  if (perimeterButtes.length) {
    const butteGeo = registerGeo(createSteppedButteGeometry());
    addInstanced('remaster-perimeter-buttes', butteGeo, archStructMat, perimeterButtes, 'all', false);
  }
  if (perimeterArches.length) {
    const archGeo = registerGeo(createSeaArchGeometry());
    addInstanced('remaster-perimeter-arches', archGeo, archStructMat, perimeterArches, 'all', false);
  }
  addInstanced('remaster-perimeter-structures', boxGeo, archStructMat, perimeterBlocks, 'all', false);
  addInstanced('remaster-perimeter-trusses', cylGeo, archStructMat, perimeterTruss, 'high', false);
  addInstanced('remaster-perimeter-glows', boxGeo, glowWindowMat, perimeterGlows, 'high', false);
  addInstanced('remaster-perimeter-beacons', boxGeo, beaconMat, beaconItems, 'high', false);
  if (Array.isArray(foamItems) && outerFoamItems.length) {
    foamItems.push(...outerFoamItems);
  } else {
    addInstanced('remaster-perimeter-surf', surfGeo, foamMat, outerFoamItems, 'high', false);
  }

  let freighterInst = null, freighterWinInst = null;
  if (outerFreighterRecords.length) {
    const freighterGeo = registerGeo(bakePerimeterParts([
      { geo: shipGeo, pos: [0, 0, 0], scale: [1, 2.8, 1], color: '#243c4c' },
      { geo: boxGeo, pos: [0, 2.9, 0], scale: [0.78, 0.25, 0.78], color: '#9c4b37' },
      { geo: boxGeo, pos: [0, 3.85, -0.08], scale: [0.58, 1.75, 0.42], color: '#9c4b37' },
      { geo: boxGeo, pos: [0, 4.9, 0.24], scale: [0.68, 3.6, 0.18], color: '#dde7e4' },
      { geo: cylGeo, pos: [0, 7.8, 0.24], scale: [0.025, 2.6, 0.012], color: '#' + trussMat.color.getHexString() }
    ]));
    const freighterMat = registerMat(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.18
    }));
    const fHulls = outerFreighterRecords.map(r => ({ x: r.fx, y: waterLevel + 0.1, z: r.fz, ry: r.ry, sx: r.beam, sy: 1, sz: r.length }));
    const fWins = outerFreighterRecords.map(r => ({ x: r.fx, y: waterLevel + 5.8, z: r.fz, ry: r.ry, sx: r.beam * 0.56, sy: 0.55, sz: 0.15 }));
    freighterInst = addInstanced('remaster-perimeter-freighter', freighterGeo, freighterMat, fHulls, 'high', false, true);
    freighterWinInst = addInstanced('remaster-perimeter-freighter-windows', boxGeo, glowWindowMat, fWins, 'high', false, true);

    const localPos = new THREE.Vector3(), localScale = new THREE.Vector3(), idQuat = new THREE.Quaternion();
    const localMat4 = new THREE.Matrix4(), partMat4 = new THREE.Matrix4();
    const syncFreighters = () => {
      for (const r of outerFreighterRecords) {
        r.ship.updateMatrix();
        const writePart = (inst, slot, lx, ly, lz, sx, sy, sz) => {
          if (!inst) return;
          localPos.set(lx, ly, lz);
          localScale.set(sx, sy, sz);
          localMat4.compose(localPos, idQuat, localScale);
          partMat4.multiplyMatrices(r.ship.matrix, localMat4);
          inst.setMatrixAt(slot, partMat4);
        };
        writePart(freighterInst, r.idx, 0, 0, 0, r.beam, 1, r.length);
        writePart(freighterWinInst, r.idx, 0, 5.7, r.length * 0.24 - r.length * 0.092, r.beam * 0.56, 0.55, 0.15);
      }
      if (freighterInst) freighterInst.instanceMatrix.needsUpdate = true;
      if (freighterWinInst) freighterWinInst.instanceMatrix.needsUpdate = true;
    };
    syncFreighters();
    perimeterAnimators.push(() => syncFreighters());
  }

  let outerTurbineHubInst = null;
  if (outerTurbineHubs.length) {
    const outerTurbineTowerGeo = registerGeo(bakePerimeterParts([
      { geo: cylGeo, pos: [0, 1.8, 0], scale: [1.4, 3.6, 1.4], color: '#' + curbMat.color.getHexString() },
      { geo: cylGeo, pos: [0, 14, 0], scale: [0.55, 24, 0.55], color: '#dbe7ec' },
      { geo: boxGeo, pos: [0, 26.2, -0.3], scale: [1.5, 1.4, 3.2], color: '#dbe7ec' }
    ]));
    const outerTurbineTowerMat = registerMat(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.22
    }));
    const outerTowers = outerTurbineBases.map(b => ({
      x: b.x, y: waterLevel, z: b.z, ry: b.ry, sx: 1, sy: 1, sz: 1
    }));
    addInstanced('remaster-perimeter-turbine-towers', outerTurbineTowerGeo, outerTurbineTowerMat, outerTowers, 'high', false);
    outerTurbineHubInst = addInstanced('remaster-perimeter-turbine', outerBladeGeo, outerTurbineMat, outerTurbineHubs, 'high', false, true);
  }

  if (coniferTrunks.length || coniferCrowns.length || cypressCrowns.length || snagItems.length) {
    const pTreeMat = registerMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0 }));
    const isColdTree = kind === 'snow' || kind === 'glacier';
    const isWarmTree = kind === 'canyon' || kind === 'wildfire' || kind === 'volcano' || kind === 'citadel';
    const treeHazeCol = isWarmTree ? 'vec3(0.72, 0.50, 0.40)' : isColdTree ? 'vec3(0.68, 0.84, 0.95)' : 'vec3(0.36, 0.50, 0.64)';
    pTreeMat.customProgramCacheKey = () => `nc-perimeter-tree-haze-v1-${kind}`;
    pTreeMat.onBeforeCompile = shader => {
      if (!shader.vertexShader.includes('#include <begin_vertex>') || !shader.fragmentShader.includes('#include <color_fragment>')) return;
      shader.vertexShader = 'varying vec3 vPerTreeW;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 ptw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          ptw = instanceMatrix * ptw;
        #endif
        vPerTreeW = (modelMatrix * ptw).xyz;`
      );
      shader.fragmentShader = 'varying vec3 vPerTreeW;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float ptRad = length(vPerTreeW.xz);
        float ptMist = exp(-max(0.0, vPerTreeW.y + 2.0) * 0.048);
        float ptFar = smoothstep(168.0, 245.0, ptRad);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${treeHazeCol}, clamp(ptMist * 0.24 + ptFar * 0.48, 0.0, 0.68));`
      );
    };
    addInstanced('remaster-perimeter-trunks', cylGeo, pTreeMat, coniferTrunks, 'high', false);
    if (coniferCrowns.length) {
      const coniferGeo = registerGeo(createConiferCrownGeometry());
      addInstanced('remaster-perimeter-conifers', coniferGeo, pTreeMat, coniferCrowns, 'high', false);
    }
    if ((kind === 'snow' || kind === 'glacier') && coniferSnowCaps.length) {
      const coniferSnowGeo = registerGeo(createConiferCrownGeometry({ snow: true }));
      addInstanced('remaster-perimeter-conifers-snow', coniferSnowGeo, snowMat, coniferSnowCaps, 'high', false);
    }
    if (kind === 'citadel' && cypressCrowns.length) {
      const cypressGeo = registerGeo(createCypressCrownGeometry());
      addInstanced('remaster-perimeter-cypress', cypressGeo, pTreeMat, cypressCrowns, 'high', false);
    }
    if (snagItems.length) {
      const pSnagMat = registerMat(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, metalness: 0, flatShading: true }));
      const snagGeo = registerGeo(createSnagGeometry());
      addInstanced('remaster-perimeter-snags', snagGeo, pSnagMat, snagItems, 'high', false);
    }
  }

  // Welded terrain-to-horizon apron bridging the foreground rectangular bounds into r=178
  // so every biome transitions seamlessly without an exposed circular cliff moat.
  const fgSampler = createTerrainSampler(mission, world?.obstacles ?? []);
  const collarAngSegs = 144;
  const collarRadSegs = 12;
  const collarCols = collarAngSegs + 1;
  const collarCount = collarCols * collarRadSegs;
  const collarPos = new Float32Array(collarCount * 3);
  const collarCol = new Float32Array(collarCount * 3);
  const collarUv = new Float32Array(collarCount * 2);
  const collarIdx = [];
  const shoreCol = new THREE.Color(profile.shore ?? '#6b6f69');
  const soilCol = new THREE.Color(profile.soil ?? '#747260');
  const rockCol = new THREE.Color(profile.rock ?? '#82827a');
  const snowCol = new THREE.Color(profile.snow ?? '#e4eeec');
  const tmpCol = new THREE.Color();

  for (let c = 0; c < collarCols; c++) {
    const a = (c % collarAngSegs) / collarAngSegs * TAU;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const rx = Math.abs(ca) > 1e-4 ? 114 / Math.abs(ca) : 1e6;
    const rz = Math.abs(sa) > 1e-4 ? (sa >= 0 ? 92 : 96) / Math.abs(sa) : 1e6;
    const rInner = Math.min(rx, rz);
    const rOuter = Math.max(rInner + 24, 178);
    const yInner = fgSampler.sample(ca * rInner, sa * rInner).y;
    const yOuter = sampleHorizonSurfaceHeight(kind, seed, ca * rOuter, sa * rOuter, 0);

    for (let r = 0; r < collarRadSegs; r++) {
      const u = r / (collarRadSegs - 1);
      const radius = rInner + (rOuter - rInner) * u;
      const x = ca * radius;
      const z = sa * radius;
      const s = u * u * (3 - 2 * u);
      let y = yInner * (1 - s) + yOuter * s;
      if (radius > 148) {
        const hSurf = sampleHorizonSurfaceHeight(kind, seed, x, z, 0);
        const th = Math.min(1, (radius - 148) / 30);
        const sh = th * th * (3 - 2 * th);
        y = y * (1 - sh) + hSurf * sh;
      }
      if (y > seaLevel + 0.35 || ['canyon', 'wildfire', 'volcano', 'citadel', 'snow', 'glacier'].includes(kind)) {
        y += Math.sin(x * 0.065 + z * 0.045 + seed * 0.13) * 0.72 * Math.sin(Math.PI * u);
      }
      if (r === 0) y -= 0.22;
      else if (r === collarRadSegs - 1) y -= 0.18;

      const idx = r * collarCols + c;
      collarPos[idx * 3] = x;
      collarPos[idx * 3 + 1] = y;
      collarPos[idx * 3 + 2] = z;
      collarUv[idx * 2] = x / (profile.tile ?? 18);
      collarUv[idx * 2 + 1] = z / (profile.tile ?? 18);

      const elevT = Math.max(0, Math.min(1, (y - floorY) / 18));
      tmpCol.copy(shoreCol).lerp(soilCol, Math.min(1, u * 0.85)).lerp(rockCol, elevT * 0.55);
      if ((kind === 'snow' || kind === 'glacier') && y > seaLevel + 2.2) {
        tmpCol.lerp(snowCol, Math.min(0.85, (y - (seaLevel + 2.2)) / 10));
      }
      collarCol[idx * 3] = tmpCol.r;
      collarCol[idx * 3 + 1] = tmpCol.g;
      collarCol[idx * 3 + 2] = tmpCol.b;

      if (r < collarRadSegs - 1 && c < collarCols - 1) {
        const b = idx + 1;
        const d = idx + collarCols;
        const e = d + 1;
        collarIdx.push(idx, b, d, b, e, d);
      }
    }
  }

  const collarGeo = registerGeo(new THREE.BufferGeometry());
  collarGeo.setAttribute('position', new THREE.BufferAttribute(collarPos, 3));
  collarGeo.setAttribute('color', new THREE.BufferAttribute(collarCol, 3));
  collarGeo.setAttribute('uv', new THREE.BufferAttribute(collarUv, 2));
  collarGeo.setIndex(collarIdx);
  collarGeo.computeVertexNormals();
  const collarNormal = collarGeo.getAttribute('normal');
  const collarSeam = new THREE.Vector3();
  for (let r = 0; r < collarRadSegs; r++) {
    const a = r * collarCols;
    const b = a + collarAngSegs;
    collarSeam.set(
      collarNormal.getX(a) + collarNormal.getX(b),
      collarNormal.getY(a) + collarNormal.getY(b),
      collarNormal.getZ(a) + collarNormal.getZ(b)
    );
    if (collarSeam.lengthSq() > 1e-8) collarSeam.normalize();
    else collarSeam.set(0, 1, 0);
    collarNormal.setXYZ(a, collarSeam.x, collarSeam.y, collarSeam.z);
    collarNormal.setXYZ(b, collarSeam.x, collarSeam.y, collarSeam.z);
  }
  collarGeo.computeBoundingBox();
  collarGeo.computeBoundingSphere();

  const surfaceRef = (kind === 'snow' || kind === 'glacier') ? snowMat : shoreRockMat;
  const collarMat = registerMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: profile.roughness ?? 0.92,
    metalness: kind === 'glacier' ? 0.1 : 0.03,
    normalMap: surfaceRef.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: surfaceRef.roughnessMap
  }));
  collarMat.name = `remaster-collar-mat-${kind}`;
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.name = 'remaster-perimeter-terrain-collar';
  collarMesh.userData.tier = 'all';
  collarMesh.castShadow = false;
  collarMesh.receiveShadow = true;
  root.add(collarMesh);

  const hubDummy = new THREE.Object3D();
  return {
    update(time, settings) {
      const reduced = !!settings?.reduceMotion;
      if (reduced) return;
      for (let i = 0; i < perimeterAnimators.length; i++) perimeterAnimators[i](time);
      if (outerTurbineHubInst && perimeterTurbines.length) {
        for (let i = 0; i < perimeterTurbines.length; i++) {
          const pt = perimeterTurbines[i];
          hubDummy.position.set(pt.x, pt.y, pt.z);
          hubDummy.rotation.set(0, pt.ry, time * pt.speed + pt.phase, 'YXZ');
          hubDummy.scale.set(1, 1, 1);
          hubDummy.updateMatrix();
          outerTurbineHubInst.setMatrixAt(pt.index, hubDummy.matrix);
        }
        outerTurbineHubInst.instanceMatrix.needsUpdate = true;
      }
    }
  };
}
