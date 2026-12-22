import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth } from '../../lib/api/auth.js';
import { resolveCompanyId } from '../../lib/api/company.js';

const statusSchema = z.object({
  id: z.coerce.number().int().positive(),
  status: z.enum(['pending', 'in_progress', 'completed']),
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

/** Tasks assigned to the signed-in employee (mobile app). */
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
      return res.status(200).json({ tasks: await shapeTasks(data || []) });
    }

    if (req.method === 'PUT') {
      const parsed = statusSchema.safeParse(req.body || {});
      if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
      const { id, status } = parsed.data;
      const { data: updated, error } = await supabase
        .from('daily_tasks')
        .update({
          status,
          completed_at: status === 'completed' ? new Date().toISOString() : null,
          updated_at: new Date().toISOString(),
        })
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
      return res.status(200).json({ task: tasks[0] || null });
    }

    return methodNotAllowed(res);
  } catch (err) {
    console.error('[employee/daily-tasks] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
