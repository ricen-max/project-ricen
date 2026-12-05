import crypto from 'node:crypto';
import type { PaymentChannel } from '../src/types/ricen.ts';

export interface MidtransCreateRequestPayload {
  orderId: string;
  amount: number;
  channel: PaymentChannel;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  itemName: string;
}

export interface MidtransCreateResponse {
  ok: boolean;
  mode: 'live' | 'preview';
  reference: string;
  payCode: string;
  qrUrl?: string;
  checkoutUrl?: string;
  expiredTime?: number;
  error?: string;
}

export interface MidtransStatusResult {
  ok: boolean;
  mode: 'live' | 'preview';
  orderId: string;
  transactionStatus: string;
  fraudStatus?: string;
  paymentType?: string;
  paid: boolean;
  failed: boolean;
  statusMessage?: string;
  error?: string;
}

interface MidtransCachedEvent {
  orderId: string;
  transactionStatus: string;
  fraudStatus?: string;
  paymentType?: string;
  statusCode: string;
  grossAmount: string;
  updatedAtMs: number;
}

const verifiedWebhookCache = new Map<string, MidtransCachedEvent>();

function getMidtransConfig() {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim() ?? '';
  const clientKey = process.env.MIDTRANS_CLIENT_KEY?.trim() ?? '';
  const signatureKey = process.env.MIDTRANS_SIGNATURE_KEY?.trim() ?? '';
  const rawMode = (process.env.MIDTRANS_MODE ?? '').trim().toLowerCase();
  const isProduction =
    rawMode === 'production' && !serverKey.startsWith('SB-');

  const apiBaseUrl = isProduction
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
  const snapBaseUrl = isProduction
    ? 'https://app.midtrans.com'
    : 'https://app.sandbox.midtrans.com';

  return {
    configured: Boolean(serverKey),
    serverKey,
    clientKey,
    signatureKey,
    mode: isProduction ? ('production' as const) : ('sandbox' as const),
    apiBaseUrl,
    snapBaseUrl,
  };
}

function buildBasicAuthHeader(serverKey: string): string {
  return `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;
}

function interpretMidtransStatus(transactionStatus: string, fraudStatus?: string): {
  paid: boolean;
  failed: boolean;
} {
  const tx = transactionStatus.toLowerCase();
  const fraud = (fraudStatus ?? '').toLowerCase();
  if (tx === 'settlement') {
    return { paid: true, failed: false };
  }
  if (tx === 'capture') {
    if (fraud === 'deny') return { paid: false, failed: true };
    if (fraud === 'challenge') return { paid: false, failed: false };
    return { paid: true, failed: false };
  }
  if (tx === 'expire' || tx === 'cancel' || tx === 'deny' || tx === 'failure') {
    return { paid: false, failed: true };
  }
  return { paid: false, failed: false };
}

async function createMidtransSnapFallback(
  cfg: ReturnType<typeof getMidtransConfig>,
  payload: MidtransCreateRequestPayload,
  amount: number
): Promise<MidtransCreateResponse> {
  const enabledPayments =
    payload.channel === 'QRIS'
      ? ['other_qris', 'gopay']
      : payload.channel === 'BCA Virtual Account'
        ? ['bca_va']
        : payload.channel === 'BRI Virtual Account'
          ? ['bri_va']
          : ['echannel'];

  const snapBody = {
    transaction_details: {
      order_id: payload.orderId,
      gross_amount: amount,
    },
    enabled_payments: enabledPayments,
    item_details: [
      {
        id: payload.orderId,
        price: amount,
        quantity: 1,
        name: payload.itemName.slice(0, 50) || 'Top-Up Robux',
      },
    ],
    customer_details: {
      first_name: payload.customerName.slice(0, 60) || 'Pelanggan Ricen Pedia',
      email: payload.customerEmail.slice(0, 120) || 'pelanggan@ricenpedia.id',
      phone: payload.customerPhone?.replace(/[^0-9+]/g, '').slice(0, 20) || '081200000000',
    },
  };

  try {
    const res = await fetch(`${cfg.snapBaseUrl}/snap/v1/transactions`, {
      method: 'POST',
      headers: {
        Authorization: buildBasicAuthHeader(cfg.serverKey),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(snapBody),
      signal: AbortSignal.timeout(10000),
    });

    const json = (await res.json()) as {
      token?: string;
      redirect_url?: string;
      error_messages?: string[];
    };

    if (!res.ok || !json.redirect_url) {
      return {
        ok: false,
        mode: 'live',
        reference: '',
        payCode: '',
        error: json.error_messages?.[0] ?? `Gagal membuat transaksi Midtrans (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      mode: 'live',
      reference: json.token || payload.orderId,
      payCode: payload.orderId,
      checkoutUrl: json.redirect_url,
    };
  } catch {
    return {
      ok: false,
      mode: 'live',
      reference: '',
      payCode: '',
      error: 'Koneksi ke gateway Midtrans gagal atau timeout. Silakan coba lagi.',
    };
  }
}

export async function createMidtransTransaction(
  payload: MidtransCreateRequestPayload
): Promise<MidtransCreateResponse> {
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
      ? `QRIS-MIDTRANS-${orderNum}`
      : payload.channel === 'BRI Virtual Account'
        ? `8881029384${orderNum}`
        : payload.channel === 'Mandiri Virtual Account'
          ? `70012 / 89022${orderNum}`
          : `8801029384${orderNum}`;

  const cfg = getMidtransConfig();
  if (!cfg.configured) {
    return {
      ok: true,
      mode: 'preview',
      reference: `DEV-MID${orderNum}`,
      payCode: previewPayCode,
    };
  }

  const amount = Math.max(1000, Math.round(payload.amount));
  const commonFields = {
    transaction_details: {
      order_id: payload.orderId,
      gross_amount: amount,
    },
    item_details: [
      {
        id: payload.orderId,
        price: amount,
        quantity: 1,
        name: payload.itemName.slice(0, 50) || 'Top-Up Robux',
      },
    ],
    customer_details: {
      first_name: payload.customerName.slice(0, 60) || 'Pelanggan Ricen Pedia',
      email: payload.customerEmail.slice(0, 120) || 'pelanggan@ricenpedia.id',
      phone: payload.customerPhone?.replace(/[^0-9+]/g, '').slice(0, 20) || '081200000000',
    },
  };

  let chargeBody: Record<string, unknown>;
  if (payload.channel === 'QRIS') {
    chargeBody = {
      ...commonFields,
      payment_type: 'qris',
    };
  } else if (payload.channel === 'BCA Virtual Account') {
    chargeBody = {
      ...commonFields,
      payment_type: 'bank_transfer',
      bank_transfer: { bank: 'bca' },
    };
  } else if (payload.channel === 'BRI Virtual Account') {
    chargeBody = {
      ...commonFields,
      payment_type: 'bank_transfer',
      bank_transfer: { bank: 'bri' },
    };
  } else {
    chargeBody = {
      ...commonFields,
      payment_type: 'echannel',
      echannel: {
        bill_info1: 'TopUp Robux:',
        bill_info2: (payload.itemName || 'Ricen Pedia').slice(0, 30),
      },
    };
  }

  try {
    const res = await fetch(`${cfg.apiBaseUrl}/v2/charge`, {
      method: 'POST',
      headers: {
        Authorization: buildBasicAuthHeader(cfg.serverKey),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(chargeBody),
      signal: AbortSignal.timeout(10000),
    });

    const json = (await res.json()) as {
      status_code?: string;
      status_message?: string;
      transaction_id?: string;
      order_id?: string;
      va_numbers?: { bank?: string; va_number?: string }[];
      biller_code?: string;
      bill_key?: string;
      actions?: { name?: string; url?: string }[];
    };

    const statusCode = json.status_code ?? String(res.status);
    if (!res.ok || (statusCode !== '201' && statusCode !== '200')) {
      return createMidtransSnapFallback(cfg, payload, amount);
    }

    const qrAction =
      json.actions?.find((a) => a.name === 'generate-qr-code')?.url ||
      json.actions?.find((a) => typeof a.url === 'string' && a.url.includes('qr-code'))?.url;

    let payCode = previewPayCode;
    if (payload.channel === 'QRIS') {
      payCode = json.transaction_id ? `MID-${json.transaction_id.slice(0, 18)}` : `QRIS-${orderNum}`;
    } else if (payload.channel === 'Mandiri Virtual Account') {
      if (json.biller_code && json.bill_key) {
        payCode = `${json.biller_code} / ${json.bill_key}`;
      }
    } else if (json.va_numbers?.[0]?.va_number) {
      payCode = json.va_numbers[0].va_number;
    }

    return {
      ok: true,
      mode: 'live',
      reference: (json.transaction_id || payload.orderId).slice(0, 64),
      payCode: payCode.slice(0, 64),
      qrUrl: qrAction,
    };
  } catch {
    return createMidtransSnapFallback(cfg, payload, amount);
  }
}

export function verifyAndRecordMidtransWebhook(
  body: Record<string, unknown>
): { valid: boolean; event?: MidtransCachedEvent } {
  const orderId = typeof body.order_id === 'string' ? body.order_id.trim() : '';
  const statusCode = typeof body.status_code === 'string' ? body.status_code.trim() : '';
  const grossAmount = typeof body.gross_amount === 'string' ? body.gross_amount.trim() : '';
  const signatureKey = typeof body.signature_key === 'string' ? body.signature_key.trim().toLowerCase() : '';
  const transactionStatus =
    typeof body.transaction_status === 'string' ? body.transaction_status.trim().toLowerCase() : '';
  const fraudStatus =
    typeof body.fraud_status === 'string' ? body.fraud_status.trim().toLowerCase() : undefined;
  const paymentType =
    typeof body.payment_type === 'string' ? body.payment_type.trim() : undefined;

  if (!orderId || !statusCode || !grossAmount || !/^[a-f0-9]{128}$/.test(signatureKey)) {
    return { valid: false };
  }

  const cfg = getMidtransConfig();
  const candidateKeys = [cfg.signatureKey, cfg.serverKey].filter(Boolean);
  if (candidateKeys.length === 0) {
    return { valid: false };
  }

  const receivedBuf = Buffer.from(signatureKey, 'hex');
  const valid = candidateKeys.some((secret) => {
    const expectedHex = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${secret}`)
      .digest('hex');
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    return expectedBuf.length === receivedBuf.length && crypto.timingSafeEqual(expectedBuf, receivedBuf);
  });

  if (!valid) {
    return { valid: false };
  }

  const event: MidtransCachedEvent = {
    orderId,
    transactionStatus: transactionStatus || 'pending',
    fraudStatus,
    paymentType,
    statusCode,
    grossAmount,
    updatedAtMs: Date.now(),
  };
  verifiedWebhookCache.set(orderId, event);
  return { valid: true, event };
}

export async function checkMidtransTransactionStatus(
  orderId: string
): Promise<MidtransStatusResult> {
  const cfg = getMidtransConfig();
  if (!cfg.configured) {
    return {
      ok: true,
      mode: 'preview',
      orderId,
      transactionStatus: 'preview',
      paid: false,
      failed: false,
      statusMessage: 'Gateway Midtrans berjalan dalam mode pratinjau.',
    };
  }

  const cached = verifiedWebhookCache.get(orderId);
  if (cached) {
    const interpreted = interpretMidtransStatus(cached.transactionStatus, cached.fraudStatus);
    if (interpreted.paid) {
      return {
        ok: true,
        mode: 'live',
        orderId,
        transactionStatus: cached.transactionStatus,
        fraudStatus: cached.fraudStatus,
        paymentType: cached.paymentType,
        paid: true,
        failed: false,
        statusMessage: 'Pembayaran terkonfirmasi via webhook Midtrans.',
      };
    }
  }

  try {
    const res = await fetch(`${cfg.apiBaseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
      method: 'GET',
      headers: {
        Authorization: buildBasicAuthHeader(cfg.serverKey),
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    const json = (await res.json()) as {
      status_code?: string;
      status_message?: string;
      transaction_status?: string;
      fraud_status?: string;
      payment_type?: string;
    };

    const txStatus = (json.transaction_status ?? 'pending').toLowerCase();
    const { paid, failed } = interpretMidtransStatus(txStatus, json.fraud_status);

    if (!res.ok && json.status_code !== '404') {
      return {
        ok: false,
        mode: 'live',
        orderId,
        transactionStatus: txStatus,
        paid: false,
        failed: false,
        error: json.status_message ?? `Gagal memeriksa status Midtrans (HTTP ${res.status}).`,
      };
    }

    return {
      ok: true,
      mode: 'live',
      orderId,
      transactionStatus: txStatus,
      fraudStatus: json.fraud_status,
      paymentType: json.payment_type,
      paid,
      failed,
      statusMessage: json.status_message,
    };
  } catch {
    return {
      ok: false,
      mode: 'live',
      orderId,
      transactionStatus: 'unknown',
      paid: false,
      failed: false,
      error: 'Gagal menghubungi server Midtrans untuk memeriksa status transaksi.',
    };
  }
}
