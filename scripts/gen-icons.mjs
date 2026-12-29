// Generates OMNIVERSITY PWA icons as PNGs using only Node built-ins (no native deps).
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(here, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// ---------- Minimal PNG encoder ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- Emblem geometry (unit square coordinates 0..1) ----------
function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

function inRoundedRect(px, py, x0, y0, x1, y1, r) {
  const cx = Math.min(Math.max(px, x0 + r), x1 - r);
  const cy = Math.min(Math.max(py, y0 + r), y1 - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function inCircle(px, py, cx, cy, r) {
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

// Emblem: classical university pediment + three columns + plinth, inside a ring.
// Returns coverage 0..1 for emblem pixel.
function emblemCoverage(px, py) {
  // Coordinates centred around 0.5, emblem spans roughly 0.26..0.74
  const ringOuter = inCircle(px, py, 0.5, 0.5, 0.365);
  const ringInner = inCircle(px, py, 0.5, 0.5, 0.342);
  if (ringOuter && !ringInner) return 1;

  // Pediment (roof triangle)
  const roof = inTriangle(px, py, 0.5, 0.275, 0.705, 0.415, 0.295, 0.415);
  // Architrave
  const beam = inRoundedRect(px, py, 0.315, 0.43, 0.685, 0.468, 0.008);
  // Three columns
  const col = (cx) => inRoundedRect(px, py, cx - 0.028, 0.487, cx + 0.028, 0.66, 0.008);
  const columns = col(0.39) || col(0.5) || col(0.61);
  // Base / plinth
  const base = inRoundedRect(px, py, 0.31, 0.676, 0.69, 0.718, 0.012);
  if (roof || beam || columns || base) return 1;

  // Small dot in the pediment (oculus)
  if (inCircle(px, py, 0.5, 0.385, 0.022)) return 0; // carved out
  return 0;
}

function isOculus(px, py) {
  return inCircle(px, py, 0.5, 0.385, 0.022);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function renderIcon(size, { maskable = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const ss = 3; // supersampling
  // Background gradient: deep forest-teal -> midnight, with a warm glow top-left.
  const c1 = [26, 78, 72]; // teal
  const c2 = [18, 42, 44]; // midnight teal
  const c3 = [30, 25, 21]; // warm dark
  const gold = [212, 170, 96];
  const cream = [246, 238, 222];
  const scale = maskable ? 0.74 : 0.9; // maskable keeps emblem in the safe zone
  const off = (1 - scale) / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const px = (x + (sx + 0.5) / ss) / size;
          const py = (y + (sy + 0.5) / ss) / size;

          // Background colour
          const t = Math.min(1, Math.max(0, (px * 0.6 + py * 0.8) / 1.1));
          let br = mix(c1[0], c2[0], t);
          let bg = mix(c1[1], c2[1], t);
          let bb = mix(c1[2], c2[2], t);
          const glow = Math.max(0, 1 - Math.hypot(px - 0.18, py - 0.12) / 0.75);
          br = mix(br, 60, glow * 0.35);
          bg = mix(bg, 110, glow * 0.3);
          bb = mix(bb, 100, glow * 0.3);
          // Subtle vignette towards bottom right
          const vig = Math.max(0, Math.hypot(px - 0.5, py - 0.5) - 0.35) / 0.5;
          br = mix(br, c3[0], Math.min(1, vig) * 0.55);
          bg = mix(bg, c3[1], Math.min(1, vig) * 0.55);
          bb = mix(bb, c3[2], Math.min(1, vig) * 0.55);

          let sr = br, sg = bg, sb = bb, sa = 1;

          // Emblem coordinates (scaled toward center)
          const ex = (px - off) / scale;
          const ey = (py - off) / scale;
          if (ex >= 0 && ex <= 1 && ey >= 0 && ey <= 1) {
            const cov = emblemCoverage(ex, ey);
            if (cov > 0) {
              // Emblem colour: cream-gold gradient
              const gT = Math.min(1, Math.max(0, (ey - 0.27) / 0.46));
              const er = mix(cream[0], gold[0], gT * 0.85);
              const eg = mix(cream[1], gold[1], gT * 0.85);
              const eb = mix(cream[2], gold[2], gT * 0.85);
              sr = mix(sr, er, cov);
              sg = mix(sg, eg, cov);
              sb = mix(sb, eb, cov);
            }
          }

          // Rounded corners for non-maskable icons
          if (!maskable) {
            const corner = inRoundedRect(px, py, 0.02, 0.02, 0.98, 0.98, 0.21);
            if (!corner) sa = 0;
          }

          r += sr * sa;
          g += sg * sa;
          b += sb * sa;
          a += sa;
        }
      }
      const n = ss * ss;
      const alpha = a / n;
      const i = (y * size + x) * 4;
      rgba[i] = alpha > 0 ? Math.round(r / a) : 0;
      rgba[i + 1] = alpha > 0 ? Math.round(g / a) : 0;
      rgba[i + 2] = alpha > 0 ? Math.round(b / a) : 0;
      rgba[i + 3] = Math.round(alpha * 255);
    }
  }
  return encodePNG(size, size, rgba);
}

const targets = [
  ['icon-192.png', 192, { maskable: false }],
  ['icon-512.png', 512, { maskable: false }],
  ['maskable-512.png', 512, { maskable: true }],
  ['apple-touch-icon.png', 180, { maskable: true }],
];

for (const [name, size, opts] of targets) {
  const png = renderIcon(size, opts);
  writeFileSync(resolve(outDir, name), png);
  console.log(`icons: wrote ${name} (${size}px, ${(png.length / 1024).toFixed(1)} KB)`);
}
