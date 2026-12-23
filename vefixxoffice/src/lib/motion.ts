import type { Variants, Transition } from 'framer-motion'

export const EASE_OUT: [number, number, number, number] = [0.2, 0.8, 0.2, 1]
export const EASE_INOUT: [number, number, number, number] = [0.7, 0, 0.2, 1]
export const EASE_HEAD: [number, number, number, number] = [0.2, 0.75, 0.2, 1]
export const EASE_SPRING: [number, number, number, number] = [0.34, 1.56, 0.64, 1]

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: (i = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.9, ease: EASE_OUT, delay: 0.1 + i * 0.08 },
  }),
}

export const wordReveal = (i: number, delay = 0): Transition => ({
  duration: 1,
  ease: EASE_HEAD,
  delay: delay + i * 0.055,
})

export const viewportOnce = { once: true, amount: 0.25 } as const
export const viewportSoft = { once: true, amount: 0.1 } as const
