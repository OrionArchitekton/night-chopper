import { WORLD, clamp, dist } from './config.js';
import { airDistance } from './air-combat.js';

export const STAGE_TWISTS = [
  {
    stage: 0,
    key: 'harbor_jammer',
    title: 'PORT JAMMER BLOCKADE',
    short: 'Jammer locks Rescue 02',
    brief: 'An EW Jammer locks Rescue 02 until shot down. Ignite pier fuel silos for chain blasts.',
    lockSite: 1,
    lockKind: 'jammer',
    lockLabel: 'DESTROY EW JAMMER',
    spawns: [{ x: 34, z: -18, type: 'jammer' }]
  },
  {
    stage: 1,
    key: 'rail_blockade',
    title: 'ELEVATED RAIL AA',
    short: 'Flak locks Rescue 03',
    brief: 'A Flak battery denies high altitude (>24 m) and locks Rescue 03. Dive low to clear the canal.',
    lockSite: 2,
    lockKind: 'flak',
    lockLabel: 'DESTROY FLAK BATTERY',
    spawns: [{ x: 54, z: 18, type: 'flak' }]
  },
  {
    stage: 2,
    key: 'blackout_grid',
    title: 'GRID RELAY BLACKOUT',
    short: 'Capacitors lock Rescue 04',
    brief: 'Island sector blackout seals Rescue 04 until the Grid Capacitors are shattered.',
    lockSite: 3,
    lockKind: 'capacitor',
    lockLabel: 'SHATTER CAPACITOR RELAY',
    spawns: [{ x: 52, z: -2, type: 'jammer' }, { x: 24, z: 24, type: 'flak' }]
  },
  {
    stage: 3,
    key: 'flak_canyon',
    title: 'HIGH-ALTITUDE FLAK RIDGE',
    short: 'Ridge Flak (>24 m) active',
    brief: 'Twin canyon Flak batteries punish high-altitude flight. Hug ravines below 24 m and clear the lock on Rescue 04.',
    lockSite: 3,
    lockKind: 'flak',
    lockLabel: 'CLEAR RIDGE FLAK',
    spawns: [{ x: 58, z: -48, type: 'flak' }, { x: -38, z: -42, type: 'flak' }]
  },
  {
    stage: 4,
    key: 'frostline_icing',
    title: 'ROTOR ICING + LINE JAMMER',
    short: 'Icing above 24 m · Purge [V]',
    brief: 'High-altitude cold above 24 m builds wing ice, slowing climb and thrust. Skim low (<17 m) or fire Coolant [V].',
    lockSite: 4,
    lockKind: 'jammer',
    lockLabel: 'DESTROY LINE JAMMER',
    icing: true,
    spawns: [{ x: 74, z: -12, type: 'jammer' }, { x: -46, z: -28, type: 'flak' }]
  },
  {
    stage: 5,
    key: 'citadel_shield',
    title: 'PERIMETER RADAR BARRIER',
    short: 'Radars seal Rescue 07 · Low-Cover bypass',
    brief: 'Citadel Radars seal Rescue 07 until the radar towers fall—or slip inside under 12 m Low Cover.',
    lockSite: 6,
    lockKind: 'radar',
    lockLabel: 'DESTROY RADAR OR FLY LOW',
    allowLowCoverBypass: true,
    spawns: [{ x: 22, z: 18, type: 'jammer' }, { x: -18, z: -36, type: 'flak' }]
  },
  {
    stage: 6,
    key: 'hydro_flak',
    title: 'DELTA FLAK + EW DRONE',
    short: 'Flak & Jammer lock Lockhouse',
    brief: 'Channel Flak and an EW Jammer seal the South Lockhouse (Rescue 07) beneath shifting monsoon squalls.',
    lockSite: 6,
    lockKind: 'jammer',
    lockLabel: 'CLEAR EW JAMMER',
    spawns: [{ x: 8, z: 42, type: 'jammer' }, { x: 48, z: -42, type: 'flak' }]
  },
  {
    stage: 7,
    key: 'firebreak_race',
    title: 'ACTIVE FIREBREAK COUNTDOWN',
    short: 'Cool Ridge 09 with [V] or Tender',
    brief: 'Advancing heat threatens Ridge Lookout (Rescue 09). Cool the line with Coolant [V] or rescue Tender 10 first.',
    lockSite: 7,
    lockKind: 'flak',
    lockLabel: 'DESTROY RIDGE FLAK',
    firebreakSite: 8,
    spawns: [{ x: 34, z: -14, type: 'flak' }, { x: -42, z: -26, type: 'jammer' }]
  },
  {
    stage: 8,
    key: 'whiteout_pulses',
    title: 'WHITEOUT RADAR SQUALLS',
    short: 'Squalls dim radar · Flares [X] clear',
    brief: 'Arctic whiteouts scramble radar every 26 s. Flares [X] or Pathfinder Wingmate [B] pierce the squall.',
    lockSite: 5,
    lockKind: 'jammer',
    lockLabel: 'DESTROY ARCTIC JAMMER',
    whiteoutPulses: true,
    spawns: [{ x: 64, z: -12, type: 'jammer' }, { x: -38, z: -44, type: 'flak' }]
  },
  {
    stage: 9,
    key: 'caldera_siege',
    title: '3-ACT CALDERA SIEGE',
    short: 'Rim Radars · Phase Pylons · Hot Exfil',
    brief: 'Shatter the Volcanic Rim Radars, break Tempest phase pylons at 60%/30% hull, then sprint to Home Base under pursuit.',
    lockSite: 4,
    lockKind: 'radar',
    lockLabel: 'DESTROY RIM RADAR',
    spawns: [{ x: 18, z: -60, type: 'flak' }, { x: -42, z: -38, type: 'jammer' }]
  }
];

export function stageTwistFor(stage = 0) {
  const index = clamp(Number.isFinite(stage) ? Math.floor(stage) : 0, 0, STAGE_TWISTS.length - 1);
  return STAGE_TWISTS[index];
}

export function cabinCapacityFor(aircraft = 'helicopter', upgrades = {}, tacticalMod = 'standard') {
  const base = aircraft === 'airplane' ? 3 : 2;
  const bonus = tacticalMod === 'heavy_winch' || (upgrades?.armor ?? 0) >= 2 ? 1 : 0;
  return base + bonus;
}

function safeDropPoint(game, targetX, targetZ, minPlayerDist = 24) {
  for (const r of [0, 10, 18, 26]) {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      const x = clamp(targetX + Math.cos(a) * r, WORLD.minX + 12, WORLD.maxX - 12);
      const z = clamp(targetZ + Math.sin(a) * r, WORLD.minZ + 12, WORLD.maxZ - 12);
      if (dist({ x, z }, game.mission.base) < 22) continue;
      if (game.player && dist({ x, z }, game.player) < minPlayerDist) continue;
      if (game.isBlocked(x, z, 3.5, 18)) continue;
      return { x, z };
    }
  }
  return {
    x: clamp(targetX, WORLD.minX + 14, WORLD.maxX - 14),
    z: clamp(targetZ, WORLD.minZ + 14, WORLD.maxZ - 14)
  };
}

export function initStageOverhaul(game) {
  const twist = stageTwistFor(game.stage);
  game.stageTwist = { ...twist };
  game.zoneLocks = [];
  game.midSortieUrgentTriggered = false;
  game.radioOrder = null;
  game.radioOrderTriggered = false;
  game.firebreakState = twist.firebreakSite != null
    ? { siteIndex: twist.firebreakSite, timer: 95, cooledUntil: 0, warned: false, bonus: 350 }
    : null;
  game.whiteoutState = twist.whiteoutPulses
    ? { phase: 'clear', nextAt: 24, activeUntil: 0, cycle: 0 }
    : null;

  if (!game.missionOverhaul) return;

  // Stage-specific enemy placements (Jammer / Flak) + Zone Locks
  const spawnedLockTargetIds = new Map();
  for (const spec of twist.spawns || []) {
    const pt = safeDropPoint(game, spec.x, spec.z, 26);
    const enemy = game.spawnEnemy(pt.x, pt.z, spec.type);
    if (spec.type === twist.lockKind && !spawnedLockTargetIds.has(spec.type)) {
      spawnedLockTargetIds.set(spec.type, enemy.id);
    }
  }

  // Ensure Stage 2 has dedicated Capacitor locks & Stage 9 has 2 Rim Radars
  if (twist.lockKind === 'capacitor') {
    let capIds = (game.destructibles || []).filter(d => !d.dead && d.kind === 'capacitor').map(d => d.id);
    if (!capIds.length) {
      const pt = safeDropPoint(game, 38, -28, 22);
      const cap = { id: game.nextId++, x: pt.x, y: 17.5, z: pt.z, r: 2.2, kind: 'capacitor', dead: false };
      game.destructibles.push(cap);
      capIds = [cap.id];
    }
    if (twist.lockSite < game.rescues.length - 1) {
      game.zoneLocks.push({
        siteIndex: twist.lockSite,
        kind: 'capacitor',
        targetIds: capIds.slice(0, 2),
        label: twist.lockLabel,
        allowLowCoverBypass: false
      });
    }
  } else if (twist.lockKind === 'radar') {
    let radIds = (game.destructibles || []).filter(d => !d.dead && d.kind === 'radar').map(d => d.id);
    if (game.stage === 9 && radIds.length < 2) {
      const pt = safeDropPoint(game, -34, -54, 22);
      const rad = { id: game.nextId++, x: pt.x, y: 17.5, z: pt.z, r: 2.2, kind: 'radar', dead: false };
      game.destructibles.push(rad);
      radIds.push(rad.id);
    }
    if (radIds.length && twist.lockSite < game.rescues.length - 1) {
      game.zoneLocks.push({
        siteIndex: twist.lockSite,
        kind: 'radar',
        targetIds: radIds,
        label: twist.lockLabel,
        allowLowCoverBypass: !!twist.allowLowCoverBypass
      });
    }
  } else if (twist.lockSite != null && twist.lockSite < game.rescues.length - 1) {
    const targetId = spawnedLockTargetIds.get(twist.lockKind);
    if (targetId != null) {
      game.zoneLocks.push({
        siteIndex: twist.lockSite,
        kind: twist.lockKind,
        targetIds: [targetId],
        label: twist.lockLabel,
        allowLowCoverBypass: !!twist.allowLowCoverBypass
      });
    }
  }
}

export function lzLockInfo(game, rescue) {
  if (!rescue || rescue.status !== 'waiting') return null;
  if (game.finalRescueLocked) {
    return {
      locked: true,
      kind: 'boss',
      label: `Defeat ${game.bossName || 'Boss'}`,
      target: game.boss || null
    };
  }
  const lock = (game.zoneLocks || []).find(l => l.siteIndex === rescue.index);
  if (!lock) return null;
  if (lock.allowLowCoverBypass && game.player?.lowCover) return null;

  let activeTargets = [];
  if (lock.kind === 'capacitor' || lock.kind === 'radar') {
    activeTargets = (game.destructibles || []).filter(d => !d.dead && lock.targetIds.includes(d.id));
  } else {
    activeTargets = (game.enemies || []).filter(e => !e.dead && lock.targetIds.includes(e.id));
  }
  if (!activeTargets.length) return null;

  return {
    locked: true,
    kind: lock.kind,
    label: lock.label,
    target: activeTargets[0]
  };
}

export function clearExpiredZoneLocks(game) {
  if (!game.zoneLocks?.length) return;
  for (let i = game.zoneLocks.length - 1; i >= 0; i--) {
    const lock = game.zoneLocks[i];
    const alive = (lock.kind === 'capacitor' || lock.kind === 'radar')
      ? (game.destructibles || []).some(d => !d.dead && lock.targetIds.includes(d.id))
      : (game.enemies || []).some(e => !e.dead && lock.targetIds.includes(e.id));
    if (!alive) {
      game.zoneLocks.splice(i, 1);
      const site = game.rescues[lock.siteIndex];
      const num = String(lock.siteIndex + 1).padStart(2, '0');
      game._addScore(200);
      game.emit('zoneUnlocked', {
        siteIndex: lock.siteIndex,
        x: site?.x ?? game.player.x,
        y: site?.y ?? 18,
        z: site?.z ?? game.player.z,
        text: `RESCUE ${num} SECTOR UNLOCKED · +200`
      });
    }
  }
}

export function updateJammerEffects(game) {
  const p = game.player;
  const activeJammers = (game.enemies || []).filter(e => !e.dead && e.type === 'jammer');
  const interference = activeJammers.find(j => airDistance(j, p) < (j.jamRadius || 34));
  p.jammedByDrone = !!interference;
  if (interference && game.wingmateDoctrine !== 'pathfinder' && (p.flareActive ?? 0) <= 0) {
    game.radarJammed = Math.max(game.radarJammed || 0, 0.35);
  }
}

function triggerDynamicUrgentCall(game) {
  if (!game.urgentRescuesEnabled || game.endless || game.midSortieUrgentTriggered) return;
  const threshold = Math.max(1, Math.floor(game.totalRescues * 0.35));
  if (game.rescuedCount < threshold && game.time < 28) return;
  const finalIndex = game.totalRescues - 1;
  const candidates = game.rescues
    .filter(r => r.status === 'waiting' && r.index !== finalIndex && r.index !== game.urgentSiteIndex && !game.isRescueLocked?.(r))
    .sort((a, b) => dist(game.player, b) - dist(game.player, a));
  const pick = candidates[0];
  game.midSortieUrgentTriggered = true;
  if (!pick) return;
  game.urgentSiteIndex = pick.index;
  pick.urgentUntil = game.time + 42;
  const num = String(pick.index + 1).padStart(2, '0');
  game.emit('urgentCall', {
    siteIndex: pick.index,
    x: pick.x,
    y: pick.y,
    z: pick.z,
    until: pick.urgentUntil,
    text: `GOLDEN HOUR CALL · RESCUE ${num} (42s · +300)`
  });
}

function maybeTriggerRadioOrder(game) {
  if (!game.missionOverhaul || game.endless || game.radioOrderTriggered) return;
  if (game.time < 22 && game.rescuedCount < 1) return;
  game.radioOrderTriggered = true;

  const hasJammer = game.enemies.some(e => !e.dead && e.type === 'jammer');
  const hasFlak = game.enemies.some(e => !e.dead && e.type === 'flak');
  const hasBomber = game.enemies.some(e => !e.dead && e.type === 'bomber');
  const hasCap = (game.destructibles || []).some(d => !d.dead && (d.kind === 'capacitor' || d.kind === 'fuel'));

  let order;
  if (hasJammer) {
    order = { kind: 'kill_jammer', title: 'RADIO ORDER · SILENCE EW JAMMER', progress: 0, target: 1, reward: 350, status: 'active' };
  } else if (hasFlak) {
    order = { kind: 'kill_flak', title: 'RADIO ORDER · NEUTRALIZE FLAK AA', progress: 0, target: 1, reward: 350, status: 'active' };
  } else if (hasCap) {
    order = { kind: 'detonate_site', title: 'RADIO ORDER · SABOTAGE SUPPLY NODE', progress: 0, target: 1, reward: 300, status: 'active' };
  } else if (hasBomber) {
    order = { kind: 'kill_bomber', title: 'RADIO ORDER · INTERCEPT BOMBER', progress: 0, target: 1, reward: 350, status: 'active' };
  } else {
    order = { kind: 'low_cover_ambush', title: 'RADIO ORDER · LOW-COVER KILL', progress: 0, target: 1, reward: 350, status: 'active' };
  }
  game.radioOrder = order;
  game.emit('radioOrder', { order, text: `${order.title} · +${order.reward} +1 ROCKET` });
}

export function advanceRadioOrder(game, eventKind) {
  const order = game.radioOrder;
  if (!order || order.status !== 'active') return;
  if (order.kind !== eventKind) return;
  order.progress = Math.min(order.target, (order.progress || 0) + 1);
  if (order.progress >= order.target) {
    order.status = 'complete';
    const pts = game._addScore(order.reward || 350);
    game.player.rockets = Math.min(game.maxRockets, game.player.rockets + 1);
    game.player.hp = Math.min(game.player.maxHp, game.player.hp + 15);
    game.emit('radioOrderComplete', {
      order,
      reward: pts,
      text: `RADIO ORDER COMPLETE · +${pts} · +1 ROCKET · +15% HULL`
    });
  }
}

export function updateStageOverhaul(game, dt) {
  if (!game.missionOverhaul) return;
  const p = game.player;

  clearExpiredZoneLocks(game);
  updateJammerEffects(game);
  triggerDynamicUrgentCall(game);
  maybeTriggerRadioOrder(game);

  // Stage 4 (Frostline) Rotor / Wing Icing buildup at sustained high/exposed altitude
  if (game.stageTwist?.icing) {
    const frozenAir = p.y > 23.5 || game.weatherFront?.phase === 'active';
    const thawing = p.y < 16.5 || (p.winchBoost ?? 0) > 0 || game.inBaseServiceZone;
    if (thawing) {
      p.icing = Math.max(0, (p.icing ?? 0) - dt * 0.24);
    } else if (frozenAir) {
      const rate = game.weatherFront?.phase === 'active' ? 0.055 : 0.032;
      p.icing = clamp((p.icing ?? 0) + dt * rate, 0, 1);
      if (p.icing >= 0.65 && !p._iceWarned) {
        p._iceWarned = true;
        game.emit('icingAlert', { text: 'WING ICING HIGH · DROP BELOW 17 M OR PURGE COOLANT [V]' });
      }
    } else {
      p.icing = Math.max(0, (p.icing ?? 0) - dt * 0.05);
    }
    if ((p.icing ?? 0) < 0.3) p._iceWarned = false;
  } else {
    p.icing = Math.max(0, (p.icing ?? 0) - dt * 0.4);
  }

  // Stage 7 (Wildfire Reach) Firebreak countdown on Ridge Lookout (Rescue 09)
  const fb = game.firebreakState;
  if (fb && !fb.resolved) {
    const site = game.rescues[fb.siteIndex];
    if (!site || site.status !== 'waiting') {
      if (!fb.failed && fb.timer > 0) {
        fb.resolved = true;
        const pts = game._addScore(fb.bonus);
        game.emit('firebreakSaved', { text: `FIREBREAK HELD · +${pts} BONUS` });
      } else {
        fb.resolved = true;
      }
    } else {
      if ((p.winchBoost ?? 0) > 0 && dist(p, site) < 38) {
        fb.cooledUntil = Math.max(fb.cooledUntil || 0, game.time + 12);
      }
      if (game.time > (fb.cooledUntil || 0)) {
        fb.timer = Math.max(0, fb.timer - dt);
        if (fb.timer < 25 && !fb.warned) {
          fb.warned = true;
          game.emit('firebreakWarn', { text: 'FIREBREAK SURGE ON RESCUE 09 · COOL [V] OR WINCH SOON!' });
        }
        if (fb.timer <= 0 && !fb.failed) {
          fb.failed = true;
          fb.resolved = true;
          fb.bonus = 0;
          game.emit('firebreakBurned', { text: 'FIREBREAK OVERRUN · SMOKE PENALTY ON RESCUE 09' });
        }
      }
    }
  }

  // Stage 8 (Polar Crown) Whiteout Radar Squalls pierced by Flares [X] or Pathfinder Doctrine [B]
  const ws = game.whiteoutState;
  if (ws) {
    if (game.wingmateDoctrine === 'pathfinder' || (p.flareActive ?? 0) > 0) {
      ws.phase = 'clear';
    } else if (game.time >= ws.nextAt) {
      ws.phase = 'squall';
      ws.activeUntil = game.time + 6.5;
      ws.nextAt = game.time + 26;
      ws.cycle++;
      game.emit('whiteoutPulse', { text: 'WHITEOUT RADAR SQUALL · FLARE [X] OR PATHFINDER [B] CLEARS' });
    } else if (ws.phase === 'squall') {
      if (game.time >= ws.activeUntil) ws.phase = 'clear';
      else game.radarJammed = Math.max(game.radarJammed || 0, 0.25);
    }
  }
}

export function bossDamageMultiplier(game, boss) {
  if (!boss || boss.type !== 'boss') return 1;
  const linkedPylons = (game.enemies || []).filter(e => !e.dead && e.type === 'pylon' && e.bossId === boss.id);
  if (linkedPylons.length > 0) return 0.42;
  return 1;
}

function clearPylonLocation(game, boss, angle, radius = 20) {
  for (const r of [radius, radius - 6, radius + 8]) {
    const x = clamp(boss.x + Math.cos(angle) * r, WORLD.minX + 10, WORLD.maxX - 10);
    const z = clamp(boss.z + Math.sin(angle) * r, WORLD.minZ + 10, WORLD.maxZ - 10);
    if (!game.isBlocked(x, z, 3.2, 18)) return { x, z };
  }
  return {
    x: clamp(boss.x + Math.cos(angle) * 14, WORLD.minX + 10, WORLD.maxX - 10),
    z: clamp(boss.z + Math.sin(angle) * 14, WORLD.minZ + 10, WORLD.maxZ - 10)
  };
}

export function handleBossPhaseShift(game, boss) {
  if (!game.missionOverhaul || !boss || boss.dead || boss.type !== 'boss') return;
  const ratio = boss.hp / Math.max(1, boss.maxHp);
  const nextMilestone = ratio <= 0.30 ? 2 : ratio <= 0.60 ? 1 : 0;
  const currentMilestone = boss.phaseMilestone || 0;
  if (nextMilestone <= currentMilestone) return;

  boss.phaseMilestone = nextMilestone;
  boss.phase = Math.max(boss.phase || 0, nextMilestone);

  // Clear old leftover pylons before spawning fresh phase pylons
  for (const e of game.enemies) {
    if (!e.dead && e.type === 'pylon' && e.bossId === boss.id) e.dead = true;
  }

  // Reposition boss dynamically across the arena
  const awayAngle = Math.atan2(boss.x - game.player.x, -(boss.z - game.player.z)) + (nextMilestone === 1 ? 1.15 : -1.15);
  const targetX = clamp(game.player.x + Math.sin(awayAngle) * 44, WORLD.minX + 14, WORLD.maxX - 14);
  const targetZ = clamp(game.player.z - Math.cos(awayAngle) * 44, WORLD.minZ + 14, WORLD.maxZ - 14);
  if (!game.isBlocked(targetX, targetZ, 6, boss.y)) {
    boss.x = targetX;
    boss.z = targetZ;
  }

  // Deploy 2 shield relay pylons around the boss
  const spawnedPylons = [];
  for (let i = 0; i < 2; i++) {
    const a = awayAngle + (i === 0 ? Math.PI * 0.45 : -Math.PI * 0.45);
    const pos = clearPylonLocation(game, boss, a, 18);
    const pylon = game.spawnEnemy(pos.x, pos.z, 'pylon');
    pylon.bossId = boss.id;
    pylon.y = clamp(boss.y - 2 + i * 2, 12, 26);
    spawnedPylons.push(pylon);
  }

  // Summon tactical wing escort (respecting arena cap)
  const activeNonBoss = game.enemies.filter(e => !e.dead && e.type !== 'boss' && e.type !== 'pylon').length;
  if (activeNonBoss < 3) {
    const wingPos = clearPylonLocation(game, boss, awayAngle + Math.PI, 22);
    if (dist(wingPos, game.player) > 18) {
      game.spawnEnemy(wingPos.x, wingPos.z, nextMilestone === 2 ? 'jammer' : 'chaser');
    }
  }

  boss.cd = Math.min(boss.cd || 2, 1.4);
  game.emit('bossPhaseShift', {
    phase: nextMilestone + 1,
    bossName: boss.name || game.bossName,
    pylonIds: spawnedPylons.map(p => p.id),
    x: boss.x,
    y: boss.y,
    z: boss.z,
    text: `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · BREAK RELAY PYLONS!`
  });
}
