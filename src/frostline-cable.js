// The roof of the cable car is the pickup datum. The haul cable runs along
// its east side, leaving room for the overhead winch and the airplane ring.
export const FROSTLINE_CAR = Object.freeze({
  type: 'gondola', siteIndex: 2, x: -30, lowZ: 47, highZ: -7, lowY: 13, highY: 36,
  travel: 16, dwell: 6, halfWidth: 2, halfLength: 2.6, depth: 3.2
});

export const CABLE_PYLONS = [FROSTLINE_CAR.lowZ, FROSTLINE_CAR.highZ].map((z, index) => ({
  x: FROSTLINE_CAR.x + 6, z, w: 1.15, d: 1.35,
  h: (index ? FROSTLINE_CAR.highY : FROSTLINE_CAR.lowY) + 1.15
}));

export function cablePose(time) {
  const { x, lowY, highY, lowZ, highZ, dwell, travel } = FROSTLINE_CAR;
  const half = dwell + travel;
  const t = Math.max(0, time) % (2 * half);
  const descending = t >= half;
  const legTime = descending ? t - half : t;
  const u = Math.min(1, Math.max(0, (legTime - dwell) / travel));
  const smooth = u * u * (3 - 2 * u);
  const fraction = descending ? 1 - smooth : smooth;
  const rate = (descending ? -1 : 1) * 6 * u * (1 - u) / travel;
  const atStation = legTime < dwell;
  return {
    x, y: lowY + fraction * (highY - lowY), z: lowZ + fraction * (highZ - lowZ),
    vx: 0, vy: rate * (highY - lowY), vz: rate * (highZ - lowZ), angle: 0,
    phase: atStation ? (descending ? 'Upper stop' : 'Lower stop') : (descending ? 'Descending' : 'Climbing'),
    secondsToChange: (atStation ? dwell : half) - legTime
  };
}
