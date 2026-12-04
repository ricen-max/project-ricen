import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyAndRecordMidtransWebhook } from '../../lib/midtrans.ts';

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
    if (totalBytes > 64 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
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
    sendJson(res, 405, { status: 'error', message: 'Method tidak diizinkan.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 413, { status: 'error', message: 'Payload webhook terlalu besar.' });
    return;
  }

  const verified = verifyAndRecordMidtransWebhook(body);
  if (!verified.valid || !verified.event) {
    sendJson(res, 403, { status: 'error', message: 'Signature notifikasi Midtrans tidak valid.' });
    return;
  }

  sendJson(res, 200, {
    status: 'ok',
    order_id: verified.event.orderId,
    transaction_status: verified.event.transactionStatus,
  });
}
