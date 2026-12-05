import { useMemo, useState } from 'react';
import { formatRupiah } from '../data/seedData';
import type { RobuxOrder } from '../types/ricen';

interface PaymentInstructionPanelProps {
  order: RobuxOrder;
  copiedText: string | null;
  onCopy: (text: string) => void;
}

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function buildQrGrid(seed: string): boolean[][] {
  const size = 25;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const drawFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment pattern near bottom-right
  for (let r = 16; r <= 20; r += 1) {
    for (let c = 16; c <= 20; c += 1) {
      const border = r === 16 || r === 20 || c === 16 || c === 20;
      const center = r === 18 && c === 18;
      grid[r][c] = border || center;
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic pseudo-random data modules from order seed
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      const inAlign = r >= 16 && r <= 20 && c >= 16 && c <= 20;
      const onTiming = r === 6 || c === 6;
      if (inTopLeft || inTopRight || inBottomLeft || inAlign || onTiming) {
        continue;
      }
      h ^= r * 37 + c * 101;
      h = Math.imul(h, 16777619);
      grid[r][c] = (h >>> 0) % 100 < 48;
    }
  }

  return grid;
}

const VA_BANK_META: Record<
  'BCA Virtual Account' | 'BRI Virtual Account' | 'Mandiri Virtual Account',
  {
    bankCode: string;
    bankName: string;
    prefix: string;
    steps: string[];
  }
> = {
  'BCA Virtual Account': {
    bankCode: 'BCA',
    bankName: 'Bank Central Asia (BCA)',
    prefix: '88010',
    steps: [
      'Buka aplikasi myBCA / BCA mobile dan pilih menu m-Transfer.',
      'Pilih BCA Virtual Account lalu masukkan nomor VA di atas.',
      'Pastikan nama tagihan tertera RICEN PEDIA ROBUX dan nominal sesuai.',
      'Masukkan PIN m-BCA untuk menyelesaikan pembayaran.',
    ],
  },
  'BRI Virtual Account': {
    bankCode: 'BRI',
    bankName: 'Bank Rakyat Indonesia (BRI)',
    prefix: '88810',
    steps: [
      'Buka aplikasi BRImo dan pilih menu BRIVA.',
      'Masukkan nomor BRI Virtual Account di atas lalu tekan Lanjutkan.',
      'Periksa detail transaksi RICEN PEDIA dan jumlah tagihan.',
      'Konfirmasi pembayaran dengan PIN BRImo Anda.',
    ],
  },
  'Mandiri Virtual Account': {
    bankCode: 'MANDIRI',
    bankName: 'Bank Mandiri',
    prefix: '70012',
    steps: [
      'Buka aplikasi Livin’ by Mandiri lalu pilih menu Bayar / Multi Payment.',
      'Cari penyedia jasa Midtrans (kode 70012) dan masukkan Kode Bayar (Bill Key) di atas.',
      'Pastikan total tagihan sudah sesuai sebelum menekan Lanjut Bayar.',
      'Masukkan PIN Livin’ untuk memproses transaksi otomatis.',
    ],
  },
};

export function PaymentInstructionPanel({
  order,
  copiedText,
  onCopy,
}: PaymentInstructionPanelProps) {
  const [liveQrFailed, setLiveQrFailed] = useState(false);

  const qrPayload = useMemo(
    () =>
      `00020101021226590014ID.CO.MIDTRANS.WWW0118936009140000884910215${order.midtransReference}0303UMI51440014ID.CO.QRIS.WWW0215ID10268849102930303UMI520458165303360540${order.totalPaid}5802ID5911RICEN PEDIA6007JAKARTA61051219062180114${order.id}6304A8F2`,
    [order.id, order.totalPaid, order.midtransReference]
  );

  const qrGrid = useMemo(() => buildQrGrid(qrPayload), [qrPayload]);
  const hasLiveQr = isSafeHttpsUrl(order.midtransQrUrl) && !liveQrFailed;
  const hasCheckoutUrl = isSafeHttpsUrl(order.midtransCheckoutUrl);

  if (order.paymentChannel === 'QRIS') {
    return (
      <div className="rounded-lg bg-light-surface-container-low p-4 flex flex-col items-center gap-3.5">
        <div className="w-full flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 text-label-md border-b border-light-outline-variant/40 pb-2.5">
          <span className="font-display font-bold text-light-on-surface tracking-tight">
            QRIS · Standar Pembayaran Nasional
          </span>
          <span className="font-mono text-label-sm text-light-on-surface-variant">
            NMID: ID1026884910293
          </span>
        </div>

        <div className="bg-white p-3 rounded-lg flex flex-col items-center gap-1.5">
          <p className="font-label text-label-sm text-[#191C1E] tracking-wide">
            RICEN PEDIA OFFICIAL
          </p>
          {hasLiveQr ? (
            <img
              src={order.midtransQrUrl}
              alt={`Kode QRIS Midtrans untuk ${order.id}`}
              referrerPolicy="no-referrer"
              onError={() => setLiveQrFailed(true)}
              className="w-40 h-40 sm:w-48 sm:h-48 object-contain"
            />
          ) : (
            <svg
              viewBox="0 0 25 25"
              className="w-36 h-36 sm:w-44 sm:h-44"
              role="img"
              aria-label={`Kode QRIS untuk pembayaran ${order.id} sebesar ${formatRupiah(order.totalPaid)}`}
            >
              <rect width="25" height="25" fill="#FFFFFF" />
              {qrGrid.map((row, r) =>
                row.map((dark, c) =>
                  dark ? (
                    <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#191C1E" />
                  ) : null
                )
              )}
            </svg>
          )}
          <p className="font-mono text-label-md font-semibold text-[#004E9F] tabular-nums">
            {formatRupiah(order.totalPaid)}
          </p>
        </div>

        <div className="w-full flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest text-label-sm sm:text-label-md">
          <span className="font-mono text-light-on-surface break-all">
            Ref: {order.midtransPayCode}
          </span>
          <button
            type="button"
            onClick={() => onCopy(order.midtransPayCode)}
            className="font-label text-light-primary hover:underline shrink-0 cursor-pointer"
          >
            {copiedText === order.midtransPayCode ? 'Tersalin' : 'Salin Ref'}
          </button>
        </div>

        {hasCheckoutUrl && (
          <a
            href={order.midtransCheckoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2 px-3 min-h-9 rounded-md bg-light-surface-variant text-light-primary hover:bg-light-primary hover:text-light-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Buka Halaman Pembayaran Midtrans</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              open_in_new
            </span>
          </a>
        )}

        <ol className="w-full text-label-sm text-light-on-surface-variant list-decimal list-inside space-y-1 leading-relaxed">
          <li>Buka aplikasi e-wallet (DANA, OVO, GoPay, ShopeePay) atau mobile banking.</li>
          <li>Pilih menu Scan QRIS dan arahkan kamera ke kode QR di atas.</li>
          <li>
            Pastikan merchant tertera{' '}
            <span className="font-label text-light-on-surface">RICEN PEDIA OFFICIAL</span> dengan
            nominal {formatRupiah(order.totalPaid)}.
          </li>
        </ol>
      </div>
    );
  }

  if (
    order.paymentChannel === 'BCA Virtual Account' ||
    order.paymentChannel === 'BRI Virtual Account' ||
    order.paymentChannel === 'Mandiri Virtual Account'
  ) {
    const bankMeta = VA_BANK_META[order.paymentChannel];
    return (
      <div className="rounded-lg bg-light-surface-container-low p-4 flex flex-col gap-3.5">
        <div className="flex items-center justify-between gap-2 border-b border-light-outline-variant/40 pb-2.5">
          <div className="min-w-0">
            <span className="font-label text-label-sm text-light-on-surface-variant block">
              Virtual Account Pembayaran
            </span>
            <span className="font-headline text-title-md text-light-on-surface block truncate">
              {bankMeta.bankName}
            </span>
          </div>
          <span className="px-2.5 py-1 rounded-md bg-light-primary text-light-on-primary font-mono text-label-sm font-semibold shrink-0">
            {bankMeta.bankCode}
          </span>
        </div>

        <div className="p-3.5 rounded-md bg-light-surface-container-lowest flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <span className="font-label text-label-sm text-light-on-surface-variant block">
              Nomor Virtual Account (Kode {bankMeta.prefix})
            </span>
            <span className="font-mono text-title-md sm:text-title-lg font-bold text-light-primary tracking-wide break-all">
              {order.midtransPayCode}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onCopy(order.midtransPayCode)}
            className="px-3 py-1.5 min-h-9 rounded-md bg-light-surface-variant text-light-primary hover:bg-light-primary hover:text-light-on-primary font-label text-label-md shrink-0 cursor-pointer self-start sm:self-center transition-colors"
          >
            {copiedText === order.midtransPayCode ? 'Tersalin' : 'Salin VA'}
          </button>
        </div>

        {hasCheckoutUrl && (
          <a
            href={order.midtransCheckoutUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2 px-3 min-h-9 rounded-md bg-light-surface-variant text-light-primary hover:bg-light-primary hover:text-light-on-primary font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Buka Halaman Pembayaran Midtrans</span>
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              open_in_new
            </span>
          </a>
        )}

        <div className="text-label-sm text-light-on-surface-variant leading-relaxed">
          <p className="font-label text-light-on-surface mb-1">Cara Pembayaran {bankMeta.bankCode}:</p>
          <ol className="list-decimal list-inside space-y-1">
            {bankMeta.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg bg-light-surface-container-low p-4 text-body-md flex items-center gap-3">
      <span className="material-symbols-outlined text-success text-[22px] shrink-0" aria-hidden="true">
        account_balance_wallet
      </span>
      <div>
        <p className="font-label text-light-on-surface">Pembayaran Saldo Dompet Mitra</p>
        <p className="text-label-sm text-light-on-surface-variant">
          Dana sebesar {formatRupiah(order.totalPaid)} telah dipotong langsung dari saldo dompet Reseller Anda.
        </p>
      </div>
    </div>
  );
}
