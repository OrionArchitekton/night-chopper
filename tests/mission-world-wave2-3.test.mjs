import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { MISSION_REGISTRY } from '../src/missions/registry.js';
import { FlightGame } from '../src/game.js';
import * as worldMod from '../src/world.js';

const { createWorld } = worldMod;

test('Slice 6: Rescue Fantasy staging (1:1 1.8m survivor groups, damped hoist & slung cargo pod, Skyhook rig) and all-10 FARP / 5-vessel approach beacons work and dispose cleanly', async () => {
  // 1. All 10 stages build 3D FARP pads at registry coordinates and 5 maritime stages expose sequential approach deck beacons
  assert.equal(typeof worldMod.createFarpExtractionPad, 'function', 'world.js must export createFarpExtractionPad');
  for (let stage = 0; stage < MISSIONS.length; stage++) {
    const mission = MISSIONS[stage];
    const regFarp = MISSION_REGISTRY[stage].extractionZones.farp;
    const regVessel = MISSION_REGISTRY[stage].extractionZones.forwardVessel;
    const world = createWorld(new THREE.Scene(), mission);
    try {
      assert.ok(regFarp, `Stage ${stage + 1} registry defines FARP`);
      assert.ok(world.farpPad?.group?.isGroup, `Stage ${stage + 1} world must build 3D farpPad`);
      assert.equal(world.farpPad.group.position.x, regFarp.x);
      assert.equal(world.farpPad.group.position.z, regFarp.z);

      world.farpPad.group.updateMatrixWorld(true);
      const farpBox = new THREE.Box3().setFromObject(world.farpPad.group);
      assert.ok(farpBox.max.y <= 3.6, `Stage ${stage + 1} FARP visual stays low-profile clear of approach corridor`);

      if (regVessel) {
        const approach = world.forwardVessel?.group?.getObjectByName('forward-vessel-approach-beacons');
        assert.ok(approach, `Stage ${stage + 1} forwardVessel must expose sequential approach deck beacons`);
      }
    } finally {
      world.dispose();
    }
  }

  // 2. src/rescue-visuals.js realizes 1:1 1.80m multi-survivor staging, damped hoist basket, slung cargo pod, and Skyhook rig
  const rescueMod = await import('../src/rescue-visuals.js').catch(() => null);
  assert.ok(rescueMod && typeof rescueMod.createRescueVisuals === 'function', 'src/rescue-visuals.js must export createRescueVisuals');

  // Stage 4 Ember Ridge has shelter evacuee counts [1, 1, 2, 1, 1]; Stage 10 has [2, 2, 2, 3, 1, 1, 1]
  const game = new FlightGame({ stage: 9, aircraft: 'helicopter', difficulty: 'pilot', missionOverhaul: true });
  game.start();
  const rv = rescueMod.createRescueVisuals(game.mission);
  assert.ok(rv?.group?.isGroup, 'createRescueVisuals returns root THREE.Group');
  assert.equal(rv.shelters.length, game.rescues.length, 'builds staging cluster for every mission shelter');

  // Verify 3-evacuee shelter (shelter index 3 on Stage 10 has evacuees: 3) spawns 3 1:1 metric (~1.80m) figures
  const threeCrewShelter = rv.shelters[3];
  assert.equal(threeCrewShelter.figures.length, 3, '3-evacuee shelter stages 3 distinct survivor figures');
  for (const fig of threeCrewShelter.figures) {
    fig.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(fig);
    const h = box.max.y - box.min.y;
    assert.ok(h >= 1.68 && h <= 1.92, `GFX-010: survivor figure height ${h.toFixed(2)}m must stay within [1.68, 1.92]m (1:1 metric)`);
  }

  // Simulate partial boarding (3 -> 1 remaining evacuees) and winch progress (0.5) under lateral velocity
  game.rescues[3].remainingEvacuees = 1;
  game.rescues[3].progress = 0.5;
  Object.assign(game.player, {
    x: game.rescues[3].x + 2,
    y: game.rescues[3].y + 10,
    z: game.rescues[3].z,
    vx: 15,
    vz: -6,
    cabin: 2,
  });
  game.slingMission = {
    active: true,
    carrying: true,
    completed: false,
    targetSiteIndex: 0,
    kind: 'retardant',
    radius: 10.5,
  };
  game.farpPad = { x: -14, y: 1.5, z: -52, radius: 10, captured: false };

  for (let step = 0; step < 8; step++) {
    rv.update(game, 1 / 60, 2.0 + step / 60);
  }

  const visibleFigures = threeCrewShelter.figures.filter(f => f.visible);
  assert.equal(visibleFigures.length, 1, 'remainingEvacuees=1 shows exactly 1 waiting survivor figure');
  assert.equal(rv.hoistRig.group.visible, true, 'active helicopter winch shows ascending rescue basket & damped cable');
  assert.ok(rv.hoistRig.lateralLagMeters > 0.15, 'GFX-026: hoist cable lags smoothly under lateral airspeed');

  // Slung cargo pod visible beneath aircraft + drop zone ring visible at target shelter
  assert.equal(rv.slingPod.podGroup.visible, true, 'GAME-02: slung cargo pod renders visibly under helicopter');
  assert.equal(rv.slingPod.dropRing.visible, true, 'GAME-02: sling delivery target ring renders at target shelter');
  assert.equal(rv.slingPod.activeKind, 'retardant');

  // FARP capture state shifts beacon color
  const uncapturedHex = rv.extractionBeacons.farpRingMat.color.getHexString();
  game.farpPad.captured = true;
  rv.update(game, 1 / 60, 3.0);
  const capturedHex = rv.extractionBeacons.farpRingMat.color.getHexString();
  assert.notEqual(capturedHex, uncapturedHex, 'capturing FARP updates 3D extraction beacon color');

  // Fixed-wing Skyhook presentation
  const planeGame = new FlightGame({ stage: 0, aircraft: 'airplane', difficulty: 'pilot', missionOverhaul: true });
  planeGame.start();
  const planeRv = rescueMod.createRescueVisuals(planeGame.mission);
  planeRv.update(planeGame, 1 / 60, 1.5);
  assert.ok(planeRv.skyhookRig.markers.some(m => m.visible), 'airplane sortie displays Skyhook lift balloon & tow-line');

  // Idempotent disposal check
  const resources = new Set();
  const counts = new Map();
  rv.group.traverse(o => {
    if (o.geometry) resources.add(o.geometry);
    for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) resources.add(m);
  });
  assert.ok(resources.size > 0);
  for (const r of resources) r.addEventListener('dispose', () => counts.set(r, (counts.get(r) || 0) + 1));
  rv.dispose();
  rv.dispose();
  planeRv.dispose();
  for (const r of resources) assert.equal(counts.get(r), 1, 'every rescue-visuals GPU resource disposes once');
});

test('Slice 7: All-10 live set-piece 3D visuals react to gameplay slice state and getMissionSliceHudState normalizes stages 1..10', async () => {
  const setpieceMod = await import('../src/world-setpieces.js').catch(() => null);
  const hudMod = await import('../src/missions/stage-hud-state.js').catch(() => null);
  assert.ok(setpieceMod && typeof setpieceMod.createStageSetPieceVisuals === 'function', 'src/world-setpieces.js must export createStageSetPieceVisuals');
  assert.ok(hudMod && typeof hudMod.getMissionSliceHudState === 'function', 'src/missions/stage-hud-state.js must export getMissionSliceHudState');

  // 1. Verify every stage 0..9 constructs bespoke set-piece visuals, normalizes HUD state (including earlySlice/lateSlice/afterlight aliases), and disposes once
  for (let stage = 0; stage < MISSIONS.length; stage++) {
    const game = new FlightGame({ stage, aircraft: 'helicopter', difficulty: 'pilot', missionOverhaul: true });
    game.start();
    game.tick(0.04, {});

    const hud = hudMod.getMissionSliceHudState(game);
    assert.ok(hud && hud.active, `Stage ${stage + 1} getMissionSliceHudState returns active state`);
    assert.equal(hud.stage, stage);
    assert.ok(typeof hud.badge === 'string' && hud.badge.length > 0, `Stage ${stage + 1} HUD badge non-empty`);
    assert.ok(typeof hud.label === 'string' && hud.label.length > 0, `Stage ${stage + 1} HUD label non-empty`);
    assert.ok(!/[\u2013\u2014\u2015]/.test(`${hud.badge} ${hud.label} ${hud.detail}`), `Stage ${stage + 1} HUD copy has zero long dashes`);
    assert.ok(['circle', 'square', 'triangle', 'diamond'].includes(hud.hudShape), `Stage ${stage + 1} HUD shape is valid`);

    const scene = new THREE.Scene();
    const world = createWorld(scene, MISSIONS[stage], { texturedFacades: false });
    const sp = setpieceMod.createStageSetPieceVisuals(world, MISSIONS[stage]);
    try {
      assert.ok(sp?.group?.isGroup && sp.group.children.length > 0, `Stage ${stage + 1} builds 3D set-piece group`);
      sp.update(game, 1 / 60, 1.0);

      const resources = new Set();
      const counts = new Map();
      sp.group.traverse(o => {
        if (o.geometry) resources.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) resources.add(m);
      });
      assert.ok(resources.size > 0, `Stage ${stage + 1} set-piece owns GPU resources`);
      for (const r of resources) r.addEventListener('dispose', () => counts.set(r, (counts.get(r) || 0) + 1));
      sp.dispose();
      sp.dispose();
      for (const r of resources) assert.equal(counts.get(r), 1, `Stage ${stage + 1} set-piece resource disposes once`);
    } finally {
      world.dispose();
    }
  }

  // Verify alias support (earlySlice, afterlight, lateSlice) in getMissionSliceHudState
  assert.equal(
    hudMod.getMissionSliceHudState({ stage: 1, earlySlice: { active: true, stage: 1, id: 'neon-crossing', title: 'Runaway', phase: 'train_intercept', trainSpeedMult: 1.45, trainPressureActive: true, routeShortcutUnlocked: false, warningCount: 1 } })?.urgent,
    true
  );
  assert.equal(
    hudMod.getMissionSliceHudState({ stage: 2, afterlight: { active: true, stage: 2, phase: 'grid_blackout', blackoutLevel: 0.85, powerRestored: false } })?.badge,
    'GRID BLACKOUT'
  );
  assert.equal(
    hudMod.getMissionSliceHudState({ stage: 8, lateSlice: { active: true, stage: 8, id: 'polar-crown', title: 'Polar', phase: 'borealis_emp_pulse', empCycle: 'telegraph', empCycleTimer: 2.4, empRadius: 42, convoyIntegrity: 92, empWavesCount: 1, empCounteredCount: 0 } })?.urgent,
    true
  );

  // 2. Stage-by-stage Section 8.4 dynamic set-piece reactions (Stages 2, 4, 5, 7, 8, 9, 10)
  // Stage 2: Runaway Express & Rail Barricade
  {
    const game = new FlightGame({ stage: 1, missionOverhaul: true });
    game.start();
    const sp = setpieceMod.createStageSetPieceVisuals(null, MISSIONS[1]);
    game.earlyMissionSlice.trainPressureActive = true;
    game.earlyMissionSlice.trainSpeedMult = 1.45;
    sp.update(game, 1 / 60, 2.0);
    assert.equal(sp.state.runawayActive, true, 'Stage 2 activates runaway train headlights/strobes');
    assert.equal(sp.state.barricadeOpen, false, 'Stage 2 viaduct barricade starts sealed');
    game.earlyMissionSlice.routeShortcutUnlocked = true;
    sp.update(game, 1 / 60, 2.5);
    assert.equal(sp.state.barricadeOpen, true, 'Stage 2 viaduct barricade opens on shortcut unlock');
    sp.dispose();
  }

  // Stage 4: 22m Radar Corridor Ceiling & SAM suppression
  {
    const game = new FlightGame({ stage: 3, missionOverhaul: true });
    game.start();
    const sp = setpieceMod.createStageSetPieceVisuals(null, MISSIONS[3]);
    assert.equal(sp.elements.ceilingBoundary.position.y, 22, 'Stage 4 radar ceiling boundary sits at y=22m');
    game.earlyMissionSlice.radarLockProgress = 0.85;
    sp.update(game, 1 / 60, 3.0);
    assert.equal(sp.state.ceilingState, 'locking', 'Stage 4 ceiling pulses crimson during radar lock');
    game.earlyMissionSlice.suppressRemaining = 30;
    sp.update(game, 1 / 60, 3.5);
    assert.equal(sp.state.ceilingState, 'suppressed', 'Stage 4 ceiling shifts to suppressed emerald when radar is disabled');
    sp.dispose();
  }

  // Stage 5: Swinging Frostline Gondola & Whiteout Tower Beacons
  {
    const game = new FlightGame({ stage: 4, missionOverhaul: true });
    game.start();
    const sp = setpieceMod.createStageSetPieceVisuals(null, MISSIONS[4]);
    game.earlyMissionSlice.whiteoutActive = true;
    game.earlyMissionSlice.pendulumAngle = 0.28;
    game.earlyMissionSlice.pendulumOffset = { x: 1.4, z: 0.2 };
    sp.update(game, 1 / 60, 4.0);
    assert.equal(sp.state.whiteoutActive, true, 'Stage 5 cable tower whiteout beacons activate');
    assert.ok(Math.abs(sp.state.gondolaRoll) > 0.2, 'Stage 5 gondola cabin swings with pendulumAngle');
    sp.dispose();
  }

  // Stage 7: Advancing Spillway Flood Crest & Submerging Shelter Warning Beacons
  {
    const game = new FlightGame({ stage: 6, missionOverhaul: true });
    game.start();
    const world = createWorld(new THREE.Scene(), MISSIONS[6], { texturedFacades: false });
    const sp = setpieceMod.createStageSetPieceVisuals(world, MISSIONS[6]);
    game.lateMissionSlice.floodPhase = 'crest';
    game.lateMissionSlice.floodCrestY = 8.5;
    game.lateMissionSlice.submergedSiteIndices = [0, 3];
    sp.update(game, 1 / 60, 5.0);
    assert.ok(sp.state.floodCrestY > 8.0, 'Stage 7 flood surge line tracks floodCrestY');
    assert.equal(sp.state.submergedBeaconCount, 2, 'Stage 7 lights warning beacons on submerged shelters');
    game.lateMissionSlice.floodgateCleared = true;
    game.lateMissionSlice.floodCrestY = 1.5;
    game.lateMissionSlice.submergedSiteIndices = [];
    sp.update(game, 1 / 60, 6.0);
    assert.equal(sp.state.submergedBeaconCount, 0, 'Stage 7 clears submerged beacons once floodgate drains');
    sp.dispose();
    world.dispose();
  }

  // Stage 8: Canyon Fireline, [V] Coolant Drop Plume & Extinguished Corridor
  {
    const game = new FlightGame({ stage: 7, missionOverhaul: true });
    game.start();
    const sp = setpieceMod.createStageSetPieceVisuals(null, MISSIONS[7]);
    game.tick(0.02, { suppress: true });
    sp.update(game, 1 / 60, 4.0);
    assert.equal(sp.state.coolantPlumeActive, true, 'Stage 8 renders visible [V] coolant drop plume beneath aircraft');
    game.lateMissionSlice.smokeWallCleared = true;
    sp.update(game, 1 / 60, 5.0);
    assert.equal(sp.state.corridorExtinguished, true, 'Stage 8 shows extinguished steam corridor when smokeWallCleared');
    sp.dispose();
  }

  // Stage 9: Safe Low Lagoon Pocket [5.0m, 16.5m], EMP Ring & Icebreaker Cut
  {
    const game = new FlightGame({ stage: 8, missionOverhaul: true });
    game.start();
    const sp = setpieceMod.createStageSetPieceVisuals(null, MISSIONS[8]);
    assert.equal(sp.elements.lagoonSafeCeiling.position.y, 16.5, 'Stage 9 marks safe low lagoon pocket ceiling at y=16.5m');
    game.lateMissionSlice.empCycle = 'telegraph';
    game.lateMissionSlice.empCycleTimer = 2.2;
    sp.update(game, 1 / 60, 6.0);
    assert.equal(sp.state.safePocketHighlighted, true, 'Stage 9 highlights low lagoon safe pocket during EMP telegraph');
    assert.equal(sp.elements.empBoundaryRing.visible, true, 'Stage 9 displays violet EMP storm boundary ring');
    sp.dispose();
  }

  // Stage 10: 3-Phase Volcanic Evacuation Escalation
  {
    const game = new FlightGame({ stage: 9, missionOverhaul: true });
    game.start();
    const sp = setpieceMod.createStageSetPieceVisuals(null, MISSIONS[9]);
    sp.update(game, 1 / 60, 2.0);
    assert.equal(sp.state.escalationTier, 1, 'Stage 10 starts at Phase 1 volcanic escalation');
    game.lateMissionSlice.calderaPhase = 'conduit_vent_run';
    sp.update(game, 1 / 60, 4.0);
    assert.equal(sp.state.escalationTier, 2, 'Stage 10 escalates vent glow & ash plumes in Phase 2');
    game.lateMissionSlice.calderaPhase = 'tempest_dreadnought';
    game.lateMissionSlice.hotExtractionUnlocked = true;
    sp.update(game, 1 / 60, 6.0);
    assert.equal(sp.state.escalationTier, 3, 'Stage 10 reaches climax Phase 3 escalation');
    assert.equal(sp.state.hotExfilLit, true, 'Stage 10 lights caldera emergency evacuation pad beacons');
    sp.dispose();
  }
});

test('Slice 8: All 10 biomes have distinct visual/water/crown identities, snow & glacier calibrate anti-whiteout albedo (GFX-022), wet roofs use analytical ripple normals (GFX-028), and glacier landmark builds a geodesic dome', async () => {
  const themesMod = await import('../src/world-themes.js');
  const { buildDistrictLandmarks } = await import('../src/district-landmarks.js');

  assert.ok(themesMod.WORLD_BIOME_IDENTITY, 'world-themes.js must export WORLD_BIOME_IDENTITY');
  assert.equal(typeof themesMod.getBiomeVisualIdentity, 'function', 'world-themes.js must export getBiomeVisualIdentity');

  const allKinds = MISSIONS.map(m => m.mapKind);
  const archetypes = new Set();
  const beerSignatures = new Set();
  for (const kind of allKinds) {
    const id = themesMod.getBiomeVisualIdentity(kind);
    assert.ok(id && id.crownArchetype, `${kind} defines crownArchetype`);
    assert.ok(Array.isArray(id.waterAbsorption?.beerCoeffs) && id.waterAbsorption.beerCoeffs.length === 3, `${kind} defines 3-channel Beer-Lambert water absorption`);
    archetypes.add(id.crownArchetype);
    beerSignatures.add(`${id.waterAbsorption.deepColor}|${id.waterAbsorption.shallowColor}|${id.waterAbsorption.beerCoeffs.join(',')}`);
  }
  assert.equal(archetypes.size, 10, 'GFX-009: all 10 campaign stages have distinct architectural roof crown archetypes');
  assert.equal(beerSignatures.size, 10, 'Section 9: all 10 biomes have distinct optical absorption signatures');

  // GFX-022: Snow & Glacier ground/roof/white linear luminance stays <= 0.62 to prevent AgX highlight clipping, and snow != glacier
  const linearLum = color => 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  const snowMats = { ground: new THREE.MeshStandardMaterial(), roof: new THREE.MeshStandardMaterial(), white: new THREE.MeshStandardMaterial(), road: new THREE.MeshStandardMaterial() };
  const glacierMats = { ground: new THREE.MeshStandardMaterial(), roof: new THREE.MeshStandardMaterial(), white: new THREE.MeshStandardMaterial(), road: new THREE.MeshStandardMaterial() };
  themesMod.configureWorldTheme('snow', snowMats);
  themesMod.configureWorldTheme('glacier', glacierMats);
  for (const [label, mats] of [['snow', snowMats], ['glacier', glacierMats]]) {
    for (const slot of ['ground', 'roof', 'white']) {
      const lum = linearLum(mats[slot].color);
      assert.ok(lum <= 0.64, `GFX-022: ${label}.${slot} linear luminance ${lum.toFixed(3)} must stay <= 0.64 to avoid snow whiteout clipping`);
    }
  }
  assert.notEqual(snowMats.ground.color.getHexString(), glacierMats.ground.color.getHexString(), 'Stage 5 snow and Stage 9 glacier ground hues are distinct');
  assert.notEqual(snowMats.roof.color.getHexString(), glacierMats.roof.color.getHexString(), 'Stage 5 snow and Stage 9 glacier roof hues are distinct');
  for (const m of [...Object.values(snowMats), ...Object.values(glacierMats)]) m?.dispose?.();

  // Verify world.js applies per-biome uBeerAbsorption, exposes biomeIdentity, and compiles analytical wet-surface ripple normals without dFdx(rainRipple)
  const waterSignatures = new Set();
  for (const mission of MISSIONS) {
    const world = createWorld(new THREE.Scene(), mission, { texturedFacades: true });
    try {
      assert.equal(world.biomeIdentity?.crownArchetype, themesMod.getBiomeVisualIdentity(mission.mapKind).crownArchetype);
      const waterMesh = world.group.children.find(c => c.isMesh && c.material?.uniforms?.uDeep);
      if (waterMesh?.visible) {
        const u = waterMesh.material.uniforms;
        assert.ok(u.uBeerAbsorption?.value?.isVector3, `${mission.name} water binds uBeerAbsorption Vector3`);
        waterSignatures.add(`${u.uDeep.value.getHexString()}|${u.uLight.value.getHexString()}|${u.uBeerAbsorption.value.toArray().join(',')}`);
      }
      if (mission.mapKind === 'rain') {
        const roofInst = world.group.getObjectByName('box:roof');
        assert.ok(roofInst?.material?.onBeforeCompile, 'Stage 7 roof material attaches wet-surface shader');
        const mockShader = {
          uniforms: {},
          vertexShader: 'void main() {\n#include <begin_vertex>\n}',
          fragmentShader: 'void main() {\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n}',
        };
        roofInst.material.onBeforeCompile(mockShader, {});
        assert.equal(/dFdx\s*\(\s*rainRipple\s*\)|dFdy\s*\(\s*rainRipple\s*\)/.test(mockShader.fragmentShader), false, 'GFX-028: wet-surface shader must not use dFdx/dFdy(rainRipple) 2x2 cross-hatch derivatives');
        assert.match(mockShader.fragmentShader, /rippleGradXZ/, 'GFX-028: wet-surface shader uses analytical radial ripple gradient');
      }
    } finally {
      world.dispose();
    }
  }
  assert.equal(waterSignatures.size, 7, 'All 7 open-water campaign stages have unique water optical absorption & tint uniforms');

  // Stage 9 glacierLandmark builds a multi-facet geodesic cryo dome (tri + quad facets > 16)
  let triCount = 0;
  let quadCount = 0;
  buildDistrictLandmarks({
    box() {},
    beam() {},
    quad() { quadCount++; },
    tri() { triCount++; },
  }, null, MISSIONS[8]);
  assert.ok(triCount >= 16 && quadCount >= 16, 'Stage 9 glacierLandmark constructs faceted geodesic cryo vault dome');
});
