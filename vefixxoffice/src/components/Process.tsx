import { useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from 'framer-motion'
import { STEPS } from '../data/content'
import { Eyebrow, Heading, pad } from './ui'
import { EASE_OUT } from '../lib/motion'

export default function Process() {
  const ref = useRef<HTMLElement | null>(null)
  const [idx, setIdx] = useState(0)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    setIdx(Math.min(STEPS.length - 1, Math.max(0, Math.floor(v * STEPS.length))))
  })

  return (
    <section
      className="cg cg-light-sec cgps"
      data-theme="light"
      ref={ref}
      style={{ '--ps-h': `${100 + STEPS.length * 42}vh` } as CSSProperties}
      aria-label="How we work"
    >
      <div className="cgps-pin">
        <div className="cg-wrap">
          <div className="cgps-top">
            <div>
              <div className="cg-eb-wrap">
                <Eyebrow>How we work</Eyebrow>
              </div>
              <Heading lines={['One partner,', 'start to *support.*']} />
              <p>
                From the first site survey to long-term maintenance, the same team designs,
                deploys and looks after the system.
              </p>
            </div>

            <div>
              <div className="cgps-week">
                <span>Step</span>
                <b>{pad(idx + 1)}</b>
                <em>/ {pad(STEPS.length)}</em>
              </div>
              <div className="cgps-segs">
                {STEPS.map((s, i) => (
                  <i key={s.n} className={i <= idx ? 'is-on' : ''} />
                ))}
              </div>
            </div>
          </div>

          <div className="cgps-board cgps-board-3">
            {STEPS.map((col, i) => {
              const on = i === idx
              return (
                <motion.div
                  key={col.n}
                  className={`cgps-col ${on ? 'is-on' : ''}`}
                  animate={{ y: on ? -14 : 0 }}
                  transition={{ duration: 0.6, ease: EASE_OUT }}
                  style={{ zIndex: on ? 3 : 1 }}
                >
                  <div className="cgps-colhead">
                    <div>
                      <b>{col.n}</b>
                      {col.name}
                    </div>
                    <span>{col.span}</span>
                  </div>

                  {on ? (
                    <motion.div
                      layoutId="ps-ticket"
                      className="cgps-ticket"
                      transition={{ duration: 0.7, ease: EASE_OUT }}
                    >
                      <div className="cgps-ticket-top">
                        <span>VF-01</span>
                        {col.name}
                      </div>
                      <b>Your project</b>
                      <div className="cgps-ticket-foot">
                        <span>One partner</span>
                        <i />
                      </div>
                    </motion.div>
                  ) : (
                    <div className="cgps-slot" />
                  )}

                  <AnimatePresence initial={false}>
                    {on && (
                      <motion.p
                        className="cgps-desc"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.45, ease: EASE_OUT }}
                      >
                        {col.desc}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </motion.div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
