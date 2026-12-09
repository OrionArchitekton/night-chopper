import * as THREE from 'three';
import { buildCalderaWorks } from './stormbreak-works.js';

// The last mission's geothermal station is built into the existing flight map.
// Exterior terraces stop clear of the playable convoy lane. All scenery inside
// the map stays below the cruiseline; the fixed rescue roofs remain unobstructed.
const TAU = Math.PI * 2;
const basalt = ['#51444c', '#655358', '#635057', '#413e48', '#725a56'];
const scoria = ['#88685b', '#775b50', '#9a7561', '#785a52'];

function computeGridNormals(grid, wrapRows = false) {
  const rows = grid.length;
  const cols = grid[0].length;
  const accum = Array.from({ length: rows }, () => Array.from({ length: cols }, () => [0, 0, 0]));
  const addTri = (ra, ca, rb, cb, rc, cc) => {
    const a = grid[ra][ca], b = grid[rb][cb], c = grid[rc][cc];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    for (const [rr, ccIdx] of [[ra, ca], [rb, cb], [rc, cc]]) {
      accum[rr][ccIdx][0] += nx;
      accum[rr][ccIdx][1] += ny;
      accum[rr][ccIdx][2] += nz;
    }
  };
  const limit = wrapRows ? rows : rows - 1;
  for (let i = 0; i < limit; i++) {
    const next = (i + 1) % rows;
    for (let k = 0; k < cols - 1; k++) {
      addTri(i, k, next, k, next, k + 1);
      addTri(i, k, next, k + 1, i, k + 1);
    }
  }
  return accum.map(row => row.map(v => {
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }));
}

function computeGridColors(grid, colHexes, wrapRows = false) {
  const rows = grid.length;
  const cols = grid[0].length;
  const baseLinear = colHexes.map(hex => {
    const c = new THREE.Color(hex);
    return [c.r, c.g, c.b];
  });
  return grid.map((row, i) => {
    const phase = wrapRows ? (i * TAU / rows) : (i * 0.42);
    return row.map((_, k) => {
      const base = baseLinear[Math.min(k, baseLinear.length - 1)];
      const n = 0.5 + 0.5 * Math.sin(phase * 3.0 + k * 0.85) * Math.cos(phase * 2.0 - k * 0.55);
      const gain = 0.88 + n * 0.24;
      return [
        Math.min(1, Math.max(0, base[0] * gain)),
        Math.min(1, Math.max(0, base[1] * gain)),
        Math.min(1, Math.max(0, base[2] * gain))
      ];
    });
  });
}

function crater(art) {
  const slices = 66;
  const section = [];
  for (let i = 0; i < slices; i++) {
    const a = i * TAU / slices;
    const corrugation = Math.sin(7 * a + .4) + .6 * Math.sin(11 * a - .7);
    const shoulder = 1.3 * Math.sin(3 * a + .35);
    const local = (r, h, skew = 0) => [(r + corrugation) * Math.sin(a + skew), h, -8 + (r + corrugation) * Math.cos(a + skew)];
    section.push([
      local(33.1 + shoulder, 1.11), local(29.4 + shoulder, 3.5 + corrugation * .4),
      local(27.8 + shoulder, 4.15 + corrugation * .3), local(25, 8.6 + corrugation * .4),
      local(23.4, 10.35 + corrugation * .55), local(20.4, 11.25 + corrugation + shoulder * .4),
      local(18.8, 8.7 + corrugation * .85), local(17.2, 5.5 + corrugation * .55),
      local(16.5, 5.15 + corrugation * .55), local(14.2, 1.31, .025)
    ]);
  }
  const normals = computeGridNormals(section, true);
  const craterColHex = ['#4c4149', '#6e5754', '#5b4b52', '#7e6157', '#8b6a5b', '#6d5755', '#584950', '#7c5d53', '#52444c', '#453b44'];
  const vColors = computeGridColors(section, craterColHex, true);
  const colors = [basalt, scoria, basalt, scoria, scoria, basalt, basalt, scoria, basalt];
  for (let i = 0; i < slices; i++) {
    const next = (i + 1) % slices;
    const a = section[i], b = section[next];
    const na = normals[i], nb = normals[next];
    const ca = vColors[i], cb = vColors[next];
    for (let layer = 0; layer < colors.length; layer++) {
      const p = colors[layer];
      art.tri(p[(i + layer) % p.length], a[layer], b[layer], b[layer + 1], 'solid', 'all', {
        normals: [na[layer], nb[layer], nb[layer + 1]],
        colors: [ca[layer], cb[layer], cb[layer + 1]]
      });
      art.tri(p[(i + 2 * layer + 1) % p.length], a[layer], b[layer + 1], a[layer + 1], 'solid', 'all', {
        normals: [na[layer], nb[layer + 1], na[layer + 1]],
        colors: [ca[layer], cb[layer + 1], ca[layer + 1]]
      });
    }
    // Small orange joints descend only on the inside face. The stock HUD owns
    // the hazard boundary, which is deliberately distinct from these seams.
    if (i % 11 === 2) {
      for (let k = 6; k < 9; k++) {
        const near = point => [point[0] * .993, point[1] + .08, -8 + (point[2] + 8) * .993];
        art.beam(k === 8 ? '#ffb36e' : '#d46b4d', near(a[k]), near(a[k + 1]), .23, 'glow', 'high');
      }
    }
  }
}

function escarpment(art, profile, at) {
  const sections = profile.map(([s, crest, depth], i) => {
    const tilt = Math.sin(i * 1.61) * 2.8;
    return [at(s, -3.35, depth), at(s + tilt, crest * .29, depth + 6),
      at(s + tilt, crest * .31, depth + 9), at(s - tilt, crest * .69, depth + 14),
      at(s - tilt, crest * .72, depth + 19), at(s + tilt, crest, depth + 25),
      at(s + tilt, crest * .88, depth + 39), at(s, -3.4, depth + 57)];
  });
  const normals = computeGridNormals(sections, false);
  const escColHex = ['#52464d', '#7b6055', '#5d4d53', '#846559', '#625055', '#886a5c', '#5a4a51', '#483e46'];
  const escColors = computeGridColors(sections, escColHex, false);
  for (let i = 0; i < sections.length - 1; i++) {
    const [s,h,d] = profile[i], [end,hh,dd] = profile[i + 1];
    // Smoothly shaded outward-facing basalt talus aprons replace flat origami facets
    // while keeping toes outside the flight deck.
    const width = end-s;
    const triNormalUp = (p0, p1, p2) => {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const l = Math.hypot(nx, ny, nz) || 1;
      return [nx / l, ny / l, nz / l];
    };
    const avgNorm = (...ns) => {
      let x = 0, y = 0, z = 0;
      for (const n of ns) { x += n[0]; y += n[1]; z += n[2]; }
      const l = Math.hypot(x, y, z) || 1;
      return [x / l, y / l, z / l];
    };
    const cBase = new THREE.Color('#51434a').toArray();
    const cMid = new THREE.Color('#6a5454').toArray();
    const cTop = new THREE.Color('#806359').toArray();
    for (let j = 0; j < 3; j++) {
      const f = (j + .38)/3, span = width*(.13 + .02*Math.sin(i+j));
      const center=s+width*f, height=h+(hh-h)*f, setback=d+(dd-d)*f;
      const toe=at(center,-3.26,setback-2.5);
      const saddle=at(center + span*.45,height*(.28+.10*Math.cos(i+j)),setback+3.4);
      const cap=at(center + span*.73,height*(.55+.07*Math.sin(i-j)),setback+12);
      const left=at(center-span*.82,-3.25,setback+.25), right=at(center+span*1.22,-3.25,setback+.7);
      const n0 = triNormalUp(left, toe, saddle);
      const n1 = triNormalUp(toe, right, saddle);
      const n2 = triNormalUp(saddle, left, cap);
      const n3 = triNormalUp(saddle, cap, right);
      const nL = avgNorm(n0, n2), nT = avgNorm(n0, n1), nR = avgNorm(n1, n3);
      const nS = avgNorm(n0, n1, n2, n3), nC = avgNorm(n2, n3);
      art.tri('#645557', left, toe, saddle, 'solid', 'all', { normals: [nL, nT, nS], colors: [cBase, cBase, cMid] });
      art.tri('#55484e', toe, right, saddle, 'solid', 'all', { normals: [nT, nR, nS], colors: [cBase, cBase, cMid] });
      art.tri('#735c56', saddle, left, cap, 'solid', 'all', { normals: [nS, nL, nC], colors: [cMid, cBase, cTop] });
      art.tri('#695457', saddle, cap, right, 'solid', 'all', { normals: [nS, nC, nR], colors: [cMid, cTop, cBase] });
    }
    const a = sections[i], b = sections[i + 1];
    const na = normals[i], nb = normals[i + 1];
    const ca = escColors[i], cb = escColors[i + 1];
    for (let n = 0; n < 7; n++) {
      const tones = n % 2 ? scoria : basalt;
      art.tri(tones[(i + n) % tones.length], a[n], b[n], b[n + 1], 'solid', 'all', {
        normals: [na[n], nb[n], nb[n + 1]],
        colors: [ca[n], cb[n], cb[n + 1]]
      });
      art.tri(tones[(i + n + 1) % tones.length], a[n], b[n + 1], a[n + 1], 'solid', 'all', {
        normals: [na[n], nb[n + 1], na[n + 1]],
        colors: [ca[n], cb[n + 1], ca[n + 1]]
      });
    }
  }
}

// A continuous cut for the pressure gallery. The lower shelves support the
// concrete footings and the upper terraces pull back behind the monitor roof.
// The original distant ridge remains above it on the western horizon.
function westCut(art) {
  const beds = [['#635858', '#5d5352', '#6c5d57'], ['#75675e', '#6c615b', '#807065'],
    ['#5e5857', '#665b58', '#6a5c59'], ['#847463', '#79695c', '#897a6b'],
    ['#6b5e58', '#655952', '#71635d'], ['#887967', '#77695f', '#91806d'],
    ['#615960', '#6a5d60', '#615657'], ['#7e7066', '#71655e', '#827268'],
    ['#72635f', '#786a60', '#6f6260'], ['#6e6062', '#786a68', '#706266'],
    ['#655960', '#6e6064', '#6d5b5d'], ['#5b525b', '#645760', '#60535b']];
  const profiles = [];
  for (let i = 0; i <= 50; i++) {
    const z = -108 + i * 4.6;
    const fold = 1.25 * Math.sin(z * .111) + .73 * Math.cos(z * .224);
    const shoulder = 2.3 * Math.sin(z * .052 + .3) + 1.5 * Math.cos(z * .147);
    const peak = 32 + 7 * Math.cos(z * .089) + 3.2 * Math.sin(z * .196) + shoulder;
    const lip = -110.5 - .73 * Math.sin(z * .085) - .42 * Math.cos(z * .29);
    const notch = .5 + .5 * Math.cos(z * .173 + .42 * Math.sin(z * .21));
    const ledge = 1.0 + .6 * Math.sin(z * .106) + .25 * Math.sin(z * .3);
    const at = (d, y, k = 0) => [lip - d, y, z + k];
    // Wide treads between scarps make each bed catch a different angle of
    // light. The discontinuous outcrops and ledges replace the pointed fins.
    profiles.push([at(0, -3.55), at(.14, 1.6 + fold * .44),
      at(1.28, 2.02 + fold * .44, .18), at(1.66, 4.84 + fold * .63, .14),
      at(3.28, 5.24 + fold * .65, -.18), at(3.77 + notch * .69, 7.19 + .82 * ledge + fold * .52, -.12),
      at(4.90 + ledge * 1.39, 7.50 + .89 * ledge + fold * .50, .42), at(7.31, 11.34 + fold * .67 + shoulder * .21, .38),
      at(9.1 + 2.3 * ledge, 11.80 + fold * .76 + shoulder * .23, -.16),
      at(15.83, 17.44 + shoulder + fold * .65, -.31),
      at(20.46, 18.30 + shoulder + fold * .72, -.13),
      at(28.28 + shoulder, peak, shoulder * .33), at(47.22, 12.54 + shoulder)]);
  }
  const cutNorms = computeGridNormals(profiles, false);
  const cutHex = beds.map(b => b[1]).concat('#50464e');
  const cutCols = computeGridColors(profiles, cutHex, false);
  for (let i = 0; i < profiles.length - 1; i++) {
    const a = profiles[i], b = profiles[i + 1];
    const na = cutNorms[i], nb = cutNorms[i + 1];
    const ca = cutCols[i], cb = cutCols[i + 1];
    for (let row = 0; row + 1 < a.length; row++) {
      const palette = beds[row], variation = Math.sin(i * .55 + row * .73) + .58 * Math.cos(i * 1.91 - row * .24);
      const shade = variation < -.52 ? 0 : variation > .64 ? 2 : 1;
      art.tri(palette[shade], a[row], b[row], b[row + 1], 'solid', 'all', {
        normals: [na[row], nb[row], nb[row + 1]],
        colors: [ca[row], cb[row], cb[row + 1]]
      });
      art.tri(palette[shade], a[row], b[row + 1], a[row + 1], 'solid', 'all', {
        normals: [na[row], nb[row + 1], na[row + 1]],
        colors: [ca[row], cb[row + 1], ca[row + 1]]
      });
    }
    if (i % 4 === 1 || i % 7 === 2) {
      // Detached blocks at the base of the cut retain a flat bedding plane.
      // Inset their backs into the slope and bury the bottom edges in scree.
      const z = a[0][2] + 1.3, x = Math.min(-110.28, a[0][0] - .06);
      const width = 2.8 + 1.0 * Math.sin(i), h = 1.94 + 1.23 * Math.cos(i * 1.43);
      const u = [x, h, z - width], v = [x + .36, h - .29, z + width],
        w = [x - 2.61, h + .57, z + width * .86], k = [x - 2.48, h + .32, z - width * .78];
      art.quad('#776b60', u, v, w, k);
      art.quad('#665d59', u, [x + .75, -2.8, z - width * 1.15],
        [x + .52, -2.8, z + width * 1.1], v);
    }
    // Broken seams end at joints; keep the face darker than the crew marker.
    if (i % 4 !== 0) {
      const along = (section, f) => section[4].map((v, k) => v + f * (section[5][k] - v));
      const p = along(a, .37), q = along(b, .29);
      p[0] += .04; q[0] += .04;
      art.quad('#9b8672', p, q, [q[0], q[1] + .16, q[2]], [p[0], p[1] + .21, p[2]]);
    }
  }
}

function basaltFan(art, x, z, lean, count) {
  // Vertical polygonal joints distinguish the basalt cliffs from piled scree.
  for (let i = 0; i < count; i++) {
    const h = 1.2 + Math.sin(i * 2.19 + .5) * .7 + Math.sin(Math.PI * (i + 1)/(count + 1)) * 3.5;
    const cx = x + i * 1.52, cz = z + lean * i + Math.sin(i * 1.43) * .8, sides = 5;
    const corner = (j, bottom) => {
      const a = j * TAU / sides + .24, r = bottom ? 1.6 : 1.28;
      return [cx + Math.cos(a) * r, bottom ? -3.22 : h + .22 * Math.cos(a), cz + Math.sin(a) * r];
    };
    for (let j = 0; j < sides; j++) {
      const a = corner(j, false), b = corner(j + 1, false);
      art.quad(basalt[(j + i) % basalt.length], a, b, corner(j + 1, true), corner(j, true));
      art.tri(scoria[(j + i) % scoria.length], [cx, h + .25, cz], a, b);
    }
  }
}

function evacuationStation(art, site, watchRoom) {
  const {x, z, y} = site;
  const cream = '#dbc6ad', oxide = '#9e503b', slate = '#42484e', glass = '#536775';
  // Rescue sites are 13 m square. Dress the perimeter below the working roof.
  art.box(oxide, x, y * .51, z + 6.53, 12.95, y - 1.7, .35);
  art.box(slate, x - 6.53, y * .51, z, .35, y - 1.7, 12.9);
  art.box(cream, x, y - .55, z + 6.65, 13.6, .85, .57);
  art.box(cream, x - 6.65, y - .55, z, .57, .85, 13.6);
  // Continuous clerestory, vertical mullions and asymmetric covered entrance.
  art.box(glass, x, y - 2.26, z + 6.77, 12.4, 1.55, .13, 'wet');
  art.box('#ffce94', x - 2.86, y - 2.28, z + 6.86, 4.35, .54, .11, 'glow');
  for (const dx of [-5.8, -3.5, -1.2, 1.1, 3.4, 5.7])
    art.box(slate, x + dx, y - 2.28, z + 6.90, .23, 1.63, .18);
  art.box(slate, x + 3, 2.4, z + 6.87, 3.2, 2.7, .25);
  art.box(cream, x + 3, 3.94, z + 7.35, 4.5, .3, 2.12);
  for (const dx of [1.0,5.0]) art.box('#76625c', x + dx, 2.51, z + 8.28, .20, 2.76, .20);
  if (watchRoom) {
    // The entrance tower occupies the far corner away from the winch circle.
    art.box(slate, x + 4.88, y + .73, z - 4.8, 3.35, 1.48, 3.31);
    art.box(glass, x + 4.88, y + 1.87, z - 4.8, 3.56, 1.08, 3.55, 'wet');
    art.box(cream, x + 4.88, y + 2.54, z - 4.8, 3.96, .34, 3.89);
    art.box('#e6a779', x + 4.88, y + 1.71, z - 2.99, 2.33, .23, .11, 'glow');
  }
}

function commandPost(art) {
  // Prefabricated shelters step down toward the home runway and repeat at
  // the far-north truck checkpoint. Roof crosses are painted in ash-white.
  for (const [x,z,units] of [[-91,31,2], [-40,-90,3]]) {
    art.box('#584f51',x,1.18,z,units*6.4+1, .4,9.3);
    for (let j = 0; j < units; j++) {
      const cx = x + (j - (units - 1) / 2) * 6.4;
      art.box('#9a593f',cx,2.88,z,5.8,3.1,7.2);
      const front = z + 3.72, eave = 4.52, peak = 5.88;
      for (const side of [-1,1]) {
        const lip = cx + side * 3.2;
        art.quad('#aeb5ac',[lip,eave,z-3.8],[lip,eave,front],[cx,peak,front],[cx,peak,z-3.8]);
        art.tri('#8c7160',[lip,eave,front],[cx,peak,front],[cx,eave,front]);
      }
      art.box('#443e41',cx + 1.23,2.65,front,1.55,2.5,.13);
      art.box('#f2c496',cx - 1.18,3.16,front,1.23,.74,.13,'glow');
      art.box('#d4c7b1',cx,4.15,front+.46,5.95,.23,1.38);
      // Stencil sits flush on the slope, painted instead of a floating marker.
      const p = (dx,dz) => [cx + dx, peak - Math.abs(dx)*(peak-eave)/3.2 + .025, z + dz];
      art.quad('#ac4e3c',p(.62,-.30),p(2.62,-.30),p(2.62,.30),p(.62,.30));
      art.quad('#ac4e3c',p(1.31,-1.05),p(1.91,-1.05),p(1.91,1.05),p(1.31,1.05));
    }
    const tower = x - units*3.2 - 2.6;
    for (const sx of [-1,1]) for (const sz of [-1,1]) {
      art.beam('#817471',[tower+sx*1.7,1.05,z+sz*1.7],[tower+sx*.9,8.2,z+sz*.9],.34);
      art.beam('#ac9d86',[tower+sx*1.49,2.85,z+sz*1.49],[tower-sx*1.04,6.9,z+sz*1.04],.14,'solid','high');
    }
    art.box('#443f49',tower,8.29,z,3.4,.38,3.4);
    art.box('#cc865a',tower,9.13,z,2.56,1.37,2.56);
    art.box('#ffe2a7',tower,9.46,z+1.30,2.2,.44,.12,'glow');
    art.box('#66646b',tower,9.98,z,3.15,.36,3.15);
  }
}

function coolLava(material, core) {
  if (!material) return;
  const uTime = { value: 0 };
  material.userData.uTime = uTime;
  material.customProgramCacheKey = () => 'nc18-lava-' + (core ? 'pool' : 'sheet');
  material.onBeforeCompile = shader => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = 'varying vec2 vCalderaFloor;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `#include <project_vertex>
      vec4 pCaldera = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        pCaldera = instanceMatrix * pCaldera;
      #endif
      vCalderaFloor = (modelMatrix * pCaldera).xz;`);
    shader.fragmentShader = 'uniform float uTime;\nvarying vec2 vCalderaFloor;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `#include <color_fragment>
      vec2 p = vCalderaFloor;
      float t = uTime * .32;
      vec2 warp = vec2(sin(p.y*.128 + t*.45 + sin(p.x*.08 - t*.2)), sin(p.x*.112 - t*.35 + p.y*.045));
      vec2 q = p + 2.35*warp + vec2(t*.65, -t*.38);
      float channel = abs(sin(q.y*.17 + q.x*.12 + .72*sin(q.x*.31 + t*.3) +.31*sin(q.y*.62 - t*.4)));
      float joint = abs(sin(q.x*.389 - q.y*.19 + 1.23*sin(q.y*.227 + t*.25)));
      float line = min(channel, joint*1.15+.095+.065*sin(q.y*.37 - t*.5));
      float pulse = .84 + .26 * sin(t*2.4 + p.x*.14 + p.y*.11);
      float hot = 1.-smoothstep(.014,.16 + fwidth(line)*.75,line);
      float skin = .52+.18*sin(q.y*1.21+q.x*.72)+.14*sin(q.x*2.09-q.y*.77);
      vec3 plate = mix(vec3(.036,.026,.032),vec3(.145,.064,.044),skin);
      vec3 melt = mix(vec3(.92,.18,.04),vec3(1.45,.72,.22),1.-smoothstep(0.,.085,line)) * pulse;
      diffuseColor.rgb = mix(plate, melt, ${core ? '.40 + hot*.60' : 'hot'});`);
  };
  material.needsUpdate = true;
}

export function buildStormbreak(art, world, mission) {
  crater(art);
  // Set the north wall back behind the transfer hall. The toes of the cut and
  // both transitions stay outside the flight boundary, even at the lowest altitude.
  const crown = [[-185,25,5],[-139,34,2],[-112,25,5],[-95,37,19],[-82,28,15],[-65,47,18],[-51,39,19],
    [-39,26,15],[-26,30,18],[-12,46,16],[3,57,7],[15,45,7],[32,32,1],[45,38,3],[57,29,2],
    [75,45,4],[92,53,5],[107,35,0],[122,29,5],[152,41,6],[183,23,8]];
  escarpment(art,crown,(s,h,d)=>[s,h,-89-d]);
  westCut(art);
  escarpment(art,[[-94,31,5],[-76,38,2],[-55,26,4],[-34,39,2],[-15,31,1],[8,22,6],
      [27,33,0],[47,23,3],[64,28,4],[84,18,1],[112,10,8]],(s,h,d)=>[105+d,h,s]);
  for (const [x,z,lean,count] of [[-48,22,.16,9],[35,-24,-.45,7],[-40,-39,.38,9],[6,30,-.36,10]])
    basaltFan(art,x,z,lean,count);
  for (const [i,site] of mission.sites.entries()) if (!site.platform) evacuationStation(art, site, i%3===0);
  commandPost(art);
  buildCalderaWorks(art, mission);
  for (const k of ['box:lava','cylinder:lava','box:lavaCore','cylinder:lavaCore']) {
    coolLava(world.group.getObjectByName(k)?.material, k.endsWith('Core'));
  }
}
