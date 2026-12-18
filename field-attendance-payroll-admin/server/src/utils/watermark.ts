// Sharp: resize selfie to 600px width, burn bottom banner (Employee | Site / Lat, Lng | Timestamp), save to /uploads.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { config } from '../config.js';

export const TARGET_WIDTH = 600;
export const BANNER_HEIGHT = 64;

function escapeXml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function truncate(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export function buildBannerSvg(meta: { employeeName: string; siteName: string; lat: number; lng: number; timestamp: Date | string; width?: number; height?: number }): string {
  const width = meta.width ?? TARGET_WIDTH;
  const height = meta.height ?? BANNER_HEIGHT;
  const line1 = `${truncate(meta.employeeName, 22)} | ${truncate(meta.siteName, 34)}`;
  const ist = new Date(new Date(meta.timestamp).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');
  const line2 = `${meta.lat.toFixed(6)}, ${meta.lng.toFixed(6)} | ${ist} IST`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect x="0" y="0" width="${width}" height="${height}" fill="#07090C" fill-opacity="0.86"/>
  <rect x="0" y="0" width="5" height="${height}" fill="#C8F751"/>
  <text x="18" y="26" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="15" font-weight="700" fill="#FFFFFF">${escapeXml(line1)}</text>
  <text x="18" y="49" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="12.5" fill="#C8F751">${escapeXml(line2)}</text>
</svg>`;
}

export interface ProcessedSelfie {
  buffer: Buffer;
  width: number;
  height: number;
  filePath: string;
  url: string;
}

/** Resize to 600px wide, burn the banner, persist to UPLOAD_DIR and return the public URL. */
export async function processSelfie(inputBuffer: Buffer, meta: { userId: number; kind: 'in' | 'out'; employeeName: string; siteName: string; lat: number; lng: number; timestamp: Date }): Promise<ProcessedSelfie> {
  const base = await sharp(inputBuffer).rotate().resize({ width: TARGET_WIDTH, withoutEnlargement: false }).jpeg({ quality: 88 }).toBuffer({ resolveWithObject: true });
  const width = base.info.width;
  const height = base.info.height;
  const bannerHeight = Math.min(BANNER_HEIGHT, height);
  const svg = Buffer.from(buildBannerSvg({ ...meta, width, height: bannerHeight }));
  const out = await sharp(base.data).composite([{ input: svg, top: height - bannerHeight, left: 0 }]).jpeg({ quality: 82, mozjpeg: true }).toBuffer();

  const dir = path.resolve(config.uploadDir, 'selfies');
  fs.mkdirSync(dir, { recursive: true });
  const fileName = `${meta.kind}-${meta.userId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.jpg`;
  const filePath = path.join(dir, fileName);
  fs.writeFileSync(filePath, out);
  return { buffer: out, width, height, filePath, url: `${config.publicBaseUrl}/uploads/selfies/${fileName}` };
}
