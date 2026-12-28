import { useEffect, useRef, useState } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'
import CubeCanvas from './CubeCanvas'
import { CgButton } from './ui'
import { BRAND, STATS } from '../data/content'
import { EASE_OUT } from '../lib/motion'

function useClock(timeZone: string) {
  const [time, setTime] = useState('')
  useEffect(() => {
    const fmt = () =>
      new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(
        new Date(),
      )
    setTime(fmt())
    const id = window.setInterval(() => setTime(fmt()), 15000)
    return () => window.clearInterval(id)
  }, [timeZone])
  return time
}

export default function Hero() {
  const ref = useRef<HTMLElement | null>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const l1 = useTransform(scrollYProgress, [0, 1], ['0vw', '-10vw'])
  const l2 = useTransform(scrollYProgress, [0, 1], ['0vw', '10vw'])
  const objY = useTransform(scrollYProgress, [0, 1], ['0vh', '-12vh'])
  const objScale = useTransform(scrollYProgress, [0, 1], [1, 0.88])
  const time = useClock(BRAND.timezone)

  return (
    <section
      className="cg cg-dark cgh"
      ref={ref}
      id="top"
      data-theme="dark"
      aria-label="Complete Technology Solutions. Connected Through Innovation."
    >
      <div className="cgh-glow" aria-hidden="true" />
      <div className="cgh-grain" aria-hidden="true" />

      <div className="cgh-wrap">
        <div className="cgh-navsp" aria-hidden="true" />

        <motion.div
          className="cgh-labels"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: EASE_OUT, delay: 0.12 }}
        >
          <span>[01] Smart solutions. Seamless operations.</span>
          <span>
            <i className="cgh-led" />
            {BRAND.status}
          </span>
          <span>
            {BRAND.city.toUpperCase()} — {time}
          </span>
        </motion.div>

        <div className="cgh-head">
          <h1
            className="cgh-h1 is-collab"
            aria-label="Complete Technology Solutions. Connected Through Innovation."
          >
            <span className="cgh-l cgh-l1" aria-hidden="true">
              <motion.span
                style={{ x: l1 }}
                initial={{ opacity: 0, y: 90 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 1, ease: EASE_OUT, delay: 0.18 }}
              >
                Complete
              </motion.span>
            </span>
            <span className="cgh-l cgh-l2" aria-hidden="true">
              <motion.span
                style={{ x: l2 }}
                initial={{ opacity: 0, y: 90 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 1, ease: EASE_OUT, delay: 0.3 }}
              >
                <em className="cgh-acc">Technology Solutions.</em>
              </motion.span>
            </span>
          </h1>
        </div>
      </div>

      <motion.div
        className="cgh-obj"
        style={{ y: objY, scale: objScale }}
        data-cur="Drag"
        role="img"
        aria-label="Eight blocks that separate and snap back into a perfect cube"
      >
        <CubeCanvas mode="cluster" />
      </motion.div>

      <div className="cgh-foot">
        <motion.div
          className="cgh-copy"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: EASE_OUT, delay: 0.52 }}
        >
          <div className="cgh-btns">
            <CgButton href="#solutions">Explore solutions</CgButton>
            <CgButton href="#services" variant="ghost">
              Our services
            </CgButton>
          </div>
        </motion.div>

        <motion.div
          className="cgh-stats"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, ease: EASE_OUT, delay: 0.68 }}
        >
          {STATS.map((s) => (
            <div className="cgh-stat" key={s.label}>
              <b>{s.v}</b>
              <span>{s.label}</span>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  )
}
