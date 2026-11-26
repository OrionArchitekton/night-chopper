import * as THREE from 'three';
import { getMapLayout } from './map-layouts.js';
import { createTerrainSampler } from './terrain-mesh.js';

const TAU = Math.PI * 2;

const FOLIAGE_ATLAS_URLS = {
  albedo: new URL('./textures/atlas/foliage-albedo.webp', import.meta.url).href,
  normal: new URL('./textures/atlas/foliage-normal.webp', import.meta.url).href,
  orm: new URL('./textures/atlas/foliage-orm.webp', import.meta.url).href
};

const FOLIAGE_QUADRANTS = {
  pine: [0, 0],
  palm: [0, 0],
  broadleaf: [1, 0],
  cypress: [0, 1],
  spruce: [1, 1],
  snag: [1, 1]
};

export function shouldRetirePolyhedralTrees(quality = 'high') {
  return quality === 'high' || quality === 'medium';
}

const BIOME_FOLIAGE = {
  harbor: {
    style: 'pine',
    count: 64,
    fullness: 1.0,
    minHeight: 4.1,
    maxHeight: 6.6,
    widthScale: 1.05,
    bark: '#4c3d37',
    palette: ['#326859', '#3f7664', '#4e846e'],
    roughness: 0.84,
    frost: 0,
    ember: 0
  },
  canal: {
    style: 'broadleaf',
    count: 50,
    fullness: 0.92,
    minHeight: 3.7,
    maxHeight: 5.7,
    widthScale: 0.96,
    bark: '#4b413c',
    palette: ['#396c5e', '#487c6a', '#598d77'],
    roughness: 0.80,
    frost: 0,
    ember: 0
  },
  islands: {
    style: 'palm',
    count: 56,
    fullness: 1.06,
    minHeight: 4.4,
    maxHeight: 7.2,
    widthScale: 1.18,
    bark: '#5c4a3c',
    palette: ['#2c6c56', '#3c8064', '#529672'],
    roughness: 0.76,
    frost: 0,
    ember: 0
  },
  canyon: {
    style: 'cypress',
    count: 42,
    fullness: 0.66,
    minHeight: 2.9,
    maxHeight: 4.7,
    widthScale: 0.88,
    bark: '#6b5544',
    palette: ['#6d6d44', '#7e794c', '#5d6542'],
    roughness: 0.90,
    frost: 0,
    ember: 0
  },
  snow: {
    style: 'spruce',
    count: 70,
    fullness: 1.02,
    minHeight: 4.4,
    maxHeight: 7.3,
    widthScale: 0.96,
    bark: '#423937',
    palette: ['#385f58', '#487068', '#568077'],
    roughness: 0.78,
    frost: 0.68,
    ember: 0
  },
  citadel: {
    style: 'cypress',
    count: 62,
    fullness: 0.96,
    minHeight: 4.5,
    maxHeight: 7.5,
    widthScale: 0.74,
    bark: '#5f5243',
    palette: ['#4b6941', '#637c4e', '#76895b'],
    roughness: 0.85,
    frost: 0,
    ember: 0
  },
  rain: {
    style: 'broadleaf',
    count: 74,
    fullness: 1.18,
    minHeight: 4.3,
    maxHeight: 7.1,
    widthScale: 1.16,
    bark: '#393330',
    palette: ['#2f6f52', '#3d805e', '#4d916a'],
    roughness: 0.50,
    frost: 0,
    ember: 0
  },
  wildfire: {
    style: 'snag',
    count: 68,
    fullness: 0.44,
    minHeight: 4.0,
    maxHeight: 6.7,
    widthScale: 0.86,
    bark: '#25201f',
    palette: ['#332c29', '#4a382d', '#5c4130'],
    roughness: 0.94,
    frost: 0,
    ember: 0.85
  },
  glacier: {
    style: 'spruce',
    count: 54,
    fullness: 0.88,
    minHeight: 3.8,
    maxHeight: 6.4,
    widthScale: 0.90,
    bark: '#464a51',
    palette: ['#426970', '#547b82', '#688d92'],
    roughness: 0.72,
    frost: 0.90,
    ember: 0
  },
  volcano: {
    style: 'snag',
    count: 34,
    fullness: 0.36,
    minHeight: 3.4,
    maxHeight: 5.5,
    widthScale: 0.82,
    bark: '#2a2628',
    palette: ['#45413f', '#584e49', '#675349'],
    roughness: 0.93,
    frost: 0,
    ember: 0.45
  }
};

function makeRng(seed = 47) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(x, y, seed = 17) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function segmentDistance(px, pz, x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - x1, pz - z1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  return Math.hypot(px - (x1 + t * dx), pz - (z1 + t * dz));
}

function rectOverlap(x, z, w, d, r, margin = 0) {
  return Math.abs(x - r.x) < w * 0.5 + r.w * 0.5 + margin &&
    Math.abs(z - r.z) < d * 0.5 + r.d * 0.5 + margin;
}

function roadRect(r) {
  return {
    x: r.x,
    z: r.z,
    w: r.axis === 'x' ? r.length : r.width,
    d: r.axis === 'z' ? r.length : r.width
  };
}

function bleedRgbIntoTransparentPixels(rgba, width, height, fallbackRgb) {
  const copy = new Uint8Array(rgba);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (copy[idx + 3] > 8) continue;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      let hits = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const nIdx = (ny * width + nx) * 4;
          if (copy[nIdx + 3] > 28) {
            rSum += copy[nIdx];
            gSum += copy[nIdx + 1];
            bSum += copy[nIdx + 2];
            hits++;
          }
        }
      }
      if (hits > 0) {
        rgba[idx] = Math.round(rSum / hits);
        rgba[idx + 1] = Math.round(gSum / hits);
        rgba[idx + 2] = Math.round(bSum / hits);
      } else {
        rgba[idx] = fallbackRgb[0];
        rgba[idx + 1] = fallbackRgb[1];
        rgba[idx + 2] = fallbackRgb[2];
      }
    }
  }
}

function createProceduralBranchDataTexture(config, size = 128) {
  const data = new Uint8Array(size * size * 4);
  const baseColor = new THREE.Color(config.palette[1] ?? '#45765c');
  const darkColor = new THREE.Color(config.palette[0] ?? '#2b5545');
  const lightColor = new THREE.Color(config.palette[2] ?? '#66947a');
  const barkColor = new THREE.Color(config.bark ?? '#453833');
  const frostColor = new THREE.Color('#e6f6fc');
  const emberColor = new THREE.Color('#ff8833');
  const fallbackRgb = [
    Math.round(baseColor.r * 255),
    Math.round(baseColor.g * 255),
    Math.round(baseColor.b * 255)
  ];

  const twigs = [{ x0: 0.5, y0: 0.04, x1: 0.5, y1: 0.92, r0: 0.032, r1: 0.008 }];
  const levels = config.style === 'cypress' ? 8 : 6;
  for (let i = 0; i < levels; i++) {
    const t = 0.14 + (i / levels) * 0.72;
    const spread = config.style === 'cypress'
      ? (1 - t * 0.65) * 0.22
      : config.style === 'snag'
      ? (0.34 - t * 0.14)
      : (0.40 - t * 0.22);
    const rise = config.style === 'cypress' ? 0.22 : 0.14;
    for (const side of [-1, 1]) {
      const jitter = (hash2(i, side, 41) - 0.5) * 0.04;
      twigs.push({
        x0: 0.5,
        y0: t,
        x1: Math.max(0.08, Math.min(0.92, 0.5 + side * spread + jitter)),
        y1: Math.min(0.96, t + rise + (hash2(side, i, 73) - 0.5) * 0.04),
        r0: 0.017 * (1 - t * 0.45),
        r1: 0.005
      });
    }
  }

  const cTmp = new THREE.Color();
  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const idx = (py * size + px) * 4;
      let barkMask = 0;
      let foliageMask = 0;
      let tipFactor = 0;
      let twigMinDist = 1;

      for (let ti = 0; ti < twigs.length; ti++) {
        const tw = twigs[ti];
        const dx = tw.x1 - tw.x0;
        const dy = tw.y1 - tw.y0;
        const lenSq = dx * dx + dy * dy;
        const proj = Math.max(0, Math.min(1, ((u - tw.x0) * dx + (v - tw.y0) * dy) / lenSq));
        const cx = tw.x0 + dx * proj;
        const cy = tw.y0 + dy * proj;
        const d = Math.hypot(u - cx, v - cy);
        const r = tw.r0 + (tw.r1 - tw.r0) * proj;
        if (d < r) barkMask = Math.max(barkMask, 1 - d / Math.max(1e-4, r));

        if (ti > 0) {
          const lobeRadius = config.style === 'snag'
            ? 0.055 * (1 - proj * 0.35)
            : config.style === 'broadleaf'
            ? 0.115 * (0.55 + 0.45 * Math.sin(proj * Math.PI))
            : config.style === 'cypress'
            ? 0.068 * (0.5 + 0.5 * Math.sin(proj * Math.PI))
            : 0.088 * (0.55 + 0.45 * Math.sin(proj * Math.PI));
          const needleWave = config.style === 'broadleaf'
            ? Math.sin(proj * 18.0 + ti * 1.7) * 0.018
            : Math.sin((u - cx) * 85.0 + (v - cy) * 65.0 + ti) * 0.024;
          const nNoise = hash2(Math.floor(u * 48), Math.floor(v * 48), ti * 13) * 0.022;
          const distNorm = (d + needleWave + nNoise) / Math.max(0.01, lobeRadius);
          if (distNorm < 1) {
            const cov = Math.min(1, (1 - distNorm) * 2.1);
            if (config.style !== 'snag' || proj > 0.45) {
              foliageMask = Math.max(foliageMask, cov);
              tipFactor = Math.max(tipFactor, proj * 0.65 + v * 0.35);
            }
          }
          if (d < twigMinDist) twigMinDist = d;
        }
      }

      const alpha = Math.max(barkMask > 0.25 ? 1 : 0, foliageMask);
      if (alpha <= 0.02) {
        data[idx] = fallbackRgb[0];
        data[idx + 1] = fallbackRgb[1];
        data[idx + 2] = fallbackRgb[2];
        data[idx + 3] = 0;
        continue;
      }

      if (barkMask >= foliageMask * 0.9 && barkMask > 0.25) {
        cTmp.copy(barkColor).multiplyScalar(0.88 + 0.24 * hash2(px, py, 9));
      } else {
        const shade = Math.min(1, Math.max(0, tipFactor * 0.72 + (hash2(px, py, 19) - 0.5) * 0.24));
        cTmp.copy(darkColor).lerp(lightColor, shade);
        if (config.frost > 0) {
          const frostMask = Math.max(0, Math.min(1, (tipFactor - 0.36) * 1.65)) * config.frost;
          cTmp.lerp(frostColor, frostMask);
        }
        if (config.ember > 0) {
          const emberMask = Math.pow(Math.max(0, tipFactor - 0.52) / 0.48, 1.5) * config.ember;
          cTmp.lerp(emberColor, emberMask * 0.85);
        }
      }

      data[idx] = Math.round(Math.min(1, cTmp.r) * 255);
      data[idx + 1] = Math.round(Math.min(1, cTmp.g) * 255);
      data[idx + 2] = Math.round(Math.min(1, cTmp.b) * 255);
      data[idx + 3] = Math.round(Math.min(1, alpha) * 255);
    }
  }

  bleedRgbIntoTransparentPixels(data, size, size, fallbackRgb);
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.name = `foliage-branch-data-${config.style}`;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function createFoliageCardTexture(kind = 'harbor', size = 256) {
  const config = BIOME_FOLIAGE[kind] ?? BIOME_FOLIAGE.harbor;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return createProceduralBranchDataTexture(config, Math.min(128, size));
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) {
    return createProceduralBranchDataTexture(config, Math.min(128, size));
  }

  ctx.clearRect(0, 0, size, size);
  const rand = makeRng(kind.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 109));
  const darkCol = new THREE.Color(config.palette[0]);
  const midCol = new THREE.Color(config.palette[1]);
  const lightCol = new THREE.Color(config.palette[2]);

  // Draw central twig & branching lateral shoots
  ctx.lineCap = 'round';
  ctx.strokeStyle = config.bark;
  ctx.lineWidth = size * 0.042;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.96);
  ctx.quadraticCurveTo(size * 0.49, size * 0.54, size * 0.5, size * 0.08);
  ctx.stroke();

  const boughs = [];
  const levels = config.style === 'cypress' ? 9 : 6;
  for (let i = 0; i < levels; i++) {
    const t = 0.14 + (i / levels) * 0.72;
    const y0 = size * (1 - t);
    const spread = config.style === 'cypress'
      ? (1 - t * 0.65) * 0.24 * size
      : config.style === 'snag'
      ? (0.36 - t * 0.16) * size
      : (0.42 - t * 0.23) * size;
    const rise = (config.style === 'cypress' ? 0.22 : 0.15) * size;
    for (const side of [-1, 1]) {
      const x1 = size * 0.5 + side * spread * (0.85 + rand() * 0.25);
      const y1 = Math.max(size * 0.05, y0 - rise * (0.8 + rand() * 0.4));
      boughs.push({ x0: size * 0.5, y0, x1, y1, t, side });
      ctx.strokeStyle = config.bark;
      ctx.lineWidth = Math.max(1.5, size * 0.022 * (1 - t * 0.5));
      ctx.beginPath();
      ctx.moveTo(size * 0.5, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }

  const cWork = new THREE.Color();
  const cssColor = (c, a = 1) => `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;

  for (const b of boughs) {
    const steps = config.style === 'snag' ? 4 : config.style === 'broadleaf' ? 7 : 10;
    for (let s = 0; s < steps; s++) {
      const p = (s + 0.5) / steps;
      if (config.style === 'snag' && p < 0.48 && rand() > 0.35) continue;
      const cx = b.x0 + (b.x1 - b.x0) * p;
      const cy = b.y0 + (b.y1 - b.y0) * p;
      const toneT = Math.min(1, b.t * 0.55 + p * 0.45);
      cWork.copy(darkCol).lerp(lightCol, toneT * 0.85 + rand() * 0.15);

      if (config.style === 'broadleaf') {
        const angle = Math.atan2(b.y1 - b.y0, b.x1 - b.x0) + (rand() - 0.5) * 1.1;
        const rx = size * (0.042 + 0.024 * (1 - toneT * 0.4));
        const ry = rx * 0.62;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(angle);
        ctx.fillStyle = cssColor(cWork);
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = cssColor(cWork.clone().lerp(lightCol, 0.4), 0.7);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-rx * 0.7, 0);
        ctx.lineTo(rx * 0.75, 0);
        ctx.stroke();
        ctx.restore();
      } else {
        const needles = config.style === 'snag' ? 5 : 9;
        const baseAngle = Math.atan2(b.y1 - b.y0, b.x1 - b.x0);
        const len = size * (config.style === 'cypress' ? 0.065 : config.style === 'snag' ? 0.05 : 0.088) * (1.15 - p * 0.35);
        for (let n = 0; n < needles; n++) {
          const na = baseAngle + ((n / (needles - 1)) - 0.5) * 1.45 + (rand() - 0.5) * 0.15;
          const nCol = cWork.clone().lerp(midCol, rand() * 0.35);
          if (config.frost > 0 && p > 0.45 && rand() < config.frost) {
            nCol.lerp(new THREE.Color('#e6f6fc'), 0.75);
          }
          if (config.ember > 0 && p > 0.68 && rand() < config.ember) {
            nCol.lerp(new THREE.Color('#ff8432'), 0.85);
          }
          ctx.strokeStyle = cssColor(nCol);
          ctx.lineWidth = Math.max(1.2, size * 0.011);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(na) * len, cy + Math.sin(na) * len);
          ctx.stroke();
        }
      }
    }
  }

  // Dilate RGB into alpha=0 pixels to prevent dark bilinear halos under alphaToCoverage
  const img = ctx.getImageData(0, 0, size, size);
  bleedRgbIntoTransparentPixels(img.data, size, size, [
    Math.round(midCol.r * 255),
    Math.round(midCol.g * 255),
    Math.round(midCol.b * 255)
  ]);
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.name = `foliage-branch-canvas-${config.style}`;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function appendTaperedLimb(out, p0, p1, r0, r1, sides, c0, c1) {
  const start = new THREE.Vector3(...p0);
  const end = new THREE.Vector3(...p1);
  const dir = end.clone().sub(start);
  const len = dir.length();
  if (len < 1e-4) return;
  dir.normalize();
  const ref = Math.abs(dir.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3().crossVectors(ref, dir).normalize();
  const bitangent = new THREE.Vector3().crossVectors(dir, tangent).normalize();

  const rings = [];
  for (let ring = 0; ring <= 1; ring++) {
    const center = ring === 0 ? start : end;
    const rad = ring === 0 ? r0 : r1;
    const col = ring === 0 ? c0 : c1;
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * TAU;
      const nx = Math.cos(a) * tangent.x + Math.sin(a) * bitangent.x;
      const ny = Math.cos(a) * tangent.y + Math.sin(a) * bitangent.y;
      const nz = Math.cos(a) * tangent.z + Math.sin(a) * bitangent.z;
      pts.push({
        pos: [center.x + nx * rad, center.y + ny * rad, center.z + nz * rad],
        norm: [nx, ny, nz],
        col
      });
    }
    rings.push(pts);
  }
  const [aRing, bRing] = rings;
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const a0 = aRing[i];
    const a1 = aRing[j];
    const b0 = bRing[i];
    const b1 = bRing[j];
    const pushV = v => {
      out.positions.push(...v.pos);
      out.normals.push(...v.norm);
      out.colors.push(...v.col);
    };
    pushV(a0); pushV(b0); pushV(b1);
    pushV(a0); pushV(b1); pushV(a1);
  }
}

function createBranchingTrunkGeometry(style = 'pine') {
  const out = { positions: [], normals: [], colors: [] };
  const cRoot = [0.68, 0.64, 0.60];
  const cMid = [0.88, 0.84, 0.80];
  const cTip = style === 'snag' ? [0.48, 0.42, 0.40] : [0.98, 0.95, 0.90];
  const cEmber = [1.0, 0.72, 0.42];

  //Segmented tapered main trunk with subtle natural sway
  const spine = style === 'palm'
    ? [
        [0, 0.0, 0, 0.105, cRoot],
        [0.032, 0.24, 0.012, 0.072, cMid],
        [0.048, 0.52, -0.008, 0.056, cMid],
        [0.022, 0.76, -0.014, 0.046, cTip],
        [0, 0.90, 0, 0.052, cTip]
      ]
    : [
        [0, 0.0, 0, 0.115, cRoot],
        [0.01, 0.22, -0.005, 0.068, cMid],
        [-0.012, 0.48, 0.01, 0.048, cMid],
        [0.008, 0.74, -0.006, 0.030, cTip],
        [0, 0.94, 0, 0.012, cTip]
      ];
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    appendTaperedLimb(out, a.slice(0, 3), b.slice(0, 3), a[3], b[3], 6, a[4], b[4]);
  }

  // Primary branching limbs reaching into the foliage crown
  const branchCount = style === 'palm' ? 6 : style === 'snag' ? 6 : 5;
  for (let i = 0; i < branchCount; i++) {
    const t = style === 'palm' ? 0.86 : (0.34 + (i / branchCount) * 0.46);
    const yaw = style === 'palm' ? (i * TAU) / branchCount : (i * 2.399963 + 0.4);
    const reach = style === 'palm' ? 0.22 : style === 'cypress' ? 0.16 : (0.36 - (t - 0.34) * 0.28);
    const rise = style === 'palm' ? 0.06 : style === 'cypress' ? 0.22 : 0.14;
    const p0 = [0, t, 0];
    const p1 = [Math.cos(yaw) * reach, t + rise, Math.sin(yaw) * reach];
    const endCol = style === 'snag' && i % 2 === 0 ? cEmber : cTip;
    appendTaperedLimb(out, p0, p1, 0.034 * (1 - t * 0.35), 0.010, 5, cMid, endCol);

    if (style === 'snag' || style === 'broadleaf') {
      const forkYaw = yaw + (i % 2 ? 0.62 : -0.62);
      const p2 = [
        p1[0] + Math.cos(forkYaw) * reach * 0.52,
        p1[1] + rise * 0.65,
        p1[2] + Math.sin(forkYaw) * reach * 0.52
      ];
      appendTaperedLimb(out, p1, p2, 0.014, 0.006, 4, cTip, endCol);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function appendCamberedCard(out, center, yaw, pitch, width, height, camber, innerColor, outerColor) {
  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch);
  const rot = qYaw.multiply(qPitch);
  const origin = new THREE.Vector3(...center);

  // 2x2 subdivided card gives subtle 3D branch camber from every flight angle
  const cols = 2;
  const rows = 2;
  const grid = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = c / cols;
      const lx = (u - 0.5) * width;
      const ly = v * height;
      const arch = (1 - Math.abs(u - 0.5) * 2) * camber * Math.sin(v * Math.PI * 0.85);
      p.set(lx, ly, arch).applyQuaternion(rot).add(origin);
      n.set(-(u - 0.5) * 0.35, 0.45, 0.82).normalize().applyQuaternion(rot);
      const col = [
        innerColor[0] + (outerColor[0] - innerColor[0]) * v,
        innerColor[1] + (outerColor[1] - innerColor[1]) * v,
        innerColor[2] + (outerColor[2] - innerColor[2]) * v
      ];
      grid.push({ pos: [p.x, p.y, p.z], norm: [n.x, n.y, n.z], uv: [u, v], col });
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i00 = r * (cols + 1) + c;
      const i10 = i00 + 1;
      const i01 = i00 + (cols + 1);
      const i11 = i01 + 1;
      const pushV = v => {
        out.positions.push(...v.pos);
        out.normals.push(...v.norm);
        out.uvs.push(...v.uv);
        out.colors.push(...v.col);
      };
      pushV(grid[i00]); pushV(grid[i10]); pushV(grid[i11]);
      pushV(grid[i00]); pushV(grid[i11]); pushV(grid[i01]);
    }
  }
}

function createFoliageCardsGeometry(config) {
  const out = { positions: [], normals: [], uvs: [], colors: [] };
  const inner = [0.64, 0.66, 0.64];
  const outer = config.ember > 0 ? [1.05, 0.94, 0.88] : [1.02, 1.04, 1.0];
  const f = config.fullness;

  if (config.style === 'palm') {
    for (let i = 0; i < 8; i++) {
      const yaw = (i * TAU) / 8;
      const pitch = i % 2 === 0 ? 1.18 : 1.04;
      appendCamberedCard(out, [0, 0.84, 0], yaw, pitch, 0.48 * f, 0.78 * f, 0.16, inner, outer);
    }
    for (let i = 0; i < 4; i++) {
      const yaw = (i * TAU) / 4 + 0.39;
      appendCamberedCard(out, [0, 0.89, 0], yaw, 0.68, 0.38 * f, 0.54 * f, 0.11, inner, outer);
    }
  } else if (config.style === 'cypress') {
    for (let i = 0; i < 3; i++) {
      const yaw = (i * Math.PI) / 3;
      appendCamberedCard(out, [0, 0.22, 0], yaw, 0, 0.56 * f, 0.84, 0.08, inner, outer);
    }
    for (let i = 0; i < 3; i++) {
      const yaw = (i * TAU) / 3 + 0.35;
      appendCamberedCard(out, [0, 0.42, 0], yaw, 0.42, 0.44 * f, 0.46, 0.06, inner, outer);
    }
  } else if (config.style === 'snag') {
    appendCamberedCard(out, [0, 0.36, 0], 0.2, 0.14, 0.72 * f, 0.56, 0.09, inner, outer);
    appendCamberedCard(out, [0, 0.42, 0], Math.PI / 2 + 0.4, -0.16, 0.66 * f, 0.52, 0.08, inner, outer);
    appendCamberedCard(out, [0, 0.56, 0], 1.9, 1.05, 0.62 * f, 0.44, 0.07, inner, outer);
  } else if (config.style === 'broadleaf') {
    for (let i = 0; i < 3; i++) {
      const yaw = (i * Math.PI) / 3;
      appendCamberedCard(out, [0, 0.32, 0], yaw, 0, 0.96 * f, 0.72, 0.12, inner, outer);
    }
    // Tilted upper canopy umbrellas read lush from elevated chase view
    for (let i = 0; i < 4; i++) {
      const yaw = (i * TAU) / 4 + 0.35;
      const tierY = i % 2 === 0 ? 0.50 : 0.68;
      appendCamberedCard(out, [0, tierY, 0], yaw, 0.98, 0.82 * f, 0.56, 0.10, inner, outer);
    }
  } else {
    // Pine / Spruce: crossed vertical spire cards + tiered drooping whorl boughs
    for (let i = 0; i < 3; i++) {
      const yaw = (i * Math.PI) / 3;
      appendCamberedCard(out, [0, 0.26, 0], yaw, 0, 0.94 * f, 0.78, 0.10, inner, outer);
    }
    const tiers = [
      { y: 0.34, width: 0.86 * f, length: 0.54 * f, pitch: 1.18 },
      { y: 0.55, width: 0.68 * f, length: 0.44 * f, pitch: 1.12 },
      { y: 0.75, width: 0.46 * f, length: 0.32 * f, pitch: 1.02 }
    ];
    tiers.forEach((tier, tIdx) => {
      for (let i = 0; i < 3; i++) {
        const yaw = (i * TAU) / 3 + tIdx * 0.72;
        appendCamberedCard(out, [0, tier.y, 0], yaw, tier.pitch, tier.width, tier.length, 0.07, inner, outer);
      }
    });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.colors, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function attachFoliageWindAndWash(material, tag, uniforms, { frost = 0, ember = 0, isCard = false } = {}) {
  const prevKey = material.customProgramCacheKey?.bind(material);
  const prevCompile = material.onBeforeCompile?.bind(material);
  material.customProgramCacheKey = () => (prevKey ? prevKey() + '|' : '') + `nc-foliage-cards-${tag}-v2`;
  material.onBeforeCompile = (shader, renderer) => {
    prevCompile?.(shader, renderer);
    if (!shader.uniforms) shader.uniforms = {};
    shader.uniforms.uWashPos = uniforms.uWashPos;
    shader.uniforms.uWashPower = uniforms.uWashPower;
    shader.uniforms.uWindVec = uniforms.uWindVec;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uSwayAmp = uniforms.uSwayAmp;

    const vertexDecl = [
      'uniform vec3 uWashPos;',
      'uniform float uWashPower;',
      'uniform vec2 uWindVec;',
      'uniform float uTime;',
      'uniform float uSwayAmp;',
      isCard ? 'varying vec2 vFoliageCardUv;\nvarying float vFoliageWorldNormalY;' : ''
    ].filter(Boolean).join('\n') + '\n';

    const beginAnchor = '#include <begin_vertex>';
    if (shader.vertexShader.includes(beginAnchor)) {
      shader.vertexShader = vertexDecl + shader.vertexShader.replace(beginAnchor, `${beginAnchor}
        ${isCard ? 'vFoliageCardUv = uv;' : ''}
        vec3 fInstOrigin = vec3(0.0);
        vec3 fCol0 = vec3(1.0, 0.0, 0.0);
        vec3 fCol1 = vec3(0.0, 1.0, 0.0);
        vec3 fCol2 = vec3(0.0, 0.0, 1.0);
        #ifdef USE_INSTANCING
          fCol0 = instanceMatrix[0].xyz;
          fCol1 = instanceMatrix[1].xyz;
          fCol2 = instanceMatrix[2].xyz;
          fInstOrigin = instanceMatrix[3].xyz;
        #endif
        ${isCard ? `vec3 fWorldNorm = normalize(mat3(modelMatrix) * normalize(fCol0 * objectNormal.x + fCol1 * objectNormal.y + fCol2 * objectNormal.z));
        vFoliageWorldNormalY = fWorldNorm.y;` : ''}
        vec4 fWorldV = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          fWorldV = instanceMatrix * fWorldV;
        #endif
        fWorldV = modelMatrix * fWorldV;
        float fHeightFrac = clamp(transformed.y, 0.0, 1.15);
        float fBend = fHeightFrac * fHeightFrac;
        float fPhase = fInstOrigin.x * 0.29 + fInstOrigin.z * 0.23;
        float fWindMag = length(uWindVec);
        vec2 fWindDir = fWindMag > 0.001 ? (uWindVec / fWindMag) : vec2(0.76, 0.65);
        float fGust = sin(uTime * 1.6 + fPhase) * 0.6 + sin(uTime * 3.1 + fPhase * 1.7 + fWorldV.x * 0.45) * 0.32;
        float fFlutter = sin(uTime * 4.8 + fPhase * 2.1 + transformed.y * 5.2 + transformed.z * 3.7) * 0.065;
        float fTipSway = sin(uTime * 2.4 + fPhase * 1.3 + transformed.x * 2.9) * 0.045;
        vec2 fWorldPush = (
          fWindDir * ((0.16 + fWindMag * 0.24) * fGust) * fBend +
          vec2(fFlutter + fTipSway, (-fFlutter + fTipSway * 0.65) * 0.72) * (0.4 + fWindMag * 0.35) * fHeightFrac
        ) * uSwayAmp;
        float fDropY = 0.0;
        vec2 fToVert = fWorldV.xz - uWashPos.xz;
        float fDist = length(fToVert);
        float fAltGap = max(0.0, uWashPos.y - fInstOrigin.y);
        float fAltWeight = 1.0 - smoothstep(10.0, 34.0, fAltGap);
        if (uWashPower > 0.001 && fDist < 22.0 && fAltWeight > 0.001) {
          vec2 fRadial = fDist > 0.08 ? (fToVert / fDist) : normalize(vec2(sin(fPhase) + 0.1, cos(fPhase) + 0.1));
          float fWashFalloff = (1.0 - smoothstep(1.5, 22.0, fDist)) * fAltWeight * uWashPower;
          float fRotorPulse = 1.0 + 0.22 * sin(uTime * 18.0 + fPhase * 2.9 + fDist * 0.75);
          float fWashPush = fWashFalloff * 1.75 * fRotorPulse * fBend;
          fWorldPush += fRadial * fWashPush;
          fDropY -= fWashPush * 0.24;
        }
        vec3 fWorldDelta = vec3(fWorldPush.x, fDropY, fWorldPush.y);
        transformed.x += dot(fWorldDelta, fCol0) / max(0.0001, dot(fCol0, fCol0));
        transformed.y += dot(fWorldDelta, fCol1) / max(0.0001, dot(fCol1, fCol1));
        transformed.z += dot(fWorldDelta, fCol2) / max(0.0001, dot(fCol2, fCol2));
      `);
    }

    if (isCard && (frost > 0 || ember > 0) && shader.fragmentShader.includes('#include <emissivemap_fragment>')) {
      shader.fragmentShader = `uniform float uTime;\nvarying vec2 vFoliageCardUv;\nvarying float vFoliageWorldNormalY;\n` +
        shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          ${frost > 0 ? `float fUpwardSnow = smoothstep(0.14, 0.78, abs(vFoliageWorldNormalY));
          float fFrostRim = clamp(smoothstep(0.36, 0.94, vFoliageCardUv.y) * (0.45 + 0.55 * fUpwardSnow) + fUpwardSnow * 0.28, 0.0, 1.0) * ${frost.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.95, 1.0), fFrostRim * 0.68);` : ''}
          ${ember > 0 ? `float fEmberTip = pow(smoothstep(0.68, 1.0, vFoliageCardUv.y), 1.6) * ${ember.toFixed(2)};
          float fEmberGlow = 0.65 + 0.35 * sin(uTime * 4.2 + vFoliageCardUv.x * 14.0);
          totalEmissiveRadiance += vec3(1.0, 0.38, 0.08) * fEmberTip * fEmberGlow * 1.35;` : ''}
        `);
    }
  };
}

function collectPlacements(world, mission, config) {
  const kind = mission?.mapKind ?? world?.mapKind ?? 'harbor';
  const base = mission?.base ?? world?.base ?? { x: -68, z: 52, y: 1.5 };
  const sites = mission?.sites ?? [];
  const obstacles = world?.obstacles ?? [];
  const layout = getMapLayout(kind, base);
  const sampler = createTerrainSampler({ ...mission, mapKind: kind, base, sites }, obstacles);
  const rand = makeRng((mission?.seed ?? 47) + 4129);
  const roads = layout.roads.map(roadRect);
  const paths = layout.paths ?? [];

  const movingLanes = [];
  for (const s of sites) {
    const p = s.platform?.path;
    if (!p?.length) continue;
    const segs = s.platform.loop ? p.length : p.length - 1;
    for (let i = 0; i < segs; i++) {
      movingLanes.push([p[i], p[(i + 1) % p.length]]);
    }
  }

  const placements = [];
  const target = config.count;
  const denseUrban = kind === 'canal' || kind === 'harbor';
  const roadPad = denseUrban ? 1.8 : 3.2;
  const obsPad = denseUrban ? 1.4 : 2.6;
  const minSpacing = denseUrban ? 3.2 : 4.6;
  const minPadD = denseUrban ? 1.0 : 2.2;
  const maxAttempts = target * (denseUrban ? 45 : 18);
  for (let i = 0; i < maxAttempts && placements.length < target; i++) {
    const x = -96 + rand() * 192;
    const z = -80 + rand() * 156;
    if (!layout.land.some(l => !['carrier', 'platform'].includes(l.style) && rectOverlap(x, z, 2.6, 2.6, l, -1.6))) {
      continue;
    }
    if (Math.hypot(x - base.x, z - base.z) < 21) continue;
    if (sites.some(s => Math.hypot(x - s.x, z - s.z) < 12.5)) continue;
    if (movingLanes.some(([a, b]) => segmentDistance(x, z, a.x, a.z, b.x, b.z) < 14.0)) continue;
    if (roads.some(r => rectOverlap(x, z, 2.6, 2.6, r, roadPad))) continue;
    if (paths.some(p => segmentDistance(x, z, p.x1, p.z1, p.x2, p.z2) < (p.width ?? 5) * 0.5 + 3.0)) continue;
    if (layout.rail) {
      const railDist = layout.rail.axis === 'z' ? Math.abs(x - layout.rail.x) : Math.abs(z - layout.rail.z);
      if (railDist < 8.0) continue;
    }
    if (kind === 'volcano' && Math.hypot(x, z + 8) < 31) continue;
    if (obstacles.some(o => rectOverlap(x, z, 2.2, 2.2, o, obsPad))) continue;
    if (placements.some(p => Math.hypot(p.x - x, p.z - z) < minSpacing)) continue;

    const sample = sampler.sample(x, z);
    if (sample.dLand > -1.4 || sample.dPad < minPadD) continue;

    const baseH = (config.minHeight + config.maxHeight) * 0.5;
    const scaleJitter = 0.75 + rand() * 0.60;
    const h = baseH * scaleJitter;
    const w = h * 0.56 * config.widthScale * (0.82 + rand() * 0.36);
    const tone = config.palette[Math.floor(rand() * config.palette.length)];
    const hueShift = (rand() - 0.5) * 0.06;
    const satShift = (rand() - 0.5) * 0.08;
    const lumShift = (rand() - 0.5) * 0.09;
    placements.push({
      x,
      y: sample.y - 0.08,
      z,
      ry: rand() * TAU,
      tiltX: (rand() - 0.5) * 0.06,
      tiltZ: (rand() - 0.5) * 0.06,
      height: h,
      width: w,
      tone,
      hueShift,
      satShift,
      lumShift
    });
  }
  return placements;
}

export function createFoliageCardCanopy(world = {}, mission = {}, options = {}) {
  const kind = mission?.mapKind ?? world?.mapKind ?? world?.group?.userData?.mapKind ?? 'harbor';
  const config = BIOME_FOLIAGE[kind] ?? BIOME_FOLIAGE.harbor;
  const compatOption = Boolean(options?.compatibility);
  const initialQuality = options?.quality ?? 'high';
  const createImage = options?.createImage;
  const quadrant = FOLIAGE_QUADRANTS[config.style] ?? FOLIAGE_QUADRANTS.pine;

  const root = new THREE.Group();
  root.name = `foliage-card-canopy-${kind}`;

  const uniforms = {
    uWashPos: { value: new THREE.Vector3(0, -999, 0) },
    uWashPower: { value: 0 },
    uWindVec: { value: new THREE.Vector2(0.8, 0.35) },
    uTime: { value: 0 },
    uSwayAmp: { value: 1 }
  };

  const cardTexture = createFoliageCardTexture(kind, 256);
  const trunkGeo = createBranchingTrunkGeometry(config.style);
  const cardsGeo = createFoliageCardsGeometry(config);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: config.bark,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02
  });
  attachFoliageWindAndWash(trunkMat, `trunk-${kind}`, uniforms, { isCard: false });

  const cardsMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    map: cardTexture,
    alphaTest: 0.35,
    alphaToCoverage: true,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: config.roughness,
    metalness: 0.0
  });
  attachFoliageWindAndWash(cardsMat, `cards-${kind}`, uniforms, {
    frost: config.frost,
    ember: config.ember,
    isCard: true
  });

  const placements = collectPlacements(world, mission, config);
  const capacity = Math.max(1, placements.length);

  const trunksMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, capacity);
  trunksMesh.name = 'foliage-trunks';
  trunksMesh.castShadow = true;
  trunksMesh.receiveShadow = true;

  const cardsMesh = new THREE.InstancedMesh(cardsGeo, cardsMat, capacity);
  cardsMesh.name = 'foliage-cards';
  cardsMesh.castShadow = true;
  cardsMesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const cInstance = new THREE.Color();
  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.tiltX, p.ry, p.tiltZ);
    dummy.scale.set(p.width, p.height, p.width);
    dummy.updateMatrix();
    trunksMesh.setMatrixAt(i, dummy.matrix);
    cardsMesh.setMatrixAt(i, dummy.matrix);
    cInstance.set(p.tone);
    if (p.hueShift || p.satShift || p.lumShift) {
      cInstance.offsetHSL(p.hueShift || 0, p.satShift || 0, p.lumShift || 0);
    }
    cardsMesh.setColorAt(i, cInstance);
  }
  trunksMesh.count = placements.length;
  cardsMesh.count = placements.length;
  trunksMesh.instanceMatrix.needsUpdate = true;
  cardsMesh.instanceMatrix.needsUpdate = true;
  if (cardsMesh.instanceColor) cardsMesh.instanceColor.needsUpdate = true;
  trunksMesh.computeBoundingSphere();
  cardsMesh.computeBoundingSphere();

  root.add(trunksMesh, cardsMesh);
  if (compatOption || placements.length === 0) {
    root.visible = false;
  }

  let disposed = false;
  const fullCount = placements.length;
  const atlasTextures = [];
  const atlasImages = [];
  let settleAtlas = null;
  let atlasSettled = false;
  let atlasStatus = 'fallback';
  const finishAtlas = ok => {
    if (atlasSettled) return;
    atlasSettled = true;
    if (!disposed) {
      atlasStatus = ok ? 'ready' : 'fallback';
      root.userData.atlasStatus = atlasStatus;
    }
    settleAtlas?.(ok);
    settleAtlas = null;
  };
  const atlasReady = new Promise(resolve => { settleAtlas = resolve; });

  function configureQuadrantTexture(img, colorSpace, label) {
    const tex = new THREE.Texture(img);
    tex.name = `foliage-atlas-${label}-${config.style}`;
    tex.colorSpace = colorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    const inset = 0.004;
    tex.repeat.set(0.5 - inset * 2, 0.5 - inset * 2);
    tex.offset.set(quadrant[0] * 0.5 + inset, (1 - quadrant[1]) * 0.5 + inset);
    tex.needsUpdate = true;
    return tex;
  }

  const shouldLoadAtlas = !compatOption && initialQuality !== 'low' && initialQuality !== 'compatibility'
    && (Boolean(createImage) || typeof Image !== 'undefined');

  if (!shouldLoadAtlas) {
    finishAtlas(false);
  } else {
    atlasStatus = 'loading';
    const channels = ['albedo', 'normal', 'orm'];
    const imgs = {};
    let loadedCount = 0;
    for (const ch of channels) {
      if (disposed || atlasSettled) break;
      let img;
      try {
        img = createImage ? createImage(FOLIAGE_ATLAS_URLS[ch], ch, config.style) : new Image();
      } catch {
        finishAtlas(false);
        break;
      }
      imgs[ch] = img;
      atlasImages.push(img);
      img.onload = () => {
        if (disposed || atlasSettled) return;
        loadedCount++;
        if (loadedCount < channels.length) return;
        const albedoTex = configureQuadrantTexture(imgs.albedo, THREE.SRGBColorSpace, 'albedo');
        const normalTex = configureQuadrantTexture(imgs.normal, THREE.NoColorSpace, 'normal');
        const ormTex = configureQuadrantTexture(imgs.orm, THREE.NoColorSpace, 'orm');
        atlasTextures.push(albedoTex, normalTex, ormTex);
        cardsMat.map = albedoTex;
        cardsMat.normalMap = normalTex;
        cardsMat.normalScale = new THREE.Vector2(0.75, 0.75);
        cardsMat.roughnessMap = ormTex;
        cardsMat.aoMap = ormTex;
        cardsMat.aoMapIntensity = 0.75;
        cardsMat.needsUpdate = true;
        finishAtlas(true);
      };
      img.onerror = () => {
        for (const c of Object.keys(imgs)) {
          imgs[c].onload = null;
          imgs[c].onerror = null;
        }
        finishAtlas(false);
      };
      img.src = FOLIAGE_ATLAS_URLS[ch];
    }
  }

  function update(
    time = 0,
    washX = 0,
    washY = -999,
    washZ = 0,
    washPower = 0,
    windX = 0,
    windZ = 0,
    quality = 'high',
    reduceMotion = false
  ) {
    if (disposed) return;
    const isHidden = compatOption || quality === 'low' || quality === 'compatibility' || fullCount === 0;
    uniforms.uSwayAmp.value = (reduceMotion || quality === 'low' || quality === 'compatibility')
      ? 0
      : (quality === 'medium' || quality === 'reduced')
      ? 0.78
      : 1;
    root.visible = !isHidden;
    trunksMesh.visible = !isHidden;
    cardsMesh.visible = !isHidden;
    if (isHidden) return;

    const targetCount = quality === 'reduced'
      ? Math.max(1, Math.round(fullCount * 0.65))
      : quality === 'medium'
      ? Math.max(1, Math.round(fullCount * 0.85))
      : fullCount;
    if (trunksMesh.count !== targetCount) {
      trunksMesh.count = targetCount;
      cardsMesh.count = targetCount;
    }

    if (reduceMotion) {
      uniforms.uTime.value = 0;
      uniforms.uWashPower.value = 0;
      uniforms.uWindVec.value.set(0, 0);
      uniforms.uSwayAmp.value = 0;
      return;
    }

    uniforms.uTime.value = Number.isFinite(time) ? time : 0;
    uniforms.uWashPos.value.set(
      Number.isFinite(washX) ? washX : 0,
      Number.isFinite(washY) ? washY : -999,
      Number.isFinite(washZ) ? washZ : 0
    );
    uniforms.uWashPower.value = Math.max(0, Number.isFinite(washPower) ? washPower : 0);
    uniforms.uWindVec.value.set(
      Number.isFinite(windX) ? windX : 0,
      Number.isFinite(windZ) ? windZ : 0
    );
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    finishAtlas(false);
    atlasStatus = 'disposed';
    root.userData.atlasStatus = 'disposed';
    for (const img of atlasImages) {
      img.onload = null;
      img.onerror = null;
    }
    atlasImages.length = 0;
    trunksMesh.dispose();
    cardsMesh.dispose();
    trunkGeo.dispose();
    cardsGeo.dispose();
    trunkMat.dispose();
    cardsMat.dispose();
    cardTexture.dispose();
    for (const tex of atlasTextures) tex.dispose();
    atlasTextures.length = 0;
    root.clear();
    root.removeFromParent();
  }

  root.update = update;
  root.dispose = dispose;
  root.trunks = trunksMesh;
  root.cards = cardsMesh;
  root.uniforms = uniforms;

  root.userData = {
    biome: kind,
    foliageStyle: config.style,
    trunks: trunksMesh,
    cards: cardsMesh,
    uniforms,
    atlasStatus,
    atlasReady,
    atlasQuadrant: quadrant,
    update,
    dispose
  };

  return root;
}
