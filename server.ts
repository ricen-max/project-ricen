import 'dotenv/config';
import express, { type Request } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyFirebaseBearerToken } from './lib/firebaseAuthVerify.ts';
import { dispatchOrderNotifications, type OrderNotificationPayload } from './lib/notifications.ts';
import { verifyRobloxUsernameAndGroup } from './lib/robloxCheck.ts';
import { verifyRobloxGamepassLive } from './lib/robloxGamepass.ts';
import {
  checkMidtransTransactionStatus,
  createMidtransTransaction,
  verifyAndRecordMidtransWebhook,
} from './lib/midtrans.ts';
import { createTripayTransaction, verifyTripayWebhookSignature } from './lib/tripay.ts';
import type { TripayChannel } from './src/types/ricen.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RequestWithRawBody extends Request {
  rawBody?: Buffer;
}

const VALID_TRIPAY_CHANNELS: TripayChannel[] = [
  'QRIS',
  'BCA Virtual Account',
  'BRI Virtual Account',
  'Mandiri Virtual Account',
  'Saldo Dompet',
];

const ALLOWED_NOTIFY_EVENTS: OrderNotificationPayload['event'][] = [
  'order_created',
  'order_paid',
  'order_completed',
  'reseller_approved',
];

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as RequestWithRawBody).rawBody = buf;
      },
    })
  );

  app.all('/api/roblox/check', async (req, res) => {
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method tidak diizinkan.' });
      return;
    }

    const username =
      req.method === 'GET'
        ? typeof req.query.username === 'string'
          ? req.query.username
          : undefined
        : (req.body as { username?: unknown } | undefined)?.username;

    const result = await verifyRobloxUsernameAndGroup(username);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  app.post('/api/roblox/gamepass', async (req, res) => {
    const body = (req.body ?? {}) as { gamepassUrl?: unknown; netRobux?: unknown };
    const result = await verifyRobloxGamepassLive(body.gamepassUrl, body.netRobux);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.body);
  });

  app.post('/api/midtrans/create', async (req, res) => {
    const authCheck = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const channel = body.channel as TripayChannel;
    const amount = Number(body.amount);
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : 'Pelanggan';
    const customerEmail =
      authCheck.user.email || (typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '');
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : undefined;
    const itemName = typeof body.itemName === 'string' ? body.itemName.trim() : 'Top-Up Robux';

    if (!orderId || !/^[a-zA-Z0-9_-]{3,64}$/.test(orderId)) {
      res.status(400).json({ ok: false, error: 'ID Order tidak valid.' });
      return;
    }
    if (!VALID_TRIPAY_CHANNELS.includes(channel)) {
      res.status(400).json({ ok: false, error: 'Kanal pembayaran tidak dikenali.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 0 || amount > 500000000) {
      res.status(400).json({ ok: false, error: 'Nominal pembayaran tidak valid.' });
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
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 502).json(result);
  });

  app.post('/api/midtrans/status', async (req, res) => {
    const authCheck = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    if (!orderId || !/^[a-zA-Z0-9_-]{3,64}$/.test(orderId)) {
      res.status(400).json({ ok: false, error: 'ID Order tidak valid.' });
      return;
    }

    const result = await checkMidtransTransactionStatus(orderId);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 502).json(result);
  });

  app.post('/api/midtrans/webhook', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const verified = verifyAndRecordMidtransWebhook(body);
    if (!verified.valid || !verified.event) {
      res.status(403).json({ status: 'error', message: 'Signature notifikasi Midtrans tidak valid.' });
      return;
    }

    res.status(200).json({
      status: 'ok',
      order_id: verified.event.orderId,
      transaction_status: verified.event.transactionStatus,
    });
  });

  app.post('/api/tripay/create', async (req, res) => {
    const authCheck = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const channel = body.channel as TripayChannel;
    const amount = Number(body.amount);
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : 'Pelanggan';
    const customerEmail =
      authCheck.user.email || (typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '');
    const customerPhone = typeof body.customerPhone === 'string' ? body.customerPhone.trim() : undefined;
    const itemName = typeof body.itemName === 'string' ? body.itemName.trim() : 'Top-Up Robux';

    if (!orderId || !/^[a-zA-Z0-9_-]{3,64}$/.test(orderId)) {
      res.status(400).json({ ok: false, error: 'ID Order tidak valid.' });
      return;
    }
    if (!VALID_TRIPAY_CHANNELS.includes(channel)) {
      res.status(400).json({ ok: false, error: 'Kanal pembayaran tidak dikenali.' });
      return;
    }
    if (!Number.isFinite(amount) || amount < 0 || amount > 500000000) {
      res.status(400).json({ ok: false, error: 'Nominal pembayaran tidak valid.' });
      return;
    }

    const result = await createTripayTransaction({
      orderId,
      amount,
      channel,
      customerName,
      customerEmail,
      customerPhone,
      itemName,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.ok ? 200 : 502).json(result);
  });

  app.post('/api/tripay/webhook', (req, res) => {
    const rawReq = req as RequestWithRawBody;
    const rawBuf = rawReq.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}), 'utf8');
    const signature = req.headers['x-callback-signature'];

    if (!verifyTripayWebhookSignature(rawBuf, signature)) {
      res.status(403).json({ success: false, message: 'Signature webhook Tripay tidak valid.' });
      return;
    }

    const callbackEvent = req.headers['x-callback-event'];
    if (callbackEvent && callbackEvent !== 'payment_status') {
      res.status(400).json({ success: false, message: 'Event callback tidak didukung.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const merchantRef = typeof body.merchant_ref === 'string' ? body.merchant_ref : '';
    const status = typeof body.status === 'string' ? body.status.toUpperCase() : '';
    if (!merchantRef || !status) {
      res.status(400).json({ success: false, message: 'Data merchant_ref dan status wajib ada.' });
      return;
    }

    res.status(200).json({ success: true, merchant_ref: merchantRef, status });
  });

  app.post('/api/notifications/send', async (req, res) => {
    const authCheck = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authCheck.ok) {
      res.status(authCheck.status).json({ ok: false, error: authCheck.error });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const event = body.event as OrderNotificationPayload['event'];
    if (!ALLOWED_NOTIFY_EVENTS.includes(event)) {
      res.status(400).json({ ok: false, error: 'Jenis notifikasi tidak valid.' });
      return;
    }

    const result = await dispatchOrderNotifications({
      event,
      recipientEmail:
        typeof body.recipientEmail === 'string' ? body.recipientEmail : authCheck.user.email,
      recipientWhatsapp:
        typeof body.recipientWhatsapp === 'string' ? body.recipientWhatsapp : undefined,
      recipientName:
        typeof body.recipientName === 'string' ? body.recipientName.slice(0, 100) : 'Pelanggan',
      orderId: typeof body.orderId === 'string' ? body.orderId.slice(0, 64) : undefined,
      packageName: typeof body.packageName === 'string' ? body.packageName.slice(0, 80) : undefined,
      robloxUsername:
        typeof body.robloxUsername === 'string' ? body.robloxUsername.slice(0, 40) : undefined,
      totalPaidLabel:
        typeof body.totalPaidLabel === 'string' ? body.totalPaidLabel.slice(0, 40) : undefined,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(result);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Ricen Pedia server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
