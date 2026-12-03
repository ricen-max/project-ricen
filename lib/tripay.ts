import crypto from 'node:crypto';
import type { TripayChannel } from '../src/types/ricen.ts';

const CHANNEL_TO_TRIPAY_METHOD: Record<Exclude<TripayChannel, 'Saldo Dompet'>, string> = {
  QRIS: 'QRIS',
  'BCA Virtual Account': 'BCAVA',
  'BRI Virtual Account': 'BRIVA',
  'Mandiri Virtual Account': 'MANDIRIVA',
};

export interface TripayCreateRequestPayload {
  orderId: string;
  amount: number;
  channel: TripayChannel;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  itemName: string;
}

export interface TripayCreateResponse {
  ok: boolean;
  mode: 'live' | 'preview';
  reference: string;
  payCode: string;
  qrUrl?: string;
  checkoutUrl?: string;
  expiredTime?: number;
  error?: string;
}

function getTripayConfig() {
  const apiKey = process.env.TRIPAY_API_KEY?.trim() ?? '';
  const privateKey = process.env.TRIPAY_PRIVATE_KEY?.trim() ?? '';
  const merchantCode = process.env.TRIPAY_MERCHANT_CODE?.trim() ?? '';
  const mode = (process.env.TRIPAY_MODE ?? 'sandbox').trim().toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';
  const baseUrl =
    mode === 'production' ? 'https://tripay.co.id/api' : 'https://tripay.co.id/api-sandbox';

  return {
    configured: Boolean(apiKey && privateKey && merchantCode),
    apiKey,
    privateKey,
    merchantCode,
    baseUrl,
  };
}

export async function createTripayTransaction(
  payload: TripayCreateRequestPayload
): Promise<TripayCreateResponse> {
  if (payload.channel === 'Saldo Dompet') {
    return {
      ok: true,
      mode: 'preview',
      reference: `WALLET-${payload.orderId}`,
      payCode: 'Potong Saldo Dompet',
    };
  }

  const orderNum = payload.orderId.replace(/[^0-9]/g, '').slice(-6) || String(Date.now()).slice(-6);
  const previewPayCode =
    payload.channel === 'QRIS'
      ? `QRIS-TRIPAY-${orderNum}`
      : payload.channel === 'BRI Virtual Account'
        ? `8881029384${orderNum}`
        : payload.channel === 'Mandiri Virtual Account'
          ? `8902229384${orderNum}`
          : `8801029384${orderNum}`;

  const cfg = getTripayConfig();
  if (!cfg.configured) {
    return {
      ok: true,
      mode: 'preview',
      reference: `DEV-T291${orderNum}`,
      payCode: previewPayCode,
    };
  }

  const amount = Math.max(1000, Math.round(payload.amount));
  const method = CHANNEL_TO_TRIPAY_METHOD[payload.channel];
  const signature = crypto
    .createHmac('sha256', cfg.privateKey)
    .update(`${cfg.merchantCode}${payload.orderId}${amount}`)
    .digest('hex');

  const body = {
    method,
    merchant_ref: payload.orderId,
    amount,
    customer_name: payload.customerName.slice(0, 80) || 'Pelanggan Ricen Pedia',
    customer_email: payload.customerEmail.slice(0, 120),
    customer_phone: payload.customerPhone?.replace(/[^0-9+]/g, '').slice(0, 20) || '081200000000',
    order_items: [
      {
        sku: payload.orderId,
        name: payload.itemName.slice(0, 100),
        price: amount,
        quantity: 1,
      },
    ],
    expired_time: Math.floor(Date.now() / 1000) + 3 * 3600,
    signature,
  };

  try {
    const res = await fetch(`${cfg.baseUrl}/transaction/create`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });

    const json = (await res.json()) as {
      success?: boolean;
      message?: string;
      data?: {
        reference?: string;
        pay_code?: string;
        qr_url?: string;
        checkout_url?: string;
        expired_time?: number;
      };
    };

    if (!res.ok || !json.success || !json.data?.reference) {
      return {
        ok: false,
        mode: 'live',
        reference: '',
        payCode: '',
        error: json.message ?? `Gagal membuat transaksi Tripay (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      mode: 'live',
      reference: json.data.reference,
      payCode: json.data.pay_code || json.data.reference,
      qrUrl: json.data.qr_url,
      checkoutUrl: json.data.checkout_url,
      expiredTime: json.data.expired_time,
    };
  } catch {
    return {
      ok: false,
      mode: 'live',
      reference: '',
      payCode: '',
      error: 'Koneksi ke gateway Tripay gagal atau timeout. Silakan coba lagi.',
    };
  }
}

export function verifyTripayWebhookSignature(
  rawBody: Buffer | string,
  signatureHeader: string | string[] | undefined
): boolean {
  const cfg = getTripayConfig();
  if (!cfg.privateKey) return false;

  const sig = (Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader)?.trim() ?? '';
  if (!sig || !/^[a-fA-F0-9]{64}$/.test(sig)) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', cfg.privateKey)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(sig.toLowerCase(), 'hex');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}
