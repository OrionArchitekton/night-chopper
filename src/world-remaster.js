import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getMapLayout } from './map-layouts.js';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { createSculptedTerrain, createTerrainSampler } from './terrain-mesh.js';
import { createHorizonLandscape } from './horizon-landscape.js';
import { createConiferCrownGeometry } from './vegetation-geometry.js';
import { buildHorizonPerimeter } from './horizon-perimeter.js';
import { createFoliageCardCanopy } from './foliage-cards.js';
import { createRooftopKitbash } from './rooftop-kitbash.js';
import { getRenderQuality } from './render-quality.js';
import { bindAtlasSidecarPbr } from './atlas-pbr.js';
import { createVesselWakeQuads } from './district-water.js';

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

function bakeStaticGeoParts(parts, { keepVertexColors = true } = {}) {
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const c = new THREE.Color();
  const allIndexed = parts.length > 0 && parts.every(pt => Boolean(pt.geo?.index));
  const allHaveUv = parts.length > 0 && parts.every(pt => Boolean(pt.geo?.getAttribute('uv')));
  const geos = parts.map(({ geo, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color = '#ffffff' }) => {
    const owned = allIndexed ? geo.clone() : (geo.index ? geo.toNonIndexed() : geo.clone());
    for (const attrName of Object.keys(owned.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && (attrName !== 'uv' || !allHaveUv)) {
        owned.deleteAttribute(attrName);
      }
    }
    if (!owned.getAttribute('normal')) owned.computeVertexNormals();
    p.set(...pos);
    e.set(...rot);
    q.setFromEuler(e);
    s.set(...scale);
    m4.compose(p, q, s);
    owned.applyMatrix4(m4);
    if (keepVertexColors) {
      const count = owned.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      c.set(color);
      for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
      owned.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    return owned;
  });
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

function smoothSeamNormals(geo) {
  geo.computeVertexNormals();
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const groups = new Map();
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1000)},${Math.round(pos.getY(i) * 1000)},${Math.round(pos.getZ(i) * 1000)}`;
    let list = groups.get(key);
    if (!list) {
      list = [];
      groups.set(key, list);
    }
    list.push(i);
  }
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    let nx = 0, ny = 0, nz = 0;
    for (const idx of list) {
      nx += norm.getX(idx);
      ny += norm.getY(idx);
      nz += norm.getZ(idx);
    }
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (const idx of list) norm.setXYZ(idx, nx, ny, nz);
  }
  norm.needsUpdate = true;
}

function createSculptedRockGeometry(variant = 0) {
  const geo = new THREE.SphereGeometry(1, 16, 12);
  const pos = geo.attributes.position;
  const phase = variant * 1.93;
  for (let i = 0; i < pos.count; i++) {
    // Snap unit sphere coords before evaluating periodic lobe functions so UV-seam twins match exactly
    const ux = Math.round(pos.getX(i) * 1e5) / 1e5;
    const uy = Math.round(pos.getY(i) * 1e5) / 1e5;
    const uz = Math.round(pos.getZ(i) * 1e5) / 1e5;
    const lobeA = Math.sin(ux * 3.1 + uz * 2.4 + phase) * Math.cos(uy * 2.7 - ux * 1.8);
    const lobeB = Math.cos(uz * 4.2 - uy * 2.2 + phase * 1.4) * 0.5;
    const n = 0.86 + 0.19 * lobeA + 0.11 * lobeB;
    if (variant === 1) {
      // Sculpted basalt / glacier rib boulder
      const tier = uy > 0.25 ? 0.84 : 1.04;
      pos.setXYZ(i, ux * n * 0.92 * tier, uy < 0 ? uy * 0.62 : uy * (1.02 + n * 0.22), uz * n * 0.92 * tier);
    } else if (variant === 2) {
      // Broad weathered drift shelf / tabular boulder
      pos.setXYZ(i, ux * (1.14 * n), uy < 0 ? uy * 0.45 : Math.min(0.72, uy * 0.76) * n, uz * (1.06 * n));
    } else {
      pos.setXYZ(i, ux * n, uy * (uy < 0 ? 0.54 : n * 0.86), uz * n);
    }
  }
  smoothSeamNormals(geo);
  return geo;
}

function createSurfWedgeGeometry() {
  const geo = new THREE.PlaneGeometry(1, 1, 6, 3);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const taper = 1 - Math.abs(x) * 0.38;
    const arch = Math.sin((z + 0.5) * Math.PI) * 0.08;
    pos.setXYZ(i, x, arch, z * taper);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBiomeClutterGeometry(kind) {
  const positions = [];
  const pushTri = (a, b, c) => positions.push(...a, ...b, ...c);
  if (kind === 'snow' || kind === 'glacier') {
    // Cluster of 3 angular ice/frost crystal blades
    for (let k = 0; k < 3; k++) {
      const a = k * 2.1 + 0.3, h = 0.75 + (k % 2) * 0.38, r = 0.22;
      const ox = Math.cos(a) * 0.24, oz = Math.sin(a) * 0.24;
      const dx = Math.cos(a + 0.7) * r, dz = Math.sin(a + 0.7) * r;
      const tip = [ox * 1.35, h, oz * 1.35];
      pushTri([ox - dx, 0, oz - dz], [ox + dx, 0, oz + dz], tip);
      pushTri([ox + dx, 0, oz + dz], [ox - dz, 0, oz + dx], tip);
    }
  } else if (kind === 'canyon' || kind === 'wildfire' || kind === 'volcano') {
    // Charred snag / jagged scree prongs
    for (let k = 0; k < 3; k++) {
      const a = k * 2.09 + 0.2, h = 0.65 + k * 0.22;
      const cx = Math.cos(a) * 0.2, cz = Math.sin(a) * 0.2;
      pushTri([cx - 0.14, 0, cz], [cx + 0.14, 0, cz + 0.1], [cx * 1.8, h, cz * 1.8]);
      pushTri([cx + 0.14, 0, cz + 0.1], [cx, 0, cz - 0.16], [cx * 1.8, h, cz * 1.8]);
    }
  } else {
    // Slender reed / sedge tuft (5 crossed blades)
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + 0.18, h = 0.8 + (k % 3) * 0.25;
      const bx = Math.cos(a) * 0.16, bz = Math.sin(a) * 0.16;
      const sx = -Math.sin(a) * 0.08, sz = Math.cos(a) * 0.08;
      pushTri([bx - sx, 0, bz - sz], [bx + sx, 0, bz + sz], [bx * 2.4, h, bz * 2.4]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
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

const LANDMARK_CANDIDATES = {
  harbor: [[92, 34, -0.4], [-96, 4, 0.5], [62, 6, 0.2]],
  canal: [[-96, -84, 0.3], [96, -84, -0.3], [-96, 48, 0.0]],
  islands: [[68, -28, -0.5], [-66, -34, 0.4], [30, 56, 0.1]],
  canyon: [[-92, -52, 0.4], [52, -74, -0.3], [78, 30, -0.6]],
  snow: [[-66, -42, 0.3], [56, 56, -0.4], [-94, -52, 0.2]],
  citadel: [[0, -76, 0.0], [-78, -28, 0.5], [78, -28, -0.5]],
  rain: [[-74, -36, 0.2], [74, -40, -0.4], [-94, -52, 0.1]],
  wildfire: [[-76, -28, 0.3], [52, -46, -0.3], [-78, 2, 0.2]],
  glacier: [[-74, 14, 0.4], [74, -20, -0.4], [-78, 20, 0.2]],
  volcano: [[-76, -10, 0.3], [74, -14, -0.3], [-78, 32, 0.1]]
};

function pointToSegmentDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function collectModelResources(rootObj) {
  const geos = new Set();
  const mats = new Set();
  const texs = new Set();
  rootObj?.traverse?.(node => {
    if (node.geometry) geos.add(node.geometry);
    const matList = Array.isArray(node.material) ? node.material : node.material ? [node.material] : [];
    for (const m of matList) {
      if (!m) continue;
      mats.add(m);
      for (const val of Object.values(m)) {
        if (val?.isTexture) texs.add(val);
      }
    }
  });
  return { geos, mats, texs };
}

function disposeCollectedResources({ geos, mats, texs }) {
  for (const g of geos) g.dispose();
  for (const t of texs) t.dispose();
  for (const m of mats) m.dispose();
  geos.clear();
  mats.clear();
  texs.clear();
}

function selectSafeLandmarkSpot(world, mission, kind, layout) {
  const obstacles = world?.obstacles ?? [];
  const basePos = mission?.base ?? layout.base ?? { x: -68, z: 52, y: 1.5 };
  const sites = mission?.sites ?? [];
  const sampler = createTerrainSampler({ ...mission, mapKind: kind, base: basePos, sites }, obstacles);
  const waterLevel = layout.waterY ?? (layout.terrain === 'lava' ? -2.9 : -0.75);

  const pathSegs = [];
  for (const s of sites) {
    const p = s?.platform?.path;
    if (!p?.length) continue;
    const segs = s.platform.loop ? p.length : p.length - 1;
    for (let i = 0; i < segs; i++) pathSegs.push([p[i], p[(i + 1) % p.length]]);
  }

  const isClear = (x, z, requireLand = true, roadPad = 4.2) => {
    if (Math.hypot(x - basePos.x, z - basePos.z) < 15.0) return false;
    for (const s of sites) {
      if (Math.hypot(x - s.x, z - s.z) < 14.0) return false;
    }
    for (const [a, b] of pathSegs) {
      if (pointToSegmentDist(x, z, a.x, a.z, b.x, b.z) < 12.5) return false;
    }
    for (const o of obstacles) {
      if (Math.abs(x - o.x) < (o.w ?? 0) * 0.5 + 5.2 && Math.abs(z - o.z) < (o.d ?? 0) * 0.5 + 5.2) {
        return false;
      }
    }
    if (requireLand) {
      const onLand = layout.land.some(l =>
        !['carrier', 'platform'].includes(l.style) &&
        Math.abs(x - l.x) <= l.w * 0.5 - 3.0 &&
        Math.abs(z - l.z) <= l.d * 0.5 - 3.0
      );
      if (!onLand) return false;
    }
    if (roadPad > 0) {
      for (const r of layout.roads) {
        const rw = r.axis === 'x' ? r.length : r.width;
        const rd = r.axis === 'z' ? r.length : r.width;
        if (Math.abs(x - r.x) < rw * 0.5 + roadPad && Math.abs(z - r.z) < rd * 0.5 + roadPad) return false;
      }
      if (layout.runway) {
        const rw = layout.runway.axis === 'x' ? layout.runway.length : layout.runway.width;
        const rd = layout.runway.axis === 'z' ? layout.runway.length : layout.runway.width;
        if (Math.abs(x - layout.runway.x) < rw * 0.5 + 5.5 && Math.abs(z - layout.runway.z) < rd * 0.5 + 5.5) return false;
      }
      if (layout.rail) {
        const railDist = layout.rail.axis === 'z' ? Math.abs(x - layout.rail.x) : Math.abs(z - layout.rail.z);
        if (railDist < 7.0) return false;
      }
    }
    return true;
  };

  const resolveSpot = (x, z, ry = 0) => {
    const sample = sampler.sample(x, z);
    const y = Math.max(waterLevel + 0.4, sample.y);
    return { x, y, z, ry };
  };

  for (const [cx, cz, ry] of (LANDMARK_CANDIDATES[kind] ?? LANDMARK_CANDIDATES.harbor)) {
    if (isClear(cx, cz, true, 4.2)) return resolveSpot(cx, cz, ry);
  }
  for (const [requireLand, roadPad] of [[true, 4.2], [true, 2.5], [false, 3.0], [false, 0]]) {
    for (let x = -96; x <= 96; x += 8) {
      for (let z = -82; z <= 74; z += 8) {
        if (isClear(x, z, requireLand, roadPad)) return resolveSpot(x, z, 0);
      }
    }
  }
  return resolveSpot(96, -84, 0);
}

export function createAtlasLandmarkLayer(world = {}, mission = {}, { loader } = {}) {
  const kind = mission?.mapKind ?? world?.mapKind ?? 'harbor';
  const layout = getMapLayout(kind, mission?.base);
  const spot = selectSafeLandmarkSpot(world, mission, kind, layout);
  const url = `/atlas/landmarks/${kind}-hero.glb`;

  const group = new THREE.Group();
  group.name = 'atlas-hero-landmark';
  group.position.set(spot.x, spot.y, spot.z);
  group.rotation.y = spot.ry;

  let disposed = false;
  let settleReady = null;
  let ownedResources = null;
  const pbrUnbinders = [];
  const ready = new Promise(resolve => { settleReady = resolve; });

  function dispose() {
    if (disposed) return;
    disposed = true;
    settleReady?.(false);
    settleReady = null;
    for (const unbind of pbrUnbinders) unbind?.();
    pbrUnbinders.length = 0;
    if (ownedResources) disposeCollectedResources(ownedResources);
    ownedResources = null;
    group.clear();
    group.removeFromParent();
    group.userData.status = 'disposed';
  }

  group.dispose = dispose;
  group.userData = {
    tier: 'high',
    mapKind: kind,
    url,
    status: 'idle',
    pedestal: { x: spot.x, y: spot.y, z: spot.z },
    ready,
    dispose
  };

  const shouldLoad = Boolean(loader) || typeof Image !== 'undefined';
  if (!shouldLoad) {
    settleReady?.(false);
    settleReady = null;
    return group;
  }

  group.userData.status = 'loading';
  let loadPromise;
  try {
    if (typeof loader === 'function') {
      loadPromise = Promise.resolve(loader(url));
    } else if (typeof loader?.loadAsync === 'function') {
      loadPromise = Promise.resolve(loader.loadAsync(url));
    } else if (typeof loader?.load === 'function') {
      loadPromise = new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
    } else {
      loadPromise = new GLTFLoader().loadAsync(url);
    }
  } catch (err) {
    loadPromise = Promise.reject(err);
  }

  loadPromise
    .then(gltf => {
      const model = gltf?.scene || gltf;
      if (!model || !model.isObject3D) {
        if (!disposed) group.userData.status = 'fallback';
        settleReady?.(false);
        settleReady = null;
        return;
      }
      const resources = collectModelResources(model);
      if (disposed) {
        disposeCollectedResources(resources);
        settleReady?.(false);
        settleReady = null;
        return;
      }
      model.traverse(node => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          for (const mat of Array.isArray(node.material) ? node.material : node.material ? [node.material] : []) {
            if (mat?.userData?.atlasPbr) {
              const unbind = bindAtlasSidecarPbr(mat, () => disposed);
              if (unbind) pbrUnbinders.push(unbind);
            }
          }
        }
      });
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      if (Number.isFinite(maxDim) && maxDim > 0) {
        const scale = maxDim > 6.8 ? 6.8 / maxDim : maxDim < 2.0 ? 5.5 / maxDim : 1.0;
        if (scale !== 1.0) model.scale.multiplyScalar(scale);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        if (Number.isFinite(scaledBox.min.y)) {
          model.position.y -= scaledBox.min.y;
        }
      }
      ownedResources = resources;
      group.add(model);
      group.userData.model = model;
      group.userData.status = 'ready';
      settleReady?.(true);
      settleReady = null;
    })
    .catch(() => {
      if (!disposed) group.userData.status = 'fallback';
      settleReady?.(false);
      settleReady = null;
    });

  return group;
}

export function createWorldRemaster(world, mission = {}, { mineralSource, landmarkLoader, loader } = {}) {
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
  const animatedTurbines = [];
  const foamStrips = [];
  const windUniforms = [];
  let mistUniform = null;
  let plumeUniform = null;
  let lighthousePivot = null;
  let glacierFissureMat = null;
  let thermalVentMat = null;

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
  const sculptedTerrain = createSculptedTerrain(world, mission, { mineralSource });
  ownedGeometries.push(sculptedTerrain.mesh.geometry);
  ownedMaterials.push(sculptedTerrain.mesh.material);
  sculptedTerrain.textures.forEach(t => ownedTextures.push(t));
  root.add(sculptedTerrain.mesh);

  if (kind === 'glacier') {
    installGlacierParallaxIce(world?.group?.getObjectByName('box:frozen')?.material);
  }

  // 1. Mission-specific surrounding land. Two bounded meshes sample one
  // continuous field; the existing tier and resource ownership stay intact.
  for (let layer = 0; layer < 2; layer++) {
    const { mesh, textures } = createHorizonLandscape(kind, mission.seed ?? 47, layer);
    ownedGeometries.push(mesh.geometry);
    ownedMaterials.push(mesh.material);
    textures.forEach(t => ownedTextures.push(t));
    root.add(mesh);
  }

  // 2. Grounded coastlines, 3-variant riprap boulders, snow berms, ice shelves & tapered surf wedges
  const rockGeo0 = registerGeo(createSculptedRockGeometry(0));
  const rockGeo1 = registerGeo(createSculptedRockGeometry(1));
  const rockGeo2 = registerGeo(createSculptedRockGeometry(2));
  const surfGeo = registerGeo(createSurfWedgeGeometry());
  const boxGeo = registerGeo(new THREE.BoxGeometry(1, 1, 1));
  const cylGeo = registerGeo(new THREE.CylinderGeometry(1, 1, 1, 20));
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

  const surfColorHex = kind === 'volcano' ? '#ff8b4a' : kind === 'glacier' ? '#bfefff' : '#d6f4fa';
  const surfUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: kind === 'volcano' ? 0.55 : 0.34 },
    uColor: { value: new THREE.Color(surfColorHex) }
  };
  const foamMat = registerMat(new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    uniforms: surfUniforms,
    vertexShader: `varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `uniform float uTime; uniform float uOpacity; uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float edgeX = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float edgeZ = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.68, 1.0, vUv.y));
        float crest = 0.5 + 0.5 * sin(vUv.y * 16.0 - uTime * 2.4 + sin(vUv.x * 12.0) * 1.1);
        float lace = 0.6 + 0.4 * sin(vUv.x * 26.0 + vUv.y * 8.0 + uTime * 1.3);
        float a = edgeX * edgeZ * (0.35 + 0.65 * crest * lace) * uOpacity;
        gl_FragColor = vec4(uColor * (0.9 + crest * 0.22), clamp(a, 0.0, 0.82));
      }`
  }));

  const roadRect = r => ({ x: r.x, z: r.z, w: r.axis === 'x' ? r.length : r.width, d: r.axis === 'z' ? r.length : r.width });
  const nearRect = (x, z, r, m = 1) => Math.abs(x - r.x) < r.w / 2 + m && Math.abs(z - r.z) < r.d / 2 + m;

  const rockItems0 = [];
  const rockItems1 = [];
  const rockItems2 = [];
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
      const rockItem = {
        x: px + nx * (0.4 + random() * 0.9),
        y: baseShoreY + 0.25 + random() * 0.4,
        z: pz + nz * (0.4 + random() * 0.9),
        ry: random() * TAU,
        rx: (random() - 0.5) * 0.3,
        sx: s * (nx !== 0 ? 0.9 : 1.45),
        sy: 0.75 + random() * 0.8,
        sz: s * (nz !== 0 ? 0.9 : 1.45),
        color: shoreColors[Math.floor(random() * shoreColors.length)]
      };
      const variant = (rockItems0.length + rockItems1.length + rockItems2.length) % 3;
      if (variant === 0) rockItems0.push(rockItem);
      else if (variant === 1) rockItems1.push(rockItem);
      else rockItems2.push(rockItem);

      if (isWaterBiome || layout.terrain === 'lava') {
        foamItems.push({
          x: px + nx * (1.9 + random() * 0.9),
          y: (layout.terrain === 'lava' ? -3.14 : waterLevel + 0.08),
          z: pz + nz * (1.9 + random() * 0.9),
          ry: nx !== 0 ? (nx > 0 ? Math.PI / 2 : -Math.PI / 2) : (nz < 0 ? Math.PI : 0),
          sx: step * 0.85,
          sy: 1,
          sz: 2.3 + random() * 1.1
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
        y: waterLevel + 0.12,
        z: fz,
        ry: 0.42 + (random() - 0.5) * 0.48,
        sx: 2.2 + random() * 3.4,
        sy: 0.15 + random() * 0.14,
        sz: 0.85 + random() * 0.95
      });
    }
  }

  const rockParts = [];
  const collectRocks = (geo, items) => {
    for (const v of items) {
      rockParts.push({
        geo,
        pos: [v.x, v.y, v.z],
        rot: [v.rx ?? 0, v.ry ?? 0, v.rz ?? 0],
        scale: [v.sx ?? 1, v.sy ?? 1, v.sz ?? 1],
        color: v.color ?? '#ffffff'
      });
    }
  };
  collectRocks(rockGeo0, rockItems0);
  collectRocks(rockGeo1, rockItems1);
  collectRocks(rockGeo2, rockItems2);
  if (rockParts.length) {
    const shoreRockMergedGeo = registerGeo(bakeStaticGeoParts(rockParts));
    const shoreRockMergedMat = registerMat(shoreRockMat.clone());
    shoreRockMergedMat.vertexColors = true;
    const rocksMesh = new THREE.Mesh(shoreRockMergedGeo, shoreRockMergedMat);
    rocksMesh.name = 'remaster-shore-rocks';
    rocksMesh.userData.tier = 'all';
    rocksMesh.castShadow = false;
    rocksMesh.receiveShadow = true;
    rocksMesh.geometry.computeBoundingSphere();
    root.add(rocksMesh);
    if (rockItems1.length) {
      const marker1 = new THREE.Object3D();
      marker1.name = 'remaster-shore-rocks-1';
      marker1.userData.tier = 'all';
      root.add(marker1);
    }
    if (rockItems2.length) {
      const marker2 = new THREE.Object3D();
      marker2.name = 'remaster-shore-rocks-2';
      marker2.userData.tier = 'all';
      root.add(marker2);
    }
  }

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

  if (lampPostItems.length) {
    const lampUnitGeo = registerGeo(bakeStaticGeoParts([
      { geo: cylGeo, pos: [0, 3.55, 0], scale: [0.09, 5.0, 0.09] },
      { geo: boxGeo, pos: [0, 6.02, 0.5], scale: [0.13, 0.1, 1.1] }
    ], { keepVertexColors: false }));
    const lampUnits = lampPostItems.map(l => ({ x: l.x, y: 0, z: l.z, sx: 1, sy: 1, sz: 1 }));
    addInstanced('remaster-lamp-posts', lampUnitGeo, trussMat, lampUnits, 'high', false);
  }
  const mergedCurbMat = registerMat(new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: false,
    roughness: 0.66,
    metalness: 0.10
  }));
  const curbHex = '#' + curbMat.color.getHexString();
  const crossHex = '#' + crossPaintMat.color.getHexString();
  const mergedCurbItems = [
    ...curbItems.map(c => ({ ...c, color: curbHex })),
    ...crosswalkItems.map(c => ({ ...c, color: crossHex })),
    ...rampStripeItems.map(c => ({ ...c, color: crossHex }))
  ];
  addInstanced('remaster-curbs', boxGeo, mergedCurbMat, mergedCurbItems, 'high', false);
  addInstanced('remaster-bridge-ribs', boxGeo, trussMat, [...bridgeTrussItems, ...rampDeckItems], 'all', true);
  addInstanced('remaster-bridge-ramps', boxGeo, rampRoadMat, rampRoadItems, 'all', false);
  addInstanced('remaster-lamp-bulbs', boxGeo, lampBulbMat, lampBulbItems, 'high', false);
  addInstanced('remaster-light-pools', discGeo, poolMat, lightPoolItems, 'high', false);
  if (lampBulbItems.length) {
    const lampConeGeo = registerGeo(new THREE.ConeGeometry(2.3, 4.4, 14, 1, true));
    const lampConeCol = new THREE.Color((kind === 'snow' || kind === 'glacier') ? '#bfe8ff' : '#ffd898');
    const lampConeAlpha = (kind === 'harbor' || kind === 'canal' || kind === 'rain') ? 0.14 : 0.09;
    const lampConeMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      uniforms: {
        uColor: { value: lampConeCol },
        uAlpha: { value: lampConeAlpha },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormW;
        varying vec3 vPosW;
        void main() {
          vUv = uv;
          vec4 p = vec4(position, 1.0);
          vec3 n = normal;
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
            n = mat3(instanceMatrix) * n;
          #endif
          vec4 wp = modelMatrix * p;
          vPosW = wp.xyz;
          vNormW = normalize(mat3(modelMatrix) * n);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uAlpha;
        varying vec2 vUv;
        varying vec3 vNormW;
        varying vec3 vPosW;
        void main() {
          vec3 viewDir = normalize(cameraPosition - vPosW);
          float edgeSoft = pow(abs(dot(normalize(vNormW), viewDir)), 1.9);
          float vertFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float a = edgeSoft * vertFade * uAlpha;
          if (a < 0.002) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    }));
    const lampConeItems = lampBulbItems.map(b => ({
      x: b.x,
      y: b.y - 2.15,
      z: b.z,
      sx: 1,
      sy: 1,
      sz: 1,
    }));
    addInstanced('remaster-lamp-cones', lampConeGeo, lampConeMat, lampConeItems, 'high', false);
  }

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
  addInstanced('remaster-snow-berms', rockGeo0, snowMat, [...snowBermItems, ...roofSnowItems], 'all', false);

  // 5. Open, unequal branch whorls with organic wind sway
  if (['snow', 'glacier', 'harbor', 'rain', 'citadel'].includes(kind)) {
    const foliageColor = kind === 'snow' || kind === 'glacier' ? '#4b6857'
      : kind === 'rain' ? '#4e7154'
      : kind === 'citadel' ? '#617b4d' : '#4c6f54';
    const attachPineSway = (mat, tag) => {
      const u = { value: 0 };
      windUniforms.push(u);
      mat.customProgramCacheKey = () => `nc-remaster-pine-sway-v1-${tag}`;
      mat.onBeforeCompile = shader => {
        shader.uniforms.uWindTime = u;
        shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float crownFlex = clamp((position.y + 0.8) * 0.42, 0.0, 1.0);
          float phase = 0.0;
          #ifdef USE_INSTANCING
            phase = instanceMatrix[3][0] * 0.19 + instanceMatrix[3][2] * 0.13;
          #endif
          transformed.x += sin(uWindTime * 1.7 + phase + position.y * 0.8) * 0.14 * crownFlex;
          transformed.z += cos(uWindTime * 1.4 + phase * 1.3) * 0.11 * crownFlex;`
        );
      };
    };
    const pineMat = registerMat(new THREE.MeshStandardMaterial({
      color: foliageColor,
      vertexColors: true,
      roughness: .94,
      metalness: 0
    }));
    attachPineSway(pineMat, 'boughs');
    const pineTrunkMat = registerMat(new THREE.MeshStandardMaterial({
      color: '#463935',
      roughness: 0.92
    }));
    const winter = kind === 'snow' || kind === 'glacier';
    const pineSnowMat = winter ? registerMat(new THREE.MeshStandardMaterial({
      color: kind === 'glacier' ? '#e7f6fa' : '#dcecf2',
      roughness: 0.62,
      metalness: 0.06,
      normalMap: snowPbr.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: snowPbr.roughnessMap
    })) : null;
    if (pineSnowMat) attachPineSway(pineSnowMat, 'snow');
    const crowns = [];
    const snowCaps = [];
    const trunks = [];
    const crownGeo = registerGeo(createConiferCrownGeometry());
    const snowCrownGeo = winter ? registerGeo(createConiferCrownGeometry({ snow: true })) : null;

    for (let i = 0; i < 42; i++) {
      const tx = -94 + random() * 188, tz = -78 + random() * 148;
      if (!layout.land.some(l => !['carrier', 'platform'].includes(l.style) && nearRect(tx, tz, l, -2.5))) continue;
      if (Math.hypot(tx - basePos.x, tz - basePos.z) < 20) continue;
      if (sites.some(s => Math.hypot(s.x - tx, s.z - tz) < 12)) continue;
      if (layout.roads.some(r => nearRect(tx, tz, roadRect(r), 3.2))) continue;
      if (obstacles.some(o => nearRect(tx, tz, o, 2.6))) continue;

      const scale = 0.85 + random() * 0.55;
      trunks.push({ x: tx, y: 1.9, z: tz, sx: 0.2 * scale, sy: 1.8 * scale, sz: 0.2 * scale });
      const crown = { x: tx, y: 2.7 + 1.025 * scale, z: tz,
        ry: hash2(tx, tz, 811) * TAU, sx: 1.45 * scale, sy: 3.9 * scale, sz: 1.45 * scale };
      crowns.push(crown);
      if (winter) snowCaps.push({ ...crown, y: crown.y + .025 * scale, sx: crown.sx * .97,
        sz: crown.sz * .97, sy: crown.sy * .985 });
    }
    addInstanced('remaster-pine-trunks', cylGeo, pineTrunkMat, trunks, 'legacy-pine', true);
    addInstanced('remaster-pine-boughs', crownGeo, pineMat, crowns, 'legacy-pine', true);
    if (winter) addInstanced('remaster-pine-snow', snowCrownGeo, pineSnowMat, snowCaps, 'legacy-pine', false);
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

  const yardPropItems = [
    ...crateItems,
    ...parkedCarBodyItems,
    ...cabinetItems.map(c => ({ ...c, color: '#' + trussMat.color.getHexString() }))
  ];
  addInstanced('remaster-yard-props', boxGeo, propStdMat, yardPropItems, 'high', false);
  addInstanced('remaster-parked-cabins', boxGeo, propGlassMat, parkedCarCabItems, 'high', false);

  // Biome ground clutter (reeds, snags, talus, or ice crystal shards)
  const clutterItems = [];
  const clutterColors = (kind === 'snow' || kind === 'glacier') ? ['#9be2fa', '#c5f0ff', '#74c4e4']
    : (kind === 'canyon' || kind === 'wildfire' || kind === 'volcano') ? ['#524840', '#705849', '#3d3834']
    : ['#42684b', '#57784d', '#6f8556'];
  for (let i = 0; i < 64; i++) {
    const cx = -96 + random() * 192;
    const cz = -82 + random() * 158;
    if (!canPlaceProp(cx, cz, 1.5, 1.5)) continue;
    const sc = 0.75 + random() * 0.75;
    clutterItems.push({
      x: cx, y: 1.06, z: cz, ry: random() * TAU,
      sx: sc, sy: sc * (0.85 + random() * 0.45), sz: sc,
      color: clutterColors[i % clutterColors.length]
    });
  }
  if (clutterItems.length) {
    const clutterGeo = registerGeo(createBiomeClutterGeometry(kind));
    const clutterMat = registerMat(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: (kind === 'snow' || kind === 'glacier') ? 0.25 : 0.88,
      metalness: (kind === 'snow' || kind === 'glacier') ? 0.16 : 0.02,
      side: THREE.DoubleSide
    }));
    addInstanced('remaster-biome-clutter', clutterGeo, clutterMat, clutterItems, 'high', false);
  }

  // Drifting valley mist cards over water channels, canyons & glaciers
  const mistItems = [];
  const mistY = kind === 'canyon' ? -2.2 : kind === 'volcano' ? -1.4 : waterLevel + 0.68;
  for (let i = 0; i < 12; i++) {
    const mx = -98 + random() * 196;
    const mz = -82 + random() * 164;
    if (layout.land.some(r => nearRect(mx, mz, r, -2.0)) && kind !== 'canyon' && kind !== 'rain') continue;
    mistItems.push({
      x: mx, y: mistY + (i % 3) * 0.35, z: mz,
      ry: random() * TAU,
      sx: 22 + random() * 16, sy: 1, sz: 14 + random() * 12
    });
  }
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * TAU + (random() - 0.5) * 0.2;
    const rad = 134 + random() * 22;
    mistItems.push({
      x: Math.cos(ang) * rad,
      y: mistY + 0.55 + (i % 3) * 0.45,
      z: Math.sin(ang) * rad,
      ry: ang + Math.PI * 0.5,
      sx: 46 + random() * 18,
      sy: 1,
      sz: 24 + random() * 12
    });
  }
  if (mistItems.length) {
    const mistGeo = registerGeo(new THREE.PlaneGeometry(1, 1));
    mistGeo.rotateX(-Math.PI / 2);
    const mistColorHex = kind === 'volcano' ? '#ff9d6a' : kind === 'canyon' ? '#e7b690' : '#bde4ef';
    mistUniform = {
      uTime: { value: 0 },
      uOpacity: { value: kind === 'rain' || kind === 'glacier' || kind === 'snow' ? 0.16 : 0.10 },
      uColor: { value: new THREE.Color(mistColorHex) }
    };
    const mistMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: mistUniform,
      vertexShader: `varying vec2 vUv; varying float vSeed;
        void main() {
          vUv = uv;
          vec4 p = vec4(position, 1.0);
          vSeed = 0.0;
          #ifdef USE_INSTANCING
            vSeed = instanceMatrix[3][0] * 0.11 + instanceMatrix[3][2] * 0.07;
            p = instanceMatrix * p;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * p;
        }`,
      fragmentShader: `uniform float uTime; uniform float uOpacity; uniform vec3 uColor;
        varying vec2 vUv; varying float vSeed;
        void main() {
          vec2 c = vUv - 0.5;
          float radial = smoothstep(0.5, 0.06, length(c));
          float drift = 0.55 + 0.45 * sin(vUv.x * 7.5 + uTime * 0.32 + vSeed) * cos(vUv.y * 6.5 - uTime * 0.24 + vSeed * 1.4);
          gl_FragColor = vec4(uColor, clamp(radial * drift * uOpacity, 0.0, 0.45));
        }`
    }));
    addInstanced('remaster-valley-mist', mistGeo, mistMat, mistItems, 'high', false);
  }

  let zCarBodyMesh = null, zCarCabinMesh = null, zCarLightsMesh = null, zCarBeamMesh = null;
  if (zCars.length) {
    const zBodies = zCars.map(c => ({ x: c.x, y: 1.76, z: c.z, sx: 1.3, sy: 0.66, sz: 2.7, color: c.color }));
    const zCabins = zCars.map(c => ({ x: c.x, y: 2.18, z: c.z - 0.18 * c.dir, sx: 1.12, sy: 0.42, sz: 1.32 }));
    const zLights = [];
    for (const c of zCars) {
      zLights.push({ x: c.x, y: 1.72, z: c.z + c.dir * 1.38, sx: 1.04, sy: 0.14, sz: 0.07, color: '#ffdf9e' });
      zLights.push({ x: c.x, y: 1.74, z: c.z - c.dir * 1.38, sx: 0.98, sy: 0.13, sz: 0.07, color: '#ff5268' });
    }
    const zLightMat = registerMat(new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    const beamGeo = registerGeo(new THREE.PlaneGeometry(2.2, 5.2));
    beamGeo.rotateX(-Math.PI / 2);
    const beamMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color('#ffe4a6') } },
      vertexShader: `varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            p = instanceMatrix * p;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * p;
        }`,
      fragmentShader: `uniform vec3 uColor; varying vec2 vUv;
        void main() {
          float fwd = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.32, 1.0, vUv.y));
          float width = mix(0.28, 0.5, vUv.y);
          float side = 1.0 - smoothstep(width * 0.25, width, abs(vUv.x - 0.5));
          float alpha = fwd * side * 0.26;
          gl_FragColor = vec4(uColor, alpha);
        }`
    }));
    const zBeams = zCars.map(c => ({ x: c.x, y: 1.29, z: c.z + c.dir * 3.85, ry: c.dir > 0 ? Math.PI : 0, sx: 1, sy: 1, sz: 1 }));
    zCarBodyMesh = addInstanced('remaster-z-traffic-body', boxGeo, propStdMat, zBodies, 'all', true, true);
    zCarCabinMesh = addInstanced('remaster-z-traffic-cabin', boxGeo, propGlassMat, zCabins, 'all', false, true);
    zCarLightsMesh = addInstanced('remaster-z-traffic-lights', boxGeo, zLightMat, zLights, 'all', false, true);
    zCarBeamMesh = addInstanced('remaster-z-traffic-beams', beamGeo, beamMat, zBeams, 'high', false, true);
  }

  // 7. Sculpted scenic ocean/harbor/fjord ships anchored safely clear of land & rescue lanes
  const scenicShipCoords = kind === 'harbor' ? [[122, 72, 0.35, 19], [-118, 22, -0.4, 15]]
    : kind === 'islands' ? [[-98, 4, 0.7, 14], [104, -18, -0.6, 16]]
    : kind === 'snow' ? [[-28, -94, 0.2, 18], [32, 92, 2.8, 15]]
    : kind === 'rain' ? [[-34, 88, 1.2, 13]]
    : [];

  let scenicShipMeshes = null;
  const scenicShipRecords = [];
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
    const beaconMat = registerMat(new THREE.MeshBasicMaterial({ color: '#ffd98a' }));

    const hullItems = [], lampItems = [];
    for (const [sx, sz, ry, length] of scenicShipCoords) {
      if (layout.land.some(r => nearRect(sx, sz, r, length * 0.65))) continue;
      if (sites.some(s => s.platform && s.platform.path?.some(p => Math.hypot(p.x - sx, p.z - sz) < 22))) continue;
      const beam = length * 0.34;
      const ship = new THREE.Object3D();
      ship.position.set(sx, waterLevel + 0.1, sz);
      ship.rotation.y = ry;
      const idx = hullItems.length;
      hullItems.push({ x: sx, y: waterLevel + 0.1, z: sz, ry, sx: beam, sy: 2.2, sz: length });
      lampItems.push({ x: sx, y: waterLevel + 5.95, z: sz, ry, sx: 0.32, sy: 0.22, sz: 0.32 });
      const entry = { ship, baseY: waterLevel + 0.12, phase: sx * 0.13 + sz * 0.07, idx, beam, length };
      animatedBoats.push(entry);
      scenicShipRecords.push(entry);
    }
    if (scenicShipRecords.length) {
      const superGeo = registerGeo(bakeStaticGeoParts([
        { geo: boxGeo, pos: [0, 2.28, 0.03], scale: [0.72, 0.22, 0.74], color: '#d17b4e' },
        { geo: boxGeo, pos: [0, 3.35, 0.16], scale: [0.56, 1.9, 0.26], color: '#e6eee6' },
        { geo: cylGeo, pos: [0, 4.9, 0.16], scale: [0.025, 1.7, 0.012], color: '#' + trussMat.color.getHexString() }
      ]));
      const superMat = registerMat(new THREE.MeshStandardMaterial({
        color: '#ffffff',
        vertexColors: true,
        roughness: 0.56,
        metalness: 0.14
      }));
      scenicShipMeshes = {
        hull: addInstanced('remaster-scenic-ship-hulls', shipGeo, shipHullMat, hullItems, 'all', true, true),
        superstructure: addInstanced('remaster-scenic-ship-bridges', superGeo, superMat, hullItems, 'all', true, true),
        lamp: addInstanced('remaster-scenic-ship-lamps', boxGeo, beaconMat, lampItems, 'all', false, true)
      };
    }
  }

  // 8. Horizon Storytelling Landmarks: Offshore Wind Turbines, Distant Plumes & Far Skylines
  let offshoreHubMesh = null, offshoreBeaconMesh = null;
  if (kind === 'islands' || kind === 'harbor') {
    const turbineCoords = kind === 'islands'
      ? [[-146, -124, 0.35], [-128, -138, 0.4], [134, -126, -0.3], [154, -140, -0.25], [146, -92, -0.45]]
      : [[-150, -132, 0.25], [-132, -144, 0.25], [148, -128, -0.35]];
    const towerMat = registerMat(new THREE.MeshStandardMaterial({ color: '#dbe7ec', roughness: 0.42, metalness: 0.28 }));
    const redBeaconMat = registerMat(new THREE.MeshBasicMaterial({ color: '#ff5c5c', toneMapped: false }));
    const bladePieces = [];
    for (let b = 0; b < 3; b++) {
      const piece = new THREE.BoxGeometry(0.45, 7.6, 0.14);
      piece.translate(0, 3.8, 0);
      piece.rotateZ((b * TAU) / 3);
      bladePieces.push(piece);
    }
    const rotorHubGeo = registerGeo(mergeGeometries(bladePieces, false));
    for (const p of bladePieces) p.dispose();

    const tTowers = [], tBeacons = [], tHubs = [];
    for (let i = 0; i < turbineCoords.length; i++) {
      const [tx, tz, ry] = turbineCoords[i];
      const cos = Math.cos(ry), sin = Math.sin(ry);
      const worldPt = (lx, ly, lz) => [tx + lx * cos + lz * sin, waterLevel + ly, tz - lx * sin + lz * cos];
      tTowers.push({ x: tx, y: waterLevel, z: tz, ry, sx: 1, sy: 1, sz: 1 });
      const [bx, by, bz] = worldPt(0, 25.35, -0.9);
      tBeacons.push({ x: bx, y: by, z: bz, ry, sx: 0.38, sy: 0.38, sz: 0.38 });
      const [hx, hy, hz] = worldPt(0, 24.4, 1.45);
      tHubs.push({ x: hx, y: hy, z: hz, ry, sx: 1, sy: 1, sz: 1 });
      animatedTurbines.push({
        index: i,
        x: hx, y: hy, z: hz, ry,
        bx, by, bz,
        speed: 0.95 + (i % 3) * 0.22,
        phase: i * 1.4
      });
    }
    const turbineTowerGeo = registerGeo(bakeStaticGeoParts([
      { geo: cylGeo, pos: [0, 1.6, 0], scale: [1.3, 3.2, 1.3], color: '#' + curbMat.color.getHexString() },
      { geo: cylGeo, pos: [0, 13.2, 0], scale: [0.55, 22, 0.55], color: '#dbe7ec' },
      { geo: boxGeo, pos: [0, 24.4, -0.3], scale: [1.5, 1.35, 3.2], color: '#dbe7ec' }
    ]));
    const turbineTowerMat = registerMat(new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.24
    }));
    addInstanced('remaster-offshore-turbine-towers', turbineTowerGeo, turbineTowerMat, tTowers, 'high', false);
    offshoreBeaconMesh = addInstanced('remaster-offshore-turbine-beacons', boxGeo, redBeaconMat, tBeacons, 'high', false, true);
    offshoreHubMesh = addInstanced('remaster-offshore-turbine-hubs', rotorHubGeo, towerMat, tHubs, 'high', false, true);
  }

  if (kind === 'wildfire' || kind === 'volcano') {
    const plumeGeo = registerGeo(new THREE.PlaneGeometry(1, 1));
    plumeUniform = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(kind === 'volcano' ? '#4a3d42' : '#584a42') },
      uGlow: { value: new THREE.Color(kind === 'volcano' ? '#ff6a2b' : '#ff8c3a') }
    };
    const plumeMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: plumeUniform,
      vertexShader: `varying vec2 vUv; varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = 0.0;
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            vSeed = instanceMatrix[3][0] * 0.09 + instanceMatrix[3][2] * 0.05;
            p = instanceMatrix * p;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * p;
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform vec3 uGlow;
        varying vec2 vUv; varying float vSeed;
        void main() {
          float cx = (vUv.x - 0.5) / mix(0.24, 0.52, vUv.y);
          float body = smoothstep(1.0, 0.15, abs(cx)) * smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
          float billow = 0.55 + 0.45 * sin(vUv.y * 9.0 - uTime * 0.65 + vSeed + sin(vUv.x * 8.0) * 1.1);
          float emberGlow = (1.0 - smoothstep(0.0, 0.46, vUv.y)) * (0.55 + 0.45 * sin(uTime * 1.6 + vSeed));
          vec3 col = mix(uColor, uGlow, emberGlow * 0.65);
          gl_FragColor = vec4(col, clamp(body * billow * 0.44, 0.0, 0.52));
        }`
    }));
    const plumeItems = kind === 'volcano'
      ? [
        { x: -124, y: 36, z: -154, sx: 38, sy: 76, sz: 1 },
        { x: 18, y: 42, z: -168, sx: 48, sy: 88, sz: 1 },
        { x: 132, y: 34, z: -148, sx: 34, sy: 70, sz: 1 }
      ]
      : [
        { x: -116, y: 28, z: -152, sx: 34, sy: 58, sz: 1 },
        { x: 42, y: 31, z: -162, sx: 42, sy: 64, sz: 1 },
        { x: 126, y: 26, z: -144, sx: 32, sy: 54, sz: 1 }
      ];
    addInstanced('remaster-horizon-plumes', plumeGeo, plumeMat, plumeItems, 'high', false);
  }

  const horizonPerimeter = buildHorizonPerimeter({
    kind, layout, waterLevel, root,
    registerGeo, registerMat, addInstanced, animatedBoats,
    boxGeo, cylGeo, rockGeo0, rockGeo1, rockGeo2, surfGeo,
    shoreRockMat, snowMat, foamMat, trussMat, curbMat, foamItems
  }, world, mission);

  const foamMesh = addInstanced('remaster-shore-foam', surfGeo, foamMat, foamItems, 'high', false);
  if (foamMesh) foamStrips.push(foamMesh);

  const remasterBoatWakes = (!['dry', 'lava'].includes(layout.terrain) && animatedBoats.length)
    ? createVesselWakeQuads(animatedBoats, { waterY: waterLevel + 0.04, opacity: 0.42, tier: 'high' })
    : null;
  if (remasterBoatWakes?.group) root.add(remasterBoatWakes.group);

  // 9. Living Biome Hero Details: Rotating Lighthouse Beam, Glacier Crevasse Glow, Magma/Wildfire Ember Vents
  if (kind === 'harbor' || kind === 'islands') {
    const beamGroup = new THREE.Group();
    beamGroup.name = 'remaster-lighthouse-beam';
    beamGroup.userData.tier = 'high';
    const lx = kind === 'islands' ? 29 : 70;
    const lz = kind === 'islands' ? 56 : 83;
    const ly = kind === 'islands' ? 12.6 : 11.8;
    if (kind === 'harbor') {
      const towerMat = registerMat(new THREE.MeshStandardMaterial({ color: '#e5ecec', roughness: 0.48, metalness: 0.12 }));
      const baseTower = new THREE.Mesh(cylGeo, towerMat);
      baseTower.scale.set(1.5, 11.2, 1.5);
      baseTower.position.set(lx, 5.4, lz);
      baseTower.castShadow = true;
      baseTower.receiveShadow = true;
      beamGroup.add(baseTower);
    }
    const hub = new THREE.Group();
    hub.position.set(lx, ly, lz);
    const lanternMat = registerMat(new THREE.MeshBasicMaterial({ color: '#fff3c4', toneMapped: false }));
    const lantern = new THREE.Mesh(boxGeo, lanternMat);
    lantern.scale.set(0.9, 0.7, 0.9);
    const beamConeA = new THREE.ConeGeometry(4.2, 34, 16, 1, true);
    beamConeA.translate(0, -17, 0);
    beamConeA.rotateX(-Math.PI / 2);
    const beamConeB = beamConeA.clone();
    beamConeB.rotateY(Math.PI);
    const beamConeGeo = registerGeo(mergeGeometries([beamConeA, beamConeB], false));
    beamConeA.dispose();
    beamConeB.dispose();
    const beamConeMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: { uColor: { value: new THREE.Color('#ffe8a8') } },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; varying vec2 vUv;
        void main() {
          float fade = pow(1.0 - vUv.y, 1.65) * smoothstep(0.0, 0.08, vUv.y);
          gl_FragColor = vec4(uColor, fade * 0.22);
        }`
    }));
    const beamPair = new THREE.Mesh(beamConeGeo, beamConeMat);
    hub.add(lantern, beamPair);
    beamGroup.add(hub);
    root.add(beamGroup);
    lighthousePivot = hub;
  }

  if (kind === 'snow' || kind === 'glacier') {
    const fissureGeo = registerGeo(new THREE.PlaneGeometry(1, 1));
    fissureGeo.rotateX(-Math.PI / 2);
    glacierFissureMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#5ee8ff') } },
      vertexShader: `varying vec2 vUv; varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = 0.0;
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            vSeed = instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.09;
            p = instanceMatrix * p;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * p;
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying float vSeed;
        void main() {
          float across = 1.0 - smoothstep(0.0, 0.5, abs(vUv.y - 0.5));
          float along = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
          float pulse = 0.62 + 0.38 * sin(uTime * 1.4 + vSeed + vUv.x * 6.0);
          gl_FragColor = vec4(uColor, pow(across, 2.2) * along * pulse * 0.42);
        }`
    }));
    const fissureItems = [];
    for (let i = 0; i < 16; i++) {
      const fx = -86 + random() * 172;
      const fz = -72 + random() * 144;
      if (!canPlaceProp(fx, fz, 5.5, 2.0)) continue;
      fissureItems.push({
        x: fx, y: 1.12, z: fz, ry: random() * TAU,
        sx: 5.5 + random() * 5.0, sy: 1, sz: 0.75 + random() * 0.55
      });
    }
    addInstanced('remaster-glacier-fissures', fissureGeo, glacierFissureMat, fissureItems, 'high', false);
  }

  if (kind === 'volcano' || kind === 'wildfire') {
    const ventGeo = registerGeo(new THREE.PlaneGeometry(1, 1));
    thermalVentMat = registerMat(new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(kind === 'volcano' ? '#ff642e' : '#ff9a3d') }
      },
      vertexShader: `varying vec2 vUv; varying float vSeed;
        void main() {
          vUv = uv;
          vSeed = 0.0;
          vec4 p = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            vSeed = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.11;
            p = instanceMatrix * p;
          #endif
          gl_Position = projectionMatrix * modelViewMatrix * p;
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying float vSeed;
        void main() {
          float colMask = smoothstep(0.5, 0.08, abs(vUv.x - 0.5));
          float spark = pow(max(0.0, sin((vUv.y * 14.0 - uTime * 3.4) + vSeed) * cos(vUv.x * 18.0 + vSeed * 2.0)), 4.0);
          float rise = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          gl_FragColor = vec4(uColor, clamp(colMask * rise * (0.18 + spark * 0.65), 0.0, 0.65));
        }`
    }));
    const ventItems = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU + (random() - 0.5) * 0.2;
      const rad = kind === 'volcano' ? 14 + random() * 14 : 26 + random() * 52;
      const vx = Math.cos(a) * rad;
      const vz = Math.sin(a) * rad;
      ventItems.push({
        x: vx, y: 3.4 + random() * 2.4, z: vz, ry: a + Math.PI * 0.5,
        sx: 3.2 + random() * 2.5, sy: 5.2 + random() * 4.2, sz: 1
      });
    }
    addInstanced('remaster-thermal-vents', ventGeo, thermalVentMat, ventItems, 'high', false);
  }

  const carDummy = new THREE.Object3D();
  const lavaMats = ['box:lava', 'cylinder:lava', 'box:lavaCore', 'cylinder:lavaCore']
    .map(name => world?.group?.getObjectByName(name)?.material)
    .filter(m => m?.userData?.uTime);

  const foliageCanopy = createFoliageCardCanopy(world, mission);
  if (foliageCanopy) {
    foliageCanopy.userData.tier = 'high';
    root.add(foliageCanopy);
  }
  const rooftopKitbash = createRooftopKitbash(world, mission);
  if (rooftopKitbash) {
    rooftopKitbash.userData.tier = 'all';
    root.add(rooftopKitbash);
  }
  const atlasLandmarks = createAtlasLandmarkLayer(world, mission, { loader: landmarkLoader ?? loader });
  if (atlasLandmarks) {
    root.add(atlasLandmarks);
  }

  let disposed = false;
  const animDummy = new THREE.Object3D();
  const partMat4 = new THREE.Matrix4();
  const localMat4 = new THREE.Matrix4();
  const localScale = new THREE.Vector3();
  const localPos = new THREE.Vector3();
  const localQuat = new THREE.Quaternion();
  const identityQuat = new THREE.Quaternion();
  const syncScenicShips = () => {
    if (!scenicShipMeshes || !scenicShipRecords.length) return;
    for (const r of scenicShipRecords) {
      r.ship.updateMatrix();
      const setPart = (instMesh, lx, ly, lz, sx, sy, sz) => {
        if (!instMesh) return;
        localPos.set(lx, ly, lz);
        localScale.set(sx, sy, sz);
        localMat4.compose(localPos, identityQuat, localScale);
        partMat4.multiplyMatrices(r.ship.matrix, localMat4);
        instMesh.setMatrixAt(r.idx, partMat4);
      };
      setPart(scenicShipMeshes.hull, 0, 0, 0, r.beam, 2.2, r.length);
      setPart(scenicShipMeshes.superstructure, 0, 0, 0, r.beam, 1, r.length);
      setPart(scenicShipMeshes.lamp, 0, 5.85, r.length * 0.16, 0.32, 0.22, 0.32);
    }
    for (const m of Object.values(scenicShipMeshes)) {
      if (m) m.instanceMatrix.needsUpdate = true;
    }
  };
  syncScenicShips();

  let lastTrafficTime = 0;
  root.userData = {
    update(time, settings) {
      if (disposed) return;
      const quality = settings?.quality ?? 'high';
      const budget = getRenderQuality(quality);
      const low = quality === 'low';
      const reduced = !!settings?.reduceMotion;
      for (const child of root.children) {
        if (child.userData.tier === 'high') child.visible = !low;
        else if (child.userData.tier === 'legacy-pine') child.visible = !low && !budget.foliageCards;
      }
      foliageCanopy?.update(
        time,
        settings?.washX ?? 0,
        settings?.washY ?? -999,
        settings?.washZ ?? 0,
        settings?.washPower ?? 0,
        settings?.windX ?? 0,
        settings?.windZ ?? 0,
        quality,
        reduced
      );
      rooftopKitbash?.update(
        time,
        settings?.windX ?? 0,
        settings?.windZ ?? 0,
        quality,
        reduced
      );
      for (const lm of lavaMats) lm.userData.uTime.value = reduced ? 0 : time;
      if (sculptedTerrain.mesh.material?.userData?.uCloudTime) {
        sculptedTerrain.mesh.material.userData.uCloudTime.value = reduced ? 0 : time;
      }
      if (sculptedTerrain.mesh.material?.userData?.uDetailQuality) {
        sculptedTerrain.mesh.material.userData.uDetailQuality.value = low ? 0 : 1;
      }
      if (world?.group?.userData?.surfaceDetailUniform) {
        world.group.userData.surfaceDetailUniform.value = low ? 0 : 1;
      }
      remasterBoatWakes?.update(reduced ? 0 : time, { reduceMotion: reduced, quality });

      if (!reduced) {
        surfUniforms.uTime.value = time;
        surfUniforms.uOpacity.value = (kind === 'volcano' ? 0.50 : 0.30) + 0.07 * Math.sin(time * 2.0);
        for (let i = 0; i < windUniforms.length; i++) windUniforms[i].value = time;
        if (mistUniform) mistUniform.uTime.value = time;
        if (plumeUniform) plumeUniform.uTime.value = time;
        if (lighthousePivot) lighthousePivot.rotation.y = time * 0.72;
        if (glacierFissureMat) glacierFissureMat.uniforms.uTime.value = time;
        if (thermalVentMat) thermalVentMat.uniforms.uTime.value = time;
        horizonPerimeter.update(time, settings);
        for (const t of animatedTurbines) {
          if (offshoreHubMesh) {
            animDummy.position.set(t.x, t.y, t.z);
            animDummy.rotation.set(0, t.ry, time * t.speed + t.phase, 'YXZ');
            animDummy.scale.set(1, 1, 1);
            animDummy.updateMatrix();
            offshoreHubMesh.setMatrixAt(t.index, animDummy.matrix);
          }
          if (offshoreBeaconMesh) {
            const pulse = 0.5 + 0.5 * Math.sin(time * 3.8 + t.phase);
            const s = 0.38 * (0.28 + pulse * 0.28);
            animDummy.position.set(t.bx, t.by, t.bz);
            animDummy.rotation.set(0, t.ry, 0);
            animDummy.scale.setScalar(s);
            animDummy.updateMatrix();
            offshoreBeaconMesh.setMatrixAt(t.index, animDummy.matrix);
          }
        }
        if (offshoreHubMesh) offshoreHubMesh.instanceMatrix.needsUpdate = true;
        if (offshoreBeaconMesh) offshoreBeaconMesh.instanceMatrix.needsUpdate = true;
        for (const b of animatedBoats) {
          b.ship.position.y = b.baseY + Math.sin(time * 1.1 + b.phase) * 0.14;
          b.ship.rotation.z = Math.sin(time * 0.8 + b.phase) * 0.025;
        }
        if (scenicShipRecords.length) syncScenicShips();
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
            zCarLightsMesh?.setMatrixAt(i * 2, carDummy.matrix);
            carDummy.position.set(c.x, 1.74, c.z - c.dir * 1.38);
            carDummy.scale.set(0.98, 0.13, 0.07);
            carDummy.updateMatrix();
            zCarLightsMesh?.setMatrixAt(i * 2 + 1, carDummy.matrix);
            if (zCarBeamMesh) {
              carDummy.rotation.set(0, c.dir > 0 ? Math.PI : 0, 0);
              carDummy.position.set(c.x, 1.29, c.z + c.dir * 3.85);
              carDummy.scale.set(1, 1, 1);
              carDummy.updateMatrix();
              zCarBeamMesh.setMatrixAt(i, carDummy.matrix);
            }
          }
          if (zCarBodyMesh) zCarBodyMesh.instanceMatrix.needsUpdate = true;
          if (zCarCabinMesh) zCarCabinMesh.instanceMatrix.needsUpdate = true;
          if (zCarLightsMesh) zCarLightsMesh.instanceMatrix.needsUpdate = true;
          if (zCarBeamMesh) zCarBeamMesh.instanceMatrix.needsUpdate = true;
        }
      }
      lastTrafficTime = time;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      foliageCanopy?.dispose();
      rooftopKitbash?.dispose();
      atlasLandmarks?.userData?.dispose?.();
      remasterBoatWakes?.dispose();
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
