import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyTripayWebhookSignature } from '../../lib/tripay.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
  rawBody?: Buffer;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function readRawBody(req: VercelLikeRequest): Promise<Buffer> {
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody;
  if (typeof req.body === 'string') return Buffer.from(req.body, 'utf8');

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    totalBytes += buf.byteLength;
    if (totalBytes > 64 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(buf);
  }
  if (chunks.length > 0) return Buffer.concat(chunks);
  if (req.body && typeof req.body === 'object') {
    return Buffer.from(JSON.stringify(req.body), 'utf8');
  }
  return Buffer.alloc(0);
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { success: false, message: 'Method tidak diizinkan.' });
    return;
  }

  let rawBuf: Buffer;
  try {
    rawBuf = await readRawBody(req);
  } catch {
    sendJson(res, 413, { success: false, message: 'Payload webhook terlalu besar.' });
    return;
  }

  const signature = req.headers['x-callback-signature'];
  if (!verifyTripayWebhookSignature(rawBuf, signature)) {
    sendJson(res, 403, { success: false, message: 'Signature webhook Tripay tidak valid.' });
    return;
  }

  let payload: Record<string, unknown> = {};
  try {
    payload = JSON.parse(rawBuf.toString('utf8')) as Record<string, unknown>;
  } catch {
    sendJson(res, 400, { success: false, message: 'JSON webhook tidak valid.' });
    return;
  }

  const callbackEvent = req.headers['x-callback-event'];
  if (callbackEvent && callbackEvent !== 'payment_status') {
    sendJson(res, 400, { success: false, message: 'Event callback tidak didukung.' });
    return;
  }

  const merchantRef = typeof payload.merchant_ref === 'string' ? payload.merchant_ref : '';
  const status = typeof payload.status === 'string' ? payload.status.toUpperCase() : '';
  if (!merchantRef || !status) {
    sendJson(res, 400, { success: false, message: 'Data merchant_ref dan status wajib ada.' });
    return;
  }

  sendJson(res, 200, {
    success: true,
    merchant_ref: merchantRef,
    status,
  });
}
