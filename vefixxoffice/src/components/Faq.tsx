import { useState } from 'react'
import { motion } from 'framer-motion'
import { FAQ } from '../data/content'
import { CgButton, Eyebrow, Heading, pad } from './ui'
import { EASE_OUT, viewportSoft } from '../lib/motion'

export default function Faq() {
  const [open, setOpen] = useState(0)

  return (
    <section
      className="cg cg-dark cgfq cg-sec-pad"
      id="faq"
      data-theme="dark"
      aria-label="Frequently asked questions"
    >
      <div className="cg-wrap">
        <motion.div
          className="cg-top"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={viewportSoft}
          transition={{ duration: 0.8, ease: EASE_OUT }}
        >
          <div>
            <div className="cg-eb-wrap">
              <Eyebrow dark>Frequently asked questions</Eyebrow>
            </div>
            <Heading dark lines={['Questions,', '*answered.*']} />
          </div>
          <p>
            Short answers about Vefixx services, coverage, support and the Vefixx HRMS app. For
            details about your site, send an enquiry.
          </p>
        </motion.div>

        <div className="cgfq-grid">
          <ul className="cgfq-list">
            {FAQ.map((item, i) => {
              const isOpen = open === i
              const panelId = `faq-panel-${i}`
              const buttonId = `faq-button-${i}`
              return (
                <li key={item.q} className={isOpen ? 'is-open' : ''}>
                  <h3 className="cgfq-h">
                    <button
                      type="button"
                      id={buttonId}
                      className={`cgfq-q ${isOpen ? 'is-open' : ''}`}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpen(isOpen ? -1 : i)}
                    >
                      <span>{pad(i + 1)}</span>
                      <b>{item.q}</b>
                      <i className="cgfq-ix" aria-hidden="true">
                        +
                      </i>
                    </button>
                  </h3>
                  <div
                    className="cgfq-a"
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                  >
                    <div>
                      <p>{item.a}</p>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>

          <motion.aside
            className="cgfq-term"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={viewportSoft}
            transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.1 }}
          >
            <div className="cgfq-bar">
              <span className="dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              vefixx — support
            </div>
            <div className="cgfq-body">
              <p className="cgfq-cmd">
                <b>❯</b> ask vefixx
              </p>
              <p className="cgfq-qline">Still have a question?</p>
              <p className="cgfq-ans">
                Tell us about your site or requirement. Our team replies with clear next steps.
                <span className="cgfq-caret" aria-hidden="true" />
              </p>
            </div>
            <div className="cgfq-foot">
              <a href="mailto:info@vefixx.com">info@vefixx.com</a>
              <CgButton href="#contact" className="cgfq-cta">
                Ask a question
              </CgButton>
            </div>
          </motion.aside>
        </div>
      </div>
    </section>
  )
}
