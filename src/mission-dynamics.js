import { clamp } from './config.js';

const TAU = Math.PI * 2;
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const heading = (dx, dz) => Math.atan2(dx, -dz);
const positiveMod = (value, period) => ((value % period) + period) % period;

function routeSegments(path, loop = false) {
  const points = (path || []).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.z));
  const segments = [];
  let length = 0;
  const count = loop && points.length > 1 ? points.length : points.length - 1;
  for (let i = 0; i < count; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const distance = Math.hypot(b.x - a.x, b.z - a.z);
    if (!distance) continue;
    segments.push({ a, b, distance, start: length });
    length += distance;
  }
  return { points, segments, length };
}

function atDistance(route, distance, speed = 0, reverse = false) {
  if (!route.length) {
    const point = route.points[0] || { x: 0, z: 0 };
    return { x: point.x, z: point.z, vx: 0, vz: 0, angle: 0 };
  }
  const travel = clamp(distance, 0, route.length);
  const segment = route.segments.find(s => travel < s.start + s.distance) || route.segments.at(-1);
  const t = clamp((travel - segment.start) / segment.distance, 0, 1);
  const dx = (segment.b.x - segment.a.x) / segment.distance;
  const dz = (segment.b.z - segment.a.z) / segment.distance;
  const direction = reverse ? -1 : 1;
  return { x: segment.a.x + (segment.b.x - segment.a.x) * t,
    z: segment.a.z + (segment.b.z - segment.a.z) * t,
    vx: dx * speed * direction, vz: dz * speed * direction,
    angle: heading(dx * direction, dz * direction) };
}

/** Analytic motion avoids accumulating drift and has no rescue deadline. */
export function samplePlatform(platform, time) {
  const route = routeSegments(platform?.path, !!platform?.loop);
  const speed = Math.max(0, finite(platform?.speed));
  if (!route.length || !speed) return atDistance(route, 0);
  const travel = Math.max(0, finite(time)) * speed;
  if (platform.loop) return atDistance(route, positiveMod(travel, route.length), speed);
  const pingPong = positiveMod(travel, route.length * 2);
  const reverse = pingPong >= route.length;
  return atDistance(route, reverse ? route.length * 2 - pingPong : pingPong, speed, reverse);
}

export function createMapHazards(descriptors = [], difficulty = 'rookie', stage = 0) {
  const warningScale = difficulty === 'rookie' ? 1.25 : difficulty === 'ace' ? .9 : 1;
  const restScale = difficulty === 'rookie' ? 1.2 : difficulty === 'ace' ? .9 : 1;
  return descriptors.map((descriptor, index) => {
    const hazard = { ...descriptor, id: descriptor.id || `map-${stage}-${index}`, y: 18,
      r: Math.max(1, finite(descriptor.r, 5)),
      warningDuration: Math.max(1.8, finite(descriptor.warning, 3) * warningScale),
      activeDuration: Math.max(.5, finite(descriptor.active, 3)),
      restDuration: Math.max(2, finite(descriptor.rest, 9) * restScale),
      _noticeCycle: -2, _hitCycle: -2, _activeEventCycle: -2, _safeUntil: Infinity };
    Object.assign(hazard, sampleMapHazard(hazard, 0));
    hazard.previousX = hazard.x; hazard.previousZ = hazard.z;
    return hazard;
  });
}

/** Runtime phases always include a warning before an active interval. */
export function sampleMapHazard(hazard, time) {
  const now = Math.max(0, finite(time));
  const delay = Math.max(0, finite(hazard.delay));
  const warning = hazard.warningDuration || Math.max(1.8, finite(hazard.warning, 3));
  const active = hazard.activeDuration || Math.max(.5, finite(hazard.active, 3));
  const rest = hazard.restDuration || Math.max(2, finite(hazard.rest, 9));
  const period = warning + active + rest;
  let phase = 'idle', phaseProgress = delay ? clamp(now / delay, 0, 1) : 0;
  let cycle = -1, warningRemaining = 0, activeRemaining = 0;
  if (now >= delay) {
    cycle = Math.floor((now - delay) / period);
    const local = (now - delay) - cycle * period;
    if (local < warning) {
      phase = 'warning'; phaseProgress = local / warning; warningRemaining = warning - local;
    } else if (local < warning + active) {
      phase = 'active'; phaseProgress = (local - warning) / active; activeRemaining = warning + active - local;
    } else phaseProgress = (local - warning - active) / rest;
  }
  const state = { phase, phaseProgress: clamp(phaseProgress, 0, 1), warningRemaining, activeRemaining, cycle, y: 18, vx: 0, vz: 0 };
  if (hazard.kind === 'cargo') {
    const anchor = hazard.anchor || { x: 0, z: 0 };
    const from = finite(hazard.fromAngle, -.8), to = finite(hazard.toAngle, .8);
    const sweep = phase === 'active' ? .5 - .5 * Math.cos(TAU * phaseProgress) : 0;
    state.angle = from + (to - from) * sweep;
    const arm = Math.max(0, finite(hazard.arm, 16));
    state.x = anchor.x + Math.sin(state.angle) * arm;
    state.z = anchor.z - Math.cos(state.angle) * arm;
    const angularSpeed = phase === 'active' ? (to - from) * Math.PI * Math.sin(TAU * phaseProgress) / active : 0;
    state.vx = Math.cos(state.angle) * arm * angularSpeed;
    state.vz = Math.sin(state.angle) * arm * angularSpeed;
  } else if (hazard.kind === 'traffic') {
    const route = routeSegments(hazard.path);
    const progress = phase === 'active' ? phaseProgress : phase === 'idle' && cycle >= 0 ? 1 : 0;
    Object.assign(state, atDistance(route, route.length * progress, phase === 'active' ? route.length / active : 0));
  } else {
    const center = hazard.center || { x: finite(hazard.x), z: finite(hazard.z) };
    const drift = hazard.drift || { x: 0, z: 0 }, rate = finite(hazard.driftRate, .07);
    state.x = center.x + Math.sin(now * rate) * finite(drift.x);
    state.z = center.z + Math.sin(now * rate * .73) * finite(drift.z);
    state.vx = Math.cos(now * rate) * rate * finite(drift.x);
    state.vz = Math.cos(now * rate * .73) * rate * .73 * finite(drift.z);
    state.angle = heading(state.vx || 1, state.vz);
  }
  return state;
}

function segmentDistance(point, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, length2 = dx * dx + dz * dz;
  const t = length2 ? clamp(((point.x - a.x) * dx + (point.z - a.z) * dz) / length2, 0, 1) : 0;
  return Math.hypot(point.x - a.x - dx * t, point.z - a.z - dz * t);
}

/** Notice the entire incoming corridor/swing, not only its parked object. */
export function distanceToHazardPath(hazard, point) {
  if (hazard.kind === 'traffic') {
    const route = routeSegments(hazard.path);
    return route.segments.length ? Math.min(...route.segments.map(s => segmentDistance(point, s.a, s.b))) : Math.hypot(point.x - hazard.x, point.z - hazard.z);
  }
  if (hazard.kind === 'cargo') {
    const anchor = hazard.anchor || { x: 0, z: 0 }, arm = finite(hazard.arm, 16);
    const from = finite(hazard.fromAngle, -.8), to = finite(hazard.toAngle, .8);
    let best = Infinity, previous = { x: anchor.x + Math.sin(from) * arm, z: anchor.z - Math.cos(from) * arm };
    for (let i = 1; i <= 16; i++) {
      const angle = from + (to - from) * i / 16;
      const next = { x: anchor.x + Math.sin(angle) * arm, z: anchor.z - Math.cos(angle) * arm };
      best = Math.min(best, segmentDistance(point, previous, next)); previous = next;
    }
    return best;
  }
  return Math.hypot(point.x - hazard.x, point.z - hazard.z);
}
