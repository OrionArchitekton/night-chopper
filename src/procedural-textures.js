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

function heightToNormalData(heights, size, strength = 2.4) {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size, yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size, xp = (x + 1) % size;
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
 * Generates pixel-aligned PBR textures (normal, roughness, emissive) matching the
 * exact 4x4 tile UV layout used by building-facades.js.
 */
export function createFacadePbrMaps(kind = 'harbor') {
  const size = 256;
  const cell = size / 4;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const emissive = new Uint8Array(size * size * 4);

  const warm = kind === 'citadel' ? [255, 206, 128]
    : kind === 'canal' ? [146, 240, 255]
    : kind === 'snow' || kind === 'glacier' ? [255, 212, 148]
    : kind === 'volcano' || kind === 'wildfire' ? [255, 184, 112]
    : [255, 214, 144];
  const coolGlass = kind === 'canal' ? [34, 78, 96] : [26, 46, 66];

  for (let py = 0; py < size; py++) {
    // flipY = false on DataTexture: v = 0 is row 0 (bottom), v = 1 is row size-1 (top).
    // Tile row 0 (tiles 0..3) sits at v in [0.75, 1.0], i.e., tileRow = 3 - Math.floor(py / cell).
    const tileRow = 3 - Math.floor(py / cell);
    const ly = (py % cell) / cell;
    for (let px = 0; px < size; px++) {
      const tileCol = Math.floor(px / cell);
      const tileId = tileRow * 4 + tileCol;
      const lx = (px % cell) / cell;
      const idx = py * size + px;
      const grain = hash2(px, py, tileId + 17) * 0.08;
      let h = 0.5 + grain;
      let r = 0.78;
      let er = 0, eg = 0, eb = 0;

      if (tileId === 0) {
        // Siding: horizontal corrugated ribs
        h = 0.5 + Math.sin(ly * Math.PI * 16) * 0.25 + grain * 0.6;
        r = 0.68;
      } else if (tileId === 1) {
        // Brick: staggered masonry mortar grooves
        const brickY = ly * 8;
        const rowI = Math.floor(brickY);
        const brickX = (lx * 4) + (rowI % 2) * 0.5;
        const fy = brickY - rowI, fx = brickX - Math.floor(brickX);
        const mortar = fy < 0.14 || fx < 0.08;
        h = mortar ? 0.22 : 0.72 + hash2(Math.floor(brickX), rowI, 31) * 0.14 + grain;
        r = mortar ? 0.94 : 0.82;
      } else if (tileId === 2) {
        // Architectural cladding panels
        const seam = Math.abs(lx - 0.5) < 0.035 || Math.abs(ly - 0.5) < 0.035 || lx < 0.04 || lx > 0.96 || ly < 0.04 || ly > 0.96;
        h = seam ? 0.28 : 0.70 + grain * 0.5;
        r = seam ? 0.85 : 0.52;
      } else if (tileId === 3) {
        // Concrete plinth
        const seam = Math.abs(ly - 0.5) < 0.025 || lx < 0.03 || lx > 0.97;
        h = (seam ? 0.32 : 0.56) + tileableFbm(lx, ly, 8, 2, 43) * 0.22;
        r = 0.9;
      } else if (tileId === 4) {
        // Standing-seam zinc roof
        const rib = Math.abs((lx * 6) % 1 - 0.5) > 0.42;
        h = rib ? 0.85 : 0.45 + grain * 0.4;
        r = 0.36;
      } else if (tileId === 5) {
        // Gravel tar roof
        h = 0.46 + tileableFbm(lx, ly, 16, 2, 89) * 0.3;
        r = 0.92;
      } else if (tileId === 6 || tileId === 11) {
        // Shutter / louver slats
        h = 0.3 + Math.abs(Math.sin(ly * Math.PI * 12)) * 0.55;
        r = 0.48;
      } else if (tileId === 8) {
        // Window glass with mullions & slight interior reflection
        const frame = lx < 0.08 || lx > 0.92 || ly < 0.08 || ly > 0.92 || Math.abs(lx - 0.5) < 0.04 || Math.abs(ly - 0.52) < 0.04;
        h = frame ? 0.78 : 0.32;
        r = frame ? 0.58 : 0.14;
        if (!frame) {
          const band = 0.65 + 0.35 * Math.sin(ly * Math.PI * 3);
          er = Math.round(coolGlass[0] * band);
          eg = Math.round(coolGlass[1] * band);
          eb = Math.round(coolGlass[2] * band);
        }
      } else if (tileId === 9) {
        // Lit interior window with mullions & warm room gradient
        const frame = lx < 0.08 || lx > 0.92 || ly < 0.08 || ly > 0.92 || Math.abs(lx - 0.5) < 0.04 || Math.abs(ly - 0.52) < 0.04;
        h = frame ? 0.78 : 0.30;
        r = frame ? 0.62 : 0.18;
        if (!frame) {
          const paneSeed = hash2(lx > 0.5 ? 1 : 0, ly > 0.52 ? 1 : 0, 211);
          const shade = ly > 0.76 ? 0.48 : 0.78 + paneSeed * 0.32;
          er = Math.min(255, Math.round(warm[0] * shade));
          eg = Math.min(255, Math.round(warm[1] * shade));
          eb = Math.min(255, Math.round(warm[2] * shade));
        }
      } else if (tileId === 12) {
        // Entry doorway with warm transom glow
        const transom = ly > 0.72 && ly < 0.88 && lx > 0.16 && lx < 0.84;
        const border = lx < 0.12 || lx > 0.88 || ly > 0.9;
        h = border ? 0.82 : 0.34;
        r = transom ? 0.18 : 0.52;
        if (transom) {
          er = Math.round(warm[0] * 0.75);
          eg = Math.round(warm[1] * 0.75);
          eb = Math.round(warm[2] * 0.75);
        }
      } else if (tileId === 13) {
        // Roof fan housing (circular louver blades)
        const dx = lx - 0.5, dy = ly - 0.5, dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        h = dist > 0.42 ? 0.82 : 0.3 + 0.45 * Math.sin(angle * 6 + dist * 4);
        r = 0.42;
      } else {
        // Paint / stripe / hatch / freight doors
        const seam = Math.abs(lx - 0.5) < 0.03 || ly < 0.06 || ly > 0.94;
        h = seam ? 0.35 : 0.62 + grain;
        r = 0.64;
      }

      heights[idx] = h;
      rough[idx] = r;
      const e4 = idx * 4;
      emissive[e4] = er;
      emissive[e4 + 1] = eg;
      emissive[e4 + 2] = eb;
      emissive[e4 + 3] = 255;
    }
  }

  return {
    normalMap: makeTexture(heightToNormalData(heights, size, 2.2), size),
    roughnessMap: buildGrayTexture(rough, size),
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
      if (kind === 'asphalt') {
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
