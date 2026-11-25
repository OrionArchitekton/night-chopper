import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { MISSION_REGISTRY } from '../src/missions/registry.js';
import { getMapLayout } from '../src/map-layouts.js';
import { createEnvironmentArt } from '../src/environment-art.js';
import { createSurfacePolish } from '../src/surface-polish.js';
import { FlightGame } from '../src/game.js';
import * as worldMod from '../src/world.js';
import * as bossSigMod from '../src/boss-signatures.js';
import { createBossEncounter, updateBossEncounter, laneContains } from '../src/nc27-boss-encounters.js';
import { advanceBlackoutRing, interruptBlackoutRing } from '../src/blackout-ring.js';
import { cablePose } from '../src/frostline-cable.js';
import { createFrostlineCable } from '../src/frostline-cable-visual.js';
import * as tenderMod from '../src/wildfire-tender-crossing.js';

const { createWorld } = worldMod;

test('Slice 1: Stage 7 flood seabed clears ocean troughs >= 0.55m, water supports dynamic flood crest & linear HDR mode, and all 5 maritime stages spawn 1:1 Forward Extraction Vessels clear of land', () => {
  // 1. GFX-001: Stage 7 Rainfall Basin seabed clearance & open-water mesh density
  const rainMission = MISSIONS[6];
  const rainWorld = createWorld(new THREE.Scene(), rainMission);
  try {
    const water = rainWorld.group.getObjectByName('Animated open water');
    assert.ok(water?.isMesh, 'Rainfall Basin must expose Animated open water');
    const posCount = water.geometry.attributes.position.count;
    assert.ok(posCount >= 141 * 141, `expected >= 140x140 subdivided water plane, got ${posCount} verts`);
    assert.match(water.material.vertexShader, /uShoreTex/, 'water vertex shader should damp shallow shoreline troughs');

    const floodInst = rainWorld.group.getObjectByName('box:flood');
    assert.ok(floodInst?.isInstancedMesh, 'Rainfall Basin must build box:flood seabed');
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    floodInst.getMatrixAt(0, m4);
    m4.decompose(pos, quat, scale);
    const floodTopY = pos.y + scale.y * 0.5;
    const maxWaveTroughY = -0.75 - 0.49; // -1.24m
    assert.ok(
      maxWaveTroughY - floodTopY >= 0.55,
      `GFX-001: expected >= 0.55m clearance below max wave trough (-1.24m), got floodTopY=${floodTopY.toFixed(3)}`
    );

    // 2. GFX-006: Forward tone-mapping toggle for EffectComposer HDR pipeline
    assert.equal(typeof rainWorld.setComposerHdrMode, 'function', 'world must expose setComposerHdrMode');
    rainWorld.setComposerHdrMode(true);
    assert.equal(water.material.toneMapped, false);
    assert.equal(water.material.uniforms.uComposerLinear?.value, 1);
    rainWorld.setComposerHdrMode(false);
    assert.equal(water.material.toneMapped, true);
    assert.equal(water.material.uniforms.uComposerLinear?.value, 0);

    // 3. GAME-07: Dynamic Stage 7 flood crest raises 3D water plane to submerge 8-9m roofs and drains cleanly
    assert.equal(typeof rainWorld.setFloodCrest, 'function', 'world must expose setFloodCrest');
    assert.ok(Math.abs(water.position.y - (-0.75)) < 1e-4);
    rainWorld.setFloodCrest(9.5, 1.5);
    assert.ok(
      Math.abs(water.position.y - 9.5) <= 0.2,
      `GAME-07: expected water.position.y within +-0.2m of 9.5m crest, got ${water.position.y}`
    );
    rainWorld.setFloodCrest(1.5, 1.5);
    assert.ok(Math.abs(water.position.y - (-0.75)) < 1e-4, 'draining floodgate restores baseline -0.75m water');
  } finally {
    rainWorld.dispose();
  }

  // 4. GAME-13 & GFX-010: Forward Extraction Vessels on Stages 1, 2, 3, 5, 7 (indices 0, 1, 2, 4, 6)
  assert.equal(typeof worldMod.createForwardExtractionVessel, 'function', 'world.js must export createForwardExtractionVessel');
  const expectedVesselStages = new Set([0, 1, 2, 4, 6]);
  const heliLengthMeters = 7.95;

  for (let stage = 0; stage < MISSIONS.length; stage++) {
    const mission = MISSIONS[stage];
    const regVessel = MISSION_REGISTRY[stage].extractionZones.forwardVessel;
    const layout = getMapLayout(mission.mapKind, mission.base);
    const w = createWorld(new THREE.Scene(), mission);
    try {
      if (!expectedVesselStages.has(stage)) {
        assert.equal(regVessel, null);
        assert.equal(w.forwardVessel, null, `Stage ${stage + 1} (${mission.name}) has no forward vessel`);
        continue;
      }

      assert.ok(regVessel, `Registry defines forwardVessel for Stage ${stage + 1}`);
      assert.ok(w.forwardVessel?.group?.isGroup, `Stage ${stage + 1} (${mission.name}) must build 3D forwardVessel group`);
      const vg = w.forwardVessel.group;
      assert.equal(vg.position.x, regVessel.x);
      assert.equal(vg.position.z, regVessel.z);
      assert.ok(vg.getObjectByName('forward-vessel-helipad'), 'vessel exposes illuminated [H] helipad');
      assert.ok(vg.getObjectByName('forward-vessel-searchlight'), 'vessel exposes animated searchlight');

      // GFX-010: 1:1 metric proportions (ship length >= 2.4x helicopter length)
      vg.updateMatrixWorld(true);
      const localBox = new THREE.Box3();
      vg.traverse(node => {
        if (!node.isMesh || node.name === 'forward-vessel-beam-cone') return;
        node.geometry.computeBoundingBox();
        const b = node.geometry.boundingBox.clone();
        const rel = node.matrixWorld.clone().premultiply(vg.matrixWorld.clone().invert());
        b.applyMatrix4(rel);
        localBox.union(b);
      });
      const localSize = localBox.getSize(new THREE.Vector3());
      const shipLength = Math.max(localSize.x, localSize.z);
      const shipBeam = Math.min(localSize.x, localSize.z);
      assert.ok(
        shipLength >= heliLengthMeters * 2.4,
        `Stage ${stage + 1} vessel length ${shipLength.toFixed(2)}m must be >= ${(heliLengthMeters * 2.4).toFixed(2)}m`
      );
      assert.ok(shipBeam >= 6.4, `Stage ${stage + 1} vessel beam ${shipBeam.toFixed(2)}m must be >= 6.4m`);

      // World-space hull footprint must sit in open water/channel without overlapping any land slab
      const worldBox = new THREE.Box3();
      vg.traverse(node => {
        if (!node.isMesh || node.name === 'forward-vessel-beam-cone') return;
        node.geometry.computeBoundingBox();
        const b = node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld);
        worldBox.union(b);
      });
      for (const slab of layout.land) {
        const overlapX = worldBox.max.x > slab.x - slab.w * 0.5 + 0.05 && worldBox.min.x < slab.x + slab.w * 0.5 - 0.05;
        const overlapZ = worldBox.max.z > slab.z - slab.d * 0.5 + 0.05 && worldBox.min.z < slab.z + slab.d * 0.5 - 0.05;
        assert.equal(
          overlapX && overlapZ,
          false,
          `Stage ${stage + 1} forwardVessel overlaps land slab (${slab.x}, ${slab.z}, ${slab.w}x${slab.d})`
        );
      }

      // Verify animation update runs cleanly
      const rotBefore = vg.getObjectByName('forward-vessel-searchlight').rotation.y;
      w.update(1 / 60, 2.5);
      const rotAfter = vg.getObjectByName('forward-vessel-searchlight').rotation.y;
      assert.notEqual(rotAfter, rotBefore, 'forwardVessel searchlight sweeps during world.update');
    } finally {
      w.dispose();
    }
  }
});

function countLandmarkRegion(art, { minX, maxX, minY = -Infinity, maxY = Infinity, minZ, maxZ }) {
  let triangles = 0;
  let lowestY = Infinity;
  let highestY = -Infinity;
  for (const mesh of art.children) {
    if (!mesh.visible) continue;
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 3) {
      const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
      const cy = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
      if (cx < minX || cx > maxX || cy < minY || cy > maxY || cz < minZ || cz > maxZ) continue;
      triangles += 1;
      lowestY = Math.min(lowestY, pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
      highestY = Math.max(highestY, pos.getY(i), pos.getY(i + 1), pos.getY(i + 2));
    }
  }
  return { triangles, lowestY, highestY };
}

test('Slice 2: WebGL suppresses double-layered procedural window stickers, replaces placeholder landmark boxes/cans with chamfered/curved silhouettes, and upgrades ember/lava to emissive PBR', () => {
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  const countProceduralStickerPanes = world => {
    let count = 0;
    for (const key of ['box:window', 'box:warm']) {
      const inst = world.group.getObjectByName(key);
      if (!inst?.isInstancedMesh) continue;
      for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m4);
        m4.decompose(pos, quat, scale);
        const isNorthSouthPane = Math.abs(scale.x - 0.75) < 1e-3 && Math.abs(scale.y - 0.8) < 1e-3 && Math.abs(scale.z - 0.04) < 1e-3;
        const isEastWestPane = Math.abs(scale.x - 0.04) < 1e-3 && Math.abs(scale.y - 0.75) < 1e-3 && Math.abs(scale.z - 0.85) < 1e-3;
        if (isNorthSouthPane || isEastWestPane) count += 1;
      }
    }
    return count;
  };

  // 1. GFX-012: Zero procedural building window stickers in WebGL (texturedFacades: true), preserved in compatibility mode (false)
  for (const stage of [0, 5, 9]) {
    const mission = MISSIONS[stage];
    const webglWorld = createWorld(new THREE.Scene(), mission, { texturedFacades: true });
    const compatWorld = createWorld(new THREE.Scene(), mission, { texturedFacades: false });
    try {
      assert.equal(
        countProceduralStickerPanes(webglWorld),
        0,
        `GFX-012: ${mission.name} WebGL mode must emit 0 procedural window sticker boxes over textured/custom facades`
      );
      assert.ok(
        countProceduralStickerPanes(compatWorld) > 20,
        `GFX-012: ${mission.name} compatibility mode preserves procedural window panes`
      );
    } finally {
      webglWorld.dispose();
      compatWorld.dispose();
    }
  }

  // 2. GFX-005: Stage 6 Dawn Citadel corner towers use stepped chamfered ashlar masonry instead of r>=4m cylinder cans
  {
    const citadelMission = MISSIONS[5];
    const citadelWorld = createWorld(new THREE.Scene(), citadelMission);
    try {
      const cylStone = citadelWorld.group.getObjectByName('cylinder:stone');
      let wideCans = 0;
      if (cylStone?.isInstancedMesh) {
        for (let i = 0; i < cylStone.count; i++) {
          cylStone.getMatrixAt(i, m4);
          m4.decompose(pos, quat, scale);
          if (scale.x >= 3.5 || scale.z >= 3.5) wideCans += 1;
        }
      }
      assert.equal(wideCans, 0, 'GFX-005: Dawn Citadel corner bastions must not use r>=3.5m untextured cylinders');

      for (const [tx, tz] of [[-69, -54], [69, -54], [69, 47], [-62, 39]]) {
        assert.ok(
          citadelWorld.obstacles.some(o => o.x === tx && o.z === tz && o.w === 10 && o.d === 10 && o.h === 12.6),
          `Dawn Citadel corner bastion collider preserved at (${tx}, ${tz})`
        );
      }
    } finally {
      citadelWorld.dispose();
    }
  }

  // 3. GFX-005: Stage 5 grounded radar plinth & parabolic dish, Stage 8 cylindrical retardant silos, Stage 10 hyperboloid cooling towers
  {
    const snowWorld = createWorld(new THREE.Scene(), MISSIONS[4]);
    const snowArt = createEnvironmentArt(snowWorld, MISSIONS[4]);
    try {
      const baseRegion = countLandmarkRegion(snowArt, { minX: 12, maxX: 36, minZ: -112, maxZ: -94 });
      assert.ok(baseRegion.lowestY <= -4.5, `Stage 5 radar array must anchor below y=-4.5m ridge slope, got ${baseRegion.lowestY}`);
      const dishRegion = countLandmarkRegion(snowArt, { minX: 19, maxX: 29, minY: 18, maxY: 26, minZ: -106, maxZ: -96 });
      assert.ok(dishRegion.triangles >= 48, `Stage 5 parabolic radar dish + collar needs >= 48 triangles, got ${dishRegion.triangles}`);
    } finally {
      snowArt.userData.dispose();
      snowWorld.dispose();
    }
  }

  {
    const fireWorld = createWorld(new THREE.Scene(), MISSIONS[7]);
    const fireArt = createEnvironmentArt(fireWorld, MISSIONS[7]);
    try {
      const siloRegion = countLandmarkRegion(fireArt, { minX: -48, maxX: -33, minY: 0.5, maxY: 14.5, minZ: -108, maxZ: -98 });
      assert.ok(siloRegion.triangles >= 96, `GFX-005: Stage 8 cylindrical retardant silos need >= 96 triangles, got ${siloRegion.triangles}`);

      // 4. GFX-029: Ember mounds use lit emissive MeshStandardMaterial, not flat MeshBasicMaterial
      const emberMesh = fireWorld.group.getObjectByName('cone:ember');
      const emberCoreMesh = fireWorld.group.getObjectByName('cone:emberCore');
      assert.ok(emberMesh?.material?.isMeshStandardMaterial, 'GFX-029: wildfire ember uses MeshStandardMaterial');
      assert.ok(emberMesh.material.emissiveIntensity > 0.8, 'GFX-029: wildfire ember emits warm glow');
      assert.ok(emberCoreMesh?.material?.isMeshStandardMaterial, 'GFX-029: wildfire emberCore uses MeshStandardMaterial');
    } finally {
      fireArt.userData.dispose();
      fireWorld.dispose();
    }
  }

  {
    const volcWorld = createWorld(new THREE.Scene(), MISSIONS[9]);
    const volcArt = createEnvironmentArt(volcWorld, MISSIONS[9]);
    try {
      const stackRegion = countLandmarkRegion(volcArt, { minX: -36, maxX: -8, minY: 10, maxY: 24, minZ: -110, maxZ: -101 });
      assert.ok(stackRegion.triangles >= 180, `GFX-005: Stage 10 hyperboloid cooling towers need >= 180 triangles, got ${stackRegion.triangles}`);

      const lavaMesh = volcWorld.group.getObjectByName('cylinder:lava');
      const lavaCoreMesh = volcWorld.group.getObjectByName('cylinder:lavaCore');
      assert.ok(lavaMesh?.material?.isMeshStandardMaterial, 'GFX-029: caldera lava uses MeshStandardMaterial');
      assert.ok(lavaCoreMesh?.material?.isMeshStandardMaterial, 'GFX-029: caldera lavaCore uses MeshStandardMaterial');
    } finally {
      volcArt.userData.dispose();
      volcWorld.dispose();
    }
  }
});

test('Slice 3: Shoreline rocks weld into indexed smooth-normal meshes, Stage 9 glacier spires clear building roofs, Stage 1 lighthouse sits on breakwater clear of cutter, and static/car/clutter draw calls cull cleanly', async () => {
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();

  // 1. GFX-002 + Stage 1 lighthouse + PERF-012 + PERF-013 on Harbor Lights
  {
    const mockPropLoader = async (url) => {
      const scene = new THREE.Group();
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(1, 1, 1),
        new THREE.MeshStandardMaterial({ color: '#cccccc' })
      );
      mesh.name = url;
      scene.add(mesh);
      return { scene };
    };
    const harborMission = MISSIONS[0];
    const harborWorld = createWorld(new THREE.Scene(), harborMission, { propLoader: mockPropLoader });
    const harborPolish = createSurfacePolish(harborWorld, harborMission);
    try {
      // PERF-012: Static building/road batches retain frustumCulled = true
      for (const staticName of ['box:white', 'box:glass', 'box:warm', 'box:red']) {
        const inst = harborWorld.group.getObjectByName(staticName);
        if (inst) {
          assert.equal(inst.frustumCulled, true, `PERF-012: static ${staticName} must keep frustumCulled === true`);
        }
      }

      // Dedicated car:* instanced meshes exist and hide completely once GLB vehicles finish loading
      await harborWorld.livingWorldReady;
      harborWorld.update(1 / 60, 1.2);
      for (const carName of ['car:body', 'car:cabin', 'car:lamp', 'car:tail']) {
        const carInst = harborWorld.group.getObjectByName(carName);
        assert.ok(carInst?.isInstancedMesh, `PERF-012: dedicated ${carName} batch exists`);
        assert.equal(carInst.visible, false, `PERF-012: ${carName} hides completely once GLB traffic upgrades`);
      }

      // GFX-002: Indexed welded shoreline rocks
      const remaster = harborPolish.getObjectByName('World remaster / harbor');
      const shoreRocks = remaster.getObjectByName('remaster-shore-rocks');
      assert.ok(shoreRocks?.isMesh, 'remaster-shore-rocks mesh exists');
      assert.ok(shoreRocks.geometry.index !== null, 'GFX-002: remaster-shore-rocks must be indexed');
      assert.ok(
        shoreRocks.geometry.index.count >= shoreRocks.geometry.attributes.position.count * 4.0,
        `GFX-002: expected welded vertex sharing (index.count=${shoreRocks.geometry.index.count} vs verts=${shoreRocks.geometry.attributes.position.count})`
      );

      // Stage 1 lighthouse sits on harbor breakwater pier >= 25m clear of Coast Guard Cutter (92, 54)
      const beamGroup = remaster.getObjectByName('remaster-lighthouse-beam');
      assert.ok(beamGroup, 'Harbor lighthouse beam group exists');
      const baseTower = beamGroup.children.find(c => c.isMesh);
      assert.ok(baseTower, 'Harbor lighthouse tower mesh exists');
      const cutterDist = Math.hypot(baseTower.position.x - harborWorld.forwardVessel.x, baseTower.position.z - harborWorld.forwardVessel.z);
      assert.ok(cutterDist >= 25, `Harbor lighthouse must sit >= 25m clear of cutter, got ${cutterDist.toFixed(2)}m`);
      assert.ok(
        baseTower.position.x >= 2 && baseTower.position.x <= 74 && baseTower.position.z >= 74.5 && baseTower.position.z <= 91.5,
        `Harbor lighthouse (${baseTower.position.x}, ${baseTower.position.z}) must stand on the south breakwater pier`
      );
    } finally {
      harborPolish.userData.dispose();
      harborWorld.dispose();
    }
  }

  // 2. PERF-013: Slim lamp posts & small yard clutter disable shadow casting on heavy stages (Stages 6 & 7)
  for (const stage of [5, 6]) {
    const mission = MISSIONS[stage];
    const world = createWorld(new THREE.Scene(), mission);
    const polish = createSurfacePolish(world, mission);
    try {
      const remaster = polish.getObjectByName('World remaster / ' + mission.mapKind);
      const lamps = remaster.getObjectByName('remaster-lamp-posts');
      const yardProps = remaster.getObjectByName('remaster-yard-props');
      if (lamps) assert.equal(lamps.castShadow, false, `PERF-013: ${mission.name} remaster-lamp-posts must not cast CSM shadows`);
      if (yardProps) assert.equal(yardProps.castShadow, false, `PERF-013: ${mission.name} remaster-yard-props must not cast CSM shadows`);
    } finally {
      polish.userData.dispose();
      world.dispose();
    }
  }

  // 3. GFX-002 + Stage 9 Polar Crown: >=24-seg smooth cones/cylinders & zero glacier spires piercing building blocks
  {
    const glacierMission = MISSIONS[8];
    const glacierLayout = getMapLayout(glacierMission.mapKind, glacierMission.base);
    const glacierWorld = createWorld(new THREE.Scene(), glacierMission);
    try {
      const iceCones = glacierWorld.group.getObjectByName('cone:ice');
      assert.ok(iceCones?.isInstancedMesh, 'Polar Crown builds cone:ice glacier seracs');
      assert.ok(
        (iceCones.geometry.parameters?.radialSegments ?? 0) >= 24,
        `GFX-002: cone geometry must have >= 24 radial segments, got ${iceCones.geometry.parameters?.radialSegments}`
      );
      for (let i = 0; i < iceCones.count; i++) {
        iceCones.getMatrixAt(i, m4);
        m4.decompose(pos, quat, scale);
        for (const b of glacierLayout.blocks) {
          const clearX = Math.abs(pos.x - b.x) >= b.w * 0.5 + 2.5;
          const clearZ = Math.abs(pos.z - b.z) >= b.d * 0.5 + 2.5;
          assert.ok(
            clearX || clearZ,
            `Stage 9 glacier spire (${pos.x.toFixed(1)}, ${pos.z.toFixed(1)}) pierces building block (${b.x}, ${b.z}, ${b.w}x${b.d})`
          );
        }
      }
    } finally {
      glacierWorld.dispose();
    }
  }
});

test('Slice 4: Boss encounter telegraphs sync for Stages 1/6/10, 3D telegraph descriptors match all 10 multi-phase safe lanes, shield-break profiles diversify all 10 bosses, and Blackout ring emits spatial audio coordinates', () => {
  assert.equal(typeof bossSigMod.syncBossEncounterTelegraph, 'function', 'must export syncBossEncounterTelegraph');
  assert.equal(typeof bossSigMod.buildBossTelegraphDescriptors, 'function', 'must export buildBossTelegraphDescriptors');
  assert.ok(bossSigMod.BOSS_SHIELD_BREAK_PROFILES, 'must export BOSS_SHIELD_BREAK_PROFILES');

  // 1. GAME-15: Stages 1 (Harbor Warden), 6 (Daybreak + Ironclad alias), and 10 (Tempest) sync nc27 encounter lanes into bossTelegraph
  for (const [stage, bossName] of [[0, 'Harbor Warden'], [5, 'Daybreak'], [5, 'Ironclad'], [9, 'Tempest']]) {
    const game = new FlightGame({ stage, difficulty: 'pilot' });
    game.start();
    game.enemies = [];
    Object.assign(game.player, { x: 0, y: 18, z: 0, vx: 0, vz: -12 });
    const boss = game.spawnEnemy(0, -36, 'boss');
    boss.name = bossName;
    boss.encounter = createBossEncounter(bossName);
    updateBossEncounter(game, boss, 1 / 60);
    assert.equal(boss.encounter.phase, 'tell', `${bossName} enters nc27 tell`);

    const synced = bossSigMod.syncBossEncounterTelegraph(boss, game);
    assert.ok(synced && boss.bossTelegraph?.phase === 'tell', `${bossName} syncs active 3D bossTelegraph during tell`);

    // Verify exact spatial parity between laneContains and isBossTelegraphSafe
    const lane = boss.encounter.lane;
    const insidePt = { x: lane.x, y: lane.y, z: lane.z };
    const escapedPt = { x: lane.x, y: lane.y + (lane.escape === 'up' ? 8 : -8), z: lane.z };
    assert.equal(laneContains(lane, insidePt), true);
    assert.equal(bossSigMod.isBossTelegraphSafe(boss, insidePt), false, `${bossName} lane center must register unsafe`);
    assert.equal(laneContains(lane, escapedPt), false);
    assert.equal(bossSigMod.isBossTelegraphSafe(boss, escapedPt), true, `${bossName} altitude escape must register safe`);

    const desc = bossSigMod.buildBossTelegraphDescriptors(boss);
    assert.ok(desc.bands.length >= 1, `${bossName} builds directional 3D ground sweep band`);
  }

  // 2. GAME-15: Multi-phase 3D telegraph descriptors match Phase 3 twin corridors, 4 mortars, and 3-way beams
  for (let stage = 0; stage < MISSIONS.length; stage++) {
    const game = new FlightGame({ stage, difficulty: 'pilot' });
    game.start();
    game.enemies = [];
    Object.assign(game.player, { x: 0, y: 18, z: 0, vx: 6, vz: 0 });
    const boss = game.spawnEnemy(0, -34, 'boss');
    boss.phase = 2;
    boss.hp = boss.maxHp * 0.22;
    boss.abilityCd = 0.2;
    if (stage === 2) {
      boss.abilityCd = 0.7;
      advanceBlackoutRing(game, boss, 1 / 60, true);
    }
    bossSigMod.updateBiomeBossTelegraph(game, boss, 1 / 60, true);
    assert.equal(boss.bossTelegraph?.phase, 'tell', `Stage ${stage + 1} boss enters Phase 3 tell`);
    const desc = bossSigMod.buildBossTelegraphDescriptors(boss);
    if (stage === 1 || stage === 7) {
      assert.equal(desc.bands.length, 2, `Stage ${stage + 1} Phase 3 corridor/thermal spawns twin ground bands`);
    } else if (stage === 3) {
      assert.equal(desc.rings.length, 4, 'Stage 4 Ridgekeeper Phase 3 spawns 4 distinct mortar ground rings');
    } else if (stage === 6 || stage === 8) {
      assert.equal(desc.bands.length, 3, `Stage ${stage + 1} Phase 3 lightning/aurora spawns 3 crossing/rotating bands`);
    }
  }

  // 3. GAME-20: Every stage boss declares a distinct shieldBreak archetype on getBossSignatureConfig
  const archetypes = new Set();
  for (const m of MISSIONS) {
    const cfg = bossSigMod.getBossSignatureConfig(m.bossName);
    assert.ok(cfg?.shieldBreak?.archetype, `${m.bossName} exposes shieldBreak profile`);
    archetypes.add(cfg.shieldBreak.archetype);
  }
  assert.equal(archetypes.size, 10, 'All 10 bosses must have distinct shieldBreak archetypes (no 7x clone repetition)');

  // 4. SND-004: Blackout ring charge (bossTell) and release/interrupt (blackoutRing) include spatial (x, y, z, radius) coordinates
  {
    const game = new FlightGame({ stage: 2, difficulty: 'rookie' });
    game.start();
    game.enemies = [];
    const boss = game.spawnEnemy(18, -26, 'boss');
    Object.assign(boss, { y: 22, hp: boss.maxHp * 0.45, abilityCd: 0.74 });
    game.drainEvents();

    advanceBlackoutRing(game, boss, 1 / 60, true);
    const tellEv = game.drainEvents().find(e => e.type === 'bossTell' && e.beat === 'ring');
    assert.ok(tellEv, 'charging emits bossTell ring beat');
    assert.equal(tellEv.x, 18);
    assert.equal(tellEv.y, 22);
    assert.equal(tellEv.z, -26);
    assert.equal(tellEv.radius, 36);

    interruptBlackoutRing(game, boss);
    const ringEv = game.drainEvents().find(e => e.type === 'blackoutRing');
    assert.equal(ringEv?.phase, 'interrupted');
    assert.equal(ringEv?.x, 18);
    assert.equal(ringEv?.y, 22);
    assert.equal(ringEv?.z, -26);
    assert.equal(ringEv?.radius, 36);
  }
});

test('Slice 5: All 10 stages maintain >= 5.0m safe altitude bands (resolving Stage 9 Polar Crown trap), Frostline cable car animates pendulum sway & disposes cleanly, and Wildfire tender exposes live HUD state', () => {
  // 1. GAME-03: Stage 9 Borealis instruction & safe-pocket contract + 10-stage >= 5.0m altitude envelope guarantee
  assert.equal(typeof bossSigMod.computeStageAltitudeEnvelope, 'function', 'must export computeStageAltitudeEnvelope');
  assert.equal(typeof bossSigMod.validateAllStageAltitudeEnvelopes, 'function', 'must export validateAllStageAltitudeEnvelopes');

  const borealisCfg = bossSigMod.getBossSignatureConfig('Borealis');
  assert.doesNotMatch(borealisCfg.instruction, /climb\/dive/i, 'GAME-03: Borealis must not instruct climbing into >23m icing/flak');
  assert.match(borealisCfg.instruction, /16\.5/, 'GAME-03: Borealis directs pilot to <=16.5m low lagoon pocket or beam weave');

  const gPolar = new FlightGame({ stage: 8, difficulty: 'pilot' });
  gPolar.start();
  gPolar.enemies = [];
  Object.assign(gPolar.player, { x: 0, y: 15.0, z: -10 });
  const borealis = gPolar.spawnEnemy(0, -10, 'boss');
  borealis.y = 22; // Only 7m above player (< 10m), previously unsafe along beam!
  borealis.abilityCd = 0.1;
  bossSigMod.updateBiomeBossTelegraph(gPolar, borealis, 1 / 60, true);
  assert.equal(borealis.bossTelegraph?.phase, 'tell');
  assert.equal(
    bossSigMod.isBossTelegraphSafe(borealis, { x: 0, y: 15.5, z: -20 }),
    true,
    'GAME-03: Stage 9 low lagoon pocket (y <= 16.5m) is guaranteed safe from Borealis sweep'
  );

  const report = bossSigMod.validateAllStageAltitudeEnvelopes();
  assert.equal(report.valid, true, 'Every stage/phase must preserve >= 5.0m continuous safe altitude corridor');
  assert.ok(report.minBandHeight >= 5.0, `Expected minBandHeight >= 5.0m, got ${report.minBandHeight}`);
  const polarEmp = bossSigMod.computeStageAltitudeEnvelope(8, { phase: 'emp_wave' });
  assert.ok(polarEmp.safeMaxY <= 23.0, 'Stage 9 safe band stays strictly below 23m icing & 24m flak');
  assert.ok(polarEmp.bandHeight >= 5.0, 'Stage 9 EMP/sweep safe pocket spans >= 5.0m');

  // 2. GAME-10: Frostline cableway keeps 2 merged meshes, updates 3D cabin pose + pendulum sway, and disposes idempotently
  const cable = createFrostlineCable();
  assert.equal(cable.children.length, 2, 'Frostline cable preserves exact 2-mesh draw budget');
  assert.equal(typeof cable.userData.update, 'function', 'Frostline cable exposes userData.update');
  assert.equal(typeof cable.userData.dispose, 'function', 'Frostline cable exposes userData.dispose');

  const pose = cablePose(14);
  cable.userData.update(pose, { pendulumAngle: 0.28, pendulumOffset: { x: 1.35, z: -0.4 } }, 14, false);
  assert.ok(Math.abs(cable.userData.cabin.position.x - (pose.x + 1.35)) < 1e-5);
  assert.ok(Math.abs(cable.userData.cabin.position.y - pose.y) < 1e-5);
  assert.ok(Math.abs(cable.userData.cabin.rotation.z - 0.28) < 1e-5);

  cable.userData.update(pose, { pendulumAngle: 0.28, pendulumOffset: { x: 1.35, z: -0.4 } }, 14, true);
  assert.ok(Math.abs(cable.userData.cabin.rotation.z) < 0.1, 'reduceMotion damps gondola roll');

  let cableDisposed = 0;
  for (const child of cable.children) {
    child.geometry.addEventListener('dispose', () => { cableDisposed += 1; });
    child.material.addEventListener('dispose', () => { cableDisposed += 1; });
  }
  cable.userData.dispose();
  cable.userData.dispose();
  assert.equal(cableDisposed, 4, 'both cable geometries and materials dispose exactly once');

  // 3. GAME-11: Wildfire tender crossing exposes structured live HUD countdown/spray/corridor state
  assert.equal(typeof tenderMod.getTenderCrossingHudState, 'function', 'must export getTenderCrossingHudState');
  const gFire = new FlightGame({ stage: 7, difficulty: 'pilot' });
  gFire.start();
  const [, eastFire] = gFire.mapHazards;
  const tender = gFire.rescues.find(r => r.platform?.type === 'convoy');
  gFire.time = 6.0;
  gFire.updateMovingRescues();
  gFire.updateMapHazards();

  const standbyHud = tenderMod.getTenderCrossingHudState(eastFire, tender, gFire.time);
  assert.equal(standbyHud.phase, 'standby');

  tender.status = 'aboard';
  tenderMod.updateTenderCrossing(eastFire, tender, gFire.time);
  const armedHud = tenderMod.getTenderCrossingHudState(eastFire, tender, gFire.time);
  assert.equal(armedHud.phase, 'armed');
  assert.equal(armedHud.active, true);
  assert.ok(armedHud.countdownSeconds > 0);

  tender.previousZ = 3.2;
  tender.z = 4.3;
  tenderMod.updateTenderCrossing(eastFire, tender, 10.5);
  const sprayHud = tenderMod.getTenderCrossingHudState(eastFire, tender, 11.5);
  assert.equal(sprayHud.phase, 'spray');
  assert.ok(Math.abs(sprayHud.sprayRemaining - 2.0) < 1e-4);
});
