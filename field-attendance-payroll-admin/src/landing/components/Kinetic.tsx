import { createElement, useLayoutEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '../lib/motion';

gsap.registerPlugin(ScrollTrigger);

interface KineticProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  highlight?: string[];
  delay?: number;
  immediate?: boolean;
  start?: string;
}

const clean = (word: string) => word.replace(/[.,!?—]/g, '');

/**
 * Kinetic typography: every word slides up out of its own mask with a stagger.
 * Scroll-triggered by default; `immediate` plays on mount (hero).
 */
export default function Kinetic({
  text,
  as = 'h2',
  className = '',
  highlight = [],
  delay = 0,
  immediate = false,
  start = 'top 86%',
}: KineticProps) {
  const ref = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const words = el.querySelectorAll<HTMLElement>('[data-word]');
    if (!words.length || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        words,
        { yPercent: 122, rotate: 3 },
        {
          yPercent: 0,
          rotate: 0,
          duration: 1.15,
          ease: 'expo.out',
          stagger: 0.065,
          delay,
          scrollTrigger: immediate ? undefined : { trigger: el, start, once: true },
        },
      );
    }, el);

    return () => ctx.revert();
  }, [text, delay, immediate, start]);

  return createElement(
    as,
    { ref, className, 'aria-label': text },
    text.split(' ').map((word, i) =>
      createElement(
        'span',
        {
          key: `${word}-${i}`,
          'aria-hidden': true,
          className: 'inline-block overflow-hidden align-bottom pb-[0.12em] -mb-[0.12em] mr-[0.22em] last:mr-0',
        },
        createElement(
          'span',
          {
            'data-word': true,
            className: `inline-block will-change-transform ${highlight.includes(clean(word)) ? 'text-gradient' : ''}`,
          },
          word,
        ),
      ),
    ),
  );
}