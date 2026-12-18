import { useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '../lib/motion';

gsap.registerPlugin(ScrollTrigger);

/**
 * Staggered card entrances driven by GSAP ScrollTrigger.
 * Elements marked with `data-reveal` inside the returned ref fade/slide in
 * once the container scrolls into view.
 */
export function useStaggerReveal<T extends HTMLElement = HTMLDivElement>(
  ready: boolean,
  start = 'top 84%',
) {
  const ref = useRef<T>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    const items = el.querySelectorAll<HTMLElement>('[data-reveal]');
    if (!items.length || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        items,
        { opacity: 0, y: 44 },
        {
          opacity: 1,
          y: 0,
          duration: 0.95,
          ease: 'power3.out',
          stagger: 0.09,
          scrollTrigger: { trigger: el, start, once: true },
        },
      );
    }, el);

    return () => ctx.revert();
  }, [ready, start]);

  return ref;
}