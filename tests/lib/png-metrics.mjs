// Zero-dependency PNG decoder, 64-bit dHash perceptual hash, luminance/chroma percentiles,
// and horizontal scanline stripe detector for Layer 3/4 visual regression gates.
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

export function decodePngRgba(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG buffer signature');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  while (offset + 8 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > buf.length) break;

    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
    } else if (type === 'IDAT') {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height) throw new Error('PNG missing IHDR dimensions');
  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth} interlace=${interlace}`);
  }
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : colorType === 4 ? 2 : 0;
  if (!channels) throw new Error(`Unsupported PNG colorType=${colorType}`);

  const raw = inflateSync(Buffer.concat(idatChunks));
  const stride = width * channels;
  const expectedLen = height * (1 + stride);
  if (raw.length < expectedLen) {
    throw new Error(`Short inflated PNG data: got ${raw.length}, expected ${expectedLen}`);
  }

  const recon = new Uint8Array(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (1 + stride)];
    const srcRow = y * (1 + stride) + 1;
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const byte = raw[srcRow + x];
      const a = x >= channels ? recon[dstRow + x - channels] : 0;
      const b = y > 0 ? recon[prevRow + x] : 0;
      const c = y > 0 && x >= channels ? recon[prevRow + x - channels] : 0;
      let val = byte;
      if (filter === 1) val = (byte + a) & 0xff;
      else if (filter === 2) val = (byte + b) & 0xff;
      else if (filter === 3) val = (byte + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(a, b, c)) & 0xff;
      else if (filter !== 0) throw new Error(`Unknown PNG scanline filter=${filter}`);
      recon[dstRow + x] = val;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const s = i * channels;
    const d = i * 4;
    if (channels === 4) {
      rgba[d] = recon[s];
      rgba[d + 1] = recon[s + 1];
      rgba[d + 2] = recon[s + 2];
      rgba[d + 3] = recon[s + 3];
    } else if (channels === 3) {
      rgba[d] = recon[s];
      rgba[d + 1] = recon[s + 1];
      rgba[d + 2] = recon[s + 2];
      rgba[d + 3] = 255;
    } else if (channels === 2) {
      rgba[d] = rgba[d + 1] = rgba[d + 2] = recon[s];
      rgba[d + 3] = recon[s + 1];
    } else {
      rgba[d] = rgba[d + 1] = rgba[d + 2] = recon[s];
      rgba[d + 3] = 255;
    }
  }

  return { width, height, rgba };
}

export function computeDHash64(lumGrid, width, height) {
  // Sample 9 columns x 8 rows box-averaged luminance, compare col[x] > col[x+1]
  const grid = new Float64Array(9 * 8);
  for (let gy = 0; gy < 8; gy++) {
    const y0 = Math.floor((gy * height) / 8);
    const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * height) / 8));
    for (let gx = 0; gx < 9; gx++) {
      const x0 = Math.floor((gx * width) / 9);
      const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * width) / 9));
      let sum = 0;
      let count = 0;
      for (let y = y0; y < y1; y++) {
        const rowOff = y * width;
        for (let x = x0; x < x1; x++) {
          sum += lumGrid[rowOff + x];
          count++;
        }
      }
      grid[gy * 9 + gx] = count > 0 ? sum / count : 0;
    }
  }
  let bits = 0n;
  for (let gy = 0; gy < 8; gy++) {
    for (let gx = 0; gx < 8; gx++) {
      bits <<= 1n;
      if (grid[gy * 9 + gx] > grid[gy * 9 + gx + 1]) bits |= 1n;
    }
  }
  return bits.toString(16).padStart(16, '0');
}

export function hammingDistanceHex64(hexA, hexB) {
  let x = BigInt('0x' + hexA) ^ BigInt('0x' + hexB);
  let dist = 0;
  while (x > 0n) {
    dist += Number(x & 1n);
    x >>= 1n;
  }
  return dist;
}

export function computeImageMetrics(pngBuffer) {
  const sha256 = createHash('sha256').update(pngBuffer).digest('hex');
  const { width, height, rgba } = decodePngRgba(pngBuffer);
  const totalPixels = width * height;
  const lum = new Float32Array(totalPixels);
  const hist = new Uint32Array(1024);

  let lumSum = 0;
  let chromaSum = 0;
  let clippedWhite = 0;
  let whiteBlob = 0;
  let crushedBlack = 0;
  let nonBlack = 0;
  let cyanDominant = 0;

  for (let i = 0; i < totalPixels; i++) {
    const r = rgba[i * 4] / 255;
    const g = rgba[i * 4 + 1] / 255;
    const b = rgba[i * 4 + 2] / 255;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lum[i] = l;
    lumSum += l;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    chromaSum += maxC - minC;
    if (l > 0.96) clippedWhite++;
    if (l > 0.90 && minC > 0.87) whiteBlob++;
    if (l < 0.03) crushedBlack++;
    if (l > 0.015) nonBlack++;
    if (l > 0.12 && b > r * 1.35 && g > r * 1.25) cyanDominant++;
    const bin = Math.min(1023, Math.max(0, Math.floor(l * 1023)));
    hist[bin]++;
  }

  const percentile = (q) => {
    const target = Math.floor(totalPixels * q);
    let acc = 0;
    for (let b = 0; b < 1024; b++) {
      acc += hist[b];
      if (acc >= target) return b / 1023;
    }
    return 1;
  };

  const p05 = percentile(0.05);
  const p50 = percentile(0.5);
  const p95 = percentile(0.95);
  const p99 = percentile(0.99);

  // Measure horizontal scanline striping across central 70% playfield (excluding top/bottom HUD chrome)
  const yStart = Math.floor(height * 0.15);
  const yEnd = Math.floor(height * 0.85);
  const xStart = Math.floor(width * 0.1);
  const xEnd = Math.floor(width * 0.9);
  const rowMeans = new Float64Array(Math.max(1, yEnd - yStart));
  let vertGradSum = 0;
  let horizGradSum = 0;
  let gradSamples = 0;

  for (let y = yStart; y < yEnd; y++) {
    let rSum = 0;
    const rowOff = y * width;
    const prevOff = (y - 1) * width;
    for (let x = xStart; x < xEnd; x++) {
      const cur = lum[rowOff + x];
      rSum += cur;
      if (y > yStart && x > xStart) {
        vertGradSum += Math.abs(cur - lum[prevOff + x]);
        horizGradSum += Math.abs(cur - lum[rowOff + x - 1]);
        gradSamples++;
      }
    }
    rowMeans[y - yStart] = rSum / Math.max(1, xEnd - xStart);
  }

  let rowMeanOsc = 0;
  for (let i = 1; i < rowMeans.length; i++) {
    rowMeanOsc += Math.abs(rowMeans[i] - rowMeans[i - 1]);
  }
  const meanRowOscillation = rowMeans.length > 1 ? rowMeanOsc / (rowMeans.length - 1) : 0;
  const vertGradMean = gradSamples > 0 ? vertGradSum / gradSamples : 0;
  const horizGradMean = gradSamples > 0 ? horizGradSum / gradSamples : 0;
  const stripeRowToColGradRatio = vertGradMean / Math.max(horizGradMean, 1e-5);

  return {
    width,
    height,
    bytes: pngBuffer.byteLength,
    sha256,
    dHash64: computeDHash64(lum, width, height),
    meanLum: Number((lumSum / totalPixels).toFixed(4)),
    p05Lum: Number(p05.toFixed(4)),
    p50Lum: Number(p50.toFixed(4)),
    p95Lum: Number(p95.toFixed(4)),
    p99Lum: Number(p99.toFixed(4)),
    dynamicRangeP95P05: Number((p95 / Math.max(p05, 0.004)).toFixed(2)),
    pctClippedWhite: Number(((clippedWhite / totalPixels) * 100).toFixed(2)),
    pctWhiteBlob: Number(((whiteBlob / totalPixels) * 100).toFixed(2)),
    pctCrushedBlack: Number(((crushedBlack / totalPixels) * 100).toFixed(2)),
    pctNonBlack: Number(((nonBlack / totalPixels) * 100).toFixed(2)),
    pctCyanDominant: Number(((cyanDominant / totalPixels) * 100).toFixed(2)),
    meanChromaRange: Number((chromaSum / totalPixels).toFixed(4)),
    meanRowOscillation: Number(meanRowOscillation.toFixed(5)),
    stripeRowToColGradRatio: Number(stripeRowToColGradRatio.toFixed(3)),
  };
}
