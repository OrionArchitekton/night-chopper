import { Quaternion, Vector3 } from 'three';
import { landmarkSurface } from './landmark-materials.js';

const iron = '#39494c', enamel = '#799997', coping = '#d3bd98';
const casing = '#ab7353', feed = '#c98655', returnLine = '#9fb8ad';
const amber = '#ffc176', ember = '#d68b56';

// Keep the octagonal sections continuous at slope changes and elbows. Transporting
// the ring basis also keeps the flats on a vertical riser aligned with its bend.
function pipe(art, points, radius, color, tier = 'all') {
  const path = points.map(p => new Vector3(...p));
  const next = new Vector3(), tangent = new Vector3(), turn = new Quaternion();
  let side, previousTangent, previousRing;
  for (let i = 0; i < path.length; i++) {
    tangent.set(0, 0, 0);
    if (i) tangent.subVectors(path[i], path[i - 1]).normalize();
    if (i + 1 < path.length) tangent.add(next.subVectors(path[i + 1], path[i]).normalize());
    tangent.normalize();
    if (previousTangent) side.applyQuaternion(turn.setFromUnitVectors(previousTangent, tangent));
    else {
      const axis = Math.abs(tangent.y) > .9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
      side = new Vector3().crossVectors(tangent, axis).normalize();
    }
    const up = new Vector3().crossVectors(tangent, side);
    const ring = Array.from({ length: 8 }, (_, j) => {
      const angle = (j + .5) * Math.PI / 4;
      return path[i].clone().addScaledVector(side, radius * Math.cos(angle))
        .addScaledVector(up, radius * Math.sin(angle)).toArray();
    });
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8;
      if (previousRing) art.quad(color, previousRing[j], previousRing[k], ring[k], ring[j], 'solid', tier);
      if (i === 0 || i === path.length - 1)
        art.tri(color, points[i], ring[i ? j : k], ring[i ? k : j], 'solid', tier);
    }
    previousRing = ring;
    previousTangent = tangent.clone();
  }
}

// Front wall of a process hall. The lit back wall, reveal and masonry arch
// occupy separate depths so the openings also read from the side during flight.
function furnaceBay(art, x, z, sill, width, height) {
  const half = width / 2, shoulder = sill + height * .66;
  const arch = [[-half, sill], [-half, shoulder], [-half * .69, sill + height * .94],
    [0, sill + height], [half * .69, sill + height * .94], [half, shoulder], [half, sill]];
  const back = z - .77, lip = z + .14;
  for (let i = 0; i < arch.length - 1; i++) {
    const [a, ay] = arch[i], [b, by] = arch[i + 1];
    art.tri(i < 3 ? amber : ember, [x, sill, back], [x + a, ay, back], [x + b, by, back], 'glow');
    art.quad(iron, [x + a, ay, back], [x + a, ay, lip], [x + b, by, lip], [x + b, by, back]);
    art.beam(coping, [x + a, ay, lip], [x + b, by, lip], .22, 'solid', 'all', .35);
  }
  art.box(iron, x, sill + height * .48, z - .38, .23, height * .96, .23);
  art.box(casing, x, shoulder - .25, z - .42, width, .22, .31);
}

function intake(art) {
  // The west toe of the crater is already a 10.1 m obstacle. The building
  // backs into the basalt and stays below that crest, including its clerestory.
  const x = -23.4, z = 15.1;
  art.box('#67594f', x, 1.75, 12.4, 13.2, 2.6, 9.8);
  art.box(enamel, x, 4.5, 9.85, 12.8, 6.8, 8);
  for (const dx of [-5.98, 0, 5.98]) art.box(iron, x + dx, 4.65, z - .7, 1.0, 5.8, 2.2);
  for (const dx of [-3, 3]) furnaceBay(art, x + dx, z, 2.8, 4.75, 3.95);
  art.box(iron, x, 7.27, z - .45, 13.0, .88, 1.65);
  // Two sloping monitor roofs with high south-facing glazing.
  for (const [ridge, eave] of [[14.7, 10.5], [10.4, 6.2]]) {
    const p = (dx, y, sz) => [x + dx, y, sz];
    art.quad(enamel, p(-6.6, 9.22, ridge), p(6.6, 9.22, ridge),
      p(6.6, 7.94, eave), p(-6.6, 7.94, eave));
    for (const side of [-1, 1]) art.tri(casing, p(side * 6.6, 7.78, ridge),
      p(side * 6.6, 9.22, ridge), p(side * 6.6, 7.94, eave));
    art.box(ember, x, 8.39, ridge - .11, 12.6, .94, .24, 'glow');
    art.box(coping, x, 9.19, ridge, 13.35, .28, .47);
    for (const dx of [-4, -1.4, 1.4, 4]) art.box(iron, x + dx, 8.48, ridge + .09, .25, 1.3, .28);
  }
}

function roadCrossing(art) {
  // The west bridge (x -47..-32, z -11..-5) already excludes flight in
  // y 2.58..7.9. Slip the mains under its approaches, then lift them over
  // the carriageway on two open portals. The original bridge soffit stays clear.
  for (const z of [-10.65, -5.35]) {
    for (const x of [-42.65, -37.55]) {
      art.box(iron, x, 5.06, z, .52, 3.62, .47);
      art.box(coping, x, 3.44, z, .83, .42, .66);
    }
    art.box(enamel, -40.1, 6.32, z, 5.65, .55, .54);
  }
  for (const [i, color] of [feed, returnLine].entries()) {
    const dx = i * 1.52, dz = i * .78, x = -41.1 + dx, y = 6.98 + i * .14;
    const outlet = -26.4 + i * 5.8, edge = -29.76 + dx, corner = 18.45 + i * 1.7;
    const lead = [[outlet, 3.0, 15.35], [outlet, 3.0, corner - 1.25],
      [outlet - .88, 3.48, corner], [edge + .88, 3.48, corner],
      [edge, 3.48, corner - .95], [edge, 3.28, 9.25], [edge, 2.17, -1.8],
      [edge, 1.45, -4.9], [edge, .6, -5.9 - dz]];
    pipe(art, lead, .62, color);
    pipe(art, [[outlet, 3.0, 17.4], [outlet, 3.0, 17.72]], .8, iron);
    // The buried section crosses a narrow strip of traversable ground.
    art.box(iron, -31.12, 1.087, -5.95 - dz, 3.62, .068, .8);
    art.box(color, -31.12, 1.13, -5.95 - dz, 3.46, .05, .29);
    pipe(art, [[-32.68, 3.21, -5.72 - dz], [-34.2, 4.15, -5.72 - dz],
      [x + .85, 4.15, -5.72 - dz], [x, 5.1, -5.72 - dz], [x, y - .68, -5.72 - dz],
      [x, y, -6.48 - dz], [x, y, -9.63 + dz], [x, y - .65, -10.28 + dz],
      [x, 4.94, -10.28 + dz], [x - 1, 4.12, -10.28 + dz], [-45.1, 4.12, -10.28 + dz],
      [-46.42, 3.25, -10.28 + dz]], .45, color);
    for (const sz of [-8.98, -7.12]) pipe(art, [[x, y, sz - .12], [x, y, sz + .12]], .54, coping);
  }
}

// A flush iron trench lid carries the route across walkable ash and under the
// convoy road. Break the painted covers at streets instead of obstructing them.
function coveredMain(art, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, yaw = Math.atan2(dx, dz);
  art.box('#596365', x, 1.087, z, 1.55, .07, length, 'solid', 'all', yaw);
  for (const side of [-1, 1]) {
    art.box(side < 0 ? feed : returnLine, x + side * .42 * dz / length, 1.133,
      z - side * .42 * dx / length, .23, .035, length, 'solid', 'all', yaw);
  }
  for (let s = 1.6; s < length - .75; s += 4.4)
    art.box(iron, a[0] + dx * s / length, 1.15, a[1] + dz * s / length, 1.52, .08, .25, 'solid', 'high', yaw);
}

function valveYard(art) {
  // Stock exchangers occupy an 11 x 10 m pad. The front collector and return
  // bends tie the original three tanks into the new district.
  pipe(art, [[-56.7, 1.23, -27.4], [-56.7, 3.75, -27.4], [-55.95, 4.45, -27.4],
    [-48.2, 4.45, -27.4], [-47.38, 3.64, -27.4], [-47.38, 1.25, -27.4]], .55, feed);
  for (const x of [-55.2, -52, -48.8]) {
    pipe(art, [[x, 4.45, -27.4], [x, 4.45, -28.55], [x, 5.17, -29.4], [x, 5.17, -30.1]], .34, returnLine);
    pipe(art, [[x - .13, 4.45, -27.4], [x + .13, 4.45, -27.4]], .65, coping);
  }
  coveredMain(art, [-46.9, -10.1], [-48.3, -26.7]);
  coveredMain(art, [-56.7, -28.1], [-61.6, -33.4]);
  for (const [z1, z2] of [[-33.4, -38.6], [-45.4, -52.5], [-59.6, -84.8]])
    coveredMain(art, [-61.6, z1], [-61.6, z2]);
}

function transferHall(art, pad) {
  art=landmarkSurface(art,'painted-metal');
  // Set the lowest wall behind the northern flight limit. The sequence of
  // roofs rises away from the pilot, following the escarpment behind Rescue 01.
  const x = pad.x + 10.4, front = pad.z - 20.6;
  const p = (dx, y, dz) => [x + dx, y, front + dz];
  const box = (c, dx, y, dz, w, h, d, mat, tier) => art.box(c, ...p(dx, y, dz), w, h, d, mat, tier);
  // Loading terrace. Short piers and a deep lintel leave the lit bays open.
  box('#736257', 0, 1.25, -5.1, 31.8, 8.4, 9.95,'concrete');
  box(iron, 0, 7.7, -5.65, 31.2, 8.4, 8.4);
  for (const dx of [-14.8, -7.4, 0, 7.4, 14.8]) box(casing, dx, 8.1, -.99, 1.24, 6.4, 1.75);
  for (const dx of [-11.1, -3.7, 3.7, 11.1]) furnaceBay(art, x + dx, front - .27, 5.42, 5.9, 5.4);
  box(coping, 0, 11.76, -4.9, 32.1, .66, 9.8);
  // Upper winding room: the roof steps back and opens onto a maintenance deck.
  box(enamel, 2.7, 14.25, -8.6, 23.6, 6.3, 8.2);
  box(iron, 2.7, 17.44, -8.35, 24.05, .69, 8.9);
  box(casing, 2.7, 13.62, -4.36, 23.8, .32, .54);
  for (const dx of [-8.62, -.57, 7.48, 14.1]) {
    box(iron, dx, 14.57, -4.23, .47, 5.0, .8);
    art.beam(coping, p(dx, 12.22, -2.75), p(dx, 13.43, -4.27), .28, 'solid', 'high');
  }
  for (const dx of [-7.0, -3.0, 1.0, 5.0, 9.0, 13.0]) {
    box(amber, dx, 15.4, -4.44, 2.9, 2.45, .19, 'glow');
    box(iron, dx, 15.67, -4.26, 3.12, .2, .38, 'solid', 'high');
  }
  // The raised headframe frames the far ridge through its open legs.
  for (const dx of [4.0, 12.6]) {
    for (const dz of [-7.8, -14.9]) {
      const top = p(dx + (dx < 8 ? 1.25 : -1.25), 28.2, -11.5 + (dz > -10 ? 1.45 : -1.45));
      art.beam(enamel, p(dx, 16.9, dz), top, .93);
    }
    art.beam(coping, p(dx, 19.3, -8.25), p(dx, 25.2, -12.64), .34, 'solid', 'high');
  }
  art.beam(enamel, p(4.15, 18.0, -7.98), p(11.54, 26.5, -9.72), .45);
  art.beam(enamel, p(12.42, 18.0, -7.98), p(5.12, 26.5, -9.72), .45);
  box(coping, 8.3, 28.13, -11.45, 9.25, .78, 4.96);
  for (const dx of [6.15, 10.50]) {
    // Broad spoked sheaves, seen against open sky or dark rock in both presets.
    const center = p(dx, 29.88, -11.35), r = 1.85;
    const rim = Array.from({ length: 13 }, (_, i) => {
      const a = i * Math.PI / 6;
      return [center[0] + r * Math.cos(a), center[1] + r * Math.sin(a), center[2]];
    });
    pipe(art, rim, .31, '#be9065');
    art.beam(iron, p(dx + 1.72, 30.48, -11.25), p(dx + 4.15, 17.74, -6.82), .23);
    art.beam(iron, p(dx - 1.72, 30.48, -11.25), p(dx - 1.84, 17.74, -11.15), .23);
    for (let i = 0; i < 6; i += 2) art.beam(coping, rim[i], rim[i + 6], .22);
  }
  // Delivery pipes rise out of the rock at the head of the buried line.
  for (const [i, color] of [feed, returnLine].entries()) {
    const dx = -11.9 + i * 2;
    pipe(art, [p(dx, 7.2, -1.94), p(dx, 12.85, -1.94), p(dx + .63, 13.52, -2.65),
      p(dx + 2.1, 13.52, -4.4), p(dx + 3, 13.52, -6.25)], .63, color);
  }
}

// A pair of insulated penstocks follows the outside of the crater, from the
// west end of the existing intake to the turbine throat. Everything here sits
// inside the stock 61 m crater obstacle and below its 10.1 m crest.
function rimPenstocks(art) {
  const jacket = '#c1b6a1', seam = '#685a50', pier = '#79756f';
  for (const lane of [0, 1]) {
    const x = -28.92 + lane * 2.68;
    const line = [[-25.1 + lane * 2.7, 5.65, 10.3],
      [-25.1 + lane * 2.7, 5.65, 8.4], [x + .76, 5.68, 7.35],
      [x, 5.86, 6.17], [x, 6.64, -5.44], [x, 6.34, -12.8],
      [x, 5.82, -19.8], [x + .78, 5.6, -21.4], [x + 2.07, 5.6, -22.85]];
    pipe(art, line, 1.07, lane ? '#a69b8c' : jacket);
    for (const [z, y] of [[4.7, 5.96], [-3.4, 6.50], [-11.2, 6.40], [-17.3, 6.01]]) {
      pipe(art, [[x, y, z + .14], [x, y, z - .14]], 1.16, seam);
      art.box(pier, x, (y - .94) * .5, z, 1.35, y - .94, 1.54);
    }
  }
  // Inclined concrete cheeks around an open, recessed intake mouth. The thin
  // amber header is distinct from hazard rings on the playfield.
  const front = -21.8, back = -31.8, left = -29.95, right = -17.4;
  art.box('#43494b', (left + right) * .5, 4.03, back + 2.5, right - left, 7.9, 5.0);
  for (const edge of [left, right - 1.35]) {
    const upper = edge + 1.35;
    art.quad('#928878', [edge, .8, front], [edge, 7.8, front - 1.8],
      [edge, 9.52, back], [edge, .8, back]);
    art.quad('#aca28e', [edge, 7.8, front - 1.8], [upper, 7.8, front - 1.8],
      [upper, 9.52, back], [edge, 9.52, back]);
    art.quad('#625d59', [edge, .8, front], [upper, .8, front],
      [upper, 7.8, front - 1.8], [edge, 7.8, front - 1.8]);
  }
  art.box('#b3a68a', -23.67, 8.51, -28.55, 12.65, 1.22, 5.8);
  art.box('#dba86b', -23.7, 7.91, -25.71, 10.48, .32, .27, 'glow');
  // A forked headwall and the circular extractor cowls read from above
  // during the 44-to-28 m drop. Both fit below the original 10.1 m limit.
  for (const [fan, x] of [-26.59, -20.76].entries()) {
    const z = -31.3, r = 2.47, well = 9.23;
    art.box('#534e4a', x, 8.28, z, 5.69, 1.3, 7.84);
    art.box('#9f907d', x, 8.93, z, 5.81, .38, 7.94);
    for (let i = 0; i < 14; i++) {
      const a = i * Math.PI / 7, b = (i + 1) * Math.PI / 7;
      const at = (angle, radius, y) => [x + radius * Math.cos(angle), y, z + radius * Math.sin(angle)];
      art.tri('#343c40', [x, well, z], at(a, r, well), at(b, r, well));
      art.quad('#756a60', at(a, r, well), at(b, r, well), at(b, r, 9.76), at(a, r, 9.76));
      art.quad('#cbb99d', at(a, r, 9.76), at(b, r, 9.76), at(b, r * .89, 9.79), at(a, r * .89, 9.79));
      if (i % 2 === 0) {
        const shift = fan * .23;
        art.quad('#a5a293', at(a + shift, .48, 9.50), at(a + shift + .48, .52, 9.50),
          at(a + shift + .84, 2.04, 9.36), at(a + shift + .36, 1.91, 9.46));
      }
    }
    art.box('#a98d6b', x, 9.51, z, .92, .39, .93);
    art.box('#d8a164', x, 9.19, z - 3.37, 4.84, .10, .32);
  }
  for (let i = 0; i < 9; i++) {
    const x = -28.62 + i * 1.22;
    art.beam(i % 2 ? '#68645b' : '#817767', [x, 2.14, -24.12], [x, 7.45, -26.35], .22);
  }
}

// The two north towers are visible ahead at the Crater Rim gate. Run their
// returns down the cliff to the existing headframe, entirely beyond z = -91.
function northReturn(art) {
  const shell = '#b1a892', joint = '#675c56', concrete = '#887e70';
  for (const [lane, x] of [-40.2, -36.8].entries()) {
    const upstream = x + 5.0, top = 20.7 - lane * .4;
    const foot = x - 6.5;
    pipe(art, [[upstream, top, -116.3], [upstream, top, -111],
      [upstream - 1.25, top - .54, -108.4], [x, 13.9, -102.7],
      [foot + 1.1, 7.2, -95.8], [foot, 7, -94.9], [foot, 7, -93.9]], 1.41, shell);
    for (const [mix, z, y] of [[.2, -101.32, 12.56], [.72, -97.73, 9.08]]) {
      const cx = x - 5.4 * mix;
      pipe(art, [[cx + .11, y + .14, z - .14], [cx - .11, y - .14, z + .14]], 1.5, joint);
    }
  }
  art.box(concrete, -32.9, 14.4, -116.1, 12.1, 12.5, 7.1);
  art.box('#4e4c48', -32.9, 21.07, -116.1, 13.23, 1.04, 8.05);
  art.box('#9a8871', -44.8, 3.88, -95.42, 8.4, 6.46, 3.3);
}

// The turn to Rescue 02 faces the western escarpment. Embed a pressure gallery
// in that wall with two sloping mains and a row of deep, lit service bays.
// Its closest footing is west of the world's x = -107 limit.
function westPressureGallery(art) {
  // The cliff face is on the east. The gallery narrows and steps back up the
  // slope, so the basalt crest remains visible behind the working roof.
  const face = -114.25, center = -35.8;
  const p = (depth, y, along) => [face - (depth < 0 ? depth * .58 : depth), y, center + along];
  const box = (c, depth, y, along, d, h, w, style, tier) =>
    art.box(c, ...p(depth, y, along), d, h, w, style, tier);
  const stone = '#a09581', dark = '#393d41', steel = '#746f67', copper = '#ad7f59';
  box('#827a6e', 1.48, 3.21, 0, 8.7, 12, 39.4);
  for (const z of [-16.1, -8.8, -1.5, 5.8, 13.1]) {
    box('#9b9181', -3.66, 3.45, z, 2.44, 8.83, 1.84);
    box('#a89a83', -3.61, 7.82, z, 3.0, .60, 2.39);
  }
  box('#9b8f79', -.45, 7.49, -.4, 4.8, 1.24, 40.7);
  box(dark, 5.3, 11.6, -.4, 7.1, 6.6, 37.25);
  box(stone, 1.2, 15.09, -.4, 10.45, .93, 39.4);
  box('#5e6261', 7.48, 17.97, -4.5, 8.16, 5.4, 25.2);
  box('#b5af9b', 7.39, 20.95, -4.5, 9.05, .65, 26.7);
  for (let i = 0; i < 5; i++) {
    const along = -14.6 + i * 7.15;
    box('#302f30', 1.56, 11.53, along, .24, 4.31, 5.43);
    box('#deb683', 1.41, 12.72, along, .15, 1.24, 4.57, 'glow');
    box('#996d53', 1.42, 10.3, along, .16, 2.02, 4.8);
    box(steel, 1.12, 11.79, along, .44, 4.09, .29);
    // Thick thrust piers are raked toward the field, as in a gravity dam.
    const a = along - 3.04;
    art.beam(stone, p(-3.37, 5.45, a), p(-1.54, 14.9, a), 1.50, 'solid', 'all', 1.72);
    box('#b5a78d', -3.09, 7.3, a, 2.42, .52, 2.33);
  }
  for (const along of [-13.6, -8.0, -2.4, 3.2]) {
    box('#333b3c', 3.34, 18.28, along, .25, 2.14, 4.68);
    box('#bd9a72', 3.16, 18.48, along, .20, .97, 4.0, 'glow');
  }
  // Recessed rock-side doorway and landing make the far plant read as a
  // building with floors. The fluid lines sweep to its field-side apron.
  box(steel, -2.12, 8.96, 0, 4.57, .58, 39.16);
  for (const along of [12.6, 18.8, 25.0]) {
    box('#625d56', -2.27, 2.92, along, 3.45, 9.3, 1.42);
    box('#9b9180', -2.14, 7.57, along, 4.0, .59, 1.78);
  }
  box('#746a5d', -3.26, .56, 29.65, 4.15, 8.9, 11.33);
  box(stone, -3.24, 5.14, 29.65, 4.4, .49, 11.65);
  // The two pale anchor blocks meet the return elbows and run below grade.
  // Their dark bolted cover plates are readable between the field-side piers.
  for (const along of [28.3, 32.8]) {
    box('#aa9d87', -4.45, 2.03, along, 3.22, 6.8, 2.96);
    box('#625e58', -6.6, 3.44, along, .25, 2.04, 2.0);
    box('#d1bba0', -4.64, 5.5, along, 3.45, .51, 3.29);
  }
  for (const z of [6.8, 11.3]) {
    pipe(art, [p(6.1, 17.21, z - 1.3), p(4.6, 17.21, z),
      p(1.98, 16.9, z + 2.32), p(-1.5, 13.56, z + 6.3),
      p(-4.78, 7.07, z + 14.35), p(-5.5, 5.79, z + 17.1),
      p(-5.5, 5.79, z + 20.2), p(-5.5, 4.53, z + 21.5),
      p(-5.5, 1.3, z + 21.5)], 1.39, '#b8b0a1');
    for (const [depth, y, along] of [[.23, 15.2, z + 4.32], [-3.1, 10.4, z + 10.2]]) {
      pipe(art, [p(depth + .1, y + .16, along - .20),
        p(depth - .1, y - .16, along + .20)], 1.5, copper);
    }
  }
  for (const a of [-15, -7.8, -.6, 6.6, 13.8]) {
    box('#82776a', -2.7, 10.15, a, .13, 2.02, .15, 'solid', 'high');
  }
  box('#ae9d83', -2.7, 11.1, -.6, .14, .14, 29.0, 'solid', 'high');
}

export function buildCalderaWorks(art, mission) {
  intake(art);
  rimPenstocks(art);
  northReturn(art);
  westPressureGallery(art);
  roadCrossing(art);
  valveYard(art);
  transferHall(art, mission.sites[0]);
}
