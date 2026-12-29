// GET /api/admin/insights — rule-based attendance insights + optional free Gemini summary.
// Rules run with no external service. If GEMINI_API_KEY is set, a short plain-English
// summary is added from the aggregated numbers (no employee photos or selfies are sent).
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { istNow, istDateString } from '../../lib/api/automation.js';

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function geminiSummary(stats) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  const model = (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim();
  const prompt = [
    'You are an HR operations assistant for an Indian field-attendance company.',
    'Write at most 3 short bullet points in simple English for the admin dashboard.',
    'Only use the numbers given. Do not invent facts. Give one clear action for each point.',
    'Attendance rules: office is 10:00 AM to 7:00 PM IST, late after 10:20 AM, overtime after 7:30 PM.',
    'Stats JSON:',
    JSON.stringify(stats),
  ].join('\n');
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 300 },
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );
    if (!response.ok) {
      console.warn('[admin/insights] Gemini request failed:', response.status);
      return null;
    }
    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p?.text || '').join('').trim();
    return text ? text.slice(0, 1200) : null;
  } catch (err) {
    console.warn('[admin/insights] Gemini error:', err?.message || err);
    return null;
  }
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET') return methodNotAllowed(res);
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;
    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    const now = new Date();
    const today = istDateString(now);
    const weekStart = addDays(today, -6);
    const weekStartIso = `${weekStart}T00:00:00.000Z`;
    const todayStartIst = `${today}T00:00:00+05:30`;

    const [usersRes, weekLogsRes, todayLogsRes, activeRes, alertsRes, pendingLeavesRes] = await Promise.all([
      supabase
        .from('users')
        .select('id, full_name, employee_code, is_active')
        .eq('role', 'EMPLOYEE')
        .eq('company_id', cid),
      supabase
        .from('attendance_logs')
        .select('id, user_id, work_date, status, punch_in_time, punch_out_time, punch_in_late_minutes, punch_out_overtime_minutes')
        .eq('company_id', cid)
        .gte('work_date', weekStart)
        .lte('work_date', today)
        .limit(5000),
      supabase
        .from('attendance_logs')
        .select('id, user_id, status, punch_in_time, work_date')
        .eq('company_id', cid)
        .eq('work_date', today)
        .limit(2000),
      supabase
        .from('attendance_logs')
        .select('id, user_id, punch_in_time, work_date')
        .eq('company_id', cid)
        .eq('status', 'PUNCHED_IN'),
      supabase
        .from('geofence_alerts')
        .select('id, user_id, reason, created_at')
        .eq('company_id', cid)
        .gte('created_at', weekStartIso)
        .limit(2000),
      supabase
        .from('leave_requests')
        .select('id, user_id, created_at, status')
        .eq('company_id', cid)
        .eq('status', 'pending'),
    ]);
    for (const r of [usersRes, weekLogsRes, todayLogsRes, activeRes, alertsRes, pendingLeavesRes]) {
      if (r.error) throw r.error;
    }

    const employees = (usersRes.data || []).filter((u) => u.is_active !== false);
    const userMap = new Map(employees.map((u) => [u.id, u]));
    const weekLogs = weekLogsRes.data || [];
    const todayLogs = todayLogsRes.data || [];
    const activeLogs = activeRes.data || [];
    const alerts = alertsRes.data || [];
    const pendingLeaves = pendingLeavesRes.data || [];
    const insights = [];

    // 1. Open shifts longer than 12 hours.
    const longOpen = activeLogs
      .map((l) => ({
        log: l,
        hours: (now.getTime() - new Date(l.punch_in_time).getTime()) / 3_600_000,
      }))
      .filter((x) => x.hours >= 12);
    for (const { log, hours } of longOpen) {
      const u = userMap.get(log.user_id);
      insights.push({
        id: `long-shift-${log.id}`,
        level: 'high',
        category: 'open_shift',
        title: `${u?.full_name || 'Employee'} has been punched in for ${hours.toFixed(1)} hours`,
        detail: 'Ask the employee to punch out, or close the shift from Attendance.',
        user_id: log.user_id,
      });
    }

    // 2. Repeated late arrivals in the last 7 days.
    const lateByUser = new Map();
    for (const l of weekLogs) {
      if ((Number(l.punch_in_late_minutes) || 0) > 0) {
        lateByUser.set(l.user_id, (lateByUser.get(l.user_id) || 0) + 1);
      }
    }
    for (const [userId, count] of lateByUser) {
      if (count < 3) continue;
      const u = userMap.get(userId);
      insights.push({
        id: `late-${userId}`,
        level: 'medium',
        category: 'late_pattern',
        title: `${u?.full_name || 'Employee'} was late ${count} times in the last 7 days`,
        detail: 'Check the shift start time or talk to the employee about punctuality.',
        user_id: userId,
      });
    }

    // 3. GPS spoofing / location-jump alerts in the last 7 days.
    const spoofByUser = new Map();
    let outsideCount = 0;
    for (const a of alerts) {
      if (a.reason === 'MOCKED_LOCATION' || a.reason === 'LOCATION_JUMP') {
        spoofByUser.set(a.user_id, (spoofByUser.get(a.user_id) || 0) + 1);
      } else if (a.reason === 'OUT_OF_GEOFENCE') {
        outsideCount += 1;
      }
    }
    for (const [userId, count] of spoofByUser) {
      const u = userMap.get(userId);
      insights.push({
        id: `spoof-${userId}`,
        level: count >= 2 ? 'high' : 'medium',
        category: 'fake_gps',
        title: `${u?.full_name || 'Employee'} had ${count} fake-GPS alert${count === 1 ? '' : 's'} this week`,
        detail: 'Review the alerts. Repeated fake-GPS alerts can be a policy violation.',
        user_id: userId,
      });
    }
    if (outsideCount >= 3) {
      insights.push({
        id: 'outside-geofence',
        level: 'medium',
        category: 'geofence',
        title: `${outsideCount} outside-geofence alerts this week`,
        detail: 'Check if a site radius is too small for the field work.',
      });
    }

    // 4. Pending leave requests older than 48 hours.
    const staleLeaves = pendingLeaves.filter((l) => now.getTime() - new Date(l.created_at).getTime() > 48 * 3_600_000);
    if (staleLeaves.length > 0) {
      insights.push({
        id: 'stale-leaves',
        level: 'medium',
        category: 'leave',
        title: `${staleLeaves.length} leave request${staleLeaves.length === 1 ? '' : 's'} waiting for more than 2 days`,
        detail: 'Approve or reject them from the Leave page so balances stay correct.',
      });
    }

    // 5. Not punched in yet today (after 11:00 IST on a work day).
    const ist = istNow(now);
    if (ist.day >= 1 && ist.day <= 6 && ist.minutes >= 11 * 60) {
      const punchedToday = new Set(todayLogs.map((l) => l.user_id));
      const notIn = employees.filter((u) => !punchedToday.has(u.id));
      if (notIn.length > 0) {
        insights.push({
          id: 'absent-today',
          level: 'info',
          category: 'attendance',
          title: `${notIn.length} employee${notIn.length === 1 ? '' : 's'} have not punched in today`,
          detail: notIn.slice(0, 8).map((u) => u.full_name).join(', ') + (notIn.length > 8 ? ', ...' : ''),
          user_ids: notIn.slice(0, 50).map((u) => u.id),
        });
      }
    }

    // 6. Overtime today.
    const overtimeLong = todayLogs.filter((l) => (Number(l.punch_out_overtime_minutes) || 0) >= 120).length;
    if (overtimeLong > 0) {
      insights.push({
        id: 'overtime-today',
        level: 'info',
        category: 'overtime',
        title: `${overtimeLong} employee${overtimeLong === 1 ? '' : 's'} worked 2+ hours overtime today`,
        detail: 'Check the Payroll page for the extra amount before approving salary.',
      });
    }

    if (employees.length === 0) {
      insights.push({
        id: 'no-employees',
        level: 'info',
        category: 'setup',
        title: 'No employees yet',
        detail: 'Add your first site and employees to start getting attendance insights.',
      });
    }

    const stats = {
      date: today,
      employees: employees.length,
      punched_in_now: activeLogs.length,
      punched_today: new Set(todayLogs.map((l) => l.user_id)).size,
      late_this_week: [...lateByUser.values()].reduce((s, n) => s + n, 0),
      fake_gps_alerts_this_week: [...spoofByUser.values()].reduce((s, n) => s + n, 0),
      outside_geofence_alerts_this_week: outsideCount,
      pending_leaves: pendingLeaves.length,
      stale_leave_requests: staleLeaves.length,
      long_open_shifts: longOpen.length,
      overtime_2h_today: overtimeLong,
      insights_count: insights.length,
    };

    const ai_enabled = Boolean((process.env.GEMINI_API_KEY || '').trim());
    const ai_summary = ai_enabled ? await geminiSummary(stats) : null;

    return res.status(200).json({
      generated_at: now.toISOString(),
      date: today,
      ai_enabled,
      ai_summary,
      insights: insights.slice(0, 12),
      stats,
    });
  } catch (err) {
    console.error('[admin/insights] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
