import { mkdirSync, writeFileSync } from 'fs';
import { deflateSync } from 'zlib';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(__dirname, '../public/icons');
mkdirSync(iconsDir, { recursive: true });

// Minimal pure-Node RGBA PNG encoder with anti-aliased seal stamp + quotation corner marks 「」
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0; // filter none
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', deflateSync(raw, { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function roundedRectSdf(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function inRect(u, v, x1, y1, x2, y2) {
  return u >= x1 && u <= x2 && v >= y1 && v <= y2;
}

function renderIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4; // 4x4 supersampling for crisp edges

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let rAcc = 0, gAcc = 0, bAcc = 0, aAcc = 0;

      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = (x + (sx + 0.5) / samples) / size;
          const v = (y + (sy + 0.5) / samples) / size;

          const d = roundedRectSdf(u, v, 0.5, 0.5, 0.45, 0.45, 0.22);
          if (d <= 0) {
            // Subtle vertical cinnabar seal gradient (#C64330 -> #A73121)
            let cr = 198 - v * 31;
            let cg = 67 - v * 18;
            let cb = 48 - v * 15;

            // Inner hairline stamp frame
            const dInner = roundedRectSdf(u, v, 0.5, 0.5, 0.37, 0.37, 0.14);
            if (Math.abs(dInner) < 0.014) {
              cr = cr * 0.65 + 250 * 0.35;
              cg = cg * 0.65 + 245 * 0.35;
              cb = cb * 0.65 + 236 * 0.35;
            }

            // Editorial Chinese corner brackets 「」 + center ink dot
            const stroke = size <= 16 ? 0.095 : 0.075;
            const topLeftH = inRect(u, v, 0.23, 0.24, 0.52, 0.24 + stroke);
            const topLeftV = inRect(u, v, 0.23, 0.24, 0.23 + stroke, 0.52);
            const botRightH = inRect(u, v, 0.48, 0.76 - stroke, 0.77, 0.76);
            const botRightV = inRect(u, v, 0.77 - stroke, 0.48, 0.77, 0.76);
            const centerDot = Math.hypot(u - 0.5, v - 0.5) <= 0.072;

            if (topLeftH || topLeftV || botRightH || botRightV || centerDot) {
              cr = 252;
              cg = 248;
              cb = 240;
            }

            rAcc += cr;
            gAcc += cg;
            bAcc += cb;
            aAcc += 255;
          }
        }
      }

      const n = samples * samples;
      const idx = (y * size + x) * 4;
      if (aAcc > 0) {
        rgba[idx] = Math.round(rAcc / (aAcc / 255));
        rgba[idx + 1] = Math.round(gAcc / (aAcc / 255));
        rgba[idx + 2] = Math.round(bAcc / (aAcc / 255));
        rgba[idx + 3] = Math.round(aAcc / n);
      }
    }
  }

  return encodePng(size, size, rgba);
}

for (const size of [16, 32, 48, 128]) {
  writeFileSync(resolve(iconsDir, `icon-${size}.png`), renderIcon(size));
}

console.log('Generated QuoteSnap extension icons (16, 32, 48, 128).');
