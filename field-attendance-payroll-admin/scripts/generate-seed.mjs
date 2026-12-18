// Generates deterministic, realistic seed data (relative to "now") + watermarked seed selfies.
// Output: scripts/seed-out/*.json  (paste into supabase_insert) and public/uploads/seed/*.jpg
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import sharp from 'sharp';

const NOW = new Date();
const OUT_DIR = path.resolve('scripts/seed-out');
const IMG_DIR = path.resolve('public/uploads/seed');
const RAW_DIR = path.resolve('seed-src');
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(IMG_DIR, { recursive: true });

const round = (v, d = 2) => Math.round((Number(v) + Number.EPSILON) * 10 ** d) / 10 ** d;
const iso = (d) => new Date(d).toISOString();
const dateStr = (d) => new Date(d).toISOString().slice(0, 10);
const addMin = (d, m) => new Date(new Date(d).getTime() + m * 60000);

// Deterministic PRNG so re-runs are stable
let seed = 20261215;
function rnd() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}
const between = (a, b) => a + rnd() * (b - a);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

function workingDaysInMonth(year, month) {
  let c = 0;
  const d = new Date(Date.UTC(year, month - 1, 1));
  while (d.getUTCMonth() === month - 1) {
    const g = d.getUTCDay();
    if (g !== 0 && g !== 6) c += 1;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return c;
}

function offset(lat, lng, meters, bearingDeg) {
  const b = (bearingDeg * Math.PI) / 180;
  return {
    lat: lat + (meters * Math.cos(b)) / 111320,
    lng: lng + (meters * Math.sin(b)) / (111320 * Math.cos((lat * Math.PI) / 180)),
  };
}

const sites = [
  { id: 1, key: 'downtown', name: 'Downtown Flagship Store', address: '600 Congress Ave, Austin, TX 78701', latitude: 30.26856, longitude: -97.74306, allowed_radius_meters: 150, standard_shift_hours: 8 },
  { id: 2, key: 'domain', name: 'Domain Northside Hub', address: '11800 Domain Blvd, Austin, TX 78758', latitude: 30.40053, longitude: -97.7254, allowed_radius_meters: 180, standard_shift_hours: 8 },
  { id: 3, key: 'east', name: 'East Austin Depot', address: '2400 E Cesar Chavez St, Austin, TX 78702', latitude: 30.2554, longitude: -97.718, allowed_radius_meters: 120, standard_shift_hours: 8 },
  { id: 4, key: 'soco', name: 'South Congress Outpost', address: '1601 S Congress Ave, Austin, TX 78704', latitude: 30.2507, longitude: -97.7501, allowed_radius_meters: 100, standard_shift_hours: 8 },
  { id: 5, key: 'airport', name: 'Airport Logistics Yard', address: '3600 Presidential Blvd, Austin, TX 78719', latitude: 30.1975, longitude: -97.6664, allowed_radius_meters: 250, standard_shift_hours: 8 },
];
const siteByKey = Object.fromEntries(sites.map((s) => [s.key, s]));

const employees = [
  { id: 2, key: 'maya', full_name: 'Maya Rodriguez', email: 'maya.rodriguez@geopulse.demo', code: 'EMP-1001', phone: '+1 512 555 0142', site: 'downtown', salary: 3400, shift: 8, photo: 'emp1.jpg', inMin: 7 * 60 + 52, absent: [] },
  { id: 3, key: 'daniel', full_name: 'Daniel Okafor', email: 'daniel.okafor@geopulse.demo', code: 'EMP-1002', phone: '+1 512 555 0178', site: 'downtown', salary: 3200, shift: 8, photo: 'emp2.jpg', inMin: 8 * 60 + 4, absent: [] },
  { id: 4, key: 'priya', full_name: 'Priya Nair', email: 'priya.nair@geopulse.demo', code: 'EMP-1003', phone: '+1 512 555 0119', site: 'domain', salary: 3600, shift: 8, photo: 'emp3.jpg', inMin: 8 * 60 + 10, absent: ['2026-12-14'] },
  { id: 5, key: 'ethan', full_name: 'Ethan Brooks', email: 'ethan.brooks@geopulse.demo', code: 'EMP-1004', phone: '+1 512 555 0164', site: 'domain', salary: 3000, shift: 8, photo: 'emp4.jpg', inMin: 7 * 60 + 58, absent: ['2026-12-09'] },
  { id: 6, key: 'sofia', full_name: 'Sofia Martinez', email: 'sofia.martinez@geopulse.demo', code: 'EMP-1005', phone: '+1 512 555 0133', site: 'east', salary: 3100, shift: 8, photo: 'emp5.jpg', inMin: 7 * 60 + 47, absent: [] },
  { id: 7, key: 'aisha', full_name: 'Aisha Khan', email: 'aisha.khan@geopulse.demo', code: 'EMP-1006', phone: '+1 512 555 0157', site: 'soco', salary: 3300, shift: 8, photo: 'emp6.jpg', inMin: 8 * 60 + 2, absent: [] },
  { id: 8, key: 'marcus', full_name: 'Marcus Chen', email: 'marcus.chen@geopulse.demo', code: 'EMP-1007', phone: '+1 512 555 0126', site: 'soco', salary: 3050, shift: 8, photo: 'emp7.jpg', inMin: 8 * 60 + 14, absent: ['2026-12-11'] },
  { id: 9, key: 'noah', full_name: 'Noah Williams', email: 'noah.williams@geopulse.demo', code: 'EMP-1008', phone: '+1 512 555 0185', site: 'airport', salary: 3800, shift: 8, photo: 'emp8.jpg', inMin: 7 * 60 + 41, absent: [] },
];

const employeeRows = employees.map((e) => ({
  id: e.id,
  email: e.email,
  password_hash: bcrypt.hashSync('Employee@123', 10),
  full_name: e.full_name,
  role: 'EMPLOYEE',
  phone: e.phone,
  employee_code: e.code,
  site_id: siteByKey[e.site].id,
  monthly_base_salary: e.salary,
  standard_shift_hours: e.shift,
  is_active: true,
}));

const adminRow = {
  id: 1,
  email: 'admin@geopulse.io',
  password_hash: bcrypt.hashSync('Admin@123', 10),
  full_name: 'Alex Morgan',
  role: 'ADMIN',
  phone: '+1 512 555 0100',
  employee_code: 'ADM-0001',
  site_id: null,
  monthly_base_salary: 0,
  standard_shift_hours: 8,
  is_active: true,
};

// ---------- Watermark (mirrors lib/api/watermark.js) ----------
const BANNER_H = 64;
function esc(v) {
  return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function trunc(v, max) {
  const s = String(v ?? '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
function bannerSvg({ employeeName, siteName, lat, lng, timestamp }) {
  const l1 = `${trunc(employeeName, 22)} | ${trunc(siteName, 34)}`;
  const l2 = `${Number(lat).toFixed(6)}, ${Number(lng).toFixed(6)} | ${new Date(timestamp).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${BANNER_H}" viewBox="0 0 600 ${BANNER_H}">
  <rect x="0" y="0" width="600" height="${BANNER_H}" fill="#07090C" fill-opacity="0.86"/>
  <rect x="0" y="0" width="5" height="${BANNER_H}" fill="#C8F751"/>
  <text x="18" y="26" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="15" font-weight="700" fill="#FFFFFF">${esc(l1)}</text>
  <text x="18" y="49" font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-size="12.5" fill="#C8F751">${esc(l2)}</text>
</svg>`;
}

const rawCache = new Map();
async function makeSelfie(emp, site, lat, lng, timestamp, fileName) {
  if (!rawCache.has(emp.photo)) rawCache.set(emp.photo, fs.readFileSync(path.join(RAW_DIR, emp.photo)));
  const raw = rawCache.get(emp.photo);
  const base = await sharp(raw).rotate().resize(600, 720, { fit: 'cover', position: 'centre' }).jpeg({ quality: 84 }).toBuffer();
  const svg = Buffer.from(bannerSvg({ employeeName: emp.full_name, siteName: site.name, lat, lng, timestamp }));
  const out = await sharp(base).composite([{ input: svg, top: 720 - BANNER_H, left: 0 }]).jpeg({ quality: 68, mozjpeg: true }).toBuffer();
  fs.writeFileSync(path.join(IMG_DIR, fileName), out);
  return `/uploads/seed/${fileName}`;
}

// ---------- Attendance generation ----------
const historyDays = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-14'];
const logs = [];
const pings = [];
const alerts = [];

function salary(log, emp) {
  const ref = new Date(log.punch_in_time);
  const wd = workingDaysInMonth(ref.getUTCFullYear(), ref.getUTCMonth() + 1);
  const hourly = round(emp.salary / (wd * emp.shift), 4);
  const net = round(Math.max(0, (new Date(log.punch_out_time) - ref) / 3600000 - log.break_hours), 3);
  return { net, hourly, earned: round(net * hourly, 2) };
}

let logId = 1; // first inserted row receives id 2 (sequence already advanced by one)
for (const day of historyDays) {
  for (const emp of employees) {
    if (emp.absent.includes(day)) continue;
    const site = siteByKey[emp.site];
    const inTime = new Date(`${day}T00:00:00.000Z`);
    inTime.setUTCMinutes(emp.inMin + Math.round(between(-6, 9)));
    const grossMin = Math.round(between(482, 514)); // 8h02 – 8h34
    const breakHours = pick([0.5, 0.5, 0.5, 0.75, 0.25]);
    const outTime = addMin(inTime, grossMin);
    const inPos = offset(site.latitude, site.longitude, between(8, Math.min(70, site.allowed_radius_meters * 0.55)), between(0, 360));
    const outPos = offset(site.latitude, site.longitude, between(8, Math.min(80, site.allowed_radius_meters * 0.6)), between(0, 360));
    const inLat = round(inPos.lat, 6);
    const inLng = round(inPos.lng, 6);
    const outLat = round(outPos.lat, 6);
    const outLng = round(outPos.lng, 6);
    logId += 1;
    const inSelfie = await makeSelfie(emp, site, inLat, inLng, inTime, `${emp.key}-${day}-in.jpg`);
    const outSelfie = await makeSelfie(emp, site, outLat, outLng, outTime, `${emp.key}-${day}-out.jpg`);
    const log = {
      id: logId,
      user_id: emp.id,
      site_id: site.id,
      work_date: day,
      status: 'COMPLETED',
      punch_in_time: iso(inTime),
      punch_in_lat: inLat,
      punch_in_lng: inLng,
      punch_in_distance_meters: round(between(4, Math.min(60, site.allowed_radius_meters * 0.5)), 1),
      punch_in_accuracy: round(between(4, 15), 1),
      punch_in_selfie_url: inSelfie,
      punch_out_time: iso(outTime),
      punch_out_lat: outLat,
      punch_out_lng: outLng,
      punch_out_distance_meters: round(between(4, Math.min(65, site.allowed_radius_meters * 0.55)), 1),
      punch_out_accuracy: round(between(4, 16), 1),
      punch_out_selfie_url: outSelfie,
      break_hours: breakHours,
    };
    const s = salary(log, emp);
    log.net_working_hours = s.net;
    log.hourly_rate = s.hourly;
    log.daily_earned_salary = s.earned;
    logs.push(log);
  }
}

// ---------- Today ----------
const today = dateStr(NOW);
const todayStart = new Date(`${today}T00:00:00.000Z`);
const nowFloor = new Date(Math.floor(NOW.getTime() / 60000) * 60000);

async function makeTodayLog(emp, { punchIn, punchOut = null, breakHours = 0, status, inPos, outPos = null, batteryStart = 96, pingCount = 0, outsideTail = 0 }) {
  const site = siteByKey[emp.site];
  logId += 1;
  const inLat = round(inPos.lat, 6);
  const inLng = round(inPos.lng, 6);
  const inSelfie = await makeSelfie(emp, site, inLat, inLng, punchIn, `${emp.key}-${today}-in.jpg`);
  const log = {
    id: logId,
    user_id: emp.id,
    site_id: site.id,
    work_date: today,
    status,
    punch_in_time: iso(punchIn),
    punch_in_lat: inLat,
    punch_in_lng: inLng,
    punch_in_distance_meters: round(between(5, Math.min(48, site.allowed_radius_meters * 0.4)), 1),
    punch_in_accuracy: round(between(4, 12), 1),
    punch_in_selfie_url: inSelfie,
    break_hours: breakHours,
  };
  if (punchOut) {
    const outLat = round(outPos.lat, 6);
    const outLng = round(outPos.lng, 6);
    const outSelfie = await makeSelfie(emp, site, outLat, outLng, punchOut, `${emp.key}-${today}-out.jpg`);
    log.punch_out_time = iso(punchOut);
    log.punch_out_lat = outLat;
    log.punch_out_lng = outLng;
    log.punch_out_distance_meters = round(between(5, Math.min(52, site.allowed_radius_meters * 0.45)), 1);
    log.punch_out_accuracy = round(between(4, 13), 1);
    log.punch_out_selfie_url = outSelfie;
    const s = salary(log, emp);
    log.net_working_hours = s.net;
    log.hourly_rate = s.hourly;
    log.daily_earned_salary = s.earned;
  }
  logs.push(log);

  if (pingCount > 0) {
    const startMs = new Date(punchIn).getTime() + 4 * 60000;
    const endMs = nowFloor.getTime() - 45000;
    const step = (endMs - startMs) / pingCount;
    let cur = offset(site.latitude, site.longitude, between(site.allowed_radius_meters * 0.2, site.allowed_radius_meters * 0.45), between(0, 360));
    for (let i = 0; i < pingCount; i += 1) {
      const t = new Date(startMs + step * i);
      const isOutside = outsideTail > 0 && i >= pingCount - outsideTail;
      if (isOutside) {
        cur = offset(site.latitude, site.longitude, site.allowed_radius_meters * between(1.12, 1.38), between(20, 120));
      } else {
        cur = offset(cur.lat, cur.lng, between(14, 46), between(0, 360));
        const d = Math.hypot((cur.lat - site.latitude) * 111320, (cur.lng - site.longitude) * 111320 * Math.cos((site.latitude * Math.PI) / 180));
        if (d > site.allowed_radius_meters * 0.78) {
          cur = offset(site.latitude, site.longitude, site.allowed_radius_meters * between(0.25, 0.6), between(0, 360));
        }
      }
      const battery = Math.max(12, Math.round(batteryStart - (i + 1) * between(0.9, 1.9)));
      pings.push({
        user_id: emp.id,
        attendance_log_id: log.id,
        lat: round(cur.lat, 6),
        lng: round(cur.lng, 6),
        battery,
        accuracy: round(between(4, 14), 1),
        is_mocked: false,
        recorded_at: iso(t),
      });
    }
  }
  return log;
}

const empByKey = Object.fromEntries(employees.map((e) => [e.key, e]));
const activePlan = [
  { key: 'maya', minsAgo: 202, battery: 96, pings: 11, outsideTail: 0 },
  { key: 'priya', minsAgo: 131, battery: 91, pings: 9, outsideTail: 0 },
  { key: 'ethan', minsAgo: 228, battery: 88, pings: 12, outsideTail: 3 },
  { key: 'aisha', minsAgo: 96, battery: 97, pings: 7, outsideTail: 0 },
  { key: 'noah', minsAgo: 172, battery: 84, pings: 10, outsideTail: 0 },
];
for (const plan of activePlan) {
  const emp = empByKey[plan.key];
  const site = siteByKey[emp.site];
  const punchIn = addMin(nowFloor, -plan.minsAgo);
  const inPos = offset(site.latitude, site.longitude, between(site.allowed_radius_meters * 0.15, site.allowed_radius_meters * 0.4), between(0, 360));
  await makeTodayLog(emp, { punchIn, status: 'PUNCHED_IN', inPos, batteryStart: plan.battery, pingCount: plan.pings, outsideTail: plan.outsideTail });
}

// Completed today (early opening shifts)
for (const key of ['daniel', 'sofia']) {
  const emp = empByKey[key];
  const site = siteByKey[emp.site];
  const punchIn = addMin(todayStart, key === 'daniel' ? 7 : 13);
  const punchOut = addMin(nowFloor, key === 'daniel' ? -27 : -14);
  const inPos = offset(site.latitude, site.longitude, between(10, 40), between(0, 360));
  const outPos = offset(site.latitude, site.longitude, between(10, 45), between(0, 360));
  await makeTodayLog(emp, { punchIn, punchOut, breakHours: 0.5, status: 'COMPLETED', inPos, outPos });
}

// ---------- Geofence alerts (today) ----------
const alertPlan = [
  { key: 'marcus', reason: 'OUT_OF_GEOFENCE', minutesAgo: 214, distFactor: 2.12, accuracy: 9.4 },
  { key: 'ethan', reason: 'MOCKED_LOCATION', minutesAgo: 176, distFactor: 0.42, accuracy: 5.0 },
  { key: 'priya', reason: 'LOW_GPS_ACCURACY', minutesAgo: 142, distFactor: 0.35, accuracy: 68.5 },
  { key: 'noah', reason: 'OUT_OF_GEOFENCE', minutesAgo: 118, distFactor: 1.55, accuracy: 11.2 },
  { key: 'daniel', reason: 'OUT_OF_GEOFENCE', minutesAgo: 83, distFactor: 1.27, accuracy: 8.1 },
  { key: 'sofia', reason: 'MOCKED_LOCATION', minutesAgo: 51, distFactor: 0.5, accuracy: 6.3 },
  { key: 'marcus', reason: 'LOW_GPS_ACCURACY', minutesAgo: 26, distFactor: 0.3, accuracy: 54.8 },
];
for (const a of alertPlan) {
  const emp = empByKey[a.key];
  const site = siteByKey[emp.site];
  const pos = offset(site.latitude, site.longitude, site.allowed_radius_meters * a.distFactor, between(0, 360));
  const lat = round(pos.lat, 6);
  const lng = round(pos.lng, 6);
  const dist = round(Math.hypot((lat - site.latitude) * 111320, (lng - site.longitude) * 111320 * Math.cos((site.latitude * Math.PI) / 180)), 1);
  alerts.push({
    user_id: emp.id,
    site_id: site.id,
    lat,
    lng,
    distance_meters: dist,
    allowed_radius: site.allowed_radius_meters,
    reason: a.reason,
    gps_accuracy: a.accuracy,
    created_at: iso(addMin(nowFloor, -a.minutesAgo)),
  });
}

// ---------- Write outputs ----------
const write = (name, data) => fs.writeFileSync(path.join(OUT_DIR, name), JSON.stringify(data));
write('sites.json', sites.map(({ key, id, ...s }) => s));
write('users.json', [adminRow, ...employeeRows].map(({ id, ...u }) => u));
write('attendance_logs.json', logs.map(({ id, ...l }) => l));
write('location_pings.json', pings);
write('geofence_alerts.json', alerts);

const activeLogs = logs.filter((l) => l.status === 'PUNCHED_IN');
console.log('NOW', iso(NOW), 'today', today);
console.log('logs', logs.length, 'history', logs.filter((l) => l.work_date !== today).length, 'today', logs.filter((l) => l.work_date === today).length);
console.log('active logs (id -> user):', activeLogs.map((l) => `${l.id}->${l.user_id}`).join(', '));
console.log('today completed:', logs.filter((l) => l.work_date === today && l.status === 'COMPLETED').map((l) => `${l.id}->${l.user_id} net=${l.net_working_hours} earned=${l.daily_earned_salary}`).join(' | '));
console.log('pings', pings.length, 'alerts', alerts.length);
console.log('json sizes', fs.readdirSync(OUT_DIR).map((f) => `${f}:${fs.statSync(path.join(OUT_DIR, f)).size}`).join(' '));
console.log('images', fs.readdirSync(IMG_DIR).length, 'total bytes', fs.readdirSync(IMG_DIR).reduce((s, f) => s + fs.statSync(path.join(IMG_DIR, f)).size, 0));
