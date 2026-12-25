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

const taskSchema = z.object({
  title: z.string().min(2, 'Task title is required').max(160),
  description: z.string().max(1000).optional().nullable(),
  project_id: z.coerce.number().int().positive().nullable().optional(),
  assigned_to: z.coerce.number().int().positive().nullable().optional(),
  task_date: dateField,
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
});

async function listTasks(cid, filters = {}) {
  let q = supabase.from('daily_tasks').select('*').eq('company_id', cid).order('task_date', { ascending: false }).order('created_at', { ascending: false }).limit(500);
  if (filters.date) q = q.eq('task_date', filters.date);
  if (filters.project_id) q = q.eq('project_id', filters.project_id);
  if (filters.assigned_to) q = q.eq('assigned_to', filters.assigned_to);
  if (filters.status) q = q.eq('status', filters.status);
  const { data: rows, error } = await q;
  if (error) throw error;

  const list = rows || [];
  const projectIds = [...new Set(list.map((t) => t.project_id).filter(Boolean))];
  const userIds = [...new Set(list.flatMap((t) => [t.assigned_to, t.created_by]).filter(Boolean))];
  const [projectsRes, usersRes] = await Promise.all([
    projectIds.length ? supabase.from('projects').select('id, name, code').in('id', projectIds) : Promise.resolve({ data: [], error: null }),
    userIds.length ? supabase.from('users').select('id, full_name, employee_code').in('id', userIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (projectsRes.error) throw projectsRes.error;
  if (usersRes.error) throw usersRes.error;

  const projectMap = new Map((projectsRes.data || []).map((p) => [p.id, p]));
  const userMap = new Map((usersRes.data || []).map((u) => [u.id, u]));
  return list.map((t) => ({
    ...t,
    project_name: t.project_id ? projectMap.get(t.project_id)?.name || null : null,
    project_code: t.project_id ? projectMap.get(t.project_id)?.code || null : null,
    employee_name: t.assigned_to ? userMap.get(t.assigned_to)?.full_name || null : null,
    employee_code: t.assigned_to ? userMap.get(t.assigned_to)?.employee_code || null : null,
    created_by_name: t.created_by ? userMap.get(t.created_by)?.full_name || null : null,
    self_assigned: t.created_by != null && t.created_by === t.assigned_to,
  }));
}

function readFilters(query = {}) {
  const date = typeof query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : null;
  const status = ['pending', 'in_progress', 'completed'].includes(query.status) ? query.status : null;
  const project_id = Number(query.project_id) > 0 ? Number(query.project_id) : null;
  const assigned_to = Number(query.assigned_to) > 0 ? Number(query.assigned_to) : null;
  return { date, status, project_id, assigned_to };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const admin = await requireAuth(req, res, ['ADMIN']);
    if (!admin) return;

    const cid = await resolveCompanyId(admin);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    if (req.method === 'GET') {
      const tasks = await listTasks(cid, readFilters(req.query));
      return res.status(200).json({ tasks });
    }

    if (req.method === 'POST') {
      const parsed = taskSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const { data: task, error } = await supabase
        .from('daily_tasks')
        .insert({
          company_id: cid,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          project_id: input.project_id ?? null,
          assigned_to: input.assigned_to ?? null,
          task_date: input.task_date ?? new Date().toISOString().slice(0, 10),
          status: input.status ?? 'pending',
          completed_at: input.status === 'completed' ? new Date().toISOString() : null,
          created_by: admin.id,
        })
        .select('*')
        .single();
      if (error) throw error;
      const tasks = await listTasks(cid, readFilters(req.query));
      return res.status(201).json({ task: tasks.find((t) => t.id === task.id), tasks });
    }

    if (req.method === 'PUT') {
      const body = req.body || {};
      const id = Number(body.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid task id is required' });
      const parsed = taskSchema.partial().safeParse(body);
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const updates = { updated_at: new Date().toISOString() };
      if (input.title !== undefined) updates.title = input.title.trim();
      if (input.description !== undefined) updates.description = input.description?.trim() || null;
      if (input.project_id !== undefined) updates.project_id = input.project_id ?? null;
      if (input.assigned_to !== undefined) updates.assigned_to = input.assigned_to ?? null;
      if (input.task_date !== undefined) updates.task_date = input.task_date ?? new Date().toISOString().slice(0, 10);
      if (input.status !== undefined) {
        updates.status = input.status;
        updates.completed_at = input.status === 'completed' ? new Date().toISOString() : null;
      }

      const { data: updated, error } = await supabase
        .from('daily_tasks')
        .update(updates)
        .eq('id', id)
        .eq('company_id', cid)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!updated) return sendError(res, 404, 'TASK_NOT_FOUND', { message: 'Task not found' });
      const tasks = await listTasks(cid, readFilters(req.query));
      return res.status(200).json({ task: tasks.find((t) => t.id === id), tasks });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query?.id ?? req.body?.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid task id is required' });
      const { error } = await supabase.from('daily_tasks').delete().eq('id', id).eq('company_id', cid);
      if (error) throw error;
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[admin/daily-tasks] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
