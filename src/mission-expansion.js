import { WORLD, PILOTS, clamp, dist, rng } from './config.js';
import { airDistance, elevationTo } from './air-combat.js';
import { samplePlatform } from './mission-dynamics.js';
import { isBorealisEmpClimbWindow } from './missions/missions-late.js';
import { canStartOptionalCrisis, markOptionalCrisisStarted } from './sortie-director.js';

const angleTo = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z));

function findClearPadPoint(game, candidates, minBaseDist = 55) {
  for (const [cx, cz] of candidates) {
    const x = clamp(cx, WORLD.minX + 16, WORLD.maxX - 16);
    const z = clamp(cz, WORLD.minZ + 16, WORLD.maxZ - 16);
    if (dist({ x, z }, game.mission.base) < minBaseDist) continue;
    if (game.rescues.some(r => dist({ x, z }, r) < 15)) continue;
    if (game.isBlocked(x, z, 5.5, 16)) continue;
    return { x, z, y: Math.max(1.2, game.altitudeLimits(x, z, 18, 0).surface || 1.2) };
  }
  const fallback = candidates[0] || [42, -42];
  const fx = clamp(fallback[0], WORLD.minX + 18, WORLD.maxX - 18);
  const fz = clamp(fallback[1], WORLD.minZ + 18, WORLD.maxZ - 18);
  return { x: fx, z: fz, y: Math.max(1.2, game.altitudeLimits(fx, fz, 18, 0).surface || 1.2) };
}

function safeSpawnOffset(game, cx, cz, radius = 14) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = clamp(cx + Math.cos(a) * radius, WORLD.minX + 10, WORLD.maxX - 10);
    const z = clamp(cz + Math.sin(a) * radius, WORLD.minZ + 10, WORLD.maxZ - 10);
    if (!game.isBlocked(x, z, 3.2, 18) && dist({ x, z }, game.player) > 18) return { x, z };
  }
  return { x: clamp(cx + 8, WORLD.minX + 12, WORLD.maxX - 12), z: clamp(cz - 8, WORLD.minZ + 12, WORLD.maxZ - 12) };
}

export function initStageExpansion(game) {
  game.alertLevel = 0;
  game.alertTier = 1;
  game.alertCooldownUntil = 0;
  game.alertPassiveTick = 0;
  game.highStakesStreak = 0;
  game.farpPad = null;
  game.slingMission = null;
  game.escortDefense = null;
  game.sensorBeacons = [];
  game.altWeatherShift = null;
  game.supplyCrates = [];
  game.commsRevealUntil = 0;
  game.blackoutRadarDim = false;
  game.bossShieldStripped = false;
  game.bonusSpotter = null;
  game.blackoutGenerators = [];
  game.blackoutGridCleared = false;
  game.convoyVehicles = [];
  game.tenderEscort = game.stage === 7 ? { active: true, bridgeCrossed: false, phase: 'pending', integrity: 100 } : null;
  game._expansionRandom = rng(941 + game.stage * 53);

  if (!game.missionOverhaul || game.endless) return;

  // Blackout Perimeter Generator Ring (Stage 3 Afterlight & blackout mutators)
  if (game.stage === 2 || game.mutator === 'blackout_grid') {
    const genAngles = [0.42, 1.99, 3.56, 5.13];
    for (let i = 0; i < genAngles.length; i++) {
      const a = genAngles[i];
      const pt = safeSpawnOffset(game, Math.cos(a) * 46, Math.sin(a) * 42, 10);
      const gen = {
        id: game.nextId++,
        kind: 'generator',
        ringIndex: i,
        x: pt.x,
        y: 16.5,
        z: pt.z,
        r: 2.5,
        dead: false,
      };
      game.blackoutGenerators.push(gen);
      game.destructibles.push(gen);
    }
  }

  // Physical Armored Convoy Vehicles on convoy stages
  const convoySite = game.rescues.find(r => r.platform?.type === 'convoy');
  if (convoySite?.platform) {
    for (let slot = 0; slot < 2; slot++) {
      const startPt = convoySite.platform.path?.[0] || convoySite;
      game.convoyVehicles.push({
        id: game.nextId++,
        slot,
        siteIndex: convoySite.index,
        x: startPt.x - slot * 6,
        y: convoySite.y ?? 3.2,
        z: startPt.z,
        vx: 0,
        vz: 0,
        hp: 100,
        maxHp: 100,
        intact: true,
        salvageAwarded: false,
      });
    }
  }

  // 1. Capturable Forward FARP Pad (Stages >= 2)
  if (game.stage >= 2) {
    const padCandidates = [
      [-game.mission.base.x * 0.72, -Math.max(24, Math.abs(game.mission.base.z) * 0.55)],
      [54, -46], [-54, -44], [46, 36], [-46, 36]
    ];
    const padPos = findClearPadPoint(game, padCandidates, 52);
    const g1Pos = safeSpawnOffset(game, padPos.x, padPos.z, 11);
    const g2Pos = safeSpawnOffset(game, padPos.x - 9, padPos.z + 9, 14);
    const turret = game.spawnEnemy(g1Pos.x, g1Pos.z, game.stage >= 4 ? 'flak' : 'sam');
    const wing = game.spawnEnemy(g2Pos.x, g2Pos.z, 'chaser');
    game.farpPad = {
      id: game.nextId++,
      x: padPos.x,
      y: padPos.y,
      z: padPos.z,
      radius: game.aircraft === 'airplane' ? 12 : 9.5,
      captured: false,
      guardIds: [turret.id, wing.id],
      guardKills: 0
    };
  }

  // 2. Reverse Sling-Load Supply Run (Stages >= 1)
  if (game.stage >= 1 && game.rescues.length >= 2) {
    const finalIndex = game.rescues.length - 1;
    const targetSite = game.rescues.find(r => r.index < finalIndex && !r.platform && r.index !== game.urgentSiteIndex)
      || game.rescues.find(r => r.index < finalIndex)
      || game.rescues[0];
    if (targetSite) {
      const kind = ['snow', 'glacier'].includes(game.mission.mapKind) ? 'cryo'
        : ['wildfire', 'volcano'].includes(game.mission.mapKind) ? 'retardant' : 'generator';
      const spawnY = Number.isFinite(game.player?.y) ? game.player.y : 18;
      game.slingMission = {
        active: true,
        carrying: false,
        completed: false,
        departedBase: false,
        spawnY,
        targetSiteIndex: targetSite.index,
        kind,
        radius: 10.5,
        podPose: {
          active: false,
          kind,
          x: game.mission.base.x,
          y: Math.max(0.5, (game.mission.base.y ?? 1.5) + 0.6),
          z: game.mission.base.z,
          angleX: 0,
          angleZ: 0,
          cableLength: 4.2
        }
      };
    }
  }

  // 3. Moving Vehicle Escort Defense descriptor (Stages with moving rescue vehicles)
  const escortSite = game.rescues.find(r => r.platform && r.index < game.rescues.length - 1) || game.rescues.find(r => r.platform);
  if (escortSite) {
    game.escortDefense = {
      siteIndex: escortSite.index,
      active: false,
      triggered: false,
      completed: false,
      hp: 100,
      maxHp: 100,
      remaining: 24,
      stalledUntil: 0,
      raiderIds: []
    };
  }

  // 4. Capturable Sensor / Comms Beacons (1-2 per stage)
  const beaconCount = game.stage >= 3 ? 2 : 1;
  const beaconCandidates = [[26, -34], [-32, 22], [-42, -32], [44, 18], [8, 48]];
  for (let i = 0; i < beaconCandidates.length && game.sensorBeacons.length < beaconCount; i++) {
    const [bx, bz] = beaconCandidates[(i + game.stage) % beaconCandidates.length];
    const x = clamp(bx, WORLD.minX + 16, WORLD.maxX - 16);
    const z = clamp(bz, WORLD.minZ + 16, WORLD.maxZ - 16);
    if (dist({ x, z }, game.mission.base) < 26) continue;
    if (game.farpPad && dist({ x, z }, game.farpPad) < 18) continue;
    if (game.rescues.some(r => dist({ x, z }, r) < 14)) continue;
    if (game.isBlocked(x, z, 3.6, 17.5)) continue;
    const surf = Math.max(1.2, game.altitudeLimits(x, z, 18, 0).surface || 1.2);
    game.sensorBeacons.push({
      id: game.nextId++,
      x,
      y: surf,
      z,
      r: 3.2,
      radius: 11.5,
      progress: 0,
      hacked: false
    });
  }

  // 5. Altitude-Shifting Weather Events
  game.altWeatherShift = {
    mode: 'clear',
    hazard: 'high_lightning',
    remaining: 0,
    nextAt: 28,
    boltCd: 3.5,
    cycle: 0
  };
}

export const SERVICE_CEILING_M = 22;

export function getSeatCargoCounts(game) {
  const total = Math.max(0, Math.floor(game?.cargo || 0));
  const isDual = Boolean(game?.coop?.enabled && game.coop.mode === 'dual' && game.player2);
  const p2 = isDual ? Math.min(total, Math.max(0, Math.floor(game.player2.cargo || 0))) : 0;
  const p1 = Math.max(0, total - p2);
  return { p1, p2, total };
}

export function resolveServiceZoneForCraft(game, craft = game?.player, aircraft = null) {
  const empty = { zone: null, kind: null, label: '', inHorizontal: false, inAltitude: false, eligible: false, blockedReason: null, altitudeDelta: 0 };
  if (!game || !craft) return empty;
  const isP2 = Boolean(craft === game.player2);
  const ac = aircraft || (isP2 ? (craft.aircraft || 'helicopter') : (game.aircraft || 'helicopter'));
  const isPlane = ac === 'airplane';
  const y = Number.isFinite(craft.y) ? craft.y : 18;
  const base = game.mission?.base;
  if (base) {
    const baseRad = isP2 ? Math.max(12, game.baseRadius || 9) : (isPlane ? 12 : 9);
    if (dist(craft, base) < baseRad) {
      const inAlt = y >= (base.y ?? 1.5) && y <= SERVICE_CEILING_M;
      return {
        zone: base,
        kind: 'home',
        label: 'Home H',
        inHorizontal: true,
        inAltitude: inAlt,
        eligible: inAlt,
        blockedReason: inAlt ? null : 'altitude',
        altitudeDelta: inAlt ? 0 : Math.max(1, Math.ceil(y - SERVICE_CEILING_M)),
      };
    }
  }
  const auxRad = isPlane ? 12 : 10;
  const auxList = [];
  if (game.farpPad?.captured) auxList.push({ zone: game.farpPad, kind: 'farp', label: 'Forward FARP', rad: isPlane ? 12 : (game.farpPad.radius || auxRad) });
  if (game.farpState?.captured && game.extractionZones?.farp) auxList.push({ zone: game.extractionZones.farp, kind: 'farp', label: 'Forward FARP', rad: Math.max(auxRad, game.extractionZones.farp.radius || 10) });
  if (game.extractionZones?.forwardVessel) auxList.push({ zone: game.extractionZones.forwardVessel, kind: 'forwardVessel', label: 'Cutter deck', rad: Math.max(auxRad, game.extractionZones.forwardVessel.radius || 10) });

  for (const item of auxList) {
    if (dist(craft, item.zone) >= item.rad) continue;
    const inAlt = y >= (item.zone.y ?? 1.5) && y <= SERVICE_CEILING_M;
    if (game.hotExtractionActive) {
      return {
        zone: item.zone,
        kind: item.kind,
        label: item.label,
        inHorizontal: true,
        inAltitude: inAlt,
        eligible: false,
        blockedReason: 'hot_extraction_home_only',
        altitudeDelta: inAlt ? 0 : Math.max(1, Math.ceil(y - SERVICE_CEILING_M)),
      };
    }
    return {
      zone: item.zone,
      kind: item.kind,
      label: item.label,
      inHorizontal: true,
      inAltitude: inAlt,
      eligible: inAlt,
      blockedReason: inAlt ? null : 'altitude',
      altitudeDelta: inAlt ? 0 : Math.max(1, Math.ceil(y - SERVICE_CEILING_M)),
    };
  }
  return empty;
}

export function getDownedReviveInfo(game) {
  if (!game?.coop?.enabled || game.coop.mode !== 'dual' || !game.player || !game.player2) return null;
  const p1 = game.player, p2 = game.player2;
  if (!p1.downed && !p2.downed) return null;
  if (p1.downed && p2.downed) return null;
  const downed = p1.downed ? p1 : p2;
  const rescuer = p1.downed ? p2 : p1;
  const downedPlayer = p1.downed ? 1 : 2;
  const downedCallsign = p1.downed
    ? (PILOTS[game.pilot]?.callsign || 'SUNBIRD')
    : (p2.callsign || PILOTS[game.coop?.p2Pilot]?.callsign || 'BLUEJAY');
  const horizExact = dist(rescuer, downed);
  const horiz = Math.round(horizExact);
  const dy = (downed.y ?? 18) - (rescuer.y ?? 18);
  const absDy = Math.abs(dy);
  const altDelta = absDy > 10 ? Math.max(1, Math.ceil(absDy - 10)) : 0;
  const altDir = dy > 10 ? 'Climb' : dy < -10 ? 'Descend' : '';
  const progress = clamp(downed.reviveProgress || 0, 0, 1);
  const pct = Math.round(progress * 100);
  const inRange = horizExact <= 13.5 && absDy <= 10;
  return { downed, rescuer, downedPlayer, downedCallsign, horiz, dy, altDelta, altDir, progress, pct, inRange };
}

export function getBlockedHandoffHint(game) {
  if (!game || game.state !== 'playing') return null;
  const counts = getSeatCargoCounts(game);
  const p1Call = PILOTS[game.pilot]?.callsign || 'SUNBIRD';
  const p2Call = game.player2?.callsign || PILOTS[game.coop?.p2Pilot]?.callsign || 'BLUEJAY';
  const seats = [{ craft: game.player, call: p1Call, cargo: counts.p1, ac: game.aircraft }];
  if (game.coop?.enabled && game.coop.mode === 'dual' && game.player2 && !game.player2.downed) {
    seats.push({ craft: game.player2, call: p2Call, cargo: counts.p2, ac: game.player2.aircraft || 'helicopter' });
  }
  for (const s of seats) {
    if (!s.craft || s.craft.downed || s.cargo <= 0) continue;
    const z = resolveServiceZoneForCraft(game, s.craft, s.ac);
    if (!z.inHorizontal) continue;
    if (z.blockedReason === 'hot_extraction_home_only') {
      return { kind: 'locked', title: 'Hot extraction · Home H only', detail: `${s.call} must offload at Home H at 22 m or lower` };
    }
    if (z.blockedReason === 'altitude') {
      return { kind: 'base', title: `${s.call} · descend ${z.altitudeDelta} m`, detail: `Drop to 22 m or lower to offload at ${z.label}` };
    }
  }
  if (game.coop?.enabled && game.coop.mode === 'dual' && game.player2 && counts.total > 0) {
    const z1 = resolveServiceZoneForCraft(game, game.player, game.aircraft);
    const z2 = resolveServiceZoneForCraft(game, game.player2, game.player2.aircraft || 'helicopter');
    if (z1.eligible && counts.p1 === 0 && counts.p2 > 0) {
      return { kind: 'base', title: `${p2Call} still carrying ${counts.p2}`, detail: `Bring ${p2Call} to ${game.hotExtractionActive ? 'Home H' : 'a service pad'} at 22 m or lower` };
    }
    if (z2.eligible && counts.p2 === 0 && counts.p1 > 0) {
      return { kind: 'base', title: `${p1Call} still carrying ${counts.p1}`, detail: `Bring ${p1Call} to ${game.hotExtractionActive ? 'Home H' : 'a service pad'} at 22 m or lower` };
    }
  }
  return null;
}

function activeServiceZones(game) {
  const zones = [game.mission.base];
  if (game.hotExtractionActive) return zones;
  if (game.farpPad?.captured) zones.push(game.farpPad);
  if (game.farpState?.captured && game.extractionZones?.farp) zones.push(game.extractionZones.farp);
  if (game.extractionZones?.forwardVessel) zones.push(game.extractionZones.forwardVessel);
  return zones;
}

export function closestServicePad(game) {
  const zones = activeServiceZones(game);
  let best = zones[0];
  let bestDist = dist(game.player, best);
  for (let i = 1; i < zones.length; i++) {
    const d = dist(game.player, zones[i]);
    if (d < bestDist) {
      bestDist = d;
      best = zones[i];
    }
  }
  return best;
}

export function isAtFarpServiceZone(game, craft = game?.player, aircraft = null) {
  const z = resolveServiceZoneForCraft(game, craft, aircraft);
  return Boolean(z.eligible && z.kind && z.kind !== 'home');
}

export function addAlert(game, amount, reason = '') {
  if (!game?.missionOverhaul || game.endless || game.state !== 'playing') return;
  if (game.bossDefeated || game.hotExtractionActive) return;
  if (game.time < (game.alertCooldownUntil || 0)) return;
  const prevTier = game.alertTier || 1;
  game.alertLevel = clamp((game.alertLevel || 0) + amount, 0, 100);
  const nextTier = game.alertLevel >= 85 ? 3 : game.alertLevel >= 40 ? 2 : 1;
  game.alertTier = nextTier;

  if (nextTier === 2 && prevTier < 2) {
    spawnDropship(game, reason);
  } else if (nextTier === 3 && prevTier < 3) {
    triggerLockdownBarrage(game);
  }
}

export function spawnDropship(game, reason = '') {
  if (!game?.missionOverhaul || game.state !== 'playing') return null;
  if (game.enemies.some(e => !e.dead && e.type === 'dropship')) return null;
  const p = game.player;
  const sideAngle = (game._expansionRandom?.() ?? 0.5) * Math.PI * 2;
  const sx = clamp(Math.cos(sideAngle) * 86, WORLD.minX + 8, WORLD.maxX - 8);
  const sz = clamp(Math.sin(sideAngle) * 74, WORLD.minZ + 8, WORLD.maxZ - 8);
  const targetSite = game.rescues.find(r => r.status === 'waiting') || p;
  const ship = game.spawnEnemy(sx, sz, 'dropship');
  ship.y = 22;
  ship.dropshipTarget = { x: targetSite.x, z: targetSite.z };
  ship.dropDeployed = false;
  game.emit('dropshipInbound', {
    x: ship.x,
    y: ship.y,
    z: ship.z,
    reason,
    text: 'ALERT TIER 2 · ARMORED DROPSHIP INBOUND · INTERCEPT FOR +350!'
  });
  return ship;
}

export function triggerLockdownBarrage(game) {
  if (!game?.missionOverhaul || game.state !== 'playing') return;
  const p = game.player;
  for (let i = 0; i < 3; i++) {
    const lead = 0.25 + i * 0.42;
    const spreadX = (i - 1) * 11;
    const hx = clamp(p.x + p.vx * lead + spreadX, WORLD.minX + 10, WORLD.maxX - 10);
    const hz = clamp(p.z + p.vz * lead + (i === 1 ? -8 : 6), WORLD.minZ + 10, WORLD.maxZ - 10);
    if (!game.sheltered({ x: hx, z: hz, y: p.y })) {
      const delay = 2.0 + i * 0.45;
      game.hazards.push({
        id: game.nextId++,
        kind: 'barrage',
        x: hx,
        z: hz,
        y: p.y,
        r: 9.5,
        age: 0,
        delay,
        life: delay + 0.55,
        hit: false,
        damage: 24
      });
    }
  }
  game.alertLevel = 15;
  game.alertTier = 1;
  game.alertCooldownUntil = game.time + 12;
  game.emit('alertLockdown', {
    x: p.x,
    y: p.y,
    z: p.z,
    text: 'ALERT TIER 3 · LOCKDOWN ARTILLERY SALVO · BREAK CORRIDOR!'
  });
}

export function handleDropshipBehavior(game, e, dt) {
  if (e.type !== 'dropship' || e.dead) return;
  const tgt = e.dropshipTarget || game.player;
  const a = angleTo(e, tgt);
  e.angle = a;
  const d = dist(e, tgt);
  if (d > 10) {
    const spd = e.cryoSlow > 0 ? 7.5 : 14;
    e.x = clamp(e.x + Math.sin(a) * spd * dt, WORLD.minX + 6, WORLD.maxX - 6);
    e.z = clamp(e.z - Math.cos(a) * spd * dt, WORLD.minZ + 6, WORLD.maxZ - 6);
  } else if (!e.dropDeployed) {
    e.dropDeployed = true;
    const activeCount = game.enemies.filter(o => !o.dead && o.type !== 'boss' && o.type !== 'pylon').length;
    const count = Math.max(0, Math.min(2, 9 - activeCount));
    for (let i = 0; i < count; i++) {
      const rx = clamp(e.x + (i === 0 ? -7 : 7), WORLD.minX + 8, WORLD.maxX - 8);
      const rz = clamp(e.z + (i === 0 ? 6 : -6), WORLD.minZ + 8, WORLD.maxZ - 8);
      game.spawnEnemy(rx, rz, i === 0 ? 'chaser' : 'drone');
    }
    e.dead = true;
    game.emit('dropshipDeployed', {
      x: e.x,
      y: e.y,
      z: e.z,
      text: 'DROPSHIP UNLOADED SQUAD · CLEAR HOSTILES!'
    });
  }
}

export function handleEscortRaiderBehavior(game, e, dt) {
  if (e.escortTargetSite == null) return false;
  const site = game.rescues[e.escortTargetSite];
  const defense = game.escortDefense;
  if (!site || !defense?.active || site.status !== 'waiting') {
    delete e.escortTargetSite;
    return false;
  }
  const d = dist(e, site);
  const a = angleTo(e, site);
  e.angle = a;
  if (d > 14) {
    const spd = e.cryoSlow > 0 ? 6 : 11.5;
    e.x = clamp(e.x + Math.sin(a) * spd * dt, WORLD.minX + 6, WORLD.maxX - 6);
    e.z = clamp(e.z - Math.cos(a) * spd * dt, WORLD.minZ + 6, WORLD.maxZ - 6);
  } else {
    defense.hp = Math.max(0, defense.hp - dt * 5.2);
  }
  if (e.cd <= 0 && dist(e, game.player) < 34) {
    game.shoot(e, angleTo(e, game.player), { pitch: elevationTo(e, game.player), enemy: true, speed: 30, damage: 10 });
    e.cd = 3.2 * game.rules.enemyFire;
  }
  return true;
}

export function onEnemyKilledExpansion(game, e) {
  if (!game?.missionOverhaul || game.endless || !e) return;
  const farp = game.farpPad;
  if (farp && !farp.captured && farp.guardIds.includes(e.id)) {
    farp.guardKills = (farp.guardKills || 0) + 1;
    const guardsLeft = game.enemies.some(o => !o.dead && o.id !== e.id && farp.guardIds.includes(o.id));
    if (farp.guardKills >= farp.guardIds.length || !guardsLeft) {
      farp.captured = true;
      const pts = game._addScore(300);
      game.emit('farpCaptured', {
        x: farp.x,
        y: farp.y,
        z: farp.z,
        points: pts,
        text: `FORWARD FARP CAPTURED · MID-MAP REARM & OFFLOAD ONLINE (+${pts})`
      });
    }
  }
  const ed = game.escortDefense;
  if (ed?.active && ed.raiderIds.includes(e.id)) {
    ed.raiderKills = (ed.raiderKills || 0) + 1;
  }
  if (e.type === 'dropship' && !e.dropDeployed) {
    const pts = game._addScore(350);
    game.player.rockets = Math.min(game.maxRockets, game.player.rockets + 1);
    game.emit('dropshipIntercepted', {
      x: e.x, y: e.y, z: e.z, points: pts,
      text: `DROPSHIP INTERCEPTED · +${pts} · +1 ROCKET`
    });
  }
}

export function updateExpansion(game, dt) {
  if (!game?.missionOverhaul || game.endless || game.state !== 'playing') return;
  const p = game.player;

  // 1. Check Forward FARP Pad Capture (guard kills or 2 high-speed fixed-wing flyover passes)
  const farp = game.farpPad;
  if (farp && !farp.captured) {
    if (game.aircraft === 'airplane') {
      const planeSpeed = Math.hypot(p.vx, p.vz);
      const inFarpWindow = dist(p, farp) < 15 && p.y <= 25 && planeSpeed >= 18;
      if (inFarpWindow && !farp._insidePass) {
        farp._insidePass = true;
        farp.flyoverPasses = (farp.flyoverPasses || 0) + 1;
        if (farp.flyoverPasses >= 2) {
          farp.captured = true;
          for (const e of game.enemies) {
            if (!e.dead && farp.guardIds.includes(e.id)) e.dead = true;
          }
          const pts = game._addScore(300);
          game.emit('farpCaptured', {
            x: farp.x,
            y: farp.y,
            z: farp.z,
            points: pts,
            passes: farp.flyoverPasses,
            text: `FORWARD FARP CAPTURED ON FLYOVER · MID-MAP REARM & OFFLOAD ONLINE (+${pts})`
          });
        }
      } else if (!inFarpWindow && dist(p, farp) >= 17) {
        farp._insidePass = false;
      }
    }
    if (!farp.captured && (farp.guardKills || 0) > 0) {
      const guardsLeft = game.enemies.some(e => !e.dead && farp.guardIds.includes(e.id));
      if (!guardsLeft) {
        farp.captured = true;
        const pts = game._addScore(300);
        game.emit('farpCaptured', {
          x: farp.x,
          y: farp.y,
          z: farp.z,
          points: pts,
          text: `FORWARD FARP CAPTURED · MID-MAP REARM & OFFLOAD ONLINE (+${pts})`
        });
      }
    }
  }

  // 2. Reverse Sling-Load Supply Run
  const sling = game.slingMission;
  if (sling && sling.active && !sling.completed) {
    const distFromBase = dist(p, game.mission.base);
    if (!sling.departedBase && distFromBase >= 18) {
      sling.departedBase = true;
    }
    const pickupRadius = game.aircraft === 'airplane' ? 16 : 12;
    const baseMaxPickupY = sling.departedBase ? 24 : Math.min(16.5, (sling.spawnY ?? 18) - 1.5);
    const atBaseLoad = distFromBase < pickupRadius && p.y <= baseMaxPickupY;
    const atFarpLoad = Boolean(farp?.captured && dist(p, farp) < pickupRadius && p.y <= 25);
    if (!sling.carrying && (atBaseLoad || atFarpLoad)) {
      sling.carrying = true;
      game.emit('slingLoaded', {
        x: p.x,
        y: p.y,
        z: p.z,
        kind: sling.kind,
        siteIndex: sling.targetSiteIndex,
        text: `SLING POD LOADED (${sling.kind.toUpperCase()}) · DELIVER TO RESCUE ${String(sling.targetSiteIndex + 1).padStart(2, '0')}`
      });
    } else if (sling.carrying) {
      const site = game.rescues[sling.targetSiteIndex];
      const dropRadius = game.aircraft === 'airplane' ? sling.radius + 5.5 : sling.radius;
      if (!site || site.status !== 'waiting') {
        if (site && dist(p, site) < dropRadius && p.y <= 28) {
          completeSlingDelivery(game, sling, site);
        }
      } else if (dist(p, site) < dropRadius && p.y <= 28) {
        completeSlingDelivery(game, sling, site);
      }
    }
    if (sling.podPose) {
      const cableLength = sling.podPose.cableLength || 4.2;
      if (sling.carrying) {
        const angleX = Number.isFinite(p.cableAngleX) ? p.cableAngleX : clamp(-(p.vz || 0) * 0.018, -0.38, 0.38);
        const angleZ = Number.isFinite(p.cableAngleZ) ? p.cableAngleZ : clamp((p.vx || 0) * 0.018, -0.38, 0.38);
        sling.podPose.active = true;
        sling.podPose.kind = sling.kind;
        sling.podPose.angleX = angleX;
        sling.podPose.angleZ = angleZ;
        sling.podPose.x = p.x - Math.sin(angleZ) * cableLength;
        sling.podPose.z = p.z + Math.sin(angleX) * cableLength;
        sling.podPose.y = Math.max(0.5, p.y - Math.cos(angleX) * Math.cos(angleZ) * cableLength);
      } else {
        sling.podPose.active = false;
        sling.podPose.angleX = 0;
        sling.podPose.angleZ = 0;
      }
    }
  }

  // 3. Moving Vehicle Escort Defense
  const ed = game.escortDefense;
  if (ed && !ed.completed) {
    const site = game.rescues[ed.siteIndex];
    if (!site || site.status !== 'waiting') {
      ed.active = false;
      ed.completed = true;
    } else if (!ed.triggered && (game.rescuedCount >= 1 || game.time >= 20) && !game.bossSpawned && canStartOptionalCrisis(game, 'escort_defense')) {
      ed.triggered = true;
      ed.active = true;
      markOptionalCrisisStarted(game, 'escort_defense');
      ed.raiderIds = [];
      for (let i = 0; i < 2; i++) {
        const pt = safeSpawnOffset(game, site.x + (i === 0 ? -18 : 18), site.z - 16, 16);
        const r = game.spawnEnemy(pt.x, pt.z, i === 0 ? 'chaser' : 'drone');
        r.escortTargetSite = ed.siteIndex;
        ed.raiderIds.push(r.id);
      }
      game.emit('escortStarted', {
        x: site.x,
        y: site.y,
        z: site.z,
        siteIndex: ed.siteIndex,
        text: `CONVOY AMBUSH AT RESCUE ${String(ed.siteIndex + 1).padStart(2, '0')} · INTERCEPT RAIDERS!`
      });
    } else if (ed.active) {
      ed.remaining = Math.max(0, ed.remaining - dt);
      const raidersLeft = game.enemies.some(e => !e.dead && ed.raiderIds.includes(e.id));
      if (ed.hp <= 0) {
        ed.active = false;
        ed.completed = true;
        ed.stalledUntil = game.time + 10;
        site.escortStalledUntil = ed.stalledUntil;
        game.emit('escortStalled', {
          x: site.x,
          y: site.y,
          z: site.z,
          text: 'ESCORT VEHICLE DISABLED · 10S REPAIR STALL'
        });
      } else if (!raidersLeft || ed.remaining <= 0) {
        ed.active = false;
        ed.completed = true;
        const pts = game._addScore(450);
        p.rockets = Math.min(game.maxRockets, p.rockets + 1);
        game.emit('escortCleared', {
          x: site.x,
          y: site.y,
          z: site.z,
          points: pts,
          text: `ESCORT DEFENDED · +${pts} · +1 ROCKET`
        });
      }
    }
  }

  // 4. Capturable Sensor / Comms Beacons
  const plane = game.aircraft === 'airplane';
  for (const beacon of game.sensorBeacons || []) {
    if (beacon.hacked) continue;
    const hackRadius = plane ? beacon.radius + 4.5 : beacon.radius;
    const inHackZone = dist(p, beacon) < hackRadius && p.y <= 28;
    if (inHackZone) {
      const hackSeconds = plane ? 0.52 : 1.5;
      beacon.progress = Math.min(1, beacon.progress + dt / hackSeconds);
      if (beacon.progress >= 1) {
        beacon.hacked = true;
        const pts = game._addScore(250);
        game.samLock = 0;
        game.samLockSource = null;
        game.radarJammed = 0;
        game.radarSuppressedTimer = Math.max(game.radarSuppressedTimer || 0, 14);
        game.commsRevealUntil = game.time + 16;
        game.alertLevel = Math.max(0, (game.alertLevel || 0) - 20);
        game.alertTier = game.alertLevel >= 85 ? 3 : game.alertLevel >= 40 ? 2 : 1;
        for (const e of game.enemies) {
          if (!e.dead && e.type === 'sam') {
            e.lockProgress = 0;
            e.lockAlerted = false;
            e.cd = Math.max(e.cd || 0, 4.0);
          }
        }
        game.emit('beaconHacked', {
          x: beacon.x,
          y: beacon.y,
          z: beacon.z,
          points: pts,
          text: `SENSOR BEACON HACKED · SAMS JAMMED 14S · +${pts}`
        });
      }
    } else {
      beacon.progress = Math.max(0, beacon.progress - dt * (plane ? 0.08 : 0.25));
    }
  }

  // 5. Sector Alert Passive Growth/Decay
  if ((p.spotted ?? 0) > 0) {
    addAlert(game, dt * 8, 'spotted');
  } else if (!game.boss && game.time >= (game.alertCooldownUntil || 0)) {
    game.alertLevel = Math.max(0, (game.alertLevel || 0) - dt * 1.4);
    game.alertTier = game.alertLevel >= 85 ? 3 : game.alertLevel >= 40 ? 2 : 1;
  }

  // 6. Altitude-Shifting Weather Events
  const aw = game.altWeatherShift;
  if (aw) {
    const suppressWeatherShift = Boolean(
      game.boss || game.bossSpawned || game.hotExtractionActive || isBorealisEmpClimbWindow(game)
    );
    if (suppressWeatherShift) {
      if (aw.mode === 'active') {
        aw.mode = 'clear';
        aw.remaining = 0;
        aw.nextAt = Math.max(aw.nextAt || 0, game.time + 20);
      }
    } else if (aw.mode === 'clear' && game.time >= aw.nextAt) {
      aw.mode = 'active';
      aw.hazard = aw.cycle % 2 === 0 ? 'high_lightning' : 'low_haze';
      aw.remaining = 18;
      aw.boltCd = 2.6;
      aw.cycle++;
      game.emit('altWeatherShift', {
        hazard: aw.hazard,
        text: aw.hazard === 'high_lightning'
          ? 'UPPER-AIR LIGHTNING (18S) · FLY BELOW 22 M!'
          : 'LOW-DECK THERMAL HAZE (18S) · CLIMB ABOVE 18 M!'
      });
    } else if (aw.mode === 'active') {
      aw.remaining = Math.max(0, aw.remaining - dt);
      const localMinY = game.altitudeLimits?.(p.x, p.z, p.y, 2.4)?.min ?? 1.8;
      const lightningCeiling = Math.max(22, localMinY + 6);
      const activeFlak = !game.flakCeilingCleared && (game.enemies || []).some(e => !e.dead && e.type === 'flak');
      const upperSafe = activeFlak ? Math.max(game.tacticalLinks?.flakCeilingMeters ?? 24, localMinY + 6) : 64;
      const hazeFloor = Math.min(18, upperSafe - 6);
      if (aw.hazard === 'high_lightning' && p.y > lightningCeiling && p.shield <= 0 && (p.evadeTimer ?? 0) <= 0) {
        p.energy = Math.max(0, p.energy - dt * 22);
        aw.boltCd -= dt;
        if (aw.boltCd <= 0) {
          aw.boltCd = 3.6;
          game.hazards.push({
            id: game.nextId++,
            kind: 'storm',
            x: p.x + p.vx * 0.25,
            z: p.z + p.vz * 0.25,
            y: p.y,
            r: 8.5,
            age: 0,
            delay: 1.55,
            life: 2.0,
            hit: false,
            damage: 18
          });
        }
      } else if (aw.hazard === 'low_haze' && p.y < hazeFloor && (p.winchBoost ?? 0) <= 0) {
        p.energy = Math.max(0, p.energy - dt * 26);
      }
      if (aw.remaining <= 0) {
        aw.mode = 'clear';
        aw.nextAt = game.time + 28;
      }
    }
  }

  // 7. Collectible Airdropped Supply Crates (from Radio Dispatch)
  for (const crate of game.supplyCrates || []) {
    if (crate.collected) continue;
    crate.life -= dt;
    if (airDistance(crate, p) < 7.5) {
      crate.collected = true;
      p.hp = Math.min(p.maxHp, p.hp + 30);
      p.rockets = Math.min(game.maxRockets, p.rockets + 2);
      p.rotorStress = 0; p.avionicsGlitch = 0; p.winchStrain = 0; p.icing = 0;
      const pts = game._addScore(350);
      game._supplyCrateCollected = true;
      game.emit('supplyCrate', {
        x: crate.x, y: crate.y, z: crate.z, points: pts,
        text: `SUPPLY CRATE SECURED · +30 HP · +2 ROCKETS · +${pts}`
      });
    }
  }
  if (game.supplyCrates?.length) {
    game.supplyCrates = game.supplyCrates.filter(c => !c.collected && c.life > 0);
  }

  // 8. Escort Wingmate Point-Defense Dome intercept
  const relay = game.relay;
  if (relay && (relay.pdShieldUntil ?? 0) > game.time) {
    for (const s of game.shots) {
      if (!s.enemy || s.dead) continue;
      if (airDistance(s, p) < 18) {
        s.dead = true;
        game._addScore(25);
        game.emit('missileIntercept', { x: s.x, y: s.y, z: s.z, points: 25, text: 'POINT-DEFENSE INTERCEPT' });
      }
    }
  }

  // 9. Physical Armored Convoy Vehicles
  if (game.convoyVehicles?.length) {
    const convoySite = game.rescues.find(r => r.platform?.type === 'convoy');
    for (const truck of game.convoyVehicles) {
      if (!truck.intact) {
        truck.vx = 0;
        truck.vz = 0;
        continue;
      }
      if (convoySite?.platform) {
        const prevX = truck.x;
        const prevZ = truck.z;
        const sampled = samplePlatform(convoySite.platform, Math.max(0, game.time - truck.slot * 1.8));
        truck.x = sampled.x - (sampled.vx === 0 && sampled.vz === 0 ? truck.slot * 5 : 0);
        truck.z = sampled.z;
        truck.vx = dt > 0 ? (truck.x - prevX) / dt : 0;
        truck.vz = dt > 0 ? (truck.z - prevZ) / dt : 0;
      }
      const attackers = (game.enemies || []).filter(
        e => !e.dead && e.type !== 'boss' && e.type !== 'pylon' && dist(e, truck) < 20
      );
      if (attackers.length > 0) {
        const playerShielding = dist(p, truck) < 16 && p.shield > 0;
        if (!playerShielding) {
          truck.hp = Math.max(0, truck.hp - attackers.length * 14 * dt);
          if (truck.hp <= 0) {
            truck.intact = false;
            game.emit('convoyTruckLost', {
              x: truck.x,
              y: truck.y,
              z: truck.z,
              slot: truck.slot,
              text: `CONVOY TRUCK 0${truck.slot + 1} DISABLED BY RAIDERS`,
            });
          }
        }
      }
    }
  }

  // 10. Biome Boss Environmental Hooks
  updateBossEnvironmentalHooks(game, dt);
}

function completeSlingDelivery(game, sling, site) {
  sling.carrying = false;
  sling.completed = true;
  sling.active = false;
  if (sling.podPose) {
    sling.podPose.active = false;
    sling.podPose.x = site.x;
    sling.podPose.y = site.y;
    sling.podPose.z = site.z;
    sling.podPose.angleX = 0;
    sling.podPose.angleZ = 0;
  }
  const p = game.player;
  const pts = game._addScore(400);
  p.hp = Math.min(p.maxHp, p.hp + 12);
  p.energy = Math.min(100, p.energy + 35);
  p.rockets = Math.min(game.maxRockets, p.rockets + 1);
  // Clear non-boss lock or firebreak on delivered outpost
  if (game.zoneLocks?.length) {
    const idx = game.zoneLocks.findIndex(l => l.siteIndex === sling.targetSiteIndex && l.kind !== 'boss');
    if (idx >= 0) {
      game.zoneLocks.splice(idx, 1);
      game.emit('zoneUnlocked', { siteIndex: sling.targetSiteIndex, x: site.x, y: site.y, z: site.z });
    }
  }
  for (const fb of game.firebreakStates || []) {
    if (fb.siteIndex === sling.targetSiteIndex && !fb.resolved) {
      fb.cooledUntil = Math.max(fb.cooledUntil || 0, game.time + 22);
    }
  }
  game.emit('slingDelivered', {
    x: site.x, y: site.y, z: site.z, points: pts,
    text: `SUPPLY POD DELIVERED · +${pts} · +12 HP · +1 ROCKET`
  });
}

function updateBossEnvironmentalHooks(game, dt) {
  const boss = game.boss;
  const p = game.player;
  game.blackoutRadarDim = false;
  if (!boss || boss.dead) return;
  const name = boss.name || game.bossName;

  // Whiteout / Borealis Phase 2+ Freeze Ceiling (> 23 m), paused during Borealis EMP climb/descent window
  if ((name === 'Whiteout' || name === 'Borealis') && (boss.phase || 0) >= 1) {
    if (isBorealisEmpClimbWindow(game)) {
      p.icing = Math.max(0, (p.icing ?? 0) - dt * 0.35);
    } else if (p.y > 23 && (p.winchBoost ?? 0) <= 0) {
      p.icing = clamp((p.icing ?? 0) + dt * 0.085, 0, 1);
    } else if (p.y < 17) {
      p.icing = Math.max(0, (p.icing ?? 0) - dt * 0.22);
    }
  }

  // Blackout Phase 2+ Radar Dim unless near a hacked beacon, intact capacitor, or active flare
  if (name === 'Blackout' && (boss.phase || 0) >= 1) {
    const nearRelay = (game.sensorBeacons || []).some(b => b.hacked && dist(p, b) < 38)
      || (game.destructibles || []).some(d => !d.dead && d.kind === 'capacitor' && dist(p, d) < 28)
      || (p.flareActive ?? 0) > 0
      || game.wingmateDoctrine === 'pathfinder';
    if (!nearRelay) game.blackoutRadarDim = true;
  }
}

export function bossEnvDamageMult(game, boss) {
  if (!game?.missionOverhaul || !boss || boss.type !== 'boss') return 1;
  if ((boss.coolantStaggerUntil ?? 0) > game.time) return 1.35;
  const name = boss.name || game.bossName;
  if (name === 'Firebrand' || name === 'Tempest') {
    const nearFire = (game.mapHazards || []).some(h => h.kind === 'fire' && h.phase === 'active' && dist(boss, h) < (h.r || 12) + 28)
      || game.mission.mapKind === 'volcano';
    if (nearFire) return 0.75;
  }
  return 1;
}

export function applyCoolantExpansion(game, radius = 24) {
  if (!game?.missionOverhaul) return false;
  const p = game.player;
  const boss = game.boss;
  if (boss && !boss.dead && airDistance(p, boss) < radius + 6) {
    const name = boss.name || game.bossName;
    if (name === 'Firebrand' || name === 'Tempest' || name === 'Ridgekeeper') {
      boss.coolantStaggerUntil = game.time + 5.0;
      boss.exposedUntil = Math.max(boss.exposedUntil || 0, game.time + 3.2);
      game.emit('bossTell', {
        bossName: name,
        text: `${name.toUpperCase()} DOUSED · HEAT ARMOR BROKEN (+35% DMG)!`
      });
      return true;
    }
  }
  return false;
}

export function triggerWingmateActive(game) {
  if (!game?.missionOverhaul || !game.relay?.pose || game.relay.phase === 'complete') return null;
  const relay = game.relay, pose = relay.pose, p = game.player;
  const doctrine = game.wingmateDoctrine || 'escort';
  const callsign = PILOTS[relay.pilot]?.callsign || 'Wingmate';
  const duration = 2.0;

  if (doctrine === 'escort') {
    relay.pdShieldUntil = game.time + 6.0;
    for (const s of game.shots) {
      if (s.enemy && !s.dead && airDistance(s, p) < 26) s.dead = true;
    }
    const text = `${callsign}: POINT-DEFENSE DOME ONLINE (6S)`;
    game.wingmateAction = {
      active: true,
      mode: 'dome',
      doctrine,
      duration,
      remaining: duration,
      callsign,
      origin: { x: pose.x, y: pose.y, z: pose.z },
      target: { x: p.x, y: p.y, z: p.z },
    };
    game.emit('wingmateActive', { doctrine, x: p.x, y: p.y, z: p.z, text });
    game.emit('wingmateOrder', {
      x: pose.x, y: pose.y, z: pose.z,
      targetX: p.x, targetY: p.y, targetZ: p.z,
      mode: 'dome', doctrine, duration, text,
    });
    return { doctrine, text };
  }

  if (doctrine === 'breaker') {
    const targets = game.enemies.filter(e => !e.dead).sort((a, b) => airDistance(p, a) - airDistance(p, b));
    const main = targets[0];
    if (main) {
      for (let i = 0; i < 2; i++) {
        game.shoot(pose, angleTo(pose, main) + (i === 0 ? -0.1 : 0.1), {
          pitch: elevationTo(pose, main),
          rocket: true,
          damage: 65,
          speed: 78,
          homing: main.id,
          wingmate: true
        });
      }
    }
    const targetPt = main || p;
    const text = main ? `${callsign}: BREAKER ROCKET SALVO AWAY!` : `${callsign}: BREAKER OVERWATCH READY`;
    game.wingmateAction = {
      active: true,
      mode: 'strike',
      doctrine,
      duration,
      remaining: duration,
      callsign,
      origin: { x: pose.x, y: pose.y, z: pose.z },
      target: { x: targetPt.x, y: targetPt.y ?? 18, z: targetPt.z },
    };
    game.emit('wingmateActive', { doctrine, x: pose.x, y: pose.y, z: pose.z, text });
    game.emit('wingmateOrder', {
      x: pose.x, y: pose.y, z: pose.z,
      targetX: targetPt.x, targetY: targetPt.y ?? 18, targetZ: targetPt.z,
      mode: 'strike', doctrine, duration, text,
    });
    return { doctrine, text };
  }

  // Pathfinder: Decoy Flare Corridor
  p.flareActive = Math.max(p.flareActive || 0, 1.4);
  p.icing = 0;
  p.energy = Math.min(100, p.energy + 35);
  p.spotted = 0;
  game.radarJammed = 0;
  if (game.whiteoutState) game.whiteoutState.phase = 'clear';
  for (const s of game.shots) {
    if (s.enemy && s.sam && !s.dead) s.homing = null;
  }
  const text = `${callsign}: PATHFINDER FLARE CORRIDOR · RADAR & ICE CLEAR`;
  game.wingmateAction = {
    active: true,
    mode: 'corridor',
    doctrine,
    duration,
    remaining: duration,
    callsign,
    origin: { x: pose.x, y: pose.y, z: pose.z },
    target: { x: p.x, y: p.y, z: p.z },
  };
  game.emit('wingmateActive', { doctrine, x: p.x, y: p.y, z: p.z, text });
  game.emit('wingmateOrder', {
    x: pose.x, y: pose.y, z: pose.z,
    targetX: p.x, targetY: p.y, targetZ: p.z,
    mode: 'corridor', doctrine, duration, text,
  });
  return { doctrine, text };
}

export function onRescueExpansion(game, rescue) {
  if (!game?.missionOverhaul || game.endless) return;
  addAlert(game, 16, 'rescue');
  if (rescue?.bonusSpotter) {
    const pts = game._addScore(600);
    game.bossShieldStripped = true;
    for (const e of game.enemies) {
      if (!e.dead && e.type === 'pylon') e.dead = true;
    }
    game.emit('spotterSaved', {
      x: rescue.x, y: rescue.y, z: rescue.z, points: pts,
      text: `DOWNED SPOTTER RESCUED · +${pts} · BOSS RELAYS STRIPPED!`
    });
  }
}

export function onCleanOffloadExpansion(game, count) {
  if (!game?.missionOverhaul || game.endless) return 0;
  if (count >= game.cabinCapacity) {
    game.highStakesStreak = (game.highStakesStreak || 0) + 1;
    const bonus = game.highStakesStreak * 200;
    const pts = game._addScore(bonus);
    game.emit('streakBonus', {
      streak: game.highStakesStreak,
      points: pts,
      text: `NO-DAMAGE CARRY STREAK ×${game.highStakesStreak} · +${pts}`
    });
    return pts;
  }
  return 0;
}

export function onDamageExpansion(game, value) {
  if (!game?.missionOverhaul || game.endless || !(value > 0)) return;
  if (game.cargo > 0 && (game.highStakesStreak || 0) > 0) {
    game.highStakesStreak = 0;
  }
}

export function applyRadioBranchExpansion(game, kind) {
  if (!game?.missionOverhaul || game.endless) return false;
  if (kind === 'supply_crate') {
    const pt = safeSpawnOffset(game, game.player.x + 28, game.player.z - 22, 20);
    game.supplyCrates.push({
      id: game.nextId++,
      x: pt.x,
      y: 17.5,
      z: pt.z,
      life: 45,
      collected: false
    });
    game.spawnEnemy(pt.x + 6, pt.z - 6, 'drone');
    game.emit('radioDrop', {
      x: pt.x, y: 17.5, z: pt.z,
      text: 'AIR-DROP INBOUND · SECURE GUARDED SUPPLY CRATE (+30 HP · +2 RKT)'
    });
    return true;
  }
  if (kind === 'bonus_spotter') {
    const pt = findClearPadPoint(game, [[38, 32], [-40, 28], [48, -18], [-44, -26]], 36);
    game.bonusSpotter = {
      id: 'bonus-spotter',
      x: pt.x,
      y: pt.y,
      z: pt.z,
      status: 'waiting',
      progress: 0,
      urgentUntil: game.time + 48,
      bonusSpotter: true
    };
    game.emit('radioDrop', {
      x: pt.x, y: pt.y, z: pt.z,
      text: 'DOWNED SPOTTER BEACON ACTIVE (48S) · RESCUE FOR +600 & STRIP BOSS SHIELD!'
    });
    return true;
  }
  return false;
}
