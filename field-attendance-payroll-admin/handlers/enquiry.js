// POST /api/enquiry — vefixx.com project enquiry form.
// Validates and sanitises input, rate limits by IP, and routes the mail
// by service category: Vefixx, ZeroShades Technology, or both.
import { z } from 'zod';
import { applyCors, sendError, methodNotAllowed, zodDetails } from '../lib/api/http.js';

const VEFIXX_TO = 'info@vefixx.com';
const ZEROSHADES_TO = 'hello@zeroshades.tech';

const ROUTES = {
  cctv: { label: 'CCTV & Surveillance', to: [VEFIXX_TO] },
  networking: { label: 'Networking & Connectivity', to: [VEFIXX_TO] },
  automation: { label: 'Building Automation', to: [VEFIXX_TO] },
  infrastructure: { label: 'IT Infrastructure', to: [VEFIXX_TO] },
  support: { label: 'IT Support & AMC', to: [VEFIXX_TO] },
  website: { label: 'Website Development', to: [ZEROSHADES_TO] },
  software: { label: 'Software Development', to: [ZEROSHADES_TO] },
  saas: { label: 'SaaS Development', to: [ZEROSHADES_TO] },
  mobile: { label: 'Mobile Applications', to: [ZEROSHADES_TO] },
  integrated: { label: 'Integrated Technology Solutions', to: [VEFIXX_TO, ZEROSHADES_TO] },
  other: { label: 'Other Requirements', to: [VEFIXX_TO] },
};

const CATEGORY_IDS = Object.keys(ROUTES);

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(100),
  email: z.string().trim().email('Enter a valid email address.').max(160),
  phone: z
    .string()
    .trim()
    .max(20)
    .regex(/^$|^[+]?[\d\s()-]{7,20}$/, 'Enter a valid phone number.')
    .optional()
    .default(''),
  company: z.string().trim().max(120).optional().default(''),
  category: z.enum(CATEGORY_IDS),
  message: z.string().trim().min(10, 'Message must be at least 10 characters.').max(4000),
});

// Local in-memory rate limiter: 5 enquiries per IP per 10 minutes.
const hits = new Map();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_HITS = 5;

function rateLimited(ip) {
  const now = Date.now();
  if (hits.size > 2000) {
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }
  const entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return null;
  }
  if (entry.count >= MAX_HITS) return Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
  entry.count += 1;
  return null;
}

function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || '';
  const ip = String(forwarded).split(',')[0].trim();
  return ip || 'unknown';
}

function clean(value) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendMail({ to, replyTo, subject, text, html }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) return { delivered: false };
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, reply_to: replyTo, subject, text, html }),
  });
  if (!response.ok) {
    let body = {};
    try {
      body = await response.json();
    } catch {
      body = { message: await response.text().catch(() => '') };
    }
    console.error('[enquiry] Resend rejected request:', body?.name, body?.message);
    throw new Error(body?.message || `Mail service rejected the request (${response.status})`);
  }
  return { delivered: true };
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (req.method !== 'POST') return methodNotAllowed(res);

  const body = req.body && typeof req.body === 'object' ? req.body : {};

  // Honeypot: bots fill the hidden "website" field. Pretend success.
  if (typeof body.website === 'string' && body.website.trim()) {
    return res.status(200).json({ ok: true, message: 'Thank you. Your enquiry was received.' });
  }

  const retryAfter = rateLimited(clientIp(req));
  if (retryAfter) {
    res.setHeader('Retry-After', String(retryAfter));
    return sendError(res, 429, 'RATE_LIMITED', {
      message: 'Too many enquiries from this connection. Please wait a few minutes or email info@vefixx.com.',
      retry_after_seconds: retryAfter,
    });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return sendError(res, 400, 'VALIDATION_ERROR', {
      message: 'Check the form fields and try again.',
      details: zodDetails(parsed.error),
    });
  }

  const data = {
    name: clean(parsed.data.name),
    email: clean(parsed.data.email).toLowerCase(),
    phone: clean(parsed.data.phone || ''),
    company: clean(parsed.data.company || ''),
    category: parsed.data.category,
    message: clean(parsed.data.message),
  };
  const route = ROUTES[data.category];
  const routeLabel = route.to.length === 2 ? 'Vefixx and ZeroShades Technology' : route.to[0] === VEFIXX_TO ? 'Vefixx' : 'ZeroShades Technology';

  const subject = `[Project Enquiry] ${route.label} — ${data.name}`;
  const lines = [
    'New project enquiry from vefixx.com',
    '',
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    `Phone: ${data.phone || 'Not provided'}`,
    `Company: ${data.company || 'Not provided'}`,
    `Service category: ${route.label}`,
    `Routed to: ${routeLabel}`,
    '',
    'Message:',
    data.message,
  ];
  const text = lines.join('\n');
  const html = `<h2>New project enquiry from vefixx.com</h2>
<p><strong>Name:</strong> ${escapeHtml(data.name)}<br/>
<strong>Email:</strong> ${escapeHtml(data.email)}<br/>
<strong>Phone:</strong> ${escapeHtml(data.phone || 'Not provided')}<br/>
<strong>Company:</strong> ${escapeHtml(data.company || 'Not provided')}<br/>
<strong>Service category:</strong> ${escapeHtml(route.label)}<br/>
<strong>Routed to:</strong> ${escapeHtml(routeLabel)}</p>
<p><strong>Message:</strong></p>
<p style="white-space:pre-wrap">${escapeHtml(data.message)}</p>`;

  try {
    const result = await sendMail({
      to: route.to,
      replyTo: data.email,
      subject,
      text,
      html,
    });

    if (!result.delivered) {
      // Local development has no mail key: print the enquiry so it can be checked.
      if (process.env.NODE_ENV !== 'production') {
        console.log('[enquiry][local preview]', JSON.stringify({ ...data, routed_to: routeLabel }));
        return res.status(200).json({
          ok: true,
          preview: true,
          routed_to: routeLabel,
          message: `Thank you. Your enquiry was captured for ${routeLabel}.`,
        });
      }
      return sendError(res, 503, 'EMAIL_NOT_CONFIGURED', {
        message: 'The enquiry form is not available right now. Please email info@vefixx.com directly.',
      });
    }

    return res.status(200).json({
      ok: true,
      routed_to: routeLabel,
      message: `Thank you. Your enquiry was sent to ${routeLabel}.`,
    });
  } catch (err) {
    console.error('[enquiry] send failed:', err instanceof Error ? err.message : err);
    return sendError(res, 502, 'SEND_FAILED', {
      message: 'We could not send your enquiry right now. Please email info@vefixx.com directly.',
    });
  }
}
