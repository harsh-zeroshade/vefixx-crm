// Resolve the company (tenant) id for an authenticated user.
import supabase from '../../handlers/db-client.js';

export async function resolveCompanyId(user) {
  if (!user) return null;
  // Fast path: requireAuth already loaded company_id with the user row.
  if (user.company_id) return user.company_id;

  const { data: row, error } = await supabase
    .from('users')
    .select('company_id, email, role, site_id')
    .eq('id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (row?.company_id) return row.company_id;

  // Employee rows created before company_id was stored: use the company of the assigned site.
  if (row?.site_id) {
    const { data: site, error: siteErr } = await supabase
      .from('geofence_sites')
      .select('company_id')
      .eq('id', row.site_id)
      .maybeSingle();
    if (siteErr) throw siteErr;
    if (site?.company_id) return site.company_id;
  }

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
