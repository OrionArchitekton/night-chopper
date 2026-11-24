import test from 'node:test';
import assert from 'node:assert/strict';
import { RISK_MODIFIERS } from '../src/config.js';
import { FlightGame } from '../src/game.js';
import {
  cabinCapacityFor,
  stageTwistFor,
  bossDamageMultiplier,
  advanceRadioOrder,
  chooseRadioOrder,
  activeUrgentRescue
} from '../src/mission-overhaul.js';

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

test('cabinCapacityFor scales with aircraft, armor upgrade, and heavy_winch mod', () => {
  assert.equal(cabinCapacityFor('helicopter', { armor: 0 }, 'standard'), 4);
  assert.equal(cabinCapacityFor('helicopter', { armor: 2 }, 'standard'), 5);
  assert.equal(cabinCapacityFor('helicopter', { armor: 0 }, 'heavy_winch'), 5);
  assert.equal(cabinCapacityFor('airplane', { armor: 0 }, 'standard'), 4);
  assert.equal(cabinCapacityFor('airplane', { armor: 2 }, 'standard'), 5);
  assert.equal(cabinCapacityFor('airplane', { armor: 2 }, 'heavy_winch'), 6);
});

test('cabin full blocks additional pickups until RTB offload at Home Base and heals hull', () => {
  const g = new FlightGame({ stage: 3, aircraft: 'helicopter', missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.player.hp = 60;
  g.start();
  g.drainEvents();

  // Pick up 4 evacuees (base helicopter cabin capacity = 4)
  // Earned healing: first regular non-steady pickup heals 0 HP; 2-clean streak heals +8 HP
  g.rescues[0].progress = 0.999;
  Object.assign(g.player, { x: g.rescues[0].x, z: g.rescues[0].z, vx: 0, vz: 0, y: g.rescues[0].y + 6 });
  g.updateRescues(0.05);
  assert.equal(g.cargo, 1);
  assert.equal(g.player.hp, 60, 'first plain pickup grants 0 auto-heal in overhaul');

  g.rescues[1].progress = 0.999;
  g.player.windX = 0; g.player.windZ = 0;
  Object.assign(g.player, { x: g.rescues[1].x, z: g.rescues[1].z, vx: 0, vz: 0, y: g.rescues[1].y + 6 });
  g.updateRescues(0.05);
  assert.equal(g.cargo, 2);
  assert.equal(g.player.hp, 68, 'clean pickup streak of 2 earns +8 HP');

  g.rescues[2].progress = 0.999;
  Object.assign(g.player, { x: g.rescues[2].x, z: g.rescues[2].z, vx: 0, vz: 0, y: g.rescues[2].y + 6 });
  g.updateRescues(0.05);
  g.rescues[2].progress = 0.999;
  g.updateRescues(0.05);
  assert.equal(g.cargo, 4);
  assert.equal(g.cabinFull, true);
  assert.equal(g.target, g.mission.base, 'target switches to home base when cabin is full');

  // Attempt pickup #5 on shelter 3 while full -> blocked
  Object.assign(g.player, { x: g.rescues[3].x, z: g.rescues[3].z, vx: 0, vz: 0, y: g.rescues[3].y + 6 });
  assert.equal(g.hoverTarget, undefined);
  g.updateRescues(0.2);
  assert.equal(g.rescues[3].status, 'waiting');
  assert.equal(g.cargo, 4);

  // Return to Blue H base and hold to offload squad + repair
  Object.assign(g.player, { x: g.mission.base.x, z: g.mission.base.z, vx: 0, vz: 0, y: 12 });
  const hpBeforeOffload = g.player.hp;
  const ev = step(g, 1.3);
  assert.equal(g.cargo, 0);
  assert.equal(g.cabinFull, false);
  assert.equal(g.delivered, 4);
  assert.ok(g.player.hp > hpBeforeOffload, 'base offload restores hull');
  assert.ok(ev.some(e => e.type === 'delivery'));
});

test('zone locks across stages enforce destroying EW Jammer, Capacitor, and Radar or Low Cover bypass', () => {
  // Stage 0: Harbor Lights EW Jammer locks Rescue 02
  const g0 = new FlightGame({ stage: 0, missionOverhaul: true });
  g0.start();
  g0.drainEvents();
  const r2 = g0.rescues[1];
  assert.equal(g0.isRescueLocked(r2), true);
  assert.equal(g0.getRescueLock(r2).kind, 'jammer');
  const jammer = g0.enemies.find(e => e.type === 'jammer' && !e.dead);
  assert.ok(jammer);
  g0.hitEnemy(jammer, jammer.hp + 50);
  const ev0 = step(g0, 0.05);
  assert.equal(g0.isRescueLocked(r2), false);
  assert.ok(ev0.some(e => e.type === 'zoneUnlocked' && e.siteIndex === 1));

  // Every stage 0..9 initializes at least one zone lock on a non-final site
  for (let s = 0; s < 10; s++) {
    const gs = new FlightGame({ stage: s, missionOverhaul: true });
    assert.ok(gs.zoneLocks.length >= 1, `stage ${s} must initialize an active zone lock`);
  }

  // Stage 5: Dawn Citadel allows Low Cover (<12 m above ground) stealth bypass of Radar Barrier on site 4
  const g5 = new FlightGame({ stage: 5, missionOverhaul: true });
  g5.start();
  g5.drainEvents();
  const site5 = g5.rescues[4];
  g5.player.lowCover = false;
  assert.equal(g5.isRescueLocked(site5), true);
  g5.player.lowCover = true;
  assert.equal(g5.isRescueLocked(site5), false, 'low cover bypasses Dawn Citadel radar lock');
});

test('jammer hardens nearby enemies, jams radar within range, and flak attacks only above 24 m', () => {
  const g = new FlightGame({ stage: 3, missionOverhaul: true });
  g.enemies = [];
  g.zoneLocks = [];
  g.mapHazards = [];
  g.spawnClock = Infinity;
  g.player.invulnerable = Infinity;
  g.start();
  g.drainEvents();

  const jam = g.spawnEnemy(30, -20, 'jammer');
  const chaser = g.spawnEnemy(40, -20, 'chaser');
  const chaserHpBefore = chaser.hp;
  g.hitEnemy(chaser, 20);
  assert.equal(chaserHpBefore - chaser.hp, 15, 'jammer aura reduces incoming damage to 75%');

  Object.assign(g.player, { x: 35, z: -20, y: 18 });
  step(g, 0.1);
  assert.equal(g.player.jammedByDrone, true);
  assert.ok(g.radarJammed > 0);

  // Destroy jammer -> clears radar interference immediately
  g.hitEnemy(jam, jam.hp + 50);
  step(g, 0.1);
  assert.equal(g.player.jammedByDrone, false);

  // Flak ignores aircraft <= 24 m, spawns 'flak' hazard when > 24 m
  const flak = g.spawnEnemy(-10, -20, 'flak');
  Object.assign(g.player, { x: 0, z: -20, y: 18 });
  step(g, 2.5);
  assert.equal(g.hazards.filter(h => h.kind === 'flak').length, 0, 'flak does not target low flight');

  Object.assign(g.player, { x: 0, z: -20, y: 31 });
  const flakEvents = step(g, 3.0);
  assert.ok(g.hazards.some(h => h.kind === 'flak') || flakEvents.some(e => e.type === 'flakWarning'), 'flak fires above 24 m');
});

test('boss phase shifts at 60% and 30% HP deploy shield relay pylons and breaking them exposes boss', () => {
  const g = new FlightGame({ stage: 0, missionOverhaul: true });
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();

  const boss = g.spawnEnemy(35, -35, 'boss');
  assert.equal(bossDamageMultiplier(g, boss), 1);

  // Knock boss below 60% HP -> Phase 2 + 2 relay pylons
  g.hitEnemy(boss, Math.ceil(boss.maxHp * 0.45));
  const ev = g.drainEvents();
  const pylons = g.enemies.filter(e => !e.dead && e.type === 'pylon' && e.bossId === boss.id);
  assert.equal(pylons.length, 2);
  assert.equal(boss.phaseMilestone, 1);
  assert.ok(ev.some(e => e.type === 'bossPhaseShift'));
  assert.equal(bossDamageMultiplier(g, boss), 0.42);

  // Shatter both pylons -> clears mitigation and opens boss bonus damage window
  for (const p of pylons) g.hitEnemy(p, p.hp + 50);
  const clearEv = g.drainEvents();
  assert.equal(bossDamageMultiplier(g, boss), 1);
  assert.ok(boss.exposedUntil > g.time);
  assert.ok(clearEv.some(e => e.type === 'pylonsCleared'));
});

test('stage 4 Frostline icing accumulates above 24 m and Stage 8 whiteout squalls clear with flare', () => {
  const g4 = new FlightGame({ stage: 4, missionOverhaul: true });
  g4.enemies = [];
  g4.mapHazards = [];
  g4.zoneLocks = [];
  g4.spawnClock = Infinity;
  g4.player.invulnerable = Infinity;
  g4.start();
  g4.drainEvents();

  g4.player.y = 30;
  step(g4, 8);
  assert.ok(g4.player.icing > 0.2, 'wing ice accumulates above 24 m on Frostline');

  // Press Coolant [V] (suppress input) -> purges wing icing immediately
  step(g4, 0.1, { suppress: true });
  assert.equal(g4.player.icing, 0);

  // Stage 8 Polar Crown whiteout pulse + Radio Bonus Order reward
  const g8 = new FlightGame({ stage: 8, missionOverhaul: true });
  g8.enemies = [];
  g8.mapHazards = [];
  g8.zoneLocks = [];
  g8.spawnClock = Infinity;
  g8.player.invulnerable = Infinity;
  g8.start();
  g8.drainEvents();
  assert.equal(stageTwistFor(8).key, 'whiteout_pulses');

  g8.time = 25;
  step(g8, 0.1);
  assert.equal(g8.whiteoutState.phase, 'squall');
  step(g8, 0.1, { flare: true });
  assert.equal(g8.whiteoutState.phase, 'clear');

  g8.radioOrder = { kind: 'kill_jammer', title: 'RADIO ORDER', progress: 0, target: 1, reward: 350, status: 'active' };
  g8.player.rockets = 1;
  g8.player.hp = 50;
  advanceRadioOrder(g8, 'kill_jammer');
  assert.equal(g8.radioOrder.status, 'complete');
  assert.equal(g8.player.rockets, 2);
  assert.equal(g8.player.hp, 65);
});

test('interactive radio choice, Golden Hour calls, seeker pods, destructible links, and risk modifiers', () => {
  // Interactive radio choice via input Digit1/2 or UI selection
  const g = new FlightGame({ stage: 2, missionOverhaul: true, riskMod: 'blackout_comms' });
  assert.equal(g.scoreMult, RISK_MODIFIERS.blackout_comms.scoreMult);
  g.enemies = [];
  g.mapHazards = [];
  g.zoneLocks = [];
  g.spawnClock = Infinity;
  g.start();
  g.drainEvents();
  // blackout_comms adds an extra searchlight and widens jammer dome
  assert.ok(g.searchlights.length >= 2);
  const jam = g.spawnEnemy(20, -20, 'jammer');
  assert.equal(jam.jamRadius, 46);

  // Trigger interactive radio branch and pick option [1]
  g.time = 22.5;
  step(g, 0.1);
  const choice = g.radioChoice;
  assert.ok(choice && !choice.resolved);
  assert.equal(chooseRadioOrder(g, 1), true);
  assert.equal(choice.resolved, true);
  assert.ok(g.radioOrder && g.radioOrder.status === 'active');

  // Stage 2 Blackout Grid locks two sectors via capacitors
  const g2 = new FlightGame({ stage: 2, missionOverhaul: true });
  assert.equal(g2.zoneLocks.length, 2);

  // Stage 5 & 9 rim radars + Stage 7 dual firebreak states
  const g5 = new FlightGame({ stage: 5, missionOverhaul: true });
  assert.ok(g5.destructibles.filter(d => d.kind === 'radar').length >= 3);
  const g7 = new FlightGame({ stage: 7, missionOverhaul: true });
  assert.equal(g7.firebreakStates.length, 2);
  g7.start();
  const site0 = g7.rescues[g7.firebreakStates[0].siteIndex];
  Object.assign(g7.player, { x: site0.x, z: site0.z, y: site0.y + 6 });
  step(g7, 0.1, { suppress: true });
  assert.ok(g7.firebreakStates[0].cooledUntil > g7.time, 'Coolant [V] cools nearby firebreak');

  // Fuel chain-detonation destroys pursuers and awards chain bonus
  const gFuel = new FlightGame({ stage: 0, missionOverhaul: true });
  gFuel.enemies = [];
  gFuel.mapHazards = [];
  gFuel.zoneLocks = [];
  gFuel.start();
  gFuel.drainEvents();
  const fuel = gFuel.destructibles.find(d => d.kind === 'fuel');
  assert.ok(fuel);
  const chaser = gFuel.spawnEnemy(fuel.x + 8, fuel.z, 'chaser');
  const scoreBefore = gFuel.score;
  gFuel.detonateDestructible(fuel);
  assert.equal(chaser.dead, true);
  assert.ok(gFuel.score - scoreBefore >= 400);

  // Intact capacitor empowers boss relay pylons (1.4x HP)
  const gCap = new FlightGame({ stage: 0, missionOverhaul: true });
  gCap.enemies = [];
  gCap.mapHazards = [];
  gCap.zoneLocks = [];
  gCap.destructibles = [{ id: 99, kind: 'capacitor', x: 0, y: 10, z: 0, hp: 50, maxHp: 50, dead: false }];
  gCap.start();
  gCap.drainEvents();
  const boss = gCap.spawnEnemy(20, -20, 'boss');
  gCap.hitEnemy(boss, Math.ceil(boss.maxHp * 0.45));
  const phaseEv = gCap.drainEvents().find(e => e.type === 'bossPhaseShift');
  const pylon = gCap.enemies.find(e => e.type === 'pylon');
  assert.ok(pylon && pylon.maxHp === Math.round(55 * gCap.rules.enemyHealth * 1.4));
  assert.equal(phaseEv?.capacitorBoosted, true);

  // Seeker Pod spawns on hotExtraction start & Golden Hour activeUrgentRescue lookup works
  gCap.startHotExtraction();
  assert.ok(gCap.enemies.some(e => e.seekerPod && !e.dead));
  gCap.rescues[0].status = 'waiting';
  gCap.rescues[0].urgentUntil = gCap.time + 25;
  assert.equal(activeUrgentRescue(gCap), gCap.rescues[0]);
});

