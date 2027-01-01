import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { initials } from '../lib/format';

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden="true" />;
}

export type BadgeTone = 'lime' | 'amber' | 'coral' | 'cyan' | 'violet' | 'blue' | 'muted';

export function Badge({ tone = 'muted', children, className = '' }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return <span className={`badge badge-${tone} ${className}`}>{children}</span>;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 sm:flex-1">
        {eyebrow && (
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.2em]"
            style={{ color: '#3B82F6' }}>{eyebrow}</div>
        )}
        <h1 className="font-display text-2xl font-semibold leading-tight tracking-tight sm:text-[28px]"
          style={{ color: '#F0F5FF' }}>{title}</h1>
        {subtitle && <div className="mt-1.5 text-sm" style={{ color: '#8AA3C0' }}>{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:flex-nowrap">{actions}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
  className = '',
}: {
  icon?: ReactNode;
  title: string;
  message?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-10 text-center ${className}`}>
      {icon && (
        <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.03] text-[#8AA3C0]">
          {icon}
        </div>
      )}
      <div className="font-display text-base font-semibold text-[#F0F5FF]">{title}</div>
      {message && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-[#8AA3C0]">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="mb-4 flex items-start gap-3 rounded-2xl border border-[#F87171]/30 bg-[#F87171]/[0.08] px-4 py-3 text-sm text-[#ffb3b3]">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F87171]" />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-[#ffd0d0]">Something went wrong</div>
        <div className="mt-0.5 break-words text-[#ffb3b3]/90">{message}</div>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm btn-ghost" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className = 'h-4 w-full' }: { className?: string }) {
  return <div className={`skeleton ${className}`} />;
}

export function Avatar({ name, size = 'md', className = '' }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  // Blue-toned palette matching the mobile app's primary/accent colors
  const colors = ['#3B82F6', '#22C55E', '#FBBF24', '#8B5CF6', '#F87171', '#38BDF8', '#EC4899', '#A78BFA'];
  const hash = [...String(name || '')].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const color = colors[hash % colors.length];
  const sizes: Record<string, string> = {
    sm: 'h-7 w-7 text-[10px]',
    md: 'h-9 w-9 text-[11px]',
    lg: 'h-11 w-11 text-sm',
  };
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold ${sizes[size]} ${className}`}
      style={{ backgroundColor: `${color}1f`, color, border: `1px solid ${color}55` }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  maxWidth?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[2000] flex items-end justify-center p-0 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`scroll-thin relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0A1424] shadow-2xl sm:rounded-3xl ${maxWidth}`}
            initial={{ y: 28, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 18, opacity: 0, scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-white/[0.06] bg-[#0A1424]/95 px-5 pb-4 pt-5 backdrop-blur sm:px-6">
              <div className="min-w-0">
                <h3 className="font-display text-lg font-semibold text-[#F0F5FF]">{title}</h3>
                {subtitle && <p className="mt-0.5 text-xs text-[#8AA3C0]">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[#A8BDD4] transition hover:bg-white/10 hover:text-white"
                aria-label="Close dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-5 sm:px-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'danger',
  loading = false,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-sm leading-relaxed text-[#A8BDD4]">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={loading}>
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading && <Spinner />}
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

/* ---------------- Toasts ---------------- */

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  message?: string;
}

const ToastContext = createContext<{ push: (toast: { tone: ToastTone; title: string; message?: string }) => void }>({
  push: () => {},
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback((toast: { tone: ToastTone; title: string; message?: string }) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const icons: Record<ToastTone, ReactNode> = {
    success: <CheckCircle2 className="h-4 w-4 text-[#3B82F6]" />,
    error: <XCircle className="h-4 w-4 text-[#F87171]" />,
    info: <Info className="h-4 w-4 text-[#38BDF8]" />,
  };

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[3000] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 16, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              className="pointer-events-auto flex items-start gap-3 rounded-2xl border border-white/10 bg-ink-800/95 px-4 py-3 shadow-2xl backdrop-blur"
            >
              <div className="mt-0.5">{icons[t.tone]}</div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#F0F5FF]">{t.title}</div>
                {t.message && <div className="mt-0.5 break-words text-xs leading-relaxed text-[#8AA3C0]">{t.message}</div>}
              </div>
              <button
                type="button"
                className="rounded-md p-1 text-[#8AA3C0] transition hover:text-white"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
