import { useEffect, useRef, useState } from 'react'
import { motion, useMotionValueEvent, useScroll } from 'framer-motion'
import { SERVICES } from '../data/content'
import { CgButton, Eyebrow, Heading, pad } from './ui'
import { EASE_OUT } from '../lib/motion'

function useDesktop() {
  const [d, setD] = useState(true)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1100px)')
    const on = () => setD(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return d
}

const W = 250
const H = 120
const TH = 20
const GAP = 78
const TOP = 34

function Layer({ i, active, label }: { i: number; active: boolean; label: string }) {
  const y = TOP + i * GAP
  const top = `M320 ${y} L${320 + W} ${y + H} L320 ${y + H * 2} L${320 - W} ${y + H} Z`
  const left = `M${320 - W} ${y + H} L320 ${y + H * 2} L320 ${y + H * 2 + TH} L${320 - W} ${y + H + TH} Z`
  const right = `M${320 + W} ${y + H} L320 ${y + H * 2} L320 ${y + H * 2 + TH} L${320 + W} ${y + H + TH} Z`
  const lines: string[] = []
  for (let k = 1; k < 5; k++) {
    const t = k / 5
    lines.push(
      `M${320 + W * t} ${y + H * t} L${320 - W + W * t} ${y + H + H * t}`,
      `M${320 - W * t} ${y + H * t} L${320 + W - W * t} ${y + H + H * t}`,
    )
  }
  const midX = 320 + W / 2
  const midY = y + H + H / 2
  return (
    <motion.g
      animate={{ x: active ? 34 : 0, y: active ? -30 : 0 }}
      transition={{ duration: 0.7, ease: EASE_OUT }}
    >
      <motion.path d={left} animate={{ fill: active ? '#c2400f' : '#131316' }} transition={{ duration: 0.4 }} />
      <motion.path d={right} animate={{ fill: active ? '#9c320b' : '#0c0c0e' }} transition={{ duration: 0.4 }} />
      <motion.path
        d={top}
        strokeWidth={1}
        animate={{
          fill: active ? '#ff5a1f' : '#1b1b1f',
          stroke: active ? '#ff8a5c' : 'rgba(255,255,255,0.22)',
        }}
        transition={{ duration: 0.4 }}
      />
      <path
        d={lines.join(' ')}
        stroke={active ? 'rgba(13,13,15,0.16)' : 'rgba(255,255,255,0.07)'}
        strokeWidth={1}
        fill="none"
      />
      <text
        x={320 - W + 26}
        y={y + H - 4}
        className="cgsv-layer-label"
        fill={active ? '#0d0d0f' : 'rgba(255,255,255,0.45)'}
      >
        {pad(i + 1)}
      </text>
      <text
        transform={`translate(${midX - 34} ${midY + 26}) rotate(-25.64)`}
        textAnchor="middle"
        className="cgsv-layer-label"
        fill={active ? '#0d0d0f' : 'rgba(255,255,255,0.62)'}
        style={{ fontSize: 15, letterSpacing: '0.18em' }}
      >
        {label}
      </text>
    </motion.g>
  )
}

function Detail({ i }: { i: number }) {
  const s = SERVICES[i]
  return (
    <motion.div
      key={s.id}
      initial={{ opacity: 0, y: 22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: EASE_OUT }}
    >
      <div className="cgsv-count">
        <b>{pad(i + 1)}</b>
        <span>/ {pad(SERVICES.length)}</span>
      </div>
      <h3 className="cgsv-title">{s.name}</h3>
      <p className="cgsv-desc">{s.desc}</p>
      <div className="cgsv-chips">
        {s.chips.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <CgButton href="#contact">Enquire about this service</CgButton>
    </motion.div>
  )
}

export default function Services() {
  const ref = useRef<HTMLElement | null>(null)
  const desktop = useDesktop()
  const [idx, setIdx] = useState(0)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] })

  useMotionValueEvent(scrollYProgress, 'change', (v) => {
    setIdx(Math.min(SERVICES.length - 1, Math.max(0, Math.floor(v * SERVICES.length))))
  })

  const iso = (
    <svg className="cgsv-iso" viewBox="0 0 640 700" role="img" aria-label="Six stacked technology layers">
      {[5, 4, 3, 2, 1, 0].map((i) => (
        <Layer key={i} i={i} active={idx === i} label={SERVICES[i].layer} />
      ))}
    </svg>
  )

  if (!desktop) {
    return (
      <section className="cg cg-dark cgsv" id="services" data-theme="dark">
        <div className="cg-wrap" style={{ paddingTop: 90, paddingBottom: 90 }}>
          <div className="cgsv-head">
            <div className="cg-eb-wrap">
              <Eyebrow dark>What we do</Eyebrow>
            </div>
            <Heading className="is-sm" lines={['Technology &', 'automation', '*under one roof*']} />
          </div>
          {iso}
          {SERVICES.map((_, i) => (
            <div key={i} style={{ marginTop: 46 }}>
              <Detail i={i} />
            </div>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section
      className="cg cg-dark cgsv"
      id="services"
      data-theme="dark"
      ref={ref}
      style={{ height: `${100 + SERVICES.length * 58}vh` }}
      aria-label="Complete technology and automation solutions under one roof"
    >
      <div className="cgsv-pin">
        <div className="cg-wrap">
          <div className="cgsv-grid">
            <div>
              <div className="cgsv-head">
                <div className="cg-eb-wrap">
                  <Eyebrow dark>What we do</Eyebrow>
                </div>
                <Heading className="is-sm" lines={['Technology &', 'automation', '*under one roof*']} />
              </div>

              <div style={{ minHeight: 340, position: 'relative' }}>
                <Detail i={idx} key={SERVICES[idx].id} />
              </div>

              <div className="cgsv-idx">
                {SERVICES.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    className={i === idx ? 'is-on' : ''}
                    onClick={() => {
                      const el = ref.current
                      if (!el) return
                      const top = el.getBoundingClientRect().top + window.scrollY
                      const total = el.offsetHeight - window.innerHeight
                      window.scrollTo({
                        top: top + (total * (i + 0.4)) / SERVICES.length,
                        behavior: 'smooth',
                      })
                    }}
                  >
                    <b>{pad(i + 1)}</b>
                    {s.name}
                  </button>
                ))}
              </div>
            </div>

            <div>{iso}</div>
          </div>
        </div>
      </div>
    </section>
  )
}
