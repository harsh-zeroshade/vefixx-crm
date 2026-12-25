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

const statusSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
  title: z.string().min(2, 'Task title is required').max(160).optional(),
  description: z.string().max(1000).optional().nullable(),
  task_date: dateField,
});

const createSchema = z.object({
  title: z.string().min(2, 'Task title is required').max(160),
  description: z.string().max(1000).optional().nullable(),
  task_date: dateField,
  status: z.enum(['pending', 'in_progress', 'completed']).optional(),
});

async function shapeTasks(rows) {
  const projectIds = [...new Set(rows.map((t) => t.project_id).filter(Boolean))];
  let projectMap = new Map();
  if (projectIds.length) {
    const { data, error } = await supabase.from('projects').select('id, name, code').in('id', projectIds);
    if (error) throw error;
    projectMap = new Map((data || []).map((p) => [p.id, p]));
  }
  return rows.map((t) => ({
    ...t,
    project_name: t.project_id ? projectMap.get(t.project_id)?.name || null : null,
    project_code: t.project_id ? projectMap.get(t.project_id)?.code || null : null,
  }));
}

/**
 * Daily tasks for the signed-in employee (mobile app).
 * GET  -> tasks assigned to the employee, plus tasks the employee added for self.
 * POST -> add a personal task (created by the employee for self).
 * PUT  -> change status or edit a task the employee added for self.
 */
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  try {
    const user = await requireAuth(req, res, ['EMPLOYEE', 'ADMIN']);
    if (!user) return;

    const cid = await resolveCompanyId(user);
    if (!cid) return sendError(res, 400, 'NO_COMPANY', { message: 'No company assigned to this account.' });

    if (req.method === 'GET') {
      let q = supabase
        .from('daily_tasks')
        .select('*')
        .eq('company_id', cid)
        .eq('assigned_to', user.id)
        .order('task_date', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100);
      const date = typeof req.query?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : null;
      if (date) q = q.eq('task_date', date);
      const { data, error } = await q;
      if (error) throw error;
      const tasks = await shapeTasks(data || []);
      return res.status(200).json({
        tasks: tasks.map((t) => ({ ...t, self_assigned: t.created_by != null && t.created_by === t.assigned_to })),
      });
    }

    if (req.method === 'POST') {
      const parsed = createSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const input = parsed.data;
      const status = input.status ?? 'pending';
      const { data: task, error } = await supabase
        .from('daily_tasks')
        .insert({
          company_id: cid,
          title: input.title.trim(),
          description: input.description?.trim() || null,
          project_id: null,
          assigned_to: user.id,
          task_date: input.task_date ?? new Date().toISOString().slice(0, 10),
          status,
          completed_at: status === 'completed' ? new Date().toISOString() : null,
          created_by: user.id,
        })
        .select('*')
        .single();
      if (error) throw error;
      const tasks = await shapeTasks([task]);
      return res.status(201).json({ task: { ...tasks[0], self_assigned: true } });
    }

    if (req.method === 'PUT') {
      const parsed = statusSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const { id, status } = parsed.data;

      const { data: existing, error: readExisting } = await supabase
        .from('daily_tasks')
        .select('id, created_by, assigned_to, status')
        .eq('id', id)
        .eq('company_id', cid)
        .eq('assigned_to', user.id)
        .maybeSingle();
      if (readExisting) throw readExisting;
      if (!existing) return sendError(res, 404, 'TASK_NOT_FOUND', { message: 'Task not found' });

      const updates = { updated_at: new Date().toISOString() };
      if (status !== undefined) {
        updates.status = status;
        updates.completed_at = status === 'completed' ? new Date().toISOString() : null;
      }

      // An employee can edit the text of a task they added for themselves.
      const isOwnTask = existing.created_by != null && existing.created_by === existing.assigned_to;
      if (isOwnTask) {
        if (parsed.data.title !== undefined) updates.title = parsed.data.title.trim();
        if (parsed.data.description !== undefined) updates.description = parsed.data.description?.trim() || null;
        if (parsed.data.task_date !== undefined && parsed.data.task_date) updates.task_date = parsed.data.task_date;
      }

      const { data: updated, error } = await supabase
        .from('daily_tasks')
        .update(updates)
        .eq('id', id)
        .eq('company_id', cid)
        .eq('assigned_to', user.id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!updated) return sendError(res, 404, 'TASK_NOT_FOUND', { message: 'Task not found' });
      const { data: rows, error: readErr } = await supabase.from('daily_tasks').select('*').eq('id', id).eq('assigned_to', user.id);
      if (readErr) throw readErr;
      const tasks = await shapeTasks(rows || []);
      return res.status(200).json({
        task: tasks[0] ? { ...tasks[0], self_assigned: tasks[0].created_by != null && tasks[0].created_by === tasks[0].assigned_to } : null,
      });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query?.id ?? req.body?.id);
      if (!Number.isInteger(id) || id <= 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'A valid task id is required' });
      const { data: existing, error: readExisting } = await supabase
        .from('daily_tasks')
        .select('id, created_by, assigned_to')
        .eq('id', id)
        .eq('company_id', cid)
        .maybeSingle();
      if (readExisting) throw readExisting;
      if (!existing) return sendError(res, 404, 'TASK_NOT_FOUND', { message: 'Task not found' });
      const isOwnTask = existing.assigned_to === user.id && existing.created_by === user.id;
      if (!isOwnTask) return sendError(res, 403, 'FORBIDDEN', { message: 'You can delete only tasks you added yourself.' });
      const { error } = await supabase.from('daily_tasks').delete().eq('id', id).eq('company_id', cid);
      if (error) throw error;
      return res.status(200).json({ ok: true, id });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[employee/daily-tasks] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
