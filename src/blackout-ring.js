import { clamp } from './config.js';
import { HITSTOP_BOSS_MS } from './boss-signatures.js';

const CHARGE = .75;
const RESULT_HOLD = 1.1;

function finishRing(game, boss, phase) {
  const cooldownMult = (boss.phase || 0) >= 2 ? 4.5 : 5.2;
  boss.abilityTell = false;
  boss.abilityCd = cooldownMult * game.rules.enemyFire;
  boss.blackoutRing = phase === 'interrupted'
    ? { phase, endedAt: game.time, openWindow: true, _coreOpened: false }
    : { phase, endedAt: game.time };
  game.emit('blackoutRing', {
    bossId: boss.id,
    bossName: boss.name,
    phase,
    x: boss.x,
    y: boss.y,
    z: boss.z,
    radius: 36,
    openWindow: phase === 'interrupted',
    bossPhase: boss.phase || 1,
  });
}

export function getBlackoutRingProfile({ reduceMotion = false, phase = 1 } = {}) {
  return {
    chargeSeconds: CHARGE,
    resultHoldSeconds: RESULT_HOLD,
    ringCount: 8,
    interruptibleBy: 'player_rocket',
    cooldownMultiplier: phase >= 2 ? 4.5 : 5.2,
    hitstopMs: reduceMotion ? 0 : HITSTOP_BOSS_MS,
  };
}

// Called only for Afterlight's Blackout. The existing range gate pauses the
// signature clock, including a partial charge, until the pilot comes back.
export function advanceBlackoutRing(game, boss, dt, engaged) {
  const ring = boss.blackoutRing;
  if (ring?.phase === 'interrupted' && !ring._coreOpened && game.time > ring.endedAt) {
    ring._coreOpened = true;
    boss.exposedUntil = Math.max(boss.exposedUntil ?? 0, game.time + 1.8);
  }
  if (ring?.endedAt != null && game.time - ring.endedAt >= RESULT_HOLD) boss.blackoutRing = null;
  if (!engaged) {
    if (ring?.phase === 'charging') boss.blackoutRing = null;
    return false;
  }

  boss.abilityCd -= dt;
  if (boss.abilityCd > CHARGE) return false;
  if (!boss.abilityTell) {
    boss.abilityTell = true;
    boss.warning = Math.max(boss.warning, CHARGE);
    game.emit('bossTell', {
      bossName: boss.name,
      bossId: boss.id,
      beat: 'ring',
      x: boss.x,
      y: boss.y,
      z: boss.z,
      radius: 36,
      chargeSeconds: CHARGE,
      bossPhase: boss.phase || 1,
    });
  }
  if (boss.abilityCd <= 0) {
    finishRing(game, boss, 'released');
    return true;
  }
  if (boss.blackoutRing?.phase !== 'charging') boss.blackoutRing = { phase: 'charging' };
  return false;
}

export function interruptBlackoutRing(game, boss) {
  if (boss.blackoutRing?.phase === 'charging') finishRing(game, boss, 'interrupted');
}

export function blackoutBossCue(boss, player) {
  switch (boss?.blackoutRing?.phase) {
    case 'charging':
      return { cue: 'tell', label: `Ring charge · ${boss.abilityCd.toFixed(2)}s`,
        instruction: player?.rockets ? 'Rocket the boss or fly the gap' : 'Fly the gap' };
    case 'released':
      return { cue: 'strike', label: 'Ring away', instruction: 'Fly between the shots' };
    case 'interrupted':
      return { cue: 'open', label: 'Ring interrupted', instruction: 'Watch for the next volley' };
    default:
      return null;
  }
}

// Screen-space marks stay legible over the dark harbor at either quality.
// Their open center leaves the boss and the actual projectiles in view.
export function drawBlackoutCue(marker, view, boss, time, reducedMotion) {
  const ring = boss.blackoutRing;
  const point = view.project(boss.x, boss.y, boss.z);
  if (!point?.visible || point.x < 0 || point.x > view.width || point.y < 0 || point.y > view.height) {
    if (marker && !marker.hidden) marker.hidden = true;
    return marker;
  }
  if (!marker) {
    marker = document.createElement('canvas');
    marker.width = marker.height = 192;
    marker.style.cssText = 'position:absolute;left:0;top:0;width:96px;height:96px;pointer-events:none';
    marker.setAttribute('aria-hidden', 'true');
    document.getElementById('world-labels').before(marker);
  }
  marker.hidden = false;
  const top = view.project(boss.x, boss.y + boss.r, boss.z);
  const scale = clamp(Math.abs(point.y - top.y) / 18, .85, 2.5);
  marker.style.transform = `translate(${point.x - 48}px,${point.y - 48}px) scale(${scale})`;
  const ctx = marker.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 96, 96);
  ctx.clearRect(-48, -48, 96, 96);
  const interrupted = ring.phase === 'interrupted';
  const released = ring.phase === 'released';
  const progress = ring.phase === 'charging' ? 1 - boss.abilityCd / CHARGE : clamp((time - ring.endedAt) / RESULT_HOLD, 0, 1);
  const motion = reducedMotion ? .5 : progress;
  const radius = released ? 22 + 16 * motion : interrupted ? 28 - 8 * motion : 36 - 14 * motion;
  ctx.globalAlpha = ring.phase === 'charging' ? 1 : Math.min(1, (1 - progress) * 4);
  ctx.beginPath();
  if (interrupted) {
    // Two broken halves and a cut across the break survive monochrome viewing.
    for (const side of [0, Math.PI]) {
      ctx.moveTo(Math.cos(side - .85) * radius, Math.sin(side - .85) * radius);
      ctx.arc(0, 0, radius, side - .85, side + .85);
    }
    ctx.moveTo(-8, radius + 5); ctx.lineTo(0, radius - 3);
    ctx.moveTo(0, radius + 5); ctx.lineTo(8, radius - 3);
  } else {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4;
      if (released) {
        const x = Math.cos(angle), y = Math.sin(angle);
        ctx.moveTo(x * radius, y * radius); ctx.lineTo(x * (radius + 7), y * (radius + 7));
      } else {
        ctx.moveTo(Math.cos(angle - .23) * radius, Math.sin(angle - .23) * radius);
        ctx.arc(0, 0, radius, angle - .23, angle + .23);
      }
    }
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 5; ctx.strokeStyle = '#162029'; ctx.stroke();
  ctx.lineWidth = 2.4; ctx.strokeStyle = interrupted ? '#9df9d9' : released ? '#ff935c' : '#ffd183'; ctx.stroke();
  return marker;
}
