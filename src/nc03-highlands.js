import { rng } from './config.js';
import { getMapLayout } from './map-layouts.js';
import { buildFrostlineRail } from './nc14-frostline.js';
import { buildWildfireCanyon } from './wildfire-canyon.js';
import { buildPolarCrown, alpineNoise, emitAlpineSurface } from './nc14-polar.js';

// Coordinates are local to a horizontal footprint. Winding faces the flight camera.
const plateOutline = [
  [-0.96, -0.18], [-0.67, 0.66], [0.08, 0.98], [0.89, 0.43],
  [0.93, -0.24], [0.37, -0.90], [-0.32, -0.81]
];
const polar = (x, y, z, radius, angle) => [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];

function plate(art, x, z, width, depth, yaw, shelf, tier = 'all') {
  const cos = Math.cos(yaw), sin = Math.sin(yaw);
  const point = (u, y, v) => [x + u * width * cos - v * depth * sin, y, z + u * width * sin + v * depth * cos];
  const high = shelf ? 0.36 : -0.2;
  const edge = plateOutline.map(([u, v]) => point(u, high, v));
  const crown = point(-0.26, high + (shelf ? 0.22 : 0.08), 0.14);
  const shades = shelf ? ['#b8d5de', '#b2d0da', '#c2dce1'] : ['#7cb0be', '#84b6c3', '#75abbb'];
  for (let i = 0; i < edge.length; i++) {
    const a = edge[i], b = edge[(i + 1) % edge.length];
    art.tri(shades[i % 3], crown, a, b, 'wet', tier);
    art.quad(i % 2 ? '#3b7388' : '#437a8e', a, [a[0], -0.88, a[2]], [b[0], -0.88, b[2]], b, 'solid', tier);
  }
  // Sastrugi taper at both ends; the darker face gives the raised drift depth.
  const lee = point(-0.01, high + 0.26, -0.1);
  const windward = point(0.10, high + 0.24, 0.05);
  art.tri('#e0e8e8', point(-0.80, high + 0.06, 0.33), lee, point(0.69, high + 0.04, -0.46), 'solid', tier);
  art.tri('#93b6c4', windward, point(0.69, high + 0.04, -0.46), lee, 'solid', 'high');
}

function alpineRidge(art, x, z, width, height, depth, seed) {
  const random = rng(seed);
  const center = [x - width * .12, z - depth * .14];
  const toe = [];
  for (let i = 0; i < 7; i++) {
    const angle = -i * Math.PI * 2 / 7, radius = 0.82 + random() * 0.18;
    toe.push([x + Math.cos(angle) * width * radius, z + Math.sin(angle) * depth * radius]);
    random(); // Keep the original seven-sided footprint's seeded coordinates.
  }

  // Subdivide inside that exact polygon. Two wandering crests and subsidiary
  // shoulders replace the single cone summit; the old toe and maximum height
  // remain fixed. Shared normals remove the paper-fold appearance at distance.
  const segments = 56, rings = 14, phase = alpineNoise(seed * .1, 0, 13) * Math.PI * 2;
  const relief = (px, pz, radius) => {
    const u = (px - x) / width, v = (pz - z) / depth;
    const crest = -.14 + Math.sin(u * 4.7 + phase) * .12;
    const crown = .65 + Math.sin(u * 6.4 + phase) * .19 + Math.sin(u * 13.1 - phase) * .08;
    const main = crown * Math.exp(-Math.pow((v - crest) / .32, 2));
    const second = (.49 + alpineNoise(u * 4, 2, seed) * .20) *
      Math.exp(-Math.pow((v + .42 - Math.sin(u * 5.2 + phase) * .08) / .24, 2));
    const erosion = alpineNoise(px * .13, pz * .13, seed) * .055;
    return Math.max(0, Math.pow(Math.max(0, 1 - radius * radius), .78) *
      (.12 + Math.max(main, second) + erosion));
  };
  const vertices = [[center[0], relief(...center, 0), center[1]]];
  for (let ring = 1; ring <= rings; ring++) {
    const radius = ring / rings;
    for (let i = 0; i < segments; i++) {
      const edge = Math.floor(i / 8), t = i % 8 / 8;
      const a = toe[edge], b = toe[(edge + 1) % toe.length];
      const px = center[0] + (a[0] * (1 - t) + b[0] * t - center[0]) * radius;
      const pz = center[1] + (a[1] * (1 - t) + b[1] * t - center[1]) * radius;
      vertices.push([px, relief(px, pz, radius), pz]);
    }
  }
  const top = Math.max(...vertices.map(p => p[1]));
  for (const p of vertices) p[1] = -4 + p[1] / top * (height + 4);
  const triangles = [];
  const index = (ring, i) => 1 + (ring - 1) * segments + i % segments;
  for (let i = 0; i < segments; i++) triangles.push([0, index(1, i), index(1, i + 1)]);
  for (let ring = 1; ring < rings; ring++) for (let i = 0; i < segments; i++) {
    const a = index(ring, i), b = index(ring, i + 1), c = index(ring + 1, i + 1), d = index(ring + 1, i);
    triangles.push([a, b, c], [a, c, d]);
  }
  emitAlpineSurface(art, vertices, triangles, { floor: -4, ceiling: height, snowline: .31, seed });
}

function stationGallery(art, railX, z) {
  for (const side of [-1, 1]) {
    const x = railX + side * 4.2;
    // The glass sits between the existing canopy and station deck, off the track.
    art.box('#2f4b5c', x, 10.50, z + 5.8, 3.08, 2.3, 0.12);
    art.box('#ebaf6e', x, 10.73, z + 5.89, 2.70, 1.38, 0.10, 'glow');
    art.box('#3a5261', x, 10.73, z + 5.96, 0.13, 1.43, 0.06);
    art.box('#536d7b', x + side * 1.39, 10.70, z, 0.13, 1.72, 11.45);
    for (let i = -2; i <= 2; i++) {
      art.box(i % 2 ? '#dbaa76' : '#f0c494', x + side * 1.47, 10.82, z + i * 2.12, 0.09, 1.18, 1.8, 'glow');
    }
    art.box('#dfe6e4', x, 12.24, z, 3.12, 0.07, 12.91);
    art.box('#769da9', x + side * 1.52, 12.22, z - 0.9, 0.14, 0.12, 10.4, 'wet', 'high');
  }
}

function lightResearchFrontage(art, mission) {
  for (const site of mission.sites) {
    if (site.platform) continue;
    // Ornament the noninteractive fascia below the landing surface. The circular rescue pad stays clear.
    const z = site.z + 6.55;
    art.box('#375461', site.x, site.y - 1.45, z, 11.4, 1.85, 0.16);
    for (let i = -2; i <= 2; i++) {
      art.box(i % 2 ? '#e2ac78' : '#f2c691', site.x + i * 2.12, site.y - 1.42, z + 0.10, 1.82, 1.14, 0.07, 'glow');
    }
    art.box('#e0e9e7', site.x, site.y - 0.15, z + 0.04, 12.8, 0.25, 0.35);
  }
}

function frostline(art, world, mission) {
  for (const [x, z, w, h, d] of [
    [-169, -144, 48, 41, 34], [-109, -150, 65, 58, 41], [-44, -154, 59, 45, 44],
    [10, -162, 55, 70, 55], [76, -152, 61, 52, 41], [143, -148, 60, 62, 43]
  ]) alpineRidge(art, x, z, w, h, d, mission.seed + x);

  // A fractured, undercut ice shelf follows the east edge of the western terrace.
  // Its shelf faces and detached plates sit at water level, well below the bridge.
  const coast = [[-39, 3], [-31, 6], [-23, 4], [-14, 9], [-7, 6], [2, 12],
    [11, 10], [19, 3], [27, 5], [34, 10], [42, 12], [53, 5], [62, 8], [75, 3]];
  for (let i = 0; i < coast.length - 1; i++) {
    const [z0, jut0] = coast[i], [z1, jut1] = coast[i + 1];
    const toe0 = [-32 + jut0, -0.96, z0], toe1 = [-32 + jut1, -0.96, z1];
    const lip0 = [toe0[0] - 0.68, 0.28, z0], lip1 = [toe1[0] - 0.68, 0.28, z1];
    art.quad(i % 3 ? '#4d97ac' : '#609cae', toe0, toe1, lip1, lip0, 'wet');
    art.quad(i % 2 ? '#adcdd1' : '#bdd6da', [-32.12, 0.54, z0], lip0, lip1, [-32.12, 0.54, z1]);
    art.tri('#dae6e6', [-32.06, 0.65, z0 + 0.6], [-32.06, 0.65, z1], [lip1[0] - 0.55, 0.36, z1 - 1.5]);
  }
  for (const [x, z, w, d, yaw, shelf] of [
    [-14, -31, 6, 3, -0.6, true], [11, -22, 9, 4.8, -0.36, false], [22, -31, 4, 3, 0.4, true],
    [-11, -6, 4.4, 3.1, 0.5, true], [-2, -14, 4, 2.7, -0.4, false], [45, -18, 9, 5, -0.75, false],
    [30, 2, 8, 4, 0.48, true], [-10, 15, 6.7, 3.4, -0.51, true], [15, 16, 4, 3, -0.45, false],
    [-15, 39, 8.5, 4.6, -0.43, true], [-3, 37, 3.6, 2.4, -0.74, false], [16, 38, 5.3, 2, -0.76, true],
    [-8, 56, 8, 4, -0.8, false], [14, 65, 7, 4.7, 0.32, true]
  ]) plate(art, x, z, w, d, yaw, shelf);
  const { rail } = getMapLayout(mission.mapKind, world.base);
  for (const z of rail.stations) stationGallery(art, rail.x, z);
  buildFrostlineRail(art, world, mission, rail);
  lightResearchFrontage(art, mission);
}

function burnSeam(art, path, width, tier = 'all') {
  const edge = path.map(([x, z], i) => {
    const [px, pz] = path[Math.max(0, i - 1)], [nx, nz] = path[Math.min(path.length - 1, i + 1)];
    const length = Math.hypot(nx - px, nz - pz);
    const span = width * (i === 0 || i === path.length - 1 ? 0.10 : 0.80 + (i % 3) * 0.12);
    return (t, y) => [x - (nz - pz) / length * span * t, y, z + (nx - px) / length * span * t];
  });
  for (let i = 0; i < edge.length - 1; i++) {
    const a = edge[i], b = edge[i + 1];
    art.quad(i % 2 ? '#382d31' : '#493338', a(-1.75, -4.025), b(-1.75, -4.025), b(1.75, -4.025), a(1.75, -4.025), 'solid', tier);
    art.quad('#90442f', a(-0.51, -3.94), b(-0.51, -3.94), b(0.67, -3.94), a(0.67, -3.94), 'solid', tier);
    art.quad(i % 3 ? '#d87c43' : '#aa5837', a(-0.13, -3.86), b(-0.13, -3.86), b(0.18, -3.86), a(0.18, -3.86), 'glow', tier);
    art.tri('#332c30', a(0.84, -3.81), b(0.66, -3.81), b(-0.05, -3.81), 'solid', 'high');
  }
}

function smokeColumn(art, x, z, height, width, tier) {
  // Translucent, wind-sheared layers taper out against the existing fog; no billboard faces the player.
  const levels = [0, 0.22, 0.50, 0.76, 1].map((t, i) => {
    const radius = width * [0.2, 0.55, 1, 0.83, 0.27][i];
    const cx = x + t * t * height * 0.59, cz = z - t * height * 0.17;
    return Array.from({length: 5}, (_, side) => polar(cx, -3.7 + t * height, cz, radius, (side * 0.4 + i * 0.095) * Math.PI));
  });
  for (let level = 0; level < levels.length - 1; level++) {
    const near = levels[level], far = levels[level + 1];
    for (let side = 0; side < 5; side++) {
      const next = (side + 1) % 5;
      art.quad(['#654c49', '#594851', '#766475', '#998591'][level], near[side], near[next], far[next], far[side], 'mist', tier);
    }
  }
}

function firebreak(art, hazard) {
  const {x, z} = hazard.center;
  // Scorching on the ground frames the original raised warning ring. Its timing,
  // drift, flames and exact collision boundary stay with createMapHazard.
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, b = (i + 1) * Math.PI / 6;
    const inner = hazard.r * 0.58, outer = hazard.r * (i % 2 ? 0.94 : 0.87);
    art.quad(i % 2 ? '#4f4440' : '#564740', polar(x, 1.075, z, inner, a), polar(x, 1.075, z, outer, a),
      polar(x, 1.075, z, hazard.r * (i % 2 ? 0.87 : 0.94), b), polar(x, 1.075, z, inner, b));
  }
  // A stencilled hot-surface pictogram on the approach side remains readable at Low.
  const signX = x, signZ = z + hazard.r + 2.5;
  const p = (u, v, y) => [signX + u, y, signZ + v];
  art.tri('#c6a772', p(-3.05, 2.3, 1.08), p(3.05, 2.3, 1.08), p(0, -2.9, 1.08));
  art.tri('#473c36', p(-2.44, 1.95, 1.11), p(2.44, 1.95, 1.11), p(0, -2.19, 1.11));
  for (const u of [-0.70, 0, 0.70]) {
    art.quad('#e1c393', p(u - 0.21, 1.10, 1.14), p(u + 0.08, 1.10, 1.14), p(u + 0.25, 0.26, 1.14), p(u - 0.02, 0.26, 1.14));
    art.tri('#e1c393', p(u - 0.02, 0.26, 1.14), p(u + 0.25, 0.26, 1.14), p(u - 0.16, -0.57, 1.14));
  }
}

function burnedTreeline(art, seed) {
  const random = rng(seed);
  for (let i = 0; i < 44; i++) {
    const x = -116 + i * 5.5 + random() * 2.8, z = -99 - random() * 11;
    const height = 5.6 + random() * 7, lean = random() * 1.9 - 0.9, foot = [x, -3.9, z];
    const tier = i % 2 ? 'high' : 'all';
    art.beam('#363337', foot, [x + lean, height, z + 0.4], 0.42, 'solid', tier);
    for (const side of [-1, 1]) {
      const y = height * (0.28 + random() * 0.23), endX = x + side * (1.2 + random() * 1.9);
      art.beam('#3f3739', [x + lean * 0.54, y, z], [endX, y + 1.8, z + 0.5], 0.25, 'solid', tier);
      art.beam('#4f4140', [endX, y + 1.8, z + 0.5], [endX + side * 0.52, y + 3.2, z + 0.32], 0.16, 'solid', tier);
    }
  }
}

function charredGroves(art, mission) {
  const random=rng(mission.seed+910), layout=getMapLayout('wildfire',mission.base);
  // Burned copses follow the bare shoulder of each terrace. Open the approach
  // around the survivor beacons, home, buildings and both sides of every road.
  for (const [cx,cz] of [[-56,-27],[-73,-37],[-67,8],[-52,26],[-59,54],[-89,-62],[18,-46],[58,7],[22,24],[38,37]]) {
    for (let i=0;i<12;i++){
      const x=cx+(random()-.5)*14,z=cz+(random()-.5)*10;
      if (mission.sites.some(site=>Math.hypot(x-site.x,z-site.z)<11) || Math.hypot(x-mission.base.x,z-mission.base.z)<19)continue;
      const overlaps = (xx,zz,w,d,margin) => Math.abs(x-xx)<w/2+margin && Math.abs(z-zz)<d/2+margin;
      if(!layout.land.some(r=>overlaps(r.x,r.z,r.w,r.d,-1.8)) ||
        layout.blocks.some(b=>overlaps(b.x,b.z,b.w,b.d,2)) ||
        layout.roads.some(r=>overlaps(r.x,r.z,r.axis==='x'?r.length:r.width,r.axis==='x'?r.width:r.length,1.5)))continue;
      const y=1.08,height=2+random()*3.6,lean=.22+random()*.54;
      const tier=i%3?'high':'all', tone=i%3?'#383334':'#635248';
      const foot=[x,y,z],elbow=[x+lean*.4,y+height*.52,z-.15],tip=[x+lean,y+height,z-.24];
      art.beam(tone,foot,elbow,.30,'solid',tier);
      art.beam('#494043',elbow,tip,.20,'solid',tier);
      for(const side of [-1,1]){
        const end=[x+side*(.75+random()*.8),y+height*.73,z+.36];
        art.beam(tone,elbow,end,.14,'solid',tier);
        art.beam('#584a47',end,[end[0]+side*.28,end[1]+.65,end[2]-.12],.1,'solid','high');
      }
      // Burnt brush, fallen branches and pale ash are visible below the snags.
      const spread=1.45+random()*1.1;
      art.tri('#52483e',[x-spread,y,z-.5],[x+spread*.8,y,z+.8],[x+.7,y,z-1.2],'solid',tier);
      if(i%3===0){
        art.beam('#453b35',[x-.8,y+.14,z+.65],[x+2.5,y+.18,z+1.35],.27,'solid',tier);
        art.beam('#ab9580',[x-.3,y+.3,z+.80],[x+1.8,y+.32,z+1.21],.055,'solid','high');
      }
    }
  }
}

// Gravel shoulders, hose turnouts and check logs follow the actual east road.
// Only the shoulder flares: the truck's wheel tracks run straight through.
function convoyFireRoad(art, mission) {
  const truck = mission.sites.find(site=>site.platform?.type==='convoy');
  const road = getMapLayout(mission.mapKind,mission.base).roads.find(r=>r.axis==='z' && r.x===truck.x);
  const {x, y, width} = road, edge = width / 2;
  const [south,north] = truck.platform.path.map(p=>p.z);
  const breaks = [north-6,north+1,-42,-34,-23,-12,-3,7,15,22,29,41,south,south+8];
  for (const sign of [-1,1]) {
    // The prepared hardstand is on the east. Ragged patches of ash break the
    // opposite verge, leaving the existing cross street at z=-48 exposed.
    function edgeAt(z,i) {
      const flare=sign===1 ? Math.max(0,1-Math.abs(z-18)/16)*6.6 : 0;
      return [x+sign*(edge+1.05+flare+(i%3)*.53),1.08,z];
    }
    for(let i=1;i<breaks.length;i++) {
      const a=breaks[i-1], b=breaks[i];
      if(a< -45 && b> -51) continue;
      const inner=z=>[x+sign*(edge+.69),1.11,z];
      const outerA=edgeAt(a,i-1),outerB=edgeAt(b,i);
      art.quad(i%3?'#a1805d':'#b18d64',inner(a),inner(b),outerB,outerA);
      art.tri('#6d604f',outerA,outerB,[outerA[0]+sign*(.95+i%2),1.075,a+.43*(b-a)]);
      // Worn tyre bands flank the existing lane paint and continue below the truck.
      const rut=x+sign*1.19;
      art.quad('#68594b',[rut-.19,y+.029,a],[rut+.18,y+.029,a],
        [rut+.25,y+.029,b],[rut-.24,y+.029,b]);
    }
    for (const z of [-38,-18,1,32,48]) {
      const sx=x+sign*(edge+1.0);
      art.box('#443c34',sx,1.40,z,.36,.69,.52);
      art.box('#e6d5ab',sx,1.70,z,.39,.20,.55);
    }
  }

  // Two charged hose beds sit in the turnout. The pale canvas folds and tarred
  // ends read across the truck; the equipment stays below axle height.
  for(const [dx,z,length] of [[7.1,15.1,6.0],[8.7,20,4.3]]) {
    art.box('#403a36',x+dx,1.20,z,1.33,.3,length);
    art.box('#bc9a66',x+dx,1.42,z,1.09,.31,length-.32);
    for(let dz=-length/2+.65;dz<length/2;dz+=.82)
      art.box('#665343',x+dx,1.59,z+dz,1.11,.07,.13,'solid','high');
  }
  for (const [z,len] of [[-26,8.1],[-12,5.2],[7,6.2],[39,7.3]]) {
    const outer=x-edge-2.05;
    art.beam('#3e3533',[outer,1.32,z],[outer-.70,1.45,z+len],.59);
    art.beam('#87705a',[outer-.02,1.56,z+.25],[outer-.71,1.69,z+len-.21],.14);
  }
}

function wildfire(art, mission) {
  convoyFireRoad(art,mission);
  buildWildfireCanyon(art);
  // The burn scar runs below the cinder terraces, under the bridge deck.
  // The warmer material is confined to fissures and never occupies the flight corridor.
  burnSeam(art, [[-23, -38], [-25, -29], [-17, -23], [-23, -15], [-18, -8], [-22, 2], [-16, 10], [-24, 20], [-15, 27], [-12, 46]], 5.4);
  burnSeam(art, [[-18, -8], [-11, -11], [-8, -18], [-2, -23], [1, -34]], 2.5);
  burnSeam(art, [[-24, 20], [-32, 23], [-31, 30], [-39, 34]], 2.1, 'high');
  burnSeam(art, [[-121, -99], [-86, -101], [-62, -95], [-37, -103], [-17, -98], [14, -102], [46, -99], [59, -104], [108, -97]], 2.7);
  for (const descriptor of mission.mapHazards) {
    if (descriptor.kind === 'fire') firebreak(art, descriptor);
  }
  burnedTreeline(art, mission.seed + 61);
  charredGroves(art,mission);
  for (const [x, z, h, w, tier] of [
    [-80, -101, 28, 4.3, 'all'], [-36, -104, 38, 6.4, 'all'], [47, -102, 39, 5.7, 'all'],
    [-64, -99, 19, 3.1, 'high'], [-29, -103, 22, 4.2, 'high'], [54, -102, 22, 3.8, 'high'],
    [-23, -15, 6.6, 1.3, 'high'], [-17, 10, 5.7, 1.1, 'high']
  ]) smokeColumn(art, x, z, h, w, tier);
}

export function buildHighlandsArt(art, world, mission) {
  if (world.mapKind === 'snow') frostline(art, world, mission);
  if (world.mapKind === 'glacier') buildPolarCrown(art, world, mission);
  if (world.mapKind === 'wildfire') wildfire(art, mission);
}
