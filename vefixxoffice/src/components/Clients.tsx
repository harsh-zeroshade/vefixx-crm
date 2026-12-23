import { useState } from 'react'
import { motion } from 'framer-motion'
import { INDUSTRIES } from '../data/content'
import { Eyebrow, Heading } from './ui'
import { EASE_OUT, viewportSoft } from '../lib/motion'

export default function Industries() {
  const [hot, setHot] = useState<number | null>(null)

  return (
    <section
      className="cg cg-light-sec cg-sec cgcl cg-sec-pad"
      id="industries"
      data-theme="light"
      aria-label="Industries we serve"
    >
      <div className="cg-wrap">
        <div className="cg-top">
          <div>
            <div className="cg-eb-wrap">
              <Eyebrow>Industries we serve</Eyebrow>
            </div>
            <Heading lines={['Technology that', 'fits your', '*environment.*']} />
          </div>
          <p>
            Solutions designed for commercial, institutional and infrastructure environments.
          </p>
        </div>

        <div className={`cgcl-grid ${hot !== null ? 'is-dim' : ''}`}>
          {INDUSTRIES.map((c, i) => (
            <motion.div
              key={c.name}
              className={`cgcl-cell is-text ${hot === i ? 'is-hot' : ''}`}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={viewportSoft}
              transition={{ duration: 0.8, ease: EASE_OUT, delay: (i % 4) * 0.07 }}
              onMouseEnter={() => setHot(i)}
              onMouseLeave={() => setHot(null)}
            >
              <i>{`0${i + 1}`}</i>
              <span className="cgcl-logo">{c.name}</span>
              <span className="cgcl-out">{c.tag}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
