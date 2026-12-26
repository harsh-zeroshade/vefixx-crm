import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';
import { officeHoursForSite } from '../../lib/api/attendance-core.js';

const hhmm = z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM (24 hour)');

const siteSchema = z.object({
  name: z.string().min(2, 'Site name is required').max(80),
  address: z.string().max(200).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  allowed_radius_meters: z.coerce.number().int('Radius must be a whole number').min(50, 'Minimum radius is 50 m').max(500, 'Maximum radius is 500 m'),
  standard_shift_hours: z.coerce.number().min(1).max(16).optional(),
  shift_start_time: hhmm.optional(),
  late_after_time: hhmm.optional(),
  lunch_start_time: hhmm.optional(),
  lunch_end_time: hhmm.optional(),
  shift_end_time: hhmm.optional(),
  overtime_after_time: hhmm.optional(),
  is_active: z.boolean().optional(),
  employee_ids: z.array(z.coerce.number().int().positive()).optional(),
});

async function listSites(cid) {
  const [sitesRes, usersRes, activeRes] = await Promise.all([
    supabase.from('geofence_sites').select('*').eq('company_id', cid).order('name', { ascending: true }),
    supabase.from('users').select('id, full_name, employee_code, email, site_id, role, is_active, company_id').eq('role', 'EMPLOYEE').eq('company_id', cid).order('full_name'),
    supabase.from('attendance_logs').select('id, user_id, site_id, status, company_id').eq('status', 'PUNCHED_IN').eq('company_id', cid),
  ]);
  if (sitesRes.error) throw sitesRes.error;
  if (usersRes.error) throw usersRes.error;
  if (activeRes.error) throw activeRes.error;
  const activeUserIds = new Set((activeRes.data || []).map((l) => l.user_id));
  const users = usersRes.data || [];
  return (sitesRes.data || []).map((site) => {
    const assigned = users.filter((u) => u.site_id === site.id);
    return {
      ...site,
      latitude: Number(site.latitude),
      longitude: Number(site.longitude),
      allowed_radius_meters: Number(site.allowed_radius_meters),
      standard_shift_hours: Number(site.standard_shift_hours) || 8,
      ...officeHoursForSite(site),
      assigned_count: assigned.length,
      active_count: assigned.filter((u) => activeUserIds.has(u.id)).length,
      assigned_employees: assigned.map((u) => ({ id: u.id, full_name: u.full_name, employee_code: u.employee_code, email: u.email })),
    };
  });
}

async function syncAssignments(cid, siteId, employeeIds) {
  // Never move employees from another company or an admin account.
  const { data: validRows, error: validErr } = await supabase
    .from('users')
    .select('id')
    .eq('company_id', cid)
    .eq('role', 'EMPLOYEE');
  if (validErr) throw validErr;
  const allowed = new Set((validRows || []).map((u) => u.id));
  const ids = [...new Set(employeeIds || [])].filter((id) => allowed.has(id));

  // Unassign employees that were at this site but are no longer selected
  const { data: current, error: curErr } = await supabase.from('users').select('id').eq('site_id', siteId).eq('role', 'EMPLOYEE').eq('company_id', cid);
  if (curErr) throw curErr;
  const toRemove = (current || []).map((u) => u.id).filter((id) => !ids.includes(id));
  if (toRemove.length) {
    const { error } = await supabase.from('users').update({ site_id: null }).in('id', toRemove).eq('company_id', cid);
    if (error) throw error;
  }
  if (ids.length) {
    const { error } = await supabase.from('users').update({ site_id: siteId }).in('id', ids).eq('company_id', cid);
    if (error) throw error;
  }
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    if (req.method === 'GET') {
      const sites = await listSites(cid);
      return res.status(200).json({ sites });
    }

    if (req.method === 'POST') {
      const parsed = siteSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const { data: site, error } = await supabase
        .from('geofence_sites')
        .insert({
          company_id: cid,
          name: input.name.trim(),
          address: input.address || null,
          latitude: input.latitude,
          longitude: input.longitude,
          allowed_radius_meters: input.allowed_radius_meters,
          standard_shift_hours: input.standard_shift_hours ?? 8,
          ...officeHoursForSite(input),
          is_active: input.is_active ?? true,
          created_by: admin.id,
        })
        .select('*')
        .single();
      if (error) throw error;
      if (input.employee_ids) await syncAssignments(cid, site.id, input.employee_ids);
      const sites = await listSites(cid);
      return res.status(201).json({ site: sites.find((s) => s.id === site.id), sites });
    }

    if (req.method === 'PUT') {
      const body = req.body || {};
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid site id is required' });
      const parsed = siteSchema.partial().safeParse(body);
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const updates = {};
      if (input.name !== undefined) updates.name = input.name.trim();
      if (input.address !== undefined) updates.address = input.address || null;
      if (input.latitude !== undefined) updates.latitude = input.latitude;
      if (input.longitude !== undefined) updates.longitude = input.longitude;
      if (input.allowed_radius_meters !== undefined) updates.allowed_radius_meters = input.allowed_radius_meters;
      if (input.standard_shift_hours !== undefined) updates.standard_shift_hours = input.standard_shift_hours;
      for (const key of ['shift_start_time', 'late_after_time', 'lunch_start_time', 'lunch_end_time', 'shift_end_time', 'overtime_after_time']) {
        if (input[key] !== undefined) updates[key] = input[key];
      }
      if (input.is_active !== undefined) updates.is_active = input.is_active;
      const { data: site, error } = await supabase
        .from('geofence_sites')
        .update(updates)
        .eq('id', id)
        .eq('company_id', cid)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      if (!site) return sendError(res, 404, 'SITE_NOT_FOUND', { message: 'Site not found' });
      if (input.employee_ids !== undefined) await syncAssignments(cid, id, input.employee_ids);
      const sites = await listSites(cid);
      return res.status(200).json({ site: sites.find((s) => s.id === id), sites });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query?.id ?? req.body?.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid site id is required' });
      const { error } = await supabase.from('geofence_sites').delete().eq('id', id).eq('company_id', cid);
      if (error) throw error;
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[admin/sites] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
