import { useRef, type MouseEvent, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { EASE_OUT } from '../lib/motion';

interface GlassCardProps {
  children: ReactNode;
  className?: string;
  glow?: 'volt' | 'iris';
}

/** Glassmorphic card with a cursor-following spotlight and a tactile hover lift. */
export default function GlassCard({ children, className = '', glow = 'volt' }: GlassCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${e.clientX - r.left}px`);
    el.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  const tint = glow === 'iris' ? 'rgba(139,92,255,0.14)' : 'rgba(34,230,255,0.11)';

  return (
    <motion.div
      ref={ref}
      onMouseMove={onMove}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.4, ease: EASE_OUT }}
      className={`group relative overflow-hidden rounded-3xl glass ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        style={{
          background: `radial-gradient(560px circle at var(--mx, 50%) var(--my, 0%), ${tint}, transparent 62%)`,
        }}
      />
      <div className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-60" />
      <div className="relative h-full">{children}</div>
    </motion.div>
  );
}