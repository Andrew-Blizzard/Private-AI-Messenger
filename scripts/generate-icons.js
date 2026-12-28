import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ICONS_DIR = path.resolve(__dirname, '..', 'public', 'icons');

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // no filter
    rgba.copy(raw, rowStart + 1, y * stride, y * stride + stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function blendPixel(rgba, idx, r, g, b, a) {
  const srcA = clamp01(a);
  if (srcA <= 0) return;
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  const outR = (r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA;
  const outG = (g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA;
  const outB = (b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA;
  rgba[idx] = Math.round(outR);
  rgba[idx + 1] = Math.round(outG);
  rgba[idx + 2] = Math.round(outB);
  rgba[idx + 3] = Math.round(outA * 255);
}

// Signed distance to a rounded rectangle centered at (cx, cy)
function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

// Signed distance to a triangle (tail of chat bubble)
function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay;
  const e1x = cx - bx, e1y = cy - by;
  const e2x = ax - cx, e2y = ay - cy;

  const v0x = px - ax, v0y = py - ay;
  const v1x = px - bx, v1y = py - by;
  const v2x = px - cx, v2y = py - cy;

  const t0 = clamp01((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y));
  const t1 = clamp01((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y));
  const t2 = clamp01((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y));

  const pq0x = v0x - e0x * t0, pq0y = v0y - e0y * t0;
  const pq1x = v1x - e1x * t1, pq1y = v1y - e1y * t1;
  const pq2x = v2x - e2x * t2, pq2y = v2y - e2y * t2;

  const s = Math.sign(e0x * e2y - e0y * e2x) || 1;
  const d0 = pq0x * pq0x + pq0y * pq0y;
  const c0 = s * (v0x * e0y - v0y * e0x);
  const d1 = pq1x * pq1x + pq1y * pq1y;
  const c1 = s * (v1x * e1y - v1y * e1x);
  const d2 = pq2x * pq2x + pq2y * pq2y;
  const c2 = s * (v2x * e2y - v2y * e2x);

  const minD = Math.min(d0, d1, d2);
  const minC = Math.min(c0, c1, c2);
  return -Math.sqrt(minD) * (Math.sign(minC) || -1);
}

function bubbleDistance(nx, ny) {
  // Normalized coordinates [-1, 1]
  const body = sdRoundedBox(nx, ny, 0.0, -0.05, 0.56, 0.42, 0.24);
  const tail = sdTriangle(nx, ny, -0.34, 0.27, -0.08, 0.30, -0.46, 0.56);
  return Math.min(body, tail);
}

function generateAppIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 2.2 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;

      // Full-bleed Telegram-dark gradient background so maskable icons look crisp
      const t = clamp01((ny + 1) * 0.5 * 0.75 + (nx + 1) * 0.5 * 0.25);
      const bgR = Math.round(23 + t * 18);   // #17212b -> #294666
      const bgG = Math.round(33 + t * 37);
      const bgB = Math.round(43 + t * 65);
      rgba[idx] = bgR;
      rgba[idx + 1] = bgG;
      rgba[idx + 2] = bgB;
      rgba[idx + 3] = 255;

      // Subtle glowing blue circle inside
      const discDist = Math.hypot(nx, ny) - 0.76;
      const discAlpha = clamp01(0.5 - discDist / aa);
      if (discAlpha > 0) {
        const gt = clamp01((ny + 0.76) / 1.52);
        const cR = Math.round(62 - gt * 19);
        const cG = Math.round(145 - gt * 33);
        const cB = Math.round(220 - gt * 35);
        blendPixel(rgba, idx, cR, cG, cB, discAlpha * 0.95);
      }

      // White minimalist speech bubble (scaled slightly inside circle)
      const d = bubbleDistance(nx * 1.48, ny * 1.48);
      const bubbleAlpha = clamp01(0.5 - d / (aa * 1.48));
      if (bubbleAlpha > 0) {
        blendPixel(rgba, idx, 244, 248, 252, bubbleAlpha);
      }

      // Three subtle chat lines/dots inside bubble
      const d1 = Math.hypot(nx * 1.48 + 0.24, ny * 1.48 + 0.05) - 0.07;
      const d2 = Math.hypot(nx * 1.48, ny * 1.48 + 0.05) - 0.07;
      const d3 = Math.hypot(nx * 1.48 - 0.24, ny * 1.48 + 0.05) - 0.07;
      const dots = Math.min(d1, d2, d3);
      const dotAlpha = clamp01(0.5 - dots / (aa * 1.48));
      if (dotAlpha > 0) {
        blendPixel(rgba, idx, 43, 118, 185, dotAlpha);
      }
    }
  }
  return encodePng(size, size, rgba);
}

function generateBadgeIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const aa = 2.4 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;

      const d = bubbleDistance(nx * 1.2, ny * 1.2);
      const alpha = clamp01(0.5 - d / (aa * 1.2));
      if (alpha > 0) {
        blendPixel(rgba, idx, 255, 255, 255, alpha);
      }
    }
  }
  return encodePng(size, size, rgba);
}

fs.mkdirSync(ICONS_DIR, { recursive: true });
fs.writeFileSync(path.join(ICONS_DIR, 'icon-192.png'), generateAppIcon(192));
fs.writeFileSync(path.join(ICONS_DIR, 'icon-512.png'), generateAppIcon(512));
fs.writeFileSync(path.join(ICONS_DIR, 'badge-72.png'), generateBadgeIcon(72));

console.log('Иконки PWA созданы в:', ICONS_DIR);
