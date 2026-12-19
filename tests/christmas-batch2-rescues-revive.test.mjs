import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FlightGame } from '../src/game.js';
import { attachCoopToGame, stepCoopTick } from '../src/coop.js';
import { resolveServiceZoneForCraft, getSeatCargoCounts } from '../src/mission-expansion.js';
import { flightGuide } from '../src/flight-guide.js';
import { resolveMissionMechanicHudState } from '../src/hud-stage-mechanics.js';
import { rescueCue } from '../src/rescue-feedback.js';
import { updateViewLabels, drawViewRadar } from '../src/view-hud-radar.js';

const DT = 1 / 60;

function launchDual(opts = {}) {
  const g = new FlightGame({
    pilot: opts.pilot || 'niko',
    aircraft: opts.aircraft || 'helicopter',
    difficulty: opts.difficulty || 'rookie',
    stage: opts.stage ?? 0,
    missionOverhaul: true,
    urgentRescues: true,
    hotExtraction: true,
    assist: opts.assist || {},
  });
  g.start();
  attachCoopToGame(g, { mode: opts.mode || 'dual', autoFire: false });
  return g;
}

function place(p, x, z, y = 18) {
  Object.assign(p, { x, z, y, vx: 0, vy: 0, vz: 0, invulnerable: 0, shield: 0 });
}

test('Batch 2: unified service-zone check allows both helicopters at Harbor cutter and Home, rejects 23m, accepts 22m, and reserves hot exfil for Home', () => {
  assert.equal(typeof resolveServiceZoneForCraft, 'function', 'mission-expansion.js must export resolveServiceZoneForCraft');
  assert.equal(typeof getSeatCargoCounts, 'function', 'mission-expansion.js must export getSeatCargoCounts');

  const testOffload = (who, zoneKind, alt, hot = false) => {
    const g = launchDual();
    const r = g.rescues[0];
    const craft = who === 2 ? g.player2 : g.player;
    const pad = zoneKind === 'home' ? g.mission.base : g.extractionZones.forwardVessel;
    Object.assign(r, { status: 'aboard', remainingEvacuees: 0, p1Aboard: who === 1 ? 1 : 0, p2Aboard: who === 2 ? 1 : 0 });
    g.cargo = 1;
    g.player2.cargo = who === 2 ? 1 : 0;
    g.syncSarState();
    g.hotExtractionActive = hot;
    place(craft, pad.x, pad.z, alt);
    for (let i = 0; i < 180; i++) {
      g.updateRescues(DT);
      stepCoopTick(g, DT, {}, { phase: 'post' });
    }
    return g.delivered;
  };

  // Cutter and Home at 15m and 22m succeed for both P1 and P2
  assert.equal(testOffload(1, 'cutter', 15, false), 1, 'P1 must deliver at Harbor cutter at 15m');
  assert.equal(testOffload(2, 'cutter', 15, false), 1, 'P2 must deliver at Harbor cutter at 15m');
  assert.equal(testOffload(1, 'cutter', 22, false), 1, 'P1 must deliver at Harbor cutter at 22m');
  assert.equal(testOffload(2, 'cutter', 22, false), 1, 'P2 must deliver at Harbor cutter at 22m');
  assert.equal(testOffload(1, 'home', 22, false), 1, 'P1 must deliver at Home at 22m');
  assert.equal(testOffload(2, 'home', 22, false), 1, 'P2 must deliver at Home at 22m');

  // 23m rejected at both Home and Cutter for both P1 and P2
  assert.equal(testOffload(1, 'cutter', 23, false), 0, 'P1 must NOT deliver at 23m on cutter');
  assert.equal(testOffload(2, 'cutter', 23, false), 0, 'P2 must NOT deliver at 23m on cutter');
  assert.equal(testOffload(1, 'home', 23, false), 0, 'P1 must NOT deliver at 23m at Home');
  assert.equal(testOffload(2, 'home', 23, false), 0, 'P2 must NOT deliver at 23m at Home');

  // Hot extraction blocks Cutter for both P1 and P2, while allowing Home at <=22m
  assert.equal(testOffload(1, 'cutter', 15, true), 0, 'Hot extraction must block P1 offload at cutter');
  assert.equal(testOffload(2, 'cutter', 15, true), 0, 'Hot extraction must block P2 offload at cutter');
  assert.equal(testOffload(1, 'home', 22, true), 1, 'Hot extraction must allow P1 offload at Home at 22m');
  assert.equal(testOffload(2, 'home', 22, true), 1, 'Hot extraction must allow P2 offload at Home at 22m');
});

test('Batch 2: hot extraction stage card, flight guide, and blocked handoff reasons agree with 22m ceiling and partner cargo', () => {
  const g = launchDual();
  g.hotExtractionActive = true;
  g.hotExtractionTimer = 30;
  place(g.player, g.mission.base.x, g.mission.base.z, 23);

  const card = resolveMissionMechanicHudState(g);
  assert.ok(!/cutter/i.test(card.detail) && !/cutter/i.test(card.label),
    `Stage 1 card must not offer cutter during hot extraction: ${card.label} / ${card.detail}`);

  const guide = flightGuide(g);
  assert.ok(!/24\s*m/i.test(guide?.text || ''), `Flight guide must never advertise 24 m: ${guide?.text}`);

  // Blocked handoff altitude reason for P2 hovering at 25m over cutter with 1 crew
  const g2 = launchDual();
  const cutter = g2.extractionZones.forwardVessel;
  g2.cargo = 1;
  g2.player2.cargo = 1;
  place(g2.player2, cutter.x, cutter.z, 25);
  const z2 = resolveServiceZoneForCraft(g2, g2.player2, 'helicopter');
  assert.equal(z2.eligible, false);
  assert.equal(z2.blockedReason, 'altitude');
  assert.equal(z2.altitudeDelta, 3);
  const cueBlockedAlt = rescueCue(g2, null, false, g2.target);
  assert.match(`${cueBlockedAlt?.title || ''} ${cueBlockedAlt?.detail || ''}`, /BLUEJAY.*descend 3 m/i);

  // Blocked handoff partner-still-carrying reason during hot exfil when P2 is at Home with 0 cargo and P1 still carries 2
  const g3 = launchDual();
  g3.hotExtractionActive = true;
  g3.hotExtractionTimer = 25;
  g3.cargo = 2;
  g3.player2.cargo = 0;
  place(g3.player, 30, -20, 18);
  place(g3.player2, g3.mission.base.x, g3.mission.base.z, 15);
  const cuePartner = rescueCue(g3, null, false, g3.mission.base);
  assert.match(`${cuePartner?.title || ''} ${cuePartner?.detail || ''}`, /SUNBIRD.*still carrying 2/i);
});

test('Batch 2: split pickup from one shelter, one returning first, downed carrier, and mixed airplane/helicopter count every survivor exactly once', () => {
  // 1. Split pickup from a 2-evacuee shelter, P1 returns first, P2 gets downed then revived and delivers
  const g = launchDual({ stage: 5, difficulty: 'pilot' });
  const site = g.rescues.find(r => (r.evacuees || 1) >= 2 && !g.isRescueLocked(r)) || g.rescues[0];
  site.evacuees = 2;
  site.remainingEvacuees = 2;
  site.status = 'waiting';
  site.p1Aboard = 0;
  site.p2Aboard = 0;
  g.syncSarState();

  // P1 picks up 1st survivor from the shelter
  g.cargo = 0;
  g.player2.cargo = 0;
  place(g.player, site.x, site.z, (site.y ?? 2) + 7);
  place(g.player2, g.mission.base.x + 25, g.mission.base.z, 18);
  for (let i = 0; i < 180 && (site.p1Aboard || 0) < 1; i++) {
    g.updateRescues(DT);
    stepCoopTick(g, DT, {}, { phase: 'post' });
  }
  assert.equal(site.p1Aboard, 1, 'P1 must board 1st survivor');
  assert.equal(site.remainingEvacuees, 1, '1 survivor must remain at shelter');
  assert.deepEqual(getSeatCargoCounts(g), { p1: 1, p2: 0, total: 1 });

  // Move P1 away and let P2 board the 2nd survivor from the same shelter
  place(g.player, g.mission.base.x, g.mission.base.z, 16);
  place(g.player2, site.x, site.z, (site.y ?? 2) + 7);
  for (let i = 0; i < 180 && (site.p2Aboard || 0) < 1; i++) {
    stepCoopTick(g, DT, {}, { phase: 'post' });
  }
  assert.equal(site.p2Aboard, 1, 'P2 must board 2nd survivor from same shelter');
  assert.equal(site.remainingEvacuees, 0);
  assert.equal(site.status, 'aboard');
  assert.deepEqual(getSeatCargoCounts(g), { p1: 1, p2: 1, total: 2 });

  // P1 returns first and offloads its 1 passenger at Home
  for (let i = 0; i < 180 && g.delivered < 1; i++) {
    g.updateRescues(DT);
  }
  assert.equal(g.delivered, 1, 'P1 offload must deliver exactly 1');
  assert.deepEqual(getSeatCargoCounts(g), { p1: 0, p2: 1, total: 1 });
  assert.equal(site.status, 'aboard', 'Shelter stays aboard until P2 also delivers');

  // Down P2 while carrying its survivor -> survivor stays safely accounted on P2
  g.damage(9999, null, g.player2);
  assert.equal(g.player2.downed, true);
  assert.deepEqual(getSeatCargoCounts(g), { p1: 0, p2: 1, total: 1 });

  // P1 flies to downed P2 and revives after 1.8s hold
  place(g.player, g.player2.x + 3, g.player2.z, g.player2.y);
  for (let i = 0; i < 120 && g.player2.downed; i++) {
    stepCoopTick(g, DT, {}, { phase: 'post' });
  }
  assert.equal(g.player2.downed, false, 'P2 must revive');
  assert.deepEqual(getSeatCargoCounts(g), { p1: 0, p2: 1, total: 1 });

  // P2 delivers its passenger at Home -> total delivered = 2, site safe, cargo 0
  place(g.player2, g.mission.base.x, g.mission.base.z, 16);
  stepCoopTick(g, DT, {}, { phase: 'post' });
  assert.equal(g.delivered, 2, 'Total delivered across both seats must be exactly 2');
  assert.deepEqual(getSeatCargoCounts(g), { p1: 0, p2: 0, total: 0 });
  assert.equal(site.status, 'safe');

  // 2. Mixed aircraft run: P1 airplane + P2 helicopter
  const mix = launchDual({ aircraft: 'airplane', stage: 0 });
  const unlockedMix = mix.rescues.filter(r => !mix.isRescueLocked(r));
  const r0 = unlockedMix[0];
  const r1 = unlockedMix[1];
  assert.ok(r0 && r1, 'Expected two unlocked Harbor Lights rescues for mixed-aircraft test');
  // P1 airplane skyhooks r0
  place(mix.player, r0.x, r0.z, mix.pickupAltitude(r0));
  mix.player.vx = 25;
  mix.updateRescues(DT);
  assert.equal(r0.p1Aboard, 1, 'P1 airplane should skyhook r0');
  // P2 helicopter winches r1 (match moving boat if r1 is on boat) and delivers at Harbor cutter
  for (let i = 0; i < 120 && r1.status === 'waiting'; i++) {
    place(mix.player2, r1.x, r1.z, (r1.y ?? 2) + 8);
    mix.player2.vx = r1.vx || 0;
    mix.player2.vz = r1.vz || 0;
    stepCoopTick(mix, DT, {}, { phase: 'post' });
  }
  assert.equal(r1.p2Aboard, 1, 'P2 helicopter should winch r1');
  const cutter = mix.extractionZones.forwardVessel;
  place(mix.player2, cutter.x, cutter.z, 15);
  stepCoopTick(mix, DT, {}, { phase: 'post' });
  assert.equal(mix.delivered, 1, 'P2 helicopter should deliver r1 at Harbor cutter in mixed-aircraft run');
  // P1 airplane makes supply pass over Home Base to deliver r0
  place(mix.player, mix.mission.base.x, mix.mission.base.z, 16);
  mix.updateRescues(DT);
  assert.equal(mix.delivered, 2, 'P1 airplane should deliver r0 at Home Base -> 2 total delivered');
  assert.deepEqual(getSeatCargoCounts(mix), { p1: 0, p2: 0, total: 0 });
});

test('Batch 2: symmetric downed-pilot revive guidance, altitude correction, radar beacon, pointer, two-down respawn, and infinite lives', () => {
  // 1. P1 downed while P2 is far and at wrong altitude -> flightGuide + rescueCue + pointer + radar all track SUNBIRD!
  const g = launchDual({ difficulty: 'pilot' });
  place(g.player, 0, 0, 14);
  place(g.player2, 50, 0, 32); // 50m horiz, 18m higher than P1 (>10m vertical tolerance!)
  g.damage(9999, null, g.player);
  assert.equal(g.player.downed, true);

  const guideFar = flightGuide(g);
  assert.match(guideFar?.title || '', /REVIVE\s+SUNBIRD/i, `Expected REVIVE SUNBIRD title, got ${guideFar?.title}`);
  assert.match(`${guideFar?.title} ${guideFar?.text}`, /50\s*m/i, `Expected distance in guide: ${guideFar?.text}`);
  assert.match(guideFar?.text || '', /descend/i, `Expected altitude correction in guide: ${guideFar?.text}`);

  const cueFar = rescueCue(g, null, false, g.target);
  assert.match(cueFar?.title || '', /REVIVE\s+SUNBIRD/i);
  assert.match(cueFar?.detail || '', /descend/i);

  // Move P2 inside 13.5m horizontal but STILL 12m higher (>10m vertical tolerance) -> progress must NOT advance
  place(g.player2, 5, 0, 26);
  for (let i = 0; i < 30; i++) stepCoopTick(g, DT, {}, { phase: 'post' });
  assert.equal(g.player.reviveProgress, 0, 'Revive must respect 10m vertical tolerance');

  // Descend P2 within 10m vertical tolerance -> progress advances over 1.8s and recovers!
  place(g.player2, 5, 0, 18);
  for (let i = 0; i < 60; i++) stepCoopTick(g, DT, {}, { phase: 'post' });
  assert.ok(g.player.reviveProgress > 0.45 && g.player.reviveProgress < 0.7, 'Revive should be ~55% after 1.0s of 1.8s hold');
  const guideHold = flightGuide(g);
  assert.match(`${guideHold?.title} ${guideHold?.text}`, /%/, 'Revive guide must display hold percentage');
  for (let i = 0; i < 65; i++) stepCoopTick(g, DT, {}, { phase: 'post' });
  assert.equal(g.player.downed, false, 'P1 must recover after 1.8s hold');

  // After recovery, prior normal flight guidance restores (no lingering revive prompt!)
  const guideAfter = flightGuide(g);
  assert.ok(!/REVIVE/i.test(guideAfter?.title || ''), `Revive prompt must clear on recovery, got ${guideAfter?.title}`);

  // 2. Radar draws revive cross/ring for P1 when P1 is downed
  const gRad = launchDual({ difficulty: 'pilot' });
  place(gRad.player, 10, 10, 16);
  place(gRad.player2, -30, -20, 16);
  gRad.damage(9999, null, gRad.player);
  const strokeColors = [];
  const fakeCtx = {
    save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {},
    arc() {}, stroke() { strokeColors.push(this.strokeStyle); }, fill() {}, fillRect() {}, strokeRect() {}, fillText() {},
    drawImage() {}, clearRect() {},
    strokeStyle: '', fillStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '', globalAlpha: 1,
  };
  drawViewRadar({
    rctx: fakeCtx,
    radar: { width: 220, height: 174 },
    game: gRad,
    world: { obstacles: [], mapKind: 'harbor' },
    settings: { reduceMotion: true },
    time: 1,
  }, null);
  assert.ok(strokeColors.includes('#68ffba'), 'Radar must render green revive beacon cross/ring when P1 is downed');

  // 3. Two-down respawn spends 1 shared squad life and revives both cleanly at base
  const gBoth = launchDual({ difficulty: 'pilot' });
  const livesBefore = gBoth.lives;
  place(gBoth.player, 20, 20, 18);
  place(gBoth.player2, -20, -20, 18);
  gBoth.damage(9999, null, gBoth.player);
  assert.equal(gBoth.player.downed, true);
  assert.equal(gBoth.lives, livesBefore);
  gBoth.damage(9999, null, gBoth.player2);
  assert.equal(gBoth.lives, livesBefore - 1, 'Two-down must spend 1 shared squad life');
  assert.equal(gBoth.player.downed, false);
  assert.equal(gBoth.player2.downed, false);

  // 4. Infinite-lives assist auto-recovers immediately without downing either pilot
  const gInf = launchDual({ difficulty: 'pilot', assist: { infiniteLives: true } });
  const infLives = gInf.lives;
  place(gInf.player, 0, 0, 18);
  place(gInf.player2, 30, 0, 18);
  gInf.damage(9999, null, gInf.player);
  assert.equal(gInf.player.downed, false, 'infiniteLives must auto-recover P1 without entering downed state');
  assert.equal(gInf.player.hp, gInf.player.maxHp);
  assert.equal(gInf.lives, infLives);
  gInf.damage(9999, null, gInf.player2);
  assert.equal(gInf.player2.downed, false, 'infiniteLives must auto-recover P2 without entering downed state');
  assert.equal(gInf.player2.hp, gInf.player2.maxHp);
  assert.equal(gInf.lives, infLives);
});
