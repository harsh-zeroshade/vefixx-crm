// Turn GPS coordinates into a short street address with OpenStreetMap Nominatim.
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    if (req.method !== 'GET') return methodNotAllowed(res);

    const lat = Number(req.query?.lat);
    const lng = Number(req.query?.lng);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      return sendError(res, 400, 'VALIDATION_ERROR', { message: 'Valid lat and lng are required.' });
    }

    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'VeFixx-HRMS/1.0 (https://vefixx.com)' },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!upstream.ok) {
        return sendError(res, 502, 'GEOCODE_FAILED', { message: 'Address lookup failed. Type the address by hand.' });
      }
      const data = await upstream.json();
      const address = data.display_name ? String(data.display_name).slice(0, 200) : '';
      return res.status(200).json({ address });
    } catch {
      clearTimeout(timer);
      return sendError(res, 502, 'GEOCODE_FAILED', { message: 'Address lookup failed. Type the address by hand.' });
    }
  } catch (err) {
    console.error('[admin/reverse-geocode] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
