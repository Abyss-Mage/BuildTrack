import crypto from 'node:crypto';
import { env } from '../config/env.js';

const GRAPH_API = 'https://graph.facebook.com/v26.0';

export const whatsappConfigured = () =>
  Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_TEMPLATE_NAME);

/** Sends an approved template through the WhatsApp Business Cloud API and returns its message id. Throws with the API's reason on failure. */
export async function sendWhatsAppTemplate(to, parameters) {
  const response = await fetch(`${GRAPH_API}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: {
        name: env.WHATSAPP_TEMPLATE_NAME,
        language: { code: env.WHATSAPP_TEMPLATE_LANG },
        components: [{ type: 'body', parameters: parameters.map((text) => ({ type: 'text', text: String(text) })) }],
      },
    }),
    signal: AbortSignal.timeout(15000),
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error?.message || `WhatsApp API returned ${response.status}`);
  }
  return body.messages?.[0]?.id || null;
}

/** True when Meta signed this raw webhook body with our app secret. */
export function validWebhookSignature(rawBody, header) {
  if (!env.WHATSAPP_APP_SECRET || !Buffer.isBuffer(rawBody)) return false;
  const expected = Buffer.from(`sha256=${crypto.createHmac('sha256', env.WHATSAPP_APP_SECRET).update(rawBody).digest('hex')}`);
  const received = Buffer.from(String(header || ''));
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

/** Digits only, without leading zeros; a bare 10-digit number gets India's 91 prefix. */
export function cleanPhoneNumber(phone) {
  if (!phone) return null;
  const digits = String(phone).replace(/\D/g, '').replace(/^0+/, '');
  return digits.length === 10 ? `91${digits}` : digits;
}
