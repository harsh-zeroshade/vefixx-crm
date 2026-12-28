import { config } from '../config.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Sends a mail through Resend when RESEND_API_KEY is set.
 * Without a key, the mail is not sent and the caller logs the code locally.
 * EMAIL_FROM must be set when a key is present; otherwise this throws.
 */
export async function sendMail(message: MailMessage): Promise<{ delivered: boolean }> {
  if (!config.resendApiKey) {
    return { delivered: false };
  }
  const from = config.mailFrom;
  if (!from) {
    throw new Error('EMAIL_FROM environment variable is required to send email. Set it to "VeFixx <noreply@your-verified-domain.com>".');
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });
  if (!response.ok) {
    let body: { name?: string; message?: string } = {};
    try {
      body = await response.json();
    } catch {
      body = { message: await response.text().catch(() => '') };
    }
    console.error('[mailer] Resend rejected request:', body?.name, body?.message);
    const err = new Error(body?.message || `Mail service rejected the request (${response.status})`);
    if (body?.name) err.name = body.name;
    throw err;
  }
  return { delivered: true };
}
