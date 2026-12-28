import { useEffect, useRef } from 'react'
import { motion, useMotionValueEvent, useScroll } from 'framer-motion'
import { ABOUT, FACTS } from '../data/content'
import { CgButton, Eyebrow, Reveal } from './ui'
import { EASE_OUT, viewportSoft } from '../lib/motion'

/* The heading lights up line by line as the section scrolls in: each line
   carries its own activation offset (--a) and the section's scroll progress
   drives --sp, which turns stone text into ink and opens the image tiles. */
export default function About() {
  const secRef = useRef<HTMLElement | null>(null)
  const { scrollYProgress } = useScroll({
    target: secRef,
    offset: ['start 88%', 'start 12%'],
  })

  const apply = (v: number) => secRef.current?.style.setProperty('--sp', v.toFixed(4))
  useMotionValueEvent(scrollYProgress, 'change', apply)
  useEffect(() => {
    apply(scrollYProgress.get())
  }, [scrollYProgress])

  return (
    <section
      className="cg cg-light-sec cg-sec cgst"
      id="about"
      data-theme="light"
      ref={secRef}
      aria-label="About Vefixx"
    >
      <div className="cg-wrap">
        <h2 className="cgst-h" aria-label="Technology. Execution. Responsibility.">
          <span className="cgst-l" style={{ '--a': 0.1 } as React.CSSProperties} aria-hidden="true">
            <span className="cgst-li">
              <span>Technology. </span>
              <span className="cgst-tile">
                <img src="/images/svc-automation.jpg" alt="" loading="lazy" />
              </span>
              <span> Execution.</span>
            </span>
          </span>
          <span
            className="cgst-l"
            style={{ '--a': 0.2, textAlign: 'right' } as React.CSSProperties}
            aria-hidden="true"
          >
            <span className="cgst-li">
              <span>Responsibility. </span>
              <span className="cgst-tile">
                <img src="/images/svc-support.jpg" alt="" loading="lazy" />
              </span>
            </span>
          </span>
        </h2>

        <motion.div
          className="cgst-rule"
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={viewportSoft}
          transition={{ duration: 1.1, ease: EASE_OUT }}
        />

        <div className="cgst-grid">
          <div>
            <Eyebrow>About Vefixx</Eyebrow>
            <ul className="cgst-list">
              {FACTS.map(([n, t], i) => (
                <motion.li
                  key={n}
                  initial={{ opacity: 0, x: -12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={viewportSoft}
                  transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.1 + i * 0.08 }}
                >
                  <b>{n}</b>
                  {t}
                </motion.li>
              ))}
            </ul>
          </div>

          <Reveal className="cgst-copy" delay={0.1}>
            <p>{ABOUT.lead}</p>
            <p>{ABOUT.approach}</p>
            <CgButton href="#collaboration" variant="ghost">
              See the collaboration
            </CgButton>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
