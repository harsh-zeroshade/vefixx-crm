import React, { useRef } from 'react'
import { motion } from 'framer-motion'
import { EASE_HEAD, EASE_OUT, viewportSoft } from '../lib/motion'

/* ------------------------------------------------------------------ icons */
export function ArrowSvg({ size = 13 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17L17 7" />
      <path d="M8 7h9v9" />
    </svg>
  )
}

export function LogoMark({ className = '' }: { className?: string }) {
  return (
    <span className={`cghd-mark ${className}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}

/* ------------------------------------------------------------------ eyebrow */
export function Eyebrow({
  children,
  dark = false,
  className = '',
}: {
  children: React.ReactNode
  dark?: boolean
  className?: string
}) {
  return (
    <motion.p
      className={`cg-eb ${dark ? 'is-dark' : ''} ${className}`}
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewportSoft}
      transition={{ duration: 0.9, ease: EASE_OUT }}
    >
      <i />
      {children}
    </motion.p>
  )
}

/* ------------------------------------------------------------------ heading
   Words marked with *asterisks* render in the accent colour.
   Each word slides up from behind its own mask, staggered.            */
export function Heading({
  lines,
  as: Tag = 'h2',
  className = '',
  delay = 0,
  dark = false,
}: {
  lines: string[]
  as?: 'h1' | 'h2' | 'h3'
  className?: string
  delay?: number
  dark?: boolean
}) {
  let counter = 0
  const plain = lines.map((l) => l.replace(/\*/g, '')).join(' ')
  return (
    <Tag className={`cg-hd ${dark ? 'is-dark' : ''} ${className}`} aria-label={plain}>
      {lines.map((line, li) => {
        // segments between * markers are accent-coloured
        const segments = line.split('*')
        const words: { w: string; acc: boolean }[] = []
        segments.forEach((seg, si) => {
          const acc = si % 2 === 1
          seg.split(' ').forEach((w) => {
            if (w) words.push({ w, acc })
          })
        })
        return (
          <span className="cg-hd-l" key={li} aria-hidden="true">
            {words.map((word, wi) => {
              const i = counter++
              return (
                <motion.span
                  className={`cg-hd-w ${word.acc ? 'is-accw' : ''}`}
                  key={wi}
                  initial="hidden"
                  whileInView="show"
                  viewport={{ once: true, amount: 0.15 }}
                >
                  <motion.span
                    className={`cg-hd-i ${word.acc ? 'cg-acc' : ''}`}
                    custom={i}
                    variants={{
                      hidden: { y: '112%' },
                      show: (k: number) => ({
                        y: '0%',
                        transition: { duration: 1, ease: EASE_HEAD, delay: delay + k * 0.055 },
                      }),
                    }}
                  >
                    {word.w}
                    {wi < words.length - 1 ? ' ' : ''}
                  </motion.span>
                </motion.span>
              )
            })}
          </span>
        )
      })}
    </Tag>
  )
}

/* ------------------------------------------------------------------ button */
type BtnProps = {
  children: React.ReactNode
  variant?: 'solid' | 'ghost' | 'quiet'
  href?: string
  onClick?: () => void
  className?: string
  arrow?: boolean
  type?: 'button' | 'submit'
  ariaLabel?: string
}

export function CgButton({
  children,
  variant = 'solid',
  href,
  onClick,
  className = '',
  arrow = true,
  type = 'button',
  ariaLabel,
}: BtnProps) {
  const ref = useRef<HTMLElement | null>(null)

  const onMove = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - (r.left + r.width / 2)) * 0.22
    const y = (e.clientY - (r.top + r.height / 2)) * 0.3
    el.style.setProperty('--mx', `${x.toFixed(1)}px`)
    el.style.setProperty('--my', `${y.toFixed(1)}px`)
  }
  const onLeave = () => {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--mx', '0px')
    el.style.setProperty('--my', '0px')
  }

  const inner = (
    <span className="cg-cap">
      <span className="cg-lbl">
        <span className="cg-l1">{children}</span>
        <span className="cg-l2" aria-hidden="true">
          {children}
        </span>
      </span>
      {arrow && (
        <span className="cg-arr" aria-hidden="true">
          <ArrowSvg />
        </span>
      )}
    </span>
  )

  const cls = `cg-btn cg-${variant} ${className}`
  if (href) {
    return (
      <a
        ref={ref as React.RefObject<HTMLAnchorElement>}
        href={href}
        className={cls}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        onClick={onClick}
        aria-label={ariaLabel}
      >
        {inner}
      </a>
    )
  }
  return (
    <button
      ref={ref as React.RefObject<HTMLButtonElement>}
      type={type}
      className={cls}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {inner}
    </button>
  )
}

/* ------------------------------------------------------------------ odometer
   Digit columns roll through 0–9 when they enter the viewport.        */
export function Odometer({ value, className = '' }: { value: string; className?: string }) {
  return (
    <span className={`inline-flex items-end ${className}`} aria-label={value}>
      {value.split('').map((ch, i) => {
        const d = Number(ch)
        if (Number.isNaN(d)) {
          return (
            <span
              key={i}
              aria-hidden="true"
              className="inline-block"
              style={{ height: '1em', lineHeight: 1, whiteSpace: 'pre' }}
            >
              {ch}
            </span>
          )
        }
        return (
          <motion.span
            key={i}
            aria-hidden="true"
            className="relative inline-block overflow-hidden"
            style={{ height: '1em', lineHeight: 1 }}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true, amount: 0.1 }}
          >
            <motion.span
              className="flex flex-col"
              custom={i}
              variants={{
                hidden: { y: '0em' },
                show: (k: number) => ({
                  y: `-${d}em`,
                  transition: { duration: 1.4, ease: EASE_OUT, delay: 0.1 + k * 0.07 },
                }),
              }}
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <span key={n} className="block" style={{ height: '1em', lineHeight: 1 }}>
                  {n}
                </span>
              ))}
            </motion.span>
          </motion.span>
        )
      })}
    </span>
  )
}

/* ------------------------------------------------------------------ misc */
export function Reveal({
  children,
  delay = 0,
  y = 22,
  className = '',
}: {
  children: React.ReactNode
  delay?: number
  y?: number
  className?: string
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={viewportSoft}
      transition={{ duration: 0.9, ease: EASE_OUT, delay }}
    >
      {children}
    </motion.div>
  )
}

export function pad(n: number) {
  return String(n).padStart(2, '0')
}
