import { WORLD, clamp, dist } from './config.js';
import { sphereEntry, worldEntry } from './air-combat.js';

const TELL = 1.55;
const SPEED = 40;
const CONTACT = 4; // Same hull contact radius as the stock patrol.
const CLOSE = 9;

// This existing Harbor patrol slot sits across the outbound flight path.
export function deployHarborInterceptor(game) {
  const e = game.spawnEnemy(-66, -24, 'interceptor');
  e.y = 32;
  e.pass = { phase: 'patrol', bank: 0, direction: 0, remaining: 0, feedbackUntil: 0 };
}

// Estimate the crossing once, before the warning. Steering or changing height after
// the warning must remain a valid dodge, even when the aircraft keeps moving.
function lockPass(game, e) {
  const p = game.player, pass = e.pass;
  const dx = p.x + p.vx * TELL - e.x, dz = p.z + p.vz * TELL - e.z;
  const vv = SPEED * SPEED - p.vx * p.vx - p.vz * p.vz;
  const dot = dx * p.vx + dz * p.vz, rr = dx * dx + dz * dz;
  const root = Math.sqrt(Math.max(0, dot * dot + vv * rr));
  const crossing = clamp(root > dot ? rr / (root - dot) : Math.sqrt(rr) / SPEED, .22, 2);
  const heading = Math.atan2(dx + p.vx * crossing, -(dz + p.vz * crossing));
  const limits = game.altitudeLimits(e.x, e.z, e.y, e.r);
  let targetY = p.y;
  if (Math.abs(targetY - e.y) < 5) targetY = e.y + (e.y + 6 < limits.max ? 6 : -6);
  Object.assign(pass, {
    phase: 'tell', remaining: TELL, direction: Math.sign(targetY - e.y), targetY,
    heading, crossing, close: false, contact: false, lives: game.lives,
  });
}

function moveAlong(e, heading, speed, dt) {
  e.x = clamp(e.x + Math.sin(heading) * speed * dt, WORLD.minX + 4, WORLD.maxX - 4);
  e.z = clamp(e.z - Math.cos(heading) * speed * dt, WORLD.minZ + 4, WORLD.maxZ - 4);
}

// Uses game time only. The normal enemy loop still resolves solid obstacles, damage,
// kills and shields. Each encounter belongs to one spawned enemy, never to a save.
export function moveInterceptor(game, e, dt, limits) {
  const pass = e.pass, p = game.player;
  if (pass.phase === 'patrol') {
    if (dist(p, game.mission.base) > 13 && dist(p, e) < 78) lockPass(game, e);
    else return;
  }
  pass.remaining = Math.max(0, pass.remaining - dt);
  let bank = 0;
  if (pass.phase === 'tell') {
    const delta = pass.heading - e.angle;
    e.angle += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, 5 * dt);
    bank = .53 * pass.direction;
    // Hold the high/low silhouette before pitching toward the announced level.
    if (pass.remaining <= TELL - .55) changeHeight(e, limits, 8, dt);
    if (pass.remaining === 0) {
      pass.phase = 'commit';
      pass.remaining = pass.crossing + .46;
      e.angle = pass.heading;
    }
  } else if (pass.phase === 'commit') {
    bank = .12 * pass.direction;
    changeHeight(e, limits, 11, dt);
    moveAlong(e, pass.heading, SPEED, dt);
    if (pass.remaining === 0) {
      pass.phase = 'disengage';
      pass.remaining = .86;
    }
  } else {
    // A short banking peel continues past the pilot. Never track the pilot again.
    const peeling = pass.phase === 'disengage';
    if (peeling) e.angle -= pass.direction * dt * .72;
    bank = peeling ? -.48 * pass.direction : 0;
    e.vy = 0;
    e.y = clamp(e.y, limits.min, limits.max);
    moveAlong(e, e.angle, peeling ? 33 : 22, dt);
    // Wait until the exit leg is over to free the slot, without awarding a kill.
    if (!peeling && pass.remaining === 0) e.dead = true;
  }
  pass.bank += (bank - pass.bank) * Math.min(1, 7 * dt);
}

function changeHeight(e, limits, rate, dt) {
  const next = clamp(e.pass.targetY, limits.min, limits.max);
  e.vy = clamp((next - e.y) / dt, -rate, rate);
  e.y = clamp(e.y + e.vy * dt, limits.min, limits.max);
}

export function resolveInterceptorPass(game, e, previousPlayer, movingPhase) {
  const pass = e.pass, p = game.player;
  if (e.dead) return;
  // Protected physical contact still disqualifies a near miss even when
  // damage() leaves the hull intact.
  const contact = Number.isFinite(sphereEntry(e.previousPosition, e, p, previousPlayer, CONTACT));
  if (contact) {
    pass.contact = true;
    game.damage(10);
  } else if (movingPhase === 'commit' && !pass.close && !pass.contact &&
      Number.isFinite(sphereEntry(e.previousPosition, e, p, previousPlayer, CLOSE)) &&
      worldEntry(e, p, game) === Infinity) {
    pass.close = true;
  }
  if (pass.phase === 'disengage' && pass.remaining === 0) {
    pass.phase = 'spent';
    pass.remaining = 5;
    if (pass.close && !pass.contact && pass.lives === game.lives && game.state === 'playing') {
      pass.feedbackUntil = game.time + .95;
      game.emit('interceptorNearMiss', { enemyId: e.id });
    }
  }
}
