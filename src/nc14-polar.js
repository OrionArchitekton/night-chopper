import { WORLD } from './config.js';
import { Color } from 'three';
import { buildGlacierApproach } from './nc32-glacier-cut.js';
import { getMapLayout } from './map-layouts.js';

const smooth = (a, b, x) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Continuous, deterministic relief shared by the two noninteractive alpine
// backdrops. This never consumes the simulation's random stream.
export function alpineNoise(x, z, seed = 0) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(0, 1, x - ix), fz = smooth(0, 1, z - iz);
  const hash = (a, b) => {
    const value = Math.sin(a * 127.1 + b * 311.7 + seed * .73) * 43758.5453;
    return value - Math.floor(value);
  };
  const a = hash(ix, iz) * (1 - fx) + hash(ix + 1, iz) * fx;
  const b = hash(ix, iz + 1) * (1 - fx) + hash(ix + 1, iz + 1) * fx;
  return a * (1 - fz) + b * fz;
}

// Smooth only this supplied terrain surface, not the unrelated architecture in
// the same batch. Colors describe snow retention and exposed rock by altitude,
// slope and broad weathering; the existing mission lights supply all shading.
export function emitAlpineSurface(art, vertices, triangles, {
  floor = -6, ceiling = 80, snowline = .23, seed = 0, far = false
} = {}) {
  const normals = vertices.map(() => [0, 0, 0]);
  for (const face of triangles) {
    let [ia, ib, ic] = face;
    const a = vertices[ia], b = vertices[ib], c = vertices[ic];
    const ab = b.map((v, i) => v - a[i]), ac = c.map((v, i) => v - a[i]);
    const n = [ab[1]*ac[2]-ab[2]*ac[1], ab[2]*ac[0]-ab[0]*ac[2], ab[0]*ac[1]-ab[1]*ac[0]];
    if (n[1] < 0) { face[1] = ic; face[2] = ib; for (let k=0;k<3;k++) n[k] = -n[k]; }
    for (const index of face) for (let k=0;k<3;k++) normals[index][k] += n[k];
  }
  for (const n of normals) {
    const length = Math.hypot(...n) || 1;
    for (let k=0;k<3;k++) n[k] /= length;
  }
  const rock = new Color(far ? '#687783' : '#4f5e68').toArray();
  const snow = new Color(far ? '#c5d3da' : '#dce5e7').toArray();
  const snowCoverage = [];
  const colors = vertices.map(([x, y, z], i) => {
    const weather = alpineNoise(x * .045, z * .045, seed);
    const grain = alpineNoise(x * .19, z * .19, seed + 17);
    const altitude = (y - floor) / Math.max(1, ceiling - floor);
    const retained = smooth(.40, .84, normals[i][1]);
    const cover = smooth(snowline - .13, snowline + .20, altitude + (weather - .5) * .14);
    const amount = cover * (.12 + .88 * retained);
    snowCoverage.push(amount);
    return rock.map((channel, k) => {
      const stone = channel * (.85 + weather * .22 + grain * .06);
      const frost = snow[k] * (.94 + grain * .06);
      return stone * (1 - amount) + frost * amount;
    });
  });
  for (const face of triangles) {
    art.tri('#a0b3bf', ...face.map(i => vertices[i]), 'solid', 'all', {
      normals: face.map(i => normals[i]), colors: face.map(i => colors[i]),
      terrain: true, snow: face.map(i => snowCoverage[i])
    });
  }
}

// Local coordinates run along the moving platform's centerline. The truss is
// suspended below the existing rails so the top of the train stays open.
function crownCrossing(art, path, rail) {
  const [start, end] = path;
  const length = Math.hypot(end.x - start.x, end.z - start.z);
  const dx = (end.x - start.x) / length, dz = (end.z - start.z) / length;
  const at = (s, y, offset) => [start.x + dx * s - dz * offset, y, start.z + dz * s + dx * offset];
  const deck = rail.y, width = rail.width / 2;
  const pier = '#546776', iron = '#485361', oxide = '#9d6354', flange = '#734e49';
  // The baseline piers on the open icefield are at x -40,-24,-8,8,24,40.
  // Between abutments, the lower chord rises to its mid-span hinge.
  const middle = length / 2, half = 40, bayWidth = 8;
  const chord = s => deck - 2.3 - 3.45 * Math.abs((s - middle) / half);
  for (const side of [-1, 1]) {
    const offset = side * (width + .28);
    const top = s => at(s, deck - .55, offset);
    const bottom = s => at(s, chord(s), offset);
    art.beam(flange, top(middle-half), top(middle+half), .67);
    for (let i = 0; i < 10; i++) {
      const a = middle - half + i * bayWidth, b = a + bayWidth;
      art.beam(iron, bottom(a), bottom(b), .44);
      art.beam(oxide, bottom(a), top((a + b) / 2), .38);
      art.beam(oxide, top((a + b) / 2), bottom(b), .38);
      art.beam(flange, top(a), bottom(a), .32);
      art.beam('#bccbd0', at(a, deck-.18, offset), at(b, deck-.18, offset), .14, 'solid', 'high');
      // Gusset plates are broad enough to read at the chase camera's oblique angle.
      const o = offset + side * .22;
      art.tri(iron, at(a-.68, deck-.36, o), at(a+.68, deck-.36, o), at(a, deck-1.28, o), 'solid', 'high');
    }
    art.beam(flange, top(middle+half), bottom(middle+half), .32);
  }
  for (const offset of [-half, -24, -8, 8, 24, half]) {
    const s = middle + offset;
    // Splayed trestle footings widen the original square piers down to bedrock.
    for (const side of [-1, 1]) {
      art.beam(pier, at(s,-3.6,side*2.8), at(s,deck-1.1,side*1.15), .77);
    }
    art.beam(iron, at(s,chord(s),-width-.3), at(s,chord(s),width+.3), .47);
    art.beam(pier, at(s,-1.9,-2.62), at(s,3.6,1.99), .32, 'solid', 'high');
    art.beam(pier, at(s,-1.9,2.62), at(s,3.6,-1.99), .32, 'solid', 'high');
  }

  // Slatted avalanche racks, banked away from the track. The dark snow-slot
  // rhythm reads across both approaches while leaving the center span exposed.
  for (const [s0, s1] of [[4, 30], [length-30, length-4]]) {
    const offset = -6.15, panels = 5, step = (s1 - s0) / panels;
    for (let i = 0; i <= panels; i++) {
      const s = s0 + i * step;
      art.beam('#536873', at(s,.96,offset), at(s,5.8,offset-1.6), .4);
      art.beam('#7a8991', at(s,1.02,offset-4.8), at(s,5.18,offset-1.38), .33);
      if (i === panels) continue;
      for (let j = 0; j < 4; j++) {
        const y = 2.2 + j * .90, n = offset - (y - 1) / 3;
        art.beam(j === 3 ? '#e0e7e4' : '#857e73', at(s,y,n), at(s+step-.22,y,n), .41);
      }
    }
  }
}

// Sculpted calving icefall on each side of the cut with smooth shared vertex
// normals, glacial blue-ice flutes, and continuous snow-mantled crowns.
function icefall(art, bank, side, sections) {
  const palette = ['#cfe2e6', '#e3eeee', '#9bc6d3', '#6198ad', '#3e738c'].map(h => new Color(h).toArray());
  const rows = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const [z, reach, crest] = sections[i], [nextZ, nextReach, nextCrest] = sections[i + 1];
    const subs = 3;
    for (let s = 0; s < (i === sections.length - 2 ? subs + 1 : subs); s++) {
      const t = s / subs;
      const cz = z + (nextZ - z) * t;
      const cr = reach + (nextReach - reach) * t;
      const ch = crest + (nextCrest - crest) * t;
      const flute = (alpineNoise(cz * .16, bank * .08, 409) - .5) * .65;
      const back = [bank - side * .8, 1.065, cz];
      const shoulder = [bank + side * cr * .44, Math.max(1.3, ch + flute * .45), cz];
      const lip = [bank + side * (cr * .92 + flute * .35), Math.max(.8, ch - 1.1 + flute * .3), cz];
      const mid = [bank + side * (cr + flute * .45), -1.75 + flute * .4, cz];
      const foot = [bank + side * (cr + .55), -4.46, cz];
      rows.push([back, shoulder, lip, mid, foot]);
    }
  }
  const rCount = rows.length, cCount = 5;
  const normals = Array.from({ length: rCount }, () => Array.from({ length: cCount }, () => [0, 0, 0]));
  const addN = (ra, ca, rb, cb, rc, cc) => {
    const a = rows[ra][ca], b = rows[rb][cb], c = rows[rc][cc];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny < 0 && ca < 2) { nx = -nx; ny = -ny; nz = -nz; }
    for (const [r, col] of [[ra, ca], [rb, cb], [rc, cc]]) {
      normals[r][col][0] += nx; normals[r][col][1] += ny; normals[r][col][2] += nz;
    }
  };
  for (let r = 0; r < rCount - 1; r++) for (let c = 0; c < cCount - 1; c++) {
    addN(r, c, r + 1, c, r + 1, c + 1);
    addN(r, c, r + 1, c + 1, r, c + 1);
  }
  for (let r = 0; r < rCount; r++) for (let c = 0; c < cCount; c++) {
    const v = normals[r][c], len = Math.hypot(v[0], v[1], v[2]) || 1;
    v[0] /= len; v[1] /= len; v[2] /= len;
  }
  const cols = rows.map(row => row.map((p, c) => {
    const n = .92 + alpineNoise(p[0] * .12, p[2] * .12, 431) * .14;
    return palette[c].map(ch => Math.min(1, ch * n));
  }));
  const emitSmooth = (col, a, b, c, style, tier, nrms, vCols) =>
    art.smoothTri ? art.smoothTri(col, a, b, c, style, tier, nrms, vCols) : art.tri(col, a, b, c, style, tier);
  for (let r = 0; r < rCount - 1; r++) for (let c = 0; c < cCount - 1; c++) {
    const style = c >= 2 ? 'wet' : 'solid';
    emitSmooth('#9ec4d0', rows[r][c], rows[r + 1][c], rows[r + 1][c + 1], style, 'all',
      [normals[r][c], normals[r + 1][c], normals[r + 1][c + 1]],
      [cols[r][c], cols[r + 1][c], cols[r + 1][c + 1]]);
    emitSmooth('#9ec4d0', rows[r][c], rows[r + 1][c + 1], rows[r][c + 1], style, 'all',
      [normals[r][c], normals[r + 1][c + 1], normals[r][c + 1]],
      [cols[r][c], cols[r + 1][c + 1], cols[r][c + 1]]);
  }
}

function splitFloe(art, x, z, width, length, yaw, height) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const p = (u,y,v) => [x+width*u*cos-length*v*sin,y,z+width*u*sin+length*v*cos];
  const outline = [[-.76,-.53],[.15,-.89],[.92,-.32],[.60,.60],[-.24,.95],[-.82,.13]];
  const crown = p(-.28,height+.70,-.17);
  for (let i=0;i<outline.length;i++) {
    const [a,b] = outline[i], [c,d] = outline[(i+1)%outline.length];
    const edge = (u,v) => p(u,height + u*.42 - v*.62,v);
    art.tri(['#b4d1d6','#d9e7e6','#bcd9de'][i%3],crown,edge(a,b),edge(c,d));
    art.quad(i%2 ? '#52869a' : '#679bad',edge(a,b),edge(c,d),p(c,-4.35,d),p(a,-4.35,b),'wet');
  }
}

// Joined ridges, folded gullies and cornices, rather than a row of identical
// cones. The nearest mountain toes sit beyond the north/east/west flight limits.
function mountainWall(art, columns, point, far = false) {
  const depths = far ? [0, 6, 12, 19, 27, 36.25, 45.5, 54.75, 64]
    : [0, 4, 8, 12, 15.5, 19, 23, 27, 31.6, 36.2, 40.8, 45.4, 50, 54.6, 59.2, 64];
  const knots = [0, 12, 19, 27, 64];
  const along = [];
  for (let i=0; i<columns.length-1; i++) {
    const count = Math.ceil((columns[i+1][0] - columns[i][0]) / (far ? 6 : 4.5));
    for (let j=0; j<count; j++) along.push([i, j / count]);
  }
  along.push([columns.length - 2, 1]);
  const footprint = (column, d) => {
    const [s, , fold] = columns[column];
    const offsets = [0, column % 2 ? 2 : -2, column % 2 ? -1.8 : 0, 0, 2];
    let band = 0;
    while (band < knots.length - 2 && d > knots[band+1]) band++;
    const t = (d - knots[band]) / (knots[band+1] - knots[band]);
    const shift = offsets[band] * (1 - t) + offsets[band+1] * t;
    return point(s + shift, 0, fold + d);
  };
  const vertices = [];
  for (const [i, t] of along) {
    const a = columns[i][1], b = columns[i+1][1];
    const before = columns[Math.max(0, i-1)][1], after = columns[Math.min(columns.length-1, i+2)][1];
    const crestHeight = Math.max(Math.min(a, b), Math.min(Math.max(a, b), .5 * (
      2*a + (-before+b)*t + (2*before-5*a+4*b-after)*t*t + (-before+3*a-3*b+after)*t*t*t)));
    for (const d of depths) {
      // Bilinear subdivision preserves the original wall's entire x/z domain,
      // including the bent end sections and the same outside-map toes.
      const left = footprint(i, d), right = footprint(i+1, d);
      const x = left[0] * (1-t) + right[0] * t, z = left[2] * (1-t) + right[2] * t;
      const crest = 26 + (alpineNoise(x * .028, z * .028, 39) - .5) * 3;
      const ramp = d <= crest ? Math.sin(d / crest * Math.PI / 2)
        : Math.cos((d - crest) / (64 - crest) * Math.PI / 2);
      const flutes = .86 + alpineNoise(x * .11, z * .075, 71) * .09 +
        alpineNoise(x * .25, z * .14, 17) * .05;
      const rise = Math.pow(Math.max(0, ramp), 1.12) * flutes;
      vertices.push([x, -6 + (crestHeight + 6) * rise, z]);
    }
  }
  const triangles = [], rows = depths.length;
  for (let i=0; i<along.length-1; i++) for (let j=0; j<rows-1; j++) {
    const a = i * rows + j, b = (i+1) * rows + j, c = b + 1, d = a + 1;
    triangles.push([a, b, c], [a, c, d]);
  }
  emitAlpineSurface(art, vertices, triangles, {
    floor: -6, ceiling: Math.max(...columns.map(c => c[1])), snowline: .15, seed: 359, far
  });
}

export function buildPolarCrown(art, world, mission) {
  const train = mission.sites.find(site => site.platform?.type === 'train');
  const layout = getMapLayout(world.mapKind, mission.base);
  crownCrossing(art, train.platform.path, layout.rail);
  buildGlacierApproach(art, layout.rail, train.platform, WORLD);

  icefall(art,-40,1,[[-49,3.2,2.2],[-43,7,5.8],[-38,5.6,4.7],[-32,3,2.3],[-27,4.7,2.4],
    [-19,9.4,6.9],[-11,6.5,8.2],[-6,8.4,5.9],[4,5,6.4],[12,9,7.7],[23,7.3,4.2],[35,3.4,3.6]]);
  icefall(art,38,-1,[[-49,2.7,4.2],[-40,5,6.4],[-32,3.5,2.7],[-27,5,2.8],[-20,7.7,6.4],
    [-12,9.1,7.9],[-5,5.6,4.9],[7,8.2,7.1],[16,7,5.6],[22,4.4,3.1],[35,3.5,2.8]]);

  // Calved tongues on the bed of the lagoon, set below the storm rings.
  for (const [x,z,w,l,yaw,h] of [
    [-25,-15,3.3,6.1,-.32,-.85],[-28,-2,2.8,5.7,.21,-.48],[-26,10,3.7,4.6,.34,.3],
    [-16,-42,8,4.8,-.35,1.6],[-5,-45,5.3,5.5,.45,2.1],[7,-42,6,4.4,-.4,1.2],
    [27,-18,3.6,5.3,-.64,.8],[25,1.8,3,5.9,-.31,1.5],[30,14,4.2,4.3,-.76,.3],
    [-10,26,5.6,2.7,.1,-.79],[2,28,4.7,3.5,-.2,-.42]
  ]) splitFloe(art,x,z,w,l,yaw,h);

  const north = (s,y,d) => [s,y,-95-d];
  mountainWall(art,[[-230,28,6],[-183,47,5],[-156,31,1],[-132,54,4],[-110,41,2],[-92,62,5],
    [-78,43,9],[-58,35,4],[-42,48,2],[-31,46,6],[-12,72,0],[-2,55,9],[9,59,3],[28,37,6],
    [47,44,3],[67,68,1],[75,51,8],[93,42,3],[113,59,2],[138,36,6],[172,49,3],[216,29,6]], north);
  mountainWall(art,[[-208,58,0],[-151,91,8],[-115,68,4],[-87,102,12],[-45,59,6],[-11,72,9],
    [18,94,5],[44,76,10],[72,107,8],[107,71,2],[138,88,6],[196,55,3]], (s,y,d)=>[s,y,-158-d], true);
  for (const side of [-1,1]) {
    mountainWall(art,[[-120,41,4],[-92,33,1],[-70,47,5],[-52,55,3],[-38,39,1],[-22,51,7],
      [-8,40,3],[14,33,4],[35,50,6],[65,30,2],[95,22,4]], (s,y,d)=>[side*(112+d),y,side===1?s:s+11]);
  }
}
