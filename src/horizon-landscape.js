import * as THREE from 'three';
import { createSurfacePbrMaps } from './procedural-textures.js';
import { bindBiomeTilePbr } from './atlas-pbr.js';

const HORIZON_BIOME_TILES = {
  harbor: 'concrete',
  canal: 'asphalt',
  rain: 'concrete',
  islands: 'basalt',
  canyon: 'sandstone',
  snow: 'snow',
  citadel: 'stone',
  wildfire: 'sandstone',
  glacier: 'snow',
  volcano: 'basalt'
};

// The two meshes are sampling windows onto one continuous landscape field.
// They remain outside gameplay and retain the previous draw/triangle budget.
export const HORIZON_LAYOUTS = Object.freeze([
  Object.freeze({ innerR: 150, outerR: 232, angSegs: 192, rows: 24, tier: 'all', layer: 'near' }),
  Object.freeze({ innerR: 220, outerR: 350, angSegs: 224, rows: 24, tier: 'high', layer: 'far' })
]);

export const HORIZON_PROFILES = Object.freeze({
  harbor: { landform: 'coastal-headlands', label: 'Wooded coastal headlands and an open southern sea', heights: [48, 68], base: -5, surface: 'rock', tile: 18,
    soil: '#73715b', foliage: '#3a5140', rock: '#82827a', shore: '#737872', vegetation: .83, roughness: .94 },
  canal: { landform: 'river-valley', label: 'Long river valley between wooded escarpments', heights: [45, 62], base: -5, surface: 'rock', tile: 22,
    soil: '#646757', foliage: '#334e43', rock: '#7b817a', shore: '#667773', vegetation: .85, roughness: .94 },
  islands: { landform: 'rocky-archipelago', label: 'Separated basalt islands and wind-cut offshore stacks', heights: [52, 46], base: -7, surface: 'rock', tile: 12,
    soil: '#6d7162', foliage: '#495f4b', rock: '#8a8d86', shore: '#4e6261', vegetation: .45, roughness: .92 },
  canyon: { landform: 'eroded-mesas', label: 'Capped sandstone mesas, benches and drainage gullies', heights: [68, 91], base: -14, surface: 'rock', tile: 22,
    soil: '#a36c49', rock: '#c7966c', shore: '#694334', band: '#7b4d39', vegetation: 0, roughness: .97 },
  snow: { landform: 'alpine-ranges', label: 'Long alpine ridges with snowfields above a forest line', heights: [82, 126], base: -6, surface: 'snow', tile: 24,
    soil: '#728078', foliage: '#374f48', rock: '#818c91', shore: '#516c76', snow: '#e5ece8', vegetation: .62, roughness: .89 },
  citadel: { landform: 'limestone-coast', label: 'Limestone coastal terraces and grassy uplands', heights: [54, 76], base: -5, surface: 'stone', tile: 18,
    soil: '#939575', foliage: '#5a6d48', rock: '#b4b19b', shore: '#8c9386', vegetation: .65, roughness: .94 },
  rain: { landform: 'forested-delta', label: 'Folded forest uplands separated by a broad delta channel', heights: [60, 89], base: -6, surface: 'rock', tile: 18,
    soil: '#5c6b58', foliage: '#2e5141', rock: '#77857b', shore: '#496864', vegetation: 1, roughness: .89 },
  wildfire: { landform: 'burned-forest-slopes', label: 'Asymmetric forest ridges with patchy burn scars', heights: [74, 101], base: -5, surface: 'rock', tile: 20,
    soil: '#7b7059', foliage: '#465b3b', rock: '#918675', shore: '#615948', char: '#373a31', vegetation: .96, roughness: .96 },
  glacier: { landform: 'glacial-horns-and-troughs', label: 'Sharp glacial ridges, broad ice troughs and exposed horns', heights: [92, 137], base: -8, seaLevel: -4.4, surface: 'ice', tile: 22,
    soil: '#6d919d', rock: '#6d838b', shore: '#456b7a', snow: '#e7f0ed', ice: '#98bbc5', vegetation: 0, roughness: .82 },
  volcano: { landform: 'broken-caldera', label: 'A breached caldera rim backed by separate volcanic vents', heights: [82, 116], base: -7, surface: 'basalt', tile: 20,
    soil: '#655e57', rock: '#89817b', shore: '#3d4040', altered: '#896b55', vegetation: 0, roughness: .96 }
});

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
function smooth(a, b, value) { const t = clamp((value - a) / (b - a)); return t * t * (3 - 2 * t); }
function hash(x, z, seed) { const n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); }
function noise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
}
function fbm(x, z, seed) { return noise(x, z, seed) * .59 + noise(x * 2.03, z * 2.03, seed + 37) * .28 + noise(x * 4.11, z * 4.11, seed + 79) * .13; }
function ridge(x, z, seed) {
  const r = (x, z, s) => Math.pow(1 - Math.abs(noise(x, z, s) * 2 - 1), 2);
  return r(x, z, seed) * .64 + r(x * 2.07, z * 2.07, seed + 31) * .26 + r(x * 4.13, z * 4.13, seed + 67) * .1;
}
function arc(theta, center, width) { const d = Math.atan2(Math.sin(theta - center), Math.cos(theta - center)) / width; return Math.exp(-d * d); }
function rotate(x, z, angle) { const c = Math.cos(angle), s = Math.sin(angle); return [x * c + z * s, -x * s + z * c]; }
function range(x, z, angle, offset, width, seed) {
  const [along, across] = rotate(x, z, angle);
  const spine = offset + Math.sin(along * .013 + seed * .1) * 17 + (noise(along * .009, 0, seed + 17) - .5) * 27;
  const shoulder = Math.exp(-Math.pow(Math.abs(across - spine) / width, 1.45));
  const peaks = .48 + .52 * ridge(along * .012, seed * .01, seed + 97);
  return shoulder * peaks;
}
function archipelago(x, z, phase) {
  // Angle, radius, tangential width, radial width, summit scale. These are
  // separated land masses, so substantial portions remain below sea level.
  const islands = [
    [-.19, 194, 43, 24, .96], [-1.45, 204, 31, 27, .82], [2.67, 188, 34, 20, .7],
    [.96, 210, 22, 17, .57], [-.61, 285, 49, 30, .75], [-2.25, 294, 56, 29, .91],
    [1.89, 281, 38, 25, .65], [.35, 325, 26, 21, .54]
  ];
  let land = 0;
  for (const [angle, radius, wide, deep, high] of islands) {
    const a = angle + phase, c = Math.cos(a), s = Math.sin(a);
    const radial = x * c + z * s - radius, tangent = -x * s + z * c;
    const d = Math.hypot(radial / deep, tangent / wide);
    land = Math.max(land, Math.pow(smooth(1.15, .08, d), .64) * high);
  }
  return land;
}
function vent(x, z, cx, cz, radius) {
  const dx = x - cx, dz = z - cz;
  const dist = Math.hypot(dx, dz);
  const d = dist / radius;
  if (d >= 1.22) return 0;
  const a = Math.atan2(dz, dx);
  // Radial volcanic ribs, lava-carved gullies, and a bold jagged breached caldera
  // replace the smooth circular traffic-cone profile with a dramatic stratovolcano.
  const rib = 1 + (.15 * Math.sin(a * 5 + .6) + .09 * Math.cos(a * 9 - 1.1) + .05 * Math.sin(a * 13 + .3)) * smooth(.10, .74, d);
  const effectiveD = d / rib;
  const flank = Math.pow(Math.max(0, 1 - effectiveD), 1.14);
  const rimPeak = .24 * Math.exp(-Math.pow((d - .22) / .09, 2)) * (.58 + .42 * Math.sin(a * 3 + .5) + .26 * Math.cos(a * 7 - .8));
  const breach = .26 * Math.exp(-Math.pow(d / .16, 2)) * (.72 + .28 * Math.cos(a - 1.35));
  const shoulder = .34 * Math.exp(-Math.pow(Math.hypot(dx - radius * .44, dz + radius * .18) / (radius * .36), 2));
  return Math.max(0, flank + rimPeak + shoulder - breach);
}

/** Absolute height of the common field before the mesh-edge skirts. */
export function sampleHorizonHeight(kind, seed, x, z) {
  const p = HORIZON_PROFILES[kind] ?? HORIZON_PROFILES.harbor;
  const radius = Math.hypot(x, z), theta = Math.atan2(z, x);
  const scale = p.heights[0] + (p.heights[1] - p.heights[0]) * smooth(170, 310, radius);
  const px = x + (noise(x * .006, z * .006, seed + 23) - .5) * 26;
  const pz = z + (noise(x * .006, z * .006, seed + 67) - .5) * 26;
  const broad = fbm(px * .009, pz * .009, seed + 41);
  const folds = ridge(px * .022, pz * .013, seed + 3);
  const drain = Math.pow(1 - Math.abs(noise(px * .035, pz * .025, seed + 163) * 2 - 1), 6);
  let h;
  switch (kind) {
    case 'harbor': {
      const continent = Math.max(arc(theta, -1.45, .83), arc(theta, .18, .32) * .85, arc(theta, 2.83, .36) * .74);
      const land = smooth(.27, .68, continent + (broad - .5) * .13);
      h = Math.pow(land, .62) * (.26 + broad * .52 + folds * .25 - drain * .055);
      break;
    }
    case 'canal': {
      const river = smooth(12, 73, Math.abs(pz + px * .14));
      h = river * (.17 + broad * .40 + folds * .32 + range(px, pz, .15, -185, 47, seed) * .26 - drain * .07);
      break;
    }
    case 'islands':
      h = archipelago(px, pz, Math.sin(seed * .17) * .08) * (.77 + folds * .28 - drain * .065);
      break;
    case 'canyon': {
      const [u, v] = rotate(px, pz, .32);
      const plate = fbm(u * .0085, v * .0105, seed + 107);
      const bench = smooth(.29, .36, plate), cap = smooth(.43, .57, plate);
      // Nearly horizontal caps, steep eroded shoulders and long low cuts.
      h = .10 + bench * .24 + cap * .62 + noise(u * .045, v * .045, seed + 83) * .022;
      h -= drain * .12 * (1 - smooth(.73, .99, cap));
      break;
    }
    case 'snow': {
      const a = range(px, pz, -.16, -190, 38, seed);
      const b = range(px, pz, .98, 220, 32, seed + 53);
      const c = range(px, pz, .39, 102, 43, seed + 97);
      h = .10 + broad * .14 + Math.max(a, b, c) * .95 + folds * .16;
      h -= drain * .13 * Math.max(0, h - .22);
      break;
    }
    case 'citadel': {
      const coast = Math.max(arc(theta, -1.1, 1.0), arc(theta, 2.65, .61) * .84);
      const land = smooth(.20, .61, coast + (broad - .5) * .16);
      const limestone = .21 + smooth(.34, .58, broad) * .37 + folds * .24;
      h = Math.pow(land, .70) * (limestone - drain * .045);
      break;
    }
    case 'rain': {
      const delta = smooth(18, 75, Math.abs(pz + px * .28 + Math.sin(px * .014) * 13));
      h = delta * (.18 + broad * .39 + folds * .34 + range(px, pz, -.38, -210, 57, seed + 11) * .24 - drain * .10);
      break;
    }
    case 'wildfire':
      h = .17 + broad * .24 + folds * .25 + Math.max(range(px, pz, -.42, -182, 60, seed), range(px, pz, .75, 185, 51, seed + 37)) * .55 - drain * .10;
      break;
    case 'glacier': {
      const [u, v] = rotate(px, pz, -.43);
      const trough = Math.exp(-Math.pow((v - Math.sin(u * .009) * 25) / 44, 4));
      const peaks = Math.max(range(px, pz, .88, 166, 24, seed), range(px, pz, -.39, -212, 28, seed + 59), range(px, pz, .19, 264, 26, seed + 101));
      h = (.15 + broad * .10 + peaks * 1.08 + Math.pow(folds, 1.4) * .22) * (1 - trough * .64);
      h -= drain * .11 * Math.max(0, h - .2);
      break;
    }
    case 'volcano': {
      const rimRadius = 197 + Math.sin(theta * 3 + .6) * 13 + (broad - .5) * 16;
      // Three eroded outlets interrupt the rim. A caldera should open onto
      // separate vents, rather than becoming a tall circular wall around the
      // playable works. Broader shoulders leave room for talus and gullies.
      const breaches = (1 - arc(theta, 1.09, .28) * .91)
        * (1 - arc(theta, 2.75, .28) * .84)
        * (1 - arc(theta, -2.48, .42) * .88);
      const rim = Math.exp(-Math.pow((radius - rimRadius) / 44, 2)) * breaches
        * (.39 + folds * .23 + broad * .12);
      const cones = Math.max(vent(px, pz, -125, -272, 72), vent(px, pz, 270, 74, 63), vent(px, pz, -259, 158, 56) * .79);
      h = .08 + broad * .08 + Math.max(rim, cones * 1.15) + folds * .055 - drain * .065;
      break;
    }
    default:
      h = .20 + broad * .48 + folds * .28 - drain * .06;
  }
  return p.base + clamp(h, 0, 1.25) * scale;
}

function edgeEnvelope(radius, layer, kind, seed, x, z) {
  // Overlap is deliberate: the far field rises before the near mesh's rear
  // skirt descends. Independent zero-height ring edges would leave a moat.
  if (layer === 1) return smooth(220, 226, radius) * (1 - smooth(329, 350, radius));
  // Widen the foothill transition organically across every biome so no abrupt
  // circular bowl cliff rings the outer perimeter while keeping finite bounds.
  const toe = 151 + noise(x * .012, z * .012, seed + 503) * 13;
  const shoulderSpan = ['islands', 'harbor'].includes(kind) ? 34 : 31;
  const shoulder = toe + shoulderSpan + noise(x * .017, z * .017, seed + 547) * 14;
  return smooth(toe, shoulder, radius) * (1 - smooth(225, 232, radius));
}

/** Exact surface Y rendered by layer 0/1 horizon meshes at (x, z). */
export function sampleHorizonSurfaceHeight(kind, seed, x, z, layer = 0) {
  const p = HORIZON_PROFILES[kind] ?? HORIZON_PROFILES.harbor;
  const radius = Math.hypot(x, z);
  return p.base + (sampleHorizonHeight(kind, seed, x, z) - p.base) * edgeEnvelope(radius, layer, kind, seed, x, z);
}

/** The caller owns the mesh geometry/material and the two returned textures. */
export function createHorizonLandscape(kind = 'harbor', seed = 47, layer = 0) {
  const cfg = HORIZON_LAYOUTS[layer];
  if (!cfg) throw new RangeError('Horizon layer must be 0 or 1');
  const profile = HORIZON_PROFILES[kind] ?? HORIZON_PROFILES.harbor;
  const seaLevel = profile.seaLevel ?? -.75;
  const cols = cfg.angSegs + 1, count = cols * cfg.rows;
  const position = new Float32Array(count * 3), color = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const indices = [];
  let minHeight = Infinity, maxHeight = -Infinity;
  for (let r = 0; r < cfg.rows; r++) {
    const radius = cfg.innerR + (cfg.outerR - cfg.innerR) * r / (cfg.rows - 1);
    for (let c = 0; c < cols; c++) {
      const a = (c % cfg.angSegs) / cfg.angSegs * TAU, i = r * cols + c;
      const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
      const y = profile.base + (sampleHorizonHeight(kind, seed, x, z) - profile.base) * edgeEnvelope(radius, layer, kind, seed, x, z);
      position.set([x, y, z], i * 3); uv.set([x / profile.tile, z / profile.tile], i * 2);
      minHeight = Math.min(minHeight, y); maxHeight = Math.max(maxHeight, y);
      if (r < cfg.rows - 1 && c < cols - 1) {
        const b = i + 1, d = i + cols, e = d + 1;
        indices.push(i, b, d, b, e, d);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  const normal = geometry.getAttribute('normal'), seam = new THREE.Vector3();
  for (let r = 0; r < cfg.rows; r++) {
    const a = r * cols, b = a + cfg.angSegs;
    seam.set(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
    normal.setXYZ(a, seam.x, seam.y, seam.z); normal.setXYZ(b, seam.x, seam.y, seam.z);
  }
  const palette = {};
  for (const key of ['soil', 'foliage', 'rock', 'shore', 'band', 'snow', 'ice', 'char', 'altered']) if (profile[key]) palette[key] = new THREE.Color(profile[key]);
  const tint = new THREE.Color();
  let snowVertices = 0, forestVertices = 0, aboveSeaVertices = 0;
  for (let i = 0; i < count; i++) {
    const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2];
    const slope = 1 - Math.max(0, normal.getY(i));
    const altitude = (y - profile.base) / profile.heights[1];
    const patch = fbm(x * .015, z * .015, seed + 239);
    const canopy = noise(x * .057, z * .057, seed + 313);
    const rock = smooth(.11, .48, slope);
    tint.copy(palette.soil).lerp(palette.rock, rock);
    let forest = profile.vegetation * (1 - rock) * (1 - smooth(.45, .81, altitude)) * smooth(.20, .72, patch * .68 + canopy * .32);
    forest *= smooth(seaLevel, seaLevel + 5, y);
    if (palette.foliage) tint.lerp(palette.foliage, forest);
    if (forest > .35) forestVertices++;
    if (palette.char) tint.lerp(palette.char, smooth(.44, .66, noise(x * .012, z * .012, seed + 419)) * .64 * (1 - rock * .6));
    if (palette.band) {
      const bed = .5 + .5 * Math.sin(y * .25 + noise(x * .012, z * .012, seed + 337) * 1.4);
      tint.lerp(palette.band, bed * rock * .19);
    }
    if (palette.altered) tint.lerp(palette.altered, smooth(.43, .74, patch) * rock * .37);
    if (palette.snow) {
      const snowline = kind === 'glacier' ? [.09, .34] : [.28, .62];
      const cover = smooth(...snowline, altitude + (patch - .5) * .17) * (1 - smooth(.16, .64, slope) * .86);
      if (palette.ice) tint.lerp(palette.ice, (1 - rock) * (1 - smooth(.22, .58, altitude)) * .70);
      tint.lerp(palette.snow, cover);
      if (cover > .5) snowVertices++;
    }
    tint.lerp(palette.shore, (1 - smooth(seaLevel, seaLevel + 5, y)) * .62);
    tint.multiplyScalar(.94 + patch * .10);
    color.set([tint.r, tint.g, tint.b], i * 3);
    if (y > seaLevel) aboveSeaVertices++;
  }
  geometry.computeBoundingSphere();
  const pbr = createSurfacePbrMaps(profile.surface, 128, 1);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: profile.roughness,
    metalness: 0, normalMap: pbr.normalMap, normalScale: new THREE.Vector2(.16, .16),
    roughnessMap: pbr.roughnessMap, side: THREE.DoubleSide });
  material.name = `Horizon ${profile.landform} / ${cfg.layer}`;
  let disposed = false;
  const horizonTile = HORIZON_BIOME_TILES[kind] ?? null;
  const releaseBiomeTile = (typeof Image !== 'undefined' && horizonTile)
    ? bindBiomeTilePbr(material, horizonTile, {
        repeat: 1,
        normalScale: .42,
        applyAlbedo: false,
        isDead: () => disposed
      })
    : null;
  if (releaseBiomeTile) {
    material.addEventListener('dispose', () => {
      disposed = true;
      releaseBiomeTile();
    });
  }
  const isCold = kind === 'snow' || kind === 'glacier';
  const isWarm = kind === 'canyon' || kind === 'volcano' || kind === 'wildfire';
  const isVolcano = kind === 'volcano';
  const isWildfire = kind === 'wildfire';
  const isCanyon = kind === 'canyon';
  const hasShoreWet = !['canyon', 'volcano', 'wildfire'].includes(kind);
  const hasDistantLights = ['harbor', 'canal', 'citadel', 'rain'].includes(kind);
  material.customProgramCacheKey = () => `nc-horizon-strata-v4-${kind}-${cfg.layer}`;
  material.onBeforeCompile = shader => {
    const begin = '#include <begin_vertex>';
    const color = '#include <color_fragment>';
    const roughness = '#include <roughnessmap_fragment>';
    const emissiveFrag = '#include <emissivemap_fragment>';
    if (!shader.vertexShader.includes(begin) || !shader.fragmentShader.includes(color)) return;
    shader.vertexShader = 'varying vec3 vHorWorld, vHorNormal;\n' + shader.vertexShader.replace(begin, begin + `
      vHorWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vHorNormal = normalize(mat3(modelMatrix) * normal);
    `);
    shader.fragmentShader = 'varying vec3 vHorWorld, vHorNormal;\n' + shader.fragmentShader
      .replace(color, color + `
        float hSteep = clamp(1.0 - max(0.0, vHorNormal.y), 0.0, 1.0);
        float hRad = length(vHorWorld.xz);
        float warpA = sin(vHorWorld.x * 0.024 + vHorWorld.z * 0.019) * 3.4 + cos(vHorWorld.x * 0.063 - vHorWorld.z * 0.051) * 1.45;
        float warpB = sin(vHorWorld.z * 0.041 - vHorWorld.x * 0.037 + warpA * 0.45) * 1.85;
        float strataWarp = warpA + warpB;
        float strataWave = sin(vHorWorld.y * 0.31 + strataWarp) * 0.62 + cos(vHorWorld.y * 0.77 - warpB * 1.2 + vHorWorld.x * 0.04) * 0.38;
        float fineStrata = sin(vHorWorld.y * 1.18 + strataWarp * 1.15 - vHorWorld.z * 0.055);
        float strataBand = mix(0.89, 1.11, 0.5 + 0.5 * strataWave) * mix(0.95, 1.05, 0.5 + 0.5 * fineStrata);
        float ridgeDetail = 0.90 + 0.14 * sin(vHorWorld.x * 0.11 + vHorWorld.z * 0.09) + 0.06 * cos(vHorWorld.x * 0.27 - vHorWorld.z * 0.23);
        float gully = pow(0.5 + 0.5 * sin(vHorWorld.x * 0.085 - vHorWorld.z * 0.095 + strataWarp * 0.45), 3.0);
        float creviceShadow = mix(1.0, 0.78, smoothstep(0.24, 0.74, hSteep) * (0.42 + 0.58 * sin(vHorWorld.x * 0.19 + vHorWorld.z * 0.21)));
        diffuseColor.rgb *= mix(1.0, strataBand, smoothstep(0.14, 0.58, hSteep)) * ridgeDetail * creviceShadow * mix(1.0, 0.88, gully * hSteep);
        ${hasShoreWet ? `
          float hWet = (1.0 - smoothstep(${(seaLevel - 0.4).toFixed(2)}, ${(seaLevel + 2.6).toFixed(2)}, vHorWorld.y)) * smoothstep(${(seaLevel - 2.4).toFixed(2)}, ${(seaLevel - 0.2).toFixed(2)}, vHorWorld.y);
          diffuseColor.rgb *= mix(1.0, 0.68, hWet * 0.65);
        ` : ''}
        ${isCanyon ? `
          float ironBand = pow(0.5 + 0.5 * sin(vHorWorld.y * 0.68 + strataWarp * 0.52), 3.0);
          float ochreShelf = smoothstep(0.68, 0.95, 0.5 + 0.5 * cos(vHorWorld.y * 0.34 - strataWarp * 0.2));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.45, 0.27), ironBand * smoothstep(0.20, 0.65, hSteep) * 0.34);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.72, 0.52), ochreShelf * (1.0 - hSteep) * 0.18);
        ` : ''}
        ${isVolcano ? `
          float lavaWarp = sin(vHorWorld.x * 0.055 + vHorWorld.z * 0.048) * 2.4 + cos(vHorWorld.x * 0.11 - vHorWorld.z * 0.095) * 1.1;
          float crackA = 1.0 - smoothstep(0.0, 0.14, abs(sin(vHorWorld.x * 0.095 - vHorWorld.z * 0.082 + lavaWarp)));
          float crackB = 1.0 - smoothstep(0.0, 0.11, abs(sin(vHorWorld.x * 0.16 + vHorWorld.z * 0.14 - lavaWarp * 0.85)));
          float lavaVein = max(crackA * smoothstep(0.18, 0.62, hSteep), crackB * 0.65) * smoothstep(14.0, 74.0, vHorWorld.y);
          float summitRim = smoothstep(56.0, 92.0, vHorWorld.y) * (0.45 + 0.55 * crackA);
          diffuseColor.rgb += vec3(0.95, 0.22, 0.03) * (lavaVein * 0.52 + summitRim * 0.58);
        ` : ''}
        ${isWildfire ? `
          float emberZone = smoothstep(24.0, -2.0, vHorWorld.y) * smoothstep(0.74, 0.96, sin(vHorWorld.x * 0.21 + 0.5) * cos(vHorWorld.z * 0.19 - 0.3));
          diffuseColor.rgb += vec3(0.92, 0.36, 0.08) * emberZone * 0.32;
        ` : ''}
        ${hasDistantLights ? `
          float townBand = smoothstep(1.5, 4.5, vHorWorld.y) * (1.0 - smoothstep(10.0, 19.0, vHorWorld.y)) * (1.0 - smoothstep(0.18, 0.42, hSteep));
          float sparkA = fract(sin(floor(vHorWorld.x * 0.28) * 127.1 + floor(vHorWorld.z * 0.28) * 311.7) * 43758.5453);
          float townLit = step(0.84, sparkA) * townBand * smoothstep(155.0, 190.0, hRad);
          vec3 townCol = sparkA > 0.93 ? vec3(0.55, 0.92, 1.0) : vec3(1.0, 0.78, 0.46);
          diffuseColor.rgb += townCol * townLit * 0.42;
        ` : ''}
        vec3 hView = normalize(cameraPosition - vHorWorld);
        float hRim = pow(1.0 - abs(dot(normalize(vHorNormal), hView)), 2.5);
        float valleyMist = exp(-max(0.0, vHorWorld.y + 2.5) * 0.044);
        float farHaze = smoothstep(225.0, 342.0, hRad);
        vec3 rimTint = ${isWarm ? 'vec3(0.76, 0.52, 0.42)' : isCold ? 'vec3(0.70, 0.86, 0.97)' : 'vec3(0.42, 0.56, 0.68)'};
        diffuseColor.rgb = mix(diffuseColor.rgb, rimTint, clamp(hRim * 0.26 + valleyMist * 0.24 + farHaze * 0.38, 0.0, 0.62));
      `)
      .replace(emissiveFrag, emissiveFrag + (isVolcano ? `
        float emSteep = clamp(1.0 - max(0.0, vHorNormal.y), 0.0, 1.0);
        float emWarp = sin(vHorWorld.x * 0.055 + vHorWorld.z * 0.048) * 2.4 + cos(vHorWorld.x * 0.11 - vHorWorld.z * 0.095) * 1.1;
        float emCrackA = 1.0 - smoothstep(0.0, 0.12, abs(sin(vHorWorld.x * 0.095 - vHorWorld.z * 0.082 + emWarp)));
        float emCrackB = 1.0 - smoothstep(0.0, 0.09, abs(sin(vHorWorld.x * 0.16 + vHorWorld.z * 0.14 - emWarp * 0.85)));
        float emVein = max(emCrackA * smoothstep(0.18, 0.60, emSteep), emCrackB * 0.55 * smoothstep(0.24, 0.65, emSteep)) * smoothstep(14.0, 74.0, vHorWorld.y);
        float emSummit = smoothstep(60.0, 96.0, vHorWorld.y) * (0.42 + 0.58 * emCrackA);
        vec3 moltenHot = vec3(2.15, 0.34, 0.03) * (emSummit * 1.15 + emVein * 1.25);
        vec3 moltenCore = vec3(2.55, 0.92, 0.14) * pow(clamp(emVein * 0.9 + emSummit * 0.65, 0.0, 1.0), 2.8);
        totalEmissiveRadiance += moltenHot + moltenCore;
      ` : ''))
      .replace(roughness, roughness + `
        ${isCold ? 'roughnessFactor = mix(roughnessFactor, 0.42, smoothstep(0.0, 0.28, 1.0 - hSteep) * 0.55);' : 'roughnessFactor = clamp(roughnessFactor + hSteep * 0.05, 0.32, 0.99);'}
        ${hasShoreWet ? `
          float hWetR = 1.0 - smoothstep(${(seaLevel - 0.2).toFixed(2)}, ${(seaLevel + 2.0).toFixed(2)}, vHorWorld.y);
          roughnessFactor = mix(roughnessFactor, 0.28, hWetR * 0.65);
        ` : ''}
      `);
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'remaster-mountain-' + layer;
  mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.userData.tier = cfg.tier;
  mesh.userData.landscapeProfile = {
    id: kind, landform: profile.landform, label: profile.label, layer: cfg.layer, tier: cfg.tier, seed,
    innerRadius: cfg.innerR, outerRadius: cfg.outerR, triangleCount: indices.length / 3, vertexCount: count,
    minHeight, maxHeight, seaLevel, aboveSeaVertices, snowVertices, forestVertices
  };
  return { mesh, textures: [pbr.normalMap, pbr.roughnessMap] };
}
