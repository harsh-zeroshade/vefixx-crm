// End-to-end API verification against the local serverless harness.
// Usage: node scripts/api-test.mjs
import sharp from 'sharp';
import { startLocalApi } from './local-server.mjs';

const PORT = 3999;
const LIVE = process.env.API_BASE || '';
const BASE = LIVE || `http://127.0.0.1:${PORT}`;
let pass = 0;
let fail = 0;

function check(name, condition, detail = '') {
  if (condition) {
    pass += 1;
    console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    fail += 1;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function call(method, path, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) {
    payload = form;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function makeSelfieBuffer() {
  return sharp({
    create: { width: 900, height: 1200, channels: 3, background: { r: 70, g: 90, b: 110 } },
  })
    .jpeg({ quality: 85 })
    .toBuffer();
}

function punchForm(fields, buffer) {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, String(v)));
  form.append('selfie', new Blob([buffer], { type: 'image/jpeg' }), 'selfie.jpg');
  return form;
}

const server = LIVE ? null : await startLocalApi(PORT);
console.log(`Testing against ${BASE}`);

try {
  console.log('\n== Phase 1: auth + RBAC ==');
  const badLogin = await call('POST', '/api/auth/login', { body: { email: 'admin@geopulse.io', password: 'wrong' } });
  check('login rejects wrong password (401)', badLogin.status === 401 && badLogin.json.error === 'INVALID_CREDENTIALS', JSON.stringify(badLogin.json));

  const adminLogin = await call('POST', '/api/auth/login', { body: { email: 'admin@geopulse.io', password: 'Admin@123' } });
  check('admin login returns JWT (200)', adminLogin.status === 200 && typeof adminLogin.json.token === 'string' && adminLogin.json.user.role === 'ADMIN');
  const adminToken = adminLogin.json.token;

  const noAuth = await call('GET', '/api/admin/dashboard');
  check('admin route without token (401)', noAuth.status === 401 && noAuth.json.error === 'UNAUTHORIZED');

  const empLogin = await call('POST', '/api/auth/login', { body: { email: 'marcus.chen@geopulse.demo', password: 'Employee@123' } });
  check('employee login (200)', empLogin.status === 200 && empLogin.json.user.role === 'EMPLOYEE');
  const empToken = empLogin.json.token;

  const forbidden = await call('GET', '/api/admin/dashboard', { token: empToken });
  check('employee blocked from admin route (403 FORBIDDEN)', forbidden.status === 403 && forbidden.json.error === 'FORBIDDEN');

  const empRegister = await call('POST', '/api/auth/register-employee', { token: empToken, body: { email: 'x@y.z', password: 'secret1', full_name: 'X Y', monthly_base_salary: 1000 } });
  check('employee cannot register employees (403)', empRegister.status === 403);

  const me = await call('GET', '/api/auth/me', { token: adminToken });
  check('GET /api/auth/me (200)', me.status === 200 && me.json.user.email === 'admin@geopulse.io');

  console.log('\n== Phase 2: admin reads ==');
  const dash = await call('GET', '/api/admin/dashboard', { token: adminToken });
  check('dashboard (200)', dash.status === 200 && dash.json.kpis && typeof dash.json.kpis.total_staff === 'number');
  console.log('   KPIs:', JSON.stringify(dash.json.kpis));

  const sites = await call('GET', '/api/admin/sites', { token: adminToken });
  check('sites list (200)', sites.status === 200 && sites.json.sites.length === 5, `${sites.json.sites?.length} sites`);

  const emps = await call('GET', '/api/admin/employees', { token: adminToken });
  check('employees list (200)', emps.status === 200 && emps.json.employees.length === 8, `${emps.json.employees?.length} employees`);

  const live = await call('GET', '/api/admin/live-locations', { token: adminToken });
  check('live locations (200)', live.status === 200 && live.json.active.length === 5, `${live.json.active?.length} active`);
  const ethan = live.json.active.find((a) => a.full_name === 'Ethan Brooks');
  check('Ethan flagged outside geofence', Boolean(ethan?.outside_geofence), ethan ? `${ethan.distance_from_site_meters} m / ${ethan.allowed_radius_meters} m` : 'missing');
  check('route polyline present', (live.json.active[0]?.route?.length || 0) > 5, `${live.json.active[0]?.route?.length} points`);

  const payroll = await call('GET', '/api/admin/payroll?month=2026-12', { token: adminToken });
  check('payroll (200)', payroll.status === 200 && payroll.json.rows.length === 8, `total earned ${payroll.json.totals?.total_earned_salary}`);
  check('payroll working days = 23', payroll.json.working_days_in_month === 23, String(payroll.json.working_days_in_month));
  const mayaRow = payroll.json.rows.find((r) => r.full_name === 'Maya Rodriguez');
  check('Maya hourly rate = 3400/(23*8) = 18.4783', Math.abs(mayaRow.hourly_rate - 18.4783) < 0.0001, String(mayaRow.hourly_rate));
  const badMonth = await call('GET', '/api/admin/payroll?month=2026-13', { token: adminToken });
  check('payroll invalid month (400)', badMonth.status === 400 && badMonth.json.error === 'INVALID_MONTH');

  const logs = await call('GET', '/api/admin/attendance-logs?month=2026-12&limit=400', { token: adminToken });
  check('attendance logs (200)', logs.status === 200 && logs.json.logs.length >= 52, `${logs.json.logs?.length} logs`);
  check('logs enriched with employee + site names', Boolean(logs.json.logs[0]?.employee_name && logs.json.logs[0]?.site_name));

  const alerts = await call('GET', '/api/admin/geofence-alerts?limit=50', { token: adminToken });
  check('geofence alerts (200)', alerts.status === 200 && alerts.json.alerts.length >= 7, `${alerts.json.alerts?.length} alerts`);

  console.log('\n== Phase 2: employee my-site ==');
  const mySite = await call('GET', '/api/employee/my-site', { token: empToken });
  check('my-site (200)', mySite.status === 200 && mySite.json.site?.name === 'South Congress Outpost' && mySite.json.is_punched_in === false, JSON.stringify({ site: mySite.json.site?.name, active: mySite.json.active_shift }));
  check('my-site includes radius + hourly rate', mySite.json.site?.allowed_radius_meters === 100 && mySite.json.hourly_rate > 0, `radius ${mySite.json.site?.allowed_radius_meters}, rate ${mySite.json.hourly_rate}`);

  console.log('\n== Phase 2: punch-in security rules ==');
  const selfie = await makeSelfieBuffer();
  const site = mySite.json.site;

  const outside = await call('POST', '/api/attendance/punch-in', {
    token: empToken,
    form: punchForm({ lat: 30.2523, lng: -97.7489, gps_accuracy: 8, is_mocked: false }, selfie),
  });
  check('outside radius -> 403 OUT_OF_GEOFENCE', outside.status === 403 && outside.json.error === 'OUT_OF_GEOFENCE', JSON.stringify(outside.json));
  check('403 body has distance_meters + allowed_radius', typeof outside.json.distance_meters === 'number' && outside.json.allowed_radius === 100, `distance ${outside.json.distance_meters} m vs ${outside.json.allowed_radius} m`);

  const mocked = await call('POST', '/api/attendance/punch-in', {
    token: empToken,
    form: punchForm({ lat: site.latitude, lng: site.longitude, gps_accuracy: 6, is_mocked: true }, selfie),
  });
  check('mocked GPS -> 403 MOCKED_LOCATION', mocked.status === 403 && mocked.json.error === 'MOCKED_LOCATION');

  const lowAcc = await call('POST', '/api/attendance/punch-in', {
    token: empToken,
    form: punchForm({ lat: site.latitude, lng: site.longitude, gps_accuracy: 55, is_mocked: false }, selfie),
  });
  check('accuracy 55 m -> 400 GPS_ACCURACY_TOO_LOW', lowAcc.status === 400 && lowAcc.json.error === 'GPS_ACCURACY_TOO_LOW');

  const noSelfie = await call('POST', '/api/attendance/punch-in', {
    token: empToken,
    body: { lat: site.latitude, lng: site.longitude, gps_accuracy: 8, is_mocked: false },
  });
  check('missing selfie -> 400 SELFIE_REQUIRED', noSelfie.status === 400 && noSelfie.json.error === 'SELFIE_REQUIRED');

  const badCoords = await call('POST', '/api/attendance/punch-in', {
    token: empToken,
    form: punchForm({ lat: 999, lng: -97.75, gps_accuracy: 8 }, selfie),
  });
  check('invalid coordinates -> 400 INVALID_COORDINATES', badCoords.status === 400 && badCoords.json.error === 'INVALID_COORDINATES');

  console.log('\n== Phase 2: punch-in success (inside radius) ==');
  const inLat = site.latitude + 0.00018;
  const inLng = site.longitude - 0.00012;
  const punchIn = await call('POST', '/api/attendance/punch-in', {
    token: empToken,
    form: punchForm({ lat: inLat, lng: inLng, gps_accuracy: 7.5, is_mocked: false, battery: 91 }, selfie),
  });
  check('inside radius -> 201 PUNCH_IN_SUCCESS', punchIn.status === 201 && punchIn.json.message === 'PUNCH_IN_SUCCESS', JSON.stringify(punchIn.json).slice(0, 220));
  const logId = punchIn.json.attendance?.id;
  check('distance recorded + within radius', punchIn.json.distance_meters <= 100, `${punchIn.json.distance_meters} m / ${punchIn.json.allowed_radius} m`);
  check('selfie uploaded to storage', typeof punchIn.json.selfie_url === 'string' && punchIn.json.selfie_url.startsWith('http'), punchIn.json.selfie_url?.slice(0, 60));
  check('selfie watermarked by Sharp', punchIn.json.watermarked === true, `watermarked=${punchIn.json.watermarked}`);

  if (punchIn.json.selfie_url) {
    const imgRes = await fetch(punchIn.json.selfie_url);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const meta = await sharp(buf).metadata();
    check('stored selfie is 600px wide JPEG', meta.width === 600 && meta.format === 'jpeg', `${meta.width}x${meta.height} ${meta.format}, ${buf.length} bytes`);
  }

  const dup = await call('POST', '/api/attendance/punch-in', {
    token: empToken,
    form: punchForm({ lat: site.latitude, lng: site.longitude, gps_accuracy: 7 }, selfie),
  });
  check('double punch-in -> 409 ALREADY_PUNCHED_IN', dup.status === 409 && dup.json.error === 'ALREADY_PUNCHED_IN');

  console.log('\n== Phase 2: location ping + live tracking ==');
  const ping = await call('POST', '/api/locations/ping', {
    token: empToken,
    body: { lat: inLat + 0.0002, lng: inLng + 0.0001, battery: 88, accuracy: 9, timestamp: new Date().toISOString() },
  });
  check('ping stored (201)', ping.status === 201 && ping.json.ok === true && ping.json.ping?.id > 0);

  const live2 = await call('GET', '/api/admin/live-locations', { token: adminToken });
  const marcusLive = live2.json.active.find((a) => a.full_name === 'Marcus Chen');
  check('Marcus now live with route', Boolean(marcusLive) && marcusLive.route.length >= 2, marcusLive ? `${marcusLive.ping_count} pings, ${marcusLive.distance_from_site_meters} m from site` : 'missing');
  check('live count increased to 6', live2.json.active.length === 6, String(live2.json.active.length));

  console.log('\n== Phase 2: punch-out + salary ==');
  const outOutside = await call('POST', '/api/attendance/punch-out', {
    token: empToken,
    form: punchForm({ lat: 30.2600, lng: -97.7400, gps_accuracy: 8 }, selfie),
  });
  check('punch-out outside radius -> 403 OUT_OF_GEOFENCE', outOutside.status === 403 && outOutside.json.error === 'OUT_OF_GEOFENCE', `distance ${outOutside.json.distance_meters} m`);

  const punchOut = await call('POST', '/api/attendance/punch-out', {
    token: empToken,
    form: punchForm({ lat: site.latitude + 0.0001, lng: site.longitude + 0.0001, gps_accuracy: 6.5, break_hours: 0.5 }, selfie),
  });
  check('punch-out inside -> 200 PUNCH_OUT_SUCCESS', punchOut.status === 200 && punchOut.json.message === 'PUNCH_OUT_SUCCESS', JSON.stringify(punchOut.json).slice(0, 200));
  const b = punchOut.json.breakdown || {};
  const expectedNet = Math.max(0, (new Date(punchOut.json.attendance.punch_out_time) - new Date(punchOut.json.attendance.punch_in_time)) / 3600000 - 0.5);
  check('net_working_hours = (out - in) - break', Math.abs(b.net_working_hours - expectedNet) < 0.01, `net ${b.net_working_hours} h, gross ${b.gross_hours} h`);
  check('hourly_rate = 3050 / (23 * 8) = 16.5761', Math.abs(b.hourly_rate - 16.5761) < 0.0001, String(b.hourly_rate));
  check('daily_earned_salary = net * rate', Math.abs(b.daily_earned_salary - Math.round(b.net_working_hours * b.hourly_rate * 100) / 100) < 0.011, `$${b.daily_earned_salary}`);
  check('status COMPLETED persisted', punchOut.json.attendance.status === 'COMPLETED');

  const outAgain = await call('POST', '/api/attendance/punch-out', {
    token: empToken,
    form: punchForm({ lat: site.latitude, lng: site.longitude, gps_accuracy: 6 }, selfie),
  });
  check('second punch-out -> 404 NO_ACTIVE_SHIFT', outAgain.status === 404 && outAgain.json.error === 'NO_ACTIVE_SHIFT');

  console.log('\n== Admin mutations ==');
  const newSite = await call('POST', '/api/admin/sites', {
    token: adminToken,
    body: { name: 'QA Test Kiosk', address: '1 Test Way', latitude: 30.3, longitude: -97.7, allowed_radius_meters: 90, standard_shift_hours: 8, employee_ids: [8] },
  });
  check('create site (201)', newSite.status === 201 && newSite.json.site?.name === 'QA Test Kiosk' && newSite.json.site.assigned_count === 1, `id ${newSite.json.site?.id}`);
  const newSiteId = newSite.json.site?.id;

  const badRadius = await call('POST', '/api/admin/sites', {
    token: adminToken,
    body: { name: 'Too big', latitude: 30.3, longitude: -97.7, allowed_radius_meters: 900 },
  });
  check('radius > 500 rejected (400)', badRadius.status === 400 && badRadius.json.error === 'VALIDATION_ERROR');

  const updSite = await call('PUT', '/api/admin/sites', {
    token: adminToken,
    body: { id: newSiteId, name: 'QA Test Kiosk v2', allowed_radius_meters: 120, employee_ids: [] },
  });
  check('update site + unassign employees', updSite.status === 200 && updSite.json.site.name === 'QA Test Kiosk v2' && updSite.json.site.assigned_count === 0);

  const delSite = await call('DELETE', `/api/admin/sites?id=${newSiteId}`, { token: adminToken });
  check('delete site (200)', delSite.status === 200 && delSite.json.ok === true);

  // restore Marcus to South Congress Outpost
  const restore = await call('PUT', '/api/admin/employees', { token: adminToken, body: { id: 8, site_id: 4 } });
  check('reassign Marcus to site 4', restore.status === 200 && restore.json.employee.site_id === 4);

  const newEmp = await call('POST', '/api/auth/register-employee', {
    token: adminToken,
    body: { email: 'qa.tester@geopulse.demo', password: 'QaPass@123', full_name: 'QA Tester', site_id: 1, monthly_base_salary: 3000, standard_shift_hours: 8, employee_code: 'EMP-QA1' },
  });
  check('register employee (201)', newEmp.status === 201 && newEmp.json.user?.email === 'qa.tester@geopulse.demo');
  const dupEmp = await call('POST', '/api/auth/register-employee', {
    token: adminToken,
    body: { email: 'qa.tester@geopulse.demo', password: 'QaPass@123', full_name: 'QA Tester', monthly_base_salary: 3000 },
  });
  check('duplicate email (409)', dupEmp.status === 409 && dupEmp.json.error === 'EMAIL_EXISTS');
  const newEmpId = newEmp.json.user?.id;
  if (newEmpId) {
    const delEmp = await call('DELETE', `/api/admin/employees?id=${newEmpId}`, { token: adminToken });
    check('delete employee (200)', delEmp.status === 200 && delEmp.json.ok === true);
  }

  const editLog = await call('PUT', '/api/admin/attendance-logs', { token: adminToken, body: { id: logId, break_hours: 1 } });
  check('edit break hours recomputes salary', editLog.status === 200 && Math.abs(editLog.json.log.break_hours - 1) < 0.001 && editLog.json.log.net_working_hours < punchOut.json.attendance.net_working_hours, `net ${editLog.json.log?.net_working_hours} h, earned $${editLog.json.log?.daily_earned_salary}`);

  console.log('\n== Simulator ==');
  const sim = await call('POST', '/api/admin/simulate-ping', { token: adminToken, body: { user_id: 2, mode: 'inside' } });
  check('simulate inside ping (201)', sim.status === 201 && sim.json.ping?.id > 0 && sim.json.outside_geofence === false, `${sim.json.distance_meters} m from site`);
  const simOut = await call('POST', '/api/admin/simulate-ping', { token: adminToken, body: { user_id: 2, mode: 'outside' } });
  check('simulate outside ping (201)', simOut.status === 201 && simOut.json.outside_geofence === true, `${simOut.json.distance_meters} m from site`);
  const simReject = await call('POST', '/api/admin/simulate-ping', { token: adminToken, body: { user_id: 2, mode: 'attempt_outside' } });
  check('simulate punch attempt outside -> 403 payload', simReject.status === 200 && simReject.json.rejected === true && simReject.json.status_code === 403 && simReject.json.response?.error === 'OUT_OF_GEOFENCE', JSON.stringify(simReject.json.response));

  // Cleanup: remove the QA attendance log + its pings, and QA alerts created during this run
  const delLog = await call('DELETE', `/api/admin/attendance-logs?id=${logId}`, { token: adminToken });
  check('cleanup: delete QA attendance log', delLog.status === 200 && delLog.json.ok === true);

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  if (fail > 0) process.exitCode = 1;
} finally {
  if (server) server.close();
}
