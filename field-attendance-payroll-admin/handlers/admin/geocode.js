// Search any place in India by name and return coordinates.
// Order: Google Geocoding (if GOOGLE_MAPS_API_KEY is set), then Photon, then OpenStreetMap Nominatim.
// If the full text finds nothing, retry with simpler parts (drop the building name, keep area and city).
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';

const USER_AGENT = 'VeFixx-HRMS/1.0 (https://vefixx.com)';

async function fetchJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

async function searchGoogle(q) {
  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return [];
  const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&region=in&components=country:IN&key=${encodeURIComponent(key)}`;
  const data = await fetchJson(url);
  if (!data || data.status !== 'OK') return [];
  return (data.results || []).slice(0, 6).map((r) => ({
    display_name: String(r.formatted_address || '').slice(0, 200),
    lat: Number(r.geometry?.location?.lat),
    lng: Number(r.geometry?.location?.lng),
  }));
}

async function searchPhoton(q) {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=10&lang=en`;
  const data = await fetchJson(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
  const features = Array.isArray(data?.features) ? data.features : [];
  const out = [];
  for (const f of features) {
    const p = f.properties || {};
    if (p.countrycode !== 'IN') continue;
    const coords = f.geometry?.coordinates || [];
    const lat = Number(coords[1]);
    const lng = Number(coords[0]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const parts = [p.name, p.street, p.district, p.city, p.state, p.postcode].filter(Boolean);
    const display_name = [...new Set(parts.concat('India'))].join(', ').slice(0, 200);
    out.push({ display_name, lat, lng });
    if (out.length >= 6) break;
  }
  return out;
}

async function searchNominatim(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&limit=6&q=${encodeURIComponent(q)}`;
  const data = await fetchJson(url, { headers: { Accept: 'application/json', 'User-Agent': USER_AGENT } });
  if (!Array.isArray(data)) return [];
  return data
    .map((item) => ({
      display_name: String(item.display_name || '').slice(0, 200),
      lat: Number(item.lat),
      lng: Number(item.lon),
    }))
    .filter((r) => r.display_name && Number.isFinite(r.lat) && Number.isFinite(r.lng));
}

async function searchOnce(q) {
  const google = await searchGoogle(q);
  if (google.length) return google;
  const photon = await searchPhoton(q);
  if (photon.length) return photon;
  return searchNominatim(q);
}

function candidateQueries(q) {
  const parts = q.split(',').map((s) => s.trim()).filter(Boolean);
  const out = [q];
  for (let drop = 1; drop < Math.min(parts.length, 3); drop += 1) {
    const next = parts.slice(drop).join(', ');
    if (next.length >= 2 && !out.includes(next)) out.push(next);
  }
  // Also try the last three parts (area, city, state/postcode) if the text was very long.
  if (parts.length > 4) {
    const tail = parts.slice(-3).join(', ');
    if (!out.includes(tail)) out.push(tail);
  }
  return out;
}

function dedupe(results) {
  const seen = new Set();
  const out = [];
  for (const r of results) {
    const key = `${r.display_name.toLowerCase()}|${r.lat.toFixed(3)}|${r.lng.toFixed(3)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
    if (out.length >= 6) break;
  }
  return out;
}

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

    const queries = candidateQueries(q);
    let results = [];
    for (const candidate of queries) {
      results = dedupe(await searchOnce(candidate));
      if (results.length) break;
    }

    return res.status(200).json({ results });
  } catch (err) {
    console.error('[admin/geocode] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
