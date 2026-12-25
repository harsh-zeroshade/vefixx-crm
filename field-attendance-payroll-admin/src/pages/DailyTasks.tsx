import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CheckCircle2, CircleDot, ListChecks, Pencil, Play, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Avatar, Badge, ConfirmDialog, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, Spinner, useToast } from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import type { DailyTask, DailyTaskStatus, Project, User } from '../lib/types';

interface DraftTask {
  id: number | null;
  title: string;
  description: string;
  project_id: string;
  assigned_to: string;
  task_date: string;
  status: DailyTaskStatus;
}

const STATUSES: DailyTaskStatus[] = ['pending', 'in_progress', 'completed'];

function statusLabel(s: DailyTaskStatus): string {
  return s === 'in_progress' ? 'In progress' : s.charAt(0).toUpperCase() + s.slice(1);
}

function statusTone(s: DailyTaskStatus): 'amber' | 'cyan' | 'lime' {
  return s === 'pending' ? 'amber' : s === 'in_progress' ? 'cyan' : 'lime';
}

function todayISO(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function fmtDay(d: string): string {
  const date = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export default function DailyTasks() {
  const { push } = useToast();
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState(todayISO());
  const [statusFilter, setStatusFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [draft, setDraft] = useState<DraftTask | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DailyTask | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async (silent = false) => {
    try {
      const [tasksRes, projectsRes, employeesRes] = await Promise.all([
        endpoints.listDailyTasks({
          date: dateFilter || undefined,
          status: statusFilter || undefined,
          project_id: projectFilter || undefined,
          assigned_to: employeeFilter || undefined,
        }),
        endpoints.listProjects(),
        endpoints.listEmployees(),
      ]);
      setTasks(tasksRes.tasks);
      setProjects(projectsRes.projects);
      setEmployees(employeesRes.employees);
      setError(null);
    } catch (err) {
      if (!silent) setError(errorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [dateFilter, statusFilter, projectFilter, employeeFilter]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  useEffect(() => {
    const t = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void load(true);
    }, 20000);
    return () => window.clearInterval(t);
  }, [load]);

  const startCreate = () => {
    setDraft({
      id: null,
      title: '',
      description: '',
      project_id: projectFilter || '',
      assigned_to: employeeFilter || '',
      task_date: dateFilter || todayISO(),
      status: 'pending',
    });
    setFormError(null);
  };

  const startEdit = (t: DailyTask) => {
    setDraft({
      id: t.id,
      title: t.title,
      description: t.description || '',
      project_id: t.project_id ? String(t.project_id) : '',
      assigned_to: t.assigned_to ? String(t.assigned_to) : '',
      task_date: t.task_date,
      status: t.status,
    });
    setFormError(null);
  };

  const save = async () => {
    if (!draft) return;
    if (draft.title.trim().length < 2) {
      setFormError('Task title must be at least 2 characters.');
      return;
    }
    if (!draft.task_date) {
      setFormError('Pick a task date.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const payload = {
      title: draft.title.trim(),
      description: draft.description.trim() || null,
      project_id: draft.project_id ? Number(draft.project_id) : null,
      assigned_to: draft.assigned_to ? Number(draft.assigned_to) : null,
      task_date: draft.task_date,
      status: draft.status,
    };
    try {
      if (draft.id) {
        await endpoints.updateDailyTask({ id: draft.id, ...payload });
        push({ tone: 'success', title: 'Task updated', message: payload.title });
      } else {
        await endpoints.createDailyTask(payload);
        push({ tone: 'success', title: 'Task added', message: payload.title });
      }
      setDraft(null);
      await load(true);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (t: DailyTask, status: DailyTaskStatus) => {
    setBusyId(t.id);
    try {
      await endpoints.updateDailyTask({ id: t.id, status });
      await load(true);
      push({ tone: 'success', title: `Task marked ${statusLabel(status).toLowerCase()}`, message: t.title });
    } catch (err) {
      push({ tone: 'error', title: 'Update failed', message: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await endpoints.deleteDailyTask(deleteTarget.id);
      push({ tone: 'success', title: 'Task deleted', message: deleteTarget.title });
      setDeleteTarget(null);
      await load(true);
    } catch (err) {
      push({ tone: 'error', title: 'Delete failed', message: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const counts = {
    pending: tasks.filter((t) => t.status === 'pending').length,
    in_progress: tasks.filter((t) => t.status === 'in_progress').length,
    completed: tasks.filter((t) => t.status === 'completed').length,
  };

  return (
    <div>
      <PageHeader
        eyebrow="Work Management"
        title="Daily Tasks"
        subtitle={`${counts.pending} pending · ${counts.in_progress} in progress · ${counts.completed} completed · ${tasks.filter((t) => t.self_assigned).length} added by employees`}
        actions={
          <button type="button" className="btn btn-primary" onClick={startCreate}>
            <Plus className="h-4 w-4" />
            New task
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => load()} />}

      {/* Filters */}
      <div className="panel mb-5 grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-[180px_160px_1fr_1fr_auto]">
        <div>
          <label className="label" htmlFor="task-filter-date">Date</label>
          <input
            id="task-filter-date"
            type="date"
            className="field"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="task-filter-status">Status</label>
          <select
            id="task-filter-status"
            className="field"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{statusLabel(s)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="task-filter-project">Project</label>
          <select
            id="task-filter-project"
            className="field"
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
          >
            <option value="">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="task-filter-employee">Employee</label>
          <select
            id="task-filter-employee"
            className="field"
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
          >
            <option value="">All employees</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.full_name}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => setDateFilter('')}>
            Any date
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setDateFilter(todayISO())}>
            Today
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="panel p-5">
              <Skeleton className="h-4 w-52" />
              <Skeleton className="mt-2 h-3 w-72" />
            </div>
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<ListChecks className="h-5 w-5" />}
            title="No tasks found"
            message="Add a daily task, or change the date and filters to see other tasks."
            action={
              <button type="button" className="btn btn-primary" onClick={startCreate}>
                <Plus className="h-4 w-4" />
                New task
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((t) => (
            <div key={t.id} className="panel p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="font-display text-[15px] font-semibold text-[#F0F5FF]">{t.title}</div>
                    <Badge tone={statusTone(t.status)}>{statusLabel(t.status)}</Badge>
                    {t.self_assigned && <Badge tone="violet">Self-added by employee</Badge>}
                    {t.project_name && (
                      <Badge tone="violet">{t.project_code ? `${t.project_code} · ` : ''}{t.project_name}</Badge>
                    )}
                  </div>
                  {t.description && (
                    <p className="mt-1.5 text-sm leading-relaxed text-[#8AA3C0]">{t.description}</p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#8AA3C0]">
                    <span className="inline-flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 text-[#3B82F6]" />
                      {fmtDay(t.task_date)}
                    </span>
                    {t.employee_name ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Avatar name={t.employee_name} size="sm" />
                        {t.employee_name}
                        {t.employee_code ? <span className="mono text-[#546A85]">· {t.employee_code}</span> : null}
                      </span>
                    ) : (
                      <span className="text-[#546A85]">Unassigned</span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {t.status === 'pending' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => changeStatus(t, 'in_progress')}
                      disabled={busyId === t.id}
                    >
                      {busyId === t.id ? <Spinner /> : <Play className="h-3.5 w-3.5" />} Start
                    </button>
                  )}
                  {t.status === 'in_progress' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => changeStatus(t, 'pending')}
                      disabled={busyId === t.id}
                    >
                      {busyId === t.id ? <Spinner /> : <RotateCcw className="h-3.5 w-3.5" />} Pause
                    </button>
                  )}
                  {t.status !== 'completed' ? (
                    <button
                      type="button"
                      className="btn btn-success btn-sm"
                      onClick={() => changeStatus(t, 'completed')}
                      disabled={busyId === t.id}
                    >
                      {busyId === t.id ? <Spinner /> : <CheckCircle2 className="h-3.5 w-3.5" />} Complete
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => changeStatus(t, 'pending')}
                      disabled={busyId === t.id}
                    >
                      {busyId === t.id ? <Spinner /> : <CircleDot className="h-3.5 w-3.5" />} Reopen
                    </button>
                  )}
                  <button
                    type="button"
                    className="rounded-lg p-1.5 text-[#8AA3C0] transition hover:bg-white/5 hover:text-[#3B82F6]"
                    onClick={() => startEdit(t)}
                    aria-label={`Edit ${t.title}`}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className="rounded-lg p-1.5 text-[#8AA3C0] transition hover:bg-[#F87171]/10 hover:text-[#F87171]"
                    onClick={() => setDeleteTarget(t)}
                    aria-label={`Delete ${t.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit daily task' : 'New daily task'}
        subtitle="Assign a task to a project and an employee for a date."
        maxWidth="max-w-xl"
      >
        {draft && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="task-title">Task title</label>
                <input
                  id="task-title"
                  className="field"
                  placeholder="e.g. Install cable trays at Block B"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  maxLength={160}
                />
              </div>
              <div>
                <label className="label" htmlFor="task-date">Task date</label>
                <input
                  id="task-date"
                  type="date"
                  className="field"
                  value={draft.task_date}
                  onChange={(e) => setDraft({ ...draft, task_date: e.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="task-status">Status</label>
                <select
                  id="task-status"
                  className="field"
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as DailyTaskStatus })}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{statusLabel(s)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="task-project">
                  Project <span className="normal-case tracking-normal text-[#546A85]">(optional)</span>
                </label>
                <select
                  id="task-project"
                  className="field"
                  value={draft.project_id}
                  onChange={(e) => setDraft({ ...draft, project_id: e.target.value })}
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="task-employee">
                  Assign to <span className="normal-case tracking-normal text-[#546A85]">(optional)</span>
                </label>
                <select
                  id="task-employee"
                  className="field"
                  value={draft.assigned_to}
                  onChange={(e) => setDraft({ ...draft, assigned_to: e.target.value })}
                >
                  <option value="">Unassigned</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.full_name}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="task-desc">
                  Details <span className="normal-case tracking-normal text-[#546A85]">(optional)</span>
                </label>
                <textarea
                  id="task-desc"
                  className="field h-24 resize-none"
                  placeholder="Add notes for the employee…"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  maxLength={1000}
                />
              </div>
            </div>

            {formError && (
              <div className="rounded-xl border border-[#F87171]/30 bg-[#F87171]/[0.08] px-3.5 py-3 text-[13px] text-[#ffb3b3]">
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)} disabled={saving}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
                {saving ? <Spinner /> : <Save className="h-4 w-4" />}
                {draft.id ? 'Save changes' : 'Add task'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete daily task?"
        message={deleteTarget ? `"${deleteTarget.title}" will be removed permanently.` : ''}
        confirmLabel="Delete task"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
