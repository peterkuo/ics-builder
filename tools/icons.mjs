// Original minimalist calendar icon generator for ICS Builder.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}

function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}

function roundedRectDist(x, y, left, top, right, bottom, r) {
  const cx = Math.max(left + r, Math.min(right - r, x));
  const cy = Math.max(top + r, Math.min(bottom - r, y));
  const dx = x - cx;
  const dy = y - cy;
  return Math.hypot(dx, dy) - r;
}

function blend(bg, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  return [
    Math.round(bg[0] * (1 - a) + fg[0] * a),
    Math.round(bg[1] * (1 - a) + fg[1] * a),
    Math.round(bg[2] * (1 - a) + fg[2] * a)
  ];
}

const BG = [0x34, 0x57, 0x47];      // Deep forest green
const PAPER = [0xf5, 0xf3, 0xec];   // Warm paper cream
const HEADER = [0x26, 0x42, 0x35];  // Darker green header bar
const ACCENT = [0x34, 0x57, 0x47];  // Grid marks
const HIGHLIGHT = [0xb8, 0x62, 0x3b]; // Warm terracotta active day dot

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  const data = Buffer.alloc((n * 3 + 1) * n);
  const aa = Math.max(1, n / 256);

  // Calendar body geometry (normalized 0..1)
  const left = 0.20, right = 0.80, top = 0.24, bottom = 0.80, rad = 0.08;
  const barBottom = 0.40;
  // Two binder rings
  const ringW = 0.032, ringTop = 0.16, ringBot = 0.30;
  const rings = [0.35, 0.65];

  for (let y = 0; y < n; y++) {
    data[y * (n * 3 + 1)] = 0; // filter none
    const ny = (y + 0.5) / n;
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5) / n;
      let col = BG;

      // Subtle paper shadow
      const sh = roundedRectDist(nx, ny - 0.018, left, top, right, bottom, rad);
      if (sh < 0.02) {
        const a = Math.max(0, Math.min(1, (0.02 - sh) / 0.04)) * 0.22;
        col = blend(col, [0x12, 0x1f, 0x19], a);
      }

      // Main calendar body
      const bodyD = roundedRectDist(nx, ny, left, top, right, bottom, rad);
      if (bodyD < aa / n) {
        const cov = 1 - Math.max(0, bodyD / (aa / n));
        let inner = PAPER;
        if (ny < barBottom) inner = HEADER;
        else if (ny < barBottom + 0.012) inner = [0xdc, 0xd8, 0xcc];
        col = blend(col, inner, cov);
      }

      // Binder rings (paper over dark bar)
      for (const rx of rings) {
        const rCut = roundedRectDist(nx, ny, rx - ringW - 0.012, ringTop - 0.012, rx + ringW + 0.012, ringBot + 0.012, ringW + 0.01);
        if (rCut < aa / n && ny < barBottom) {
          col = blend(col, BG, 1 - Math.max(0, rCut / (aa / n)));
        }
        const rD = roundedRectDist(nx, ny, rx - ringW, ringTop, rx + ringW, ringBot, ringW);
        if (rD < aa / n) {
          col = blend(col, PAPER, 1 - Math.max(0, rD / (aa / n)));
        }
      }

      // Crisp 3x2 day grid inside paper
      const cols = [0.34, 0.50, 0.66];
      const rows = [0.525, 0.665];
      const cellW = 0.044, cellH = 0.040, cellR = 0.014;
      for (let ri = 0; ri < rows.length; ri++) {
        for (let ci = 0; ci < cols.length; ci++) {
          const d = roundedRectDist(
            nx, ny,
            cols[ci] - cellW, rows[ri] - cellH,
            cols[ci] + cellW, rows[ri] + cellH,
            cellR
          );
          if (d < aa / n) {
            const isHero = ri === 0 && ci === 1;
            const mark = isHero ? HIGHLIGHT : blend(PAPER, ACCENT, 0.28);
            col = blend(col, mark, 1 - Math.max(0, d / (aa / n)));
          }
        }
      }

      const off = y * (n * 3 + 1) + 1 + x * 3;
      data[off] = col[0];
      data[off + 1] = col[1];
      data[off + 2] = col[2];
    }
  }

  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  writeFileSync('icons/app-' + n + '.png', png);
}
console.log('Generated custom calendar icons (180, 192, 512).');
