import { useId } from 'react';

/** Vefixx mark: a hexagon holding a "V" of three connected nodes. */
export default function Logo({ className = 'h-7 w-7' }: { className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`vfx-${id}`} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#22e6ff" />
          <stop offset="1" stopColor="#8b5cff" />
        </linearGradient>
      </defs>
      <path
        d="M16 2.6 28 9.5v13L16 29.4 4 22.5v-13L16 2.6Z"
        stroke={`url(#vfx-${id})`}
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill="rgba(34,230,255,0.07)"
      />
      <path d="M10.4 11.4 16 20.2l5.6-8.8" stroke={`url(#vfx-${id})`} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10.4" cy="11.4" r="2.1" fill="#22e6ff" />
      <circle cx="21.6" cy="11.4" r="2.1" fill="#8b5cff" />
      <circle cx="16" cy="20.2" r="2.1" fill="#ffffff" />
    </svg>
  );
}