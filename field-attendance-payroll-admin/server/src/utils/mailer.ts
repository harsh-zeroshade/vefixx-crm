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
 */
export async function sendMail(message: MailMessage): Promise<{ delivered: boolean }> {
  if (!config.resendApiKey) {
    return { delivered: false };
  }
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.mailFrom,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new Error(`Mail service rejected the request (${response.status}) ${detail}`.trim());
  }
  return { delivered: true };
}
