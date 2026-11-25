import { clamp } from './config.js';
import { terrainHeight } from './altitude.js';
import { queryObstacleBox } from './engine/spatial-hash.js';

export function airDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

export function elevationTo(a, b) {
  return Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
}

export function setShotVelocity(shot) {
  const horizontal = Math.cos(shot.pitch) * shot.speed;
  shot.vx = Math.sin(shot.angle) * horizontal;
  shot.vz = -Math.cos(shot.angle) * horizontal;
  shot.vy = Math.sin(shot.pitch) * shot.speed;
}

// Each actor travels along its own segment during one simulation step.
export function sphereEntry(start, end, actor, previous, radius) {
  const x = start.x - previous.x, y = start.y - previous.y, z = start.z - previous.z;
  const c = x*x + y*y + z*z - radius*radius;
  if (c <= 0) return 0;
  const dx = end.x - actor.x - x, dy = end.y - actor.y - y, dz = end.z - actor.z - z;
  const a = dx*dx + dy*dy + dz*dz, b = x*dx + y*dy + z*dz;
  const discriminant = b*b - a*c;
  if (!a || b >= 0 || discriminant < 0) return Infinity;
  const t = (-b - Math.sqrt(discriminant)) / a;
  return t >= 0 && t <= 1 ? t : Infinity;
}

// Clip to a solid's top and underside as well as its footprint.
function boxEntry(start, end, box) {
  const left = box.x - box.w/2, right = box.x + box.w/2;
  const near = box.z - box.d/2, far = box.z + box.d/2;
  const bottom = box.bottom ?? -Infinity;
  if (Math.min(start.x, end.x) > right || Math.max(start.x, end.x) < left ||
      Math.min(start.z, end.z) > far || Math.max(start.z, end.z) < near ||
      Math.min(start.y, end.y) > box.h || Math.max(start.y, end.y) < bottom) return Infinity;
  let enter = 0, exit = 1;
  const dx = end.x - start.x;
  if (dx) {
    const ax = (left - start.x) / dx, bx = (right - start.x) / dx;
    enter = Math.max(enter, Math.min(ax, bx));
    exit = Math.min(exit, Math.max(ax, bx));
    if (enter > exit) return Infinity;
  }
  const dy = end.y - start.y;
  if (dy) {
    const ay = (bottom - start.y) / dy, by = (box.h - start.y) / dy;
    enter = Math.max(enter, Math.min(ay, by));
    exit = Math.min(exit, Math.max(ay, by));
    if (enter > exit) return Infinity;
  }
  const dz = end.z - start.z;
  if (dz) {
    const az = (near - start.z) / dz, bz = (far - start.z) / dz;
    enter = Math.max(enter, Math.min(az, bz));
    exit = Math.min(exit, Math.max(az, bz));
    if (enter > exit) return Infinity;
  }
  return enter;
}

const _terrainCuts = [];
function sortSmallAscending(arr) {
  for (let i = 1; i < arr.length; i++) {
    const v = arr[i];
    let j = i - 1;
    while (j >= 0 && arr[j] > v) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = v;
  }
}

// Terrain changes elevation at the edges of the map's slabs. Split a low shot
// at those boundaries and solve the intersection on each constant-height span.
function terrainEntry(start, end, game) {
  const layout = game.layout, base = game.mission.base;
  if (Math.min(start.y, end.y) > Math.max(1.05, base.y, layout.waterY ?? 0, (layout.frozenLagoon?.y ?? 0) + .075)) return Infinity;
  const dx = end.x - start.x, dy = end.y - start.y, dz = end.z - start.z;
  const cuts = _terrainCuts;
  cuts.length = 2;
  cuts[0] = 0;
  cuts[1] = 1;
  function edge(from, delta, limit) {
    if (!delta) return;
    const t = (limit - from)/delta;
    if (t > 0 && t < 1) cuts.push(t);
  }
  function footprint(x, z, w, d) {
    edge(start.x, dx, x - w/2);edge(start.x, dx, x + w/2);
    edge(start.z, dz, z - d/2);edge(start.z, dz, z + d/2);
  }
  footprint(base.x, base.z, 30, 26);
  for (const r of layout.land) footprint(r.x, r.z, r.w, r.d);
  const lagoon = layout.frozenLagoon;
  if (lagoon) footprint(lagoon.x, lagoon.z, lagoon.w, lagoon.d);
  sortSmallAscending(cuts);
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i];
    if (a === b) continue;
    const middle = (a + b)/2;
    const floor = terrainHeight(layout, base, start.x + dx*middle, start.z + dz*middle);
    if (start.y + dy*a <= floor) return a;
    if (start.y + dy*b <= floor) return (floor - start.y)/dy;
  }
  return Infinity;
}

export function worldEntry(start, end, game) {
  let first = terrainEntry(start, end, game);
  const candidates = queryObstacleBox(
    game.obstacles,
    Math.min(start.x, end.x),
    Math.max(start.x, end.x),
    Math.min(start.z, end.z),
    Math.max(start.z, end.z)
  );
  for (let i = 0; i < candidates.length; i++) first = Math.min(first, boxEntry(start, end, candidates[i]));
  return first;
}

// The same height drives the rendered airframe, collisions and weapon origins.
// Patrols fly independently. Pursuit closes altitude at a rate specific to each aircraft.
const flightProfiles = {
  drone:       { station: 19, offset: 0,  rate: 5,  amplitude: 3 },
  interceptor: { station: 28, offset: 5,  rate: 11, amplitude: 6 },
  chaser:      { station: 22, offset: -2, rate: 9,  amplitude: 3 },
  shield:      { station: 21, offset: 1,  rate: 6,  amplitude: 2 },
  bomber:      { station: 35, offset: 11, rate: 5,  amplitude: 4 },
  jammer:      { station: 24, offset: 2,  rate: 6,  amplitude: 3 },
  flak:        { station: 14, offset: 0,  rate: 0,  amplitude: 0 },
  pylon:       { station: 20, offset: 0,  rate: 2,  amplitude: 1.2 },
  boss:        { station: 26, offset: 4,  rate: 6,  amplitude: 5 },
};

export function flyEnemyHeight(enemy, player, range, dt, minHeight, maxHeight, escort) {
  const f = flightProfiles[enemy.type] || flightProfiles.drone;
  const phase = enemy.age * (enemy.type === 'interceptor' ? 0.85 : 0.46) + enemy.orbit;
  const patrol = f.station + Math.sin(phase) * f.amplitude;
  const pursuit = escort ? escort.y + 1 : player.y + f.offset + Math.sin(phase) * f.amplitude;
  const engagement = clamp((85 - range)/36, 0, 1);
  const target = clamp(patrol + (pursuit - patrol) * engagement, minHeight, maxHeight);
  const desiredVelocity = clamp((target - enemy.y)*1.15, -f.rate, f.rate);
  enemy.vy += (desiredVelocity - enemy.vy) * Math.min(1, dt * 3);
  enemy.y = clamp(enemy.y + enemy.vy * dt, minHeight, maxHeight);
}
