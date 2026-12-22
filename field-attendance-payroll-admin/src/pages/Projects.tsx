import { useCallback, useEffect, useState } from 'react';
import { FolderKanban, ListChecks, MapPin, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { Badge, ConfirmDialog, EmptyState, ErrorBanner, Modal, PageHeader, Skeleton, Spinner, useToast } from '../components/ui';
import { endpoints, errorMessage } from '../lib/api';
import type { Project, ProjectStatus, Site } from '../lib/types';

interface DraftProject {
  id: number | null;
  name: string;
  code: string;
  description: string;
  site_id: string;
  start_date: string;
  end_date: string;
  status: ProjectStatus;
}

const STATUSES: ProjectStatus[] = ['planning', 'active', 'on_hold', 'completed'];

function statusLabel(s: ProjectStatus): string {
  return s === 'on_hold' ? 'On hold' : s.charAt(0).toUpperCase() + s.slice(1);
}

function statusTone(s: ProjectStatus): 'blue' | 'lime' | 'amber' | 'muted' {
  return s === 'planning' ? 'blue' : s === 'active' ? 'lime' : s === 'on_hold' ? 'amber' : 'muted';
}

function fmtDay(d: string | null): string {
  if (!d) return '—';
  const date = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return d;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

const emptyDraft = (): DraftProject => ({
  id: null,
  name: '',
  code: '',
  description: '',
  site_id: '',
  start_date: '',
  end_date: '',
  status: 'active',
});

export default function Projects() {
  const { push } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<DraftProject | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (silent = false) => {
    try {
      const [projectsRes, sitesRes] = await Promise.all([endpoints.listProjects(), endpoints.listSites()]);
      setProjects(projectsRes.projects);
      setSites(sitesRes.sites);
      setError(null);
    } catch (err) {
      if (!silent) setError(errorMessage(err));
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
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
    setDraft(emptyDraft());
    setFormError(null);
  };

  const startEdit = (p: Project) => {
    setDraft({
      id: p.id,
      name: p.name,
      code: p.code || '',
      description: p.description || '',
      site_id: p.site_id ? String(p.site_id) : '',
      start_date: p.start_date || '',
      end_date: p.end_date || '',
      status: p.status,
    });
    setFormError(null);
  };

  const save = async () => {
    if (!draft) return;
    if (draft.name.trim().length < 2) {
      setFormError('Project name must be at least 2 characters.');
      return;
    }
    if (draft.start_date && draft.end_date && draft.end_date < draft.start_date) {
      setFormError('End date must be on or after the start date.');
      return;
    }
    setSaving(true);
    setFormError(null);
    const payload = {
      name: draft.name.trim(),
      code: draft.code.trim() || null,
      description: draft.description.trim() || null,
      site_id: draft.site_id ? Number(draft.site_id) : null,
      start_date: draft.start_date || null,
      end_date: draft.end_date || null,
      status: draft.status,
    };
    try {
      if (draft.id) {
        const res = await endpoints.updateProject({ id: draft.id, ...payload });
        setProjects(res.projects);
        push({ tone: 'success', title: 'Project updated', message: res.project.name });
      } else {
        const res = await endpoints.createProject(payload);
        setProjects(res.projects);
        push({ tone: 'success', title: 'Project created', message: res.project.name });
      }
      setDraft(null);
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
      await endpoints.deleteProject(deleteTarget.id);
      push({ tone: 'success', title: 'Project deleted', message: `${deleteTarget.name} was removed. Tasks of this project are kept without a project link.` });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      push({ tone: 'error', title: 'Delete failed', message: errorMessage(err) });
    } finally {
      setDeleting(false);
    }
  };

  const activeCount = projects.filter((p) => p.status === 'active').length;

  return (
    <div>
      <PageHeader
        eyebrow="Work Management"
        title="Projects"
        subtitle={`${projects.length} project${projects.length === 1 ? '' : 's'} · ${activeCount} active`}
        actions={
          <button type="button" className="btn btn-primary" onClick={startCreate}>
            <Plus className="h-4 w-4" />
            New project
          </button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={load} />}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="panel p-5">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="mt-2 h-3 w-48" />
              <Skeleton className="mt-5 h-3 w-full" />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="panel">
          <EmptyState
            icon={<FolderKanban className="h-5 w-5" />}
            title="No projects yet"
            message="Create a project to group daily tasks, set a site, dates and track progress."
            action={
              <button type="button" className="btn btn-primary" onClick={startCreate}>
                <Plus className="h-4 w-4" />
                New project
              </button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => {
            const total = p.task_count ?? 0;
            const done = p.completed_task_count ?? 0;
            const pct = total ? Math.round((done / total) * 100) : 0;
            return (
              <div key={p.id} className="panel flex flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[#3B82F6]/25 bg-[#3B82F6]/10 text-[#3B82F6]">
                        <FolderKanban className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-display text-[15px] font-semibold text-[#F0F5FF]">{p.name}</div>
                        <div className="mono truncate text-[11px] text-[#546A85]">{p.code || 'No code'}</div>
                      </div>
                    </div>
                  </div>
                  <Badge tone={statusTone(p.status)}>{statusLabel(p.status)}</Badge>
                </div>

                {p.description && (
                  <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#8AA3C0]">{p.description}</p>
                )}

                <div className="mt-4 space-y-1.5 text-[11px] text-[#8AA3C0]">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#3B82F6]" />
                    {p.site_name || 'No site linked'}
                  </div>
                  <div className="mono">
                    {fmtDay(p.start_date)} → {fmtDay(p.end_date)}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-[#8AA3C0]">
                      <ListChecks className="h-3.5 w-3.5" /> {done}/{total} tasks done
                    </span>
                    <span className="mono text-[#F0F5FF]">{pct}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] to-[#38BDF8]" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-1 border-t border-white/[0.06] pt-3">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => startEdit(p)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    className="rounded-lg p-1.5 text-[#8AA3C0] transition hover:bg-[#F87171]/10 hover:text-[#F87171]"
                    onClick={() => setDeleteTarget(p)}
                    aria-label={`Delete ${p.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(draft)}
        onClose={() => setDraft(null)}
        title={draft?.id ? 'Edit project' : 'New project'}
        subtitle="Set the project details, site and timeline."
        maxWidth="max-w-xl"
      >
        {draft && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="project-name">Project name</label>
                <input
                  id="project-name"
                  className="field"
                  placeholder="e.g. Metro Station Fit-out"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  maxLength={120}
                />
              </div>
              <div>
                <label className="label" htmlFor="project-code">
                  Code <span className="normal-case tracking-normal text-[#546A85]">(optional)</span>
                </label>
                <input
                  id="project-code"
                  className="field mono"
                  placeholder="e.g. PRJ-01"
                  value={draft.code}
                  onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                  maxLength={24}
                />
              </div>
              <div>
                <label className="label" htmlFor="project-status">Status</label>
                <select
                  id="project-status"
                  className="field"
                  value={draft.status}
                  onChange={(e) => setDraft({ ...draft, status: e.target.value as ProjectStatus })}
                >
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{statusLabel(s)}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="project-site">
                  Site <span className="normal-case tracking-normal text-[#546A85]">(optional)</span>
                </label>
                <select
                  id="project-site"
                  className="field"
                  value={draft.site_id}
                  onChange={(e) => setDraft({ ...draft, site_id: e.target.value })}
                >
                  <option value="">No site</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="project-start">Start date</label>
                <input
                  id="project-start"
                  type="date"
                  className="field"
                  value={draft.start_date}
                  onChange={(e) => setDraft({ ...draft, start_date: e.target.value })}
                />
              </div>
              <div>
                <label className="label" htmlFor="project-end">End date</label>
                <input
                  id="project-end"
                  type="date"
                  className="field"
                  value={draft.end_date}
                  onChange={(e) => setDraft({ ...draft, end_date: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="project-desc">
                  Description <span className="normal-case tracking-normal text-[#546A85]">(optional)</span>
                </label>
                <textarea
                  id="project-desc"
                  className="field h-24 resize-none"
                  placeholder="What is this project about?"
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
                {draft.id ? 'Save changes' : 'Create project'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete project?"
        message={
          deleteTarget
            ? `${deleteTarget.name} will be removed. Its ${deleteTarget.task_count ?? 0} task(s) stay in Daily Tasks, but lose the project link.`
            : ''
        }
        confirmLabel="Delete project"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
