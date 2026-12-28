import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { CgButton, Eyebrow, Heading } from './ui'
import { BRAND, COLLAB, CONTACT, ENQUIRY_CATEGORIES } from '../data/content'
import { EASE_OUT, viewportSoft } from '../lib/motion'

type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'ok'; message: string; preview?: boolean }
  | { kind: 'error'; message: string }

const ROUTE_LABEL: Record<string, string> = {
  vefixx: 'Vefixx',
  zeros: 'ZeroShades Technology',
  both: 'Vefixx and ZeroShades Technology',
}

export default function Contact() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [category, setCategory] = useState('')

  const route = ENQUIRY_CATEGORIES.find((c) => c.id === category)?.route

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const payload = {
      name: String(data.get('name') || '').trim(),
      email: String(data.get('email') || '').trim(),
      phone: String(data.get('phone') || '').trim(),
      company: String(data.get('company') || '').trim(),
      category: String(data.get('category') || ''),
      message: String(data.get('message') || '').trim(),
      website: String(data.get('website') || ''),
    }

    if (!payload.name || !payload.email || !payload.category || payload.message.length < 10) {
      setStatus({
        kind: 'error',
        message: 'Fill your name, email, service category and a short message (at least 10 characters).',
      })
      return
    }

    setStatus({ kind: 'sending' })
    try {
      const res = await fetch('/api/enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setStatus({
          kind: 'error',
          message: body.message || `Could not send the enquiry. Email ${BRAND.email} directly.`,
        })
        return
      }
      form.reset()
      setCategory('')
      setStatus({
        kind: 'ok',
        message:
          body.message ||
          `Thank you. Your enquiry was sent to ${ROUTE_LABEL[payload.category ? ENQUIRY_CATEGORIES.find((c) => c.id === payload.category)?.route || 'vefixx' : 'vefixx']}.`,
        preview: body.preview === true,
      })
    } catch {
      setStatus({
        kind: 'error',
        message: `Network error. Check your connection or email ${BRAND.email} directly.`,
      })
    }
  }

  return (
    <section
      className="cg cg-dark cgc"
      id="contact"
      data-theme="dark"
      aria-label="Project enquiry"
    >
      <div className="cgc-glow" aria-hidden="true" />
      <div className="cg-wrap">
        <div className="cgc-grid cgc-grid-form">
          <div>
            <div className="cg-eb-wrap">
              <Eyebrow dark>Project enquiry</Eyebrow>
            </div>
            <Heading dark lines={CONTACT.heading} />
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

            <p className="cgc-route-note">
              Digital service enquiries go to {COLLAB.name} ({COLLAB.email}). Integrated solution
              enquiries go to both teams.
            </p>

            <div className="cgct-actions">
              <CgButton href={BRAND.phoneHref}>Call {BRAND.phone}</CgButton>
              <CgButton href={BRAND.whatsapp} variant="ghost">
                WhatsApp
              </CgButton>
            </div>
          </div>

          <motion.form
            className="cgfm"
            onSubmit={onSubmit}
            noValidate
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={viewportSoft}
            transition={{ duration: 0.9, ease: EASE_OUT }}
          >
            <div className="cgfm-row">
              <label className="cgfm-f">
                <span>Full name *</span>
                <input name="name" type="text" required autoComplete="name" maxLength={100} />
              </label>
              <label className="cgfm-f">
                <span>Email *</span>
                <input name="email" type="email" required autoComplete="email" maxLength={160} />
              </label>
            </div>

            <div className="cgfm-row">
              <label className="cgfm-f">
                <span>Phone</span>
                <input name="phone" type="tel" autoComplete="tel" maxLength={20} />
              </label>
              <label className="cgfm-f">
                <span>Company</span>
                <input name="company" type="text" autoComplete="organization" maxLength={120} />
              </label>
            </div>

            <label className="cgfm-f">
              <span>Service category *</span>
              <select
                name="category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">Select a service</option>
                {ENQUIRY_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            {route && (
              <p className="cgfm-route" aria-live="polite">
                This enquiry goes to {ROUTE_LABEL[route]}.
              </p>
            )}

            <label className="cgfm-f">
              <span>Message *</span>
              <textarea
                name="message"
                required
                rows={5}
                maxLength={4000}
                placeholder="Share your requirement, site location and timeline."
              />
            </label>

            {/* Honeypot: hidden from people, filled by bots. */}
            <label className="cgfm-hp" aria-hidden="true">
              Website
              <input name="website" type="text" tabIndex={-1} autoComplete="off" />
            </label>

            <div className="cgfm-foot">
              <CgButton type="submit" className="cgfm-submit">
                {status.kind === 'sending' ? 'Sending…' : 'Send enquiry'}
              </CgButton>
              <p className="cgfm-privacy">
                Your details are used only to answer this enquiry. Prefer email? Write to{' '}
                <a href={`mailto:${BRAND.email}`}>{BRAND.email}</a>.
              </p>
            </div>

            {status.kind === 'ok' && (
              <p className="cgfm-msg is-ok" role="status">
                {status.message}
                {status.preview ? ' (Local preview: the enquiry was printed in the dev terminal.)' : ''}
              </p>
            )}
            {status.kind === 'error' && (
              <p className="cgfm-msg is-err" role="alert">
                {status.message}
              </p>
            )}
          </motion.form>
        </div>

        <p className="cgc-final">{CONTACT.final}</p>
      </div>
    </section>
  )
}
