import { WORLD, clamp, dist, resolveLoadoutEffects } from './config.js';
import { airDistance } from './air-combat.js';
import { createSarMissionState } from './gameplay-state.js';
import { applyRadioBranchExpansion } from './mission-expansion.js';
import { canStartOptionalCrisis, markOptionalCrisisStarted } from './sortie-director.js';

export const STAGE_TWISTS = [
  {
    stage: 0,
    key: 'harbor_jammer',
    title: '2-ACT PORT DEFENSE',
    short: 'Jammer locks Rescue 02 · Tugboat swarm',
    brief: 'Act 1: Clear the EW Jammer locking Rescue 02 (use pier fuel silos for chain blasts). Act 2: Defend the tugboat & defeat Harbor Warden.',
    lockSite: 1,
    lockKind: 'jammer',
    lockLabel: 'DESTROY EW JAMMER',
    locks: [{ siteIndex: 1, kind: 'jammer', label: 'DESTROY EW JAMMER' }],
    fuelAnchor: { x: 26, z: -20 },
    spawns: [{ x: 34, z: -18, type: 'jammer' }]
  },
  {
    stage: 1,
    key: 'rail_blockade',
    title: 'BLOCKADE RUNNER',
    short: 'Rail AA locks Skytrain · Flak >24 m',
    brief: 'Armored rail AA turrets lock the stalled Skytrain (Rescue 02) and deny high altitude (>24 m). Clear the blockade before rescuing the train.',
    lockSite: 1,
    lockKind: 'flak',
    lockLabel: 'CLEAR RAIL BLOCKADE',
    locks: [{ siteIndex: 1, kind: 'flak', label: 'CLEAR RAIL BLOCKADE' }],
    spawns: [{ x: 18, z: -22, type: 'flak' }, { x: -16, z: -20, type: 'sam' }, { x: 54, z: 18, type: 'interceptor' }]
  },
  {
    stage: 2,
    key: 'blackout_grid',
    title: 'GRID RESTORATION',
    short: '2 Sectors blacked out · Pop Capacitors',
    brief: 'Two island sectors (Rescue 03 & 04) are blacked out. Shatter Grid Capacitors to restore the LZs before Blackout triggers EMP rings.',
    lockSite: 3,
    lockKind: 'capacitor',
    lockLabel: 'SHATTER CAPACITOR RELAY',
    locks: [
      { siteIndex: 2, kind: 'capacitor', label: 'RESTORE SECTOR 03' },
      { siteIndex: 3, kind: 'capacitor', label: 'RESTORE SECTOR 04' }
    ],
    spawns: [{ x: 52, z: -2, type: 'jammer' }, { x: 24, z: 24, type: 'flak' }]
  },
  {
    stage: 3,
    key: 'flak_canyon',
    title: 'LOW-DECK CANYON RUN',
    short: 'Twin Flak (>24 m) · Venturi Shear',
    brief: 'Twin canyon Flak batteries punish flight above 24 m and lock Rescue 02 & 04. Thread deep through ravines and quarry cranes.',
    lockSite: 3,
    lockKind: 'flak',
    lockLabel: 'CLEAR RIDGE FLAK',
    locks: [
      { siteIndex: 3, kind: 'flak', label: 'CLEAR EAST FLAK' },
      { siteIndex: 1, kind: 'flak', label: 'CLEAR WEST FLAK' }
    ],
    spawns: [{ x: 58, z: -48, type: 'flak' }, { x: -38, z: -42, type: 'flak' }]
  },
  {
    stage: 4,
    key: 'frostline_icing',
    title: 'THERMAL BLEED & TRAIN ESCORT',
    short: 'Icing >24 m · Dip low or Coolant [V]',
    brief: 'High-altitude cold above 24 m builds wing ice, capping climb and boost recharge. Skim below 17 m, pass thermal stacks, or fire Coolant [V].',
    lockSite: 4,
    lockKind: 'jammer',
    lockLabel: 'DESTROY LINE JAMMER',
    locks: [
      { siteIndex: 4, kind: 'jammer', label: 'DESTROY LINE JAMMER' },
      { siteIndex: 2, kind: 'flak', label: 'CLEAR FJORD FLAK' }
    ],
    icing: true,
    spawns: [{ x: 74, z: -12, type: 'jammer' }, { x: -46, z: -28, type: 'flak' }]
  },
  {
    stage: 5,
    key: 'citadel_shield',
    title: 'PERIMETER SIEGE',
    short: '3 Rim Radars · Low-Cover (<12 m) bypass',
    brief: 'Three Citadel Radars ring the Crown Island and seal Rescue 06 & 07. Snipe the outer radars or slip inside under 12 m Low Cover.',
    lockSite: 4,
    lockKind: 'radar',
    lockLabel: 'DESTROY RADAR OR FLY LOW',
    locks: [
      { siteIndex: 4, kind: 'radar', label: 'DESTROY RADAR OR FLY LOW', allowLowCoverBypass: true },
      { siteIndex: 3, kind: 'radar', label: 'DESTROY RADAR OR FLY LOW', allowLowCoverBypass: true }
    ],
    radarCount: 3,
    allowLowCoverBypass: true,
    spawns: [{ x: 22, z: 18, type: 'jammer' }, { x: -18, z: -36, type: 'flak' }]
  },
  {
    stage: 6,
    key: 'hydro_flak',
    title: 'RISING SQUALL & SEARCHLIGHT SWEEP',
    short: 'Delta AA & Jammer lock Lockhouses',
    brief: 'Patrolling searchlights and monsoon squalls sweep the delta while Channel Flak and an EW Jammer lock Rescue 04 & 05.',
    lockSite: 3,
    lockKind: 'jammer',
    lockLabel: 'CLEAR EW JAMMER',
    locks: [
      { siteIndex: 3, kind: 'jammer', label: 'CLEAR EW JAMMER' },
      { siteIndex: 4, kind: 'flak', label: 'CLEAR SPILLWAY FLAK' }
    ],
    extraSearchlights: 2,
    spawns: [{ x: 8, z: 42, type: 'jammer' }, { x: 48, z: -42, type: 'flak' }]
  },
  {
    stage: 7,
    key: 'firebreak_race',
    title: 'ACTIVE FIREBREAK RACE',
    short: '2 Lookouts ticking · Cool [V] or Tender',
    brief: 'Advancing fire corridors threaten Ridge Lookouts (Rescue 02 & 05). Drop Coolant [V] to carve safe windows or rescue Tender 06 early.',
    lockSite: 2,
    lockKind: 'flak',
    lockLabel: 'DESTROY RIDGE FLAK',
    locks: [
      { siteIndex: 2, kind: 'flak', label: 'DESTROY RIDGE FLAK' },
      { siteIndex: 4, kind: 'jammer', label: 'CLEAR CANYON JAMMER' }
    ],
    firebreakSites: [1, 4],
    spawns: [{ x: 34, z: -14, type: 'flak' }, { x: -42, z: -26, type: 'jammer' }]
  },
  {
    stage: 8,
    key: 'whiteout_pulses',
    title: 'WHITEOUT BEACON NAVIGATION',
    short: 'Blizzard waves · Flare [X] / Pathfinder [B]',
    brief: 'Heavy whiteouts dim radar every 26 s. Flares [X] or Pathfinder Wingmate [B] light up safe convoy corridors while Borealis sweeps twin beams.',
    lockSite: 3,
    lockKind: 'jammer',
    lockLabel: 'DESTROY ARCTIC JAMMER',
    locks: [
      { siteIndex: 3, kind: 'jammer', label: 'DESTROY ARCTIC JAMMER' },
      { siteIndex: 4, kind: 'flak', label: 'CLEAR SHELF FLAK' }
    ],
    whiteoutPulses: true,
    spawns: [{ x: 64, z: -12, type: 'jammer' }, { x: -38, z: -44, type: 'flak' }]
  },
  {
    stage: 9,
    key: 'caldera_siege',
    title: '3-ACT CALDERA FINALE',
    short: '3 Rim Radars · Tempest Escorts · Hot Exfil',
    brief: 'Act 1: Disable 3 thermal rim radars & evacuate crews. Act 2: Shatter Tempest phase pylons. Act 3: Full-alert Hot Extraction under Seeker pursuit.',
    lockSite: 4,
    lockKind: 'radar',
    lockLabel: 'DESTROY RIM RADAR',
    locks: [
      { siteIndex: 4, kind: 'radar', label: 'DESTROY RIM RADAR' },
      { siteIndex: 5, kind: 'radar', label: 'DESTROY BASALT RADAR' }
    ],
    radarCount: 3,
    spawns: [{ x: 18, z: -60, type: 'flak' }, { x: -42, z: -38, type: 'jammer' }]
  }
];

const URGENT_CALLOUTS = {
  harbor: ['CRANE COLLAPSING ON QUAY', 'PIER FLOODING FAST'],
  canal: ['BARGE BREAKING MOORING', 'BRIDGE DECK FAILING'],
  islands: ['STORM SURGE RISING', 'SEA WALL BREACHING'],
  canyon: ['QUARRY RIG SLIPPING', 'ROCKSLIDE CLOSING IN'],
  snow: ['ICE SHELF CRACKING', 'FROST SHELTER FAILING'],
  citadel: ['CROWN TOWER COLLAPSING', 'RAMPART UNDER FIRE'],
  rain: ['SPILLWAY OVERFLOWING', 'LOCK GATE BUCKLING'],
  wildfire: ['WILDFIRE CLOSING ON LOOKOUT', 'TIMBER RIDGE IGNITING'],
  glacier: ['GLACIER CREVASSE SHIFTING', 'BEACON POWER FAILING'],
  volcano: ['MAGMA VENT ERUPTING', 'CRATER RIM COLLAPSING']
};

export function stageTwistFor(stage = 0) {
  const index = clamp(Number.isFinite(stage) ? Math.floor(stage) : 0, 0, STAGE_TWISTS.length - 1);
  return STAGE_TWISTS[index];
}

export function cabinCapacityFor(aircraft = 'helicopter', upgrades = {}, tacticalMod = 'standard', specializations = {}) {
  return resolveLoadoutEffects({ aircraft, upgrades, tacticalMod, specializations }).cabinCapacity;
}

export function activeUrgentRescue(game) {
  if (!game?.rescues) return null;
  let best = null;
  for (const r of game.rescues) {
    if (r.status !== 'waiting' || !(r.urgentUntil > game.time)) continue;
    if (!best || r.urgentUntil < best.urgentUntil) best = r;
  }
  return best;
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
  game.midSortieUrgentCount = 0;
  game.midSortieUrgentTriggered = false;
  game.radioOrder = null;
  game.radioChoice = null;
  game.radioOrderTriggered = false;
  game.harborAct2Triggered = false;
  game.seekerPodCargoCooldown = 0;
  game.seekerPodTriggeredForCargo = false;

  const fbSites = Array.isArray(twist.firebreakSites) ? twist.firebreakSites : (twist.firebreakSite != null ? [twist.firebreakSite] : []);
  game.firebreakStates = fbSites.map((siteIndex, idx) => ({
    siteIndex,
    timer: idx === 0 ? 85 : 105,
    cooledUntil: 0,
    warned: false,
    failed: false,
    resolved: false,
    bonus: 350
  }));
  game.firebreakState = game.firebreakStates[0] || null;
  game.whiteoutState = twist.whiteoutPulses
    ? { phase: 'clear', nextAt: 24, activeUntil: 0, cycle: 0 }
    : null;

  if (!game.missionOverhaul) return;

  // Stage-specific enemy placements (Jammer / Flak / SAM)
  const spawnedLockTargetsByKind = new Map();
  for (const spec of twist.spawns || []) {
    const pt = safeDropPoint(game, spec.x, spec.z, 26);
    const enemy = game.spawnEnemy(pt.x, pt.z, spec.type);
    if (!spawnedLockTargetsByKind.has(spec.type)) spawnedLockTargetsByKind.set(spec.type, []);
    spawnedLockTargetsByKind.get(spec.type).push(enemy.id);
  }

  // Stage 0: ensure a fuel silo near the pier jammer for chain-detonation
  if (twist.fuelAnchor && !(game.destructibles || []).some(d => !d.dead && d.kind === 'fuel' && dist(d, twist.fuelAnchor) < 28)) {
    const fpt = safeDropPoint(game, twist.fuelAnchor.x, twist.fuelAnchor.z, 18);
    game.destructibles.push({ id: game.nextId++, x: fpt.x, y: 17.5, z: fpt.z, r: 2.2, kind: 'fuel', dead: false });
  }

  // Stage 2: ensure 2 capacitors for dual Grid Restoration locks
  const lockSpecs = twist.locks?.length ? twist.locks : (twist.lockSite != null ? [{ siteIndex: twist.lockSite, kind: twist.lockKind, label: twist.lockLabel, allowLowCoverBypass: !!twist.allowLowCoverBypass }] : []);
  if (lockSpecs.some(l => l.kind === 'capacitor')) {
    const capAnchors = [[38, -28], [-22, -38]];
    let caps = (game.destructibles || []).filter(d => !d.dead && d.kind === 'capacitor');
    let idx = 0;
    while (caps.length < 2 && idx < capAnchors.length) {
      const [cx, cz] = capAnchors[idx++];
      const pt = safeDropPoint(game, cx, cz, 22);
      const cap = { id: game.nextId++, x: pt.x, y: 17.5, z: pt.z, r: 2.2, kind: 'capacitor', dead: false };
      game.destructibles.push(cap);
      caps.push(cap);
    }
  }

  // Stages with Perimeter/Rim Radars: ensure exact radarCount (e.g. 3 for Citadel & Caldera)
  if (twist.radarCount) {
    const radarAnchors = [[36, -34], [-34, -54], [48, 26], [-48, -18]];
    let radars = (game.destructibles || []).filter(d => !d.dead && d.kind === 'radar');
    let idx = 0;
    while (radars.length < twist.radarCount && idx < radarAnchors.length) {
      const [rx, rz] = radarAnchors[idx++];
      const pt = safeDropPoint(game, rx, rz, 22);
      const rad = { id: game.nextId++, x: pt.x, y: 17.5, z: pt.z, r: 2.2, kind: 'radar', dead: false };
      game.destructibles.push(rad);
      radars.push(rad);
    }
  }

  // Extra searchlights on Rainfall Basin or Blackout Grid risk mod
  const extraLights = (twist.extraSearchlights || 0) + (game.riskMod === 'blackout_comms' ? 1 : 0);
  if (extraLights > 0 && game.searchlights) {
    const extraAnchors = [[-22, 12], [28, -12], [0, -34]];
    for (let i = 0; i < extraLights && i < extraAnchors.length; i++) {
      const [lx, lz] = extraAnchors[i];
      const pt = safeDropPoint(game, lx, lz, 24);
      game.searchlights.push({
        id: game.nextId++, x: pt.x, y: 2, z: pt.z, range: 26,
        baseAngle: i * 1.4, angle: i * 1.4, sweepArc: 1.05, speed: 0.72, phase: i * 1.7, alert: false
      });
    }
  }

  // Register 1-2 Zone Locks per stage (never locking the final boss-gated site)
  const capIds = (game.destructibles || []).filter(d => !d.dead && d.kind === 'capacitor').map(d => d.id);
  const radIds = (game.destructibles || []).filter(d => !d.dead && d.kind === 'radar').map(d => d.id);
  const barIds = (game.destructibles || []).filter(d => !d.dead && d.kind === 'barricade').map(d => d.id);
  let capCursor = 0;
  let barCursor = 0;
  for (const spec of lockSpecs) {
    if (spec.siteIndex >= game.rescues.length - 1) continue;
    let targetIds = [];
    if (spec.kind === 'capacitor') {
      if (capIds.length) {
        targetIds = [capIds[capCursor % capIds.length]];
        capCursor++;
      }
    } else if (spec.kind === 'radar') {
      targetIds = [...radIds];
    } else if (spec.kind === 'barricade') {
      if (barIds.length) {
        targetIds = [barIds[barCursor % barIds.length]];
        barCursor++;
      }
    } else {
      const pool = spawnedLockTargetsByKind.get(spec.kind) || [];
      if (pool.length) {
        const picked = pool.shift();
        targetIds = [picked];
      } else {
        // Fallback: spawn dedicated guard at site perimeter
        const site = game.rescues[spec.siteIndex];
        const pt = safeDropPoint(game, site.x * 0.75, site.z * 0.75, 24);
        const guard = game.spawnEnemy(pt.x, pt.z, spec.kind === 'sam' || spec.kind === 'flak' ? spec.kind : 'jammer');
        targetIds = [guard.id];
      }
    }
    if (targetIds.length) {
      game.zoneLocks.push({
        siteIndex: spec.siteIndex,
        kind: spec.kind,
        targetIds,
        label: spec.label,
        allowLowCoverBypass: !!(spec.allowLowCoverBypass ?? twist.allowLowCoverBypass)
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

  const targetIds = Array.isArray(lock.targetIds) ? lock.targetIds : [];
  if (lock.persistent && targetIds.length === 0) {
    return {
      locked: true,
      kind: lock.kind,
      label: lock.label,
      target: null
    };
  }

  let activeTargets = [];
  if (lock.kind === 'capacitor' || lock.kind === 'radar' || lock.kind === 'barricade' || lock.kind === 'flood_surge') {
    activeTargets = (game.destructibles || []).filter(d => !d.dead && targetIds.includes(d.id));
  } else {
    activeTargets = (game.enemies || []).filter(e => !e.dead && targetIds.includes(e.id));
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
    if (lock.persistent) continue;
    const targetIds = Array.isArray(lock.targetIds) ? lock.targetIds : [];
    const alive = (lock.kind === 'capacitor' || lock.kind === 'radar' || lock.kind === 'barricade' || lock.kind === 'flood_surge')
      ? (game.destructibles || []).some(d => !d.dead && targetIds.includes(d.id))
      : (game.enemies || []).some(e => !e.dead && targetIds.includes(e.id));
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

export function spawnSeekerPod(game, reason = 'pursuit') {
  if (!game?.missionOverhaul || game.state !== 'playing') return [];
  const p = game.player;
  const spawned = [];
  const baseAngle = Math.atan2(p.vx || 0, -(p.vz || -1)) + Math.PI;
  for (let i = 0; i < 2; i++) {
    const a = baseAngle + (i === 0 ? 0.55 : -0.55);
    const sx = clamp(p.x + Math.sin(a) * 56, WORLD.minX + 10, WORLD.maxX - 10);
    const sz = clamp(p.z - Math.cos(a) * 56, WORLD.minZ + 10, WORLD.maxZ - 10);
    if (dist({ x: sx, z: sz }, p) < 22) continue;
    const e = game.spawnEnemy(sx, sz, 'interceptor');
    e.seekerPod = true;
    e.y = clamp(p.y + (i === 0 ? 3 : -2), 14, 34);
    e.pass = { phase: 'patrol', bank: 0, direction: 0, remaining: 0, feedbackUntil: 0 };
    spawned.push(e);
  }
  if (spawned.length) {
    game.emit('seekerPod', {
      reason,
      count: spawned.length,
      x: spawned[0].x,
      y: spawned[0].y,
      z: spawned[0].z,
      text: 'SEEKER INTERCEPTOR POD INBOUND · EVADE [SHIFT] OR FLARE [X]'
    });
  }
  return spawned;
}

function triggerDynamicUrgentCall(game) {
  if (!game.urgentRescuesEnabled || game.endless) return;
  const maxCalls = game.totalRescues >= 6 ? 2 : 1;
  if ((game.midSortieUrgentCount || 0) >= maxCalls) return;
  if (activeUrgentRescue(game)) return;
  if (!canStartOptionalCrisis(game, 'mid_sortie_urgent')) return;

  const nextCallNum = (game.midSortieUrgentCount || 0) + 1;
  const minTime = nextCallNum === 1 ? 24 : 58;
  const minRescued = nextCallNum === 1 ? Math.max(1, Math.floor(game.totalRescues * 0.3)) : Math.max(2, Math.floor(game.totalRescues * 0.6));
  if (game.rescuedCount < minRescued && game.time < minTime) return;

  const finalIndex = game.totalRescues - 1;
  const candidates = game.rescues
    .filter(r => r.status === 'waiting' && r.index !== finalIndex && r.index !== game.urgentSiteIndex && !(r.urgentUntil > game.time) && !game.isRescueLocked?.(r))
    .sort((a, b) => dist(game.player, b) - dist(game.player, a));
  game.midSortieUrgentCount = nextCallNum;
  game.midSortieUrgentTriggered = true;
  const pick = candidates[0];
  if (!pick) return;

  const duration = 40;
  game.urgentSiteIndex = pick.index;
  pick.urgentUntil = game.time + duration;
  markOptionalCrisisStarted(game, 'mid_sortie_urgent');
  const num = String(pick.index + 1).padStart(2, '0');
  const lines = URGENT_CALLOUTS[game.mission.mapKind] || URGENT_CALLOUTS.harbor;
  const flavor = lines[(nextCallNum - 1) % lines.length];
  game.emit('urgentCall', {
    siteIndex: pick.index,
    x: pick.x,
    y: pick.y,
    z: pick.z,
    until: pick.urgentUntil,
    text: `GOLDEN HOUR · ${flavor} AT RESCUE ${num} (${duration}s · +300)`
  });
}

function buildRadioBranches(game) {
  const hasJammer = game.enemies.some(e => !e.dead && e.type === 'jammer');
  const hasFlak = game.enemies.some(e => !e.dead && e.type === 'flak');
  const hasBomber = game.enemies.some(e => !e.dead && e.type === 'bomber');
  const hasCap = (game.destructibles || []).some(d => !d.dead && (d.kind === 'capacitor' || d.kind === 'fuel' || d.kind === 'radar'));

  const primary = hasJammer
    ? { kind: 'kill_jammer', title: 'SILENCE EW JAMMER', short: 'Drop Jammer', reward: 350 }
    : hasFlak
    ? { kind: 'kill_flak', title: 'NEUTRALIZE FLAK AA', short: 'Clear Flak', reward: 350 }
    : hasBomber
    ? { kind: 'kill_bomber', title: 'INTERCEPT BOMBER', short: 'Drop Bomber', reward: 350 }
    : { kind: 'detonate_site', title: 'SABOTAGE SUPPLY NODE', short: 'Blast Depot', reward: 300 };

  const secondary = !game.bonusSpotter && !game.bossSpawned && game.stage >= 1 && !game.endless
    ? { kind: 'bonus_spotter', title: 'RESCUE DOWNED SPOTTER', short: 'Spotter', reward: 600 }
    : hasCap && primary.kind !== 'detonate_site'
    ? { kind: 'detonate_site', title: 'SABOTAGE SUPPLY NODE', short: 'Blast Depot', reward: 325 }
    : !game.endless && game.stage >= 1
    ? { kind: 'supply_crate', title: 'SECURE SUPPLY CRATE', short: 'Supply Drop', reward: 350 }
    : { kind: 'low_cover_ambush', title: 'LOW-COVER AMBUSH', short: 'Low Ambush', reward: 400 };

  return [primary, secondary];
}

export function chooseRadioOrder(game, branchIndex = 0) {
  const choice = game?.radioChoice;
  if (!choice || choice.resolved) return false;
  const picked = choice.options[clamp(branchIndex, 0, choice.options.length - 1)];
  choice.resolved = true;
  game.radioChoice = null;
  game.radioOrder = {
    kind: picked.kind,
    title: `RADIO ORDER · ${picked.title}`,
    progress: 0,
    target: 1,
    reward: picked.reward,
    status: 'active'
  };
  game.emit('radioOrder', {
    order: game.radioOrder,
    text: `${game.radioOrder.title} · +${picked.reward} +1 ROCKET`
  });
  applyRadioBranchExpansion(game, picked.kind);
  return true;
}

function maybeTriggerRadioOrder(game) {
  if (!game.missionOverhaul || game.endless) return;
  if (game.radioChoice && !game.radioChoice.resolved && game.time >= game.radioChoice.expiresAt) {
    chooseRadioOrder(game, 0);
    return;
  }
  if (game.radioOrderTriggered) return;
  if (game.time < 22 && game.rescuedCount < 1) return;
  if (!canStartOptionalCrisis(game, 'radio_choice')) return;
  game.radioOrderTriggered = true;

  const options = buildRadioBranches(game);
  game.radioChoice = {
    options,
    expiresAt: game.time + 7.5,
    resolved: false
  };
  markOptionalCrisisStarted(game, 'radio_choice');
  game.emit('radioChoice', {
    options,
    text: `RADIO DISPATCH · [1] ${options[0].short.toUpperCase()} (+${options[0].reward}) OR [2] ${options[1].short.toUpperCase()} (+${options[1].reward})`
  });
}

export function advanceRadioOrder(game, eventKind) {
  if (game.radioChoice && !game.radioChoice.resolved) {
    const matchIdx = game.radioChoice.options.findIndex(o => o.kind === eventKind);
    if (matchIdx >= 0) chooseRadioOrder(game, matchIdx);
  }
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

export function onRescueCompletedOverhaul(game, rescue) {
  if (!game.missionOverhaul) return;
  // Stage 0 (Harbor Lights) Act 2: after clearing Rescue 02, drone swarm pressures the moving boat
  if (game.stage === 0 && !game.harborAct2Triggered && rescue?.index === 1 && !game.bossSpawned) {
    game.harborAct2Triggered = true;
    const boat = game.rescues[2];
    if (boat) {
      for (let i = 0; i < 2; i++) {
        const pt = safeDropPoint(game, boat.x + (i === 0 ? -16 : 16), boat.z - 16, 20);
        game.spawnEnemy(pt.x, pt.z, i === 0 ? 'chaser' : 'drone');
      }
      game.emit('actShift', { text: 'ACT 2 · PROTECT THE RESCUE TUGBOAT FROM PORT DRONES!' });
    }
  }
  // Carrying >= 2 survivors triggers a Seeker Interceptor Pod pursuit flight
  if (!game.endless && game.cargo >= 2 && !game.seekerPodTriggeredForCargo && (game.seekerPodCargoCooldown ?? 0) <= 0) {
    game.seekerPodTriggeredForCargo = true;
    game.seekerPodCargoCooldown = 28;
    spawnSeekerPod(game, 'cargo');
  }
}

export function updateStageOverhaul(game, dt) {
  if (!game.missionOverhaul) return;
  const p = game.player;

  game.seekerPodCargoCooldown = Math.max(0, (game.seekerPodCargoCooldown ?? 0) - dt);
  if (game.cargo < 2) game.seekerPodTriggeredForCargo = false;

  clearExpiredZoneLocks(game);
  updateJammerEffects(game);
  maybeTriggerRadioOrder(game);
  triggerDynamicUrgentCall(game);

  // Stage 2 (Afterlight) searchlight corridor restore: flying briefly inside a searchlight illuminates a blacked-out capacitor lock if still locked
  // Stage 4 (Frostline) Rotor / Wing Icing buildup at sustained high/exposed altitude
  if (game.stageTwist?.icing) {
    const nearThermalStack = game.inBaseServiceZone ||
      game.rescues.some(r => r.platform?.type === 'train' && dist(p, r) < 16) ||
      (game.destructibles || []).some(d => !d.dead && d.kind === 'fuel' && dist(p, d) < 15);
    const frozenAir = p.y > 23.5 || game.weatherFront?.phase === 'active';
    const thawing = p.y < 16.5 || (p.winchBoost ?? 0) > 0 || nearThermalStack;
    if (thawing) {
      p.icing = Math.max(0, (p.icing ?? 0) - dt * 0.28);
    } else if (frozenAir) {
      const pathfinderRelief = game.wingmateDoctrine === 'pathfinder' ? 0.55 : 1;
      const rate = (game.weatherFront?.phase === 'active' ? 0.055 : 0.032) * pathfinderRelief;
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
    const boss = game.boss;
    const bossFreezing = boss && !boss.dead && (boss.phase || 0) >= 1
      && ['Whiteout', 'Borealis'].includes(boss.name || game.bossName) && p.y > 23;
    if (!bossFreezing) p.icing = Math.max(0, (p.icing ?? 0) - dt * 0.4);
  }

  // Stage 7 (Wildfire Reach) Active Firebreak countdown across 2 remote ridge lookouts
  const tender = game.stage === 7 ? game.rescues.find(r => r.platform?.type === 'convoy') : null;
  const tenderRescued = Boolean(tender && tender.status !== 'waiting');
  for (const fb of game.firebreakStates || []) {
    if (fb.resolved) continue;
    const site = game.rescues[fb.siteIndex];
    if (!site || site.status !== 'waiting') {
      if (!fb.failed && fb.timer > 0) {
        fb.resolved = true;
        const pts = game._addScore(fb.bonus);
        game.emit('firebreakSaved', { text: `FIREBREAK HELD ON RESCUE ${String(fb.siteIndex + 1).padStart(2, '0')} · +${pts} BONUS` });
      } else {
        fb.resolved = true;
      }
      continue;
    }
    if ((p.winchBoost ?? 0) > 0 && dist(p, site) < 42) {
      fb.cooledUntil = Math.max(fb.cooledUntil || 0, game.time + 14);
    }
    if (tenderRescued && !fb._tenderCooled) {
      fb._tenderCooled = true;
      fb.cooledUntil = Math.max(fb.cooledUntil || 0, game.time + 18);
    }
    if (game.time > (fb.cooledUntil || 0)) {
      fb.timer = Math.max(0, fb.timer - dt);
      if (fb.timer < 25 && !fb.warned) {
        fb.warned = true;
        const num = String(fb.siteIndex + 1).padStart(2, '0');
        game.emit('firebreakWarn', { text: `FIREBREAK SURGE ON RESCUE ${num} · COOL [V] OR WINCH SOON!` });
      }
      if (fb.timer <= 0 && !fb.failed) {
        fb.failed = true;
        fb.resolved = true;
        fb.bonus = 0;
        const num = String(fb.siteIndex + 1).padStart(2, '0');
        game.emit('firebreakBurned', { text: `FIREBREAK OVERRUN AT RESCUE ${num} · HEAT PENALTY` });
      }
    }
  }
  game.firebreakState = (game.firebreakStates || []).find(fb => !fb.resolved) || game.firebreakStates?.[0] || null;

  // Stage 8 (Polar Crown) Whiteout Radar Squalls pierced by Flares [X] or Pathfinder Doctrine [B]
  const ws = game.whiteoutState;
  if (ws) {
    if (game.wingmateDoctrine === 'pathfinder' || (p.flareActive ?? 0) > 0) {
      ws.phase = 'clear';
    } else if (game.time >= ws.nextAt) {
      ws.phase = 'squall';
      ws.activeUntil = game.time + 8.0;
      ws.nextAt = game.time + 26;
      ws.cycle++;
      game.emit('whiteoutPulse', { text: 'WHITEOUT SQUALL · FLARE [X] OR PATHFINDER [B] LIGHTS BEACONS' });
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
  const linkedEscorts = (game.enemies || []).filter(e => !e.dead && e.bossGuardId === boss.id);
  if (linkedEscorts.length > 0) return boss.phaseDefenseMode === 'ew_jammer_node' ? 0.55 : 0.62;
  if ((boss.cryoArmorUntil ?? 0) > (game.time ?? 0) && (boss.coolantStaggerUntil ?? 0) <= (game.time ?? 0)) return 0.58;
  if ((boss.thermalArmorUntil ?? 0) > (game.time ?? 0) && (boss.coolantStaggerUntil ?? 0) <= (game.time ?? 0)) return 0.55;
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

export const BOSS_DEFENSE_BY_STAGE = [
  'relay_pylons',       // Stage 1: Harbor Warden
  'wing_escort',        // Stage 2: Crosswind
  'ew_jammer_node',     // Stage 3: Blackout
  'relay_pylons',       // Stage 4: Redline
  'cryo_vent_armor',    // Stage 5: Whiteout
  'citadel_bastion',    // Stage 6: Daybreak
  'ew_jammer_node',     // Stage 7: Maelstrom
  'thermal_overcharge', // Stage 8: Firebrand
  'relay_pylons',       // Stage 9: Borealis
  'caldera_seeker_wing' // Stage 10: Tempest
];

export function bossDefenseModeForStage(stage = 0) {
  return BOSS_DEFENSE_BY_STAGE[clamp(Math.floor(stage || 0), 0, BOSS_DEFENSE_BY_STAGE.length - 1)] || 'relay_pylons';
}

export function handleBossPhaseShift(game, boss) {
  if (!game.missionOverhaul || !boss || boss.dead || boss.type !== 'boss') return;
  const ratio = boss.hp / Math.max(1, boss.maxHp);
  const nextMilestone = ratio <= 0.30 ? 2 : ratio <= 0.60 ? 1 : 0;
  const currentMilestone = boss.phaseMilestone || 0;
  if (nextMilestone <= currentMilestone) return;

  boss.phaseMilestone = nextMilestone;
  boss.phase = Math.max(boss.phase || 0, nextMilestone);
  const defenseMode = BOSS_DEFENSE_BY_STAGE[game.stage] || 'relay_pylons';
  boss.phaseDefenseMode = defenseMode;

  // Clear old leftover pylons/guards before spawning fresh phase defenses
  for (const e of game.enemies) {
    if (!e.dead && (e.type === 'pylon' && e.bossId === boss.id)) e.dead = true;
  }

  // Reposition boss dynamically across the arena
  const awayAngle = Math.atan2(boss.x - game.player.x, -(boss.z - game.player.z)) + (nextMilestone === 1 ? 1.15 : -1.15);
  const targetX = clamp(game.player.x + Math.sin(awayAngle) * 44, WORLD.minX + 14, WORLD.maxX - 14);
  const targetZ = clamp(game.player.z - Math.cos(awayAngle) * 44, WORLD.minZ + 14, WORLD.maxZ - 14);
  if (!game.isBlocked(targetX, targetZ, 6, boss.y)) {
    boss.x = targetX;
    boss.z = targetZ;
  }

  const activeCapCount = (game.destructibles || []).filter(d => !d.dead && d.kind === 'capacitor').length;
  const weakenRatio = game.capacitorWeakenedBoss ? (game.tacticalLinks?.pylonWeakenRatio ?? 0.35) : 0;
  const pylonHpScale = activeCapCount > 0 ? 1.4 : Math.max(0.25, 1 - weakenRatio);

  const spawnedPylons = [];
  const skipPhase1Pylons = nextMilestone === 1 && game.bossShieldStripped;
  let phaseBanner = '';

  if (defenseMode === 'relay_pylons') {
    if (!skipPhase1Pylons) {
      for (let i = 0; i < 2; i++) {
        const a = awayAngle + (i === 0 ? Math.PI * 0.45 : -Math.PI * 0.45);
        const pos = clearPylonLocation(game, boss, a, 18);
        const pylon = game.spawnEnemy(pos.x, pos.z, 'pylon');
        pylon.bossId = boss.id;
        pylon.hp = Math.round(pylon.hp * pylonHpScale);
        pylon.maxHp = pylon.hp;
        pylon.y = clamp(boss.y - 2 + i * 2, 12, 26);
        spawnedPylons.push(pylon);
      }
    }
    phaseBanner = skipPhase1Pylons
      ? `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · SHIELD RELAYS PRE-STRIPPED!`
      : `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · BREAK ${activeCapCount > 0 ? 'CAPACITOR-CHARGED ' : ''}RELAY PYLONS!`;
  } else if (defenseMode === 'wing_escort' || defenseMode === 'caldera_seeker_wing') {
    if (!skipPhase1Pylons) {
      const count = defenseMode === 'caldera_seeker_wing' ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const a = awayAngle + (i === 0 ? 0.65 : -0.65);
        const pos = clearPylonLocation(game, boss, a, 20);
        const wing = game.spawnEnemy(pos.x, pos.z, 'interceptor');
        wing.bossGuardId = boss.id;
        wing.pass = { phase: 'patrol', bank: 0, direction: 0, remaining: 0, feedbackUntil: 0 };
      }
    }
    phaseBanner = `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · DROP ESCORT INTERCEPTORS!`;
  } else if (defenseMode === 'ew_jammer_node') {
    if (!skipPhase1Pylons) {
      const pos = clearPylonLocation(game, boss, awayAngle + 0.5, 19);
      const jam = game.spawnEnemy(pos.x, pos.z, 'jammer');
      jam.bossGuardId = boss.id;
    }
    phaseBanner = `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · DESTROY EW SHROUD NODE!`;
  } else if (defenseMode === 'citadel_bastion') {
    if (!skipPhase1Pylons) {
      const pos = clearPylonLocation(game, boss, awayAngle + 0.4, 17);
      const guard = game.spawnEnemy(pos.x, pos.z, 'shield');
      guard.bossGuardId = boss.id;
    }
    phaseBanner = `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · FLANK BASTION AEGIS ESCORT!`;
  } else if (defenseMode === 'cryo_vent_armor') {
    if (!skipPhase1Pylons) {
      boss.cryoArmorUntil = (game.time ?? 0) + 9.0;
    }
    phaseBanner = `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · CRYO SHELL ACTIVE - DUMP COOLANT OR ROCKET!`;
  } else if (defenseMode === 'thermal_overcharge') {
    if (!skipPhase1Pylons) {
      boss.thermalArmorUntil = (game.time ?? 0) + 9.0;
    }
    phaseBanner = `${String(boss.name || game.bossName).toUpperCase()} PHASE ${nextMilestone + 1} · HEAT SHIELD OVERCHARGED - COOLANT DOUSE!`;
  }

  // Summon tactical wing escort on relay_pylon stages if arena is light
  if (defenseMode === 'relay_pylons') {
    const activeNonBoss = game.enemies.filter(e => !e.dead && e.type !== 'boss' && e.type !== 'pylon').length;
    if (activeNonBoss < 3) {
      const wingPos = clearPylonLocation(game, boss, awayAngle + Math.PI, 22);
      if (dist(wingPos, game.player) > 18) {
        const wingType = nextMilestone === 2 ? 'jammer' : 'interceptor';
        const escort = game.spawnEnemy(wingPos.x, wingPos.z, wingType);
        if (wingType === 'interceptor') {
          escort.pass = { phase: 'patrol', bank: 0, direction: 0, remaining: 0, feedbackUntil: 0 };
        }
      }
    }
  }

  boss.cd = Math.min(boss.cd || 2, 1.35);
  game.emit('bossPhaseShift', {
    phase: nextMilestone + 1,
    defenseMode,
    bossName: boss.name || game.bossName,
    pylonIds: spawnedPylons.map(p => p.id),
    capacitorBoosted: activeCapCount > 0,
    x: boss.x,
    y: boss.y,
    z: boss.z,
    text: phaseBanner
  });
}
