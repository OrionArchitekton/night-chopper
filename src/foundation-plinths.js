import * as THREE from 'three';
import { getMapLayout } from './map-layouts.js';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { createTerrainSampler } from './terrain-mesh.js';

const PLINTH_PALETTES = {
  harbor: { pbr: 'stone', colors: ['#4a5b64', '#41525b', '#546670'], roughness: 0.88, metalness: 0.04, aoOpacity: 0.54 },
  canal: { pbr: 'stone', colors: ['#435560', '#3a4c57', '#4e606b'], roughness: 0.86, metalness: 0.05, aoOpacity: 0.56 },
  islands: { pbr: 'concrete', colors: ['#46595f', '#3c4f56', '#52676c'], roughness: 0.90, metalness: 0.03, aoOpacity: 0.52 },
  canyon: { pbr: 'stone', colors: ['#8c674d', '#7b5842', '#9c7559'], roughness: 0.94, metalness: 0.02, aoOpacity: 0.52 },
  snow: { pbr: 'stone', colors: ['#6c838f', '#5d7582', '#7c939e'], roughness: 0.82, metalness: 0.04, aoOpacity: 0.36 },
  citadel: { pbr: 'stone', colors: ['#918a74', '#827b66', '#9f9882'], roughness: 0.90, metalness: 0.03, aoOpacity: 0.50 },
  rain: { pbr: 'concrete', colors: ['#4b5e61', '#405356', '#586c6f'], roughness: 0.78, metalness: 0.06, aoOpacity: 0.58 },
  wildfire: { pbr: 'rock', colors: ['#584e45', '#4b423b', '#665b50'], roughness: 0.92, metalness: 0.02, aoOpacity: 0.54 },
  glacier: { pbr: 'stone', colors: ['#587483', '#4b6776', '#688593'], roughness: 0.78, metalness: 0.05, aoOpacity: 0.34 },
  volcano: { pbr: 'rock', colors: ['#404249', '#36383f', '#4c4e56'], roughness: 0.90, metalness: 0.04, aoOpacity: 0.56 }
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function resolveHeightSampler(sampler, mission, obstacles) {
  let raw = sampler;
  if (raw == null) {
    raw = createTerrainSampler(mission, obstacles ?? []);
  }
  const fn = typeof raw === 'function' ? raw : raw?.sample?.bind(raw);
  const layout = (raw && typeof raw === 'object' && raw.layout)
    ? raw.layout
    : getMapLayout(mission?.mapKind ?? 'harbor', mission?.base);
  const sampleY = (x, z) => {
    if (typeof fn !== 'function') return 1.065;
    const out = fn(x, z);
    const y = typeof out === 'number' ? out : out?.y;
    return Number.isFinite(y) ? y : 1.065;
  };
  return { sampleY, layout };
}

function isInsideCarrier(layout, x, z) {
  return (layout?.land ?? []).some(
    r => r.style === 'carrier' && Math.abs(x - r.x) <= r.w * 0.5 + 0.5 && Math.abs(z - r.z) <= r.d * 0.5 + 0.5
  );
}

/**
 * Builds a closed, bevelled architectural masonry plinth in [-0.5..0.5]^3
 * with crisp face normals, world-mappable UVs, and vertical base-AO vertex tint.
 */
function createSteppedPlinthGeometry() {
  const positions = [];
  const normals = [];
  const colors = [];
  const uvs = [];

  const pushQuad = (a, b, c, d, ca, cb, cc, cd, uva, uvb, uvc, uvd) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;

    const verts = [
      [a, ca, uva],
      [b, cb, uvb],
      [c, cc, uvc],
      [a, ca, uva],
      [c, cc, uvc],
      [d, cd, uvd]
    ];
    for (const [p, col, uv] of verts) {
      positions.push(p[0], p[1], p[2]);
      normals.push(nx, ny, nz);
      colors.push(col[0], col[1], col[2]);
      uvs.push(uv[0], uv[1]);
    }
  };

  // Rings: [halfExtent, y, rgb]
  const rings = [
    [0.500, -0.50, [0.54, 0.54, 0.57]],
    [0.494, 0.36, [0.80, 0.80, 0.82]],
    [0.480, 0.50, [0.98, 0.98, 1.00]]
  ];

  const corners = (half, y) => [
    [-half, y, half],
    [half, y, half],
    [half, y, -half],
    [-half, y, -half]
  ];

  for (let r = 0; r < rings.length - 1; r++) {
    const [h0, y0, c0] = rings[r];
    const [h1, y1, c1] = rings[r + 1];
    const r0 = corners(h0, y0);
    const r1 = corners(h1, y1);
    const v0 = r === 0 ? 0.0 : 0.78;
    const v1 = r === 0 ? 0.78 : 1.0;
    for (let s = 0; s < 4; s++) {
      const next = (s + 1) % 4;
      pushQuad(r0[s], r0[next], r1[next], r1[s], c0, c0, c1, c1, [0, v0], [1, v0], [1, v1], [0, v1]);
    }
  }

  // Top & bottom manifold caps
  const [, topY, topC] = rings[rings.length - 1];
  const topPts = corners(rings[rings.length - 1][0], topY);
  pushQuad(topPts[0], topPts[1], topPts[2], topPts[3], topC, topC, topC, topC, [0, 0], [1, 0], [1, 1], [0, 1]);

  const [, botY, botC] = rings[0];
  const botPts = corners(rings[0][0], botY);
  pushQuad(botPts[3], botPts[2], botPts[1], botPts[0], botC, botC, botC, botC, [0, 0], [1, 0], [1, 1], [0, 1]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates an in-memory feathered contact-AO radial/rounded-box darkening
 * texture for NormalBlending perimeter skirts (zero DOM/network dependency).
 */
function createContactAoTexture(size = 64) {
  const bytes = new Uint8Array(size * size * 4);
  for (let py = 0; py < size; py++) {
    const v = ((py + 0.5) / size) * 2 - 1;
    for (let px = 0; px < size; px++) {
      const u = ((px + 0.5) / size) * 2 - 1;
      const boxDist = Math.max(Math.abs(u), Math.abs(v));
      const radDist = Math.hypot(u, v) * 0.86;
      const edgeFade = Math.max(0, 1 - Math.max(0, (boxDist - 0.36) / 0.64));
      const radialFade = Math.max(0, 1 - Math.min(1, radDist));
      const ao = Math.pow(edgeFade, 1.55) * (0.44 + 0.56 * radialFade);
      const idx = (py * size + px) * 4;
      bytes[idx] = 8;
      bytes[idx + 1] = 12;
      bytes[idx + 2] = 20;
      bytes[idx + 3] = Math.round(clamp(ao, 0, 1) * 255);
    }
  }
  const tex = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat);
  tex.name = 'foundation-contact-ao';
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function collectEligibleFootprints(world, mission, layout, kind, options) {
  const footprints = [];
  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');

  const buildingMesh = world?.group?.getObjectByName?.('box:building');
  if (buildingMesh?.isInstancedMesh) {
    for (let i = 0; i < buildingMesh.count; i++) {
      buildingMesh.getMatrixAt(i, mat4);
      mat4.decompose(pos, quat, scale);
      if (
        !Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z) ||
        scale.x < 2.5 || scale.y < 1.0 || scale.z < 2.5
      ) {
        continue;
      }
      if (isInsideCarrier(layout, pos.x, pos.z)) continue;
      euler.setFromQuaternion(quat, 'YXZ');
      footprints.push({
        x: pos.x,
        z: pos.z,
        w: scale.x,
        d: scale.z,
        bottomY: pos.y - scale.y * 0.5,
        ry: euler.y,
        source: 'building'
      });
    }
  }

  const sidewalkMesh = world?.group?.getObjectByName?.('box:sidewalk');
  if (sidewalkMesh?.isInstancedMesh) {
    for (let i = 0; i < sidewalkMesh.count; i++) {
      sidewalkMesh.getMatrixAt(i, mat4);
      mat4.decompose(pos, quat, scale);
      if (
        !Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z) ||
        scale.x < 8 || scale.z < 8 || scale.y < 0.25 || scale.x > 34 || scale.z > 30
      ) {
        continue;
      }
      if (isInsideCarrier(layout, pos.x, pos.z)) continue;
      euler.setFromQuaternion(quat, 'YXZ');
      footprints.push({
        x: pos.x,
        z: pos.z,
        w: scale.x,
        d: scale.z,
        bottomY: pos.y - scale.y * 0.5,
        ry: euler.y,
        source: 'pad'
      });
    }
  }

  if (kind === 'canyon') {
    for (const m of layout?.monuments ?? []) {
      if (m.w >= 4 && m.d >= 4) {
        footprints.push({
          x: m.x,
          z: m.z,
          w: m.w,
          d: m.d,
          bottomY: 1.05,
          ry: 0,
          source: 'landmark'
        });
      }
    }
  }

  const heroLandmark = world?.group?.getObjectByName?.('atlas-hero-landmark');
  if (heroLandmark?.userData?.pedestal) {
    const ped = heroLandmark.userData.pedestal;
    if (Number.isFinite(ped.x) && Number.isFinite(ped.z)) {
      footprints.push({
        x: ped.x,
        z: ped.z,
        w: ped.w ?? 6.2,
        d: ped.d ?? 6.2,
        bottomY: ped.y ?? 1.05,
        ry: heroLandmark.rotation?.y ?? 0,
        source: 'landmark'
      });
    }
  }

  for (const lm of options?.landmarks ?? []) {
    if (Number.isFinite(lm?.x) && Number.isFinite(lm?.z)) {
      footprints.push({
        x: lm.x,
        z: lm.z,
        w: lm.w ?? 6.2,
        d: lm.d ?? 6.2,
        bottomY: lm.y ?? 1.05,
        ry: lm.ry ?? 0,
        source: 'landmark'
      });
    }
  }

  return footprints;
}

/**
 * Creates batched architectural foundation plinths and feathered contact-AO
 * perimeter skirts anchoring buildings and landmarks into diorama terrain.
 */
const MAP_KINDS = [
  'harbor', 'canal', 'islands', 'canyon', 'snow',
  'citadel', 'rain', 'wildfire', 'glacier', 'volcano'
];

function resolveMapKind(mission, world) {
  if (mission?.mapKind) return mission.mapKind;
  if (world?.mapKind) return world.mapKind;
  if (world?.group?.userData?.mapKind) return world.group.userData.mapKind;
  if (Number.isInteger(mission?.index) && MAP_KINDS[mission.index]) {
    return MAP_KINDS[mission.index];
  }
  return 'harbor';
}

export function createFoundationPlinths(world = {}, mission = {}, sampler = null, options = {}) {
  const kind = resolveMapKind(mission, world);
  const style = PLINTH_PALETTES[kind] ?? PLINTH_PALETTES.harbor;
  const { sampleY, layout } = resolveHeightSampler(sampler, { ...mission, mapKind: kind }, world?.obstacles);
  const hasWater = !['dry', 'lava'].includes(layout?.terrain);
  const waterLevel = hasWater ? (layout?.waterY ?? -0.75) : -999;

  const footprints = collectEligibleFootprints(world, mission, layout, kind, options);
  const group = new THREE.Group();
  group.name = 'foundation-plinths';

  const plinthGeo = createSteppedPlinthGeometry();
  const pbr = createSurfacePbrMaps(style.pbr, 128, 2);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    vertexColors: true,
    roughness: style.roughness,
    metalness: style.metalness,
    normalMap: pbr.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: pbr.roughnessMap
  });
  plinthMat.name = `foundation-plinth-mat-${kind}`;
  if (hasWater) {
    const uWaterY = { value: waterLevel };
    plinthMat.userData.uWaterLevel = uWaterY;
    plinthMat.customProgramCacheKey = () => `foundation-plinth-tidal-v1-${kind}`;
    plinthMat.onBeforeCompile = (shader) => {
      if (!shader?.vertexShader?.includes('#include <begin_vertex>') ||
          !shader?.fragmentShader?.includes('#include <color_fragment>') ||
          !shader?.fragmentShader?.includes('#include <roughnessmap_fragment>')) {
        return;
      }
      if (!shader.uniforms) shader.uniforms = {};
      shader.uniforms.uWaterLevel = uWaterY;
      shader.vertexShader = 'varying float vPlinthWorldY;\nvarying vec2 vPlinthWorldXZ;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 plinthLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          plinthLocal = instanceMatrix * plinthLocal;
        #endif
        vec4 plinthWorld = modelMatrix * plinthLocal;
        vPlinthWorldY = plinthWorld.y;
        vPlinthWorldXZ = plinthWorld.xz;`
      );
      shader.fragmentShader = 'uniform float uWaterLevel;\nvarying float vPlinthWorldY;\nvarying vec2 vPlinthWorldXZ;\n' + shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float tideNoise = sin(vPlinthWorldXZ.x * 0.55 + vPlinthWorldXZ.y * 0.41) * 0.14;
          float tideRelY = (vPlinthWorldY - uWaterLevel) + tideNoise;
          float tideWet = 1.0 - smoothstep(-0.15, 1.25, tideRelY);
          float algaeBand = smoothstep(-0.20, 0.12, tideRelY) * (1.0 - smoothstep(0.32, 0.95, tideRelY));
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.58, 0.63, 0.64), tideWet * 0.88);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.86, 0.78), algaeBand * 0.35);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          float rTideNoise = sin(vPlinthWorldXZ.x * 0.55 + vPlinthWorldXZ.y * 0.41) * 0.14;
          float rTideWet = 1.0 - smoothstep(-0.15, 1.25, (vPlinthWorldY - uWaterLevel) + rTideNoise);
          roughnessFactor = mix(roughnessFactor, 0.18, rTideWet * 0.92);`
        );
    };
  }

  const aoTexture = createContactAoTexture(64);
  const aoGeo = new THREE.PlaneGeometry(1, 1);
  aoGeo.rotateX(-Math.PI / 2);
  const aoMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    map: aoTexture,
    transparent: true,
    opacity: style.aoOpacity,
    blending: THREE.NormalBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  aoMat.name = `foundation-ao-mat-${kind}`;

  const plinthPlacements = [];
  const aoPlacements = [];

  for (let i = 0; i < footprints.length; i++) {
    const fp = footprints[i];
    const cos = Math.cos(fp.ry);
    const sin = Math.sin(fp.ry);
    const hw = fp.w * 0.5 + 0.45;
    const hd = fp.d * 0.5 + 0.45;
    const centerGroundY = sampleY(fp.x, fp.z);
    let minGroundY = centerGroundY;
    let maxGroundY = centerGroundY;
    for (const [lx, lz] of [
      [-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd],
      [0, -hd], [0, hd], [-hw, 0], [hw, 0]
    ]) {
      const wx = fp.x + lx * cos - lz * sin;
      const wz = fp.z + lx * sin + lz * cos;
      const sy = sampleY(wx, wz);
      if (sy < minGroundY) minGroundY = sy;
      if (sy > maxGroundY) maxGroundY = sy;
    }

    const reveal = fp.source === 'pad' ? 0.10 : 0.18;
    const plinthTop = Math.max(fp.bottomY + reveal, Math.min(maxGroundY + 0.08, fp.bottomY + reveal + 0.08));
    const plinthBottom = Math.min(minGroundY, fp.bottomY) - 1.55;
    const plinthHeight = Math.max(1.75, plinthTop - plinthBottom);
    const plinthCenterY = (plinthTop + plinthBottom) * 0.5;
    const scaleX = (fp.w + 0.72) / 0.96;
    const scaleZ = (fp.d + 0.72) / 0.96;

    plinthPlacements.push({
      x: fp.x,
      y: plinthCenterY,
      z: fp.z,
      ry: fp.ry,
      sx: scaleX,
      sy: plinthHeight,
      sz: scaleZ,
      color: style.colors[i % style.colors.length]
    });

    if (!hasWater || centerGroundY >= waterLevel + 0.05) {
      aoPlacements.push({
        x: fp.x,
        y: Math.max(centerGroundY, fp.bottomY) + 0.045,
        z: fp.z,
        ry: fp.ry,
        sx: fp.w + 3.2,
        sy: 1,
        sz: fp.d + 3.2
      });
    }
  }

  let plinthMesh = null;
  let aoMesh = null;
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  if (plinthPlacements.length > 0) {
    plinthMesh = new THREE.InstancedMesh(plinthGeo, plinthMat, plinthPlacements.length);
    plinthMesh.name = 'foundation-plinths-masonry';
    plinthMesh.castShadow = false;
    plinthMesh.receiveShadow = true;
    for (let i = 0; i < plinthPlacements.length; i++) {
      const p = plinthPlacements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      plinthMesh.setMatrixAt(i, dummy.matrix);
      plinthMesh.setColorAt(i, color.set(p.color));
    }
    plinthMesh.instanceMatrix.needsUpdate = true;
    if (plinthMesh.instanceColor) plinthMesh.instanceColor.needsUpdate = true;
    plinthMesh.computeBoundingSphere();
    group.add(plinthMesh);
  }

  if (aoPlacements.length > 0) {
    aoMesh = new THREE.InstancedMesh(aoGeo, aoMat, aoPlacements.length);
    aoMesh.name = 'foundation-plinths-ao';
    aoMesh.castShadow = false;
    aoMesh.receiveShadow = false;
    aoMesh.renderOrder = 1;
    for (let i = 0; i < aoPlacements.length; i++) {
      const p = aoPlacements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      aoMesh.setMatrixAt(i, dummy.matrix);
    }
    aoMesh.instanceMatrix.needsUpdate = true;
    aoMesh.computeBoundingSphere();
    group.add(aoMesh);
  }

  const stats = {
    plinthCount: plinthPlacements.length,
    aoSkirtCount: aoPlacements.length,
    drawCalls: (plinthMesh ? 1 : 0) + (aoMesh ? 1 : 0)
  };

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    plinthMesh?.dispose();
    aoMesh?.dispose();
    plinthGeo.dispose();
    aoGeo.dispose();
    pbr.normalMap.dispose();
    pbr.roughnessMap.dispose();
    aoTexture.dispose();
    plinthMat.dispose();
    aoMat.dispose();
    group.clear();
    group.removeFromParent();
  }

  group.userData = { stats, dispose };

  return {
    group,
    stats,
    dispose
  };
}
