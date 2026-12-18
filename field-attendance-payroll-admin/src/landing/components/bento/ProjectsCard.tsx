import { useState } from 'react';
import { motion } from 'framer-motion';
import { useApp } from '../../context/AppContext';
import { EASE_OUT, formatDateIST, formatINRCompact } from '../../lib/motion';

const STATUS_STYLE: Record<string, string> = {
  done: 'bg-volt/80',
  active: 'bg-gradient-to-r from-iris to-volt',
  upcoming: 'border border-white/15 bg-white/5',
};

/** Project task timeline with phase bars, a today marker and budget burn. */
export default function ProjectsCard() {
  const { projects, loading } = useApp();
  const [idx, setIdx] = useState(0);
  const project = projects[idx] ?? projects[0];

  if (loading && !projects.length) {
    return <div className="h-72 animate-pulse rounded-2xl bg-white/[0.02]" />;
  }
  if (!project) {
    return (
      <div className="flex h-40 items-center justify-center rounded-2xl border border-white/8 bg-white/[0.02] text-sm text-white/30">
        No projects yet
      </div>
    );
  }

  const tasks = [...(project.project_tasks ?? [])].sort((a, b) => a.phase - b.phase || a.start_pct - b.start_pct);
  const burn = Math.round((project.spent / project.budget) * 100);

  return (
    <div>
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
        {projects.map((p, i) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setIdx(i)}
            className={`relative shrink-0 rounded-full px-3 py-1.5 font-mono text-[11px] transition-colors ${
              i === idx ? 'text-obsidian' : 'text-white/50 hover:text-white'
            }`}
          >
            {i === idx && (
              <motion.span
                layoutId="projTab"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                className="absolute inset-0 rounded-full bg-volt"
              />
            )}
            <span className="relative">{p.code}</span>
          </button>
        ))}
      </div>

      <div className="mt-3.5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{project.name}</div>
          <div className="truncate font-mono text-[10px] text-white/45">
            {project.site} · lead {project.lead}
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-white/65">
          {project.status}
        </span>
      </div>

      <div className="mt-4 space-y-2" key={project.id}>
        {tasks.map((t, i) => (
          <div key={t.id} className="grid grid-cols-12 items-center gap-2">
            <div className="col-span-5 truncate text-[11px] text-white/70" title={t.name}>
              {t.name}
            </div>
            <div className="relative col-span-7 h-6 rounded-lg bg-white/[0.04]">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.06 * i }}
                style={{ left: `${t.start_pct}%`, width: `${t.width_pct}%` }}
                className={`absolute inset-y-1 origin-left rounded-md ${STATUS_STYLE[t.status] ?? STATUS_STYLE.upcoming}`}
              />
              <span className="absolute inset-y-0 left-[62%] w-px bg-white/25" />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/8 pt-3.5 text-xs">
        <div>
          <div className="flex justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
            <span>Progress</span>
            <span className="text-white/70">{project.progress}%</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
            <motion.div
              key={`prog-${project.id}-${project.progress}`}
              initial={{ width: 0 }}
              animate={{ width: `${project.progress}%` }}
              transition={{ duration: 1, ease: EASE_OUT }}
              className="h-full rounded-full bg-gradient-to-r from-volt to-iris"
            />
          </div>
        </div>
        <div>
          <div className="flex justify-between font-mono text-[10px] uppercase tracking-[0.14em] text-white/40">
            <span>Budget</span>
            <span className="text-white/70">
              {formatINRCompact(project.spent)} / {formatINRCompact(project.budget)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
            <motion.div
              key={`burn-${project.id}-${project.spent}`}
              initial={{ width: 0 }}
              animate={{ width: `${burn}%` }}
              transition={{ duration: 1, ease: EASE_OUT }}
              className={`h-full rounded-full ${burn > 85 ? 'bg-amber-400' : 'bg-white/50'}`}
            />
          </div>
        </div>
      </div>

      <div className="mt-3 font-mono text-[10px] text-white/35">
        Due {formatDateIST(project.due_date)} · {tasks.length} tasks · today marker at 62%
      </div>
    </div>
  );
}