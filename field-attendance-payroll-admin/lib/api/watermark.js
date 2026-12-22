// Selfie processing: Sharp resize to 600px width + burned bottom watermark banner + storage upload.
// The banner text is drawn with a built-in 5x7 bitmap font so it never depends on
// system fonts being installed in the serverless runtime (SVG text rendered as boxes there).
import crypto from 'node:crypto';
import supabase from '../../handlers/db-client.js';

export const BANNER_HEIGHT = 64;
export const TARGET_WIDTH = 600;

let sharpPromise = null;
async function loadSharp() {
  if (!sharpPromise) {
    sharpPromise = import('sharp')
      .then((m) => m.default)
      .catch((err) => {
        console.warn('[watermark] sharp unavailable in this runtime:', err.message);
        return null;
      });
  }
  return sharpPromise;
}

function truncate(value, max) {
  const s = String(value ?? '');
  return s.length > max ? `${s.slice(0, Math.max(0, max - 1))}…` : s;
}

export function formatBannerTimestamp(ts) {
  const d = new Date(ts);
  if (!Number.isFinite(d.getTime())) return String(ts);
  const ist = new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
  return `${ist} IST`;
}

/* ── 5x7 bitmap font (uppercase only; lowercase input is upper-cased) ── */
const GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '..#..'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '|': ['..#..', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  '&': ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '%': ['##..#', '##..#', '...#.', '..#..', '.#...', '#..##', '#..##'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '@': ['.###.', '#...#', '#.###', '#.#.#', '#.###', '#....', '.###.'],
  "'": ['..#..', '..#..', '.....', '.....', '.....', '.....', '.....'],
};

const GLYPH_W = 5;
const GLYPH_H = 7;

function drawText(buf, imgW, imgH, text, x0, y0, scale, color) {
  const advance = GLYPH_W * scale + 1;
  let cursor = x0;
  for (const raw of String(text ?? '')) {
    const ch = raw.toUpperCase();
    const glyph = GLYPHS[ch] ?? GLYPHS['?'];
    for (let row = 0; row < GLYPH_H; row += 1) {
      const line = glyph[row];
      for (let col = 0; col < GLYPH_W; col += 1) {
        if (line[col] !== '#') continue;
        for (let dy = 0; dy < scale; dy += 1) {
          const py = y0 + row * scale + dy;
          if (py < 0 || py >= imgH) continue;
          for (let dx = 0; dx < scale; dx += 1) {
            const px = cursor + col * scale + dx;
            if (px < 0 || px >= imgW) continue;
            const i = (py * imgW + px) * 4;
            buf[i] = color[0];
            buf[i + 1] = color[1];
            buf[i + 2] = color[2];
            buf[i + 3] = color[3];
          }
        }
      }
    }
    cursor += advance;
  }
}

/** Build the RGBA banner strip (background, left accent bar, two lines of text). */
export function buildBannerBuffer({ width = TARGET_WIDTH, height = BANNER_HEIGHT, employeeName, siteName, lat, lng, timestamp }) {
  const scale = 2;
  const advance = GLYPH_W * scale + 1;
  const x0 = 16;
  const maxChars = Math.max(8, Math.floor((width - x0 - 12 + 1) / advance));
  const line1 = truncate(`${String(employeeName ?? '').toUpperCase()} | ${String(siteName ?? '').toUpperCase()}`, maxChars);
  const line2 = truncate(
    `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)} | ${formatBannerTimestamp(timestamp)}`.toUpperCase(),
    maxChars,
  );

  const buf = Buffer.alloc(width * height * 4);
  // Banner background #07090C at ~86% opacity.
  for (let i = 0; i < width * height; i += 1) {
    buf[i * 4] = 7;
    buf[i * 4 + 1] = 9;
    buf[i * 4 + 2] = 12;
    buf[i * 4 + 3] = 219;
  }
  // Left accent bar #C8F751.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < Math.min(5, width); x += 1) {
      const i = (y * width + x) * 4;
      buf[i] = 200;
      buf[i + 1] = 247;
      buf[i + 2] = 81;
      buf[i + 3] = 255;
    }
  }
  const lineH = GLYPH_H * scale;
  const baseline1 = Math.max(2, Math.round(height * 0.14));
  const baseline2 = Math.min(height - lineH - 2, baseline1 + lineH + 6);
  drawText(buf, width, height, line1, x0, baseline1, scale, [255, 255, 255, 255]);
  drawText(buf, width, height, line2, x0, baseline2, scale, [200, 247, 81, 255]);
  return buf;
}

/** Kept for callers that still expect the old helper name. */
export function buildBannerSvg(args) {
  return buildBannerBuffer(args);
}

/**
 * Resize to 600px width (JPEG) and burn a visible bottom banner:
 *   Employee Name | Site Name
 *   Lat, Lng | Timestamp
 * Falls back to the original buffer if Sharp cannot load in the runtime.
 */
export async function watermarkSelfie(inputBuffer, meta) {
  const sharp = await loadSharp();
  if (!sharp) {
    return { buffer: inputBuffer, width: null, height: null, watermarked: false, contentType: 'image/jpeg' };
  }
  const base = await sharp(inputBuffer)
    .rotate()
    .resize({ width: TARGET_WIDTH, withoutEnlargement: false })
    .jpeg({ quality: 88 })
    .toBuffer({ resolveWithObject: true });

  const width = base.info.width;
  const height = base.info.height;
  const bannerHeight = Math.min(BANNER_HEIGHT, height);
  const raw = buildBannerBuffer({ width, height: bannerHeight, ...meta });
  const bannerPng = await sharp(raw, { raw: { width, height: bannerHeight, channels: 4 } })
    .png()
    .toBuffer();
  const out = await sharp(base.data)
    .composite([{ input: bannerPng, top: height - bannerHeight, left: 0 }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  return { buffer: out, width, height, watermarked: true, contentType: 'image/jpeg' };
}

/** Upload the enrolled reference face photo to the public `selfies` bucket. */
export async function uploadFacePhoto(buffer, { userId }) {
  const fileName = `faces/face-${userId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.jpg`;
  const { error } = await supabase.storage.from('selfies').upload(fileName, buffer, {
    contentType: 'image/jpeg',
    upsert: false,
    cacheControl: '31536000',
  });
  if (error) throw new Error(`Face photo upload failed: ${error.message}`);
  const { data } = supabase.storage.from('selfies').getPublicUrl(fileName);
  return data.publicUrl;
}

/** Upload a processed selfie to the public `selfies` storage bucket and return its public URL. */
export async function uploadSelfie(buffer, { userId, kind = 'in' }) {
  const fileName = `attendance/${kind}-${userId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.jpg`;
  const { error } = await supabase.storage.from('selfies').upload(fileName, buffer, {
    contentType: 'image/jpeg',
    upsert: false,
    cacheControl: '31536000',
  });
  if (error) throw new Error(`Selfie upload failed: ${error.message}`);
  const { data } = supabase.storage.from('selfies').getPublicUrl(fileName);
  return data.publicUrl;
}
