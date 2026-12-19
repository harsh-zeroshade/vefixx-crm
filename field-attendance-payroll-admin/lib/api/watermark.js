// Selfie processing: Sharp resize to 600px width + burned bottom watermark banner + storage upload.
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

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

export function buildBannerSvg({ width = TARGET_WIDTH, height = BANNER_HEIGHT, employeeName, siteName, lat, lng, timestamp }) {
  const line1 = `${truncate(employeeName, 22)} | ${truncate(siteName, 34)}`;
  const line2 = `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)} | ${formatBannerTimestamp(timestamp)}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" fill="#07090C" fill-opacity="0.86"/>
  <rect x="0" y="0" width="5" height="${height}" fill="#C8F751"/>
  <text x="18" y="26" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="15" font-weight="700" fill="#FFFFFF">${escapeXml(line1)}</text>
  <text x="18" y="49" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="12.5" fill="#C8F751">${escapeXml(line2)}</text>
</svg>`;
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
  const svg = buildBannerSvg({ width, height: bannerHeight, ...meta });
  const out = await sharp(base.data)
    .composite([{ input: Buffer.from(svg), top: height - bannerHeight, left: 0 }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  return { buffer: out, width, height, watermarked: true, contentType: 'image/jpeg' };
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
