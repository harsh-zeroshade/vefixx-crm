import { motion } from 'framer-motion'
import { BRAND, COLLAB } from '../data/content'
import { CgButton, Eyebrow, Heading } from './ui'
import { EASE_OUT, viewportSoft } from '../lib/motion'

export default function Collaboration() {
  return (
    <section
      className="cg cg-light-sec cgco cg-sec-pad"
      id="collaboration"
      data-theme="light"
      aria-label="Two Specialized Teams. Connected by Technology."
    >
      <div className="cg-wrap">
        <div className="cgco-head">
          <div className="cg-eb-wrap">
            <Eyebrow>Technology collaboration</Eyebrow>
          </div>
          <Heading lines={['Two specialized teams.', 'Connected by *technology.*']} />
          <p className="cgco-statement">
            Two Independent Technology Companies. One Collaborative Vision.
          </p>
        </div>

        <div className="cgco-stage">
          <motion.div
            className="cgco-card is-vefixx"
            initial={{ opacity: 0, x: -26 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={viewportSoft}
            transition={{ duration: 0.9, ease: EASE_OUT }}
          >
            <div className="cgco-cardtop">
              <img className="cgco-logo" src="/images/logo.png" alt="Vefixx" />
              <span className="cgco-role">Infrastructure &amp; Systems</span>
            </div>
            <h3>VEFIXX</h3>
            <p className="cgco-line">CCTV | Networking | IT Infrastructure | Automation | IT Support</p>
            <p className="cgco-desc">
              Vefixx designs, deploys and maintains physical technology infrastructure, security,
              networking and automation systems.
            </p>
            <a className="cgco-link" href={BRAND.website} target="_blank" rel="noreferrer">
              vefixx.com <span aria-hidden="true">↗</span>
            </a>
            <CgButton href={BRAND.website} variant="ghost" className="cgco-btn">
              Explore Vefixx
            </CgButton>
          </motion.div>

          <div className="cgco-x" aria-hidden="true">
            <span className="cgco-line-a" />
            <div className="cgco-symbol">
              <svg viewBox="0 0 120 120" className="cgco-ring">
                <circle cx="60" cy="60" r="54" />
              </svg>
              <span>×</span>
            </div>
            <span className="cgco-line-b" />
          </div>

          <motion.div
            className="cgco-card is-zeros"
            initial={{ opacity: 0, x: 26 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={viewportSoft}
            transition={{ duration: 0.9, ease: EASE_OUT, delay: 0.12 }}
          >
            <div className="cgco-cardtop">
              <img className="cgco-logo is-zeros" src={COLLAB.logo} alt="ZeroShades Technology" />
              <span className="cgco-role">Digital Engineering</span>
            </div>
            <h3>ZeroShades Technology</h3>
            <p className="cgco-line">{COLLAB.line}</p>
            <p className="cgco-desc">
              ZeroShades Technology builds modern software engineering and digital products across
              web, mobile, SaaS, UI/UX and application security.
            </p>
            <a className="cgco-link" href={COLLAB.website} target="_blank" rel="noreferrer">
              zeroshadestech.in <span aria-hidden="true">↗</span>
            </a>
            <CgButton href={COLLAB.website} variant="ghost" className="cgco-btn">
              Explore ZeroShades
            </CgButton>
          </motion.div>
        </div>

        <motion.p
          className="cgco-support"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={viewportSoft}
          transition={{ duration: 0.9, ease: EASE_OUT }}
        >
          Vefixx and ZeroShades Technology bring their complementary expertise together to help
          businesses solve physical infrastructure and digital technology challenges through a
          collaborative approach.
        </motion.p>
      </div>
    </section>
  )
}
