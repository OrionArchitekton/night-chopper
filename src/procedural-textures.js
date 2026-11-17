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
  const size = 512;
  const cell = size / 4;
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const emissive = new Uint8Array(size * size * 4);

  const warm = kind === 'citadel' ? [255, 208, 132]
    : kind === 'canal' ? [146, 240, 255]
    : kind === 'snow' || kind === 'glacier' ? [255, 214, 152]
    : kind === 'volcano' || kind === 'wildfire' ? [255, 186, 114]
    : [255, 216, 146];
  const coolGlass = kind === 'canal' ? [38, 86, 108] : [28, 50, 72];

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
        // Siding: crisp corrugated cladding ribs + vertical panel joint
        const seam = Math.abs(lx - 0.5) < 0.018;
        h = (seam ? 0.25 : 0.52) + Math.sin(ly * Math.PI * 24) * 0.24 + grain * 0.5;
        r = seam ? 0.82 : 0.64;
      } else if (tileId === 1) {
        // Brick: staggered masonry mortar grooves with per-brick shade variation
        const brickY = ly * 10;
        const rowI = Math.floor(brickY);
        const brickX = (lx * 5) + (rowI % 2) * 0.5;
        const fy = brickY - rowI, fx = brickX - Math.floor(brickX);
        const mortar = fy < 0.12 || fx < 0.07;
        h = mortar ? 0.20 : 0.74 + hash2(Math.floor(brickX), rowI, 31) * 0.16 + grain;
        r = mortar ? 0.94 : 0.80;
      } else if (tileId === 2) {
        // Architectural cladding panels with chamfered bevel seams
        const seam = Math.abs(lx - 0.5) < 0.024 || Math.abs(ly - 0.5) < 0.024 || lx < 0.032 || lx > 0.968 || ly < 0.032 || ly > 0.968;
        const rivet = (Math.abs(lx - 0.08) < 0.015 || Math.abs(lx - 0.92) < 0.015) && (Math.abs(ly - 0.08) < 0.015 || Math.abs(ly - 0.92) < 0.015);
        h = seam ? 0.24 : rivet ? 0.86 : 0.70 + grain * 0.45;
        r = seam ? 0.86 : rivet ? 0.32 : 0.48;
      } else if (tileId === 3) {
        // Concrete plinth with expansion joints & pitted aggregate
        const seam = Math.abs(ly - 0.5) < 0.02 || lx < 0.025 || lx > 0.975;
        h = (seam ? 0.28 : 0.56) + tileableFbm(lx, ly, 12, 3, 43) * 0.24;
        r = 0.9;
      } else if (tileId === 4) {
        // Standing-seam zinc roof
        const rib = Math.abs((lx * 8) % 1 - 0.5) > 0.43;
        h = rib ? 0.88 : 0.44 + grain * 0.4;
        r = rib ? 0.28 : 0.38;
      } else if (tileId === 5) {
        // Gravel tar roof
        h = 0.45 + tileableFbm(lx, ly, 20, 3, 89) * 0.34;
        r = 0.92;
      } else if (tileId === 6 || tileId === 11) {
        // Shutter / louver slats
        h = 0.28 + Math.abs(Math.sin(ly * Math.PI * 16)) * 0.58;
        r = 0.44;
      } else if (tileId === 8) {
        // Window glass with outer frame, twin mullions & interior sky sheen
        const outer = lx < 0.07 || lx > 0.93 || ly < 0.07 || ly > 0.93;
        const mullion = Math.abs(lx - 0.5) < 0.028 || Math.abs(ly - 0.54) < 0.028;
        const frame = outer || mullion;
        h = frame ? 0.82 : 0.28;
        r = frame ? 0.54 : 0.12;
        if (!frame) {
          const band = 0.58 + 0.36 * Math.sin(ly * Math.PI * 3.0 + lx * 0.8);
          er = Math.round(coolGlass[0] * band);
          eg = Math.round(coolGlass[1] * band);
          eb = Math.round(coolGlass[2] * band);
        }
      } else if (tileId === 9) {
        // Lit interior window with Venetian blind silhouettes, drapes & warm room gradient
        const outer = lx < 0.07 || lx > 0.93 || ly < 0.07 || ly > 0.93;
        const mullion = Math.abs(lx - 0.5) < 0.028 || Math.abs(ly - 0.54) < 0.028;
        const frame = outer || mullion;
        h = frame ? 0.82 : 0.26;
        r = frame ? 0.58 : 0.16;
        if (!frame) {
          const paneSeed = hash2(lx > 0.5 ? 1 : 0, ly > 0.54 ? 1 : 0, 211);
          const blinds = ly > 0.72 ? 0.42 + 0.16 * Math.sin(ly * Math.PI * 34) : 1.0;
          const drape = (lx < 0.18 || lx > 0.82) ? 0.62 : 1.0;
          const glowBoost = (0.72 + paneSeed * 0.36) * blinds * drape;
          er = Math.min(255, Math.round(warm[0] * glowBoost));
          eg = Math.min(255, Math.round(warm[1] * glowBoost));
          eb = Math.min(255, Math.round(warm[2] * glowBoost));
        }
      } else if (tileId === 12) {
        // Entry doorway with warm glazed transom & recessed kickplate
        const transom = ly > 0.72 && ly < 0.88 && lx > 0.16 && lx < 0.84;
        const border = lx < 0.11 || lx > 0.89 || ly > 0.91;
        const kick = ly < 0.12 && !border;
        h = border ? 0.84 : kick ? 0.68 : 0.32;
        r = transom ? 0.16 : kick ? 0.3 : 0.52;
        if (transom) {
          er = Math.round(warm[0] * 0.82);
          eg = Math.round(warm[1] * 0.82);
          eb = Math.round(warm[2] * 0.82);
        }
      } else if (tileId === 13) {
        // Roof fan housing (circular louver blades & shroud ring)
        const dx = lx - 0.5, dy = ly - 0.5, dist = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        h = dist > 0.42 ? 0.84 : dist < 0.12 ? 0.76 : 0.28 + 0.48 * Math.sin(angle * 7 + dist * 6);
        r = 0.40;
      } else {
        // Paint / stripe / hatch / freight doors
        const seam = Math.abs(lx - 0.5) < 0.025 || ly < 0.05 || ly > 0.95;
        h = seam ? 0.32 : 0.62 + grain;
        r = 0.62;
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
    normalMap: makeTexture(heightToNormalData(heights, size, 2.3), size),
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
