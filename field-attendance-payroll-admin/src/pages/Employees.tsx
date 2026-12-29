import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BadgeCheck,
  CircleDot,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Badge,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  Modal,
  PageHeader,
  Skeleton,
  Spinner,
  useToast,
} from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import { fmtCurrency, fmtTimeUTC } from '../lib/format';
import type { Site, User } from '../lib/types';

interface EmployeeForm {
  id: number | null;
  full_name: string;
  email: string;
  password: string;
  phone: string;
  employee_code: string;
  bank_account: string;
  bank_ifsc: string;
  bank_account_name: string;
  site_id: string;
  monthly_base_salary: string;
  standard_shift_hours: string;
  is_active: boolean;
}

const EMPTY_FORM: EmployeeForm = {
  id: null,
  full_name: '',
  email: '',
  password: '',
  phone: '',
  employee_code: '',
  bank_account: '',
  bank_ifsc: '',
  bank_account_name: '',
  site_id: '',
  monthly_base_salary: '32000',
  standard_shift_hours: '8',
  is_active: true,
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const BANK_NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,99}$/;

export default function Employees() {
  const { push } = useToast();
  const [employees, setEmployees] = useState<User[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<EmployeeForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [empRes, siteRes] = await Promise.all([endpoints.listEmployees(), endpoints.listSites()]);
      setEmployees(empRes.employees);
      setSites(siteRes.sites);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Auto-refresh roster and on-shift status every 20s.
  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load();
    }, 20000);
    return () => window.clearInterval(t);
  }, [load]);

  const stats = useMemo(() => {
    return {
      total: employees.length,
      active: employees.filter((e) => e.is_active).length,
      onShift: employees.filter((e) => e.active_shift_id).length,
      unassigned: employees.filter((e) => !e.site_id).length,
    };
  }, [employees]);

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setFormError(null);
  };

  const openEdit = (emp: User) => {
    setForm({
      id: emp.id,
      full_name: emp.full_name,
      email: emp.email,
      password: '',
      phone: emp.phone || '',
      employee_code: emp.employee_code || '',
      bank_account: emp.bank_account || '',
      bank_ifsc: emp.bank_ifsc || '',
      bank_account_name: emp.bank_account_name || '',
      site_id: emp.site_id ? String(emp.site_id) : '',
      monthly_base_salary: String(emp.monthly_base_salary ?? 0),
      standard_shift_hours: String(emp.standard_shift_hours ?? 8),
      is_active: emp.is_active,
    });
    setFormError(null);
  };

  const validate = (f: EmployeeForm): string | null => {
    if (f.full_name.trim().length < 2) return 'Full name must be at least 2 characters.';
    if (!f.id && !EMAIL_RE.test(f.email.trim())) return 'Enter a valid work email address.';
    if (!f.id && f.password.length < 8) return 'Temporary password must be at least 8 characters.';
    if (!f.id && !(/[A-Za-z]/.test(f.password) && /[0-9]/.test(f.password))) {
      return 'Temporary password must include at least one letter and one number.';
    }
    const salary = Number(f.monthly_base_salary);
    if (!Number.isFinite(salary) || salary < 0) return 'Monthly base salary must be 0 or more.';
    const shift = Number(f.standard_shift_hours);
    if (!Number.isFinite(shift) || shift < 1 || shift > 16) return 'Standard shift hours must be between 1 and 16.';
    const account = f.bank_account.trim();
    if (account && !/^[0-9]{9,18}$/.test(account)) return 'Bank account number must be 9 to 18 digits.';
    const ifsc = f.bank_ifsc.trim().toUpperCase();
    if (ifsc && !IFSC_RE.test(ifsc)) return 'IFSC code must be 11 characters, for example SBIN0001234.';
    const bankName = f.bank_account_name.trim();
    if (bankName && !BANK_NAME_RE.test(bankName)) return 'Full name can use letters, spaces, dot and hyphen only.';
    return null;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    const validation = validate(form);
    if (validation) {
      setFormError(validation);
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (form.id) {
        await endpoints.updateEmployee({
          id: form.id,
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          employee_code: form.employee_code.trim() || null,
          bank_account: form.bank_account.trim() || null,
          bank_ifsc: form.bank_ifsc.trim().toUpperCase() || null,
          bank_account_name: form.bank_account_name.trim() || null,
          site_id: form.site_id ? Number(form.site_id) : null,
          monthly_base_salary: Number(form.monthly_base_salary),
          standard_shift_hours: Number(form.standard_shift_hours),
          is_active: form.is_active,
        });
        push({ tone: 'success', title: 'Employee updated', message: `${form.full_name.trim()} saved.` });
      } else {
        await endpoints.createEmployee({
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
          password: form.password,
          phone: form.phone.trim() || null,
          employee_code: form.employee_code.trim() || null,
          bank_account: form.bank_account.trim() || null,
          bank_ifsc: form.bank_ifsc.trim().toUpperCase() || null,
          bank_account_name: form.bank_account_name.trim() || null,
          site_id: form.site_id ? Number(form.site_id) : null,
          monthly_base_salary: Number(form.monthly_base_salary),
          standard_shift_hours: Number(form.standard_shift_hours),
        });
        push({
          tone: 'success',
          title: 'Employee created',
          message: `${form.full_name.trim()} can sign in with ${form.email.trim().toLowerCase()} and the password you set.`,
        });
      }
      setForm(null);
      await load();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await endpoints.deleteEmployee(deleteTarget.id);
      push({ tone: 'success', title: 'Employee deleted', message: `${deleteTarget.full_name} and their attendance history were removed.` });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      push({ tone: 'error', title: 'Delete failed', message: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const confirmResetFace = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      await endpoints.resetEmployeeFace(resetTarget.id);
      push({
        tone: 'success',
        title: 'Face verification reset',
        message: `${resetTarget.full_name} must set up their face again in the app before punching.`,
      });
      setResetTarget(null);
      await load();
    } catch (err) {
      push({ tone: 'error', title: 'Reset failed', message: errorMessage(err) });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="People"
        title="Field employees"
        subtitle="Create field accounts, assign them to a geofence site and set the salary inputs used by payroll."
        actions={
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add employee
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
            <Users className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#546A85]">Total staff</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">{stats.total}</div>
          </div>
        </div>
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
            <BadgeCheck className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#546A85]">Active accounts</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">{stats.active}</div>
          </div>
        </div>
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#38BDF8]/25 bg-[#38BDF8]/10 text-[#38BDF8]">
            <CircleDot className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#546A85]">On shift now</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">{stats.onShift}</div>
          </div>
        </div>
        <div className="panel-inset flex items-center gap-3 p-4">
          <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#FBBF24]/25 bg-[#FBBF24]/10 text-[#FBBF24]">
            <MapPin className="h-[18px] w-[18px]" />
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#546A85]">Unassigned</div>
            <div className="font-display text-xl font-semibold text-[#F0F5FF]">{stats.unassigned}</div>
          </div>
        </div>
      </div>

      <div className="panel overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-4 w-44" />
                <Skeleton className="hidden h-4 w-32 sm:block" />
                <Skeleton className="ml-auto h-4 w-24" />
              </div>
            ))}
          </div>
        ) : employees.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="h-5 w-5" />}
            title="No field employees yet"
            message="Create your first field account, then assign them to a geofence site so they can punch in."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" />
                Add employee
              </button>
            }
          />
        ) : (
          <>
            <div className="hidden overflow-x-auto scroll-thin md:block">
              <table className="table-base min-w-[920px]">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Contact</th>
                    <th>Assigned site</th>
                    <th className="text-right">Monthly base</th>
                    <th className="text-right">Shift</th>
                    <th>Bank</th>
                    <th>Face</th>
                    <th>Status</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {employees.map((emp) => (
                    <tr key={emp.id} className={emp.is_active ? '' : 'opacity-55'}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={emp.full_name} size="md" />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-medium text-[#F0F5FF]">{emp.full_name}</div>
                            <div className="mono text-[11px] text-[#546A85]">{emp.employee_code || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="max-w-[200px] truncate text-[#A8BDD4]">{emp.email}</div>
                        <div className="mono text-[11px] text-[#546A85]">{emp.phone || '—'}</div>
                      </td>
                      <td>
                        {emp.site_name ? (
                          <span className="inline-flex items-center gap-1.5 text-[#C8D8EC]">
                            <MapPin className="h-3.5 w-3.5 text-[#3B82F6]" />
                            {emp.site_name}
                          </span>
                        ) : (
                          <Badge tone="amber">Unassigned</Badge>
                        )}
                      </td>
                      <td className="mono text-right text-[#F0F5FF]">{fmtCurrency(emp.monthly_base_salary)}</td>
                      <td className="mono text-right text-[#A8BDD4]">{emp.standard_shift_hours} h</td>
                      <td>
                        {emp.bank_account || emp.bank_ifsc || emp.bank_account_name ? (
                          <>
                            <Badge tone="lime">Added</Badge>
                            {emp.bank_account && (
                              <div className="mono mt-1 text-[10px] text-[#546A85]">
                                ••••{emp.bank_account.slice(-4)}
                              </div>
                            )}
                          </>
                        ) : (
                          <Badge tone="amber">Not added</Badge>
                        )}
                      </td>
                      <td>
                        {emp.face_enrolled ? (
                          <>
                            <Badge tone="lime">
                              <BadgeCheck className="h-3 w-3" /> Verified
                            </Badge>
                            {emp.face_enrolled_at && (
                              <div className="mono mt-1 text-[10px] text-[#546A85]">{fmtTimeUTC(emp.face_enrolled_at)}</div>
                            )}
                          </>
                        ) : (
                          <Badge tone="amber">Not set up</Badge>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {emp.is_active ? <Badge tone="lime">Active</Badge> : <Badge tone="muted">Disabled</Badge>}
                          {emp.active_shift_id && (
                            <Badge tone="cyan">
                              <CircleDot className="h-3 w-3" /> On shift
                            </Badge>
                          )}
                        </div>
                        {emp.active_punch_in_time && (
                          <div className="mono mt-1 text-[10px] text-[#546A85]">since {fmtTimeUTC(emp.active_punch_in_time)}</div>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          {emp.face_enrolled && (
                            <button
                              type="button"
                              className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-[#8AA3C0] transition hover:bg-amber-400/10 hover:text-amber-300"
                              onClick={() => setResetTarget(emp)}
                              title="Reset face verification"
                            >
                              Reset face
                            </button>
                          )}
                          <button
                            type="button"
                            className="rounded-lg p-2 text-[#8AA3C0] transition hover:bg-white/5 hover:text-[#3B82F6]"
                            onClick={() => openEdit(emp)}
                            title="Edit employee"
                            aria-label={`Edit ${emp.full_name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="rounded-lg p-2 text-[#8AA3C0] transition hover:bg-[#F87171]/10 hover:text-[#F87171]"
                            onClick={() => setDeleteTarget(emp)}
                            title="Delete employee"
                            aria-label={`Delete ${emp.full_name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-white/[0.06] md:hidden">
              {employees.map((emp) => (
                <div key={emp.id} className={`p-4 ${emp.is_active ? '' : 'opacity-55'}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={emp.full_name} size="md" />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[#F0F5FF]">{emp.full_name}</div>
                        <div className="truncate text-[11px] text-[#8AA3C0]">
                          {emp.employee_code || '—'} · {emp.email}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      {emp.is_active ? <Badge tone="lime">Active</Badge> : <Badge tone="muted">Disabled</Badge>}
                      {emp.face_enrolled ? <Badge tone="lime">Face verified</Badge> : <Badge tone="amber">Face not set up</Badge>}
                      {emp.active_shift_id && <Badge tone="cyan">On shift</Badge>}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#8AA3C0]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[#3B82F6]" />
                      {emp.site_name || 'Unassigned'}
                    </span>
                    <span>
                      Base <span className="mono text-[#F0F5FF]">{fmtCurrency(emp.monthly_base_salary)}</span>
                    </span>
                    <span>
                      Shift <span className="mono text-[#F0F5FF]">{emp.standard_shift_hours} h</span>
                    </span>
                    <span>
                      Bank{' '}
                      <span className="mono text-[#F0F5FF]">
                        {emp.bank_account || emp.bank_ifsc || emp.bank_account_name ? 'Added' : 'Not added'}
                      </span>
                    </span>
                    <span className="ml-auto flex items-center gap-1">
                      {emp.face_enrolled && (
                        <button
                          type="button"
                          className="rounded-lg px-2 py-1.5 text-[11px] font-semibold text-[#8AA3C0] hover:bg-amber-400/10 hover:text-amber-300"
                          onClick={() => setResetTarget(emp)}
                        >
                          Reset face
                        </button>
                      )}
                      <button
                        type="button"
                        className="rounded-lg p-2 text-[#8AA3C0] hover:bg-white/5 hover:text-[#3B82F6]"
                        onClick={() => openEdit(emp)}
                        aria-label={`Edit ${emp.full_name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="rounded-lg p-2 text-[#8AA3C0] hover:bg-[#F87171]/10 hover:text-[#F87171]"
                        onClick={() => setDeleteTarget(emp)}
                        aria-label={`Delete ${emp.full_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add / edit modal */}
      <Modal
        open={Boolean(form)}
        onClose={() => setForm(null)}
        title={form?.id ? 'Edit employee' : 'Add field employee'}
        subtitle={form?.id ? 'Update assignment, salary inputs and account status.' : 'Creates an EMPLOYEE account that can sign in to the mobile app.'}
        maxWidth="max-w-xl"
      >
        {form && (
          <form onSubmit={submit} noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="emp-name">
                  Full name
                </label>
                <input
                  id="emp-name"
                  className="field"
                  placeholder="e.g. Arjun Sharma"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  maxLength={80}
                />
              </div>

              <div>
                <label className="label" htmlFor="emp-email">
                  Work email
                </label>
                <input
                  id="emp-email"
                  type="email"
                  className="field"
                  placeholder="employee@yourcompany.in"
                  value={form.email}
                  disabled={Boolean(form.id)}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>

              {form.id ? (
                <div>
                  <label className="label" htmlFor="emp-code">
                    Employee code
                  </label>
                  <input
                    id="emp-code"
                    className="field mono"
                    placeholder="EMP-1010"
                    value={form.employee_code}
                    onChange={(e) => setForm({ ...form, employee_code: e.target.value })}
                  />
                </div>
              ) : (
                <div>
                  <label className="label" htmlFor="emp-password">
                    Temporary password
                  </label>
                  <input
                    id="emp-password"
                    type="text"
                    className="field mono"
                    placeholder="min. 8 characters (letter + number)"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              )}

              <div>
                <label className="label" htmlFor="emp-phone">
                  Phone <span className="normal-case tracking-normal text-[#546A85]">(optional)</span>
                </label>
                <input
                  id="emp-phone"
                  className="field mono"
                  placeholder="+91 98765 43210"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>

              {!form.id && (
                <div>
                  <label className="label" htmlFor="emp-code-new">
                    Employee code
                  </label>
                  <input
                    id="emp-code-new"
                    className="field mono"
                    placeholder="EMP-1010"
                    value={form.employee_code}
                    onChange={(e) => setForm({ ...form, employee_code: e.target.value })}
                  />
                </div>
              )}

              <div className={form.id ? 'sm:col-span-2' : ''}>
                <label className="label" htmlFor="emp-site">
                  Assigned geofence site
                </label>
                <select
                  id="emp-site"
                  className="field"
                  value={form.site_id}
                  onChange={(e) => setForm({ ...form, site_id: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name} · {site.allowed_radius_meters} m
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label" htmlFor="emp-salary">
                  Monthly base salary (INR)
                </label>
                <input
                  id="emp-salary"
                  type="number"
                  min={0}
                  step="50"
                  className="field mono"
                  value={form.monthly_base_salary}
                  onChange={(e) => setForm({ ...form, monthly_base_salary: e.target.value })}
                />
              </div>

              <div>
                <label className="label" htmlFor="emp-shift">
                  Standard shift hours
                </label>
                <input
                  id="emp-shift"
                  type="number"
                  min={1}
                  max={16}
                  step={0.5}
                  className="field mono"
                  value={form.standard_shift_hours}
                  onChange={(e) => setForm({ ...form, standard_shift_hours: e.target.value })}
                />
              </div>

              <div className="sm:col-span-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#546A85]">Bank details (optional)</div>
              </div>

              <div>
                <label className="label" htmlFor="emp-bank-account">
                  Bank account number
                </label>
                <input
                  id="emp-bank-account"
                  className="field mono"
                  inputMode="numeric"
                  placeholder="e.g. 123456789012"
                  value={form.bank_account}
                  onChange={(e) => setForm({ ...form, bank_account: e.target.value.replace(/\D/g, '').slice(0, 18) })}
                  maxLength={18}
                />
              </div>

              <div>
                <label className="label" htmlFor="emp-bank-ifsc">
                  IFSC code
                </label>
                <input
                  id="emp-bank-ifsc"
                  className="field mono uppercase"
                  placeholder="e.g. SBIN0001234"
                  value={form.bank_ifsc}
                  onChange={(e) => setForm({ ...form, bank_ifsc: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11) })}
                  maxLength={11}
                />
              </div>

              <div className="sm:col-span-2">
                <label className="label" htmlFor="emp-bank-name">
                  Full name
                </label>
                <input
                  id="emp-bank-name"
                  className="field"
                  placeholder="Name as in bank account"
                  value={form.bank_account_name}
                  onChange={(e) => setForm({ ...form, bank_account_name: e.target.value.slice(0, 100) })}
                  maxLength={100}
                />
              </div>

              {form.id && (
                <div className="sm:col-span-2">
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3.5 py-3">
                    <span>
                      <span className="block text-sm font-medium text-[#F0F5FF]">Account active</span>
                      <span className="block text-[11px] text-[#546A85]">Disabled accounts cannot sign in or punch in.</span>
                    </span>
                    <input
                      type="checkbox"
                      className="h-5 w-5 accent-[#c8f751]"
                      checked={form.is_active}
                      onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                    />
                  </label>
                </div>
              )}
            </div>

            <div className="panel-inset mt-4 px-3.5 py-3 text-[11px] leading-relaxed text-[#8AA3C0]">
              Hourly rate = monthly base ÷ (working days in month × shift hours). The employee must change this temporary password on first app sign in. Example:{' '}
              <span className="mono text-[#C8D8EC]">
                {fmtCurrency(Number(form.monthly_base_salary) || 0)} ÷ (23 × {Number(form.standard_shift_hours) || 8}h) ={' '}
                {fmtCurrency(
                  (Number(form.monthly_base_salary) || 0) / (23 * (Number(form.standard_shift_hours) || 8)),
                  2
                )}
                /h
              </span>
            </div>

            {formError && (
              <div className="mt-4 rounded-xl border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3.5 py-3 text-[13px] text-[#ffb3b3]">
                {formError}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <Spinner /> : form.id ? <Pencil className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                {form.id ? 'Save changes' : 'Create employee'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete employee?"
        message={
          deleteTarget
            ? `${deleteTarget.full_name} will be permanently removed along with their attendance logs, location pings and payroll history. Consider disabling the account instead to keep audit records.`
            : ''
        }
        confirmLabel="Delete employee"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(resetTarget)}
        title="Reset face verification?"
        message={
          resetTarget
            ? `${resetTarget.full_name} will need to capture a new face selfie in the app before they can punch in or out. Punch history stays intact.`
            : ''
        }
        confirmLabel="Reset face"
        loading={resetting}
        onConfirm={confirmResetFace}
        onClose={() => setResetTarget(null)}
      />

      <div className="mt-4 flex items-start gap-2.5 px-1 text-[11px] leading-relaxed text-[#546A85]">
        <UserX className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#546A85]" />
        <span>
          Employees sign in to the mobile app with their email and password. Only administrators can create accounts, change
          site assignments or edit salary inputs.
        </span>
      </div>
    </div>
  );
}
