import { useMemo, useState, type FormEvent } from 'react';
import {
  DELIVERY_METHODS_IMAGE,
  DELIVERY_METHOD_META,
  HERO_ROBUX_IMAGE,
  PRIMARY_ROBLOX_GROUP_NAME,
  PRIMARY_ROBLOX_GROUP_URL,
  calculateGamepassGrossRobux,
  formatRobux,
  formatRobloxGroupStatus,
  formatRupiah,
  validateRobloxUsernameReal,
  verifyGamepassInput,
} from '../data/seedData';
import type {
  ActiveScreen,
  DeliveryMethodType,
  GamepassCheckResult,
  RobloxUsernameCheck,
  RobuxOrder,
  RobuxPackage,
  RobuxTierCategory,
  TripayChannel,
  UserAccount,
  VoucherCode,
} from '../types/ricen';
import { BrandLogo } from './BrandLogo';
import { PaymentInstructionPanel } from './PaymentInstructionPanel';
import { ProductArtwork } from './ProductArtwork';
import { ThemeToggleButton } from './ThemeToggleButton';

interface KatalogProdukScreenProps {
  currentUser: UserAccount | null;
  packages: RobuxPackage[];
  orders: RobuxOrder[];
  vouchers: VoucherCode[];
  isDark: boolean;
  onToggleDarkMode: () => void;
  onCreateOrder: (payload: {
    packageId: string;
    robloxCheck: RobloxUsernameCheck;
    deliveryMethod: DeliveryMethodType;
    gamepassCheck?: GamepassCheckResult;
    voucherCode?: string;
    paymentChannel: TripayChannel;
  }) => Promise<{ ok: boolean; error?: string; order?: RobuxOrder }>;
  onQuickGoogleSignIn: () => Promise<{ ok: boolean; error?: string }>;
  onSimulateTripayWebhook: (orderId: string) => void;
  onSubmitComplaint: (orderId: string, reason: string) => void;
  onNavigate: (screen: ActiveScreen) => void;
  onLogout: () => void;
}

type KatalogTab = 'katalog' | 'metode-kirim' | 'cek-pesanan' | 'harga-reseller';

const TRIPAY_CHANNELS: { id: TripayChannel; label: string; hint: string }[] = [
  { id: 'QRIS', label: 'Tripay QRIS', hint: 'Bebas antre · Verifikasi webhook instan' },
  { id: 'BCA Virtual Account', label: 'Tripay BCA Virtual Account', hint: 'Otomatis terkonfirmasi 24 jam' },
  { id: 'BRI Virtual Account', label: 'Tripay BRI Virtual Account', hint: 'Transfer virtual account BRIVA' },
  { id: 'Mandiri Virtual Account', label: 'Tripay Mandiri Virtual Account', hint: 'Pembayaran via Livin Mandiri' },
  { id: 'Saldo Dompet', label: 'Saldo Dompet Reseller', hint: 'Potong saldo dompet tanpa checkout manual' },
];

function statusLabel(status: RobuxOrder['status']): string {
  switch (status) {
    case 'pending':
      return 'Menunggu Bayar (pending)';
    case 'paid':
      return 'Terbayar (paid)';
    case 'processing':
      return 'Antrean Kirim (processing)';
    case 'success':
      return 'Selesai (success)';
    case 'failed':
      return 'Gagal Kirim (failed)';
    case 'refunded':
      return 'Dana Dikembalikan (refunded)';
  }
}

export function KatalogProdukScreen({
  currentUser,
  packages,
  orders,
  vouchers,
  isDark,
  onToggleDarkMode,
  onCreateOrder,
  onQuickGoogleSignIn,
  onSimulateTripayWebhook,
  onSubmitComplaint,
  onNavigate,
  onLogout,
}: KatalogProdukScreenProps) {
  const [activeTab, setActiveTab] = useState<KatalogTab>('katalog');
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | RobuxTierCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Hero quick Roblox username check
  const [heroUsernameInput, setHeroUsernameInput] = useState('');
  const [verifiedRoblox, setVerifiedRoblox] = useState<RobloxUsernameCheck | null>(null);
  const [heroCheckError, setHeroCheckError] = useState<string | null>(null);
  const [heroChecking, setHeroChecking] = useState(false);

  // Checkout modal state
  const [checkoutPkg, setCheckoutPkg] = useState<RobuxPackage | null>(null);
  const [checkoutUsername, setCheckoutUsername] = useState('');
  const [checkoutRobloxCheck, setCheckoutRobloxCheck] = useState<RobloxUsernameCheck | null>(null);
  const [checkoutUsernameError, setCheckoutUsernameError] = useState<string | null>(null);
  const [checkoutChecking, setCheckoutChecking] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethodType>('payout_komunitas');
  const [gamepassInput, setGamepassInput] = useState('');
  const [gamepassCheck, setGamepassCheck] = useState<GamepassCheckResult | null>(null);
  const [gamepassError, setGamepassError] = useState<string | null>(null);
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherCode | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [paymentChannel, setPaymentChannel] = useState<TripayChannel>('QRIS');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Invoice / Order Tracking modal or active invoice
  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [complaintText, setComplaintText] = useState('');

  const isReseller = currentUser?.role === 'reseller';
  const resellerLevel = currentUser?.resellerLevel ?? 'Silver';

  const getPackagePrice = (pkg: RobuxPackage) => {
    if (!isReseller) return pkg.basePrice;
    return resellerLevel === 'Gold' ? pkg.goldPrice : pkg.silverPrice;
  };

  const filteredPackages = useMemo(() => {
    return packages.filter((pkg) => {
      if (!pkg.available) return false;
      const matchCat = selectedCategory === 'Semua' || pkg.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        pkg.name.toLowerCase().includes(q) ||
        pkg.category.toLowerCase().includes(q) ||
        String(pkg.robuxAmount).includes(q);
      return matchCat && matchSearch;
    });
  }, [packages, selectedCategory, searchQuery]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (!q) return true;
      return (
        o.id.toLowerCase().includes(q) ||
        o.robloxUsername.toLowerCase().includes(q) ||
        o.tripayReference.toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch]);

  const activeInvoice = useMemo(
    () => orders.find((o) => o.id === activeInvoiceId) ?? null,
    [orders, activeInvoiceId]
  );

  const handleHeroUsernameCheck = async (e: FormEvent) => {
    e.preventDefault();
    if (heroChecking) return;
    setHeroCheckError(null);
    setHeroChecking(true);
    try {
      const res = await validateRobloxUsernameReal(heroUsernameInput);
      if (!res.ok || !res.result) {
        setVerifiedRoblox(null);
        setHeroCheckError(res.error ?? 'Username Roblox tidak valid.');
        return;
      }
      setVerifiedRoblox(res.result);
    } finally {
      setHeroChecking(false);
    }
  };

  const openCheckout = (pkg: RobuxPackage) => {
    setCheckoutPkg(pkg);
    setCheckoutUsername(verifiedRoblox?.username ?? '');
    setCheckoutRobloxCheck(verifiedRoblox);
    setCheckoutUsernameError(null);
    setDeliveryMethod('payout_komunitas');
    setGamepassInput('');
    setGamepassCheck(null);
    setGamepassError(null);
    setVoucherInput('');
    setAppliedVoucher(null);
    setVoucherError(null);
    setPaymentChannel(isReseller ? 'Saldo Dompet' : 'QRIS');
    setCheckoutError(null);
  };

  const handleVerifyCheckoutUsername = async () => {
    if (checkoutChecking) return;
    setCheckoutUsernameError(null);
    setCheckoutChecking(true);
    try {
      const res = await validateRobloxUsernameReal(checkoutUsername);
      if (!res.ok || !res.result) {
        setCheckoutRobloxCheck(null);
        setCheckoutUsernameError(res.error ?? 'Username Roblox tidak valid atau tidak ditemukan.');
        return;
      }
      setCheckoutRobloxCheck(res.result);
      setVerifiedRoblox(res.result);
    } finally {
      setCheckoutChecking(false);
    }
  };

  const handleVerifyGamepass = () => {
    if (!checkoutPkg) return;
    setGamepassError(null);
    const check = verifyGamepassInput(gamepassInput, checkoutPkg.robuxAmount);
    if (!check.ok || !check.result) {
      setGamepassCheck(null);
      setGamepassError(check.error ?? 'Tautan Gamepass tidak valid.');
      return;
    }
    setGamepassCheck(check.result);
  };

  const handleApplyVoucher = () => {
    if (!checkoutPkg) return;
    setVoucherError(null);
    const code = voucherInput.trim().toUpperCase();
    if (!code) {
      setAppliedVoucher(null);
      return;
    }
    const found = vouchers.find((v) => v.code.toUpperCase() === code && v.active);
    if (!found) {
      setAppliedVoucher(null);
      setVoucherError('Kode voucher tidak ditemukan atau sudah tidak aktif.');
      return;
    }
    if (found.quotaRemaining <= 0) {
      setAppliedVoucher(null);
      setVoucherError('Kuota penggunaan kode voucher ini sudah habis.');
      return;
    }
    const subtotal = getPackagePrice(checkoutPkg);
    if (subtotal < found.minOrderRp) {
      setAppliedVoucher(null);
      setVoucherError(`Minimal transaksi untuk voucher ${found.code} adalah ${formatRupiah(found.minOrderRp)}.`);
      return;
    }
    setAppliedVoucher(found);
  };

  const checkoutSubtotal = checkoutPkg ? getPackagePrice(checkoutPkg) : 0;
  const checkoutDiscount = useMemo(() => {
    if (!appliedVoucher || !checkoutPkg) return 0;
    if (appliedVoucher.discountType === 'nominal') {
      return Math.min(checkoutSubtotal, appliedVoucher.discountValue);
    }
    return Math.round((checkoutSubtotal * appliedVoucher.discountValue) / 100);
  }, [appliedVoucher, checkoutPkg, checkoutSubtotal]);
  const checkoutTotal = Math.max(0, checkoutSubtotal - checkoutDiscount);

  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!checkoutPkg || checkoutSubmitting) return;
    setCheckoutError(null);

    if (!currentUser) {
      setCheckoutSubmitting(true);
      const authRes = await onQuickGoogleSignIn();
      setCheckoutSubmitting(false);
      if (!authRes.ok) {
        setCheckoutError(authRes.error ?? 'Silakan masuk dengan Google terlebih dahulu untuk membuat invoice.');
      }
      return;
    }

    let activeCheck = checkoutRobloxCheck;
    if (!activeCheck || activeCheck.username.toLowerCase() !== checkoutUsername.trim().replace(/^@/, '').toLowerCase()) {
      setCheckoutChecking(true);
      const verifyRes = await validateRobloxUsernameReal(checkoutUsername);
      setCheckoutChecking(false);
      if (!verifyRes.ok || !verifyRes.result) {
        setCheckoutError(verifyRes.error ?? 'Mohon validasi Username Roblox Anda terlebih dahulu.');
        return;
      }
      activeCheck = verifyRes.result;
      setCheckoutRobloxCheck(activeCheck);
    }

    let verifiedGp = gamepassCheck ?? undefined;
    if (deliveryMethod === 'gamepass') {
      if (!verifiedGp) {
        const check = verifyGamepassInput(gamepassInput, checkoutPkg.robuxAmount);
        if (!check.ok || !check.result) {
          setCheckoutError(check.error ?? 'Mohon verifikasi tautan Gamepass terlebih dahulu.');
          return;
        }
        verifiedGp = check.result;
        setGamepassCheck(verifiedGp);
      }
    }

    setCheckoutSubmitting(true);
    try {
      const res = await onCreateOrder({
        packageId: checkoutPkg.id,
        robloxCheck: activeCheck,
        deliveryMethod,
        gamepassCheck: verifiedGp,
        voucherCode: appliedVoucher?.code,
        paymentChannel,
      });

      if (!res.ok || !res.order) {
        setCheckoutError(res.error ?? 'Gagal membuat pesanan Robux.');
        return;
      }

      setCheckoutPkg(null);
      setActiveInvoiceId(res.order.id);
      setActiveTab('cek-pesanan');
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const handleCopy = (val: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedText(val);
    window.setTimeout(() => setCopiedText(null), 1600);
  };

  const handleComplaintSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!activeInvoice || !complaintText.trim()) return;
    onSubmitComplaint(activeInvoice.id, complaintText.trim());
    setComplaintText('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      {/* Top Bar Contract: [Brand] — [4 single-line links] — [1 primary action] */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest/95 backdrop-blur border-b border-light-outline-variant/60">
        <div className="max-w-[1200px] mx-auto px-gutter-lg h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setActiveTab('katalog');
              setActiveInvoiceId(null);
            }}
            className="flex items-center gap-gutter-sm text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-light-primary rounded-sm"
          >
            <BrandLogo className="w-9 h-9" />
            <span className="font-display font-bold text-title-lg text-light-on-surface tracking-tight">
              Ricen Pedia
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Navigasi utama">
            {(
              [
                { id: 'katalog', label: 'Katalog Robux' },
                { id: 'metode-kirim', label: 'Metode Kirim' },
                { id: 'cek-pesanan', label: 'Cek Pesanan' },
                { id: 'harga-reseller', label: 'Harga Reseller' },
              ] as { id: KatalogTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  if (item.id !== 'cek-pesanan') setActiveInvoiceId(null);
                }}
                className={`text-body-md font-label whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  activeTab === item.id
                    ? 'border-light-primary text-light-primary'
                    : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton isDark={isDark} onToggle={onToggleDarkMode} compact />
            {!currentUser ? (
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Masuk Akun
              </button>
            ) : currentUser.role === 'reseller' ? (
              <button
                type="button"
                onClick={() => onNavigate('reseller')}
                className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Dashboard Reseller
              </button>
            ) : currentUser.role === 'admin' ? (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Dashboard Admin
              </button>
            ) : (
              <button
                type="button"
                onClick={onLogout}
                className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {currentUser.name.split(' ')[0]} · Keluar
              </button>
            )}
          </div>
        </div>

        {/* Mobile Secondary Tab Bar */}
        <div className="md:hidden border-t border-light-surface-container px-gutter-md py-2 flex items-center gap-4 overflow-x-auto">
          {(
            [
              { id: 'katalog', label: 'Katalog Robux' },
              { id: 'metode-kirim', label: 'Metode Kirim' },
              { id: 'cek-pesanan', label: 'Cek Pesanan' },
              { id: 'harga-reseller', label: 'Harga Reseller' },
            ] as { id: KatalogTab; label: string }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`text-label-md font-label whitespace-nowrap shrink-0 px-2 py-1 rounded-sm cursor-pointer ${
                activeTab === item.id
                  ? 'text-light-primary bg-light-surface-variant'
                  : 'text-light-on-surface-variant'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-gutter-lg py-gutter-xl flex flex-col gap-12">
        {currentUser && (
          <div className="flex flex-wrap items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-lowest border border-light-outline-variant">
            <div className="flex items-center gap-gutter-sm text-body-md">
              <span className="material-symbols-outlined text-light-primary text-[20px]" aria-hidden="true">
                verified_user
              </span>
              <span className="font-label text-light-on-surface">{currentUser.name}</span>
              <span aria-hidden="true" className="text-light-outline">·</span>
              <span className="text-light-on-surface-variant">{currentUser.tierLabel}</span>
              {currentUser.role === 'reseller' && (
                <>
                  <span aria-hidden="true" className="text-light-outline">·</span>
                  <span className="font-mono text-mono-md text-light-primary font-semibold tabular-nums">
                    Saldo {formatRupiah(currentUser.balance)}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="font-label text-label-md text-light-primary hover:underline cursor-pointer whitespace-nowrap"
            >
              Keluar Akun
            </button>
          </div>
        )}

        {activeTab === 'katalog' && (
          <>
            {/* Storefront Hero with Roblox Username Validator */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-stretch bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden shadow-sm">
              <div className="lg:col-span-6 p-gutter-xl flex flex-col justify-center gap-gutter-md">
                <p className="font-label text-label-md text-light-primary">
                  Khusus Top-Up Robux Roblox · Aman Tanpa Kata Sandi
                </p>
                <h1
                  className="font-display text-headline-lg text-light-on-surface"
                  style={{ textWrap: 'balance' }}
                >
                  Isi Ulang Robux Resmi dengan Validasi Username &amp; Tripay
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Dukung pengiriman Payout Komunitas, Gamepass (+30% kalkulasi otomatis), dan Via Username. Kami tidak pernah meminta kata sandi maupun cookie akun Roblox Anda.
                </p>

                {/* Quick Roblox Username Checker */}
                <form onSubmit={(e) => void handleHeroUsernameCheck(e)} className="flex flex-col gap-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="font-label text-label-md text-light-on-surface">
                      Cek Username Roblox Sebelum Beli
                    </label>
                    <a
                      href={PRIMARY_ROBLOX_GROUP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-label text-label-sm text-light-primary hover:underline inline-flex items-center gap-1"
                    >
                      <span>Gabung Komunitas: {PRIMARY_ROBLOX_GROUP_NAME}</span>
                      <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                        open_in_new
                      </span>
                    </a>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={heroUsernameInput}
                      onChange={(e) => setHeroUsernameInput(e.target.value)}
                      placeholder="Masukkan username Roblox asli (contoh: Roblox)"
                      className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={heroChecking}
                      className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap cursor-pointer transition-colors"
                    >
                      {heroChecking ? 'Mengecek Roblox...' : 'Cek Username'}
                    </button>
                  </div>
                  {heroCheckError && (
                    <p className="text-label-md text-light-error">{heroCheckError}</p>
                  )}
                  {verifiedRoblox && (
                    <div className="mt-1 p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-md bg-light-primary text-light-on-primary font-display font-bold flex items-center justify-center shrink-0">
                          {verifiedRoblox.displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="font-label text-label-md text-light-on-surface truncate">
                            @{verifiedRoblox.username} · ID {verifiedRoblox.robloxUserId}
                          </p>
                          <p className="font-body text-label-sm text-light-on-surface-variant">
                            {formatRobloxGroupStatus(verifiedRoblox)}
                          </p>
                          {verifiedRoblox.isGroupMember === false && (
                            <a
                              href={PRIMARY_ROBLOX_GROUP_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline mt-1"
                            >
                              <span>Gabung Grup {PRIMARY_ROBLOX_GROUP_NAME}</span>
                              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                open_in_new
                              </span>
                            </a>
                          )}
                        </div>
                      </div>
                      <span
                        className={`material-symbols-outlined text-[20px] shrink-0 ${
                          verifiedRoblox.groupEligible
                            ? 'text-success'
                            : verifiedRoblox.isGroupMember === false
                              ? 'text-warning'
                              : 'text-light-primary'
                        }`}
                        aria-hidden="true"
                      >
                        {verifiedRoblox.groupEligible ? 'verified' : 'info'}
                      </span>
                    </div>
                  )}
                </form>
              </div>

              <div className="lg:col-span-6 min-h-[240px] lg:min-h-[360px] bg-light-surface-container-low relative">
                <img
                  src={HERO_ROBUX_IMAGE}
                  alt="Koleksi Koin Robux dan Blok Roblox Ricen Pedia"
                  referrerPolicy="no-referrer"
                  className="w-full h-full lg:h-full object-cover"
                />
              </div>
            </section>

            {/* Robux Catalog Grid */}
            <section id="katalog-robux" className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Pilih Nominal Robux
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Tersedia nominal resmi Roblox untuk pelanggan umum maupun tarif khusus reseller.
                  </p>
                </div>

                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-light-outline text-[20px] absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari jumlah Robux (mis. 800)..."
                    className="w-full sm:w-64 min-h-10 pl-10 pr-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 p-1 bg-light-surface-container rounded-lg self-start overflow-x-auto max-w-full">
                {(['Semua', 'Paket Hemat', 'Paket Populer', 'Paket Sultan'] as const).map(
                  (category) => (
                    <button
                      key={category}
                      type="button"
                      onClick={() => setSelectedCategory(category)}
                      className={`px-3 py-1.5 min-h-9 rounded-md font-label text-label-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        selectedCategory === category
                          ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                          : 'text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      {category}
                    </button>
                  )
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredPackages.map((pkg) => {
                  const activePrice = getPackagePrice(pkg);
                  const gpGross = calculateGamepassGrossRobux(pkg.robuxAmount);
                  return (
                    <article
                      key={pkg.id}
                      className="group bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden flex flex-col transition-all duration-150 hover:border-light-primary hover:-translate-y-0.5 hover:shadow-sm"
                    >
                      <ProductArtwork pkg={pkg} />

                      <div className="p-gutter-lg flex-1 flex flex-col justify-between gap-gutter-md">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1.5 text-label-md text-light-on-surface-variant">
                            <span>{pkg.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">Gamepass {gpGross} R$</span>
                          </div>
                          <h3 className="font-headline text-title-lg text-light-on-surface">
                            {pkg.name}
                          </h3>
                          <p className="font-body text-body-md text-light-on-surface-variant">
                            {pkg.description}
                          </p>
                        </div>

                        <div className="pt-gutter-sm border-t border-light-surface-container flex items-center justify-between gap-gutter-sm">
                          <div className="flex flex-col">
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                              {isReseller ? `Tarif Reseller ${resellerLevel}` : 'Harga Pelanggan'}
                            </span>
                            <span className="font-mono text-title-md text-light-primary font-semibold tabular-nums">
                              {formatRupiah(activePrice)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => openCheckout(pkg)}
                            className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                          >
                            Pesan Robux
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {activeTab === 'metode-kirim' && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-stretch bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
              <div className="lg:col-span-6 p-gutter-xl flex flex-col justify-center gap-gutter-sm">
                <p className="font-label text-label-md text-light-primary">
                  Tiga Jalur Pengiriman Resmi Roblox
                </p>
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  Tanpa Kata Sandi, Tanpa Cookie Akun Roblox
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Ricen Pedia hanya membutuhkan validasi username Roblox dan tautan Gamepass (jika memilih metode Gamepass). Pilih metode yang paling sesuai dengan kondisi akun Anda.
                </p>
              </div>
              <div className="lg:col-span-6 min-h-[240px] bg-light-surface-container-low">
                <img
                  src={DELIVERY_METHODS_IMAGE}
                  alt="Ilustrasi Metode Pengiriman Payout Komunitas, Gamepass, dan Via Username"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {(Object.values(DELIVERY_METHOD_META)).map((method, idx) => (
                <div
                  key={method.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-sm"
                >
                  <span className="font-mono text-label-md text-light-primary">
                    0{idx + 1}. {method.speed}
                  </span>
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    {method.label}
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {method.description}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'cek-pesanan' && (
          <section className="flex flex-col gap-gutter-lg">
            {activeInvoice ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl flex flex-col gap-gutter-lg">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-gutter-md border-b border-light-surface-container">
                  <div>
                    <button
                      type="button"
                      onClick={() => setActiveInvoiceId(null)}
                      className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline cursor-pointer mb-2"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        arrow_back
                      </span>
                      <span>Semua Pesanan</span>
                    </button>
                    <h1 className="font-headline text-headline-md text-light-on-surface">
                      Invoice &amp; Status Pesanan · {activeInvoice.id}
                    </h1>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Referensi Tripay: <span className="font-mono">{activeInvoice.tripayReference}</span> · Dibuat {activeInvoice.createdAt}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="font-label text-label-md text-light-on-surface-variant block">
                      Status Saat Ini
                    </span>
                    <span
                      className={`font-headline text-title-md ${
                        activeInvoice.status === 'success'
                          ? 'text-success'
                          : activeInvoice.status === 'failed'
                            ? 'text-light-error'
                            : activeInvoice.status === 'refunded'
                              ? 'text-light-primary'
                              : 'text-warning'
                      }`}
                    >
                      {statusLabel(activeInvoice.status)}
                    </span>
                  </div>
                </div>

                {/* Real-time Pipeline Stepper */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(
                    [
                      { key: 'pending', title: '1. Menunggu Bayar', desc: 'Invoice Tripay aktif' },
                      { key: 'paid', title: '2. Terbayar', desc: 'Webhook tervalidasi' },
                      { key: 'processing', title: '3. Antrean Kirim', desc: `Percobaan ${activeInvoice.deliveryQueueAttempts}/${activeInvoice.maxAttempts}` },
                      {
                        key: 'success',
                        title:
                          activeInvoice.status === 'refunded'
                            ? '4. Refunded'
                            : activeInvoice.status === 'failed'
                              ? '4. Gagal'
                              : '4. Robux Terkirim',
                        desc: activeInvoice.deliveryNote,
                      },
                    ] as const
                  ).map((step, idx) => {
                    const orderFlow = ['pending', 'paid', 'processing', 'success'];
                    const currentIdx =
                      activeInvoice.status === 'failed' || activeInvoice.status === 'refunded'
                        ? 3
                        : orderFlow.indexOf(activeInvoice.status);
                    const reached = idx <= currentIdx;
                    return (
                      <div
                        key={step.key}
                        className={`p-3 rounded-lg border ${
                          reached
                            ? 'border-light-primary bg-light-surface-variant/40'
                            : 'border-light-outline-variant bg-light-surface-container-low'
                        }`}
                      >
                        <p className="font-label text-label-md text-light-on-surface">{step.title}</p>
                        <p className="font-body text-label-sm text-light-on-surface-variant mt-0.5 line-clamp-2">
                          {step.desc}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  {/* Payment Details (QRIS / VA Tripay) */}
                  <div className="lg:col-span-6 border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
                    <h2 className="font-headline text-title-md text-light-on-surface">
                      Rincian Pembayaran Tripay
                    </h2>

                    <PaymentInstructionPanel
                      order={activeInvoice}
                      copiedText={copiedText}
                      onCopy={handleCopy}
                    />

                    <dl className="grid grid-cols-2 gap-y-2.5 text-body-md pt-1">
                      <dt className="text-light-on-surface-variant">Saluran Pembayaran</dt>
                      <dd className="text-right font-label text-light-on-surface">
                        {activeInvoice.paymentChannel}
                      </dd>
                      <dt className="text-light-on-surface-variant">Batas Waktu</dt>
                      <dd className="text-right font-mono text-light-on-surface-variant">
                        {activeInvoice.expiresAt}
                      </dd>
                      <dt className="text-light-on-surface-variant">Subtotal</dt>
                      <dd className="text-right font-mono tabular-nums">
                        {formatRupiah(activeInvoice.subtotalPrice)}
                      </dd>
                      {activeInvoice.discountAmount > 0 && (
                        <>
                          <dt className="text-light-on-surface-variant">
                            Voucher ({activeInvoice.voucherCode})
                          </dt>
                          <dd className="text-right font-mono text-success tabular-nums">
                            -{formatRupiah(activeInvoice.discountAmount)}
                          </dd>
                        </>
                      )}
                      <dt className="font-label text-light-on-surface pt-2 border-t border-light-surface-container">
                        Total Pembayaran
                      </dt>
                      <dd className="text-right font-mono text-title-md font-bold text-light-primary tabular-nums pt-2 border-t border-light-surface-container">
                        {formatRupiah(activeInvoice.totalPaid)}
                      </dd>
                    </dl>

                    {activeInvoice.status === 'pending' && (
                      <div className="pt-2 flex flex-col gap-2">
                        <button
                          type="button"
                          onClick={() => onSimulateTripayWebhook(activeInvoice.id)}
                          className="w-full py-2.5 px-4 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md cursor-pointer"
                        >
                          Simulasi Konfirmasi Webhook Tripay (Bayar Sekarang)
                        </button>
                        <p className="text-label-sm text-light-on-surface-variant text-center">
                          Mengubah status secara otomatis dari pending → paid → antrean pengiriman.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Target & Delivery Info + Complaint */}
                  <div className="lg:col-span-6 border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md justify-between">
                    <div className="flex flex-col gap-3">
                      <h2 className="font-headline text-title-md text-light-on-surface">
                        Detail Pengiriman Robux
                      </h2>
                      <dl className="grid grid-cols-2 gap-y-2.5 text-body-md">
                        <dt className="text-light-on-surface-variant">Username Roblox</dt>
                        <dd className="text-right font-mono text-light-on-surface">
                          @{activeInvoice.robloxUsername} (ID {activeInvoice.robloxUserId})
                        </dd>
                        <dt className="text-light-on-surface-variant">Nominal Robux</dt>
                        <dd className="text-right font-mono font-semibold text-light-primary tabular-nums">
                          {formatRobux(activeInvoice.robuxAmount)}
                        </dd>
                        <dt className="text-light-on-surface-variant">Metode Pengiriman</dt>
                        <dd className="text-right font-label text-light-on-surface">
                          {DELIVERY_METHOD_META[activeInvoice.deliveryMethod].shortLabel}
                        </dd>
                        {activeInvoice.gamepassCheck && (
                          <>
                            <dt className="text-light-on-surface-variant">Gamepass Terverifikasi</dt>
                            <dd className="text-right font-mono text-label-md text-success">
                              ID {activeInvoice.gamepassCheck.gamepassId} ({activeInvoice.gamepassCheck.detectedPriceRobux} R$)
                            </dd>
                          </>
                        )}
                      </dl>
                    </div>

                    <div className="pt-4 border-t border-light-surface-container">
                      <h3 className="font-label text-label-md text-light-on-surface mb-2">
                        Ajukan Komplain Pesanan
                      </h3>
                      {activeInvoice.complaint ? (
                        <div className="p-3 rounded-lg bg-warning-container text-on-warning-container text-body-md">
                          <p className="font-label text-label-md">
                            Komplain ({activeInvoice.complaint.status}) · {activeInvoice.complaint.submittedAt}
                          </p>
                          <p>{activeInvoice.complaint.reason}</p>
                        </div>
                      ) : (
                        <form onSubmit={handleComplaintSubmit} className="flex gap-2">
                          <input
                            type="text"
                            value={complaintText}
                            onChange={(e) => setComplaintText(e.target.value)}
                            placeholder="Jelaskan kendala pesanan Anda..."
                            className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary font-label text-label-md cursor-pointer whitespace-nowrap"
                          >
                            Kirim
                          </button>
                        </form>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
                  <div>
                    <h1 className="font-headline text-headline-md text-light-on-surface">
                      Cek Invoice &amp; Status Pesanan Robux
                    </h1>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Klik salah satu pesanan untuk melihat kode bayar Tripay, progres antrean pengiriman, atau mengajukan komplain.
                    </p>
                  </div>
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari ID Pesanan, Username Roblox, atau Ref Tripay..."
                    className="w-full sm:w-80 min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                  />
                </div>

                {!currentUser ? (
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
                    <span className="material-symbols-outlined text-[40px] text-light-primary" aria-hidden="true">
                      receipt_long
                    </span>
                    <div className="max-w-md flex flex-col gap-1">
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        Masuk untuk Melihat Pesanan Anda
                      </h2>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        Demi keamanan transaksi dan kode pembayaran Tripay Anda, masuk dengan akun Google untuk melacak status pesanan secara real-time.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onQuickGoogleSignIn()}
                      className="px-5 py-2.5 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg cursor-pointer"
                    >
                      Masuk dengan Google
                    </button>
                  </div>
                ) : (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                          <th className="py-3 px-4 font-label">Invoice</th>
                          <th className="py-3 px-4 font-label">Username Roblox</th>
                          <th className="py-3 px-4 font-label">Nominal &amp; Metode</th>
                          <th className="py-3 px-4 font-label">Saluran</th>
                          <th className="py-3 px-4 font-label text-right">Total</th>
                          <th className="py-3 px-4 font-label">Status</th>
                          <th className="py-3 px-4 font-label text-right">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-surface-container text-body-md">
                        {filteredOrders.map((order) => (
                          <tr key={order.id} className="hover:bg-light-surface-container-low/60">
                            <td className="py-3 px-4 font-mono text-mono-md whitespace-nowrap">
                              <div>{order.id}</div>
                              <div className="text-label-sm text-light-on-surface-variant">{order.createdAt}</div>
                            </td>
                            <td className="py-3 px-4 font-mono text-mono-md whitespace-nowrap">
                              @{order.robloxUsername}
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-label text-light-on-surface">{order.packageName}</div>
                              <div className="text-label-sm text-light-on-surface-variant">
                                {DELIVERY_METHOD_META[order.deliveryMethod].shortLabel}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                              {order.paymentChannel}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-mono-md tabular-nums whitespace-nowrap">
                              {formatRupiah(order.totalPaid)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap font-label text-label-md">
                              <span
                                className={
                                  order.status === 'success'
                                    ? 'text-success'
                                    : order.status === 'failed'
                                      ? 'text-light-error'
                                      : order.status === 'refunded'
                                        ? 'text-light-primary'
                                        : 'text-warning'
                                }
                              >
                                {order.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setActiveInvoiceId(order.id)}
                                className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
                              >
                                Buka Invoice
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
                )}
              </>
            )}
          </section>
        )}

        {activeTab === 'harga-reseller' && (
          <section className="flex flex-col gap-gutter-lg">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-md bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl">
              <div className="flex flex-col gap-gutter-xs max-w-2xl">
                <h1 className="font-headline text-headline-md text-light-on-surface">
                  Skema Harga Level Reseller (Silver &amp; Gold)
                </h1>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Mitra reseller mendapatkan harga grosir sesuai level serta akses fitur Order dengan Saldo tanpa checkout manual Tripay.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(isReseller ? 'reseller' : 'login')}
                className="px-5 py-2.5 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isReseller ? 'Buka Dashboard Reseller' : 'Masuk Sebagai Reseller'}
              </button>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                      <th className="py-3 px-4 font-label">Nominal Robux</th>
                      <th className="py-3 px-4 font-label text-right">Harga Pelanggan</th>
                      <th className="py-3 px-4 font-label text-right">Level Silver</th>
                      <th className="py-3 px-4 font-label text-right">Level Gold</th>
                      <th className="py-3 px-4 font-label text-right">Komisi Maksimal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-surface-container text-body-md">
                    {packages.map((pkg) => (
                      <tr key={pkg.id} className="hover:bg-light-surface-container-low/60">
                        <td className="py-3 px-4 font-label text-light-on-surface">{pkg.name}</td>
                        <td className="py-3 px-4 text-right font-mono text-mono-md tabular-nums">
                          {formatRupiah(pkg.basePrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-mono-md tabular-nums">
                          {formatRupiah(pkg.silverPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-mono-md font-semibold text-light-primary tabular-nums">
                          {formatRupiah(pkg.goldPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-mono-md text-success tabular-nums">
                          +{formatRupiah(pkg.basePrice - pkg.goldPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest py-gutter-lg">
        <div className="max-w-[1200px] mx-auto px-gutter-lg flex flex-col sm:flex-row items-center justify-between gap-gutter-md text-body-md text-light-on-surface-variant">
          <p>© 2026 Ricen Pedia · Khusus Top-Up Robux Roblox.</p>
          <div className="flex items-center gap-6">
            <button type="button" onClick={() => setActiveTab('katalog')} className="hover:text-light-primary cursor-pointer">
              Katalog Robux
            </button>
            <button type="button" onClick={() => setActiveTab('metode-kirim')} className="hover:text-light-primary cursor-pointer">
              Metode Kirim
            </button>
            <button type="button" onClick={() => onNavigate('login')} className="hover:text-light-primary cursor-pointer">
              Portal Login
            </button>
          </div>
        </div>
      </footer>

      {/* Checkout Robux Modal */}
      {checkoutPkg && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="checkout-robux-title"
        >
          <div className="w-full max-w-[700px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg overflow-hidden my-auto">
            <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container flex items-center justify-between">
              <div>
                <p className="font-label text-label-md text-light-on-surface-variant">
                  Checkout Top-Up Robux · Tanpa Kata Sandi/Cookie
                </p>
                <h2 id="checkout-robux-title" className="font-headline text-title-lg text-light-on-surface">
                  {checkoutPkg.name} ({formatRupiah(getPackagePrice(checkoutPkg))})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutPkg(null)}
                aria-label="Tutup checkout"
                className="w-10 h-10 rounded-md hover:bg-light-surface-container-low flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleCheckoutSubmit} className="p-gutter-lg flex flex-col gap-gutter-lg max-h-[82vh] overflow-y-auto">
              {checkoutError && (
                <div
                  role="alert"
                  className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm text-body-md flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    error
                  </span>
                  <span>{checkoutError}</span>
                </div>
              )}

              {/* Step 1: Validasi Username Roblox */}
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-label text-label-lg text-light-on-surface">
                    1. Validasi Username Roblox
                  </h3>
                  <a
                    href={PRIMARY_ROBLOX_GROUP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-label text-label-sm text-light-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Grup {PRIMARY_ROBLOX_GROUP_NAME}</span>
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      open_in_new
                    </span>
                  </a>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={checkoutUsername}
                    onChange={(e) => setCheckoutUsername(e.target.value)}
                    placeholder="Masukkan username Roblox asli"
                    className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={checkoutChecking}
                    onClick={() => void handleVerifyCheckoutUsername()}
                    className="px-4 py-2 min-h-10 rounded-md border border-light-primary text-light-primary hover:bg-light-surface-variant disabled:opacity-60 font-label text-label-md whitespace-nowrap cursor-pointer"
                  >
                    {checkoutChecking ? 'Mengecek API...' : 'Validasi API Roblox'}
                  </button>
                </div>
                {checkoutUsernameError && (
                  <p className="text-label-md text-light-error">{checkoutUsernameError}</p>
                )}
                {checkoutRobloxCheck && (
                  <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-md flex items-center justify-between gap-2">
                    <div>
                      <span className="font-label text-light-on-surface">
                        @{checkoutRobloxCheck.username}
                      </span>{' '}
                      <span className="font-mono text-label-md text-light-on-surface-variant">
                        (UID {checkoutRobloxCheck.robloxUserId})
                      </span>
                      <p className="text-label-sm text-light-on-surface-variant">
                        {formatRobloxGroupStatus(checkoutRobloxCheck)}
                      </p>
                      {checkoutRobloxCheck.isGroupMember === false && (
                        <a
                          href={PRIMARY_ROBLOX_GROUP_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline mt-1"
                        >
                          <span>Gabung Komunitas Sekarang</span>
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            open_in_new
                          </span>
                        </a>
                      )}
                    </div>
                    <span
                      className={`material-symbols-outlined text-[20px] shrink-0 ${
                        checkoutRobloxCheck.groupEligible
                          ? 'text-success'
                          : checkoutRobloxCheck.isGroupMember === false
                            ? 'text-warning'
                            : 'text-light-primary'
                      }`}
                      aria-hidden="true"
                    >
                      {checkoutRobloxCheck.groupEligible ? 'check_circle' : 'info'}
                    </span>
                  </div>
                )}
              </div>

              {/* Step 2: 3 Metode Pengiriman Robux */}
              <div className="flex flex-col gap-2">
                <h3 className="font-label text-label-lg text-light-on-surface">
                  2. Pilih Metode Pengiriman Robux
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(Object.values(DELIVERY_METHOD_META)).map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setDeliveryMethod(method.id)}
                      className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                        deliveryMethod === method.id
                          ? 'border-light-primary bg-light-surface-variant/60'
                          : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
                      }`}
                    >
                      <span className="font-label text-label-md text-light-on-surface block">
                        {method.shortLabel}
                      </span>
                      <span className="font-body text-label-sm text-light-on-surface-variant block mt-0.5">
                        {method.speed}
                      </span>
                    </button>
                  ))}
                </div>

                {deliveryMethod === 'gamepass' && (
                  <div className="p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2 mt-1">
                    <p className="font-body text-label-md text-light-on-surface">
                      Buat Gamepass seharga{' '}
                      <span className="font-mono font-semibold text-light-primary">
                        {calculateGamepassGrossRobux(checkoutPkg.robuxAmount)} Robux
                      </span>{' '}
                      agar Anda menerima bersih{' '}
                      <span className="font-mono font-semibold">{checkoutPkg.robuxAmount} Robux</span>{' '}
                      setelah potongan platform Roblox (~30%).
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={gamepassInput}
                        onChange={(e) => {
                          setGamepassInput(e.target.value);
                          setGamepassCheck(null);
                        }}
                        placeholder="https://www.roblox.com/game-pass/882910441"
                        className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-body-md focus:border-light-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleVerifyGamepass}
                        className="px-4 py-2 min-h-10 rounded-md border border-light-primary text-light-primary font-label text-label-md whitespace-nowrap cursor-pointer"
                      >
                        Verifikasi Gamepass
                      </button>
                    </div>
                    {gamepassError && <p className="text-label-md text-light-error">{gamepassError}</p>}
                    {gamepassCheck && (
                      <p className="text-label-md text-success">
                        Tautan terverifikasi · Gamepass ID {gamepassCheck.gamepassId} terdeteksi {gamepassCheck.detectedPriceRobux} R$.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Step 3: Kode Voucher */}
              <div className="flex flex-col gap-2">
                <h3 className="font-label text-label-lg text-light-on-surface">
                  3. Kode Voucher (Opsional)
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                    placeholder="Contoh: RICEN10, ROBUX5, atau HEMAT2K"
                    className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md uppercase focus:border-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleApplyVoucher}
                    className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary font-label text-label-md cursor-pointer whitespace-nowrap"
                  >
                    Pakai Voucher
                  </button>
                </div>
                {voucherError && <p className="text-label-md text-light-error">{voucherError}</p>}
                {appliedVoucher && (
                  <p className="text-label-md text-success">
                    Voucher {appliedVoucher.code} aktif — Potongan {formatRupiah(checkoutDiscount)}.
                  </p>
                )}
              </div>

              {/* Step 4: Saluran Pembayaran Tripay */}
              <div className="flex flex-col gap-2">
                <h3 className="font-label text-label-lg text-light-on-surface">
                  4. Saluran Pembayaran Tripay
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {TRIPAY_CHANNELS.map((ch) => {
                    const disabledWallet = ch.id === 'Saldo Dompet' && !isReseller;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={disabledWallet}
                        onClick={() => setPaymentChannel(ch.id)}
                        className={`p-3 rounded-lg border text-left cursor-pointer ${
                          paymentChannel === ch.id
                            ? 'border-light-primary bg-light-surface-variant/60'
                            : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
                        } ${disabledWallet ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        <span className="font-label text-label-md text-light-on-surface block">
                          {ch.label}
                        </span>
                        <span className="font-body text-label-sm text-light-on-surface-variant">
                          {ch.id === 'Saldo Dompet' && currentUser
                            ? `Saldo tersedia: ${formatRupiah(currentUser.balance)}`
                            : ch.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-gutter-md border-t border-light-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="font-label text-label-md text-light-on-surface-variant block">
                    Total Bayar {checkoutDiscount > 0 ? `(Hemat ${formatRupiah(checkoutDiscount)})` : ''}
                  </span>
                  <span className="font-mono text-headline-md text-light-primary font-bold tabular-nums">
                    {formatRupiah(checkoutTotal)}
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={checkoutSubmitting}
                  className="px-6 py-2.5 min-h-11 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg whitespace-nowrap cursor-pointer transition-colors"
                >
                  {checkoutSubmitting
                    ? 'Memproses...'
                    : currentUser
                      ? 'Buat Invoice & Pesan Robux'
                      : 'Masuk Google & Buat Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
