import { z } from 'zod';
import supabase from '../db-client.js';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../../lib/api/http.js';
import { requireAuth, publicUser, invalidateUserCache } from '../../lib/api/auth.js';

const schema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
});

// GET/PUT /api/auth/profile — admin account profile page.
export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'PUT') return methodNotAllowed(res);
  try {
    const user = await requireAuth(req, res, ['ADMIN', 'EMPLOYEE']);
    if (!user) return;

    if (req.method === 'GET') {
      let company = null;
      if (user.company_id) {
        const { data } = await supabase
          .from('companies')
          .select('id, name, email, phone, industry, created_at')
          .eq('id', user.company_id)
          .maybeSingle();
        company = data || null;
      }
      return res.status(200).json({ user: publicUser(user), company });
    }

    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return sendError(res, 400, 'VALIDATION_ERROR', { details: zodDetails(parsed.error) });
    const updates = {};
    if (parsed.data.full_name !== undefined) updates.full_name = parsed.data.full_name;
    if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone || null;
    if (Object.keys(updates).length === 0) return sendError(res, 400, 'VALIDATION_ERROR', { message: 'No fields to update' });

    const { data: updated, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', user.id)
      .select('*')
      .single();
    if (error) throw error;
    invalidateUserCache(user.id);
    return res.status(200).json({ ok: true, user: publicUser({ ...user, ...updated }) });
  } catch (err) {
    console.error('[auth/profile] error:', err);
    return sendError(res, 500, 'INTERNAL_ERROR', { message: err.message });
  }
}
