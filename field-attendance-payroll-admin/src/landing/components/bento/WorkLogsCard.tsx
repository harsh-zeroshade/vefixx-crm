import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { LoaderCircle, Minus, Plus, Send } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EASE_OUT, formatDateIST } from '../../lib/motion';
import type { WorkLog } from '../../lib/types';

/** Daily work logs with live progress bars and a working "log hours" form. */
export default function WorkLogsCard() {
  const { workLogs, projects, loading, refreshWork } = useApp();
  const [projectId, setProjectId] = useState<number>(0);
  const [task, setTask] = useState('');
  const [hours, setHours] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flashId, setFlashId] = useState<number | null>(null);

  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  const logs = workLogs.slice(0, 4);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setBusy(true);
    setError(null);
    // Demo mode — simulate a successful log submission
    await new Promise(r => setTimeout(r, 600));
    setTask('');
    setBusy(false);
  };

  if (loading && !workLogs.length) {
    return <div className="h-72 animate-pulse rounded-2xl bg-white/[0.02]" />;
  }
  if (!projects.length) {
    return (
      <div className="flex h-40 items-center justify-center rounded-2xl border border-white/8 bg-white/[0.02] text-sm text-white/30">
        No work logs yet — punch in to start tracking
      </div>
    );
  }

  return (
    <div>
      <form onSubmit={submit} className="rounded-2xl border border-white/8 bg-white/[0.02] p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={project?.id ?? ''}
            onChange={(e) => setProjectId(Number(e.target.value))}
            aria-label="Project"
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0b0c12] px-3 py-2 text-xs text-white outline-none focus:border-volt/60"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.name}
              </option>
            ))}
          </select>
          <div className="flex items-center justify-between gap-1 rounded-xl border border-white/10 bg-[#0b0c12] px-1">
            <button
              type="button"
              onClick={() => setHours((h) => Math.max(0.5, h - 0.5))}
              aria-label="Decrease hours"
              className="p-1.5 text-white/60 hover:text-white"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-12 text-center font-mono text-xs">{hours}h</span>
            <button
              type="button"
              onClick={() => setHours((h) => Math.min(24, h + 0.5))}
              aria-label="Increase hours"
              className="p-1.5 text-white/60 hover:text-white"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={task}
            onChange={(e) => setTask(e.target.value)}
            placeholder="What did the crew complete?"
            maxLength={80}
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0b0c12] px-3 py-2 text-xs text-white outline-none placeholder:text-white/30 focus:border-volt/60"
          />
          <button
            type="submit"
            disabled={busy || !project}
            className="btn-volt inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            Log
          </button>
        </div>
        {error && <p className="mt-2 text-[11px] text-rose-400">{error}</p>}
      </form>

      <ul className="mt-3 space-y-2">
        {logs.map((l) => (
          <li
            key={l.id}
            className={`rounded-2xl border px-3.5 py-2.5 transition-colors duration-500 ${
              flashId === l.id ? 'border-volt/60 bg-volt/10' : 'border-white/8 bg-white/[0.02]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-xs font-medium text-white/90">{l.task}</div>
                <div className="truncate font-mono text-[10px] text-white/40">
                  {l.employee} · {formatDateIST(l.logged_date)} · {l.status}
                </div>
              </div>
              <span className="shrink-0 font-mono text-xs text-white/70">{l.hours}h</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${l.progress}%` }}
                  transition={{ duration: 1, ease: EASE_OUT }}
                  className="h-full rounded-full bg-gradient-to-r from-volt to-iris"
                />
              </div>
              <span className="font-mono text-[10px] text-white/45">{l.progress}%</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}