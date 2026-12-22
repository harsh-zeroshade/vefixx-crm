import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

const dateField = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .optional()
  .nullable()
  .or(z.literal('').transform(() => null));

const projectSchema = z.object({
  name: z.string().min(2, 'Project name is required').max(120),
  code: z.string().max(24).optional().nullable(),
  description: z.string().max(1000).optional().nullable(),
  site_id: z.coerce.number().int().positive().nullable().optional(),
  start_date: dateField,
  end_date: dateField,
  status: z.enum(['planning', 'active', 'on_hold', 'completed']).optional(),
});

async function listProjects(cid) {
  const [projectsRes, sitesRes, tasksRes] = await Promise.all([
    supabase.from('projects').select('*').eq('company_id', cid).order('created_at', { ascending: false }),
    supabase.from('geofence_sites').select('id, name'),
    supabase.from('daily_tasks').select('id, project_id, status').eq('company_id', cid),
  ]);
  if (projectsRes.error) throw projectsRes.error;
  if (sitesRes.error) throw sitesRes.error;
  if (tasksRes.error) throw tasksRes.error;

  const siteMap = new Map((sitesRes.data || []).map((s) => [s.id, s.name]));
  const tasks = tasksRes.data || [];

  return (projectsRes.data || []).map((p) => {
    const own = tasks.filter((t) => t.project_id === p.id);
    return {
      ...p,
      site_name: p.site_id ? siteMap.get(p.site_id) || null : null,
      task_count: own.length,
      completed_task_count: own.filter((t) => t.status === 'completed').length,
    };
  });
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    if (req.method === 'GET') {
      const projects = await listProjects(cid);
      return res.status(200).json({ projects });
    }

    if (req.method === 'POST') {
      const parsed = projectSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      if (input.start_date && input.end_date && input.end_date < input.start_date) {
        return sendError(res, 400, 'VALIDATION_ERROR', { message: 'End date must be on or after the start date' });
      }
      const { data: project, error } = await supabase
        .from('projects')
        .insert({
          company_id: cid,
          name: input.name.trim(),
          code: input.code?.trim() || null,
          description: input.description?.trim() || null,
          site_id: input.site_id ?? null,
          start_date: input.start_date ?? null,
          end_date: input.end_date ?? null,
          status: input.status ?? 'active',
          created_by: admin.id,
        })
        .select('*')
        .single();
      if (error) throw error;
      const projects = await listProjects(cid);
      return res.status(201).json({ project: projects.find((p) => p.id === project.id), projects });
    }

    if (req.method === 'PUT') {
      const body = req.body || {};
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid project id is required' });
      const parsed = projectSchema.partial().safeParse(body);
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const updates = { updated_at: new Date().toISOString() };
      if (input.name !== undefined) updates.name = input.name.trim();
      if (input.code !== undefined) updates.code = input.code?.trim() || null;
      if (input.description !== undefined) updates.description = input.description?.trim() || null;
      if (input.site_id !== undefined) updates.site_id = input.site_id ?? null;
      if (input.start_date !== undefined) updates.start_date = input.start_date ?? null;
      if (input.end_date !== undefined) updates.end_date = input.end_date ?? null;
      if (input.status !== undefined) updates.status = input.status;

      const { data: existing, error: findErr } = await supabase
        .from('projects')
        .select('id, start_date, end_date')
        .eq('id', id)
        .eq('company_id', cid)
        .maybeSingle();
      if (findErr) throw findErr;
      if (!existing) return sendError(res, 404, 'PROJECT_NOT_FOUND', { message: 'Project not found' });
      if (updates.start_date && updates.end_date && updates.end_date < updates.start_date) {
        return sendError(res, 400, 'VALIDATION_ERROR', { message: 'End date must be on or after the start date' });
      }

      const { error } = await supabase.from('projects').update(updates).eq('id', id).eq('company_id', cid);
      if (error) throw error;
      const projects = await listProjects(cid);
      return res.status(200).json({ project: projects.find((p) => p.id === id), projects });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query?.id ?? req.body?.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid project id is required' });
      const { error } = await supabase.from('projects').delete().eq('id', id).eq('company_id', cid);
      if (error) throw error;
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[admin/projects] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
