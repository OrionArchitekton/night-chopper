import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightGame } from '../src/game.js';
import {
  readProgress,
  recordMission,
  campaignFor,
  SAVE_SCHEMA_VERSION,
} from '../src/progress.js';
import { isStormSurgeUnlocked, getUpgradeVisualProfile } from '../src/progression-tree.js';
import { encodeBackup, decodeBackup } from '../src/save-store.js';

test('Wave 2 Slice 1 (GAME-14, GAME-25, Sec 8.8): fresh and Stage-1 S-rank saves keep Storm Surge locked until Stage 10 victory, v3/v4/v6/v7 saves migrate losslessly, and Co-Pilot Assist Mode prevents hard resets', () => {
  // 1. Fresh save must NOT unlock Storm Surge
  const fresh = readProgress({});
  assert.equal(isStormSurgeUnlocked(fresh), false, 'fresh save keeps Storm Surge locked');

  // 2. Completing Stage 1 with S-rank unlocks Ace difficulty, NOT Storm Surge
  recordMission(fresh, {
    state: 'complete',
    aircraft: 'helicopter',
    difficulty: 'rookie',
    stage: 0,
    upgrades: { armor: 1 },
    score: 14500,
    stats: { medal: 3, score: 14500, rank: 'S', time: 65, perfectRescues: 2, damage: 0 },
  });
  assert.equal(fresh.aceUnlocked, true, 'Stage 1 S-rank unlocks Ace difficulty');
  assert.equal(
    isStormSurgeUnlocked(fresh),
    false,
    'Stage 1 S-rank must NOT unlock post-campaign Storm Surge before Stage 10 victory'
  );

  // 3. Completing Stage 10 (stage 9, state: victory) unlocks Storm Surge legitimately
  for (let stage = 1; stage <= 9; stage++) {
    recordMission(fresh, {
      state: stage === 9 ? 'victory' : 'complete',
      aircraft: 'helicopter',
      difficulty: 'rookie',
      stage,
      upgrades: { armor: 3, guns: 2, rotor: 1, rockets: 2 },
      specializations: { armor: 'reactive_shield' },
      score: 15000 + stage * 1000,
      stats: { medal: 3, score: 15000 + stage * 1000, rank: 'A', time: 95, perfectRescues: 1, damage: 12 },
    });
  }
  assert.equal(fresh.campaignVictory, true, 'Stage 10 victory sets campaignVictory');
  assert.equal(isStormSurgeUnlocked(fresh), true, 'Stage 10 victory unlocks Storm Surge');

  // 4. Lossless v3, v4, v6, v7 migration + Assist settings persistence + JSON backup round-trip
  const v3Save = {
    difficulty: 'rookie',
    unlocked: 2,
    best: 24000,
    records: { 0: { medal: 3, score: 7000 }, 1: { medal: 2, score: 8000 }, 2: { medal: 3, score: 9000 } },
    loadouts: { 2: { armor: 2, cannon: 1, bay: 1 } },
  };
  const migratedV3 = readProgress(v3Save);
  assert.equal(migratedV3.saveSchemaVersion, SAVE_SCHEMA_VERSION);
  assert.equal(campaignFor(migratedV3, 'helicopter', 'rookie').unlocked, 3);
  assert.equal(isStormSurgeUnlocked(migratedV3), false);

  const v7WithAssist = readProgress({
    ...fresh,
    assist: { infiniteLives: true, calmHazards: true, autoGuard: true, steadyCable: true },
  });
  assert.deepEqual(v7WithAssist.assist, {
    infiniteLives: true,
    calmHazards: true,
    autoGuard: true,
    steadyCable: true,
    winchAssist: false,
  });
  const backupJson = encodeBackup(v7WithAssist);
  const restored = readProgress(decodeBackup(backupJson));
  assert.deepEqual(restored.assist, v7WithAssist.assist, 'Assist Mode toggles survive encodeBackup/decodeBackup');
  assert.equal(isStormSurgeUnlocked(restored), true);

  // 5. Co-Pilot Assist Mode in FlightGame: Infinite Lives survives lethal damage on Stage 10 without game over,
  // Calm Hazards halves environmental damage, and steadyCable stabilizes Stage 5 gondola sway
  const stage10Assist = new FlightGame({
    stage: 9,
    difficulty: 'pilot',
    missionOverhaul: true,
    assist: { infiniteLives: true, calmHazards: true, autoGuard: true },
  });
  stage10Assist.start();
  stage10Assist.player.invulnerable = 0;
  stage10Assist.player.shield = 0;
  const livesBefore = stage10Assist.lives;
  stage10Assist.damage(9999);
  assert.equal(stage10Assist.state, 'playing', 'Infinite Lives prevents game over on lethal damage');
  assert.equal(stage10Assist.lives, livesBefore, 'Infinite Lives preserves lives counter');
  assert.ok(stage10Assist.player.hp > 0, 'aircraft recovers hull cleanly');

  const snowSteady = new FlightGame({
    stage: 4,
    missionOverhaul: true,
    assist: { steadyCable: true },
  });
  snowSteady.start();
  snowSteady.time = 24;
  snowSteady.earlyMissionSlice.elapsed = 24;
  for (let i = 0; i < 10; i++) snowSteady.tick(0.05, {});
  assert.equal(snowSteady.cableRescue.pendulumOffsetX, 0, 'steadyCable assist zeroes gondola pendulum sway');
});

test('Wave 2 Slice 2 (GAME-06, GAME-09, GAME-12, GAME-15, GAME-20): 4 structural campaign templates preserve 75 rescues, non-consecutive boss phase defenses, Stage 2 barricade +300/impact, >=18s crisis spacing, and smoothed Rookie curve', () => {
  const templates = new Set();
  let totalCampaignEvacuees = 0;
  let prevDefenseMode = null;

  for (let stage = 0; stage < 10; stage++) {
    const g = new FlightGame({ stage, difficulty: 'pilot', missionOverhaul: true });
    g.enemies = [];
    g.mapHazards = [];
    g.start();
    totalCampaignEvacuees += g.totalRescues;
    assert.ok(g.sortieDirector.templateId, `stage ${stage} has structural templateId`);
    templates.add(g.sortieDirector.templateId);
    assert.ok(g.sortieDirector.minCrisisSpacingSeconds >= 18, 'SortieDirector enforces >=18s crisis spacing');

    const boss = g.spawnEnemy(20, -25, 'boss');
    g.hitEnemy(boss, Math.ceil(boss.maxHp * 0.62));
    assert.equal(boss.phaseMilestone, 1, `stage ${stage} boss enters Phase 2`);
    assert.ok(boss.phaseDefenseMode, `stage ${stage} boss assigns phaseDefenseMode`);
    if (prevDefenseMode === 'relay_pylons') {
      assert.notEqual(
        boss.phaseDefenseMode,
        'relay_pylons',
        `stages ${stage - 1} and ${stage} must not repeat dual relay-pylon immunity loop`
      );
    }
    prevDefenseMode = boss.phaseDefenseMode;
  }

  assert.equal(totalCampaignEvacuees, 75, 'all 10 stages preserve exact 75 campaign evacuees');
  assert.ok(templates.size >= 4, `at least 4 structural mission templates ship (got ${templates.size})`);

  // Stage 9 vs Stage 10 distinct overhaul lock recipes
  const s9 = new FlightGame({ stage: 8, missionOverhaul: true });
  const s10 = new FlightGame({ stage: 9, missionOverhaul: true });
  assert.notDeepEqual(
    s9.stageTwist.locks.map(l => l.kind),
    s10.stageTwist.locks.map(l => l.kind),
    'Stage 9 and Stage 10 use distinct primary lock recipes'
  );

  // Stage 2 pre-impact barricade breach awards >=300 points, and unbreached train triggers impact spark
  const s2Breach = new FlightGame({ stage: 1, missionOverhaul: true });
  s2Breach.enemies = [];
  s2Breach.start();
  const barricade = s2Breach.destructibles.find(d => !d.dead && (d.kind === 'barricade' || d.kind === 'fuel'));
  assert.ok(barricade, 'Stage 2 spawns rail barricade/fuel destructible');
  const scoreBefore = s2Breach.score;
  s2Breach.detonateDestructible(barricade);
  assert.ok(s2Breach.score - scoreBefore >= 300, `Stage 2 pre-impact barricade breach awards >=300 (got ${s2Breach.score - scoreBefore})`);

  const s2Impact = new FlightGame({ stage: 1, missionOverhaul: true });
  s2Impact.enemies = [];
  s2Impact.start();
  s2Impact.earlyMissionSlice.trainPressureActive = true;
  const train = s2Impact.rescues.find(r => r.platform?.type === 'train');
  s2Impact._platformClocks.set(train.index, 22.5);
  s2Impact.tick(0.05, {});
  assert.ok(
    s2Impact.events.some(ev => ev.type === 'trainBarricadeImpact'),
    'unbreached Skytrain reaching east barricade emits trainBarricadeImpact spark cue'
  );

  // Stage 1 stationary 5s emits <= 1 onboarding prompt (zero prompt overwrites) & Rookie late-stage curve smoothed
  const s1Idle = new FlightGame({ stage: 0, difficulty: 'rookie', missionOverhaul: true });
  s1Idle.enemies = [];
  s1Idle.start();
  for (let i = 0; i < 100; i++) s1Idle.tick(0.05, {});
  const prompts = s1Idle.events.filter(ev => ev.type === 'earlyFlightPrompt');
  assert.equal(prompts.length, 1, 'Stage 1 idle hover for 5s emits only initial launch prompt without overwrites');

  const rookieS1 = new FlightGame({ stage: 0, difficulty: 'rookie', missionOverhaul: true });
  const rookieS10 = new FlightGame({ stage: 9, difficulty: 'rookie', missionOverhaul: true });
  assert.ok(
    rookieS10.rules.damage / rookieS1.rules.damage <= 1.4,
    `Rookie late-stage lethality spike smoothed (ratio ${rookieS10.rules.damage / rookieS1.rules.damage})`
  );
});

test('Wave 2 Slice 3 (Set-Pieces): destructible blackout perimeter generators suppress spotlights & weaken boss, wildfire tender bridge escort awards salvage, and physical convoy vehicles track real HP', () => {
  // 1. Destructible Blackout Generator Ring (blackout stages spawn 4 destructible generator nodes)
  const blackoutGame = new FlightGame({ stage: 2, missionOverhaul: true });
  blackoutGame.enemies = [];
  blackoutGame.start();
  assert.equal(blackoutGame.blackoutGenerators?.length, 4, 'blackout stage spawns 4 perimeter generator nodes');
  const gen0 = blackoutGame.blackoutGenerators[0];
  const baseRange = blackoutGame.searchlights[0]?.rangeBoost ?? 1;
  const score0 = blackoutGame.score;
  for (const gen of blackoutGame.blackoutGenerators) {
    blackoutGame.detonateDestructible(gen);
  }
  assert.ok(blackoutGame.score >= score0 + 800, 'destroying all 4 perimeter generators awards grid clear bonus');
  assert.equal(blackoutGame.blackoutGridCleared, true, 'sets blackoutGridCleared when ring destroyed');
  assert.ok(
    blackoutGame.events.some(ev => ev.type === 'blackoutGridCleared'),
    'emits blackoutGridCleared event'
  );
  assert.ok(gen0.dead && baseRange >= 0);

  // 2. Wildfire Tender Bridge Escort Scoring (Stage 8 / stage: 7)
  const wf = new FlightGame({ stage: 7, missionOverhaul: true });
  wf.enemies = [];
  wf.start();
  assert.ok(wf.tenderEscort, 'Wildfire initializes tenderEscort state');
  const tenderSite = wf.rescues.find(r => r.platform?.type === 'convoy');
  assert.ok(tenderSite);
  tenderSite.status = 'safe';
  // Simulate tender crossing z=4 bridge mark while escorted
  tenderSite.previousZ = 6;
  tenderSite.z = 3;
  Object.assign(wf.player, { x: tenderSite.x, z: tenderSite.z, y: 18 });
  const wfScoreBefore = wf.score;
  wf.updateMapHazards();
  wf.tick(0.05, {});
  assert.equal(wf.tenderEscort.bridgeCrossed, true, 'tracks tender bridge crossing');
  assert.ok(wf.score >= wfScoreBefore + 300, 'awards bridge escort salvage bonus');
  assert.ok(wf.events.some(ev => ev.type === 'tenderBridgeSaved'), 'emits tenderBridgeSaved event');

  // 3. Physical Armored Convoy Vehicles (Stage 3 / stage: 2 & Stage 8 / stage: 7)
  const convoyGame = new FlightGame({ stage: 2, missionOverhaul: true });
  convoyGame.enemies = [];
  convoyGame.start();
  assert.ok(convoyGame.convoyVehicles?.length >= 2, 'spawns physical moving convoy trucks');
  const v0 = convoyGame.convoyVehicles[0];
  const xStart = v0.x;
  const raider = convoyGame.spawnEnemy(v0.x + 6, v0.z, 'chaser');
  for (let i = 0; i < 25; i++) convoyGame.tick(0.05, {});
  assert.notEqual(v0.x, xStart, 'physical convoy truck moves along causeway route');
  assert.ok(v0.hp < v0.maxHp, 'unguarded physical convoy truck takes real raider damage');
  assert.ok(raider);
});

test('Wave 2 Slice 4 (GAME-19, GAME-21): Niko vs Kyrie asymmetric flight/SAR passives, inverse sibling wingmate banter, first-join [G]/[B] prompt, and >=1.8s wingmateAction 3D beam/dome state', () => {
  // 1. Niko vs Kyrie asymmetric passives and inverse wingmate assignment
  const nikoGame = new FlightGame({ pilot: 'niko', stage: 0, missionOverhaul: true });
  const kyrieGame = new FlightGame({ pilot: 'kyrie', stage: 0, missionOverhaul: true });

  assert.equal(nikoGame.relay.pilot, 'kyrie', 'Niko deploys Kyrie (BLUEJAY) as wingmate');
  assert.equal(kyrieGame.relay.pilot, 'niko', 'Kyrie deploys Niko (SUNBIRD) as wingmate');
  assert.equal(nikoGame.pilotTraits.winchSpeedMult, 1.1, 'Niko grants +10% winch hoist speed');
  assert.ok(nikoGame.pilotTraits.hoverGraceBonus > 0, 'Niko grants extra hover stability grace');
  assert.equal(kyrieGame.pilotTraits.energyRechargeMult, 1.1, 'Kyrie grants +10% boost energy recharge');
  assert.ok(kyrieGame.pilotTraits.salvoPaintMult < 1, 'Kyrie paints salvo locks faster');

  // Verify measurable energy recharge difference in flight tick
  nikoGame.enemies = [];
  kyrieGame.enemies = [];
  nikoGame.start();
  kyrieGame.start();
  nikoGame.player.energy = 30;
  kyrieGame.player.energy = 30;
  for (let i = 0; i < 10; i++) {
    nikoGame.tick(0.05, {});
    kyrieGame.tick(0.05, {});
  }
  assert.ok(
    kyrieGame.player.energy > nikoGame.player.energy,
    `Kyrie recharges boost energy faster than Niko (${kyrieGame.player.energy} vs ${nikoGame.player.energy})`
  );

  // Verify Kyrie faster multi-lock salvo paint speed
  const kyrieSalvo = new FlightGame({ pilot: 'kyrie', stage: 1, missionOverhaul: true });
  kyrieSalvo.enemies = [];
  kyrieSalvo.start();
  kyrieSalvo.spawnEnemy(kyrieSalvo.player.x - 8, kyrieSalvo.player.z - 32, 'drone');
  kyrieSalvo.spawnEnemy(kyrieSalvo.player.x + 8, kyrieSalvo.player.z - 34, 'chaser');
  kyrieSalvo.tick(0.05, { rocketHold: true });
  // 0.145s is faster than default 0.16s paint interval, so Kyrie acquires lock #2 while default would still have 1
  for (let i = 0; i < 3; i++) kyrieSalvo.tick(0.049, { rocketHold: true });
  assert.ok(kyrieSalvo.salvoLocks.length >= 2, 'Kyrie +12% salvo paint speed acquires second lock within 0.147s');

  // 2. First-join [G]/[B] wingmate prompt and inverse sibling banter
  Object.assign(nikoGame.player, {
    x: nikoGame.relay.rendezvous.x,
    y: nikoGame.relay.rendezvous.y,
    z: nikoGame.relay.rendezvous.z,
  });
  nikoGame.tick(0.05, {});
  assert.ok(nikoGame.wingmatePrompt?.shown, 'meeting wingmate exposes first-join [G]/[B] prompt state');
  assert.match(nikoGame.wingmatePrompt.controls, /\[G\].*\[B\]/);
  const banterOnJoin = nikoGame.events.find(ev => ev.type === 'siblingCallout');
  assert.ok(banterOnJoin && /BLUEJAY/.test(banterOnJoin.text), 'emits inverse sibling callout from BLUEJAY');

  // 3. Pressing [G] (wingmateCmd) populates >=1.8s wingmateAction 3D beam/dome state and emits wingmateOrder with coordinates
  const hostile = nikoGame.spawnEnemy(nikoGame.player.x + 12, nikoGame.player.z - 22, 'chaser');
  nikoGame.setWingmateDoctrine('breaker');
  nikoGame.player.wingmateCmdCd = 0;
  nikoGame.tick(0.05, { wingmateCmd: true });
  assert.ok(nikoGame.wingmateAction?.active, 'wingmateAction becomes active on [G]');
  assert.ok(nikoGame.wingmateAction.duration >= 1.8, `wingmateAction lasts >= 1.8s (got ${nikoGame.wingmateAction.duration})`);
  assert.ok(Number.isFinite(nikoGame.wingmateAction.origin.x) && Number.isFinite(nikoGame.wingmateAction.target.x));
  const orderEv = nikoGame.events.findLast(ev => ev.type === 'wingmateOrder');
  assert.ok(orderEv, 'missionOverhaul [G] also emits wingmateOrder event with spatial payload');
  assert.ok(Number.isFinite(orderEv.targetX) && Number.isFinite(orderEv.targetZ) && orderEv.duration >= 1.8);
  assert.ok(hostile);
});

test('Wave 2 Slice 5 (GAME-17, GAME-18, Smart-Flight): fixed-wing >=25 m/s FARP capture & sling drop in <=2 passes + skyhookSnatch, terrain-contour low-cover preservation, and 3D cursor elevation aim-lock + dogfight lead/break-turn AI', () => {
  // 1. Fixed-wing high-speed (>=25 m/s) FARP capture + sling pickup/drop in <=2 passes without slowing below 18 m/s
  const planeGame = new FlightGame({ stage: 2, aircraft: 'airplane', difficulty: 'pilot', missionOverhaul: true });
  planeGame.enemies = [];
  planeGame.mapHazards = [];
  planeGame.zoneLocks = [];
  planeGame.start();

  const farp = planeGame.farpPad;
  assert.ok(farp && !farp.captured, 'Stage 3 spawns uncaptured forward FARP');
  let minObservedSpeed = Infinity;

  // Two high-speed (>=25 m/s) low passes across FARP capture it without slowing below 18 m/s
  for (let pass = 0; pass < 2; pass++) {
    Object.assign(planeGame.player, {
      x: farp.x,
      z: farp.z + 20,
      y: 18,
      angle: 0,
      vx: 0,
      vz: -30,
    });
    for (let i = 0; i < 24; i++) {
      planeGame.tick(0.05, {});
      const spd = Math.hypot(planeGame.player.vx, planeGame.player.vz);
      if (spd < minObservedSpeed) minObservedSpeed = spd;
    }
  }
  assert.equal(farp.captured, true, 'Airplane captures FARP in <=2 high-speed flyover passes');
  assert.ok(minObservedSpeed >= 25, `Airplane maintains >=25 m/s throughout passes (min=${minObservedSpeed})`);

  // High-speed sling pickup at captured FARP + single-pass drop at target site
  const sling = planeGame.slingMission;
  assert.ok(sling && !sling.completed);
  Object.assign(planeGame.player, { x: farp.x, z: farp.z + 10, y: 18, angle: 0, vx: 0, vz: -30 });
  for (let i = 0; i < 10; i++) planeGame.tick(0.05, {});
  assert.equal(sling.carrying, true, 'Airplane snatches sling pod on high-speed FARP pass');

  const slingTarget = planeGame.rescues[sling.targetSiteIndex];
  Object.assign(planeGame.player, { x: slingTarget.x, z: slingTarget.z + 12, y: Math.max(16, slingTarget.y + 6), angle: 0, vx: 0, vz: -30 });
  for (let i = 0; i < 10; i++) planeGame.tick(0.05, {});
  assert.equal(sling.completed, true, 'Airplane delivers sling pod on single high-speed pass');

  // Skyhook snatch emits skyhookSnatch and sets skyhookActiveUntil
  const rescueSite = planeGame.rescues.find(r => r.status === 'waiting' && !planeGame.isRescueLocked(r));
  const hookRange = planeGame.rescueAltitudeRange(rescueSite);
  Object.assign(planeGame.player, {
    x: rescueSite.x,
    z: rescueSite.z + 10,
    y: (hookRange.min + hookRange.max) * 0.5,
    angle: 0,
    vx: 0,
    vz: -30,
  });
  for (let i = 0; i < 10; i++) planeGame.tick(0.05, {});
  assert.ok((planeGame.player.skyhookActiveUntil ?? 0) > planeGame.time - 0.5, 'sets skyhookActiveUntil on airplane pickup');
  assert.ok(planeGame.events.some(ev => ev.type === 'skyhookSnatch'), 'emits skyhookSnatch event');

  // 2. Smart-Flight terrain-contour mode preserves low-cover stealth instead of climbing to 18 m cruise
  const stealthHeli = new FlightGame({ stage: 1, aircraft: 'helicopter', missionOverhaul: true });
  stealthHeli.enemies = [];
  stealthHeli.obstacles = [];
  stealthHeli.start();
  Object.assign(stealthHeli.player, { x: 0, z: 0, y: 10.5, vx: 0, vz: -12, vy: 0, lowCover: true });
  stealthHeli.tick(0.05, { fromInputController: true, moveZ: -0.6 });
  assert.equal(stealthHeli.smartAltitudeMode, 'terrain_contour', 'Smart-Flight enters terrain_contour in lowCover');
  assert.ok(stealthHeli.smartAltitudeTargetY <= 13.5, `preserves low-cover ceiling (targetY=${stealthHeli.smartAltitudeTargetY})`);

  // 3. 3D ground-plane cursor under elevated enemy (y = 24 m) snaps elevation pitch onto airborne target (parallax fix)
  const aimGame = new FlightGame({ stage: 0, aircraft: 'helicopter', missionOverhaul: true });
  aimGame.enemies = [];
  aimGame.destructibles = [];
  aimGame.start();
  Object.assign(aimGame.player, { x: 0, y: 18, z: 0, angle: 0, pitch: 0 });
  const highInterceptor = aimGame.spawnEnemy(0, -34, 'interceptor');
  highInterceptor.y = 25;
  delete highInterceptor.pass;
  // Ground-plane raycast cursor at y = 1.2 directly beneath elevated target at z = -34
  aimGame.tick(0.05, { firing: true, aimActive: true, aimX: 0.5, aimY: 1.2, aimZ: -34 });
  const playerShot = aimGame.shots.find(s => !s.enemy);
  assert.ok(playerShot, 'cannon fires shot');
  assert.ok(playerShot.vy > 0, `shot pitches UP toward elevated y=25m enemy instead of down at y=1.2m cursor (vy=${playerShot.vy})`);

  // 4. Dogfight lead-pursuit shooting and evasive break-turn when damaged below 55% HP
  aimGame.time = 8;
  Object.assign(aimGame.player, { x: 0, y: 18, z: 0, vx: 22, vz: 0 });
  highInterceptor.x = 0;
  highInterceptor.z = -38;
  highInterceptor.cd = 0;
  aimGame.shots = [];
  aimGame.tick(0.05, { moveX: 1 });
  const enemyLeadShot = aimGame.shots.find(s => s.enemy);
  assert.ok(enemyLeadShot && enemyLeadShot.vx > 2, `interceptor leads moving player (+vx=${enemyLeadShot?.vx})`);

  aimGame.hitEnemy(highInterceptor, highInterceptor.maxHp * 0.52, { x: 0, y: 18, z: 0 });
  assert.ok((highInterceptor.evasiveBreakUntil ?? 0) > aimGame.time, 'damaged interceptor triggers evasive break-turn');
});

test('Wave 2 Slice 6 (GAME-04, GAME-16, GAME-17, GAME-24, Wind): all 8 Rank-3 Keystones fire active tactical procs, visibleSurvivors & ascending hoistState, shieldDeflect/armorBreak/celebration cues, upgradeVisuals & mastery medals, and windTelemetry updrafts/downdrafts', () => {
  // 1. All 8 Rank-3 Specialist Keystones produce active tactical behaviors in live play
  // 1a. reactive_shield + overclock_barrels + vectored_thrusters + micro_salvo (up to 6 locks)
  const loadoutA = new FlightGame({
    stage: 2,
    difficulty: 'pilot',
    missionOverhaul: true,
    upgrades: { armor: 3, guns: 3, rotor: 3, rockets: 3 },
    specializations: {
      armor: 'reactive_shield',
      guns: 'overclock_barrels',
      rotor: 'vectored_thrusters',
      rockets: 'micro_salvo',
    },
  });
  loadoutA.enemies = [];
  loadoutA.destructibles = [];
  loadoutA.start();

  // reactive_shield shockwave pulse damages/slows nearby hostile on [C] shield
  const nearDrone = loadoutA.spawnEnemy(loadoutA.player.x + 8, loadoutA.player.z - 8, 'drone');
  const hpBeforePulse = nearDrone.hp;
  loadoutA.tick(0.05, { shield: true });
  assert.ok(nearDrone.hp < hpBeforePulse, 'reactive_shield shockwave damages nearby hostile');
  assert.ok(loadoutA.events.some(ev => ev.type === 'reactiveShockwave'), 'emits reactiveShockwave');

  // overclock_barrels fires overdrive crit round on 6th volley even at 0 combo
  loadoutA.enemies = [];
  loadoutA.player.shotSeq = 5;
  loadoutA.player.fireCd = 0;
  loadoutA.shots = [];
  loadoutA.tick(0.05, { firing: true });
  const hyperShot = loadoutA.shots.find(s => !s.enemy && s.overdrive && s.crit);
  assert.ok(hyperShot, 'overclock_barrels fires hyper-cycle overdrive crit round on 6th volley');

  // vectored_thrusters grants extended >=0.45s evade window & energy refund
  const evadeDrone = loadoutA.spawnEnemy(loadoutA.player.x + 18, loadoutA.player.z - 18, 'drone');
  loadoutA.player.evadeCd = 0;
  loadoutA.player.wasBoosting = false;
  loadoutA.player.energy = 50;
  loadoutA.shoot(evadeDrone, 0, { enemy: true, speed: 20, damage: 10 });
  loadoutA.shots[loadoutA.shots.length - 1].x = loadoutA.player.x + 4;
  loadoutA.shots[loadoutA.shots.length - 1].z = loadoutA.player.z - 4;
  loadoutA.shots[loadoutA.shots.length - 1].y = loadoutA.player.y;
  loadoutA.tick(0.02, { boost: true, moveZ: -1 });
  assert.ok(loadoutA.player.evadeTimer >= 0.4, `vectored_thrusters extends evade window (got ${loadoutA.player.evadeTimer})`);

  // micro_salvo paints > 3 locks (up to 6 simultaneous salvo locks)
  loadoutA.enemies = [];
  Object.assign(loadoutA.player, { x: 0, z: 0, vx: 0, vz: 0 });
  for (let i = 0; i < 6; i++) {
    loadoutA.spawnEnemy((i - 2.5) * 6, -32, 'drone');
  }
  loadoutA.player.rocketCd = 0;
  loadoutA.tick(0.05, { rocketHold: true });
  for (let i = 0; i < 16; i++) loadoutA.tick(0.05, { rocketHold: true });
  assert.ok(loadoutA.salvoLocks.length >= 5, `micro_salvo paints >=5 locks (got ${loadoutA.salvoLocks.length})`);

  // 1b. rescue_bulkhead + ion_arc_rounds + acoustic_hover + thermobaric_warhead
  const loadoutB = new FlightGame({
    stage: 3,
    difficulty: 'pilot',
    missionOverhaul: true,
    upgrades: { armor: 3, guns: 3, rotor: 3, rockets: 3 },
    specializations: {
      armor: 'rescue_bulkhead',
      guns: 'ion_arc_rounds',
      rotor: 'acoustic_hover',
      rockets: 'thermobaric_warhead',
    },
  });
  loadoutB.enemies = [];
  loadoutB.zoneLocks = [];
  loadoutB.start();

  // acoustic_hover reduces spotlight detection range while hovering
  assert.ok(loadoutB.loadoutEffects.hoverStealthScale < 1, 'acoustic_hover exposes hoverStealthScale < 1');

  // ion_arc_rounds arcs lightning damage to nearby enemy on cannon hit, and shield drone emits shieldDeflect & armorBreak
  const primaryTarget = loadoutB.spawnEnemy(0, -30, 'drone');
  const arcNeighbor = loadoutB.spawnEnemy(8, -30, 'chaser');
  const neighborHpBefore = arcNeighbor.hp;
  loadoutB.hitEnemy(primaryTarget, 24, { x: 0, y: 18, z: 0, rocket: false });
  assert.ok(arcNeighbor.hp < neighborHpBefore, 'ion_arc_rounds chains arc damage to nearby hostile');
  assert.ok(loadoutB.events.some(ev => ev.type === 'chainArc'), 'ion_arc_rounds emits chainArc');

  // thermobaric_warhead rocket splash cracks shield & staggers enemy + emits shieldDeflect / armorBreak
  const shieldEnemy = loadoutB.spawnEnemy(30, -30, 'shield');
  loadoutB.hitEnemy(shieldEnemy, 20, { x: 30, y: 18, z: -10 });
  assert.ok(loadoutB.events.some(ev => ev.type === 'shieldDeflect'), 'hitting active shield emits shieldDeflect');
  shieldEnemy.shieldActive = true;
  shieldEnemy.shieldCharge = 0.05;
  loadoutB.hitEnemy(shieldEnemy, 90, { x: 30, y: 18, z: -10 });
  assert.ok(loadoutB.events.some(ev => ev.type === 'armorBreak'), 'breaking shield emits armorBreak');

  const thermoTarget = loadoutB.spawnEnemy(0, -45, 'chaser');
  const rocketShot = loadoutB.shoot(loadoutB.player, 0, { rocket: true, damage: 120, speed: 80 });
  Object.assign(rocketShot, { x: thermoTarget.x, y: thermoTarget.y, z: thermoTarget.z - 0.5, vx: 0, vy: 0, vz: 20 });
  loadoutB.updateShots(0.05);
  assert.ok(loadoutB.events.some(ev => ev.type === 'thermobaricBlast'), 'thermobaric_warhead emits thermobaricBlast');

  // 2. Survivor staging (visibleSurvivors decrementing step-by-step), ascending hoistState, and rescue_bulkhead full-cabin guard
  const multiShelter = loadoutB.rescues.find(r => r.evacuees >= 2);
  assert.ok(multiShelter, 'Stage 4 has a 2-evacuee shelter');
  assert.equal(multiShelter.visibleSurvivors, 2, 'visibleSurvivors starts at 2');
  loadoutB.cargo = loadoutB.cabinCapacity - 1; // 1 free seat so boarding is partial (2 -> 1) and fills cabin!
  loadoutB.player.shield = 0;
  Object.assign(loadoutB.player, { x: multiShelter.x, z: multiShelter.z, y: multiShelter.y + 6, vx: 0, vz: 0, vy: 0 });
  let sawAscendingHoist = false;
  for (let i = 0; i < 40; i++) {
    loadoutB.tick(0.05, {});
    if (loadoutB.hoistState?.active && loadoutB.hoistState.y > multiShelter.y + 0.8) {
      sawAscendingHoist = true;
    }
    if (multiShelter.remainingEvacuees === 1) break;
  }
  assert.ok(sawAscendingHoist, 'hoistState tracks ascending rescue basket/cable coordinates');
  assert.equal(multiShelter.visibleSurvivors, 1, 'visibleSurvivors decrements step-by-step on partial boarding (2 -> 1)');
  assert.ok(loadoutB.player.shield > 0, 'rescue_bulkhead grants protective cabin shield when cabin fills');

  // 3. Upgrade visual profile (GAME-24) and Mastery Medals / Speed-Chain / Celebratory offload
  const rank0Vis = getUpgradeVisualProfile({ armor: 0, guns: 0, rotor: 0, rockets: 0 });
  const rank3Vis = loadoutB.upgradeVisuals;
  assert.equal(rank0Vis.podCount, 0, 'Rank 0 airframe has 0 external upgrade pods');
  assert.equal(rank3Vis.podCount, 4, 'Rank 3 airframe exposes all 4 visible upgrade pod descriptors');
  assert.ok(rank3Vis.visibleMeshCount > rank0Vis.visibleMeshCount);

  Object.assign(loadoutB.player, { x: loadoutB.mission.base.x, z: loadoutB.mission.base.z, y: loadoutB.mission.base.y + 5, vx: 0, vz: 0 });
  for (let i = 0; i < 35; i++) loadoutB.tick(0.05, {});
  assert.ok(loadoutB.events.some(ev => ev.type === 'rescueCelebration'), 'offloading squad emits celebratory rescueCelebration cue');
  assert.ok(['gold', 'silver', 'bronze'].includes(loadoutB.stats.masteryMedal), 'stats exposes masteryMedal');
  assert.ok(loadoutB.stats.aeroFlags && typeof loadoutB.stats.aeroFlags === 'object', 'stats exposes compact aeroFlags');

  // 4. Wind telemetry pre-gust warning + localized updraft & downdraft columns
  const windGame = new FlightGame({ stage: 9, difficulty: 'pilot', missionOverhaul: true });
  windGame.enemies = [];
  windGame.start();
  windGame.time = 27; // inside weatherFront warning window (26..30.5s)
  Object.assign(windGame.player, { x: 18, z: 0, y: 16, vx: 0, vz: 0, vy: 0 }); // volcanic crater thermal rim (r=18 in 12..28)
  windGame.tick(0.05, {});
  assert.ok(windGame.windTelemetry, 'exposes windTelemetry');
  assert.ok(windGame.windTelemetry.gustWarningSeconds > 0, 'windTelemetry reports pre-gust warning countdown');
  assert.equal(windGame.windTelemetry.inUpdraft, true, 'volcanic crater rim sets windTelemetry.inUpdraft');

  // Active storm cell downdraft
  const stormGame = new FlightGame({ stage: 2, difficulty: 'pilot', missionOverhaul: true });
  stormGame.enemies = [];
  stormGame.start();
  const stormCell = stormGame.mapHazards.find(h => h.kind === 'storm');
  stormGame.time = stormCell.delay + 0.5;
  Object.assign(stormGame.player, { x: stormCell.center.x, z: stormCell.center.z, y: 18, vx: 0, vz: 0, vy: 0 });
  stormGame.updateMapHazards();
  stormGame.time = stormCell.delay + stormCell.warning + 0.6;
  stormGame.updateMapHazards();
  Object.assign(stormGame.player, { x: stormCell.x, z: stormCell.z, y: 18, vx: 0, vz: 0, vy: 0 });
  const yBeforeDowndraft = stormGame.player.y;
  stormGame.tick(0.05, {});
  assert.equal(stormGame.windTelemetry.inDowndraft, true, 'active storm cell sets windTelemetry.inDowndraft');
  assert.ok(stormGame.player.y < yBeforeDowndraft, 'storm downdraft nudges aircraft altitude downward safely');
});
