import { motion } from 'framer-motion'
import { WHY } from '../data/content'
import { Eyebrow, Heading } from './ui'
import { EASE_OUT, viewportSoft } from '../lib/motion'

export default function WhyChoose() {
  return (
    <section
      className="cg cg-dark cgwy cg-sec-pad"
      id="why"
      data-theme="dark"
      aria-label="Why businesses choose Vefixx"
    >
      <div className="cg-wrap">
        <div className="cg-top">
          <div>
            <div className="cg-eb-wrap">
              <Eyebrow dark>Why businesses choose Vefixx</Eyebrow>
            </div>
            <Heading dark lines={['One team for', 'sites and *software.*']} />
          </div>
          <p>
            Vefixx handles the physical systems on site and collaborates with ZeroShades Technology
            for digital products. You get one plan, one point of contact and long-term support.
          </p>
        </div>

        <div className="cgwy-grid">
          {WHY.map((w, i) => (
            <motion.article
              key={w.n}
              className="cgwy-card"
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={viewportSoft}
              transition={{ duration: 0.7, ease: EASE_OUT, delay: (i % 3) * 0.07 }}
            >
              <span className="cgwy-n">{w.n}</span>
              <h3>{w.title}</h3>
              <p>{w.desc}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  )
}
