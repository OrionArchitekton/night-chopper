import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS, DIFFICULTIES, DIFFICULTY_PROFILES, TACTICAL_MODS, WORLD } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import {
  hasBiomeBossSignature,
  biomeBossCue,
  openBossCoreWindow,
  clearBossTelegraph,
  updateBiomeBossTelegraph
} from '../src/boss-signatures.js';
import { createVfxManager } from '../src/vfx.js';
import { createFlightEffects } from '../src/flight-effects.js';
import { createAtmosphere } from '../src/atmosphere.js';
import { createMissionSkyMaterial } from '../src/mission-sky.js';
import { AudioEngine } from '../src/audio.js';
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
