import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS, WORLD } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import { createWorld } from '../src/world.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { createEnvironmentArt } from '../src/environment-art.js';

const active = ['volcano', 'canyon', 'canal', 'islands', 'harbor', 'snow', 'rain', 'wildfire', 'glacier'];
const missions = MISSIONS.filter(mission => active.includes(mission.mapKind));

function flightContract(world, game) {
  return {
    mission: game.mission,
    base: world.base,
    obstacles: world.obstacles,
    runway: world.runway,
    roads: world.roads,
    radarLand: world.radarLand,
    sites: world.rescueSites,
    rescues: game.rescues,
    mapHazards: game.mapHazards,
    boss: [game.bossName, game.bossSpawned, game.bossDefeated],
    player: game.player
  };
}

function countVisible(group) {
  return group.children.reduce((total, mesh) =>
    total + (mesh.visible ? mesh.geometry.attributes.position.count / 3 : 0), 0);
}

for (const mission of missions) {
  test(mission.name + ' has finite lit artwork and quality changes preserve its flight contract', () => {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const game = new FlightGame({ stage: mission.index });
    game.setObstacles(world.obstacles);
    const initial = structuredClone(flightContract(world, game));
    const polish = createSurfacePolish(world, mission);
    scene.add(polish);
    const art = polish.getObjectByName('Environment art / ' + mission.mapKind);
    assert.ok(art);
    for (const mesh of art.children) {
      const { position, normal, color } = mesh.geometry.attributes;
      assert.ok(position.count > 0 && position.count % 3 === 0);
      assert.equal(normal.count, position.count);
      assert.equal(color.count, position.count);
      assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
      assert.ok(color.array.every(n => Number.isFinite(n) && n >= 0 && n <= 1));
      assert.ok(mesh.material.vertexColors);
      assert.equal(Object.values(mesh.material).some(value => value?.isTexture), false);
      // Tall details in the playable rectangle must sit on structures the
      // flight simulation already knows. Both craft cruise at 18 metres.
      for (let i=0; i<position.count; i++) {
        const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
        if (x<WORLD.minX || x>WORLD.maxX || z<WORLD.minZ || z>WORLD.maxZ || y<game.player.y-1.8) continue;
        assert.ok(world.obstacles.some(o => o.h >= y-.4 && Math.abs(x-o.x) <= o.w/2+.4 && Math.abs(z-o.z) <= o.d/2+.4),
          'unexpected tall detail in open flight space at ' + [x,y,z].join(', '));
      }
    }
    const high = countVisible(art);
    assert.ok(high > 0);
    polish.userData.update(2, {quality:'low', reduceMotion:false});
    const low = countVisible(art);
    assert.ok(low > 0 && low < high);
    polish.userData.update(3, {quality:'high', reduceMotion:true});
    for (const mesh of art.children) {
      assert.equal(mesh.visible, mesh.userData.tier !== 'motion');
    }
    if (mission.mapKind === 'rain') assert.ok(countVisible(art) < high, 'optional spray should be suppressed');
    polish.userData.update(4, {quality:'high', reduceMotion:false});
    assert.equal(countVisible(art), high);
    assert.deepEqual(flightContract(world, game), initial);
    assert.equal(game.obstacles, world.obstacles);
    polish.userData.dispose();
    world.dispose();
  });
}

test('only the assigned environments gain artwork', () => {
  // Citadel adds collision-backed architecture and has its own flight-contract tests.
  const assigned = new Set([...active, 'citadel']);
  const other = MISSIONS.filter(mission => !assigned.has(mission.mapKind));
  other.push({ ...MISSIONS[0], mapKind: 'unassigned' });
  for (const mission of other) {
    const world = createWorld(new THREE.Scene(), mission);
    assert.equal(createEnvironmentArt(world, mission), null);
    const polish = createSurfacePolish(world, mission);
    assert.equal(polish.children.some(mesh => mesh.name.startsWith('Environment art / ')), false);
    polish.userData.dispose();
    world.dispose();
  }
});

test('offline construction and repeated disposal release only owned resources', t => {
  const attempts = [];
  const rejectRequest = url => { attempts.push(String(url)); throw Error('unexpected asset request'); };
  t.mock.method(globalThis, 'fetch', rejectRequest);
  t.mock.method(THREE.DefaultLoadingManager, 'itemStart', rejectRequest);
  for (const mission of missions) {
    const scene = new THREE.Scene();
    const world = createWorld(scene, mission);
    const originalWater = world.group.getObjectByName('Animated open water');
    let releasesOfWorldResources = 0;
    world.group.traverse(mesh => {
      mesh.geometry?.addEventListener('dispose', () => releasesOfWorldResources++);
      mesh.material?.addEventListener('dispose', () => releasesOfWorldResources++);
    });
    const polish = createSurfacePolish(world, mission);
    scene.add(polish);
    const art = polish.getObjectByName('Environment art / ' + mission.mapKind);
    const owned = new Set(art.children.flatMap(mesh => [mesh.material, mesh.geometry]));
    const disposalCounts = new Map();
    for (const resource of owned) {
      resource.addEventListener('dispose', () => disposalCounts.set(resource, (disposalCounts.get(resource) || 0)+1));
    }
    polish.userData.dispose();
    polish.userData.dispose();
    assert.equal(polish.parent, null);
    assert.equal(art.parent, null);
    assert.equal(art.children.length, 0);
    for (const resource of owned) assert.equal(disposalCounts.get(resource), 1);
    assert.equal(releasesOfWorldResources, 0);
    if (originalWater) assert.equal(originalWater.parent, world.group);
    world.dispose();
  }
  assert.deepEqual(attempts, []);
});

test('Canvas compatibility keeps the GP01 surfaces and never creates a vertex-color batch', () => {
  for (const mission of missions) {
    const world = createWorld(new THREE.Scene(), mission);
    const waterUniforms = world.group.getObjectByName('Animated open water')?.material.uniforms;
    const initialDeepColor = waterUniforms?.uDeep.value.getHex();
    const polish = createSurfacePolish(world, mission, { compatibility: true });
    assert.equal(polish.children.length, 2);
    assert.equal(polish.children.every(mesh => mesh.isInstancedMesh), true);
    assert.equal(polish.getObjectByName('Environment art / ' + mission.mapKind), undefined);
    assert.equal(waterUniforms?.uDeep.value.getHex(), initialDeepColor);
    polish.userData.update(1, {quality:'low',reduceMotion:true});
    assert.ok(polish.children[0].count > 0);
    assert.equal(polish.children[1].visible, false);
    polish.userData.dispose();
    world.dispose();
  }
});

test('surface finishes bind to the game slab and keep the original shader if hooks are unavailable', () => {
  for (const mission of missions) {
    const world = createWorld(new THREE.Scene(), mission);
    const untouched = world.group.getObjectByName('box:window')?.material;
    const originalWindowHook = untouched?.onBeforeCompile;
    const polish = createSurfacePolish(world, mission);
    const ground = world.group.getObjectByName('box:ground').material;
    const standard = THREE.ShaderLib.standard;
    const supported = { vertexShader: standard.vertexShader, fragmentShader: standard.fragmentShader };
    ground.onBeforeCompile(supported);
    // Only these four missions install ground, road and roof shader finishes.
    const stockSlab = !['canyon','volcano','harbor','rain','snow','wildfire'].includes(mission.mapKind);
    assert.equal(supported.vertexShader === standard.vertexShader, stockSlab);
    assert.equal(supported.fragmentShader === standard.fragmentShader, stockSlab);
    for (const missing of ['<begin_vertex>', '<color_fragment>', '<roughnessmap_fragment>']) {
      const original = {
        vertexShader: standard.vertexShader.replace(missing, '<different_hook>'),
        fragmentShader: standard.fragmentShader.replace(missing, '<different_hook>')
      };
      const shader = {...original};
      ground.onBeforeCompile(shader);
      assert.deepEqual(shader, original);
    }
    assert.equal(untouched?.onBeforeCompile, originalWindowHook);
    polish.userData.dispose();
    world.dispose();
  }
});
