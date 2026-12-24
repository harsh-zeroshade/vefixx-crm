import { motion } from 'framer-motion'
import { BRAND, NAV } from '../data/content'
import { EASE_OUT, viewportSoft } from '../lib/motion'

const LINKS = [
  ...NAV.map((n) => ({ label: n.label, href: n.href, ext: false })),
  { label: 'WhatsApp', href: BRAND.whatsapp, ext: true },
  { label: 'Email', href: `mailto:${BRAND.email}`, ext: false },
  { label: 'CRM', href: '/crm', ext: false },
  { label: 'Back to top', href: '#top', ext: false },
]

const MARQ = [0, 1, 2, 3]

export default function Footer() {
  return (
    <footer className="cg cgft" data-theme="light">
      <div className="cgft-in">
        <motion.div
          className="cgft-top"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={viewportSoft}
          transition={{ duration: 0.9, ease: EASE_OUT }}
        >
          <div>
            <p className="cgft-eb">Vefixx Technologies®</p>
            <p className="cgft-tag">We fix technology. One partner, end to end.</p>
          </div>

          <ul className="cgft-links">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  {...(l.ext ? { target: '_blank', rel: 'noreferrer' } : {})}
                >
                  {l.label}
                  <span aria-hidden="true">↗</span>
                </a>
              </li>
            ))}
          </ul>
        </motion.div>

        <h2 className="cg-sr">Vefixx</h2>
        <div className="cgft-marq" aria-hidden="true">
          <div className="cgft-track">
            {[0, 1].map((g) => (
              <div className="cgft-grp" key={g}>
                {MARQ.map((i) => (
                  <span className="cgft-w" key={i}>
                    Ve<span className="cgft-out">fixx</span>
                    <i>✦</i>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <motion.div
          className="cgft-bot"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={viewportSoft}
          transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.1 }}
        >
          <span>© 2026 {BRAND.name}. All rights reserved.</span>
          <span className="cgft-botc">
            <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
            <i aria-hidden="true">·</i>
            <a href={BRAND.phoneHref}>+91 {BRAND.phone}</a>
          </span>
        </motion.div>
      </div>
    </footer>
  )
}
