import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SITE_CONTENT } from '../lib/staticData';
import { EASE_OUT } from '../lib/motion';

export default function InfoModal() {
  const { infoSlug, closeInfo } = useApp();

  useEffect(() => {
    if (!infoSlug) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeInfo();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [infoSlug, closeInfo]);

  const content = infoSlug ? SITE_CONTENT[infoSlug] ?? null : null;

  return (
    <AnimatePresence>
      {infoSlug && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeInfo();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="info-title"
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.38, ease: EASE_OUT }}
            className="relative max-h-[88dvh] w-full max-w-2xl overflow-y-auto rounded-3xl glass-nav p-6 sm:p-8"
          >
            <button
              type="button"
              onClick={closeInfo}
              aria-label="Close"
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            {content ? (
              <>
                <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-volt">Vefixx</div>
                <h3 id="info-title" className="mt-2 font-display text-2xl font-bold sm:text-3xl">{content.title}</h3>
                <div className="mt-5 space-y-4 text-sm leading-relaxed text-white/70">
                  {content.body.split('\n\n').map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-12 text-sm text-rose-400">This page could not be found.</p>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
