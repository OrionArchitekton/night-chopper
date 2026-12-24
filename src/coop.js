import { WORLD, PILOTS, clamp, dist } from './config.js';
import { airDistance, elevationTo } from './air-combat.js';
import { applyRadialDeadZone } from './input.js';
import { resolveServiceZoneForCraft } from './mission-expansion.js';

const angleTo = (a, b) => Math.atan2((b.x ?? 0) - (a.x ?? 0), -((b.z ?? 0) - (a.z ?? 0)));
const normalizeAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smoothstep01 = (t) => t * t * (3 - 2 * t);

export function isCoopNorthUpCamera(game, cameraSetting = 'mission') {
  if (!game?.coop?.enabled) return cameraSetting === 'overview';
  if (cameraSetting === 'overview') return true;
  if (cameraSetting === 'close') return false;
  return game.coop.mode === 'dual' && game.aircraft === 'helicopter' && game.difficulty === 'rookie';
}

export function resolveCoopCloseCamera(game, cameraSetting = 'mission') {
  return !isCoopNorthUpCamera(game, cameraSetting);
}

export function computeCoopCameraYaw(p1, p2, { northUp = false, prevYaw = null, dt = null } = {}) {
  if (northUp) return 0;
  const p2Primary = Boolean(p1?.downed && !p2?.downed);
  const primary = p2Primary ? p2 : p1;
  const dx = (p2?.x ?? 0) - (p1?.x ?? 0);
  const dy = (p2?.y ?? 0) - (p1?.y ?? 0);
  const dz = (p2?.z ?? 0) - (p1?.z ?? 0);
  const sep3d = Math.hypot(dx, dy * 1.4, dz);
  const spreadT = clamp((sep3d - 12) / 68, 0, 1);
  const yawBlend = smoothstep01(clamp(spreadT * 1.4, 0, 1));
  const chaseYaw = normalizeAngle(primary?.angle || 0);

  if (yawBlend <= 1e-4) {
    if (Number.isFinite(prevYaw) && Number.isFinite(dt) && dt > 0) {
      const delta = normalizeAngle(chaseYaw - prevYaw);
      const maxStep = Math.max(0.02, dt * 3.2);
      return Math.abs(delta) <= maxStep ? chaseYaw : normalizeAngle(prevYaw + Math.sign(delta) * maxStep);
    }
    return chaseYaw;
  }
  if (yawBlend >= 1 - 1e-4) {
    if (Number.isFinite(prevYaw) && Number.isFinite(dt) && dt > 0) {
      const delta = normalizeAngle(0 - prevYaw);
      const maxStep = Math.max(0.02, dt * 3.2);
      return Math.abs(delta) <= maxStep ? 0 : normalizeAngle(prevYaw + Math.sign(delta) * maxStep);
    }
    return 0;
  }

  let signedHeading = chaseYaw;
  if (Math.abs(Math.abs(chaseYaw) - Math.PI) < 0.02) {
    signedHeading = Number.isFinite(prevYaw) && prevYaw < -1e-4 ? -Math.PI : Math.PI;
  }
  let desiredYaw = signedHeading * (1 - yawBlend);

  if (Number.isFinite(prevYaw)) {
    const nearOpposing = Math.cos(chaseYaw) < -0.78;
    const directJump = Math.abs(normalizeAngle(desiredYaw - prevYaw));
    if (nearOpposing && directJump > Math.PI * 0.45) {
      const sameSideHeading = prevYaw >= 0 ? Math.abs(chaseYaw) : -Math.abs(chaseYaw);
      const sameSideYaw = sameSideHeading * (1 - yawBlend);
      const sameSideJump = Math.abs(normalizeAngle(sameSideYaw - prevYaw));
      desiredYaw = sameSideJump < directJump ? sameSideYaw : prevYaw;
    }
    if (Number.isFinite(dt) && dt > 0) {
      const delta = normalizeAngle(desiredYaw - prevYaw);
      const maxStep = Math.max(0.02, dt * 3.2);
      return Math.abs(delta) <= maxStep ? desiredYaw : normalizeAngle(prevYaw + Math.sign(delta) * maxStep);
    }
  }
  return desiredYaw;
}

export function resolveCoopCameraYaw(game, dt = 1 / 60, controls = {}) {
  if (!game?.coop?.enabled) return 0;
  if (!controls.closeCamera) {
    game.coop.camYaw = 0;
    game.coop._camYawTime = game.time;
    return 0;
  }
  if (Number.isFinite(controls.cameraYaw)) {
    game.coop.camYaw = normalizeAngle(controls.cameraYaw);
    game.coop._camYawTime = game.time;
    return game.coop.camYaw;
  }
  if (game.coop._camYawTime === game.time && Number.isFinite(game.coop.camYaw)) {
    return game.coop.camYaw;
  }
  const yaw = game.coop.mode === 'gunner'
    ? normalizeAngle(game.player?.angle || 0)
    : computeCoopCameraYaw(game.player, game.player2, {
        northUp: false,
        prevYaw: Number.isFinite(game.coop.camYaw) ? game.coop.camYaw : null,
        dt,
      });
  game.coop.camYaw = yaw;
  game.coop._camYawTime = game.time;
  return yaw;
}

export const COOP_MODES = Object.freeze(['solo', 'dual', 'gunner']);

export const P1_SHARED_KEYS = Object.freeze({
  up: ['KeyW'],
  down: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  fire: ['Space'],
  rocket: ['KeyE'],
  shield: ['KeyQ'],
  flare: ['KeyX'],
  climb: ['KeyR'],
  descend: ['KeyF'],
  boost: ['ShiftLeft'],
});

export const P2_SHARED_KEYS = Object.freeze({
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  fire: ['Enter', 'Slash', 'Numpad0'],
  rocket: ['Period', 'ShiftRight', 'Numpad1', 'NumpadEnter'],
  shield: ['Comma', 'Numpad2'],
  flare: ['Quote', 'Numpad3'],
  climb: ['BracketRight', 'PageUp', 'Numpad8'],
  descend: ['BracketLeft', 'PageDown', 'Numpad5'],
  boost: ['Semicolon', 'Backslash', 'NumpadAdd'],
});

const P2_EXPLICIT_WAKE = new Set(['Enter', 'Slash', 'Numpad0', 'Numpad1', 'NumpadEnter']);
const P2_ARROW_WAKE = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function detectCoopDropIn(keys, { p1WasdActive = false, p1KeyBindings = null } = {}) {
  if (!keys) return false;
  const p1Bound = p1KeyBindings ? new Set(Object.values(p1KeyBindings).flat()) : null;
  for (const code of P2_EXPLICIT_WAKE) {
    if (keys.has(code) && !p1Bound?.has(code)) return true;
  }
  if (p1WasdActive) {
    for (const code of P2_ARROW_WAKE) {
      if (keys.has(code) && !p1Bound?.has(code)) return true;
    }
  }
  return false;
}

function anyKey(keys, list, excluded = null) {
  if (!keys || !list) return false;
  for (let i = 0; i < list.length; i++) {
    const code = list[i];
    if (excluded?.has(code)) continue;
    if (keys.has(code)) return true;
  }
  return false;
}

function pollGamepadSlot(pad) {
  if (!pad || !pad.connected) return null;
  const axes = pad.axes || [];
  const btns = pad.buttons || [];
  const pressed = idx => Boolean(btns[idx] && (btns[idx].pressed || btns[idx].value > 0.35));
  const move = applyRadialDeadZone(axes[0] || 0, axes[1] || 0, 0.16);
  const aim = applyRadialDeadZone(axes[2] || 0, axes[3] || 0, 0.22);
  const moveX = clamp(move.x + (pressed(15) ? 1 : 0) - (pressed(14) ? 1 : 0), -1, 1);
  const moveZ = clamp(move.z + (pressed(13) ? 1 : 0) - (pressed(12) ? 1 : 0), -1, 1);
  return {
    moveX,
    moveZ,
    vertical: (pressed(3) ? 1 : 0) - (pressed(1) ? 1 : 0),
    firing: pressed(7) || pressed(0),
    rocket: pressed(5) || pressed(2),
    shield: pressed(4),
    flare: pressed(6),
    boost: pressed(10) || pressed(6),
    aimX: aim.x,
    aimZ: aim.z,
    aimActive: Math.hypot(aim.x, aim.z) > 0.25,
    anyInput: Math.hypot(moveX, moveZ) > 0.1 || pressed(0) || pressed(2) || pressed(4) || pressed(5) || pressed(7),
  };
}

export function sampleCoopInputs(input, coopState, dt = 1 / 60) {
  const keys = input?.keys ?? new Set();
  const p1Owned = typeof input?.getActiveP1KeySet === 'function'
    ? input.getActiveP1KeySet()
    : (input?.keyBindings ? new Set(Object.values(input.keyBindings).flat()) : null);
  let p1Pad = null;
  let p2Pad = null;
  if (typeof input?.resolveCoopGamepadSlots === 'function') {
    const slots = input.resolveCoopGamepadSlots();
    p1Pad = slots.p1Pad ? pollGamepadSlot(slots.p1Pad) : null;
    p2Pad = slots.p2Pad ? pollGamepadSlot(slots.p2Pad) : null;
  } else {
    const rawPads = typeof globalThis.navigator?.getGamepads === 'function'
      ? [...(globalThis.navigator.getGamepads() || [])].filter(p => p && p.connected)
      : [];
    const pad0 = rawPads[0] ? pollGamepadSlot(rawPads[0]) : null;
    const pad1 = rawPads[1] ? pollGamepadSlot(rawPads[1]) : null;
    p1Pad = pad1 ? pad0 : null;
    p2Pad = pad1 ? pad1 : pad0;
  }

  const p1MoveX = clamp((anyKey(keys, P1_SHARED_KEYS.right) ? 1 : 0) - (anyKey(keys, P1_SHARED_KEYS.left) ? 1 : 0) + (p1Pad?.moveX || 0), -1, 1);
  const p1MoveZ = clamp((anyKey(keys, P1_SHARED_KEYS.down) ? 1 : 0) - (anyKey(keys, P1_SHARED_KEYS.up) ? 1 : 0) + (p1Pad?.moveZ || 0), -1, 1);
  const p1Vert = clamp((anyKey(keys, P1_SHARED_KEYS.climb) ? 1 : 0) - (anyKey(keys, P1_SHARED_KEYS.descend) ? 1 : 0) + (p1Pad?.vertical || 0), -1, 1);

  const p2MoveX = clamp((anyKey(keys, P2_SHARED_KEYS.right, p1Owned) ? 1 : 0) - (anyKey(keys, P2_SHARED_KEYS.left, p1Owned) ? 1 : 0) + (p2Pad?.moveX || 0), -1, 1);
  const p2MoveZ = clamp((anyKey(keys, P2_SHARED_KEYS.down, p1Owned) ? 1 : 0) - (anyKey(keys, P2_SHARED_KEYS.up, p1Owned) ? 1 : 0) + (p2Pad?.moveZ || 0), -1, 1);
  const p2Vert = clamp((anyKey(keys, P2_SHARED_KEYS.climb, p1Owned) ? 1 : 0) - (anyKey(keys, P2_SHARED_KEYS.descend, p1Owned) ? 1 : 0) + (p2Pad?.vertical || 0), -1, 1);

  const p1ManualFire = anyKey(keys, P1_SHARED_KEYS.fire) || Boolean(p1Pad?.firing);
  const p2ManualFire = anyKey(keys, P2_SHARED_KEYS.fire, p1Owned) || Boolean(p2Pad?.firing);
  const p2Rocket = anyKey(keys, P2_SHARED_KEYS.rocket, p1Owned) || Boolean(p2Pad?.rocket);
  const p2RocketPress = anyKey(input?.newKeys, P2_SHARED_KEYS.rocket, p1Owned);
  input?.newKeys?.clear();
  const p2Shield = anyKey(keys, P2_SHARED_KEYS.shield, p1Owned) || Boolean(p2Pad?.shield);
  const p2Flare = anyKey(keys, P2_SHARED_KEYS.flare, p1Owned) || Boolean(p2Pad?.flare);
  const p2Boost = anyKey(keys, P2_SHARED_KEYS.boost, p1Owned) || Boolean(p2Pad?.boost);

  const p2HasLiveInput = Math.hypot(p2MoveX, p2MoveZ) > 0.08 || Math.abs(p2Vert) > 0.05 || p2ManualFire || p2Rocket || p2Shield || p2Flare || p2Boost || Boolean(p2Pad?.anyInput);
  if (coopState) {
    if (p2HasLiveInput) {
      coopState.p2IdleSec = 0;
      coopState.p2HumanActive = true;
    } else if (!coopState.enabled) {
      coopState.p2IdleSec = (coopState.p2IdleSec || 0) + dt;
    }
  }

  return {
    p1: {
      moveX: p1MoveX,
      moveZ: p1MoveZ,
      vertical: p1Vert,
      altitude: p1Vert,
      firing: p1ManualFire,
      rocket: anyKey(keys, P1_SHARED_KEYS.rocket) || Boolean(p1Pad?.rocket),
      shield: anyKey(keys, P1_SHARED_KEYS.shield) || Boolean(p1Pad?.shield),
      flare: anyKey(keys, P1_SHARED_KEYS.flare) || Boolean(p1Pad?.flare),
      boost: anyKey(keys, P1_SHARED_KEYS.boost) || Boolean(p1Pad?.boost),
      autoAim: true,
      aimActive: false,
      fromInputController: true,
    },
    p2: {
      moveX: p2MoveX,
      moveZ: p2MoveZ,
      vertical: p2Vert,
      firing: p2ManualFire,
      rocket: p2Rocket,
      rocketHold: p2Rocket,
      rocketPress: p2RocketPress,
      shield: p2Shield,
      flare: p2Flare,
      boost: p2Boost,
      aimX: p2Pad?.aimX || 0,
      aimZ: p2Pad?.aimZ || 0,
      aimActive: Boolean(p2Pad?.aimActive),
      hasLiveInput: p2HasLiveInput,
    },
  };
}

export function mergeCoopFrameControls(baseControls = {}, pair = {}, closeCamera = true, cameraYaw = null) {
  return {
    ...baseControls,
    p1: { ...baseControls },
    p2: pair?.p2 || {},
    closeCamera,
    ...(Number.isFinite(cameraYaw) ? { cameraYaw } : {}),
  };
}

export function attachCoopToGame(game, opts = {}) {
  if (!game) return null;
  const mode = opts.mode === 'gunner' ? 'gunner' : 'dual';
  const p1Pilot = game.pilot || 'niko';
  const p2Pilot = opts.p2Pilot || (p1Pilot === 'niko' ? 'kyrie' : 'niko');
  const p2Aircraft = opts.p2Aircraft || 'helicopter';
  const base = game.mission?.base || { x: 0, y: 1.5, z: 54 };
  const p1 = game.player;
  const maxHp = p1.maxHp || 100;

  // Expand cabin by +2 seats in Co-Op so both kids can scoop multiple rescues cleanly
  if (!game._coopCabinExpanded) {
    game.cabinCapacity = (game.cabinCapacity || 4) + 2;
    game._coopCabinExpanded = true;
  }
  if (game.sarState) {
    game.sarState.cabinCapacity = game.cabinCapacity;
  }
  p1.downed = false;
  p1.reviveProgress = 0;

  // On mid-mission drop-in, spawn Bluejay right on Sunbird's wing so both aircraft stay framed together!
  const dropOnWing = Boolean(opts.droppedIn && Number.isFinite(p1?.x) && Number.isFinite(p1?.z));
  const anchorX = dropOnWing ? p1.x : (base.x ?? 0);
  const anchorZ = dropOnWing ? p1.z : (base.z ?? 54);
  const sideOffset = anchorX > WORLD.maxX - 20 ? -9 : 9;
  const spawnY = dropOnWing ? clamp(p1.y ?? 18, 12, 34) : 18;

  const p2 = {
    x: clamp(anchorX + sideOffset, WORLD.minX + 10, WORLD.maxX - 10),
    y: spawnY,
    z: clamp(anchorZ + 2, WORLD.minZ + 10, WORLD.maxZ - 10),
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    bank: 0,
    pitch: 0,
    hp: mode === 'gunner' ? (p1.hp ?? maxHp) : maxHp,
    maxHp,
    energy: 100,
    rockets: game.maxRockets || 6,
    fireCd: 0,
    rocketCd: 0,
    shieldCd: 0,
    shield: 0,
    flareCd: 0,
    flareActive: 0,
    invulnerable: 3.5,
    hitFlash: 0,
    boosting: false,
    downed: mode === 'gunner' ? Boolean(p1.downed) : false,
    reviveProgress: 0,
    aiEscort: false,
    pilot: p2Pilot,
    callsign: PILOTS[p2Pilot]?.callsign || 'BLUEJAY',
    aircraft: p2Aircraft,
    gunnerAngle: 0,
    cargo: 0,
  };

  // Replace AI relay wingman with live Player 2 in Co-Op
  game.relay = null;
  game.player2 = p2;
  game.coop = {
    enabled: true,
    mode,
    autoFire: opts.autoFire !== false,
    p1Pilot,
    p2Pilot,
    p2Aircraft,
    p2IdleSec: 0,
    p2HumanActive: !opts.dropInIdle,
    droppedIn: Boolean(opts.droppedIn),
    camYaw: null,
    _camYawTime: -1,
    _twinSalvoConsumedInWeapons: false,
    _twinSalvoSuppressP1Hold: false,
    _twinSalvoSuppressP2Hold: false,
    _p1RocketHeld: false,
    _p2RocketHeld: false,
    _p1PressUsed: false,
  };
  game.coopLink = { active: false, distance: 99, seconds: 0, syncCharge: 0, highFiveCd: 0 };
  game.coopStats = {
    p1: { kills: 0, rescues: 0, revives: 0, highFives: 0 },
    p2: { kills: 0, rescues: 0, revives: 0, highFives: 0, aiKills: 0, aiRescues: 0, aiRevives: 0, aiHighFives: 0 },
    linkSeconds: 0,
    highFives: 0,
    twinSalvos: 0,
    aiTwinSalvos: 0,
  };
  game.coopEngine = {
    stepCoopTick,
    tryConsumeTwinSalvo,
    handlePlayerDamage,
    handleZeroHull,
    computeCoopMvpAwards,
    resolveCoopCameraYaw,
    getCoopFlightGuideCue,
    onBossTwinSalvoHit,
  };
  game.emit?.('coopJoined', { pilot: p2Pilot, callsign: p2.callsign, mode });
  return game.coop;
}

function findNearestThreat(game, actor, maxRange = 64) {
  let best = null;
  let bestD = maxRange;
  for (const e of game.enemies || []) {
    if (e.dead) continue;
    const d = airDistance(actor, e);
    if (d < bestD) { bestD = d; best = e; }
  }
  if (!best) {
    for (const dObj of game.destructibles || []) {
      if (dObj.dead) continue;
      const d = airDistance(actor, dObj);
      if (d < bestD * 0.85) { bestD = d; best = dObj; }
    }
  }
  return best;
}

function triggerWingmanHighFive(game, p1, p2) {
  if (game.coopLink.highFiveCd > 0) return false;
  game.coopLink.highFiveCd = 14;
  const p1Before = p1.hp, p2Before = p2.hp;
  p1.hp = Math.min(p1.maxHp, p1.hp + Math.round(p1.maxHp * 0.25));
  p2.hp = Math.min(p2.maxHp, p2.hp + Math.round(p2.maxHp * 0.25));
  p1.shield = Math.max(p1.shield || 0, 2.4);
  p2.shield = Math.max(p2.shield || 0, 2.4);
  p1.energy = 100;
  p2.energy = 100;
  game.coopStats.highFives++;
  game.coopStats.p1.highFives++;
  game.coopStats.p2.highFives++;
  if (p2.aiEscort) game.coopStats.p2.aiHighFives = (game.coopStats.p2.aiHighFives || 0) + 1;
  const healed = (p1.hp - p1Before) + (p2.hp - p2Before);
  const inCombat = Boolean(findNearestThreat(game, p1, 65) || findNearestThreat(game, p2, 65));
  const scoredCount = game.coopStats.scoredHighFives || 0;
  let pts = 0;
  if ((healed > 0 || inCombat) && scoredCount < 3) {
    game.coopStats.scoredHighFives = scoredCount + 1;
    pts = game._addScore ? game._addScore(250) : 250;
  }
  const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5, mz = (p1.z + p2.z) * 0.5;
  game.emit('wingmanHighFive', {
    x: mx, y: my, z: mz, points: pts,
    text: pts > 0 ? `WINGMAN HIGH-FIVE! +25% HULL & SHIELD (+${pts})` : 'WINGMAN HIGH-FIVE! FULL SHIELDS & BOOST!',
  });
  game.emit('rescueCelebration', { x: mx, y: my, z: mz, radius: 22 });
  return true;
}

export function handleZeroHull(game, target, source = null) {
  if (!game?.coop?.enabled || !target || game.state !== 'playing') return false;
  const isP2 = target === game.player2;
  const partner = isP2 ? game.player : game.player2;

  if (game.assist?.infiniteLives) {
    target.hp = target.maxHp;
    target.invulnerable = 3.2;
    target.shield = Math.max(target.shield || 0, 2.0);
    const call = isP2
      ? (target.callsign || PILOTS[game.coop.p2Pilot]?.callsign || 'BLUEJAY')
      : (PILOTS[game.pilot]?.callsign || 'SUNBIRD');
    game.emit('assistRecovery', { x: target.x, y: target.y, z: target.z, text: `${call} AUTO-RECOVERED!` });
    return true;
  }

  // In dual Co-Op, if partner is still airborne, enter Sibling Hover Revive instead of wiping!
  if (game.coop.mode === 'dual' && partner && !partner.downed) {
    target.downed = true;
    target.reviveProgress = 0;
    target.vx = 0;
    target.vz = 0;
    target.vy = 0;
    const surf = game.altitudeLimits?.(target.x, target.z, target.y, 0)?.surface ?? 1.5;
    target.y = Math.max(surf + 4.5, Math.min(16, target.y));
    const call = isP2 ? (target.callsign || 'BLUEJAY') : (PILOTS[game.pilot]?.callsign || 'SUNBIRD');
    game.emit('explosion', { x: target.x, y: target.y, z: target.z, big: false });
    game.emit('playerDowned', {
      player: isP2 ? 2 : 1,
      x: target.x, y: target.y, z: target.z,
      text: `${call} DOWN! HOVER OVER BEACON TO REVIVE!`,
    });
    return true;
  }

  // Both brothers downed (or gunner mode): spend 1 shared squad life and respawn both cleanly at base
  game.lives--;
  game.emit('explosion', { x: target.x, y: target.y, z: target.z, big: true });
  if (game.lives <= 0) {
    game.state = 'defeat';
    game.emit('lose');
    return true;
  }
  game.rookieGraceReady = game.difficulty === 'rookie';
  const base = game.mission?.base || { x: 0, y: 1.5, z: 54 };
  const resetCraft = (c, ox) => {
    c.x = clamp((base.x ?? 0) + ox, WORLD.minX + 10, WORLD.maxX - 10);
    c.y = 18;
    c.z = clamp((base.z ?? 54) + 2, WORLD.minZ + 10, WORLD.maxZ - 10);
    c.vx = 0; c.vy = 0; c.vz = 0;
    c.hp = c.maxHp; c.energy = 100; c.rockets = game.maxRockets || 6;
    c.invulnerable = 4.5; c.shield = 0; c.downed = false; c.reviveProgress = 0;
    c._deferContractOffload = false;
    c._prevPos = { x: c.x, y: c.y, z: c.z };
  };
  resetCraft(game.player, -4);
  if (game.player2) resetCraft(game.player2, 6);
  if (game.contract?.type === 'critical-evacuation' && game.contract.status === 'active' && game.contract.progress === 1) {
    game.contract.replacementAtBase = true;
    const evSite = game.rescues?.[game.contract.siteIndex];
    if ((evSite?.p2Aboard || 0) > 0) {
      game.contract.replacementCarrier = 'p2';
      if (game.player2) game.player2._deferContractOffload = true;
    } else {
      game.contract.replacementCarrier = 'p1';
    }
  }
  game.shots = game.shots.filter(s => !s.enemy);
  game.hazards = [];
  game.emit('respawn', { text: 'SQUAD RESPAWNED AT HOME BASE · CREW SAFE!' });
  return true;
}

export function handlePlayerDamage(game, target, amount, source = null) {
  if (!game?.coop?.enabled || !target || target.downed || target.invulnerable > 0 || target.shield > 0) return false;
  if (typeof game.damage === 'function') {
    return game.damage(amount, source, target);
  }
  if (game.state !== 'playing') return true;
  const isP2 = target === game.player2;
  const calmScale = game.assist?.calmHazards && source?.hazard ? 0.5 : 1;
  const dmg = amount * (game.rules?.damage ?? 1) * calmScale;
  if (game.assist?.autoGuard && dmg >= target.hp && (target.shieldCd ?? 0) <= 0) {
    target.shield = 3.4;
    target.shieldCd = 16;
    game.emit('shield', { autoGuard: true, player: isP2 ? 2 : 1, x: target.x, y: target.y, z: target.z, text: 'CO-PILOT AUTO-GUARD · SHIELD ENGAGED' });
    return false;
  }
  target.hp = Math.max(0, target.hp - dmg);
  target.invulnerable = 0.65;
  target.hitFlash = 0.3;
  game.damageTaken = (game.damageTaken || 0) + dmg;
  game.emit('hit', { x: target.x, y: target.y, z: target.z, sourceX: source?.x, sourceZ: source?.z, player: isP2 ? 2 : 1 });
  if (target.hp > 0) return true;
  return handleZeroHull(game, target, source);
}

function stepReviveCheck(game, downed, rescuer, dt) {
  if (!downed?.downed || !rescuer || rescuer.downed) return;
  const horiz = dist(downed, rescuer);
  const vert = Math.abs(downed.y - rescuer.y);
  if (horiz <= 13.5 && vert <= 10) {
    downed.reviveProgress = Math.min(1, (downed.reviveProgress || 0) + dt / 1.8);
    if (downed.reviveProgress >= 1) {
      downed.downed = false;
      downed.reviveProgress = 0;
      downed.hp = Math.round(downed.maxHp * 0.55);
      downed.energy = 100;
      downed.invulnerable = 3.2;
      downed.shield = 2.0;
      const isP2Revived = downed === game.player2;
      if (isP2Revived) game.coopStats.p1.revives++;
      else {
        game.coopStats.p2.revives++;
        if (rescuer.aiEscort) game.coopStats.p2.aiRevives = (game.coopStats.p2.aiRevives || 0) + 1;
      }
      const pts = game._addScore ? game._addScore(200) : 200;
      const call = isP2Revived ? (downed.callsign || 'BLUEJAY') : (PILOTS[game.pilot]?.callsign || 'SUNBIRD');
      game.emit('playerRevived', {
        player: isP2Revived ? 2 : 1,
        x: downed.x, y: downed.y, z: downed.z, points: pts,
        text: `AWESOME SAVE! ${call} BACK IN THE SKY! (+${pts})`,
      });
      game.emit('rescueCelebration', { x: downed.x, y: downed.y, z: downed.z, radius: 18 });
    }
  } else {
    downed.reviveProgress = Math.max(0, (downed.reviveProgress || 0) - dt * 0.2);
  }
}

function triggerTwinSalvo(game, p1, p2, link) {
  if (!link?.active || (link.syncCharge || 0) < 1 || p1.downed || p2.downed) return false;
  link.syncCharge = 0;
  game.coopStats.twinSalvos = (game.coopStats.twinSalvos || 0) + 1;
  if (p2.aiEscort) game.coopStats.aiTwinSalvos = (game.coopStats.aiTwinSalvos || 0) + 1;
  const target = findNearestThreat(game, p1, 95) || findNearestThreat(game, p2, 95);
  const salvoToken = { rewarded: false, bonus: 500, bossCalloutShown: false };
  const spread = [-0.14, 0.14];
  for (const off of spread) {
    const a1 = (target ? angleTo(p1, target) : p1.angle) + off;
    const pit1 = target ? elevationTo(p1, target) : 0;
    game.shoot(p1, a1, { pitch: pit1, damage: 72, speed: 118, rocket: true, shooter: 'p1', twinSalvoToken: salvoToken });
    const a2 = (target ? angleTo(p2, target) : p2.angle) + off;
    const pit2 = target ? elevationTo(p2, target) : 0;
    game.shoot(p2, a2, { pitch: pit2, damage: 72, speed: 118, rocket: true, shooter: 'p2', aiFired: p2.aiEscort, twinSalvoToken: salvoToken });
  }
  const p1Call = PILOTS[game.pilot]?.callsign || 'SUNBIRD';
  const p2Call = p2.callsign || PILOTS[game.coop?.p2Pilot]?.callsign || 'BLUEJAY';
  const mx = (p1.x + p2.x) * 0.5, my = (p1.y + p2.y) * 0.5, mz = (p1.z + p2.z) * 0.5;
  game.emit('salvoFire', {
    x: mx, y: my, z: mz, twin: true, points: 0,
    p1Pilot: game.pilot, p2Pilot: game.coop?.p2Pilot,
    text: `TWIN SALVO! ${p1Call} & ${p2Call} BARRAGE!`,
  });
  return true;
}

// The frame loop uses up `rocket` after the first of several ticks. `rocketHold`
// keeps the sampled button state, so only a real release ends the suppression.
const isRocketHeld = (seat) => Boolean(seat.rocketHold ?? seat.rocket);
// A Twin Salvo needs a press that begins while it is ready. A button that was already
// down on the tick before stays an ordinary hold, unless `rocketPress` reports that it
// was released and pressed again between two samples.
const isNewRocketPress = (seat, wasHeld) => Boolean(seat.rocket && (seat.rocketPress || !wasHeld));

export function tryConsumeTwinSalvo(game, input = {}) {
  const coop = game?.coop;
  if (!coop?.enabled || coop.mode !== 'dual' || game.state !== 'playing') return false;
  const p1 = game.player;
  const p2 = game.player2;
  const link = game.coopLink;
  if (!p1 || !p2 || !link) return false;

  const p2Input = input.p2 || {};
  // stepCoopTick runs after this weapon phase. A player who takes P2 back with this very
  // press must already count as the pilot, or the barrage would be credited to the escort.
  if (p2Input.hasLiveInput) p2.aiEscort = false;
  const p1Hold = Boolean(input.rocketHold);
  const p1Press = isNewRocketPress(input, coop._p1RocketHeld);
  if (coop._twinSalvoSuppressP1Hold) {
    game.salvoHold = false;
    game.salvoHoldTime = 0;
    game.salvoLocks = [];
    if (p1Hold && !p1Press) return true;
    coop._twinSalvoSuppressP1Hold = false;
    if (!p1Press) return true;
  }
  // Used here either way: as a Twin Salvo now, or as an ordinary rocket by the caller.
  coop._p1PressUsed = p1Press;

  const ready = Boolean(link.active && (link.syncCharge || 0) >= 1 && !p1.downed && !p2.downed && (p2.rocketCd || 0) <= 0);
  if (!ready) return false;

  if (!p1Press && !isNewRocketPress(p2Input, coop._p2RocketHeld)) return false;

  if (!triggerTwinSalvo(game, p1, p2, link)) return false;
  p2.rocketCd = 0.85;
  p1.rocketCd = Math.max(p1.rocketCd || 0, 0.45);
  coop._twinSalvoConsumedInWeapons = true;
  game.salvoHold = false;
  game.salvoHoldTime = 0;
  game.salvoLocks = [];
  if (p1Hold) coop._twinSalvoSuppressP1Hold = true;
  if (isRocketHeld(p2Input)) coop._twinSalvoSuppressP2Hold = true;
  return true;
}

export function stepCoopTick(game, dt, controls = {}, { phase = 'all' } = {}) {
  if (!game?.coop?.enabled || game.state !== 'playing') return;
  const runPre = phase === 'all' || phase === 'pre';
  const runPost = phase === 'all' || phase === 'post';
  const p1 = game.player;
  const p2 = game.player2;
  const p1Input = controls.p1 || controls;
  const p2Input = controls.p2 || {};
  const coop = game.coop;
  const link = game.coopLink;
  if (runPre) {
    link.highFiveCd = Math.max(0, (link.highFiveCd || 0) - dt);

    // Auto-Fire helper for P1 (Sky Force style anti-ghosting ease for shared keyboard)
    if (coop.autoFire && !p1.downed && p1.fireCd <= 0) {
      const t1 = findNearestThreat(game, p1, 56);
      if (t1) {
        const ang = angleTo(p1, t1);
        const pit = elevationTo(p1, t1);
        game.shoot(p1, ang, { pitch: pit, damage: 15, speed: 150 });
        p1.fireCd = 0.17;
        p1.aimAngle = ang;
      }
    }
  }

  // MODE 1: Pilot + Gunner (P1 flies, P2 operates 360-degree heavy chin turret + salvo ordnance)
  if (coop.mode === 'gunner') {
    if (p2) {
      p2.hp = p1.hp;
      p2.maxHp = p1.maxHp;
      p2.downed = Boolean(p1.downed);
    }
    if (runPre && p2) {
      p2.fireCd = Math.max(0, (p2.fireCd || 0) - dt);
      p2.rocketCd = Math.max(0, (p2.rocketCd || 0) - dt);
      p2.flareCd = Math.max(0, (p2.flareCd || 0) - dt);
      p2.x = p1.x; p2.y = p1.y; p2.z = p1.z;
      p2._prevPos = { x: p1.x, y: p1.y, z: p1.z };
      const ax = p2Input.aimActive ? p2Input.aimX : (p2Input.moveX || 0);
      const az = p2Input.aimActive ? p2Input.aimZ : (p2Input.moveZ || 0);
      if (Math.hypot(ax, az) > 0.15) {
        const gunnerCamYaw = resolveCoopCameraYaw(game, dt, controls);
        const sinC = Math.sin(gunnerCamYaw), cosC = Math.cos(gunnerCamYaw);
        const aimWorldX = ax * cosC + (-az) * sinC;
        const aimWorldZ = ax * sinC - (-az) * cosC;
        p2.gunnerAngle = Math.atan2(aimWorldX, -aimWorldZ);
        p1.aimAngle = p2.gunnerAngle;
      }
      const target = findNearestThreat(game, p1, 68);
      const wantFire = p2Input.firing || (coop.autoFire && Boolean(target));
      if (wantFire && p2.fireCd <= 0) {
        const ang = (Math.hypot(ax, az) > 0.15) ? p2.gunnerAngle : (target ? angleTo(p1, target) : p1.angle);
        const pit = target ? elevationTo(p1, target) : 0;
        p1.aimAngle = ang;
        game.shoot(p1, ang, { pitch: pit, damage: 16, speed: 165, shooter: 'p2' });
        p2.fireCd = 0.13;
      }
      if (p2Input.rocket && p2.rocketCd <= 0 && p1.rockets > 0) {
        const ang = target ? angleTo(p1, target) : (p2.gunnerAngle ?? p1.angle);
        const pit = target ? elevationTo(p1, target) : 0;
        p1.rockets--;
        game.shoot(p1, ang, { pitch: pit, damage: 64, speed: 108, rocket: true, shooter: 'p2' });
        p2.rocketCd = 0.65;
        game.emit('rocket', { x: p1.x, y: p1.y, z: p1.z });
      }
      if (p2Input.flare && p2.flareCd <= 0) {
        p1.flareActive = Math.max(p1.flareActive || 0, 1.3);
        p2.flareCd = 6.5;
        for (const s of game.shots) if (s.enemy && airDistance(s, p1) < 34) s.dead = true;
        game.emit('flare', { x: p1.x, y: p1.y, z: p1.z, angle: p1.angle });
      }
    }
    return;
  }

  // MODE 2: Full 2-Player Dual Wingman Co-Op (SUNBIRD + BLUEJAY)
  if (!p2) return;
  if (runPre) {
    for (const k of ['fireCd', 'rocketCd', 'shieldCd', 'shield', 'flareCd', 'flareActive', 'invulnerable', 'hitFlash']) {
      p2[k] = Math.max(0, (p2[k] || 0) - dt);
    }
    if (p1.downed) {
      p1.vx = 0; p1.vz = 0; p1.vy = 0;
    }

    // Active simulation-time idle escort timer (frame-rate independent, pauses cleanly with game.tick)
    if (p2Input.hasLiveInput) {
      coop.p2IdleSec = 0;
      coop.p2HumanActive = true;
    } else {
      coop.p2IdleSec = (coop.p2IdleSec || 0) + dt;
    }
    p2.aiEscort = !p2.downed && (coop.p2IdleSec || 0) >= 20 && !p2Input.hasLiveInput;

    const p1Press = !coop._p1PressUsed && isNewRocketPress(p1Input, coop._p1RocketHeld);
    const p2Press = isNewRocketPress(p2Input, coop._p2RocketHeld);
    coop._p1PressUsed = false;
    coop._p1RocketHeld = isRocketHeld(p1Input);
    coop._p2RocketHeld = isRocketHeld(p2Input);

    if (!p2.downed) {
      const prevP2 = { x: p2.x, y: p2.y, z: p2.z };
      p2._prevPos = prevP2;
      const maxSpeed = (game.speed || 31) * (p2Input.boost && p2.energy > 8 ? 1.42 : 1.0);
      p2.boosting = Boolean(p2Input.boost && p2.energy > 8);
      if (p2.boosting) p2.energy = Math.max(0, p2.energy - dt * 28);
      else p2.energy = Math.min(100, p2.energy + dt * (link.active ? 26 : 16));

      let mx = p2Input.moveX || 0;
      let mz = p2Input.moveZ || 0;
      if (p2.aiEscort) {
        const targetX = p1.x + Math.cos(p1.angle) * 11;
        const targetZ = p1.z + Math.sin(p1.angle) * 11;
        const dx = targetX - p2.x, dz = targetZ - p2.z;
        const d = Math.hypot(dx, dz);
        if (d > 3) { mx = clamp(dx / 12, -1, 1); mz = clamp(dz / 12, -1, 1); }
      } else if (controls.closeCamera) {
        const camYaw = resolveCoopCameraYaw(game, dt, controls);
        const sinC = Math.sin(camYaw), cosC = Math.cos(camYaw);
        const fwd = -mz;
        mx = (p2Input.moveX || 0) * cosC + fwd * sinC;
        mz = (p2Input.moveX || 0) * sinC - fwd * cosC;
      }
      const mag = Math.hypot(mx, mz);
      if (mag > 1) { mx /= mag; mz /= mag; }

      // Gentle elastic slipstream tailwind if brothers drift beyond 78m so neither gets stranded off-screen
      let slipX = 0, slipZ = 0;
      if (!p1.downed) {
        const sep = dist(p1, p2);
        if (sep > 78) {
          const pull = clamp((sep - 78) / 28, 0, 1) * 14;
          slipX = ((p1.x - p2.x) / sep) * pull;
          slipZ = ((p1.z - p2.z) / sep) * pull;
        }
      }

      const desiredVx = mx * maxSpeed + slipX;
      const desiredVz = mz * maxSpeed + slipZ;
      const accel = 1 - Math.exp(-dt * 7.5);
      p2.vx += (desiredVx - p2.vx) * accel;
      p2.vz += (desiredVz - p2.vz) * accel;
      const nextX = clamp(p2.x + p2.vx * dt, WORLD.minX + 6, WORLD.maxX - 6);
      const nextZ = clamp(p2.z + p2.vz * dt, WORLD.minZ + 6, WORLD.maxZ - 6);
      if (typeof game.isBlocked === 'function') {
        if (!game.isBlocked(nextX, p2.z, 2.2, p2.y)) p2.x = nextX;
        else p2.vx *= -0.25;
        if (!game.isBlocked(p2.x, nextZ, 2.2, p2.y)) p2.z = nextZ;
        else p2.vz *= -0.25;
      } else {
        p2.x = nextX;
        p2.z = nextZ;
      }

      // Direct vertical velocity integration (single dt) honoring FlightGame floor & overhead ceiling bounds
      const limits = game.altitudeLimits?.(p2.x, p2.z, p2.y, 2.2) || { min: 4.7, max: 50, surface: 1.5 };
      const upperBound = Number.isFinite(limits.max) ? limits.max : (limits.ceiling ?? 50);
      const lowerBound = Math.min(upperBound, Math.max(Number.isFinite(limits.min) ? limits.min : ((limits.surface ?? 1.5) + 3.2), 4.5));
      const vertCmd = clamp(Number(p2Input.vertical) || 0, -1, 1);
      const desiredVy = vertCmd !== 0
        ? vertCmd * 18
        : (p2.aiEscort ? clamp((clamp(18, lowerBound, upperBound) - p2.y) * 2.5, -12, 12) : 0);
      p2.vy = (p2.vy || 0) + (desiredVy - (p2.vy || 0)) * (1 - Math.exp(-dt * 12));
      if (Math.abs(p2.vy) < 0.02 && vertCmd === 0 && !p2.aiEscort) p2.vy = 0;
      p2.y = clamp(p2.y + p2.vy * dt, lowerBound, upperBound);
      if ((p2.y === upperBound && p2.vy > 0) || (p2.y === lowerBound && p2.vy < 0)) p2.vy = 0;

      if (Math.hypot(p2.vx, p2.vz) > 1.5) {
        const targetAngle = Math.atan2(p2.vx, -p2.vz);
        const delta = Math.atan2(Math.sin(targetAngle - p2.angle), Math.cos(targetAngle - p2.angle));
        p2.angle += delta * (1 - Math.exp(-dt * 11));
        p2.bank = clamp(-delta * 0.65, -0.35, 0.35);
      } else {
        p2.bank *= Math.exp(-dt * 8);
      }

      // P2 Weapons (Auto-Fire + manual Fire + Homing Rocket + Shield + Flare)
      const threat = findNearestThreat(game, p2, 62);
      const wantFire = p2Input.firing || ((coop.autoFire || p2.aiEscort) && Boolean(threat));
      if (wantFire && p2.fireCd <= 0) {
        const ang = threat ? angleTo(p2, threat) : p2.angle;
        const pit = threat ? elevationTo(p2, threat) : 0;
        const linkBonus = link.active ? 1.25 : 1.0;
        game.shoot(p2, ang, { pitch: pit, damage: Math.round(15 * linkBonus), speed: 158, shooter: 'p2', aiFired: p2.aiEscort, wingmate: false });
        p2.fireCd = link.active ? 0.14 : 0.18;
        game.emit('fire', { x: p2.x, y: p2.y, z: p2.z, rail: true });
      }
      const twinConsumedInWeapons = Boolean(coop._twinSalvoConsumedInWeapons);
      coop._twinSalvoConsumedInWeapons = false;
      if (!coop._p2RocketHeld || (p2Press && !twinConsumedInWeapons)) coop._twinSalvoSuppressP2Hold = false;
      if (!twinConsumedInWeapons && (p2Press || p1Press) && link.active && (link.syncCharge || 0) >= 1 && p2.rocketCd <= 0) {
        if (triggerTwinSalvo(game, p1, p2, link)) {
          p2.rocketCd = 0.85;
          if (coop._p2RocketHeld) coop._twinSalvoSuppressP2Hold = true;
        }
      } else if (!twinConsumedInWeapons && p2Input.rocket && !coop._twinSalvoSuppressP2Hold && p2.rocketCd <= 0 && p2.rockets > 0) {
        const ang = threat ? angleTo(p2, threat) : p2.angle;
        const pit = threat ? elevationTo(p2, threat) : 0;
        p2.rockets--;
        game.shoot(p2, ang, { pitch: pit, damage: 62, speed: 106, rocket: true, shooter: 'p2', aiFired: p2.aiEscort });
        p2.rocketCd = 0.72;
        game.emit('rocket', { x: p2.x, y: p2.y, z: p2.z });
      }
      if (p2Input.shield && p2.shieldCd <= 0) {
        if (link.active && dist(p1, p2) <= 16 && triggerWingmanHighFive(game, p1, p2)) {
          p2.shieldCd = 10;
        } else {
          p2.shield = 3.5;
          p2.shieldCd = 14;
          game.emit('shield', { x: p2.x, y: p2.y, z: p2.z, player: 2 });
        }
      }
      if (p2Input.flare && p2.flareCd <= 0) {
        if (link.active && dist(p1, p2) <= 16 && triggerWingmanHighFive(game, p1, p2)) {
          p2.flareCd = 8;
        } else {
          p2.flareActive = 1.4;
          p2.flareCd = 7;
          for (const s of game.shots) if (s.enemy && airDistance(s, p2) < 34) s.dead = true;
          game.emit('flare', { x: p2.x, y: p2.y, z: p2.z, angle: p2.angle });
        }
      }
    }
  }

  if (!runPost) return;

  if (!p2.downed) {
    const prevP2 = p2._prevPos || { x: p2.x, y: p2.y, z: p2.z };

    // P2 Independent Survivor Rescue & Home Base Offload (aligned with FlightGame SAR state)
    const freeSeats = Math.max(0, (game.cabinCapacity || 4) - (game.cargo || 0));
    const bossAlive = Boolean(game.mission?.boss && !game.bossDefeated);
    const bossHeadroom = bossAlive ? Math.max(0, (game.totalRescues - 1) - game.rescuedCount) : Infinity;
    const maxBoard = Math.min(freeSeats, bossHeadroom);
    if (maxBoard > 0) {
      for (const r of game.rescues || []) {
        if (r.status !== 'waiting' || game.isRescueLocked?.(r)) continue;
        const inAltBand = typeof game.inRescueAltitudeRange === 'function'
          ? game.inRescueAltitudeRange(r, p2.y, p2.aircraft || 'helicopter')
          : (p2.y >= (r.y ?? 2) + 1.5 && p2.y <= (r.y ?? 2) + 22);
        const relSpeed = Math.hypot((p2.vx || 0) - (r.vx || 0), (p2.vz || 0) - (r.vz || 0));
        if (dist(p2, r) <= 10.5 && inAltBand && relSpeed < 10.5) {
          if (r.p2AttemptHp == null) r.p2AttemptHp = p2.hp;
          if (r.attemptDamage == null) r.attemptDamage = game.damageTaken || 0;
          r.progress = Math.min(1, (r.progress || 0) + dt * 0.85);
          if (r.progress >= 1) {
            const avail = Math.max(1, Math.floor(r.remainingEvacuees ?? r.evacuees ?? 1));
            const boarded = Math.min(avail, maxBoard);
            const firstBoardHere = !r._shelterBonusAwarded;
            r._shelterBonusAwarded = true;
            const perfect = Boolean(
              firstBoardHere && r.platform && dist(p2, r) <= 2.8 && relSpeed < 2.2
              && p2.hp >= (r.p2AttemptHp ?? p2.hp)
              && (game.damageTaken || 0) === (r.attemptDamage ?? (game.damageTaken || 0))
            );
            const perfectMoving = Boolean(perfect && ((r.vx || 0) !== 0 || (r.vz || 0) !== 0));
            r.remainingEvacuees = Math.max(0, avail - boarded);
            const cleared = r.remainingEvacuees <= 0;
            r.status = cleared ? 'aboard' : 'waiting';
            r.visibleSurvivors = cleared ? 0 : r.remainingEvacuees;
            if (!cleared) { r.progress = 0; r.p2AttemptHp = null; }
            r.p2Aboard = (r.p2Aboard || 0) + boarded;
            p2.cargo = (p2.cargo || 0) + boarded;
            game.cargo = (game.cargo || 0) + boarded;
            game.totalRescued = (game.totalRescued || 0) + boarded;
            game.coopStats.p2.rescues += boarded;
            if (p2.aiEscort) game.coopStats.p2.aiRescues = (game.coopStats.p2.aiRescues || 0) + boarded;
            const pts = game._addScore ? game._addScore(boarded * (link.active ? 800 : 700)) : 700;
            if (perfect) {
              game._addScore?.(250);
              game.perfectRescues = (game.perfectRescues || 0) + 1;
              game.missionPerfectRescues = (game.missionPerfectRescues || 0) + 1;
            }
            game.syncSarState?.();
            game.emit('rescue', {
              x: r.x, y: (r.y ?? 2) + 3, z: r.z, points: pts, player: 2, boarded, perfect,
              text: `${p2.callsign || 'BLUEJAY'} RESCUED ${boarded} CREW! (${game.rescuedCount}/${game.totalRescues})`,
            });
            if (cleared) {
              game.recordShelterCleared?.(r, perfectMoving);
            }
            if (game.rescuedCount === game.totalRescues) {
              game.completeMission?.();
              return;
            }
            game.prepareBossEncounter?.();
          }
          break;
        }
      }
    }
    const base = game.mission?.base;
    const clearDist = Math.max(game.baseRadius || 12, 15);
    if (base && dist(p2, base) >= clearDist) {
      p2._deferContractOffload = false;
      if (game.contract?.replacementAtBase && (!game.contract.replacementCarrier || game.contract.replacementCarrier === 'p2')) {
        game.contract.replacementAtBase = false;
        game.contract.replacementCarrier = null;
      }
    }
    const evContractIdx = game.contract?.type === 'critical-evacuation' && game.contract.status === 'active' && game.contract.progress === 1
      ? game.contract.siteIndex : -1;
    const p2HoldsEvMedic = evContractIdx >= 0 && (game.rescues?.[evContractIdx]?.p2Aboard || 0) > 0;
    const deferP2Offload = Boolean(p2._deferContractOffload || (game.contract?.replacementAtBase && p2HoldsEvMedic));
    const p2Zone = resolveServiceZoneForCraft(game, p2, p2.aircraft || 'helicopter');
    if (p2Zone.eligible) {
      const p2Cargo = Math.min(game.cargo || 0, p2.cargo || 0);
      const p2Speed = Math.hypot(p2.vx || 0, p2.vz || 0);
      const zoneKind = p2Zone.kind || 'home';
      const deferHere = zoneKind === 'home' && deferP2Offload;
      if (p2Cargo > 0 && p2Speed < 10 && !deferHere) {
        const count = p2Cargo;
        const squadBonus = count >= 2 ? (count - 1) * 150 : 0;
        const clean = !game.tookDamageWithCargo;
        const chainBefore = game.chainMultiplier || 1;
        const deliveredSites = [];
        for (const r of game.rescues || []) {
          const hadP2 = (r.p2Aboard || 0) > 0;
          if (hadP2) r.p2Aboard = 0;
          if (hadP2 && r.status === 'aboard' && (r.remainingEvacuees ?? 0) <= 0 && !(r.p1Aboard > 0)) {
            r.status = 'safe';
            r.visibleSurvivors = 0;
            deliveredSites.push(r);
          }
        }
        game.recordCoopOffload?.(count, deliveredSites, { zoneKind, clean });
        p2.cargo = 0;
        game.cargo = Math.max(0, (game.cargo || 0) - count);
        if (game.cargo === 0) game.tookDamageWithCargo = false;
        game.delivered = (game.delivered || 0) + count;
        game._addScore?.(Math.round((count * 500 + squadBonus) * chainBefore));
        p2.hp = Math.min(p2.maxHp, p2.hp + Math.min(28, count * 10));
        p1.hp = Math.min(p1.maxHp, p1.hp + Math.min(18, count * 6));
        game.syncSarState?.();
        const zonePhrase = zoneKind === 'forwardVessel' ? 'AT CUTTER DECK' : zoneKind === 'farp' ? 'AT FORWARD FARP' : 'HOME SAFE';
        game.emit('delivery', {
          count, squadBonus, player: 2, zoneKind,
          text: `${p2.callsign || 'BLUEJAY'} DELIVERED ${count} CREW ${zonePhrase}!`,
        });
        game.emit('rescueCelebration', { count, zoneKind, x: p2.x, y: p2.y, z: p2.z });
        if (game.rescuedCount === game.totalRescues && (!game.mission?.boss || game.bossDefeated)) {
          if (game.cargo === 0) {
            if (game.hotExtractionActive && !game.hotExtractionBonusAwarded && game.hotExtractionTimer > 0) {
              game.hotExtractionBonusAwarded = true;
              const bonus = 1000 + Math.round(game.hotExtractionTimer * 15);
              game._addScore?.(bonus);
              game.emit('hotExfilComplete', { bonus, text: `HOT EXTRACTION COMPLETE · +${bonus}` });
            }
            game.hotExtractionActive = false;
            game.completeMission?.(true);
            return;
          }
          game.completeMission?.();
          return;
        }
      }
      if (p2.hp < p2.maxHp) p2.hp = Math.min(p2.maxHp, p2.hp + dt * 26);
      if (p2.rockets < (game.maxRockets || 6)) p2.rockets = game.maxRockets || 6;
    }

    // P2 Pickup Collection
    for (const item of game.pickups || []) {
      if (item.life > 0 && airDistance(p2, item) < 8) {
        item.life = 0;
        if (item.kind === 'repair') p2.hp = Math.min(p2.maxHp, p2.hp + 38);
        else p2.rockets = Math.min(game.maxRockets || 6, p2.rockets + 3);
        game.emit('pickup', { x: item.x, y: item.y, z: item.z, kind: item.kind });
      }
    }

    // Fallback enemy shot/hazard resolution only for minimal stub games without FlightGame.updateShots
    if (typeof game.updateShots !== 'function') {
      for (const s of game.shots || []) {
        if (!s.enemy || s.dead) continue;
        const hitRad = p2.shield > 0 ? 5.0 : 3.6;
        if (airDistance(s, p2) < hitRad || airDistance(s, prevP2) < hitRad) {
          s.dead = true;
          if (p2.shield > 0) game.emit('shieldHit', { x: s.x, y: s.y, z: s.z, player: 2 });
          else if (typeof game.damage === 'function') game.damage(s.damage || 12, s, p2);
          else handlePlayerDamage(game, p2, s.damage || 12, s);
        }
      }
      for (const h of game.hazards || []) {
        if (h.hit && h.age - dt < h.delay && airDistance(p2, h) < (h.r || 10)) {
          const hSrc = { x: h.x, z: h.z, hazard: true };
          if (typeof game.damage === 'function') game.damage(h.damage ?? 24, hSrc, p2);
          else handlePlayerDamage(game, p2, h.damage ?? 24, hSrc);
        }
      }
    }
  }

  // Formation "Wingman Link" & Proximity High-Five check
  const bothUp = !p1.downed && !p2.downed;
  const sep = dist(p1, p2);
  link.distance = sep;
  link.active = bothUp && sep <= 16.5;
  if (link.active) {
    link.seconds = (link.seconds || 0) + dt;
    link.syncCharge = Math.min(1, (link.syncCharge || 0) + dt * 0.25);
    game.coopStats.linkSeconds += dt;
    game.comboTime = Math.max(game.comboTime || 0, 2.5);
    if (sep <= 6.8 && (p1.boosting || p2.boosting)) {
      triggerWingmanHighFive(game, p1, p2);
    }
  } else {
    link.seconds = 0;
    link.syncCharge = Math.max(0, (link.syncCharge || 0) - dt * 0.08);
  }

  // 2-Second Sibling Hover Revive checks (works both directions: P1 revives P2, or P2 revives P1!)
  stepReviveCheck(game, p2, p1, dt);
  stepReviveCheck(game, p1, p2, dt);
}

export function onBossTwinSalvoHit(game, boss, bonus = 500) {
  if (!game?.coop?.enabled || !boss) return;
  const p1Name = PILOTS[game.pilot]?.name || 'Niko';
  const p2Name = PILOTS[game.coop.p2Pilot]?.name || 'Kyrie';
  const bossTitle = (game.bossName || game.mission?.bossName || 'Harbor Warden').toUpperCase();
  const text = `TWIN SALVO HIT! ${p1Name.toUpperCase()} & ${p2Name.toUpperCase()} ROCKED ${bossTitle}!${bonus ? ` (+${bonus})` : ''}`;
  game.emit('siblingCallout', {
    speaker: game.coop.p2Pilot || 'kyrie',
    x: boss.x,
    y: boss.y ?? 18,
    z: boss.z,
    points: bonus,
    bossHit: true,
    text,
  });
  game.emit('rescueCelebration', { x: boss.x, y: boss.y ?? 18, z: boss.z, radius: 26, count: 3 });
}

export function getCoopFlightGuideCue(game) {
  if (!game?.coop?.enabled || game.coop.mode !== 'dual' || game.stage !== 0) return null;
  const p1 = game.player;
  const p2 = game.player2;
  if (!p1 || !p2 || p1.downed || p2.downed || game.bossDefeated) return null;
  const link = game.coopLink || {};
  const sep = Math.round(Number.isFinite(link.distance) ? link.distance : dist(p1, p2));
  const charge = link.syncCharge || 0;
  if (link.active && charge >= 1) {
    return {
      kind: 'rescue',
      icon: '✦',
      title: 'TWIN SALVO ARMED!',
      text: 'Either pilot tap Rocket (E or . / Right Shift) for a 4-rocket team barrage!',
    };
  }
  if (game.hoverTarget && (game.rescuedCount || 0) > 0) return null;
  if ((game.rescuedCount || 0) === 0) {
    return {
      kind: 'controls',
      icon: '↗',
      title: `TEAM RESCUE · ${sep} M APART`,
      text: 'One pilot hover on the roof while your partner covers! Fly within 16.5 m for Wingman Link.',
    };
  }
  if ((game.coopStats?.twinSalvos || 0) === 0) {
    if (link.active) {
      const rem = Math.max(1, Math.ceil((1 - charge) * 4));
      return {
        kind: 'rescue',
        icon: '◇',
        title: `WINGMAN LINK · ${rem}S TO CHARGE`,
        text: `Stay close for 4 seconds (${sep} m apart) to charge Twin Salvo, then tap Rocket (E or .).`,
      };
    }
    return {
      kind: 'controls',
      icon: '↗',
      title: `REGROUP FOR TWIN SALVO · ${sep} M`,
      text: 'Fly within 16.5 m and stay close for 4 seconds to charge your joint rocket barrage.',
    };
  }
  return null;
}

export function computeCoopMvpAwards(game) {
  if (!game?.coop?.enabled) return [];
  const s = game.coopStats || { p1: {}, p2: {}, highFives: 0, linkSeconds: 0 };
  const p1Name = PILOTS[game.coop.p1Pilot]?.name || 'Niko';
  const p2Name = PILOTS[game.coop.p2Pilot]?.name || 'Kyrie';
  const p1Call = PILOTS[game.coop.p1Pilot]?.callsign || 'SUNBIRD';
  const p2Call = PILOTS[game.coop.p2Pilot]?.callsign || 'BLUEJAY';

  const p1Earned = {
    revives: s.p1?.revives || 0,
    rescues: s.p1?.rescues || 0,
    kills: s.p1?.kills || 0,
    highFives: s.p1?.highFives || 0,
  };
  const p2Earned = {
    revives: Math.max(0, (s.p2?.revives || 0) - (s.p2?.aiRevives || 0)),
    rescues: Math.max(0, (s.p2?.rescues || 0) - (s.p2?.aiRescues || 0)),
    kills: Math.max(0, (s.p2?.kills || 0) - (s.p2?.aiKills || 0)),
    highFives: Math.max(0, (s.p2?.highFives || 0) - (s.p2?.aiHighFives || 0)),
  };
  const humanTwinSalvos = Math.max(0, (s.twinSalvos || 0) - (s.aiTwinSalvos || 0));
  const p2AiTotal = (s.p2?.aiRevives || 0) + (s.p2?.aiRescues || 0) + (s.p2?.aiKills || 0) + (s.p2?.aiHighFives || 0);
  const p2HumanTotal = p2Earned.revives + p2Earned.rescues + p2Earned.kills + p2Earned.highFives + humanTwinSalvos;
  const p2AiOnly = p2HumanTotal === 0 && p2AiTotal > 0;

  const pickBadge = (mine, other, who) => {
    if (who === 2 && p2AiOnly) {
      return { title: 'CO-PILOT ESCORT', detail: 'AI held formation · Ready to take the stick!', aiAssistedOnly: true };
    }
    if (mine.revives >= 1) return { title: 'WINGMAN SAVIOR', detail: `${mine.revives} Sibling Revive${mine.revives > 1 ? 's' : ''}`, aiAssistedOnly: false };
    if (humanTwinSalvos >= 1 && who === 2) return { title: 'TWIN BARRAGE ACE', detail: `${humanTwinSalvos} Synchronized Salvo${humanTwinSalvos > 1 ? 's' : ''}`, aiAssistedOnly: false };
    if (mine.rescues >= other.rescues && mine.rescues > 0) return { title: 'ACE RESCUER', detail: `${mine.rescues} Crew Saved`, aiAssistedOnly: false };
    if (mine.kills >= other.kills && mine.kills > 0) return { title: 'SKY GUARDIAN', detail: `${mine.kills} Threat${mine.kills > 1 ? 's' : ''} Cleared`, aiAssistedOnly: false };
    if (mine.rescues > 0) return { title: 'RESCUE WINGMAN', detail: `${mine.rescues} Crew Saved`, aiAssistedOnly: false };
    if (mine.kills > 0) return { title: 'COVER PILOT', detail: `${mine.kills} Threat${mine.kills > 1 ? 's' : ''} Cleared`, aiAssistedOnly: false };
    if (mine.highFives > 0 || (who === 1 && (s.highFives || 0) > 0)) {
      const hf = who === 2 ? mine.highFives : (s.highFives || 0);
      return { title: 'HIGH-FIVE HERO', detail: `${hf} Wingman Boost${hf > 1 ? 's' : ''}`, aiAssistedOnly: false };
    }
    return who === 1
      ? { title: 'FLIGHT LEAD', detail: 'Mission Escort Hero', aiAssistedOnly: false }
      : { title: 'WINGMAN ACE', detail: 'Co-Op Fire Support', aiAssistedOnly: false };
  };

  const p1Color = PILOTS[game.coop.p1Pilot]?.color || '#ff8856';
  const p2Color = PILOTS[game.coop.p2Pilot]?.color || '#7cd9e9';
  return [
    { player: 1, name: p1Name, callsign: p1Call, color: p1Color, ...pickBadge(p1Earned, p2Earned, 1) },
    { player: 2, name: p2Name, callsign: p2Call, color: p2Color, ...pickBadge(p2Earned, p1Earned, 2) },
  ];
}
