import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BRAND } from '../data/content'
import { EASE_INOUT, EASE_OUT, EASE_SPRING } from '../lib/motion'

const LOG = ['Loading 1,204 templates', 'Running 318 checks', 'Deploying']

export default function Loader({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'fill' | 'mark' | 'exit' | 'gone'>('fill')
  const [pct, setPct] = useState(0)
  const [logStep, setLogStep] = useState(0)
  const gridRef = useRef<HTMLDivElement | null>(null)
  const [G, setG] = useState(320)

  useLayoutEffect(() => {
    const el = gridRef.current
    if (el) setG(el.clientWidth || 320)
  }, [])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setPhase('gone')
      onDone()
      return
    }
    const t0 = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 1350)
      setPct(Math.round(p * 100))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)

    const a = window.setTimeout(() => setLogStep(1), 80)
    const b = window.setTimeout(() => setLogStep(2), 520)
    const c = window.setTimeout(() => setLogStep(3), 980)
    const d = window.setTimeout(() => setPhase('mark'), 1450)
    const e = window.setTimeout(() => setPhase('exit'), 2500)
    const f = window.setTimeout(() => {
      setPhase('gone')
      onDone()
    }, 3250)
    return () => {
      cancelAnimationFrame(raf)
      ;[a, b, c, d, e, f].forEach(window.clearTimeout)
    }
  }, [onDone])

  const cells = useMemo(() => {
    const out: { x: number; y: number; o: boolean }[] = []
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) out.push({ x, y, o: (x * 3 + y * 5) % 11 === 0 })
    return out
  }, [])

  const blocks = useMemo(
    () =>
      Array.from({ length: 24 }).map((_, i) => ({
        i,
        d: 120 + ((i * 37) % 19) * 16,
        r: (((i * 53) % 17) - 8) * 1.1,
      })),
    [],
  )

  if (phase === 'gone') return null

  const p = G / 8
  const Lm = G * 0.2
  const gap = G * 0.017

  return (
    <div className="cgld" aria-hidden="true">
      <div className="cgld-blocks">
        {blocks.map((b) => (
          <motion.i
            key={b.i}
            initial={{ y: 0, rotate: 0 }}
            animate={phase === 'exit' ? { y: '115vh', rotate: b.r } : { y: 0, rotate: 0 }}
            transition={{
              duration: 0.72,
              ease: [0.55, 0, 0.8, 0.3],
              delay: phase === 'exit' ? b.d / 1000 : 0,
            }}
          />
        ))}
      </div>

      <motion.div
        className="cgld-stage"
        animate={{ opacity: phase === 'exit' ? 0 : 1 }}
        transition={{ duration: 0.25 }}
      >
        <div className="cgld-grid" ref={gridRef}>
          {cells.map((c) => {
            const tx = c.x < 4 ? 0 : 1
            const ty = c.y < 4 ? 0 : 1
            const toX = G / 2 - Lm - gap / 2 + tx * (Lm + gap) - c.x * p
            const toY = G / 2 - Lm - gap / 2 + ty * (Lm + gap) - c.y * p
            const filled = c.x + c.y <= (pct / 100) * 15
            return (
              <motion.i
                key={`${c.x}-${c.y}`}
                style={{
                  position: 'absolute',
                  left: c.x * p,
                  top: c.y * p,
                  width: p,
                  height: p,
                }}
                initial={{ scale: 0.62, backgroundColor: 'rgba(255,255,255,0.07)' }}
                animate={
                  phase === 'mark' || phase === 'exit'
                    ? {
                        x: toX,
                        y: toY,
                        scale: Lm / p,
                        backgroundColor: c.x >= 4 && c.y >= 4 ? '#0b7dff' : '#ffffff',
                      }
                    : {
                        scale: filled ? 0.86 : 0.62,
                        backgroundColor: filled
                          ? c.o
                            ? '#0b7dff'
                            : '#ffffff'
                          : 'rgba(255,255,255,0.07)',
                      }
                }
                transition={
                  phase === 'mark' || phase === 'exit'
                    ? { duration: 0.52, ease: EASE_INOUT, delay: (c.x + c.y) * 0.012 }
                    : { duration: 0.3, ease: EASE_SPRING }
                }
              />
            )
          })}
        </div>
        <motion.p
          className="cgld-name"
          style={{ top: G / 2 + Lm + G * 0.09 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: phase === 'mark' ? 1 : 0 }}
          transition={{ duration: 0.3, delay: 0.25 }}
        >
          {BRAND.name}
        </motion.p>
      </motion.div>

      <motion.div
        className="cgld-log"
        animate={{ opacity: phase === 'exit' ? 0 : 1 }}
        transition={{ duration: 0.25 }}
      >
        <div>
          <div className="cgld-pct">{String(pct).padStart(3, '0')}</div>
        </div>
        <ul>
          {LOG.map((l, i) => (
            <li key={l} className={logStep > i + 1 ? 'is-done' : logStep === i + 1 ? 'is-on' : ''}>
              {l}
              <i />
            </li>
          ))}
          <AnimatePresence>
            {phase === 'mark' && (
              <motion.li
                className="is-done"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: EASE_OUT }}
              >
                Live
                <i />
              </motion.li>
            )}
          </AnimatePresence>
        </ul>
      </motion.div>
    </div>
  )
}
