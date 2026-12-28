import { motion } from 'framer-motion'
import { COLLAB, DIGITAL_SERVICES } from '../data/content'
import { CgButton, Eyebrow, Heading } from './ui'
import { EASE_OUT, viewportSoft } from '../lib/motion'

export default function DigitalServices() {
  return (
    <section
      className="cg cg-light-sec cgdg cg-sec-pad"
      id="digital"
      data-theme="light"
      aria-label="Digital Innovation Through Collaboration"
    >
      <div className="cg-wrap">
        <div className="cg-top">
          <div>
            <div className="cg-eb-wrap">
              <Eyebrow>Digital technology services</Eyebrow>
            </div>
            <Heading lines={['Digital innovation', 'through *collaboration.*']} />
          </div>
          <p>
            Vefixx extends its technology capabilities through collaboration with ZeroShades
            Technology, bringing modern software engineering and digital product development into
            its service ecosystem.
          </p>
        </div>

        <div className="cgdg-grid">
          {DIGITAL_SERVICES.map((s, i) => (
            <motion.article
              key={s.n}
              className="cgdg-card"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={viewportSoft}
              transition={{ duration: 0.7, ease: EASE_OUT, delay: (i % 4) * 0.06 }}
            >
              <span className="cgdg-n">{s.n}</span>
              <h3>{s.name}</h3>
              <p>{s.desc}</p>
            </motion.article>
          ))}
        </div>

        <div className="cgdg-note">
          <p>
            Digital development services are delivered through our collaboration with ZeroShades
            Technology.
          </p>
          <CgButton href={COLLAB.website} className="cgdg-cta">
            Explore ZeroShades Technology
          </CgButton>
        </div>
      </div>
    </section>
  )
}
