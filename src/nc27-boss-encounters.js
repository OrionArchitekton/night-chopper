// Distances are world metres. These pilots share one warning volume so
// the chase view, HUD and the strike all use exactly the same coordinates.
import { WORLD, clamp } from './config.js';
import { getBossSignatureConfig } from './boss-signatures.js';

const HARBOR = 'Harbor Warden';
const DAYBREAK = 'Daybreak';
const IRONCLAD = 'Ironclad';
const TEMPEST = 'Tempest';
const BAND_OFFSET = 1.5;
const TELL_SECONDS = { rookie: 3.2, pilot: 2.5, ace: 2.1 };

function isDaybreakName(name) {
  return name === DAYBREAK || name === IRONCLAD;
}

export function createBossEncounter(name) {
  if (name !== HARBOR && !isDaybreakName(name) && name !== TEMPEST) return null;
  const cfg = getBossSignatureConfig(name);
  return {
    phase: 'idle',
    beat: 'sweep',
    cycle: 0,
    remaining: 0,
    duration: 0,
    lane: null,
    coreOpen: false,
    targetHeight: null,
    signatureKind: cfg?.signatureKind ?? 'sweep',
    weakpoints: cfg ? [...cfg.weakpoints] : [],
    phaseThresholds: cfg ? [...cfg.phaseThresholds] : [0.6, 0.3],
    counterplay: cfg?.counterplay?.primary ?? '',
    hitstopMs: cfg?.hitstopMs ?? 42,
  };
}

export function laneContains(lane, point) {
  if (!lane || Math.abs(point.y - lane.y) > lane.halfHeight) return false;
  const dx = point.x - lane.x, dz = point.z - lane.z;
  const sin = Math.sin(lane.angle), cos = Math.cos(lane.angle);
  return Math.abs(dx * sin - dz * cos) <= lane.halfLength &&
    Math.abs(dx * cos + dz * sin) <= lane.halfWidth;
}

function lockLane(game, boss, duration, preferUp) {
  const p = game.player;
  const limits = game.altitudeLimits(p.x, p.z, p.y);
  const canClimb = limits.max >= p.y + 4, canDive = limits.min <= p.y - 4;
  if (!canClimb && !canDive) return null;
  const up = canClimb && (preferUp || !canDive);
  const speed = Math.hypot(p.vx, p.vz);
  const angle = speed > 3 ? Math.atan2(p.vx, -p.vz) : Math.atan2(p.x - boss.x, boss.z - p.z);
  // A level airplane continuing on its present course stays in the lane.
  // Lock all axes now; subsequent turns, climbs and dives never drag the tell.
  const lead = speed * duration / 2;
  return {
    x: p.x + Math.sin(angle) * lead, z: p.z - Math.cos(angle) * lead,
    y: p.y + (up ? -BAND_OFFSET : BAND_OFFSET), angle,
    halfLength: 21 + lead, halfWidth: 8, halfHeight: 4,
    escape: up ? 'up' : 'down',
  };
}

function setPhase(encounter, phase, duration) {
  encounter.phase = phase;
  encounter.remaining = encounter.duration = duration;
}

function enterRecovery(boss, encounter, recoveryScale) {
  encounter.coreOpen = true;
  if (encounter.lane) {
    encounter.targetHeight = encounter.lane.y + (encounter.lane.escape === 'up' ? BAND_OFFSET : -BAND_OFFSET);
  }
  encounter.lane = null;
  boss.warning = 0;
  setPhase(encounter, 'recovery', 2.4 * recoveryScale);
}

function spawnEncounterHazard(game, x, z, y, { r = 9.5, delay = 1.75, life = 2.25, damage = 22 } = {}) {
  const hx = clamp(x, WORLD.minX + 10, WORLD.maxX - 10);
  const hz = clamp(z, WORLD.minZ + 10, WORLD.maxZ - 10);
  if (game.sheltered?.({ x: hx, z: hz, y })) return;
  game.hazards.push({
    id: game.nextId++,
    kind: 'boss',
    x: hx,
    z: hz,
    y,
    r,
    age: 0,
    delay,
    life,
    hit: false,
    damage,
  });
}

function firePhaseStrikeExtras(game, boss, encounter) {
  const phase = boss.phase || 0;
  if (phase < 1 || !encounter.lane) return;
  const p = game.player;
  const lane = encounter.lane;
  const pitch = clamp(Math.atan2(lane.y - boss.y, Math.max(1, Math.hypot(lane.x - boss.x, lane.z - boss.z))), -Math.PI / 3, Math.PI / 3);

  if (boss.name === TEMPEST) {
    if (encounter.beat === 'shift' || phase >= 2) {
      const bolts = phase >= 2 ? 5 : 3;
      const half = (bolts - 1) / 2;
      for (let i = 0; i < bolts; i++) {
        game.shoot(boss, lane.angle + (i - half) * 0.14, { pitch, enemy: true, speed: 40, damage: 15 });
      }
    }
    if (encounter.beat === 'shift') {
      const offsets = phase >= 2 ? [-11, 11] : [0];
      for (const off of offsets) {
        spawnEncounterHazard(game, p.x + p.vx * 0.25 + off, p.z + p.vz * 0.25, p.y, { r: 9.5, delay: 1.75, life: 2.25, damage: 24 });
      }
    }
    return;
  }

  const bolts = phase >= 2 ? 5 : 3;
  const half = (bolts - 1) / 2;
  for (let i = 0; i < bolts; i++) {
    game.shoot(boss, lane.angle + (i - half) * 0.13, { pitch, enemy: true, speed: 38, damage: 14 });
  }
  if (phase >= 2) {
    spawnEncounterHazard(game, p.x + p.vx * 0.25, p.z + p.vz * 0.25, p.y, {
      r: boss.name === HARBOR ? 8.5 : 9,
      delay: boss.name === HARBOR ? 1.8 : 1.7,
      life: 2.2,
      damage: boss.name === HARBOR ? 18 : 22,
    });
  }
}

function beginTell(game, boss) {
  const e = boss.encounter;
  const daybreak = isDaybreakName(boss.name);
  const shift = daybreak || (boss.name === TEMPEST && e.cycle % 2 === 1);
  const preferUp = !shift || (daybreak && e.cycle % 2 === 1);
  const phaseSpeed = (boss.phase || 0) >= 2 ? 0.78 : (boss.phase || 0) === 1 ? 0.88 : 1;
  const duration = Math.max(1.45, (TELL_SECONDS[game.difficulty] - (boss.name === TEMPEST && shift ? .35 : 0)) * phaseSpeed);
  const lane = lockLane(game, boss, duration, preferUp);
  if (!lane) return;
  e.cycle++;
  e.beat = shift ? 'shift' : 'sweep';
  e.lane = lane;
  // Daybreak and the second Tempest beat change elevation, then expose a
  // stationary, easier-to-hit core at the altitude where the tell began.
  e.targetHeight = shift ? game.player.y + (lane.escape === 'down' ? 14 : -12) : null;
  setPhase(e, 'tell', duration);
  boss.warning = duration;
  game.emit('bossTell', { bossName: boss.name, beat: e.beat, cycle: e.cycle });
}

export function moveEncounterHeight(boss, limits, dt) {
  const target = clamp(boss.encounter.targetHeight, limits.min, limits.max);
  const step = clamp(target - boss.y, -9 * dt, 9 * dt);
  boss.vy = dt > 0 ? step / dt : 0;
  boss.y = clamp(boss.y + step, limits.min, limits.max);
}

function syncEncounterTelegraph(boss) {
  const e = boss?.encounter;
  if (!e) return;
  if (e.phase === 'tell' && e.lane) {
    const lane = e.lane;
    const isLightning = boss.name === TEMPEST && e.beat === 'shift';
    const startX = lane.x - Math.sin(lane.angle) * lane.halfLength;
    const startZ = lane.z + Math.cos(lane.angle) * lane.halfLength;
    boss.bossTelegraph = {
      kind: isLightning ? 'lightning' : 'corridor',
      phase: 'tell',
      remaining: e.remaining,
      duration: Math.max(0.1, e.duration || 2.5),
      x: isLightning ? lane.x : startX,
      y: lane.y,
      z: isLightning ? lane.z : startZ,
      angle: lane.angle,
      halfWidth: lane.halfWidth,
      r: Math.max(24, lane.halfLength * 2 - 12),
      escape: lane.escape,
      color: boss.name === HARBOR ? '#ffad66' : boss.name === TEMPEST ? '#ff6f59' : '#ffd269',
    };
  } else if ((e.phase === 'recovery' || e.phase === 'vulnerable') && e.coreOpen) {
    const rem = e.phase === 'vulnerable' ? (e.timer ?? 0) : e.remaining;
    boss.bossTelegraph = {
      kind: 'ring',
      phase: 'open',
      remaining: rem,
      duration: Math.max(0.1, e.duration || 2.0),
      x: boss.x,
      y: boss.y,
      z: boss.z,
      r: 14,
      angle: boss.angle || 0,
      color: '#6fffe0',
    };
  } else {
    boss.bossTelegraph = null;
  }
}

export function updateBossEncounter(game, boss, dt) {
  const e = boss.encounter;
  // Advance at most one phase per simulation step. A hitch can never skip
  // from acquiring a target through a damaging strike in one update.
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  const stepDt = Math.min(dt, .05);

  if (e.phase === 'vulnerable') {
    e.timer = Math.max(0, (e.timer ?? 0) - stepDt);
    e.coreOpen = e.timer > 0;
    boss.warning = 0;
    if (e.timer <= 0) {
      e.phase = 'idle';
      e.targetHeight = null;
    }
    syncEncounterTelegraph(boss);
    return;
  }

  e.remaining = Math.max(0, e.remaining - stepDt);
  boss.warning = e.phase === 'tell' ? e.remaining : 0;

  const recoveryScale = (boss.phase || 0) >= 2 ? 0.72 : (boss.phase || 0) === 1 ? 0.85 : 1;
  if (e.phase === 'tell') {
    if (boss.name === HARBOR && (game.player?.flareActive ?? 0) > 0) {
      enterRecovery(boss, e, recoveryScale);
      syncEncounterTelegraph(boss);
      game.emit('bossSignature', {
        bossName: boss.name,
        kind: e.signatureKind || 'spotlight_sweep',
        interrupted: true,
        x: boss.x,
        y: boss.y,
        z: boss.z,
      });
      return;
    }
    if ((isDaybreakName(boss.name) || boss.name === TEMPEST) && (boss.coolantStaggerUntil ?? 0) > game.time) {
      enterRecovery(boss, e, recoveryScale);
      syncEncounterTelegraph(boss);
      return;
    }
  }

  if (e.remaining > 0) {
    syncEncounterTelegraph(boss);
    return;
  }

  if (e.phase === 'tell') {
    // Consume this warning before damage can emit, respawn or end the run.
    setPhase(e, 'strike', .4);
    syncEncounterTelegraph(boss);
    if (laneContains(e.lane, game.player)) game.damage(boss.name === HARBOR ? 20 : 26);
    firePhaseStrikeExtras(game, boss, e);
    game.emit('enemyFire');
    return;
  }
  if (e.phase === 'strike') {
    if (boss.name === TEMPEST && e.beat === 'sweep') {
      setPhase(e, 'idle', .65 * recoveryScale);
      e.lane = null;
    } else {
      enterRecovery(boss, e, recoveryScale);
    }
    syncEncounterTelegraph(boss);
    return;
  }
  // Idle or finished recovering. Hold fire outside engagement range. Always
  // acquire a new lane and give it its full warning when the pilot returns.
  e.coreOpen = false;
  e.targetHeight = null;
  e.phase = 'idle';
  if (Math.hypot(game.player.x - boss.x, game.player.z - boss.z) < 85) beginTell(game, boss);
  syncEncounterTelegraph(boss);
}
