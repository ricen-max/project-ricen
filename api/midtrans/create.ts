import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyFirebaseBearerToken } from '../../lib/firebaseAuthVerify.ts';
import { createMidtransTransaction } from '../../lib/midtrans.ts';
import type { PaymentChannel } from '../../src/types/ricen.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
}

const VALID_CHANNELS: PaymentChannel[] = [
  'QRIS',
  'BCA Virtual Account',
  'BRI Virtual Account',
  'Mandiri Virtual Account',
  'Saldo Dompet',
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
    if (totalBytes > 32 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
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

  const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
  const channel = body.channel as PaymentChannel;
  const amount = Number(body.amount);
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : 'Pelanggan';
  const customerEmail = authCheck.user.email || (typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '');
  const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : undefined;
  const itemName = typeof body.itemName === 'string' ? body.itemName.trim() : 'Top-Up Robux';

  if (!orderId || !/^[a-zA-Z0-9_-]{3,64}$/.test(orderId)) {
    sendJson(res, 400, { ok: false, error: 'ID Order tidak valid.' });
    return;
  }
  if (!VALID_CHANNELS.includes(channel)) {
    sendJson(res, 400, { ok: false, error: 'Kanal pembayaran tidak dikenali.' });
    return;
  }
  if (!Number.isFinite(amount) || amount < 0 || amount > 500000000) {
    sendJson(res, 400, { ok: false, error: 'Nominal pembayaran tidak valid.' });
    return;
  }

  const result = await createMidtransTransaction({
    orderId,
    amount,
    channel,
    customerName,
    customerEmail,
    customerPhone,
    itemName,
  });

  sendJson(res, result.ok ? 200 : 502, result);
}
