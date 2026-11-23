import * as THREE from 'three';
import { getMapLayout } from './map-layouts.js';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { applyTerrainTransitions, attachTerrainTransitionFinish } from './terrain-transitions.js';
import { bindBiomeTilePbr } from './atlas-pbr.js';

const NATURAL_BIOME_TILES = {
  islands: 'basalt',
  canyon: 'sandstone',
  snow: 'snow',
  citadel: 'stone',
  wildfire: 'sandstone',
  glacier: 'snow',
  volcano: 'basalt'
};

function hash2(x, z, seed = 31) {
  const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function noise2(x, z, seed = 31) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm2(x, z, seed = 31) {
  return noise2(x, z, seed) * 0.62 + noise2(x * 2.13, z * 2.13, seed + 17) * 0.28 + noise2(x * 4.3, z * 4.3, seed + 53) * 0.1;
}

function roundedBoxSdf(px, pz, cx, cz, hw, hd, r) {
  const qx = Math.abs(px - cx) - Math.max(0.5, hw - r);
  const qz = Math.abs(pz - cz) - Math.max(0.5, hd - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}

function segmentDistance(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

const TERRAIN_PALETTES = {
  harbor: { top: '#626a6a', lawn: '#69716d', cliff: '#394649', shore: '#26343b', ao: '#283238', pbr: 'concrete', roughness: 1 },
  canal: { top: '#535f66', lawn: '#5f6a6d', cliff: '#33424b', shore: '#24333e', ao: '#233139', pbr: 'concrete', roughness: 1 },
  islands: { top: '#31545c', lawn: '#3b6764', cliff: '#254249', shore: '#1b353c', ao: '#15282f', pbr: 'rock', roughness: 0.86 },
  canyon: { top: '#bf8057', lawn: '#cc8f63', cliff: '#875441', shore: '#6c4234', ao: '#523026', pbr: 'rock', roughness: 0.94 },
  snow: { top: '#cde0e6', lawn: '#ddecf0', cliff: '#7da5b8', shore: '#5d8499', ao: '#4d6f82', pbr: 'snow', roughness: 0.74 },
  citadel: { top: '#93a399', lawn: '#9fb0a1', cliff: '#667f7c', shore: '#4f6866', ao: '#3e5352', pbr: 'stone', roughness: 0.84 },
  rain: { top: '#616d69', lawn: '#6a7670', cliff: '#3b4d4f', shore: '#2b3d43', ao: '#26353a', pbr: 'concrete', roughness: 0.76 },
  wildfire: { top: '#6c6d58', lawn: '#77765d', cliff: '#4b4940', shore: '#3a3832', ao: '#2a2824', pbr: 'rock', roughness: 0.92 },
  glacier: { top: '#d8e9ef', lawn: '#e8f3f7', cliff: '#4b86a3', shore: '#346885', ao: '#27526d', pbr: 'snow', roughness: 0.66 },
  volcano: { top: '#5d6771', lawn: '#697179', cliff: '#3c434f', shore: '#2e333c', ao: '#21252d', pbr: 'rock', roughness: 0.88 }
};

export function createTerrainSampler(mission = {}, obstacles = []) {
  const kind = mission.mapKind ?? 'harbor';
  const base = mission.base ?? { x: -68, z: 52, y: 1.5 };
  const sites = mission.sites ?? [];
  const layout = getMapLayout(kind, base);
  const seed = (mission.seed ?? 47) + 313;

  const isUrban = ['harbor', 'canal', 'rain', 'citadel'].includes(kind);
  const cornerRadius = isUrban ? 2.2 : 4.2;

  const lands = layout.land
    .filter(r => !['carrier', 'platform'].includes(r.style))
    .map(r => ({ cx: r.x, cz: r.z, hw: r.w * 0.5, hd: r.d * 0.5, style: r.style }));

  const roads = layout.roads
    .filter(r => !r.bridge)
    .map(r => ({
      cx: r.x,
      cz: r.z,
      hw: (r.axis === 'x' ? r.length : r.width) * 0.5 + 1.2,
      hd: (r.axis === 'z' ? r.length : r.width) * 0.5 + 1.2
    }));

  const paths = (layout.paths ?? []).map(p => ({
    x1: p.x1, z1: p.z1, x2: p.x2, z2: p.z2, halfW: (p.width ?? 5) * 0.5 + 1.1
  }));

  const pads = [
    { cx: base.x, cz: base.z, hw: 16.5, hd: 14.5 },
    {
      cx: layout.runway.x,
      cz: layout.runway.z,
      hw: (layout.runway.axis === 'x' ? layout.runway.length : layout.runway.width) * 0.5 + 1.5,
      hd: (layout.runway.axis === 'z' ? layout.runway.length : layout.runway.width) * 0.5 + 1.5
    },
    ...sites.filter(s => !s.platform).map(s => ({ cx: s.x, cz: s.z, hw: 8.2, hd: 8.2 })),
    ...(obstacles ?? [])
      .filter(o => (o.bottom ?? 0) < 2.2 && o.w < 45 && o.d < 45)
      .map(o => ({ cx: o.x, cz: o.z, hw: o.w * 0.5 + 1.2, hd: o.d * 0.5 + 1.2 }))
  ];

  for (const b of layout.blocks ?? []) {
    pads.push({ cx: b.x, cz: b.z, hw: b.w * 0.5 + 1.2, hd: b.d * 0.5 + 1.2 });
  }

  const floorY = layout.terrain === 'lava' ? -3.45
    : layout.terrain === 'dry' ? (kind === 'canyon' ? -14.8 : -4.2)
    : layout.terrain === 'frozen' ? -4.55
    : (layout.waterY ?? -0.75) - 1.15;

  const coastSpan = isUrban ? 2.4 : 5.4;

  function sample(x, z) {
    // Organic coastline irregularity outside urban seawalls
    const warp = isUrban ? 0 : (fbm2(x * 0.08, z * 0.08, seed) - 0.5) * 2.2;
    let dLand = 999;
    for (let i = 0; i < lands.length; i++) {
      const l = lands[i];
      const d = roundedBoxSdf(x, z, l.cx, l.cz, l.hw, l.hd, cornerRadius);
      if (d < dLand) dLand = d;
    }

    let dPad = 999;
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i];
      const d = Math.max(Math.abs(x - r.cx) - r.hw, Math.abs(z - r.cz) - r.hd);
      if (d < dPad) dPad = d;
    }
    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      const d = segmentDistance(x, z, p.x1, p.z1, p.x2, p.z2) - p.halfW;
      if (d < dPad) dPad = d;
    }
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      const d = Math.max(Math.abs(x - p.cx) - p.hw, Math.abs(z - p.cz) - p.hd);
      if (d < dPad) dPad = d;
    }

    // Keep volcanic caldera crater bowl depressed beneath the lava pool & sculpted crater rim
    let calderaMask = 1;
    if (kind === 'volcano') {
      const craterDist = Math.hypot(x, z + 8);
      if (craterDist < 24) {
        calderaMask = Math.max(0, (craterDist - 15) / 9);
      }
    }

    const sculptedCoast = dLand + warp * Math.max(0, Math.min(1, (dPad - 0.6) / 3.0));
    const padLock = dPad <= 0.4 ? 1 : Math.max(0, 1 - (dPad - 0.4) / 2.2);

    let y = 1.065;
    let slopeShade = 0;
    let ao = 1;

    if (sculptedCoast > 0) {
      // Offshore bluff / seawall descent to seabed or valley floor
      const t = Math.min(1, sculptedCoast / coastSpan);
      const ease = isUrban ? (t < 0.28 ? t * 0.65 : 0.18 + Math.pow((t - 0.28) / 0.72, 0.75) * 0.82)
        : (t * t * (3 - 2 * t));
      const strata = !isUrban ? Math.sin(ease * Math.PI * 3) * 0.18 * (1 - t) : 0;
      y = 1.065 + (floorY - 1.065) * ease + strata;
      slopeShade = Math.sin(t * Math.PI);
      ao = 1 - 0.18 * Math.sin(t * Math.PI);
    } else {
      // Inland: strictly level at y = 1.065 on roads, building pads, sites, base, runway.
      // Between roads & pads, sculpt natural low-amplitude berms/terraces/snowdrifts.
      const coastBevel = Math.min(1, -sculptedCoast / (isUrban ? 1.0 : 2.6));
      const interiorWeight = coastBevel * (1 - padLock);
      const hill = (fbm2(x * 0.055, z * 0.055, seed + 91) - 0.30) * (isUrban ? 0.42 : 0.96);
      const terrace = !isUrban ? Math.sin(hill * 4.2) * 0.11 : 0;
      const micro = (noise2(x * 0.24, z * 0.24, seed + 17) - 0.5) * 0.16;
      y = 1.065 - (1 - coastBevel) * (1 - padLock) * (isUrban ? 0.06 : 0.14) + Math.max(-0.10, hill + terrace + micro) * interiorWeight;
      // Subtle ambient occlusion hugging building/road curbs and berm creases
      if (dPad > 0 && dPad < 2.2) ao = 0.80 + 0.20 * (dPad / 2.2);
      if (interiorWeight > 0.2 && hill < -0.1) ao *= 0.94;
    }

    if (kind === 'volcano' && calderaMask < 1) {
      y = y * calderaMask + (floorY - 0.4) * (1 - calderaMask);
    }

    // Outer apron relief smooths the rectangular flight rim toward the perimeter collar
    // without touching pads, interior land parcels, or inner valley/water channels.
    if (sculptedCoast > 1.8 && dPad > 2.6 && calderaMask >= 0.99) {
      const clamp01 = (v) => Math.max(0, Math.min(1, v));
      const ax = clamp01((Math.abs(x) - 96) / 22);
      const azMin = clamp01((-z - 80) / 20);
      const azMax = clamp01((z - 74) / 22);
      const apron = Math.max(ax, azMin, azMax);
      if (apron > 0) {
        const easeApron = apron * apron * (3 - 2 * apron);
        const swell = fbm2(x * 0.036, z * 0.036, seed + 337);
        if (['canyon', 'wildfire', 'volcano', 'citadel', 'snow', 'glacier'].includes(kind)) {
          const lift = easeApron * (2.2 + swell * 2.1);
          y = Math.min(8.5, y + lift);
        } else {
          const seaCap = (layout.waterY ?? -0.75) - 0.55;
          y = Math.min(seaCap, y + easeApron * (swell - 0.45) * 0.9);
        }
      }
    }

    return { y, dLand: sculptedCoast, dPad, slopeShade, ao, floorY };
  }

  return { kind, layout, floorY, sample };
}

export function createSculptedTerrain(world, mission = {}, {createImage, mineralSource} = {}) {
  const sampler = createTerrainSampler(mission, world?.obstacles ?? []);
  const kind = sampler.kind;
  const palette = TERRAIN_PALETTES[kind] ?? TERRAIN_PALETTES.harbor;
  const urbanConcrete = ['harbor', 'canal', 'rain'].includes(kind);

  const minX = -118, maxX = 118, minZ = -100, maxZ = 96;
  const cols = 116, rows = 96;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const transitionMasks = new Float32Array(vertexCount * 4);
  const indices = [];

  const cTop = new THREE.Color(palette.top);
  const cLawn = new THREE.Color(palette.lawn);
  const cCliff = new THREE.Color(palette.cliff);
  const cShore = new THREE.Color(palette.shore);
  const cAo = new THREE.Color(palette.ao);
  const tmp = new THREE.Color();

  for (let r = 0; r < rows; r++) {
    const vz = r / (rows - 1);
    const z = minZ + vz * (maxZ - minZ);
    for (let c = 0; c < cols; c++) {
      const ux = c / (cols - 1);
      const x = minX + ux * (maxX - minX);
      const s = sampler.sample(x, z);
      const idx = r * cols + c;

      positions[idx * 3] = x;
      positions[idx * 3 + 1] = s.y;
      positions[idx * 3 + 2] = z;

      // The concrete albedo depicts a four-metre square; detail is independent
      // of the triangulation or the dimensions of a district's land rectangles.
      const uvScale = urbanConcrete ? .25 : .5;
      uvs[idx * 2] = x * uvScale;
      uvs[idx * 2 + 1] = z * uvScale;
      transitionMasks[idx * 4] = s.dLand;
      transitionMasks[idx * 4 + 1] = s.dPad;

      const patch = noise2(x * 0.09, z * 0.09, 77);
      const fine = noise2(x * 0.31, z * 0.31, 149);
      if (s.dLand <= 0) {
        const bermMix = Math.max(0, Math.min(1, (s.y - 1.06) * 1.6 + patch * 0.38 + (fine - 0.5) * 0.14));
        tmp.copy(cTop).lerp(cLawn, bermMix);
        if (s.dLand > -2.0) tmp.lerp(cCliff, (1 + s.dLand / 2.0) * 0.32);
      } else {
        const depthT = Math.max(0, Math.min(1, (1.065 - s.y) / Math.max(0.5, 1.065 - s.floorY)));
        tmp.copy(cCliff).lerp(cShore, depthT);
      }

      if (s.ao < 1) tmp.lerp(cAo, (1 - s.ao) * 1.55);
      colors[idx * 3] = Math.max(0, Math.min(1, tmp.r));
      colors[idx * 3 + 1] = Math.max(0, Math.min(1, tmp.g));
      colors[idx * 3 + 2] = Math.max(0, Math.min(1, tmp.b));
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
  geometry.computeBoundingSphere();
  applyTerrainTransitions(geometry, kind, transitionMasks, mission.seed ?? 47);

  // Fine grain stays shallow. Geological scale comes from the neutral mineral
  // photograph rather than a repeating brick or contour-normal pattern.
  const pbr = createSurfacePbrMaps(['snow','glacier'].includes(kind) ? 'snow' : 'concrete', 128, 1);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: palette.roughness,
    metalness: 0,
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(.16, .16),
    roughnessMap: pbr.roughnessMap
  });

  const textures = [pbr.normalMap, pbr.roughnessMap];
  let disposed = false, image = null, albedo = null, settleTexture = null;
  if (urbanConcrete) {
    material.name = 'Sculpted urban concrete / four-metre physical scale';
    material.userData.authoredPhysicalFinish = true;
    material.customProgramCacheKey = () => 'sculpted-urban-concrete-v1';
    material.onBeforeCompile = shader => {
      // Normalize the neutral albedo around its measured diffuse mean without
      // brightening the untextured loading/fallback frame.
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        #ifdef USE_MAP
          diffuseColor.rgb *= 2.75;
        #endif
      `);
    };
    if (createImage || typeof Image !== 'undefined') {
      albedo = new THREE.Texture();
      albedo.name = 'Sculpted terrain / weathered concrete / 4 metre tile';
      albedo.colorSpace = THREE.SRGBColorSpace;
      albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
      albedo.anisotropy = 8;
      textures.push(albedo);
      material.userData.textureReady = new Promise(resolve => { settleTexture = resolve; });
      image = createImage ? createImage() : new Image();
      image.onload = () => {
        if (disposed) return;
        albedo.image = image;
        albedo.needsUpdate = true;
        material.map = albedo;
        material.needsUpdate = true;
        settleTexture?.(true);settleTexture=null;
      };
      image.onerror = () => { if (!disposed) {settleTexture?.(false);settleTexture=null;} };
      image.src = new URL('./textures/weathered-concrete.webp', import.meta.url).href;
    }
  }
  const transitions = attachTerrainTransitionFinish(material, {
    kind, layout: sampler.layout, createImage, mineralSource
  });
  textures.push(...transitions.textures);
  let releaseBiomeTile = null;
  if (typeof Image !== 'undefined') {
    const tileKey = urbanConcrete ? 'concrete' : (NATURAL_BIOME_TILES[kind] ?? null);
    if (tileKey) {
      releaseBiomeTile = bindBiomeTilePbr(material, tileKey, {
        repeat: 1,
        normalScale: urbanConcrete ? .19 : .52,
        applyAlbedo: false,
        isDead: () => disposed
      });
    }
  }
  // World remaster collects the factory's resource list and releases materials
  // itself, so a material-dispose event must also cancel a pending image load.
  material.addEventListener('dispose', () => {
    disposed = true;
    releaseBiomeTile?.();
    releaseBiomeTile = null;
    transitions.release();
    if (image) {image.onload=null;image.onerror=null;}
    if (material.map === albedo) material.map = null;
    settleTexture?.(false);settleTexture=null;
    image=null;
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'remaster-sculpted-terrain';
  mesh.userData.tier = 'all';
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  return {
    mesh,
    textures,
    dispose() {
      if (disposed) return;
      disposed = true;
      geometry.dispose();
      for (const texture of textures) texture.dispose();
      material.dispose();
      mesh.removeFromParent();
    }
  };
}
