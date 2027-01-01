import { useEffect, useRef } from 'react';

interface Dot {
  x: number;
  phase: number;
  speed: number;
  size: number;
  mix: number;
}

/** Glowing particle horizon for the conversion banner (2D canvas, runs only while visible). */
export default function HorizonCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dots: Dot[] = Array.from({ length: 110 }, () => ({
      x: Math.random(),
      phase: Math.random(),
      speed: 0.02 + Math.random() * 0.05,
      size: 0.6 + Math.random() * 1.6,
      mix: Math.random(),
    }));

    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    let start = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (!visible) return;
      const t = reduced ? 12 : (now - start) / 1000;
      ctx.clearRect(0, 0, w, h);

      const hy = h * 0.6;

      // glow dome above the horizon
      ctx.save();
      ctx.translate(0, hy);
      ctx.scale(1, 0.46);
      const dome = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, w * 0.62);
      dome.addColorStop(0, 'rgba(59,130,246,0.34)');
      dome.addColorStop(0.35, 'rgba(139,92,255,0.18)');
      dome.addColorStop(1, 'rgba(6,13,26,0)');
      ctx.fillStyle = dome;
      ctx.fillRect(0, -w, w, w * 2);
      ctx.restore();

      // horizon line
      const line = ctx.createLinearGradient(0, 0, w, 0);
      line.addColorStop(0, 'rgba(59,130,246,0)');
      line.addColorStop(0.3, 'rgba(120,230,255,0.7)');
      line.addColorStop(0.5, 'rgba(235,252,255,1)');
      line.addColorStop(0.7, 'rgba(150,130,255,0.7)');
      line.addColorStop(1, 'rgba(139,92,255,0)');
      ctx.fillStyle = line;
      ctx.fillRect(0, hy - 1, w, 2);

      // reflection below
      const refl = ctx.createLinearGradient(0, hy, 0, hy + h * 0.4);
      refl.addColorStop(0, 'rgba(59,130,246,0.07)');
      refl.addColorStop(1, 'rgba(6,13,26,0)');
      ctx.fillStyle = refl;
      ctx.fillRect(0, hy + 1, w, h * 0.4);

      // rising particles
      for (const d of dots) {
        const f = (t * d.speed + d.phase) % 1;
        const y = hy - f * hy * 0.96;
        const x = d.x * w + Math.sin(t * 0.4 + d.phase * 20) * 14;
        const alpha = Math.sin(Math.PI * f) * 0.85;
        const r = d.size * (1 - f * 0.4);
        const c = d.mix > 0.5 ? '139,92,255' : '34,230,255';
        ctx.fillStyle = `rgba(${c},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    resize();
    raf = requestAnimationFrame(draw);

    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        start = performance.now();
      },
      { threshold: 0.01 },
    );
    observer.observe(canvas);
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden="true" />;
}