import { useLayoutEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { BRAND, NAV, SERVICES } from '../data/content'
import { ArrowSvg, CgButton } from './ui'
import { EASE_OUT, viewportSoft } from '../lib/motion'

function Wordmark() {
  const ref = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState(120)

  useLayoutEffect(() => {
    const el = ref.current
    const parent = el?.parentElement
    if (!el || !parent) return
    const measure = () => {
      el.style.fontSize = '100px'
      const natural = el.scrollWidth
      if (!natural) return
      setSize((100 * parent.clientWidth) / natural)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [])

  return (
    <motion.div
      ref={ref}
      className="cgft-word"
      aria-hidden="true"
      style={{ fontSize: size }}
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewportSoft}
      transition={{ duration: 1.1, ease: EASE_OUT }}
    >
      {BRAND.word}
    </motion.div>
  )
}

export default function Footer() {
  return (
    <footer className="cg cg-dark cgft" data-theme="dark">
      <div className="cg-wrap">
        <div className="cgft-top">
          <div>
            <div className="cgft-eb">
              <i />
              Have a project in mind?
            </div>
            <div className="cgft-mail">
              <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
              <i>
                <ArrowSvg size={18} />
              </i>
            </div>
            <div className="cgft-status">
              <span>{BRAND.status}</span>
              <span>IT • Security • Automation</span>
            </div>
          </div>

          <div className="cgft-col">
            <h4>Services</h4>
            <ul>
              {SERVICES.map((s) => (
                <li key={s.id}>
                  <a href="#services">{s.name}</a>
                </li>
              ))}
            </ul>
          </div>

          <div className="cgft-col">
            <h4>Company</h4>
            <ul>
              {NAV.map((n) => (
                <li key={n.n}>
                  <a href={n.href}>{n.label}</a>
                </li>
              ))}
            </ul>
          </div>

          <div className="cgft-col">
            <h4>Direct</h4>
            <ul>
              <li>
                <a href={BRAND.phoneHref}>Call {BRAND.phone}</a>
              </li>
              <li>
                <a href={BRAND.whatsapp} target="_blank" rel="noreferrer">
                  WhatsApp ↗
                </a>
              </li>
              <li>
                <a href={`mailto:${BRAND.supportEmail}`}>Support</a>
              </li>
            </ul>
          </div>
        </div>

        <div className="cgft-mid">
          <span>One partner for all your technology needs.</span>
          <CgButton href="#top" variant="quiet">
            Back to top
          </CgButton>
        </div>

        <Wordmark />

        <div className="cgft-bot">
          <div>
            <span>© 2026 {BRAND.name}. All rights reserved.</span>
          </div>
          <span>IT • Security • Automation • Infrastructure • Support</span>
        </div>
      </div>
    </footer>
  )
}
