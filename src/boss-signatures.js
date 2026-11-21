import { WORLD, clamp, dist } from './config.js';

const TELL_TIME = { rookie: 1.55, pilot: 1.25, ace: 1.05 };

const SIGNATURE_CONFIG = {
  Crosswind: {
    kind: 'corridor',
    color: '#7ef2ff',
    label: 'GUST CORRIDOR',
    instruction: 'Bank sideways or boost out of the wind lane',
    cooldown: 5.8,
  },
  Blackout: {
    kind: 'emp',
    color: '#b88cff',
    label: 'EMP PULSE RING',
    instruction: 'Rocket to interrupt or boost clear',
    cooldown: 5.4,
  },
  Ridgekeeper: {
    kind: 'mortar',
    color: '#ff9d54',
    label: 'CANYON MORTARS',
    instruction: 'Fly clear of the 3 amber mortar rings',
    cooldown: 5.6,
  },
  Whiteout: {
    kind: 'frost',
    color: '#9feaff',
    label: 'FROST SQUALL NOVA',
    instruction: 'Trigger Coolant [V] or clear the cold ring',
    cooldown: 5.6,
  },
  Downpour: {
    kind: 'lightning',
    color: '#7bf7e4',
    label: 'DELTA ARC GRID',
    instruction: 'Slide out of the crossing lightning lanes',
    cooldown: 5.5,
  },
  Firebrand: {
    kind: 'thermal',
    color: '#ff7442',
    label: 'MAGMA CORRIDOR',
    instruction: 'Deploy Coolant [V] to douse or fly clear',
    cooldown: 5.5,
  },
  Borealis: {
    kind: 'aurora',
    color: '#9bf7ff',
    label: 'AURORA BEAM SWEEP',
    instruction: 'Weave between the sweeping beams, then strike',
    cooldown: 5.4,
  },
};

export function hasBiomeBossSignature(name) {
  return Object.hasOwn(SIGNATURE_CONFIG, name);
}

export function clearBossTelegraph(boss) {
  if (!boss) return;
  boss.bossTelegraph = null;
  boss.abilityTell = false;
}

export function openBossCoreWindow(boss, game, duration = 2.5, reason = 'CORE EXPOSED') {
  if (!boss) return;
  boss.exposedUntil = Math.max(boss.exposedUntil ?? 0, game.time + duration);
  boss.bossTelegraph = {
    kind: 'open',
    color: '#9dffe5',
    x: boss.x,
    y: boss.y,
    z: boss.z,
    r: 12,
    angle: boss.angle,
    phase: 'open',
    remaining: duration,
    duration,
    label: `${reason} · +60% DMG`,
    instruction: 'Fire pulse cannons and rockets now!',
  };
}

export function updateBiomeBossTelegraph(game, boss, dt, engaged) {
  const name = boss.name || game.bossName;
  const cfg = SIGNATURE_CONFIG[name];
  if (!cfg) return false;

  // Exposed window countdown
  if ((boss.exposedUntil ?? 0) > game.time) {
    const rem = boss.exposedUntil - game.time;
    if (boss.bossTelegraph?.phase === 'open') {
      boss.bossTelegraph.x = boss.x;
      boss.bossTelegraph.y = boss.y;
      boss.bossTelegraph.z = boss.z;
      boss.bossTelegraph.remaining = rem;
    }
  } else if (boss.bossTelegraph?.phase === 'open') {
    boss.bossTelegraph = null;
  }

  // Afterlight Blackout phase 2 uses blackout-ring.js directly; sync 3D telegraph with it
  if (game.stage === 2 && name === 'Blackout' && boss.phase >= 1) {
    if (boss.blackoutRing?.phase === 'charging') {
      boss.bossTelegraph = {
        kind: 'emp',
        color: cfg.color,
        x: boss.x,
        y: boss.y,
        z: boss.z,
        r: 36,
        angle: boss.angle,
        phase: 'tell',
        remaining: Math.max(0, boss.abilityCd ?? 0),
        duration: 0.75,
        label: cfg.label,
        instruction: cfg.instruction,
      };
    } else if (boss.bossTelegraph?.kind === 'emp' && boss.bossTelegraph.phase === 'tell') {
      boss.bossTelegraph = null;
    }
    return false;
  }

  if (!engaged) {
    if (boss.bossTelegraph?.phase === 'tell') clearBossTelegraph(boss);
    return false;
  }

  const p = game.player;
  const tellBase = TELL_TIME[game.difficulty] || 1.25;
  const tellDur = boss.phase >= 2 ? tellBase * 0.84 : tellBase;
  const phaseFactor = boss.phase >= 2 ? 0.74 : boss.phase === 1 ? 0.96 : 1.28;

  if (boss.bossTelegraph?.phase === 'tell') {
    const t = boss.bossTelegraph;
    t.remaining = Math.max(0, t.remaining - dt);
    boss.warning = Math.max(boss.warning ?? 0, t.remaining);
    if (t.kind === 'aurora') {
      t.angle += dt * (boss.phase ? 0.95 : 0.65);
    }
    if (t.remaining <= 0) {
      executeTelegraphedStrike(game, boss, t, p);
      boss.abilityCd = cfg.cooldown * phaseFactor * game.rules.enemyFire;
      boss.abilityTell = false;
      return true;
    }
    return false;
  }

  boss.abilityCd = (boss.abilityCd ?? (cfg.cooldown + tellDur) * game.rules.enemyFire) - dt;
  if (boss.abilityCd <= tellDur) {
    const rem = boss.abilityCd > 0 ? Math.min(tellDur, boss.abilityCd) : tellDur;
    const a = Math.atan2(p.x - boss.x, -(p.z - boss.z));
    boss.abilityTell = true;
    boss.warning = Math.max(boss.warning ?? 0, rem);
    boss.bossTelegraph = {
      kind: cfg.kind,
      color: cfg.color,
      x: cfg.kind === 'mortar' || cfg.kind === 'lightning' ? clamp(p.x + p.vx * 0.3, WORLD.minX + 12, WORLD.maxX - 12) : boss.x,
      y: p.y,
      z: cfg.kind === 'mortar' || cfg.kind === 'lightning' ? clamp(p.z + p.vz * 0.3, WORLD.minZ + 12, WORLD.maxZ - 12) : boss.z,
      r: cfg.kind === 'frost' ? 38 : cfg.kind === 'emp' ? 36 : cfg.kind === 'aurora' ? 58 : 48,
      halfWidth: cfg.kind === 'corridor' || cfg.kind === 'thermal' ? 8.5 : 6.5,
      angle: a,
      phase: 'tell',
      remaining: rem,
      duration: Math.max(rem, tellDur),
      label: cfg.label,
      instruction: cfg.instruction,
    };
    game.emit('bossTell', {
      bossName: name,
      beat: cfg.kind,
      text: `${name.toUpperCase()}: ${cfg.label}`,
    });
  }
  return false;
}

function pointInBand(px, pz, ox, oz, angle, length, halfWidth) {
  const dx = px - ox;
  const dz = pz - oz;
  const fx = Math.sin(angle);
  const fz = -Math.cos(angle);
  const rx = Math.cos(angle);
  const rz = Math.sin(angle);
  const along = dx * fx + dz * fz;
  const side = Math.abs(dx * rx + dz * rz);
  return along >= -6 && along <= length && side <= halfWidth;
}

function executeTelegraphedStrike(game, boss, t, p) {
  const angleToPlayer = Math.atan2(p.x - boss.x, -(p.z - boss.z));
  const dx = p.x - boss.x;
  const dy = p.y - boss.y;
  const dz = p.z - boss.z;
  const shotPitch = clamp(Math.atan2(dy, Math.max(1, Math.hypot(dx, dz))), -Math.PI / 3, Math.PI / 3);
  const name = boss.name || game.bossName;

  if (t.kind === 'corridor') {
    for (const s of [-0.14, 0, 0.14]) {
      game.shoot(boss, t.angle + s, { pitch: shotPitch, enemy: true, speed: 44, damage: 15 });
    }
    if (pointInBand(p.x, p.z, t.x, t.z, t.angle, t.r + 12, t.halfWidth) && (p.evadeTimer ?? 0) <= 0) {
      game.damage(18, { x: boss.x, z: boss.z });
    }
    openBossCoreWindow(boss, game, 2.0, 'GUST VENTING');
  } else if (t.kind === 'emp') {
    game.triggerBossSignature(boss, angleToPlayer, shotPitch, p);
    boss.bossTelegraph = null;
  } else if (t.kind === 'mortar') {
    const count = boss.phase ? 3 : 2;
    const baseAngle = Math.hypot(p.vx, p.vz) > 1 ? Math.atan2(p.vz, p.vx) : t.angle;
    for (let i = 0; i < count; i++) {
      const step = (i - (count - 1) / 2) * 14;
      const hx = clamp(t.x + Math.cos(baseAngle) * step, WORLD.minX + 10, WORLD.maxX - 10);
      const hz = clamp(t.z + Math.sin(baseAngle) * step, WORLD.minZ + 10, WORLD.maxZ - 10);
      if (!game.sheltered({ x: hx, z: hz, y: p.y })) {
        game.hazards.push({
          id: game.nextId++, kind: 'boss', x: hx, z: hz, y: p.y,
          r: 9, age: 0, delay: 1.75, life: 2.25, hit: false, damage: 22,
        });
      }
    }
    openBossCoreWindow(boss, game, 2.1, 'MORTARS RELOADING');
  } else if (t.kind === 'frost') {
    game.triggerBossSignature(boss, angleToPlayer, shotPitch, p);
    if (boss.phase >= 1 && !game.sheltered({ x: p.x, z: p.z, y: p.y })) {
      game.hazards.push({
        id: game.nextId++, kind: 'boss', x: clamp(p.x + p.vx * 0.25, WORLD.minX + 10, WORLD.maxX - 10),
        z: clamp(p.z + p.vz * 0.25, WORLD.minZ + 10, WORLD.maxZ - 10), y: p.y,
        r: 10.5, age: 0, delay: 1.55, life: 2.0, hit: false, damage: 20,
      });
    }
    if (dist(boss, p) < t.r && (p.evadeTimer ?? 0) <= 0 && p.shield <= 0) {
      p.energy = Math.max(0, p.energy - 14);
    }
    openBossCoreWindow(boss, game, 2.3, 'FROST SHATTERED');
  } else if (t.kind === 'lightning') {
    for (const laneAngle of [t.angle, t.angle + Math.PI / 2]) {
      const hitCenter = Math.abs(Math.sin(laneAngle) * (p.z - t.z) - (-Math.cos(laneAngle)) * (p.x - t.x)) < 6.8 && dist(p, t) < 34;
      if (hitCenter && (p.evadeTimer ?? 0) <= 0) {
        game.damage(18, { x: t.x, z: t.z });
      }
      game.shoot(boss, laneAngle, { pitch: 0, enemy: true, speed: 42, damage: 14 });
    }
    openBossCoreWindow(boss, game, 2.0, 'CAPACITOR DRAINED');
  } else if (t.kind === 'thermal') {
    if (pointInBand(p.x, p.z, t.x, t.z, t.angle, t.r + 12, t.halfWidth) && (p.evadeTimer ?? 0) <= 0) {
      game.damage(20, { x: boss.x, z: boss.z });
    }
    game.triggerBossSignature(boss, angleToPlayer, shotPitch, p);
    openBossCoreWindow(boss, game, 2.4, 'VENT COOLING');
  } else if (t.kind === 'aurora') {
    game.triggerBossSignature(boss, angleToPlayer, shotPitch, p);
    const hitA = pointInBand(p.x, p.z, boss.x, boss.z, t.angle, t.r, 6.2);
    const hitB = pointInBand(p.x, p.z, boss.x, boss.z, t.angle + Math.PI, t.r, 6.2);
    if ((hitA || hitB) && (p.evadeTimer ?? 0) <= 0 && Math.abs(p.y - boss.y) < 10) {
      game.damage(18, { x: boss.x, z: boss.z });
    }
    openBossCoreWindow(boss, game, 2.4, 'PRISM EXPOSED');
  }

  game.emit('bossSignature', { bossName: name, kind: t.kind, x: boss.x, y: boss.y, z: boss.z });
  game.emit('enemyFire', { x: boss.x, y: boss.y, z: boss.z });
}

export function biomeBossCue(boss) {
  const t = boss?.bossTelegraph;
  if (!t) return null;
  if (t.phase === 'open') {
    return {
      cue: 'open',
      label: t.label || `Core open · ${t.remaining.toFixed(1)}s`,
      instruction: t.instruction || 'Fire for +60% bonus damage',
    };
  }
  return {
    cue: 'tell',
    label: `${t.label} · ${t.remaining.toFixed(1)}s`,
    instruction: t.instruction,
  };
}
