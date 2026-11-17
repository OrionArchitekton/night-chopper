import * as THREE from 'three';

function hash2(x, y, seed = 1337) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function smoothNoise(x, y, period, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const mod = (a, m) => ((a % m) + m) % m;
  const x0 = mod(xi, period), x1 = mod(xi + 1, period);
  const y0 = mod(yi, period), y1 = mod(yi + 1, period);
  const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function tileableFbm(u, v, baseFreq, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0, freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(u * freq, v * freq, freq, seed + i * 71) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function heightToNormalData(heights, size, strength = 2.4, tileSize = size) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const tileY = Math.floor(y / tileSize) * tileSize;
    const ym = tileSize === size ? (y - 1 + size) % size : Math.max(tileY, y - 1);
    const yp = tileSize === size ? (y + 1) % size : Math.min(tileY + tileSize - 1, y + 1);
    for (let x = 0; x < size; x++) {
      const tileX = Math.floor(x / tileSize) * tileSize;
      const xm = tileSize === size ? (x - 1 + size) % size : Math.max(tileX, x - 1);
      const xp = tileSize === size ? (x + 1) % size : Math.min(tileX + tileSize - 1, x + 1);
      const dx = (heights[y * size + xp] - heights[y * size + xm]) * strength;
      const dy = (heights[yp * size + x] - heights[ym * size + x]) * strength;
      let nx = -dx, ny = -dy, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  return data;
}

function makeTexture(data, size, { srgb = false, repeat = 1, anisotropy = 4 } = {}) {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildGrayTexture(values, size, { repeat = 1 } = {}) {
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const g = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    data[i * 4] = g;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = g;
    data[i * 4 + 3] = 255;
  }
  return makeTexture(data, size, { repeat });
}

/**
 * Physical channels for the authored facade atlas. Coordinates below are the
 * 120px content area from dev/building-art/atlas.py, including its 4px extruded
 * gutter. Texture rows run bottom-up, while the source art runs top-down.
 * Keeping those coordinate systems aligned prevents the reflected highlights
 * from inventing ridges and glowing mullions beside the painted features.
 */
export function createFacadePbrMaps(kind = 'harbor') {
  const size = 512, cell = 128, gutter = 4, content = 120;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const metal = new Float32Array(size * size);
  const emissive = new Uint8Array(size * size * 4);
  const warm = kind === 'canal' ? [218, 232, 213]
    : kind === 'snow' || kind === 'glacier' ? [255, 215, 159]
    : kind === 'volcano' || kind === 'wildfire' ? [255, 194, 132]
    : [255, 222, 174];
  const inRect = (x, y, l, t, r, b) => x >= l && x <= r && y >= t && y <= b;
  const near = (v, center, width = 1) => Math.abs(v - center) <= width;

  for (let py = 0; py < size; py++) {
    const tileRow = 3 - Math.floor(py / cell);
    const y = Math.max(0, Math.min(content - 1, cell - 1 - py % cell - gutter));
    for (let px = 0; px < size; px++) {
      const tileId = tileRow * 4 + Math.floor(px / cell);
      const x = Math.max(0, Math.min(content - 1, px % cell - gutter));
      const idx = py * size + px;
      const grain = (hash2(x, y, tileId + 17) - .5) * .025;
      let h = .5 + grain, r = .78, m = 0, light = 0;

      if (tileId === 0) {
        // The art's corrugations are VERTICAL, one rib every ten content pixels.
        const rib = ((x - 1) % 10 + 10) % 10;
        h = (rib < 2 ? .34 : rib === 2 ? .64 : .52) + grain;
        r = .57 + .05 * hash2(Math.floor(x / 10), 0, 71);
        m = .04; // Coated steel behaves as paint, not bare metal.
      } else if (tileId === 1) {
        const row = Math.floor(y / 15);
        const bx = ((x - (row % 2) * 17) % 34 + 34) % 34;
        const by = y % 15;
        const mortar = bx < 1 || bx > 32 || by < 1 || by > 13;
        h = (mortar ? .33 : .58) + grain;
        r = mortar ? .94 : .83;
      } else if (tileId === 2) {
        const seam = near(x, 0) || near(x, 59) || near(x, 119) || near(y, 15, .5) || near(y, 80, .5);
        const rivet = [3,62,118].some(rx => near(x,rx)) && [10,43,108].some(ry => near(y,ry));
        h = (seam ? .34 : rivet ? .67 : .53) + grain;
        r = seam ? .82 : .60;
        m = rivet ? .52 : .03;
      } else if (tileId === 3) {
        h = .5 + grain * 1.8;
        r = .91;
      } else if (tileId === 4) {
        const rib = ((x - 3) % 24 + 24) % 24;
        h = (rib < 3 ? .60 : .50) + grain * .4;
        if (near(y, 38, .5) || near(y, 95, .5)) h -= .06;
        r = .65 + .06 * hash2(Math.floor(x / 24), 0, 87);
        m = .38; // Salt-oxidized zinc; a broad highlight instead of polished glare.
      } else if (tileId === 5) {
        const seam = near(x,32) || near(x,76) || (x < 33 && near(y,72));
        h = (seam ? .40 : .53) + grain * 2.2;
        r = .94;
      } else if (tileId === 6) {
        const slat = ((y - 2) % 9 + 9) % 9;
        const rail = inRect(x,y,1,0,4,119) || inRect(x,y,115,0,118,119);
        h = rail ? .70 : slat < 3 ? .35 : slat === 3 ? .64 : .54;
        r = .56;
        m = .04;
      } else if (tileId === 8 || tileId === 9) {
        // Match two glazed panes and the low transverse rail in the color atlas.
        const pane = (inRect(x,y,4,4,56,113) || inRect(x,y,62,4,115,113)) && !(y >= 84 && y <= 88);
        h = pane ? .35 : .64;
        r = pane ? .19 : .65;
        m = 0;
        if (tileId === 9 && pane) {
          const blinds = y >= 6 && y < 41 && (y - 6) % 7 < 2;
          light = (blinds ? .20 : 1) * (.92 - .34 * y / content);
        }
        // Unlit glass reflects the environment; it does not emit blue light.
      } else if (tileId === 11) {
        const slat = ((y - 5) % 13 + 13) % 13;
        const edge = x < 4 || x > 115;
        h = edge ? .58 : slat < 6 ? .66 - slat * .025 : .30;
        r = .57;
        m = .08;
      } else if (tileId === 12) {
        const glass = inRect(x,y,29,18,86,48);
        const frame = inRect(x,y,5,5,114,115) && !inRect(x,y,9,9,110,111);
        const handle = inRect(x,y,85,67,99,71);
        const kick = inRect(x,y,12,101,110,113);
        h = glass ? .34 : frame ? .64 : handle ? .74 : .52;
        r = glass ? .20 : handle ? .32 : kick ? .52 : .68;
        m = handle ? .65 : kick ? .36 : .02;
      } else if (tileId === 13) {
        const radius = Math.hypot(x - 60, y - 60);
        const shroud = radius > 48 && radius < 53;
        const hub = radius < 7;
        const grille = [19,32,44].some(v => Math.abs(radius - v) < .8);
        h = shroud || grille || hub ? .65 : radius < 49 ? .29 : .52;
        r = shroud || hub ? .43 : .72;
        m = .38;
      } else if (tileId === 14) {
        const edge = inRect(x,y,12,15,106,106) && !inRect(x,y,16,19,102,102);
        h = edge ? .35 : .54 + grain;
        r = .65;
        m = .04;
      } else {
        // Painted trim, hazard stripe, and freight marks are flat painted faces.
        h = .52 + grain * .5;
        r = .65;
        m = .02;
      }
      heights[idx] = h;
      rough[idx] = r;
      metal[idx] = m;
      const e4 = idx * 4;
      for (let channel = 0; channel < 3; channel++) emissive[e4 + channel] = Math.round(warm[channel] * light);
      emissive[e4 + 3] = 255;
    }
  }
  return {
    normalMap: makeTexture(heightToNormalData(heights, size, 1.65, cell), size),
    roughnessMap: buildGrayTexture(rough, size),
    metalnessMap: buildGrayTexture(metal, size),
    emissiveMap: makeTexture(emissive, size, { srgb: true })
  };
}

/**
 * Generates a tileable normal + roughness pair for a specific biome/surface type.
 */
export function createSurfacePbrMaps(kind = 'asphalt', size = 128, repeat = 1) {
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      let h = 0.5, r = 0.75;
      if (kind === 'concrete') {
        const mineral = tileableFbm(u, v, 12, 3, 401);
        const pore = hash2(x, y, 409);
        h = .52 + mineral * .10 - (pore > .95 ? .12 : 0);
        r = .82 + mineral * .10;
      } else if (kind === 'asphalt') {
        const coarse = tileableFbm(u, v, 8, 3, 19);
        const grit = hash2(x, y, 53) * 0.28;
        h = coarse * 0.55 + grit;
        r = 0.58 + grit * 0.5;
      } else if (kind === 'snow') {
        const drift = Math.sin(u * Math.PI * 4 + tileableFbm(u, v, 4, 2, 73) * 2.5) * 0.5 + 0.5;
        const sparkle = hash2(x, y, 97) > 0.955 ? 0.3 : 0;
        h = drift * 0.72 + tileableFbm(u, v, 8, 2, 101) * 0.25;
        r = sparkle > 0 ? 0.14 : 0.72 - drift * 0.16;
      } else if (kind === 'ice') {
        const crack = Math.abs(Math.sin(u * Math.PI * 6 + tileableFbm(u, v, 4, 3, 149) * 3.4));
        h = crack * 0.65 + tileableFbm(u, v, 8, 2, 163) * 0.28;
        r = crack < 0.16 ? 0.55 : 0.16 + crack * 0.12;
      } else if (kind === 'rock' || kind === 'basalt') {
        const strata = Math.sin(v * Math.PI * 8 + tileableFbm(u, v, 4, 3, 211) * 2.8) * 0.5 + 0.5;
        const grain = tileableFbm(u, v, 16, 2, 223);
        h = strata * 0.65 + grain * 0.35;
        r = 0.78 + grain * 0.18;
      } else if (kind === 'stone') {
        const row = Math.floor(v * 6);
        const col = Math.floor(u * 4 + (row % 2) * 0.5);
        const fx = (u * 4 + (row % 2) * 0.5) % 1;
        const fy = (v * 6) % 1;
        const mortar = fx < 0.06 || fy < 0.08;
        h = mortar ? 0.18 : 0.68 + tileableFbm(u, v, 8, 2, 307) * 0.2 + hash2(col, row, 11) * 0.12;
        r = mortar ? 0.95 : 0.76;
      } else {
        // Painted / plated steel & concrete deck
        const panel = Math.abs((u * 4) % 1 - 0.5) > 0.46 || Math.abs((v * 4) % 1 - 0.5) > 0.46;
        h = panel ? 0.28 : 0.62 + tileableFbm(u, v, 8, 2, 353) * 0.14;
        r = panel ? 0.74 : 0.46;
      }
      heights[idx] = h;
      rough[idx] = r;
    }
  }
  return {
    normalMap: makeTexture(heightToNormalData(heights, size, kind === 'snow' ? 1.5 : 2.3), size, { repeat }),
    roughnessMap: buildGrayTexture(rough, size, { repeat })
  };
}
