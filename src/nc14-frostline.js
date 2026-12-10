import { Color } from 'three';
import { getMapLayout } from './map-layouts.js';
import { alpineNoise } from './nc14-polar.js';

// Frostline is a working railway through a mica-schist cut. All geometry is
// static and goes into the environment's existing vertex-colour batches.
function railBed(art, x, from, to, y) {
  // Leave the existing steel heads and white ties exposed above the ballast.
  const shoulder = 2.22, crown = 1.72;
  art.quad('#655e61', [x-crown,y+.018,from], [x-crown,y+.018,to],
    [x+crown,y+.018,to], [x+crown,y+.018,from]);
  for (const side of [-1, 1]) {
    const a = x + side * crown, b = x + side * shoulder;
    art.quad('#454851', [a,y+.018,from], [b,y-.18,from], [b,y-.18,to], [a,y+.018,to]);
    // The original ties are four metres apart. Recess the dark sleepers
    // below the rail head and use the same continuous gauge through stations.
    for (let z = from + 4; z < to - .5; z += 4) {
      art.quad('#3e4147', [x,y+.036,z-.15], [x,y+.036,z+.15],
        [a,y+.036,z+.15], [a,y+.036,z-.15]);
    }
  }
}

function plateGirder(art, x, crossing, deck) {
  // Two underslung girders span the road. There is no crossbar above the
  // moving passenger and no new support in either the road or the train lane.
  const start = crossing - 10.5, end = crossing + 10.5;
  for (const side of [-1, 1]) {
    const sx = x + side * 2.2;
    art.box('#425462', sx, deck - 1.06, crossing, .32, 1.55, end - start);
    art.box('#8c564a', sx, deck - 1.92, crossing, .55, .18, end - start + .3);
    art.box('#c9875e', sx, deck - .34, crossing, .54, .13, end - start + .3);
    const face = sx + side * .20;
    for (let z = start; z < end - .5; z += 3.5) {
      art.beam('#81959a', [face,deck-1.77,z], [face,deck-.43,z+3.46], .16);
      art.box('#344d5c', face, deck-1.08, z+.08, .15, 1.58, .20);
    }
    for (const z of [start, end]) {
      art.box('#bc8f65', sx, deck - .93, z, .51, .81, 1.4);
      art.box('#3f4a50', sx + side * .27, deck - .93, z, .035, .76, .32);
    }
  }
}

// Field instruments on the two edges of the existing road bridge. Their
// feet and tops stay in the bridge collider and the track stays open above.
function samplingBay(art, x, crossing, roadY) {
  const near = crossing + 2.4, far = crossing - 2.5;
  const base = roadY + .18;
  // A red enclosed logging booth and a pale survey boom face one another.
  // The narrowed waist leaves daylight under the boom at pickup height.
  const booth = x + 13;
  art.box('#343e48',booth,base+.20,near,7.6,.40,1.55);
  art.box('#ab3b31',booth,base+1.36,near,6.8,1.95,1.38);
  art.box('#f4e8d0',booth,base+2.42,near,7.4,.22,1.62);
  for(const z of [near-.70,near+.70]){
    art.box('#37474d',booth-.35,base+1.59,z,4.95,.93,.09);
    for(const dx of [-1.91,-.33,1.25])
      art.box('#efbc7d',booth+dx,base+1.60,z+Math.sign(z-near)*.06,1.36,.67,.07,'glow');
  }
  for(const dx of [9,17.2]) {
    art.box('#354453',x+dx,base+.24,far,2.4,.48,1.37);
    art.beam('#a34d39',[x+dx-.85,base+.48,far],[x+dx,base+3.56,far],.34);
    art.beam('#dba763',[x+dx+.85,base+.48,far],[x+dx,base+3.56,far],.36);
  }
  art.box('#435562',x+13,base+3.61,far,10.8,.36,.47);
  art.box('#e6bb70',x+15.3,base+3.50,far,1.5,.75,.82);
  art.beam('#48515a',[x+15.3,base+3.12,far],[x+15.3,base+.89,far],.12);
  art.box('#72969d',x+15.3,base+.69,far,.88,.4,.8);
}

function instrumentDome(art, x, z) {
  const base = 7.05, radius = 3.25;
  art.box('#355568', x, base-.50, z, 6.45, .96, 6.4);
  const rings = [[0,1],[1.5,.86],[2.52,.53]].map(([h,r], row) =>
    Array.from({length:10}, (_, i) => {
      const angle = -(i + (row % 2) * .5) * Math.PI / 5;
      return [x + Math.cos(angle)*radius*r, base+h, z + Math.sin(angle)*radius*r];
    }));
  const enamel = ['#d1e1df','#eceddf','#b7cbd2','#f6f2de','#d6e2e1'];
  for (let i = 0; i < 10; i++) {
    const j = (i+1) % 10;
    for (let band = 0; band < 2; band++) {
      const lower = rings[band], upper = rings[band+1];
      // Stagger the triangular panels, as on a weather radome.
      const k = band === 0 ? i : j;
      art.tri(enamel[(i+band)%5], lower[i], lower[j], upper[k]);
      art.tri(enamel[(i+3+band)%5], lower[band === 0 ? j : i], upper[j], upper[i]);
      art.beam('#79939a', lower[i], upper[k], .036, 'solid', 'high');
    }
    art.tri(enamel[i%5], rings[2][i], rings[2][j], [x,base+3.07,z]);
  }
}

function fieldLaboratory(art, railX, z) {
  const x = railX + 16;
  // The lab is anchored between the quay and the east station gallery.
  // Its roof, instruments and gantry stay beneath the flight deck.
  art.box('#425767', x, 3.65, z, 18, .72, 12.5);
  for (const dx of [-7.7, .8, 7.7]) for (const dz of [-4.9, 4.9]) {
    art.box('#42505b', x+dx, 1.24, z+dz, .75, 4.1, .75);
    art.box('#8a979c', x+dx, -.13, z+dz, 1.32, .86, 1.32);
  }
  for (const dz of [-4.9,4.9]) {
    art.beam('#607581',[x-7.7,-.25,z+dz],[x+.8,3.39,z+dz],.37);
    art.beam('#607581',[x+.8,3.39,z+dz],[x+7.7,-.25,z+dz],.37);
  }
  // Occupied longhouse, two offset gables, a glass observation band and a
  // snow-free solar array. Rust red and warm light distinguish it from the ice.
  const labX = x - 3.1;
  art.box('#ad5545', labX, 6.0, z, 10.3, 4.08, 8.75);
  art.box('#87483e', labX, 4.47, z, 10.42, .92, 8.90);
  const ridge = [labX-1.35, 9.66];
  for (const side of [-1,1]) {
    const end = labX+side*5.54;
    const roof = side < 0 ? '#e1e8e4' : '#bd6551';
    art.quad(roof, [ridge[0],ridge[1],z-4.76], [end,8.18,z-4.76],
      [end,8.18,z+4.76], [ridge[0],ridge[1],z+4.76]);
    art.box('#d9dad1', end, 8.13, z, .19, .27, 9.52);
  }
  for (const dz of [-4.38,4.38]) {
    art.tri('#a65549',[ridge[0],9.63,z+dz],[labX-5.15,8.01,z+dz],[labX+5.15,8.01,z+dz]);
  }
  for (let i=0;i<4;i++) {
    const front = labX-3.75+i*2.16;
    art.box('#513f3c',front,6.52,z+4.40,1.91,1.56,.10);
    art.box(i===3?'#a1c1c2':'#f1c294',front,6.54,z+4.48,1.52,1.17,.05,'glow');
    art.box('#b7c3bd',labX-5.18,6.48,z-3.28+i*2.11,.11,1.49,1.65);
    art.box('#81a7ad',labX-5.25,6.50,z-3.28+i*2.11,.06,1.13,1.31,'wet');
  }
  // The far half houses the instrument drum. A short glazed passage
  // physically joins it to the longhouse.
  art.box('#507582',x+3.08,5.10,z,2.50,2.20,2.83);
  art.box('#9f5146',x+5.65,5.27,z,6.15,2.52,6.15);
  instrumentDome(art,x+5.65,z);
  const roofY = u => 9.66 - (u + 1.35) * 1.48 / 6.89 + .047;
  for (const dz of [-1.55,1.55]) {
    for (const dx of [1.10,3.35]) {
      const u = dx-.96, v=dx+.96;
      art.quad('#304c60',[labX+u,roofY(u),z+dz-1.35],[labX+v,roofY(v),z+dz-1.35],
        [labX+v,roofY(v),z+dz+1.35],[labX+u,roofY(u),z+dz+1.35],'wet');
    }
  }
  // The enclosed stair descends out from the existing elevated gallery.
  const gallery = railX+5.9, low = labX-5.14;
  art.beam('#536d75',[gallery,9.11,z],[low,5.18,z],.48,'solid','all',2.65);
  for (let i=0; i<8; i++) {
    const t = i/7;
    art.box('#a4aaa4',gallery+(low-gallery)*t, 9.14-3.88*t,z, .42,.16,2.73);
  }
  for (const side of [-1,1]) {
    const sz = z+side*1.33;
    art.beam('#cfab7a',[gallery,10.07,sz],[low,6.16,sz],.12);
  }
  art.box('#536069',low-.07,5.95,z,.12,2.74,1.91);
}

// One continuous slope, with shelves and a snow cornice inferred from the same
// survey sections. Near faces stay steep to give the rail its excavated profile.
function cutting(art, x, side, sections) {
  const keys = ['toe', 'seam', 'ice', 'brow', 'rim', 'crest', 'apron'];
  const palette = ['#486375', '#617a88', '#6e96a3', '#84a5b2', '#b8cfd6', '#dce6e5', '#95abb8'].map(h => new Color(h).toArray());
  const rows = [];
  for (let i = 0; i < sections.length; i++) {
    const [z, offset, h, width] = sections[i];
    const at = (dx, y, dz = 0) => [x + side * (offset + dx), y, z + dz];
    rows.push([
      at(0, -1), at(.67, h * .31), at(.85, h * .43),
      at(1.47, h * .74), at(1.69, h * .83),
      at(3.8 + (i % 3) * .6, h), at(width, -1)
    ]);
  }
  const subRows = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    const subs = 3;
    for (let s = 0; s < subs; s++) {
      const t = s / subs;
      subRows.push(a.map((pa, k) => {
        const pb = b[k];
        const px = pa[0] + (pb[0] - pa[0]) * t;
        const py = pa[1] + (pb[1] - pa[1]) * t;
        const pz = pa[2] + (pb[2] - pa[2]) * t;
        const jitter = (k > 0 && k < 6) ? (alpineNoise(px * .14, pz * .14, 91 + k) - .5) * .32 : 0;
        return [px, Math.max(-1, py + jitter), pz];
      }));
    }
  }
  subRows.push(rows[rows.length - 1]);
  const rCount = subRows.length, cCount = keys.length;
  const normals = Array.from({ length: rCount }, () => Array.from({ length: cCount }, () => [0, 0, 0]));
  const addN = (ra, ca, rb, cb, rc, cc) => {
    const p0 = subRows[ra][ca], p1 = subRows[rb][cb], p2 = subRows[rc][cc];
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
    for (const [r, c] of [[ra, ca], [rb, cb], [rc, cc]]) {
      normals[r][c][0] += nx; normals[r][c][1] += ny; normals[r][c][2] += nz;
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
  const cols = subRows.map((row) => row.map((p, c) => {
    const g = .92 + alpineNoise(p[0] * .12, p[2] * .12, 137) * .15;
    return palette[c].map(ch => Math.min(1, ch * g));
  }));
  const emitSmooth = (col, a, b, c, style, tier, nrms, vCols) =>
    art.smoothTri ? art.smoothTri(col, a, b, c, style, tier, nrms, vCols) : art.tri(col, a, b, c, style, tier);
  for (let r = 0; r < rCount - 1; r++) for (let c = 0; c < cCount - 1; c++) {
    const style = c === 1 ? 'wet' : 'solid';
    emitSmooth('#9ab4c0', subRows[r][c], subRows[r + 1][c], subRows[r + 1][c + 1], style, 'all',
      [normals[r][c], normals[r + 1][c], normals[r + 1][c + 1]],
      [cols[r][c], cols[r + 1][c], cols[r + 1][c + 1]]);
    emitSmooth('#9ab4c0', subRows[r][c], subRows[r + 1][c + 1], subRows[r][c + 1], style, 'all',
      [normals[r][c], normals[r + 1][c + 1], normals[r][c + 1]],
      [cols[r][c], cols[r + 1][c + 1], cols[r][c + 1]]);
  }
}

function foothills(art, x) {
  // Smooth, wind-sculpted alpine foothills in front of the northern high peaks.
  // Shared vertex normals and altitude/slope snow colors remove paper-fold facets
  // while leaving the rear peaks' alpineTerrain mask count untouched.
  const heights = [19, 32, 25, 34, 21, 27, 19, 34, 24, 17, 28, 22, 42, 31, 25, 34, 28, 19, 29];
  const nCtrl = heights.length;
  const colsPerSpan = 4;
  const totalCols = (nCtrl - 1) * colsPerSpan + 1;
  const depths = [0, .12, .26, .42, .56, .70, .85, 1.0];
  const vertices = [];
  for (let ci = 0; ci < totalCols; ci++) {
    const seg = Math.min(nCtrl - 2, Math.floor(ci / colsPerSpan));
    const t = (ci - seg * colsPerSpan) / colsPerSpan;
    const h0 = heights[Math.max(0, seg - 1)];
    const h1 = heights[seg];
    const h2 = heights[seg + 1];
    const h3 = heights[Math.min(nCtrl - 1, seg + 2)];
    const crestH = Math.max(14, Math.min(44, .5 * (
      2 * h1 + (-h0 + h2) * t + (2 * h0 - 5 * h1 + 4 * h2 - h3) * t * t + (-h0 + 3 * h1 - 3 * h2 + h3) * t * t * t
    )));
    const u = x - 163 + (seg + t) * 17.4;
    const nearZ = -93.5 - Math.sin((seg + t) * .95) * 3.2 - alpineNoise(u * .03, 1.7, 211) * 3.8;
    const backZ = nearZ - 42;
    for (let di = 0; di < depths.length; di++) {
      const f = depths[di];
      const z = nearZ + (backZ - nearZ) * f;
      const lateralWarp = (alpineNoise(u * .045, z * .045, 223) - .5) * 4.5 * Math.sin(f * Math.PI);
      const px = u + lateralWarp;
      const crestPos = .52 + (alpineNoise(px * .032, z * .025, 229) - .5) * .12;
      const profile = f <= crestPos
        ? Math.sin((f / crestPos) * Math.PI * .5)
        : Math.cos(((f - crestPos) / (1 - crestPos)) * Math.PI * .5);
      const flute = .88 + alpineNoise(px * .09, z * .08, 239) * .14 + alpineNoise(px * .21, z * .17, 251) * .06;
      const y = -2 + (crestH + 2) * Math.pow(Math.max(0, profile), 1.15) * flute;
      vertices.push([px, y, z]);
    }
  }
  const triangles = [];
  const rows = depths.length;
  for (let c = 0; c < totalCols - 1; c++) {
    for (let r = 0; r < rows - 1; r++) {
      const a = c * rows + r, b = (c + 1) * rows + r, d = a + 1, e = b + 1;
      triangles.push([a, b, e], [a, e, d]);
    }
  }
  const fNormals = vertices.map(() => [0, 0, 0]);
  for (const face of triangles) {
    let [ia, ib, ic] = face;
    const a = vertices[ia], b = vertices[ib], c = vertices[ic];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    if (n[1] < 0) { face[1] = ic; face[2] = ib; n[0] = -n[0]; n[1] = -n[1]; n[2] = -n[2]; }
    for (const idx of face) { fNormals[idx][0] += n[0]; fNormals[idx][1] += n[1]; fNormals[idx][2] += n[2]; }
  }
  for (const n of fNormals) {
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    n[0] /= len; n[1] /= len; n[2] /= len;
  }
  const rock = new Color('#516472').toArray();
  const snow = new Color('#dae5e8').toArray();
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const fColors = vertices.map(([px, py, pz], i) => {
    const w = alpineNoise(px * .045, pz * .045, 211);
    const grain = alpineNoise(px * .19, pz * .19, 228);
    const alt = (py + 2) / 46;
    const retained = smoothstep(.38, .82, fNormals[i][1]);
    const amount = smoothstep(.09, .42, alt + (w - .5) * .14) * (.16 + .84 * retained);
    return rock.map((ch, k) => {
      const stone = ch * (.86 + w * .20 + grain * .06);
      const frost = snow[k] * (.94 + grain * .06);
      return stone * (1 - amount) + frost * amount;
    });
  });
  const emitFoothill = (col, a, b, c, nrms, vCols) =>
    art.smoothTri ? art.smoothTri(col, a, b, c, 'solid', 'all', nrms, vCols) : art.tri(col, a, b, c, 'solid', 'all');
  for (const face of triangles) {
    emitFoothill('#9eb4c0', ...face.map(i => vertices[i]), face.map(i => fNormals[i]), face.map(i => fColors[i]));
  }
}

export function buildFrostlineRail(art, world, mission, rail) {
  const train = mission.sites.find(site => site.platform?.type === 'train');
  const [start, end] = train.platform.path;
  const x = (start.x + end.x) / 2;
  const south = Math.max(start.z,end.z), north = Math.min(start.z,end.z);
  // Extend the passenger's route to both ends of the existing station deck.
  railBed(art,x,rail.z-rail.length/2,rail.z+rail.length/2,rail.y);
  const bridge = getMapLayout(mission.mapKind,mission.base).roads.find(road => road.bridge
    && road.axis==='x' && Math.abs(x-road.x)<=road.length/2);
  if (bridge) {
    plateGirder(art,x,bridge.z,rail.y);
    samplingBay(art,x,bridge.z,bridge.y);
  }
  fieldLaboratory(art,x,Math.max(...rail.stations));
  cutting(art,x,1,[
    [north-3,8.8,1.8,6.5], [north+5,8.3,7.4,6.9], [north+11,6.7,10.3,8.4],
    [north+18,6.3,8.2,18], [north+24,7.1,12.5,15], [north+31,6.8,9.8,14],
    [north+37,8.1,11.2,13], [north+44,8.4,6.7,17], [north+51,10,7.0,13],
    [north+59,11.7,4.1,11], [south-43,15.5,1.0,6]
  ]);
  cutting(art,x,-1,[
    [north+3,8.6,1.1,5],[north+9,7.7,5.9,8],[north+16,7.6,6.7,7],
    [north+22,8.1,4.3,6],[north+29,8.5,6.5,7],[north+35,9.1,3.6,8],[north+44,10.5,1.1,7]
  ]);
  foothills(art,x);
}
