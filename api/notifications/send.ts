import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyFirebaseBearerToken } from '../../lib/firebaseAuthVerify.ts';
import { dispatchOrderNotifications, type OrderNotificationPayload } from '../../lib/notifications.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
}

const ALLOWED_EVENTS: OrderNotificationPayload['event'][] = [
  'order_created',
  'order_paid',
  'order_completed',
  'reseller_approved',
];

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: VercelLikeRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    totalBytes += buf.byteLength;
    if (totalBytes > 16 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
    return;
  }

  const authCheck = await verifyFirebaseBearerToken(req.headers.authorization);
  if (!authCheck.ok) {
    sendJson(res, authCheck.status, { ok: false, error: authCheck.error });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 413, { ok: false, error: 'Payload permintaan terlalu besar.' });
    return;
  }

  const event = body.event as OrderNotificationPayload['event'];
  if (!ALLOWED_EVENTS.includes(event)) {
    sendJson(res, 400, { ok: false, error: 'Jenis notifikasi tidak valid.' });
    return;
  }

  const result = await dispatchOrderNotifications({
    event,
    recipientEmail: typeof body.recipientEmail === 'string' ? body.recipientEmail : authCheck.user.email,
    recipientWhatsapp: typeof body.recipientWhatsapp === 'string' ? body.recipientWhatsapp : undefined,
    recipientName: typeof body.recipientName === 'string' ? body.recipientName.slice(0, 100) : 'Pelanggan',
    orderId: typeof body.orderId === 'string' ? body.orderId.slice(0, 64) : undefined,
    packageName: typeof body.packageName === 'string' ? body.packageName.slice(0, 80) : undefined,
    robloxUsername: typeof body.robloxUsername === 'string' ? body.robloxUsername.slice(0, 40) : undefined,
    totalPaidLabel: typeof body.totalPaidLabel === 'string' ? body.totalPaidLabel.slice(0, 40) : undefined,
  });

  sendJson(res, 200, result);
}
