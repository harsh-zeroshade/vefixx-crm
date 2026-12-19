// Helpers to join attendance logs / alerts with employee + site records.
import supabase from '../../handlers/db-client.js';

export async function fetchUsersByIds(ids) {
  const unique = [...new Set((ids || []).filter((v) => v !== null && v !== undefined))];
  if (!unique.length) return new Map();
  const { data, error } = await supabase
    .from('users')
    .select('id, full_name, email, employee_code, role, site_id, monthly_base_salary, standard_shift_hours, phone, is_active')
    .in('id', unique);
  if (error) throw error;
  return new Map((data || []).map((u) => [u.id, u]));
}

export async function fetchSitesByIds(ids) {
  const unique = [...new Set((ids || []).filter((v) => v !== null && v !== undefined))];
  if (!unique.length) return new Map();
  const { data, error } = await supabase.from('geofence_sites').select('*').in('id', unique);
  if (error) throw error;
  return new Map((data || []).map((s) => [s.id, s]));
}

export function enrichLog(log, usersMap, sitesMap) {
  const user = usersMap.get(log.user_id);
  const site = log.site_id ? sitesMap.get(log.site_id) : null;
  return {
    ...log,
    employee_name: user?.full_name || 'Unknown employee',
    employee_code: user?.employee_code || null,
    employee_email: user?.email || null,
    site_name: site?.name || 'Unassigned site',
    site_allowed_radius: site ? Number(site.allowed_radius_meters) : null,
    site_latitude: site ? Number(site.latitude) : null,
    site_longitude: site ? Number(site.longitude) : null,
  };
}

export async function enrichLogs(logs) {
  if (!logs || !logs.length) return [];
  const [users, sites] = await Promise.all([
    fetchUsersByIds(logs.map((l) => l.user_id)),
    fetchSitesByIds(logs.map((l) => l.site_id)),
  ]);
  return logs.map((l) => enrichLog(l, users, sites));
}

export async function enrichAlerts(alerts) {
  if (!alerts || !alerts.length) return [];
  const [users, sites] = await Promise.all([
    fetchUsersByIds(alerts.map((a) => a.user_id)),
    fetchSitesByIds(alerts.map((a) => a.site_id)),
  ]);
  return alerts.map((a) => {
    const user = users.get(a.user_id);
    const site = a.site_id ? sites.get(a.site_id) : null;
    return {
      ...a,
      employee_name: user?.full_name || 'Unknown employee',
      employee_code: user?.employee_code || null,
      site_name: site?.name || 'Unassigned site',
    };
  });
}
