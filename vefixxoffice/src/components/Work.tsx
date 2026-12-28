import { useRef, useState } from 'react'
import { motion, useMotionValueEvent, useScroll } from 'framer-motion'
import { COLLAB, INTEGRATED } from '../data/content'
import { CgButton, Eyebrow, Heading, pad } from './ui'
import { EASE_OUT } from '../lib/motion'

export default function Solutions() {
  const [active, setActive] = useState(0)
  const pinRef = useRef<HTMLDivElement | null>(null)
  const { scrollYProgress } = useScroll({ target: pinRef, offset: ['start start', 'end end'] })

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    setActive(Math.min(INTEGRATED.length - 1, Math.max(0, Math.floor(v * INTEGRATED.length))))
  })

  const jump = (i: number) => {
    const el = pinRef.current
    if (!el) return
    const top = el.getBoundingClientRect().top + window.scrollY
    const total = el.offsetHeight - window.innerHeight
    window.scrollTo({ top: top + (total * (i + 0.5)) / INTEGRATED.length, behavior: 'smooth' })
  }

  const c = INTEGRATED[active]

  return (
    <section
      className="cg cg-light-sec cgwk"
      id="solutions"
      data-theme="light"
      aria-label="Physical Infrastructure Meets Digital Intelligence"
    >
      <div className="cg-sec-pad">
        <div className="cg-wrap">
          <div className="cg-top">
            <div>
              <div className="cg-eb-wrap">
                <Eyebrow>Integrated technology solutions</Eyebrow>
              </div>
              <Heading lines={['Physical infrastructure', 'meets', '*digital intelligence.*']} />
            </div>
            <p>
              Practical collaborative solution areas where Vefixx physical systems and ZeroShades
              Technology software can work together. These are collaborative capabilities and
              potential project solutions. Scope is confirmed for each project.
            </p>
          </div>

          <div className="cgwk-tabs">
            {INTEGRATED.map((p, i) => (
              <button
                key={p.id}
                type="button"
                className={i === active ? 'is-on' : ''}
                onMouseEnter={() => setActive(i)}
                onClick={() => jump(i)}
              >
                {p.name}
              </button>
            ))}
          </div>

          <div className="cgwk-grid cgwk-grid-4">
            {INTEGRATED.map((p, i) => (
              <motion.button
                key={p.id}
                type="button"
                className={`cgwk-tile ${i === active ? 'is-on' : ''}`}
                data-cur="View"
                onMouseEnter={() => setActive(i)}
                onClick={() => jump(i)}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.9, ease: EASE_OUT, delay: (i % 4) * 0.08 }}
              >
                <img src={p.img} alt="" loading="lazy" />
                <i>{pad(i + 1)}</i>
                <span>{p.code}</span>
              </motion.button>
            ))}
          </div>
        </div>
      </div>

      <div className="cgwk-case" data-theme="dark" ref={pinRef} style={{ height: `${INTEGRATED.length * 100}vh` }}>
        <div className="cgwk-case-in">
          <div className="cgwk-bg">
            {INTEGRATED.map((p, i) => (
              <motion.img
                key={p.id}
                src={p.img}
                alt=""
                style={{ position: 'absolute', inset: 0 }}
                initial={false}
                animate={{ opacity: i === active ? 1 : 0, scale: i === active ? 1 : 1.06 }}
                transition={{ duration: 0.9, ease: EASE_OUT }}
              />
            ))}
          </div>

          <div className="cgwk-prog">
            <span>
              <b>{pad(active + 1)}</b> / {pad(INTEGRATED.length)}
            </span>
            <span className="cgwk-segs">
              {INTEGRATED.map((p, i) => (
                <i key={p.id} className={i <= active ? 'is-on' : ''} />
              ))}
            </span>
          </div>

          <div className="cgwk-body cgwk-body-split">
            <div className="cgwk-main">
              <motion.div
                key={c.id}
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_OUT }}
              >
                <div className="cgwk-meta">
                  Collaborative solution {c.code} · {c.name}
                </div>
                <h3 className="cgwk-h">{c.title}</h3>

                <div className="cgwk-pair">
                  <div className="cgwk-side is-vefixx">
                    <b>Vefixx</b>
                    <span>Physical infrastructure</span>
                    <p>{c.vefixx}</p>
                  </div>
                  <div className="cgwk-side is-zeros">
                    <b>{COLLAB.name}</b>
                    <span>Digital engineering</span>
                    <p>{c.zeros}</p>
                  </div>
                </div>

                <div className="cgwk-btns">
                  <CgButton href="#contact">Discuss a project</CgButton>
                  <CgButton href="#services" variant="quiet">
                    Vefixx services
                  </CgButton>
                </div>
              </motion.div>
            </div>

            <motion.div
              key={c.id + '-stat'}
              className="cgwk-stat"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_OUT, delay: 0.05 }}
            >
              <b>{c.code}</b>
              <span>{c.name}</span>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
