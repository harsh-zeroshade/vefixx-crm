import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { BRAND, NAV, SERVICES } from '../data/content'
import { ArrowSvg, CgButton } from './ui'
import { EASE_INOUT, EASE_OUT } from '../lib/motion'

function Slab({ active }: { active?: boolean }) {
  return (
    <svg className="cghd-slab" width="34" height="26" viewBox="0 0 34 26" aria-hidden="true">
      <g className={active ? 'is-a' : ''}>
        <path className="l" d="M2 14 L17 22 L17 25 L2 17 Z" />
        <path className="r" d="M32 14 L17 22 L17 25 L32 17 Z" />
        <path className="t" d="M17 6 L32 14 L17 22 L2 14 Z" />
      </g>
      <g>
        <path className="l" d="M2 7 L17 15 L17 18 L2 10 Z" />
        <path className="r" d="M32 7 L17 15 L17 18 L32 10 Z" />
        <path className="t" d="M17 -1 L32 7 L17 15 L2 7 Z" />
      </g>
    </svg>
  )
}

export default function Header() {
  const [solid, setSolid] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [dark, setDark] = useState(true)
  const [mega, setMega] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const [sheet, setSheet] = useState(false)
  const [current, setCurrent] = useState<string>('')
  const lastY = useRef(0)
  const closeTimer = useRef<number | null>(null)

  useEffect(() => {
    let ticking = false
    const themeEls = () => document.querySelectorAll<HTMLElement>('[data-theme]')
    const idEls = () => document.querySelectorAll<HTMLElement>('section[id]')
    let themes = themeEls()
    let ids = idEls()

    const update = () => {
      ticking = false
      const y = window.scrollY
      setSolid(y > 36)
      if (y > 220 && y > lastY.current + 4) setHidden(true)
      else if (y < lastY.current - 4) setHidden(false)
      lastY.current = y

      let theme = 'dark'
      for (let i = 0; i < themes.length; i++) {
        const r = themes[i].getBoundingClientRect()
        if (r.top <= 46 && r.bottom > 46) theme = themes[i].dataset.theme || 'dark'
      }
      setDark(theme === 'dark')

      let cur = ''
      for (let i = 0; i < ids.length; i++) {
        const r = ids[i].getBoundingClientRect()
        if (r.top <= 160 && r.bottom > 160) cur = ids[i].id
      }
      setCurrent(cur)
    }

    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(update)
    }

    const refresh = () => {
      themes = themeEls()
      ids = idEls()
      update()
    }

    refresh()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', refresh)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', refresh)
    }
  }, [])

  useEffect(() => {
    document.body.style.overflow = sheet ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [sheet])

  useEffect(() => {
    if (!sheet && !mega) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSheet(false)
        setMega(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet, mega])

  const openMega = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
    setMega(true)
  }
  const closeMega = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setMega(false), 120)
  }

  const cls = useMemo(
    () =>
      `cghd ${solid ? 'is-solid' : ''} ${hidden && !mega ? 'is-hide' : ''} ${dark || mega ? 'is-dark' : ''} ${mega ? 'is-mega' : ''}`,
    [solid, hidden, dark, mega],
  )

  return (
    <>
      <header className={cls}>
        <div className="cghd-bar">
          <div className="cghd-in">
            <a href="#top" className="cghd-logo" aria-label={BRAND.name}>
              <img className="cghd-img" src="/images/logo.png" alt="" />
            </a>

            <nav className="cghd-nav" aria-label="Primary">
              <ul>
                {NAV.map((item) => (
                  <li
                    key={item.n}
                    onMouseEnter={item.mega ? openMega : undefined}
                    onMouseLeave={item.mega ? closeMega : undefined}
                  >
                    <a
                      href={item.href}
                      className={current === item.href.slice(1) ? 'is-cur' : ''}
                      onFocus={item.mega ? openMega : undefined}
                      aria-expanded={item.mega ? mega : undefined}
                      aria-controls={item.mega ? 'mega-menu' : undefined}
                    >
                      <span className="cghd-n">{item.n}</span>
                      {item.label}
                      {item.mega && <i className="cghd-car" aria-hidden="true" />}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <CgButton href="#contact" className="cghd-cta">
              Get in touch
            </CgButton>

            <button
              type="button"
              className="cghd-burger"
              onClick={() => setSheet(true)}
              aria-label="Open menu"
              aria-expanded={sheet}
              aria-controls="mobile-menu"
            >
              Menu
              <span className="cghd-bk" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
            </button>
          </div>

          <AnimatePresence>
            {mega && (
              <motion.div
                id="mega-menu"
                role="region"
                aria-label="Services menu"
                className="cghd-drawer"
                initial={{ clipPath: 'inset(0 0 100% 0)' }}
                animate={{ clipPath: 'inset(0 0 0% 0)' }}
                exit={{ clipPath: 'inset(0 0 100% 0)' }}
                transition={{ duration: 0.55, ease: EASE_INOUT }}
                onMouseEnter={openMega}
                onMouseLeave={closeMega}
              >
                <div className="cghd-dgrid">
                  <div className="cghd-list">
                    <p className="cghd-dt">
                      <i />
                      What we do
                    </p>
                    <ul>
                      {SERVICES.map((s, i) => (
                        <motion.li
                          key={s.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.5, ease: EASE_OUT, delay: 0.12 + i * 0.045 }}
                        >
                          <a
                            href="#services"
                            onClick={() => setMega(false)}
                            className={hover === i ? 'is-hv' : ''}
                            onMouseEnter={() => setHover(i)}
                            onMouseLeave={() => setHover(null)}
                          >
                            <span className="cghd-idx">{`0${i + 1}`}</span>
                            <Slab active={hover === i} />
                            <span className="cghd-tx">
                              <b>{s.name}</b>
                              <em>{s.blurb}</em>
                            </span>
                            <span className="cghd-out">
                              <b>{s.layer}</b>
                              <small>Service</small>
                            </span>
                          </a>
                        </motion.li>
                      ))}
                    </ul>
                    <a className="cghd-all" href="#services" onClick={() => setMega(false)}>
                      All services
                      <ArrowSvg size={12} />
                    </a>
                  </div>

                  <a className="cghd-feat" href="#contact" onClick={() => setMega(false)}>
                    <span className="cghd-fph">
                      <img src="/images/svc-automation.jpg" alt="" />
                    </span>
                    <span className="cghd-fl">
                      <i />
                      Building automation
                    </span>
                    <b>360°</b>
                    <span className="cghd-ft">
                      Vefixx covers IT, security, networking, ELV, automation and ongoing support.
                      Digital services come through our collaboration with ZeroShades Technology.
                    </span>
                  </a>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </header>

      <AnimatePresence>
        {sheet && (
          <motion.div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            className="cghd-sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <div
              className="cghd-wipe"
              aria-hidden="true"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(8,1fr)',
                gridTemplateRows: 'repeat(14,1fr)',
                position: 'fixed',
                inset: 0,
                pointerEvents: 'none',
              }}
            >
              {Array.from({ length: 112 }).map((_, i) => (
                <motion.i
                  key={i}
                  style={{ background: 'var(--cg-night)', display: 'block' }}
                  initial={{ scale: 1 }}
                  animate={{ scale: 0 }}
                  transition={{
                    duration: 0.42,
                    ease: EASE_OUT,
                    delay: (i % 8) * 0.02 + Math.floor(i / 8) * 0.012,
                  }}
                />
              ))}
            </div>
            <div className="cghd-sin">
              <div className="cghd-shtop">
                <a href="#top" className="cghd-logo" aria-label="Vefixx home" onClick={() => setSheet(false)}>
                  <img className="cghd-img" src="/images/logo.png" alt="" />
                </a>
                <button type="button" className="cghd-x" onClick={() => setSheet(false)}>
                  Close
                  <i />
                </button>
              </div>
              <ul className="cghd-tiles">
                {NAV.map((item, i) => (
                  <motion.li
                    key={item.n}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, ease: EASE_OUT, delay: 0.25 + i * 0.045 }}
                    style={i === 0 ? { gridColumn: 'span 2' } : undefined}
                  >
                    <a href={item.href} onClick={() => setSheet(false)}>
                      <em>{item.n}</em>
                      <b>{item.label}</b>
                    </a>
                  </motion.li>
                ))}
              </ul>
              <div className="cghd-sfoot">
                <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>
                <CgButton href={BRAND.phoneHref} onClick={() => setSheet(false)}>
                  Call {BRAND.phone}
                </CgButton>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
