import type { IncomingMessage, ServerResponse } from 'node:http';
import { verifyRobloxUsernameAndGroup } from '../../lib/robloxCheck.ts';

interface VercelLikeRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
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
    if (totalBytes > 16 * 1024) {
      throw new Error('PAYLOAD_TOO_LARGE');
    }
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
  if (req.method !== 'GET' && req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan.' });
    return;
  }

  let username: unknown;
  if (req.method === 'GET') {
    const qVal = req.query?.username;
    if (typeof qVal === 'string') {
      username = qVal;
    } else if (Array.isArray(qVal)) {
      username = qVal[0];
    } else if (req.url) {
      const parsed = new URL(req.url, 'http://localhost');
      username = parsed.searchParams.get('username') ?? undefined;
    }
  } else {
    try {
      const body = await readJsonBody(req);
      username = body.username;
    } catch {
      sendJson(res, 413, { ok: false, error: 'Payload permintaan terlalu besar.' });
      return;
    }
  }

  const result = await verifyRobloxUsernameAndGroup(username);
  sendJson(res, result.status, result.body);
}
