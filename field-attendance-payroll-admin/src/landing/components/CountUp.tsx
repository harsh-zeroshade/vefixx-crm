import { useEffect, useRef } from 'react';
import { animate, useInView, useSpring } from 'framer-motion';
import { EASE_OUT, prefersReducedMotion } from '../lib/motion';

interface CountUpProps {
  value: string;
  duration?: number;
  start?: boolean;
}

/** Counts up to a formatted number string such as "41,200", "3.2×" or "98.4%". */
export default function CountUp({ value, duration = 1.9, start }: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });
  const active = start ?? inView;

  const match = value.match(/^([^\d]*)([\d,]+(?:\.\d+)?)(.*)$/);
  const prefix = match?.[1] ?? '';
  const numStr = match?.[2] ?? '0';
  const suffix = match?.[3] ?? '';
  const target = parseFloat(numStr.replace(/,/g, ''));
  const decimals = numStr.includes('.') ? numStr.split('.')[1].length : 0;
  const grouped = numStr.includes(',');

  useEffect(() => {
    const el = ref.current;
    if (!el || !active) return;
    if (prefersReducedMotion()) {
      el.textContent = value;
      return;
    }
    const format = (v: number) =>
      `${prefix}${v.toLocaleString('en-IN', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: grouped,
      })}${suffix}`;

    const controls = animate(0, target, {
      duration,
      ease: EASE_OUT,
      onUpdate: (v) => {
        el.textContent = format(v);
      },
    });
    return () => controls.stop();
  }, [active, target, prefix, suffix, decimals, grouped, duration, value]);

  return (
    <span ref={ref}>
      {prefix}0{suffix}
    </span>
  );
}

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

/** Spring-driven number for live values that change often (e.g. net pay). */
export function AnimatedNumber({ value, decimals = 0, prefix = '', suffix = '' }: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const spring = useSpring(0, { stiffness: 110, damping: 22 });

  useEffect(() => {
    spring.set(value);
  }, [value, spring]);

  useEffect(() => {
    const unsubscribe = spring.on('change', (v) => {
      if (ref.current) {
        ref.current.textContent = `${prefix}${v.toLocaleString('en-IN', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })}${suffix}`;
      }
    });
    return unsubscribe;
  }, [spring, prefix, suffix, decimals]);

  return (
    <span ref={ref}>
      {prefix}
      {(0).toFixed(decimals)}
      {suffix}
    </span>
  );
}