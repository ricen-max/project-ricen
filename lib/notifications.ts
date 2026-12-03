export interface OrderNotificationPayload {
  event: 'order_created' | 'order_paid' | 'order_completed' | 'reseller_approved';
  recipientEmail?: string;
  recipientWhatsapp?: string;
  recipientName: string;
  orderId?: string;
  packageName?: string;
  robloxUsername?: string;
  totalPaidLabel?: string;
}

export interface NotificationDispatchResult {
  ok: boolean;
  emailStatus: 'sent' | 'preview' | 'skipped' | 'failed';
  whatsappStatus: 'sent' | 'preview' | 'skipped' | 'failed';
  summary: string;
}

function normalizeWhatsappNumber(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits.length < 9 || digits.length > 16) return null;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  return digits;
}

function buildMessageParts(payload: OrderNotificationPayload): { subject: string; text: string } {
  const greeting = `Halo ${payload.recipientName},`;
  if (payload.event === 'reseller_approved') {
    return {
      subject: 'Pendaftaran Mitra Reseller Ricen Pedia Disetujui',
      text: `${greeting}\n\nSelamat! Akun Mitra Reseller Silver Anda di Ricen Pedia sudah disetujui oleh Admin.\nSilakan masuk ke Dashboard Reseller untuk mengisi saldo dompet dan menikmati tarif khusus mitra.`,
    };
  }

  const orderTag = payload.orderId ? ` (${payload.orderId})` : '';
  const detailLine = [
    payload.packageName ? `Paket: ${payload.packageName}` : null,
    payload.robloxUsername ? `Username Roblox: @${payload.robloxUsername}` : null,
    payload.totalPaidLabel ? `Total: ${payload.totalPaidLabel}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  if (payload.event === 'order_completed') {
    return {
      subject: `Pesanan Robux Selesai Dikirim${orderTag} · Ricen Pedia`,
      text: `${greeting}\n\nPesanan Robux Anda${orderTag} telah selesai dikirim!\n${detailLine}\n\nSilakan cek saldo Robux atau Pending Robux pada akun Roblox Anda. Terima kasih telah berbelanja di Ricen Pedia.`,
    };
  }

  if (payload.event === 'order_paid') {
    return {
      subject: `Pembayaran Diterima${orderTag} · Ricen Pedia`,
      text: `${greeting}\n\nPembayaran untuk pesanan Anda${orderTag} telah terkonfirmasi lunas dan sedang diproses.\n${detailLine}\n\nAnda dapat memantau status pesanan melalui menu Cek Pesanan di Ricen Pedia.`,
    };
  }

  return {
    subject: `Invoice Pesanan Robux${orderTag} · Ricen Pedia`,
    text: `${greeting}\n\nInvoice pesanan Robux Anda${orderTag} telah dibuat.\n${detailLine}\n\nSegera selesaikan pembayaran agar pesanan langsung diproses.`,
  };
}

export async function dispatchOrderNotifications(
  payload: OrderNotificationPayload
): Promise<NotificationDispatchResult> {
  const { subject, text } = buildMessageParts(payload);
  const resendKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const fromEmail = process.env.NOTIFICATION_FROM_EMAIL?.trim() || 'Ricen Pedia <onboarding@resend.dev>';
  const fonnteKey = process.env.FONNTE_API_KEY?.trim() ?? '';

  let emailStatus: NotificationDispatchResult['emailStatus'] = 'skipped';
  let whatsappStatus: NotificationDispatchResult['whatsappStatus'] = 'skipped';

  const cleanEmail = payload.recipientEmail?.trim();
  if (cleanEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    if (!resendKey) {
      emailStatus = 'preview';
    } else {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [cleanEmail],
            subject,
            text,
          }),
          signal: AbortSignal.timeout(7000),
        });
        emailStatus = res.ok ? 'sent' : 'failed';
      } catch {
        emailStatus = 'failed';
      }
    }
  }

  const normalizedWa = payload.recipientWhatsapp
    ? normalizeWhatsappNumber(payload.recipientWhatsapp)
    : null;
  if (normalizedWa) {
    if (!fonnteKey) {
      whatsappStatus = 'preview';
    } else {
      try {
        const res = await fetch('https://api.fonnte.com/send', {
          method: 'POST',
          headers: {
            Authorization: fonnteKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            target: normalizedWa,
            message: `*${subject}*\n\n${text}`,
          }),
          signal: AbortSignal.timeout(7000),
        });
        whatsappStatus = res.ok ? 'sent' : 'failed';
      } catch {
        whatsappStatus = 'failed';
      }
    }
  }

  const parts: string[] = [];
  if (emailStatus === 'sent') parts.push('Email terkirim');
  else if (emailStatus === 'preview') parts.push('Email siap (mode preview)');
  if (whatsappStatus === 'sent') parts.push('WhatsApp terkirim');
  else if (whatsappStatus === 'preview') parts.push('WhatsApp siap (mode preview)');

  return {
    ok: emailStatus !== 'failed' || whatsappStatus !== 'failed',
    emailStatus,
    whatsappStatus,
    summary: parts.length > 0 ? parts.join(' · ') : 'Tidak ada kanal notifikasi aktif.',
  };
}
