import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import { chooseRadioOrder } from '../src/mission-overhaul.js';
import { addAlert, bossEnvDamageMult, triggerWingmateActive, applyCoolantExpansion } from '../src/mission-expansion.js';

const DT = 1 / 60;

function step(g, seconds, input = {}) {
  const events = [];
  const ticks = Math.ceil(seconds / DT);
  for (let i = 0; i < ticks; i++) {
    g.tick(DT, input);
    events.push(...g.drainEvents());
  }
  return events;
}

test('Forward FARP Pad requires guard kills to capture, services mid-map offloads, and closes during hot extraction', () => {
  const g = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true });
  g.start();
  g.drainEvents();

  assert.ok(g.farpPad && !g.farpPad.captured);
  assert.equal(g.farpPad.guardIds.length, 2);

  const guards = g.enemies.filter(e => g.farpPad.guardIds.includes(e.id));
  assert.equal(guards.length, 2);

  for (const guard of guards) {
    g.hitEnemy(guard, guard.hp + 50);
  }
  const ev = g.drainEvents();
  assert.equal(g.farpPad.captured, true);
  assert.ok(ev.some(e => e.type === 'farpCaptured'));

  g.cargo = 2;
  g.rescues[0].status = 'rescued';
  g.rescues[1].status = 'rescued';
  g.player.hp = 65;
  Object.assign(g.player, { x: g.farpPad.x, z: g.farpPad.z, y: g.farpPad.y + 8, vx: 0, vz: 0 });
  assert.equal(g.target, g.farpPad);
  assert.equal(g.inBaseServiceZone, true);

  step(g, 1.4);
  assert.equal(g.cargo, 0);
  assert.ok(g.player.hp > 65, 'captured FARP repairs hull on offload');

  g.hotExtractionActive = true;
  assert.equal(g.inBaseServiceZone, false);
});

test('Reverse Sling-Load Supply Run loads at base/FARP and clears target zone lock + boosts stats', () => {
  const g = new FlightGame({ stage: 1, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = g.enemies.filter(e => !e.dead);
  g.mapHazards = [];
  g.start();
  g.drainEvents();

  const sling = g.slingMission;
  assert.ok(sling && sling.active && !sling.carrying);

  Object.assign(g.player, { x: g.mission.base.x, z: g.mission.base.z, y: 16, vx: 0, vz: 0 });
  const loadEv = step(g, 0.1);
  assert.equal(sling.carrying, true);
  assert.ok(loadEv.some(e => e.type === 'slingLoaded'));

  // Attach a real non-boss zone lock backed by an intact capacitor so clearExpiredZoneLocks preserves it until sling delivery
  g.destructibles.push({ id: 9999, kind: 'capacitor', x: 90, y: 10, z: 90, hp: 50, maxHp: 50, dead: false });
  g.zoneLocks = [{ siteIndex: sling.targetSiteIndex, kind: 'capacitor', label: 'POWER LOCK', targetIds: [9999] }];
  g.player.hp = 50;
  g.player.rockets = 0;
  const site = g.rescues[sling.targetSiteIndex];
  Object.assign(g.player, { x: site.x, z: site.z, y: site.y + 8, vx: 0, vz: 0 });
  const scoreBefore = g.score;
  const delivEv = step(g, 0.1);

  assert.equal(sling.completed, true);
  assert.equal(sling.carrying, false);
  assert.ok(g.score >= scoreBefore + 400);
  assert.equal(g.player.hp, 62);
  assert.equal(g.player.rockets, 1);
  assert.equal(g.zoneLocks.length, 0);
  assert.ok(delivEv.some(e => e.type === 'slingDelivered'));
});

test('Moving vehicle escort defense defends against raiders or stalls vehicle for 10s when HP reaches 0', () => {
  const g = new FlightGame({ stage: 1, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();

  const ed = g.escortDefense;
  assert.ok(ed && !ed.triggered);

  g.time = 21;
  const startEv = step(g, 0.1);
  assert.equal(ed.active, true);
  assert.equal(ed.raiderIds.length, 2);
  assert.ok(startEv.some(e => e.type === 'escortStarted'));

  ed.hp = 0;
  const stallEv = step(g, 0.1);
  assert.equal(ed.active, false);
  assert.equal(ed.completed, true);
  assert.ok(stallEv.some(e => e.type === 'escortStalled'));
  const escortSite = g.rescues[ed.siteIndex];
  const xBefore = escortSite.x;
  const zBefore = escortSite.z;
  g.updateMovingRescues(0.5);
  assert.equal(escortSite.x, xBefore);
  assert.equal(escortSite.z, zBefore);

  const gWin = new FlightGame({ stage: 1, aircraft: 'helicopter', missionOverhaul: true });
  gWin.enemies = [];
  gWin.mapHazards = [];
  gWin.zoneLocks = [];
  gWin.spawnClock = Infinity;
  gWin.start();
  gWin.drainEvents();
  gWin.time = 21;
  step(gWin, 0.1);
  gWin.player.rockets = 1;
  const raiders = gWin.enemies.filter(e => gWin.escortDefense.raiderIds.includes(e.id));
  for (const r of raiders) gWin.hitEnemy(r, r.hp + 50);
  const clearEv = step(gWin, 0.1);
  assert.equal(gWin.escortDefense.completed, true);
  assert.equal(gWin.player.rockets, 2);
  assert.ok(clearEv.some(e => e.type === 'escortCleared'));
});

test('3-Tier Sector Alert spawns Tier 2 dropship with intercept bonus and Tier 3 artillery barrage', () => {
  const g = new FlightGame({ stage: 3, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();

  // Pushing alert past 40 enters Tier 2 and spawns armored dropship
  addAlert(g, 45, 'test');
  const t2Ev = g.drainEvents();
  assert.equal(g.alertTier, 2);
  const ship = g.enemies.find(e => e.type === 'dropship' && !e.dead);
  assert.ok(ship, 'Tier 2 alert spawns a dropship');
  assert.ok(t2Ev.some(e => e.type === 'dropshipInbound'));

  // Intercepting dropship awards +350 and +1 rocket
  g.player.rockets = 1;
  const scoreBefore = g.score;
  g.hitEnemy(ship, ship.hp + 50);
  const intEv = g.drainEvents();
  assert.ok(g.score >= scoreBefore + 350);
  assert.equal(g.player.rockets, 2);
  assert.ok(intEv.some(e => e.type === 'dropshipIntercepted'));

  // Pushing alert past 85 triggers Tier 3 Lockdown Barrage in open flight and resets alert to 15
  Object.assign(g.player, { x: 0, z: -20, y: 18, vx: 0, vz: 0 });
  addAlert(g, 50, 'test');
  const t3Ev = g.drainEvents();
  assert.ok(t3Ev.some(e => e.type === 'alertLockdown'));
  assert.ok(g.hazards.some(h => h.kind === 'barrage'));
  assert.equal(g.alertTier, 1);
  assert.ok(g.alertLevel <= 20);
});

test('Capturable Sensor Beacons hack in 1.5s, clear SAM locks & jam, and reduce Alert by 20', () => {
  const g = new FlightGame({ stage: 3, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();

  const beacon = g.sensorBeacons[0];
  assert.ok(beacon && !beacon.hacked);
  g.alertLevel = 35;
  g.samLock = 0.85;
  g.radarJammed = 5;
  Object.assign(g.player, { x: beacon.x, z: beacon.z, y: 18, vx: 0, vz: 0 });
  const ev = step(g, 1.65);

  assert.equal(beacon.hacked, true);
  assert.equal(g.samLock, 0);
  assert.equal(g.radarJammed, 0);
  assert.ok(g.radarSuppressedTimer >= 12);
  assert.ok(g.alertLevel <= 15);
  assert.ok(ev.some(e => e.type === 'beaconHacked'));
});

test('Altitude-shifting weather spawns high_lightning (>22 m) and low_haze (<18 m) energy hazards', () => {
  const g = new FlightGame({ stage: 3, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();

  g.time = 29;
  g.player.y = 26;
  g.player.energy = 80;
  const ev = step(g, 3.0);
  assert.equal(g.altWeatherShift.mode, 'active');
  assert.equal(g.altWeatherShift.hazard, 'high_lightning');
  assert.ok(ev.some(e => e.type === 'altWeatherShift'));
  assert.ok(g.player.energy < 80, 'high_lightning drains boost energy above 22 m');
  assert.ok(g.hazards.some(h => h.kind === 'storm'));

  g.altWeatherShift.mode = 'clear';
  g.altWeatherShift.nextAt = g.time;
  Object.assign(g.player, { x: 0, z: -20, y: 14, vx: 0, vz: 0 });
  g.player.energy = 80;
  step(g, 1.5);
  assert.equal(g.altWeatherShift.hazard, 'low_haze');
  assert.ok(g.player.energy < 80, 'low_haze drains boost energy below 18 m');
});

test('Wingmate [G] doctrine actives in missionOverhaul: Escort PD dome, Breaker salvo, Pathfinder flare corridor', () => {
  // Stage 1 (Neon Crossing) spawns wingmate relay
  const g = new FlightGame({ stage: 1, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();

  assert.ok(g.relay, 'Stage 1 initializes wingmate relay');
  g.relay.phase = 'active';
  g.relay.pose = { x: g.player.x + 8, y: g.player.y, z: g.player.z, angle: 0 };

  // 1. Escort PD Dome intercepts enemy projectiles within 18 m
  g.wingmateDoctrine = 'escort';
  g.shots.push({ id: 777, enemy: true, sam: true, x: g.player.x + 10, y: g.player.y, z: g.player.z, vx: 0, vy: 0, vz: 0, speed: 30, damage: 12, life: 5 });
  const esc = triggerWingmateActive(g);
  assert.equal(esc.doctrine, 'escort');
  assert.ok(g.relay.pdShieldUntil > g.time);
  assert.equal(g.shots.find(s => s.id === 777).dead, true);

  // 2. Breaker fires 2 homing rockets (damage: 65) at nearest hostile
  g.wingmateDoctrine = 'breaker';
  const target = g.spawnEnemy(g.player.x + 20, g.player.z - 20, 'chaser');
  const shotsBefore = g.shots.length;
  triggerWingmateActive(g);
  const newShots = g.shots.slice(shotsBefore);
  assert.equal(newShots.length, 2);
  assert.ok(newShots.every(s => s.rocket && s.damage === 65 && s.homing === target.id));

  // 3. Pathfinder clears icing, radar jam, searchlight spot, and whiteout squall
  g.wingmateDoctrine = 'pathfinder';
  g.player.icing = 0.8;
  g.player.spotted = 2;
  g.radarJammed = 4;
  g.whiteoutState = { phase: 'squall', remaining: 10 };
  triggerWingmateActive(g);
  assert.equal(g.player.icing, 0);
  assert.equal(g.player.spotted, 0);
  assert.equal(g.radarJammed, 0);
  assert.equal(g.whiteoutState.phase, 'clear');
});

test('Biome boss environmental hooks: Firebrand coolant stagger, Borealis Phase 2+ freeze ceiling, Blackout Phase 2+ radar dim', () => {
  const gFire = new FlightGame({ stage: 9, aircraft: 'helicopter', missionOverhaul: true });
  gFire.enemies = [];
  gFire.mapHazards = [];
  gFire.zoneLocks = [];
  gFire.start();
  gFire.drainEvents();
  const vBoss = gFire.spawnEnemy(20, -20, 'boss');
  vBoss.name = 'Tempest';
  assert.equal(bossEnvDamageMult(gFire, vBoss), 0.75);
  Object.assign(gFire.player, { x: vBoss.x + 5, z: vBoss.z, y: vBoss.y });
  assert.equal(applyCoolantExpansion(gFire, 24), true);
  assert.equal(bossEnvDamageMult(gFire, vBoss), 1.35);

  const gIce = new FlightGame({ stage: 8, aircraft: 'helicopter', missionOverhaul: true });
  gIce.enemies = [];
  gIce.mapHazards = [];
  gIce.zoneLocks = [];
  gIce.start();
  const bBoss = gIce.spawnEnemy(20, -20, 'boss');
  bBoss.name = 'Borealis';
  bBoss.phase = 1;
  gIce.player.y = 27;
  gIce.player.icing = 0;
  step(gIce, 3.0);
  assert.ok(gIce.player.icing > 0.2, 'Borealis Phase 2+ builds frost above 23 m');

  const gBlk = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true });
  gBlk.enemies = [];
  gBlk.mapHazards = [];
  gBlk.zoneLocks = [];
  gBlk.destructibles = [];
  gBlk.sensorBeacons = [];
  gBlk.start();
  const blkBoss = gBlk.spawnEnemy(30, -30, 'boss');
  blkBoss.name = 'Blackout';
  blkBoss.phase = 1;
  gBlk.player.flareActive = 0;
  step(gBlk, 0.2);
  assert.equal(gBlk.blackoutRadarDim, true);
});

test('Hot Extraction 2.2s touchdown hold, High-Stakes Carry Streak, and Radio Dispatch bonus_spotter & supply_crate', () => {
  const g = new FlightGame({ stage: 2, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();

  g.cargo = g.cabinCapacity;
  g.rescues[0].status = 'rescued';
  g.rescues[1].status = 'rescued';
  g.baseProgress = 1;
  const scoreBefore = g.score;
  g.deliverCargo();
  const offEv = g.drainEvents();
  assert.equal(g.highStakesStreak, 1);
  assert.ok(g.score >= scoreBefore + 200);
  assert.ok(offEv.some(e => e.type === 'streakBonus'));

  g.cargo = 1;
  g.player.invulnerable = 0;
  g.damage(10);
  assert.equal(g.highStakesStreak, 0);

  g.time = 22.5;
  step(g, 0.1);
  assert.ok(g.radioChoice && !g.radioChoice.resolved);

  g.radioChoice = {
    options: [
      { kind: 'supply_crate', title: 'SECURE SUPPLY CRATE', target: 1, reward: 350 },
      { kind: 'bonus_spotter', title: 'RESCUE DOWNED SPOTTER', target: 1, reward: 600 }
    ],
    resolved: false
  };
  chooseRadioOrder(g, 0);
  assert.equal(g.supplyCrates.length, 1);
  const crate = g.supplyCrates[0];
  Object.assign(g.player, { x: crate.x, z: crate.z, y: crate.y, hp: 50, rockets: 0 });
  const cEv = step(g, 0.1);
  assert.equal(g.player.hp, 95);
  assert.ok(g.player.rockets >= 2);
  assert.equal(g.radioOrder.status, 'complete');
  assert.ok(cEv.some(e => e.type === 'supplyCrate'));

  g.radioChoice = {
    options: [
      { kind: 'supply_crate', title: 'SECURE SUPPLY CRATE', target: 1, reward: 350 },
      { kind: 'bonus_spotter', title: 'RESCUE DOWNED SPOTTER', target: 1, reward: 600 }
    ],
    resolved: false
  };
  chooseRadioOrder(g, 1);
  assert.ok(g.bonusSpotter && g.bonusSpotter.status === 'waiting');
  g.bonusSpotter.progress = 0.99;
  Object.assign(g.player, { x: g.bonusSpotter.x, z: g.bonusSpotter.z, y: g.bonusSpotter.y + 6, vx: 0, vz: 0 });
  const sEv = step(g, 0.2);
  assert.equal(g.bonusSpotter.status, 'safe');
  assert.equal(g.bossShieldStripped, true);
  assert.ok(sEv.some(e => e.type === 'spotterSaved'));

  const boss = g.spawnEnemy(35, -35, 'boss');
  g.hitEnemy(boss, Math.ceil(boss.maxHp * 0.45));
  const phasePylons = g.enemies.filter(e => !e.dead && e.type === 'pylon' && e.bossId === boss.id);
  assert.equal(phasePylons.length, 0, 'Phase 1 shield relay pylons were pre-stripped by downed spotter');

  boss.dead = true;
  g.bossDefeated = true;
  g.rescues.forEach(r => { r.status = 'aboard'; });
  g.cargo = g.rescues.length;
  g.hotExtractionActive = true;
  g.hotExtractionTimer = 45;
  g.baseProgress = 0;
  Object.assign(g.player, { x: g.mission.base.x, z: g.mission.base.z, y: 12, vx: 0, vz: 0 });
  step(g, 1.1);
  assert.notEqual(g.state, 'complete', 'Hot extraction should not finish in 1.1s (requires 2.2s hold)');
  step(g, 1.3);
  assert.equal(g.state, 'complete', 'Hot extraction finishes after 2.2s hold on Home Base');
});
