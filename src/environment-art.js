import * as THREE from 'three';
import { buildDistrictLandmarks } from './district-landmarks.js';
import { buildTerrainLandmarks } from './terrain-landmarks.js';
import { applyEnvironmentSurfaces } from './environment-surfaces.js';
import { buildWaterfrontArt } from './nc03-waterfront.js';
import { buildHighlandsArt } from './nc03-highlands.js';
import { buildStormbreak } from './nc18-stormbreak.js';

import { buildEmberBasin } from './ember-basin.js';
import { finishSandstone, loadBasinRock, softenSandstoneNormals } from './sandstone.js';

import { buildNeonCrossing } from './nc17-neon-crossing.js';
import { buildAfterlightPower } from './nc17-afterlight-power.js';
import { buildDawnCitadel } from './nc26-dawn-citadel.js';

const builders = {
  citadel: buildDawnCitadel,
  canyon: buildEmberBasin,
  canal: buildNeonCrossing,
  islands: buildAfterlightPower,
  volcano: buildStormbreak,
  harbor: buildWaterfrontArt,
  rain: buildWaterfrontArt,
  snow: buildHighlandsArt,
  glacier: buildHighlandsArt,
  wildfire: buildHighlandsArt
};
const corners = [
  [-.5, -.5, -.5], [.5, -.5, -.5], [.5, .5, -.5], [-.5, .5, -.5],
  [-.5, -.5, .5], [.5, -.5, .5], [.5, .5, .5], [-.5, .5, .5]
];
const faces = [
  [3, 2, 1, 0], [4, 5, 6, 7], [4, 7, 3, 0],
  [1, 2, 6, 5], [7, 6, 2, 3], [0, 1, 5, 4]
];

function materialFor(style) {
  const common = { vertexColors: true, side: THREE.DoubleSide };
  if (style === 'glow') return new THREE.MeshBasicMaterial(common);
  if (style === 'mist') {
    return new THREE.MeshBasicMaterial({
      ...common, transparent: true, opacity: .20, depthWrite: false, forceSinglePass: true
    });
  }
  if (style === 'sandstone') {
    const stone = new THREE.MeshStandardMaterial({ ...common, roughness: .96, metalness: 0 });
    finishSandstone(stone);
    return stone;
  }
  const wet = style === 'wet';
  return new THREE.MeshStandardMaterial({
    ...common, roughness: wet ? .24 : .85, metalness: wet ? .28 : .04
  });
}

// Bake authored geometry once per mission. Each material/tier pair costs one mesh,
// independent of how many windows, beams or rock facets the artists place.
export function createEnvironmentArt(world, mission) {
  const build = builders[mission.mapKind];
  if (!build) return null;

  const batches = new Map();
  const colors = new Map();
  const start = new THREE.Vector3(), delta = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const transform = new THREE.Object3D(), point = new THREE.Vector3();
  function tri(color, a, b, c, style = 'solid', tier = 'all') {
    const key = style + '/' + tier;
    if (!batches.has(key)) batches.set(key, { style, tier, positions: [], colors: [] });
    if (!colors.has(color)) colors.set(color, new THREE.Color(color));
    const batch = batches.get(key), rgb = colors.get(color);
    batch.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) batch.colors.push(rgb.r, rgb.g, rgb.b);
  }
  function quad(color, a, b, c, d, style, tier) {
    tri(color, a, b, c, style, tier);
    tri(color, a, c, d, style, tier);
  }
  function transformedBox(color, style, tier) {
    transform.updateMatrix();
    const p = corners.map(corner => point.fromArray(corner).applyMatrix4(transform.matrix).toArray());
    for (const [a, b, c, d] of faces) quad(color, p[a], p[b], p[c], p[d], style, tier);
  }
  function box(color, x, y, z, w, h, d, style, tier, yaw = 0) {
    transform.position.set(x, y, z);
    transform.rotation.set(0, yaw, 0);
    transform.scale.set(w, h, d);
    transformedBox(color, style, tier);
  }
  function beam(color, a, b, width, style, tier, depth = width) {
    start.fromArray(a);
    delta.fromArray(b).sub(start);
    const length = delta.length();
    if (!length) return;
    transform.position.copy(start).addScaledVector(delta, .5);
    transform.quaternion.setFromUnitVectors(up, delta.divideScalar(length));
    transform.scale.set(width, length, depth);
    transformedBox(color, style, tier);
  }
  const art = { tri, quad, box, beam };
  const releaseBuild = build(art, world, mission);
  buildDistrictLandmarks(art, world, mission);
  buildTerrainLandmarks(art, world, mission);
  applyEnvironmentSurfaces(world, mission.mapKind);

  const group = new THREE.Group();
  group.name = 'Environment art / ' + mission.mapKind;
  const materials = new Map();
  for (const { style, tier, positions, colors } of batches.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    if (style === 'sandstone') softenSandstoneNormals(geometry);
    geometry.computeBoundingSphere();
    if (!materials.has(style)) materials.set(style, materialFor(style));
    const mesh = new THREE.Mesh(geometry, materials.get(style));
    mesh.name = style + '/' + tier;
    mesh.userData.tier = tier;
    mesh.castShadow = style === 'solid' && tier === 'all';
    mesh.receiveShadow = style === 'solid' || style === 'wet';
    group.add(mesh);
  }
  const releaseRock = mission.mapKind === 'canyon' ? loadBasinRock(THREE, world, materials.get('sandstone')) : null;
  const rainMotion = mission.mapKind === 'rain'
    ? world.group.getObjectByName('Animated open water')?.material.uniforms.uRainMotion : null;
  let lastLow, lastReduced;
  group.userData.update = ({ quality, reduceMotion }) => {
    const low = quality === 'low', reduced = !!reduceMotion;
    if (low === lastLow && reduced === lastReduced) return;
    lastLow = low;
    lastReduced = reduced;
    if (rainMotion) rainMotion.value = reduced ? 0 : 1;
    for (const mesh of group.children) {
      const tier = mesh.userData.tier;
      mesh.visible = tier === 'all' || (!low && (tier !== 'motion' || !reduced));
    }
  };
  group.userData.dispose = () => {
    releaseBuild?.();
    releaseRock?.();
    for (const mesh of group.children) mesh.geometry.dispose();
    for (const material of materials.values()) material.dispose();
    materials.clear();
    group.clear();
    group.removeFromParent();
  };
  return group;
}
