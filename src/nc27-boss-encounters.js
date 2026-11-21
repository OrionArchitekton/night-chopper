// Distances are world metres. These three pilots share one warning volume so
// the chase view, HUD and the strike all use exactly the same coordinates.
import { clamp } from './config.js';

const HARBOR = 'Harbor Warden';
const DAYBREAK = 'Daybreak';
const TEMPEST = 'Tempest';
const BAND_OFFSET = 1.5;
const TELL_SECONDS = { rookie: 3.2, pilot: 2.5, ace: 2.1 };

export function createBossEncounter(name) {
  if (name !== HARBOR && name !== DAYBREAK && name !== TEMPEST) return null;
  return {
    phase: 'idle', beat: 'sweep', cycle: 0, remaining: 0, duration: 0,
    lane: null, coreOpen: false, targetHeight: null,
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

function beginTell(game, boss) {
  const e = boss.encounter;
  const shift = boss.name === DAYBREAK || (boss.name === TEMPEST && e.cycle % 2 === 1);
  const preferUp = !shift || (boss.name === DAYBREAK && e.cycle % 2 === 1);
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

export function updateBossEncounter(game, boss, dt) {
  const e = boss.encounter;
  // Advance at most one phase per simulation step. A hitch can never skip
  // from acquiring a target through a damaging strike in one update.
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  e.remaining = Math.max(0, e.remaining - Math.min(dt, .05));
  boss.warning = e.phase === 'tell' ? e.remaining : 0;
  if (e.remaining > 0) return;

  if (e.phase === 'tell') {
    // Consume this warning before damage can emit, respawn or end the run.
    setPhase(e, 'strike', .4);
    if (laneContains(e.lane, game.player)) game.damage(boss.name === HARBOR ? 20 : 26);
    game.emit('enemyFire');
    return;
  }
  if (e.phase === 'strike') {
    const recoveryScale = (boss.phase || 0) >= 2 ? 0.72 : (boss.phase || 0) === 1 ? 0.85 : 1;
    if (boss.name === TEMPEST && e.beat === 'sweep') {
      setPhase(e, 'idle', .65 * recoveryScale);
    } else {
      e.coreOpen = boss.name !== HARBOR;
      if (e.coreOpen) e.targetHeight = e.lane.y + (e.lane.escape === 'up' ? BAND_OFFSET : -BAND_OFFSET);
      setPhase(e, 'recovery', (e.coreOpen ? 2.4 : 2.8) * recoveryScale);
    }
    e.lane = null;
    return;
  }
  // Idle or finished recovering. Hold fire outside engagement range. Always
  // acquire a new lane and give it its full warning when the pilot returns.
  e.coreOpen = false;
  e.targetHeight = null;
  e.phase = 'idle';
  if (Math.hypot(game.player.x - boss.x, game.player.z - boss.z) < 85) beginTell(game, boss);
}
