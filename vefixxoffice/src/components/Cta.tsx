import { motion } from 'framer-motion'
import CubeCanvas from './CubeCanvas'
import { CgButton, Eyebrow, Heading } from './ui'
import { BRAND, CONTACT } from '../data/content'
import { EASE_OUT, viewportSoft } from '../lib/motion'

export default function Contact() {
  return (
    <section
      className="cg cg-dark cgc"
      id="contact"
      data-theme="dark"
      aria-label="Need a technology partner?"
    >
      <div className="cgc-glow" aria-hidden="true" />
      <div className="cg-wrap">
        <div className="cgc-grid">
          <div>
            <div className="cg-eb-wrap">
              <Eyebrow dark>Talk to us</Eyebrow>
            </div>
            <Heading lines={CONTACT.heading} />
            <p className="cgc-sub">{CONTACT.lead}</p>

            <div className="cgct-channels">
              {CONTACT.channels.map((c, i) => (
                <motion.a
                  key={c.title}
                  className="cgct-ch"
                  href={c.href}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={viewportSoft}
                  transition={{ duration: 0.8, ease: EASE_OUT, delay: i * 0.08 }}
                >
                  <b>{c.title}</b>
                  <p>{c.body}</p>
                  <span>{c.value}</span>
                </motion.a>
              ))}
            </div>

            <div className="cgct-actions">
              <CgButton href={BRAND.phoneHref}>Call {BRAND.phone}</CgButton>
              <CgButton href={BRAND.whatsapp} variant="ghost">
                WhatsApp
              </CgButton>
            </div>
          </div>

          <motion.div
            className="cgc-obj"
            data-cur="Drag"
            initial={{ opacity: 0, scale: 0.9 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={viewportSoft}
            transition={{ duration: 1.2, ease: EASE_OUT }}
          >
            <CubeCanvas mode="assemble" />
          </motion.div>
        </div>
      </div>
    </section>
  )
}
