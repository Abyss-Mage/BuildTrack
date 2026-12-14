import express, { Router } from 'express';
import { WageSheetsService } from './wageSheets.service.js';
import { env } from '../../config/env.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validWebhookSignature } from '../../utils/whatsapp.js';

/** Called by Meta, not by users: no login, every update is checked against the app secret instead. */
const router = Router();

// Meta calls this once when the webhook address is saved
router.get('/', (req, res) => {
  const ok = env.WHATSAPP_VERIFY_TOKEN && req.query['hub.mode'] === 'subscribe' && req.query['hub.verify_token'] === env.WHATSAPP_VERIFY_TOKEN;
  if (!ok) return res.sendStatus(403);
  return res.type('text/plain').send(String(req.query['hub.challenge'] ?? ''));
});

// The signature covers the exact bytes sent, so this needs the raw body
router.post('/', express.raw({ type: 'application/json', limit: '3mb' }), asyncHandler(async (req, res) => {
  if (!validWebhookSignature(req.body, req.get('x-hub-signature-256'))) return res.sendStatus(401);
  await WageSheetsService.applyWhatsAppStatuses(JSON.parse(req.body.toString('utf8')));
  return res.sendStatus(200);
}));

export default router;
