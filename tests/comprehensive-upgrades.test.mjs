import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  MISSIONS,
  DIFFICULTIES,
  DIFFICULTY_PROFILES,
  TACTICAL_MODS,
  WINGMATE_DOCTRINES,
  ENDLESS_PERKS,
  DAILY_MUTATORS,
  dailyMutatorForDate,
  CHALLENGE_RIBBONS,
  WORLD
} from '../src/config.js';
import { FlightGame } from '../src/game.js';
import {
  hasBiomeBossSignature,
  biomeBossCue,
  openBossCoreWindow,
  clearBossTelegraph,
  updateBiomeBossTelegraph
} from '../src/boss-signatures.js';
import { createVfxManager, createVfx } from '../src/vfx.js';
import { createFlightEffects } from '../src/flight-effects.js';
import { createAtmosphere } from '../src/atmosphere.js';
import { createMissionSkyMaterial } from '../src/mission-sky.js';
import { AudioEngine } from '../src/audio.js';
import { FlightInput } from '../src/input.js';
import { readProgress, savePreset, recordMission, recordEndless, ribbonsForStage } from '../src/progress.js';
import { rescueCue, pickupNotice } from '../src/rescue-feedback.js';
import { flightGuide } from '../src/flight-guide.js';

const DT = 1 / 60;

function quietGame(options = {}) {
  const g = new FlightGame(options);
  g.enemies = [];
  g.mapHazards = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();
  return g;
}

function advance(g, seconds, input = {}) {
  const events = [];
  for (let i = 0; i < Math.ceil(seconds / DT); i++) {
    g.tick(DT, input);
    events.push(...g.drainEvents());
  }
  return events;
}

test('all 7 biome bosses telegraph attacks, execute strikes, open +60% core windows, and accept tactical interrupts', () => {
  const biomeBossStages = [
    [1, 'Crosswind', 'corridor'],
    [2, 'Blackout', 'emp'],
    [3, 'Ridgekeeper', 'mortar'],
    [4, 'Whiteout', 'frost'],
    [6, 'Downpour', 'lightning'],
    [7, 'Firebrand', 'thermal'],
    [8, 'Borealis', 'aurora']
  ];

  for (const [stage, bossName, expectedKind] of biomeBossStages) {
    assert.equal(hasBiomeBossSignature(bossName), true, `${bossName} has signature`);
    const g = quietGame({ stage, difficulty: 'pilot' });
    Object.assign(g.player, { x: 0, y: 18, z: 0, vx: 0, vz: 0, invulnerable: Infinity });
    const boss = g.spawnEnemy(0, -34, 'boss');
    boss.phase = 0;
    boss.cd = 999;
    boss.abilityCd = 0.25;

    // Advance until telegraph enters tell phase
    let triggeredTell = false;
    for (let i = 0; i < 40; i++) {
      updateBiomeBossTelegraph(g, boss, DT, true);
      if (boss.bossTelegraph?.phase === 'tell') {
        triggeredTell = true;
        break;
      }
    }
    assert.equal(triggeredTell, true, `${bossName} enters tell phase`);
    assert.equal(boss.bossTelegraph.kind, expectedKind);
    const tellCue = biomeBossCue(boss);
    assert.equal(tellCue.cue, 'tell');
    assert.match(tellCue.label, /[0-9]+\.[0-9]s/);

    // Complete tell countdown so strike fires
    let fired = false;
    for (let i = 0; i < 120; i++) {
      if (updateBiomeBossTelegraph(g, boss, DT, true)) {
        fired = true;
        break;
      }
    }
    assert.equal(fired, true, `${bossName} executes signature strike`);
    const sigEvent = g.drainEvents().filter(e => e.type === 'bossSignature').at(-1);
    assert.equal(sigEvent?.bossName, bossName);
    assert.equal(sigEvent?.kind, expectedKind);
    assert.ok(Number.isFinite(sigEvent?.x) && Number.isFinite(sigEvent?.z));

    if (expectedKind !== 'emp') {
      assert.equal(boss.bossTelegraph?.phase, 'open', `${bossName} opens exposed core window`);
      assert.ok((boss.exposedUntil ?? 0) > g.time);
      const openCue = biomeBossCue(boss);
      assert.equal(openCue.cue, 'open');
      assert.match(openCue.label, /\+60% DMG/);

      // Exposed core amplifies hitEnemy by 1.7x
      const hpBefore = boss.hp;
      g.hitEnemy(boss, 100);
      assert.ok(Math.abs((hpBefore - boss.hp) - 170) < 0.01, `${bossName} takes bonus core damage`);
    } else {
      // Blackout phase 0 EMP rocket interrupt opens core window
      boss.abilityCd = 0.2;
      updateBiomeBossTelegraph(g, boss, DT, true);
      assert.equal(boss.bossTelegraph?.phase, 'tell');
      g.player.rockets = 3;
      g.weapons(DT, { rocket: true, aimX: boss.x, aimY: boss.y, aimZ: boss.z, aimId: boss.id });
      for (let i = 0; i < 120 && g.shots.some(s => !s.enemy); i++) g.updateShots(DT);
      assert.equal(boss.bossTelegraph?.phase, 'open');
      assert.match(biomeBossCue(boss).label, /PULSE INTERRUPTED/);
    }

    clearBossTelegraph(boss);
    assert.equal(boss.bossTelegraph, null);
  }

  // Coolant stagger against Firebrand and Whiteout
  for (const [stage, bossName] of [[7, 'Firebrand'], [4, 'Whiteout']]) {
    const g = quietGame({ stage });
    Object.assign(g.player, { x: 0, y: 18, z: 0, suppressCd: 0 });
    const boss = g.spawnEnemy(0, -14, 'boss');
    assert.equal(boss.name, bossName);
    boss.abilityCd = 0.05;
    updateBiomeBossTelegraph(g, boss, DT, true);
    assert.equal(boss.bossTelegraph?.phase, 'tell');
    g.weapons(DT, { suppress: true });
    const ev = g.drainEvents().find(e => e.type === 'suppress');
    assert.equal(ev?.dousedBoss, true, `${bossName} staggered by Coolant Pod`);
    assert.equal(boss.bossTelegraph?.phase, 'open');
    assert.match(biomeBossCue(boss).label, /COOLANT BREACH/);
  }
});

test('hotExtraction triggers final base dash with pursuers, HUD/guide cues, and settles extraction bonus at home pad', () => {
  for (const aircraft of ['helicopter', 'airplane']) {
    const g = quietGame({ stage: 0, aircraft, hotExtraction: true });
    const [r0, r1, r2] = g.rescues;
    r0.status = 'safe';
    r1.status = 'safe';
    g.totalRescued = 2;
    g.delivered = 2;

    // Defeat Harbor Warden to unlock final rescue
    const boss = g.spawnEnemy(30, -30, 'boss');
    g.hitEnemy(boss, boss.hp);
    g.drainEvents();
    assert.equal(g.bossDefeated, true);

    // Pick up final survivor away from base
    Object.assign(g.player, { x: r2.x, y: g.pickupAltitude(r2), z: r2.z + (aircraft === 'airplane' ? 12 : 0), vx: 0, vz: aircraft === 'airplane' ? -g.speed : 0, angle: 0 });
    const events = advance(g, aircraft === 'airplane' ? 0.25 : 1.9);
    assert.equal(g.hotExtractionActive, true);
    assert.ok(g.hotExtractionTimer > 45 && g.hotExtractionTimer <= 50);
    assert.equal(g.state, 'playing');
    assert.equal(g.target, g.mission.base);
    assert.ok(events.some(e => e.type === 'hotExfil'));
    assert.ok(g.enemies.length >= 2, 'pursuers spawn during hot extraction');

    // Verify rescue-feedback and flight-guide emit hot extraction guidance
    const cue = rescueCue(g, null, false, g.target);
    assert.equal(cue?.title, 'Hot extraction');
    const guide = flightGuide(g);
    assert.match(guide?.title || '', /HOT EXTRACTION/);

    // Deliver at home base
    const scoreBefore = g.score;
    Object.assign(g.player, {
      x: g.mission.base.x,
      y: 12,
      z: g.mission.base.z + (aircraft === 'airplane' ? 12 : 0),
      vx: 0,
      vz: aircraft === 'airplane' ? -g.speed : 0,
      angle: 0
    });
    const exfilEvents = advance(g, aircraft === 'airplane' ? 0.35 : 0.9);
    assert.equal(g.state, 'complete');
    assert.equal(g.hotExtractionActive, false);
    assert.ok(exfilEvents.some(e => e.type === 'hotExfilComplete'));
    assert.ok(g.score > scoreBefore + 1000, 'awards extraction bonus at base');
  }
});

test('difficulty profiles and all 5 tactical mods provide real distinct mechanical behaviors', () => {
  // Difficulty profiles metadata
  assert.deepEqual(Object.keys(DIFFICULTY_PROFILES), ['rookie', 'pilot', 'ace']);
  assert.deepEqual(Object.keys(TACTICAL_MODS), ['standard', 'cluster', 'emp_flares', 'stealth_rotor', 'heavy_winch']);

  // Rookie auto-guard shield engages once below 22% HP
  const rookie = quietGame({ difficulty: 'rookie' });
  rookie.player.invulnerable = 0;
  rookie.player.hp = 35;
  rookie.damage(35); // Wait: Rookie damage scale 0.58 * 35 = 20.3 -> remaining HP ~14.7 < 22
  const rookieEv = rookie.drainEvents();
  assert.ok(rookie.player.shield > 0, 'Rookie auto-guard shield activates');
  assert.equal(rookie.rookieGraceReady, false);
  assert.ok(rookieEv.some(e => e.type === 'flare' && /AUTO-GUARD/.test(e.text)));

  // Ace precision direct hits + clutch evade rocket refund + dual SAM launch
  const ace = quietGame({ difficulty: 'ace', stage: 2 });
  Object.assign(ace.player, { x: 0, z: 0, y: 18, rockets: 2 });
  const foe = ace.spawnEnemy(0, -30, 'drone');
  foe.y = 18;
  const hp0 = foe.hp;
  ace.weapons(DT, { firing: true, aimX: foe.x, aimY: foe.y, aimZ: foe.z, aimId: foe.id });
  for (let i = 0; i < 60 && ace.shots.length; i++) ace.updateShots(DT);
  assert.ok(hp0 - foe.hp >= 14 * 1.25 - 0.01, 'Ace precision direct hit deals +25% bonus');

  ace.player.energy = 80;
  ace.player.evadeCd = 0;
  ace.shoot(ace.player, 0, { enemy: true, speed: 30, damage: 15 });
  ace.shots.at(-1).z = ace.player.z - 10;
  ace.updateFlight(DT, { boost: true, moveZ: -1 });
  assert.equal(ace.player.rockets, 3, 'Ace clutch evade refunds +1 rocket');
  assert.ok(ace.drainEvents().some(e => e.type === 'evade' && /ACE EVADE/.test(e.text)));

  const sam = ace.spawnEnemy(0, -40, 'sam');
  sam.lockProgress = 1;
  sam.cd = 0;
  ace.time = 10;
  ace.updateEnemies(DT);
  assert.equal(ace.shots.filter(s => s.enemy && s.sam).length, 2, 'Ace SAM fires dual missile ripple');

  // Tactical mods
  const cluster = quietGame({ tacticalMod: 'cluster' });
  Object.assign(cluster.player, { x: 0, z: 0, y: 18 });
  const shieldDrone = cluster.spawnEnemy(0, -25, 'shield');
  const nearbyDrone = cluster.spawnEnemy(15.5, -25, 'drone');
  shieldDrone.y = 18;
  nearbyDrone.y = 18;
  shieldDrone.shieldActive = true;
  cluster.weapons(DT, { rocket: true, aimX: shieldDrone.x, aimY: shieldDrone.y, aimZ: shieldDrone.z, aimId: shieldDrone.id });
  for (let i = 0; i < 60 && cluster.shots.length; i++) cluster.updateShots(DT);
  assert.equal(shieldDrone.shieldActive, false, 'Cluster warhead cracks shields');
  assert.ok(nearbyDrone.hp < nearbyDrone.maxHp, 'Cluster +40% splash radius hits enemy at 15.5m');

  const emp = quietGame({ tacticalMod: 'emp_flares' });
  Object.assign(emp.player, { x: 0, z: 0, y: 18 });
  const drone = emp.spawnEnemy(18, 0, 'drone');
  drone.y = 18;
  const hpBeforeEmp = drone.hp;
  emp.weapons(DT, { flare: true });
  assert.equal(emp.player.flareCd, 7.5);
  assert.ok(drone.hp < hpBeforeEmp, 'EMP Flare damages nearby drone');
  assert.ok(emp.drainEvents().some(e => e.type === 'flare' && e.emp === true));

  const stealth = quietGame({ tacticalMod: 'stealth_rotor' });
  const std = quietGame({ tacticalMod: 'standard' });
  Object.assign(stealth.player, { x: 0, z: 0, y: 13.5 });
  Object.assign(std.player, { x: 0, z: 0, y: 13.5 });
  stealth.obstacles = [{ x: 0, z: 10, w: 8, d: 8, h: 20 }];
  std.obstacles = [{ x: 0, z: 10, w: 8, d: 8, h: 20 }];
  stealth.updateFlight(DT, {});
  std.updateFlight(DT, {});
  assert.equal(stealth.player.lowCover, true, 'Acoustic Stealth extends lowCover ceiling');
  assert.equal(std.player.lowCover, false);

  const winch = quietGame({ tacticalMod: 'heavy_winch' });
  assert.ok(winch.rescueRadius > std.rescueRadius, 'Heavy winch widens pickup ring');
});

test('urgent bonus rescue, bomber collateral blast, overdrive rocket reload, and hazard takedown work cleanly', () => {
  const g = quietGame({ stage: 1, urgentRescues: true });
  assert.equal(g.urgentSiteIndex, 0);
  Object.assign(g.player, { x: g.rescues[0].x + g.rescueRadius + 1.5, z: g.rescues[0].z, y: g.pickupAltitude(g.rescues[0]), energy: 40 });
  const urgentCue = rescueCue(g, null, false, g.rescues[0]);
  assert.match(urgentCue?.title || '', /Priority/);

  // Pick up urgent site 0 within deadline
  Object.assign(g.player, { x: g.rescues[0].x, z: g.rescues[0].z, y: g.pickupAltitude(g.rescues[0]), energy: 40 });
  advance(g, 1.9);
  assert.equal(g.score, 1000, 'urgent bonus adds +300 on top of 700');
  assert.equal(g.player.energy, 100);
  const notice = pickupNotice(g, { siteIndex: 0, perfect: false, urgent: true });
  assert.match(rescueCue(g, notice, false)?.detail || '', /\+300 bonus/);

  // Bomber payload secondary explosion damages adjacent drone
  const bomber = g.spawnEnemy(0, 0, 'bomber');
  const escort = g.spawnEnemy(8, 0, 'drone');
  const hpBeforeBlast = escort.hp;
  g.hitEnemy(bomber, bomber.hp);
  assert.ok(escort.hp < hpBeforeBlast, 'bomber destruction blasts nearby enemy');
  assert.ok(g.drainEvents().some(e => e.type === 'chainBlast' && /BOMBER/.test(e.text)));

  // Overdrive reload on every 3rd kill when combo >= 6
  g.combo = 5;
  g.player.rockets = 2;
  const target = g.spawnEnemy(10, 10, 'drone');
  g.hitEnemy(target, target.hp);
  assert.equal(g.combo, 6);
  assert.equal(g.player.rockets, 3, 'Overdrive 6-kill combo reloads +1 rocket');

  // Environmental hazard takedown
  const foe = g.spawnEnemy(40, 40, 'drone');
  g.mapHazards = [{ kind: 'traffic', phase: 'active', x: 40, z: 40, y: foe.y, r: 5 }];
  g.updateEnemies(DT);
  assert.equal(foe.dead, true);
  assert.ok(g.drainEvents().some(e => e.type === 'chainBlast' && /HAZARD TAKEDOWN/.test(e.text)));
});

test('3D VFX decals, water spray, flight-effects mist/wind, atmosphere wind slant, and headless audio hooks dispose cleanly', async () => {
  // VFX manager preserves vfx.group.children.length === 4 and manages decalGroup separately
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const vfx = createVfxManager(scene, { compatibility: false });
  assert.equal(vfx.group.children.length, 4);
  assert.ok(vfx.decalGroup.isGroup);
  vfx.spawnDecal(10, 1.5, -8, 4.5, '#191412', 10);
  vfx.spawnWaterSpray(4, -0.75, 4, true);
  vfx.update(0.05, cam);
  const decalMesh = vfx.decalGroup.children[0];
  assert.equal(decalMesh.count, 1);
  assert.equal(decalMesh.material.polygonOffset, true);
  assert.equal(decalMesh.material.depthWrite, false);
  vfx.clear();
  assert.equal(decalMesh.count, 0);
  vfx.dispose();

  // Flight effects wind advection and disposal
  const fx = createFlightEffects();
  const world = { obstacles: [] };
  fx.userData.setWorld(MISSIONS[4], world);
  fx.userData.update(
    { aircraft: 'helicopter', speed: 26, weatherFront: { windX: 6, windZ: -4 }, player: { x: 0, y: 18, z: 0, vx: 0, vz: 0, angle: 0, bank: 0, boosting: false } },
    new THREE.Group(),
    1.2,
    DT,
    { quality: 'high' }
  );
  assert.ok(fx.userData.mist.count > 0);
  fx.userData.dispose();

  // Atmosphere wind drift on rain & snow
  for (const idx of [4, 6]) {
    const atmo = createAtmosphere(MISSIONS[idx], { compatibility: true });
    atmo.userData.update(1.5, { x: 0, z: 0 }, { quality: 'high', frontIntensity: 0.6, windX: 8, windZ: -5 });
    assert.ok(atmo.userData.particles.count > 0);
    atmo.userData.dispose();
  }

  // Headless AudioEngine enhancements and clean teardown
  const audio = new AudioEngine();
  audio.setBiome('volcano');
  audio.setBossActive(true);
  audio.setHotExfil(true);
  assert.equal(audio._hotExfil, true);
  audio.setRotor({ active: true, speed: 30, boost: true, winching: true, altitude: 14, climb: 1, lowCover: true, surface: 'lava' });
  audio.setThreat({ boss: true, samLock: 0.8, criticalHull: true, spotted: true, missileDist: 22 });
  for (const name of ['enemyFire', 'hotExfil', 'hotExfilComplete', 'rookieGuard']) {
    assert.equal(audio.play(name), false, `${name} safely no-ops without unlocked AudioContext`);
  }
  audio.dispose();

  // Mission sky shaders declare horizonFade strictly before first usage
  for (const env of [false, true]) {
    const mat = createMissionSkyMaterial({ environment: env });
    const declIdx = mat.fragmentShader.indexOf('float horizonFade');
    const useIdx = mat.fragmentShader.indexOf('horizonFade', declIdx + 'float horizonFade'.length);
    assert.ok(declIdx > 0, `environment=${env} declares horizonFade`);
    assert.ok(useIdx > declIdx, `environment=${env} uses horizonFade only after declaration`);
    const firstUseIdx = mat.fragmentShader.indexOf('horizonFade');
    assert.equal(firstUseIdx, declIdx + 'float '.length, `environment=${env} has no prior reference to horizonFade before declaration`);
    mat.dispose();
  }
});

test('Wave 2: Radar Jammer Tower destruction suppresses SAM locks and awards +250 score', () => {
  const g = quietGame({ stage: 1, difficulty: 'pilot' });
  const radar = g.destructibles.find(d => d.kind === 'radar');
  assert.ok(radar, 'Stage >= 1 spawns a destructible radar jammer tower');

  const sam = g.spawnEnemy(0, -30, 'sam');
  sam.lockProgress = 0.85;
  sam.lockAlerted = true;
  g.samLock = 0.85;

  const scoreBefore = g.score;
  g.detonateDestructible(radar);
  const events = g.drainEvents();

  assert.equal(radar.dead, true);
  assert.equal(g.radarSuppressedTimer, 28);
  assert.equal(g.samLock, 0);
  assert.equal(sam.lockProgress, 0);
  assert.ok(g.score >= scoreBefore + 250, 'Radar destruction awards +250 points');
  assert.ok(events.some(e => e.type === 'radarDestroyed' && e.duration === 28));
  assert.ok(events.some(e => e.type === 'chainBlast' && /RADAR TOWER DESTROYED/.test(e.text)));

  // Verify radar suppression decays on tick and slows SAM lock rate
  g.tick(1 / 60, {});
  assert.ok(g.radarSuppressedTimer < 28 && g.radarSuppressedTimer > 27.9);
});

test('Wave 2: Wingmate Doctrines cycle and provide Escort, Breaker, and Pathfinder combat/utility behaviors', () => {
  const g = quietGame({ stage: 1, difficulty: 'pilot' });
  assert.equal(g.wingmateDoctrine, 'escort');
  assert.deepEqual(Object.keys(WINGMATE_DOCTRINES), ['escort', 'breaker', 'pathfinder']);

  // Cycle Escort -> Breaker -> Pathfinder -> Escort
  assert.equal(g.cycleWingmateDoctrine().doctrine, 'breaker');
  assert.equal(g.cycleWingmateDoctrine().doctrine, 'pathfinder');
  assert.equal(g.cycleWingmateDoctrine().doctrine, 'escort');

  // Escort doctrine intercepts incoming SAMs near relay
  g.relay.phase = 'mark';
  g.relay.pose = { x: 0, y: 20, z: 0, angle: 0, bank: 0 };
  g.relay.interceptCd = 0;
  const incomingSam = g.shoot({ x: 0, y: 20, z: -12, angle: 0 }, Math.PI, { enemy: true, speed: 30, damage: 15, homing: 'player' });
  incomingSam.sam = true;
  g.updateWingmateSupport(0.05);
  assert.equal(g.samIntercepts, 1, 'Escort wingmate intercepts SAM missile');
  assert.ok(g.drainEvents().some(e => e.type === 'missileIntercept' && /ESCORT INTERCEPT/.test(e.text)));

  // Breaker doctrine prioritizes shield enemies and drains shieldCharge
  g.setWingmateDoctrine('breaker');
  g.relay.fireCd = 0;
  const drone = g.spawnEnemy(10, 0, 'drone');
  const shield = g.spawnEnemy(20, 0, 'shield');
  drone.y = 20;
  shield.y = 20;
  shield.shieldActive = true;
  shield.shieldCharge = 0.8;
  g.updateWingmateSupport(0.05);
  assert.ok(shield.shieldCharge < 0.8, 'Breaker doctrine drains shield enemy charge first');

  // Pathfinder doctrine marks relay illuminating and silences alerted searchlights
  g.setWingmateDoctrine('pathfinder');
  g.searchlights = [{ x: 10, z: 10, radius: 16, alert: true }];
  g.relay.phase = 'guide';
  g.updateWingmateSupport(0.05);
  assert.equal(g.searchlights[0].alert, false, 'Pathfinder clears nearby searchlight alert');
});

test('Wave 2: Endless Mode Wave 3 draft generates 3 unique perks and all 6 Endless Perks have active mechanics', () => {
  const g = quietGame({ stage: 0, endless: true, wave: 2, difficulty: 'pilot' });
  for (const r of g.rescues) r.status = 'safe';
  g.bossDefeated = true;
  g.advanceEndlessWave();
  assert.equal(g.wave, 3);
  assert.equal(g.pendingDraft?.wave, 3);
  assert.equal(g.pendingDraft?.options?.length, 3);
  assert.equal(new Set(g.pendingDraft.options.map(o => o.id)).size, 3);

  const chosen = g.pendingDraft.options[0].id;
  assert.equal(g.applyEndlessPerk(chosen), true);
  assert.equal(g.pendingDraft, null);
  assert.equal(g.perks.has(chosen), true);

  // Chain-Arc Cannons
  const chainGame = quietGame({ stage: 0, endless: true, endlessPerks: ['chain_cannons'] });
  const e1 = chainGame.spawnEnemy(0, 0, 'drone');
  const e2 = chainGame.spawnEnemy(12, 0, 'drone');
  const e2Hp = e2.hp;
  chainGame.hitEnemy(e1, 20, { enemy: false });
  assert.ok(e2.hp < e2Hp, 'Chain-Arc Cannons arcs damage to neighboring enemy');
  assert.ok(chainGame.drainEvents().some(e => e.type === 'chainArc'));

  // Cryo Warheads
  const cryoGame = quietGame({ stage: 0, endless: true, endlessPerks: ['cryo_rockets'] });
  Object.assign(cryoGame.player, { x: 0, z: 0, y: 18, rockets: 4 });
  const cryoTarget = cryoGame.spawnEnemy(0, -20, 'drone');
  cryoTarget.y = 18;
  cryoGame.weapons(DT, { rocket: true, aimX: 0, aimY: 18, aimZ: -20, aimId: cryoTarget.id });
  assert.ok(cryoGame.player.rocketCd < 0.8, 'Cryo Warheads tightens rocket reload');
  for (let i = 0; i < 60 && cryoGame.shots.length; i++) cryoGame.updateShots(DT);
  assert.ok((cryoTarget.cryoSlow ?? 0) > 0 || cryoTarget.dead, 'Cryo Warheads chills hit target');

  // Overclocked Winch
  const baseGame = quietGame({ stage: 0, endless: true });
  const winchGame = quietGame({ stage: 0, endless: true, endlessPerks: ['overclock_winch'] });
  assert.equal(winchGame.rescueRadius, baseGame.rescueRadius + 2);
  const site = winchGame.rescues[0];
  Object.assign(winchGame.player, { x: site.x, z: site.z, y: winchGame.pickupAltitude(site), vx: 0, vz: 0 });
  const scoreBefore = winchGame.score;
  advance(winchGame, 1.4);
  assert.equal(site.status, 'aboard');
  assert.ok(winchGame.score >= scoreBefore + 950, 'Overclocked Winch grants +250 pickup bonus');

  // Capacitor Plating
  const capGame = quietGame({ stage: 0, endless: true });
  const maxBefore = capGame.player.maxHp;
  capGame.player.hp = 40;
  capGame.applyEndlessPerk('capacitor_hull');
  assert.equal(capGame.player.maxHp, maxBefore + 30);
  assert.equal(capGame.player.hp, 80);

  // Orbital Wing Drone
  const wingGame = quietGame({ stage: 0, endless: true, endlessPerks: ['wingman_escort'] });
  wingGame.orbitalDroneCd = 0;
  const foe = wingGame.spawnEnemy(wingGame.player.x + 15, wingGame.player.z, 'drone');
  foe.y = wingGame.player.y;
  wingGame.tick(DT, {});
  assert.ok(wingGame.shots.some(s => s.wingmate), 'Orbital Wing Drone fires autonomous burst');

  // Afterburn Core
  const afterGame = quietGame({ stage: 0, endless: true, endlessPerks: ['afterburn_core'] });
  assert.ok(afterGame.speed > baseGame.speed * 1.15);
});

test('Wave 2: Daily mutators, challenge ribbons, and 3-slot presets behave deterministically', () => {
  const d1 = dailyMutatorForDate(new Date('2026-11-07T12:00:00Z'));
  const d2 = dailyMutatorForDate(new Date('2026-11-07T23:59:59Z'));
  assert.deepEqual(d1, d2, 'dailyMutatorForDate is deterministic per calendar day');
  assert.ok(Object.hasOwn(DAILY_MUTATORS, d1.mutatorId));

  // Glass Cannon mutator scales enemy armor to 0.65x, score multiplier 1.25x, firepower 1.65x
  const std = quietGame({ stage: 0, mutator: 'none' });
  const glass = quietGame({ stage: 0, mutator: 'glass_cannon' });
  assert.equal(glass.scoreMult, 1.25);
  assert.ok(Math.abs(glass.rules.enemyHealth - std.rules.enemyHealth * 0.65) < 1e-6);

  // Twin Boss mutator spawns boss with 2 shielded interceptor escorts
  const twin = quietGame({ stage: 0, mutator: 'twin_boss' });
  const initialCount = twin.enemies.length;
  twin.spawnEnemy(0, -40, 'boss');
  assert.equal(twin.enemies.length, initialCount + 3, 'twin_boss spawns boss + 2 escorts');

  // Blackout Grid ensures radar + >= 4 searchlights even on Stage 0
  const blackout = quietGame({ stage: 0, mutator: 'blackout_grid' });
  assert.ok(blackout.destructibles.some(d => d.kind === 'radar'));
  assert.ok(blackout.searchlights.length >= 4);

  // Progress Challenge Ribbons, Daily record, and 3-slot Presets
  assert.equal(CHALLENGE_RIBBONS.length, 3);
  const progress = readProgress({});
  assert.equal(savePreset(progress, 0, { name: 'Alpha', pilot: 'kyrie', aircraft: 'airplane', tacticalMod: 'cluster', livery: 'stock' }), true);
  assert.equal(progress.presets[0].pilot, 'kyrie');
  assert.equal(progress.presets[0].tacticalMod, 'cluster');

  recordMission(progress, {
    state: 'complete',
    stage: 0,
    aircraft: 'helicopter',
    difficulty: 'pilot',
    score: 4200,
    dailyChallenge: true,
    dailyDateKey: d1.dateKey,
    upgrades: { armor: 1, guns: 1, rotor: 0, rockets: 0 },
    stats: { medal: 3, score: 4200, time: 95, perfectRescues: 2, damage: 0, rank: 'S' }
  });
  const ribbons = ribbonsForStage(progress, 'helicopter', 'pilot', 0);
  assert.deepEqual(new Set(ribbons), new Set(['no_damage', 'speed_run', 'perfect_winches']));
  assert.equal(progress.daily.clears, 1);
  assert.equal(progress.daily.bestScore, 4200);

  recordEndless(progress, { endless: true, wave: 4, score: 8800 });
  assert.equal(progress.endless.bestWave, 4);
  assert.equal(progress.aceUnlocked, true);
});

test('Wave 2: VFX wreckage, chainArc, downwash puffs, getSurfaceState, AudioEngine Wave 2 cues, and Input bindings', () => {
  // VFX exports and wreckGroup isolation
  assert.equal(createVfx, createVfxManager);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const vfx = createVfx(scene, { compatibility: false });
  assert.equal(vfx.group.children.length, 4, 'vfx.group preserves exact 4 children contract');
  assert.ok(vfx.wreckGroup.isGroup);
  vfx.spawnWreckage(8, 1.5, -12, 1.2, 'radar');
  vfx.spawnDownwashPuff(0, 1.5, 0, 'water');
  vfx.spawnChainArc(0, 18, 0, 10, 18, -8);
  vfx.update(0.05, cam);
  assert.equal(vfx.wreckGroup.children[0].count, 1);
  vfx.clear();
  assert.equal(vfx.wreckGroup.children[0].count, 0);
  vfx.dispose();

  // FlightEffects getSurfaceState
  const fx = createFlightEffects();
  fx.userData.setWorld(MISSIONS[0], { obstacles: [] });
  assert.equal(typeof fx.userData.getSurfaceState, 'function');
  const st = fx.userData.getSurfaceState();
  assert.ok('kind' in st && 'y' in st && 'maxRadius' in st);
  fx.userData.dispose();

  // AudioEngine Wave 2 cues & bankRate
  const audio = new AudioEngine();
  audio.setRotor({ active: true, speed: 0.8, bankRate: 4.5, altitude: 16 });
  for (const ev of ['radioComms', 'wingmateDoctrine', 'endlessDraft', 'perkPicked', 'visorToggle', 'radarDestroyed', 'flyby']) {
    assert.equal(audio.play(ev), false, `${ev} handled cleanly without AudioContext`);
  }
  audio.dispose();

  // Input KeyN, KeyB, Gamepad dual-stick & rumble
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevNavDesc = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevMatch = globalThis.matchMedia;
  const prevW = globalThis.innerWidth;
  const prevH = globalThis.innerHeight;
  try {
    const win = new EventTarget();
    const makeEl = () => Object.assign(new EventTarget(), {
      style: {},
      firstElementChild: { style: {} },
      setPointerCapture() {},
      hasPointerCapture() { return false; },
      releasePointerCapture() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
    });
    const canvas = makeEl();
    const stick = makeEl();
    globalThis.window = win;
    globalThis.innerWidth = 1280;
    globalThis.innerHeight = 720;
    globalThis.matchMedia = () => ({ matches: false });
    globalThis.document = {
      body: { classList: { toggle() {} } },
      querySelector: sel => (sel === '#touch-stick' ? stick : null)
    };
    let rumbleArgs = null;
    const mockPad = {
      connected: true,
      axes: [0.6, -0.4, 0.8, -0.5],
      buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 7 || i === 14, value: i === 7 || i === 14 ? 1 : 0 })),
      vibrationActuator: { playEffect: async (type, opts) => { rumbleArgs = { type, opts }; } }
    };
    Object.defineProperty(globalThis, 'navigator', {
      value: { getGamepads: () => [mockPad] },
      configurable: true
    });

    let visorCalls = 0;
    let doctrineCalls = 0;
    const input = new FlightInput(canvas, {
      onVisor: () => { visorCalls++; },
      onDoctrine: () => { doctrineCalls++; }
    });

    // Disabled input suppresses KeyN / KeyB
    const evNDisabled = new Event('keydown', { cancelable: true });
    evNDisabled.code = 'KeyN';
    win.dispatchEvent(evNDisabled);
    assert.equal(visorCalls, 0);

    input.setEnabled(true);
    const evN = new Event('keydown', { cancelable: true });
    evN.code = 'KeyN';
    win.dispatchEvent(evN);
    assert.equal(visorCalls, 1);

    const sampled = input.sample();
    assert.ok(sampled.moveX > 0.4, 'Gamepad left stick moveX sampled');
    assert.ok(sampled.gpAimActive && sampled.gpAimX > 0.6, 'Gamepad right stick aim sampled');
    assert.equal(sampled.firing, true, 'Gamepad trigger fires');
    assert.equal(sampled.wingmateDoctrine, true, 'Gamepad D-pad Left triggers wingmateDoctrine edge');
    assert.equal(doctrineCalls, 1);
    assert.equal(input.rumble(0.5, 0.3, 120), true);
    assert.equal(rumbleArgs?.type, 'dual-rumble');
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    if (prevNavDesc) Object.defineProperty(globalThis, 'navigator', prevNavDesc);
    else delete globalThis.navigator;
    globalThis.matchMedia = prevMatch;
    globalThis.innerWidth = prevW;
    globalThis.innerHeight = prevH;
  }
});

