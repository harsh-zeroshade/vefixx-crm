// Resolve the company (tenant) id for an authenticated user.
import supabase from '../../handlers/db-client.js';

export async function resolveCompanyId(user) {
  if (!user) return null;
  const { data: row, error } = await supabase
    .from('users')
    .select('company_id, email, role')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (row?.company_id) return row.company_id;
  // Old admin accounts made before company_id was stored on users.
  if (row?.role === 'ADMIN' || user.role === 'ADMIN') {
    const { data: company, error: companyErr } = await supabase
      .from('companies')
      .select('id')
      .eq('email', (row?.email || user.email || '').toLowerCase())
      .maybeSingle();
    if (companyErr) throw companyErr;
    if (company?.id) return company.id;
  }
  return null;
}
