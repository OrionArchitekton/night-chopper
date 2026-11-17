import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS, WORLD } from '../src/config.js';
import { getMapLayout } from '../src/map-layouts.js';
import { createWorld } from '../src/world.js';
import { createRescuePlatform } from '../src/dynamic-models.js';
import { samplePlatform } from '../src/mission-dynamics.js';

const EPS = 1e-4;
const contains = (r, p) => Math.abs(p.x - r.x) <= r.w / 2 + EPS && Math.abs(p.z - r.z) <= r.d / 2 + EPS;
const rectangle = (x, z, w, d) => ({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });
function routeSamples(platform) {
  const distances = [], path = platform.path;
  let length = 0;
  for (let i = 0; i < (platform.loop ? path.length : path.length - 1); i++) {
    distances.push(length);
    length += Math.hypot(path[(i + 1) % path.length].x - path[i].x, path[(i + 1) % path.length].z - path[i].z);
  }
  const period = length * (platform.loop ? 1 : 2) / platform.speed;
  const steps = Math.ceil(length * (platform.loop ? 1 : 2) * 2);
  const times = Array.from({ length: steps + 1 }, (_, i) => period * i / steps);
  for (const distance of [...distances, length]) {
    const time = distance / platform.speed;
    times.push(time, Math.max(0, time - 1e-6), Math.min(period, time + 1e-6));
    if (!platform.loop) times.push(period - time);
  }
  return times.map(time => ({ ...samplePlatform(platform, time), time }));
}

// Partition on every land edge: testing each cell verifies the whole rectangle
// or circle against the land union, including gaps that corner-only checks miss.
function assertSupported(bounds, land, label, circle = null) {
  const cuts = (min, max, key, size) => [...new Set([min, max, ...land.flatMap(r => [r[key] - r[size] / 2, r[key] + r[size] / 2]).filter(v => v > min && v < max)])].sort((a, b) => a - b);
  const xs = cuts(bounds.minX, bounds.maxX, 'x', 'w'), zs = cuts(bounds.minZ, bounds.maxZ, 'z', 'd');
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    const point = { x: (xs[i - 1] + xs[i]) / 2, z: (zs[j - 1] + zs[j]) / 2 };
    if (circle) {
      const nearX = Math.max(xs[i - 1], Math.min(xs[i], circle.x));
      const nearZ = Math.max(zs[j - 1], Math.min(zs[j], circle.z));
      if (Math.hypot(nearX - circle.x, nearZ - circle.z) >= circle.r - EPS) continue;
    }
    assert.ok(land.some(r => contains(r, point)), `${label}: unsupported area near (${point.x.toFixed(2)}, ${point.z.toFixed(2)})`);
  }
}
function bodyVertices(model) {
  model.updateMatrixWorld(true);
  const vertices = [], matrix = new THREE.Matrix4(), instance = new THREE.Matrix4();
  const wake = model.userData.wake;
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (let parent = mesh; parent; parent = parent.parent) if (parent === wake) return;
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(i, instance); matrix.multiplyMatrices(mesh.matrixWorld, instance); }
      else matrix.copy(mesh.matrixWorld);
      for (let j = 0; j < position.count; j++) vertices.push(new THREE.Vector3().fromBufferAttribute(position, j).applyMatrix4(matrix));
    }
  });
  return vertices;
}
function orientedBounds(vertices, heading) {
  const rotation = new THREE.Matrix4().makeRotationY(-heading), bounds = new THREE.Box3();
  for (const point of vertices) bounds.expandByPoint(point.clone().applyMatrix4(rotation));
  return bounds;
}
function translatedBounds(bounds, point) {
  return { minX: bounds.min.x + point.x, maxX: bounds.max.x + point.x, minZ: bounds.min.z + point.z, maxZ: bounds.max.z + point.z };
}

test('ten maps have distinct physical layouts, including rain, fire, glacier and caldera', () => {
  assert.equal(MISSIONS.length, 10);
  assert.deepEqual(MISSIONS.map(m => m.mapKind), ['harbor', 'canal', 'islands', 'canyon', 'snow', 'citadel', 'rain', 'wildfire', 'glacier', 'volcano']);
  const signatures = new Set();
  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission);
    try {
      assert.equal(world.mapKind, mission.mapKind);
      assert.equal(world.rescueSites.length, mission.sites.length);
      signatures.add(JSON.stringify({ land: world.radarLand, roads: world.roads.segments, runway: world.runway }));
    } finally { world.dispose(); }
  }
  assert.equal(signatures.size, 10, 'a new map must not silently fall back to an existing terrain layout');
  const snow = getMapLayout('snow', MISSIONS[4].base);
  assert.equal(snow.rail.axis, 'z');
  assert.equal(getMapLayout('glacier', MISSIONS[8].base).rail.axis, 'x');
});

test('complete moving vehicle footprints stay supported through route corners and fixed-heading reversals', () => {
  for (const mission of MISSIONS) {
    const layout = getMapLayout(mission.mapKind, mission.base);
    assert.equal(mission.sites.filter(s => s.platform).length, 1);
    for (const site of mission.sites.filter(s => s.platform)) {
      const platform = site.platform, model = createRescuePlatform(platform.type, mission.mapKind), vertices = bodyVertices(model), cache = new Map();
      const [a, b] = platform.path, fixedHeading = Math.atan2(b.x - a.x, -(b.z - a.z));
      let sawReverse = false;
      try {
        for (const p of routeSamples(platform)) {
          assert.ok(p.x > WORLD.minX + 10 && p.x < WORLD.maxX - 10 && p.z > WORLD.minZ + 10 && p.z < WORLD.maxZ - 10, `${mission.name}: pickup must stay clear of boundary steering`);
          const fixed = platform.type === 'train' || (platform.type === 'convoy' && !platform.loop);
          const heading = fixed ? fixedHeading : p.angle, key = heading.toFixed(8);
          if (!cache.has(key)) cache.set(key, orientedBounds(vertices, heading));
          const body = cache.get(key), bounds = translatedBounds(body, p);
          assert.ok(bounds.minX >= WORLD.minX - EPS && bounds.maxX <= WORLD.maxX + EPS && bounds.minZ >= WORLD.minZ - EPS && bounds.maxZ <= WORLD.maxZ + EPS, `${mission.name}: full vehicle must stay in the world`);
          if (p.vx * Math.sin(fixedHeading) - p.vz * Math.cos(fixedHeading) < -.1) sawReverse = true;
          if (platform.type === 'boat') {
            assert.ok(!layout.land.some(r => bounds.maxX > r.x - r.w / 2 + EPS && bounds.minX < r.x + r.w / 2 - EPS && bounds.maxZ > r.z - r.d / 2 + EPS && bounds.minZ < r.z + r.d / 2 - EPS), `${mission.name}: boat body must clear land; decorative wake is excluded`);
          } else if (platform.type === 'train') {
            const rail = layout.rail, vertical = rail.axis === 'z';
            assert.ok(Math.abs((vertical ? p.x - rail.x : p.z - rail.z)) < EPS, `${mission.name}: train must follow its actual rail axis`);
            const min = vertical ? bounds.minZ : bounds.minX, max = vertical ? bounds.maxZ : bounds.maxX, center = vertical ? rail.z : rail.x;
            assert.ok(min >= center - rail.length / 2 - EPS && max <= center + rail.length / 2 + EPS, `${mission.name}: all carriages need track beyond both turnaround anchors`);
            // The original bridge permits carriage-body overhang. An explicitly
            // wider bed, such as Frostline's, supports the entire lateral body.
            if (rail.width) {
              const lateralMin = vertical ? bounds.minX : bounds.minZ, lateralMax = vertical ? bounds.maxX : bounds.maxZ, lateralCenter = vertical ? rail.x : rail.z;
              assert.ok(lateralMin >= lateralCenter - rail.width / 2 - EPS && lateralMax <= lateralCenter + rail.width / 2 + EPS);
            }
            assert.ok(Math.abs(site.y + body.min.y - rail.y) < .3, 'train wheels must meet track height');
            assert.ok(site.y + body.max.y < 16.2);
          } else {
            assertSupported(bounds, layout.land, `${mission.name} full convoy`);
            const axis = Math.abs(Math.sin(fixedHeading)) > .5 ? 'x' : 'z';
            assert.ok(layout.roads.some(r => r.axis === axis && Math.abs(axis === 'x' ? p.z - r.z : p.x - r.x) <= r.width / 2 + EPS && (axis === 'x' ? bounds.minX >= r.x - r.length / 2 - EPS && bounds.maxX <= r.x + r.length / 2 + EPS : bounds.minZ >= r.z - r.length / 2 - EPS && bounds.maxZ <= r.z + r.length / 2 + EPS)), `${mission.name}: the full convoy length must follow a road`);
          }
        }
        if (!platform.loop) assert.ok(sawReverse, `${mission.name}: reverse travel must be included`);
      } finally { model.userData.dispose(); }
    }
  }
});

test('static rescue roofs and the full home-pad circle are supported by the land union', () => {
  for (const mission of MISSIONS) {
    const layout = getMapLayout(mission.mapKind, mission.base), world = createWorld(new THREE.Scene(), mission);
    try {
      assertSupported(rectangle(mission.base.x, mission.base.z, 16, 16), layout.land, `${mission.name} home pad`, { ...mission.base, r: 8 });
      for (const site of mission.sites.filter(s => !s.platform)) {
        assertSupported(rectangle(site.x, site.z, 13, 13), layout.land, `${mission.name} rescue roof`);
        assert.ok(world.obstacles.some(o => Math.abs(o.x - site.x) < EPS && Math.abs(o.z - site.z) < EPS && o.w >= 13 && o.d >= 13 && Math.abs(o.h - site.y) < .2), `${mission.name}: a static pickup needs a real roof at its declared height`);
      }
    } finally { world.dispose(); }
  }
});

test('every static and moving pickup circle plus the home approach clears tall colliders', () => {
  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission);
    try {
      const points = [{ ...mission.base, clearance: 10.4 }, ...mission.sites.flatMap(site => (site.platform ? routeSamples(site.platform) : [site]).map(p => ({ ...p, clearance: 12.4 })))];
      for (const p of points) for (const obstacle of world.obstacles.filter(o => o.h > 16.2)) {
        const separation = Math.hypot(Math.max(0, Math.abs(p.x - obstacle.x) - obstacle.w / 2), Math.max(0, Math.abs(p.z - obstacle.z) - obstacle.d / 2));
        assert.ok(separation + EPS >= p.clearance, `${mission.name}: pickup (${p.x.toFixed(1)},${p.z.toFixed(1)}) is only ${separation.toFixed(2)} m from tall scenery`);
      }
    } finally { world.dispose(); }
  }
});

test('repeated ten-map changes release mesh buffers, geometry, materials and textures exactly once', () => {
  const scene = new THREE.Scene(), unrelated = new THREE.Object3D(); scene.add(unrelated);
  for (let pass = 0; pass < 2; pass++) for (const mission of MISSIONS) {
    const world = createWorld(scene, mission), resources = new Set(), disposed = new Map();
    world.group.traverse(o => {
      if (o.isInstancedMesh) resources.add(o);
      if (o.geometry) resources.add(o.geometry);
      for (const material of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
        resources.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
      }
    });
    assert.ok([...resources].some(r => r.isInstancedMesh), 'the lifecycle check must cover actual instanced GPU buffers');
    for (const resource of resources) resource.addEventListener('dispose', () => disposed.set(resource, (disposed.get(resource) || 0) + 1));
    world.update(1 / 60, 40 + pass * 100); world.dispose(); world.dispose(); world.update(1 / 60, 80);
    assert.equal(scene.children.length, 1, 'disposing a map removes only its own scene objects');
    assert.equal(scene.children[0], unrelated);
    assert.equal(world.group.parent, null);
    assert.equal(disposed.size, resources.size, `${mission.name}: every attached resource must be released`);
    for (const count of disposed.values()) assert.equal(count, 1, 'repeated dispose must be idempotent');
  }
});

test('deck signal follows the wheels in both directions on each working route', () => {
  for (const [stage,outbound,returning] of [[4,'NORTH','SOUTH'],[7,'NORTH','SOUTH'],[8,'EAST','WEST']]) {
    const mission = MISSIONS[stage];
    const {platform} = mission.sites.find(site => site.platform);
    const [a,b] = platform.path;
    const train = createRescuePlatform(platform.type, mission.mapKind);
    const heading = Math.atan2(b.x-a.x, a.z-b.z);
    train.userData.trackAngle = heading;
    train.rotation.y = -heading;
    const endTime = Math.hypot(b.x-a.x,b.z-a.z)/platform.speed;
    try {
      const board = train.children.find(child => child.isGroup);
      for (const reducedMotion of [false,true]) {
        for (const [t,text,angle] of [[endTime-.01,outbound,0],[endTime+.01,returning,Math.PI]]) {
          train.userData.update(samplePlatform(platform,t),t,reducedMotion);
          assert.equal(train.userData.travelDirection,text);
          assert.equal(board.rotation.y,angle);
          assert.equal(train.rotation.y,-heading);
        }
      }
    } finally { train.userData.dispose(); }
  }
});
