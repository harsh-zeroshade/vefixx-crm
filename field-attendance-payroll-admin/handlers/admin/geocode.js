// Search any place in India by name and return coordinates (OpenStreetMap Nominatim).
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    if (req.method !== 'GET') return methodNotAllowed(res);

    const q = String(req.query?.q ?? '').trim();
    if (q.length < 2 || q.length > 120) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Type a place name (2 to 120 characters).' });
    }

    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'VeFixx-HRMS/1.0 (https://vefixx.com)' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!upstream.ok) {
        return sendError(res, 502, 'GEOCODE_FAILED', { message: 'Place search failed. Try again in a moment.' });
      }
      const data = await upstream.json();
      const results = (Array.isArray(data) ? data : [])
        .map((item) => ({
          display_name: String(item.display_name || '').slice(0, 200),
          lat: Number(item.lat),
          lng: Number(item.lon),
        }))
        .filter((r) => r.display_name && Number.isFinite(r.lat) && Number.isFinite(r.lng));
      return res.status(200).json({ results });
    } catch {
      clearTimeout(timer);
      return sendError(res, 502, 'GEOCODE_FAILED', { message: 'Place search failed. Try again in a moment.' });
    }
  } catch (err) {
    console.error('[admin/geocode] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
