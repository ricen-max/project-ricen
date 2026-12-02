import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BLOXY_COLA_URL,
  CROWN_PIXEL_URL,
  DELIVERY_METHOD_META,
  EPIC_FACE_URL,
  HERO_ROBLOX_BG_URL,
  NOOB_DAB_URL,
  NOOB_SQUAD_URL,
  PRIMARY_ROBLOX_GROUP_NAME,
  PRIMARY_ROBLOX_GROUP_URL,
  ROBUX_ICON_URL,
  calculateGamepassGrossRobux,
  formatRobux,
  formatRobloxGroupStatus,
  formatRupiah,
  validatePayoutCommunityEligibility,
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
import { ThemeToggleButton } from './ThemeToggleButton';

interface KatalogProdukScreenProps {
  currentUser: UserAccount | null;
  emailVerified: boolean;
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
  onQuickGoogleSignIn: () => Promise<{ ok: boolean; error?: string; pendingApproval?: boolean }>;
  onQuickEmailLogin: (options: {
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; info?: string; pendingApproval?: boolean }>;
  onQuickEmailRegister: (options: {
    name: string;
    email: string;
    password: string;
    asReseller?: boolean;
  }) => Promise<{ ok: boolean; error?: string; info?: string; pendingApproval?: boolean }>;
  onQuickPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onResendVerification: () => Promise<{ ok: boolean; error?: string }>;
  onCheckVerification: () => Promise<{ ok: boolean; verified: boolean; error?: string }>;
  onSimulateTripayWebhook: (orderId: string) => void;
  onSubmitComplaint: (orderId: string, reason: string) => void;
  onNavigate: (
    screen: ActiveScreen,
    loginOptions?: { mode?: 'login' | 'register'; accountType?: 'pelanggan' | 'reseller' }
  ) => void;
  onLogout: () => void;
}

type KatalogTab = 'katalog' | 'metode-kirim' | 'cek-pesanan';

const PROMO_STICKERS = [BLOXY_COLA_URL, EPIC_FACE_URL, NOOB_DAB_URL] as const;

const TRIPAY_CHANNELS: { id: TripayChannel; label: string; hint: string }[] = [
  { id: 'QRIS', label: 'QRIS (Semua E-Wallet & Bank)', hint: 'Scan instan via DANA, OVO, GoPay, QRIS bank' },
  { id: 'BCA Virtual Account', label: 'BCA Virtual Account', hint: 'Transfer otomatis via m-BCA / KlikBCA' },
  { id: 'BRI Virtual Account', label: 'BRI Virtual Account', hint: 'Transfer virtual account BRIVA' },
  { id: 'Mandiri Virtual Account', label: 'Mandiri Virtual Account', hint: 'Pembayaran via Livin Mandiri' },
  { id: 'Saldo Dompet', label: 'Saldo Dompet Mitra', hint: 'Potong langsung dari saldo reseller aktif' },
];

function statusLabel(status: RobuxOrder['status']): string {
  switch (status) {
    case 'pending':
      return 'Menunggu Pembayaran';
    case 'paid':
      return 'Sudah Dibayar';
    case 'processing':
      return 'Sedang Diproses';
    case 'success':
      return 'Berhasil Terkirim';
    case 'failed':
      return 'Gagal Kirim';
    case 'refunded':
      return 'Dana Dikembalikan';
  }
}

export function KatalogProdukScreen({
  currentUser,
  emailVerified,
  packages,
  orders,
  vouchers,
  isDark,
  onToggleDarkMode,
  onCreateOrder,
  onQuickGoogleSignIn,
  onQuickEmailLogin,
  onQuickEmailRegister,
  onQuickPasswordReset,
  onResendVerification,
  onCheckVerification,
  onSimulateTripayWebhook,
  onSubmitComplaint,
  onNavigate,
  onLogout,
}: KatalogProdukScreenProps) {
  const [activeTab, setActiveTab] = useState<KatalogTab>('katalog');
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | RobuxTierCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Step 1: Roblox username verification + avatar
  const [usernameInput, setUsernameInput] = useState('');
  const [verifiedRoblox, setVerifiedRoblox] = useState<RobloxUsernameCheck | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);

  // Step 2: Selected Robux package
  const availablePackages = useMemo(() => packages.filter((p) => p.available), [packages]);
  const [selectedPkgId, setSelectedPkgId] = useState<string>(availablePackages[0]?.id ?? 'rbx-100');

  useEffect(() => {
    if (availablePackages.length > 0 && !availablePackages.some((p) => p.id === selectedPkgId)) {
      setSelectedPkgId(availablePackages[0].id);
    }
  }, [availablePackages, selectedPkgId]);

  const selectedPkg = useMemo(
    () => availablePackages.find((p) => p.id === selectedPkgId) ?? availablePackages[0] ?? null,
    [availablePackages, selectedPkgId]
  );

  // Step 3: Delivery method
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethodType>('payout_komunitas');
  const [gamepassInput, setGamepassInput] = useState('');
  const [gamepassCheck, setGamepassCheck] = useState<GamepassCheckResult | null>(null);
  const [gamepassError, setGamepassError] = useState<string | null>(null);

  // Step 4: Voucher & payment channel
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedVoucher, setAppliedVoucher] = useState<VoucherCode | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const isApprovedReseller =
    currentUser?.role === 'reseller' && currentUser?.resellerStatus === 'approved';
  const [paymentChannel, setPaymentChannel] = useState<TripayChannel>('QRIS');
  const [orderError, setOrderError] = useState<string | null>(null);
  const [orderSubmitting, setOrderSubmitting] = useState(false);

  // Guest quick auth modal
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authShowPassword, setAuthShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authModalError, setAuthModalError] = useState<string | null>(null);
  const [authModalInfo, setAuthModalInfo] = useState<string | null>(null);

  // Invoice / Cek Pesanan state
  const [activeInvoiceId, setActiveInvoiceId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [copiedText, setCopiedText] = useState<string | null>(null);
  const [complaintText, setComplaintText] = useState('');

  const resellerLevel = currentUser?.resellerLevel ?? 'Silver';

  const getPackagePrice = (pkg: RobuxPackage) => {
    if (!isApprovedReseller) return pkg.basePrice;
    return resellerLevel === 'Gold' ? pkg.goldPrice : pkg.silverPrice;
  };

  const filteredPackages = useMemo(() => {
    return availablePackages.filter((pkg) => {
      const matchCat = selectedCategory === 'Semua' || pkg.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        pkg.name.toLowerCase().includes(q) ||
        pkg.category.toLowerCase().includes(q) ||
        String(pkg.robuxAmount).includes(q);
      return matchCat && matchSearch;
    });
  }, [availablePackages, selectedCategory, searchQuery]);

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

  const visibleChannels = useMemo(
    () => TRIPAY_CHANNELS.filter((ch) => ch.id !== 'Saldo Dompet' || isApprovedReseller),
    [isApprovedReseller]
  );

  const subtotal = selectedPkg ? getPackagePrice(selectedPkg) : 0;
  const discount = useMemo(() => {
    if (!appliedVoucher || !selectedPkg) return 0;
    if (appliedVoucher.discountType === 'nominal') {
      return Math.min(subtotal, appliedVoucher.discountValue);
    }
    return Math.round((subtotal * appliedVoucher.discountValue) / 100);
  }, [appliedVoucher, selectedPkg, subtotal]);
  const totalPay = Math.max(0, subtotal - discount);

  const handleCheckUsername = async () => {
    if (checkingUsername) return;
    setUsernameError(null);
    setOrderError(null);
    setCheckingUsername(true);
    try {
      const res = await validateRobloxUsernameReal(usernameInput);
      if (!res.ok || !res.result) {
        setVerifiedRoblox(null);
        setUsernameError(res.error ?? 'Username Roblox tidak ditemukan.');
        return;
      }
      setAvatarFailed(false);
      setVerifiedRoblox(res.result);
    } finally {
      setCheckingUsername(false);
    }
  };

  const handleVerifyGamepass = () => {
    if (!selectedPkg) return;
    setGamepassError(null);
    const check = verifyGamepassInput(gamepassInput, selectedPkg.robuxAmount);
    if (!check.ok || !check.result) {
      setGamepassCheck(null);
      setGamepassError(check.error ?? 'Tautan Gamepass tidak valid.');
      return;
    }
    setGamepassCheck(check.result);
  };

  const activePromoVouchers = useMemo(
    () => vouchers.filter((v) => v.active && v.quotaRemaining > 0).slice(0, 3),
    [vouchers]
  );

  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyBannerMsg, setVerifyBannerMsg] = useState<string | null>(null);

  const handleSelectPromoVoucher = (vch: VoucherCode) => {
    setVoucherInput(vch.code);
    setVoucherError(null);
    if (!selectedPkg) return;
    if (subtotal < vch.minOrderRp) {
      setAppliedVoucher(null);
      setVoucherError(
        `Kode ${vch.code} tersalin! Minimal transaksi ${formatRupiah(vch.minOrderRp)} untuk mengaktifkannya.`
      );
      return;
    }
    setAppliedVoucher(vch);
  };

  const handleApplyVoucher = () => {
    if (!selectedPkg) return;
    setVoucherError(null);
    const code = voucherInput.trim().toUpperCase();
    if (!code) {
      setAppliedVoucher(null);
      return;
    }
    const found = vouchers.find((v) => v.code.toUpperCase() === code && v.active);
    if (!found) {
      setAppliedVoucher(null);
      setVoucherError('Kode voucher tidak ditemukan atau sudah tidak berlaku.');
      return;
    }
    if (found.quotaRemaining <= 0) {
      setAppliedVoucher(null);
      setVoucherError('Kuota pemakaian kode voucher ini sudah habis.');
      return;
    }
    if (subtotal < found.minOrderRp) {
      setAppliedVoucher(null);
      setVoucherError(`Minimal transaksi untuk voucher ${found.code} adalah ${formatRupiah(found.minOrderRp)}.`);
      return;
    }
    setAppliedVoucher(found);
  };

  const openGuestAuthModal = (defaultMode: 'login' | 'register' = 'login') => {
    setAuthMode(defaultMode);
    setAuthModalError(null);
    setAuthModalInfo(null);
    setAuthModalOpen(true);
  };

  const handleOrderSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPkg || orderSubmitting) return;
    setOrderError(null);

    if (!currentUser) {
      openGuestAuthModal('login');
      return;
    }

    const cleanInput = usernameInput.trim().replace(/^@/, '').toLowerCase();
    if (!cleanInput) {
      setOrderError('Masukkan username Roblox tujuan terlebih dahulu pada Langkah 1.');
      return;
    }

    let activeCheck = verifiedRoblox;
    const mustReverifyRoblox =
      !activeCheck ||
      activeCheck.username.toLowerCase() !== cleanInput ||
      deliveryMethod === 'payout_komunitas';

    if (mustReverifyRoblox) {
      setCheckingUsername(true);
      const checkRes = await validateRobloxUsernameReal(usernameInput);
      setCheckingUsername(false);
      if (!checkRes.ok || !checkRes.result) {
        setVerifiedRoblox(null);
        setUsernameError(checkRes.error ?? 'Username Roblox tidak valid.');
        setOrderError(checkRes.error ?? 'Mohon cek ulang username Roblox Anda.');
        return;
      }
      setAvatarFailed(false);
      activeCheck = checkRes.result;
      setVerifiedRoblox(activeCheck);
    }

    if (!activeCheck) {
      setOrderError('Mohon cek username Roblox terlebih dahulu pada Langkah 1.');
      return;
    }

    if (deliveryMethod === 'payout_komunitas') {
      const eligibility = validatePayoutCommunityEligibility(activeCheck);
      if (!eligibility.ok) {
        setOrderError(
          eligibility.error ??
            'Akun Roblox belum memenuhi syarat keanggotaan grup untuk metode Payout Komunitas.'
        );
        return;
      }
    }

    let verifiedGp = gamepassCheck ?? undefined;
    if (deliveryMethod === 'gamepass' && !verifiedGp) {
      const check = verifyGamepassInput(gamepassInput, selectedPkg.robuxAmount);
      if (!check.ok || !check.result) {
        setGamepassError(check.error ?? 'Mohon verifikasi tautan Gamepass terlebih dahulu.');
        setOrderError(check.error ?? 'Tautan Gamepass belum terverifikasi.');
        return;
      }
      verifiedGp = check.result;
      setGamepassCheck(verifiedGp);
    }

    setOrderSubmitting(true);
    try {
      const res = await onCreateOrder({
        packageId: selectedPkg.id,
        robloxCheck: activeCheck,
        deliveryMethod,
        gamepassCheck: verifiedGp,
        voucherCode: appliedVoucher?.code,
        paymentChannel,
      });

      if (!res.ok || !res.order) {
        setOrderError(res.error ?? 'Gagal membuat pesanan Robux.');
        return;
      }

      setGamepassInput('');
      setGamepassCheck(null);
      setActiveInvoiceId(res.order.id);
      setActiveTab('cek-pesanan');
    } finally {
      setOrderSubmitting(false);
    }
  };

  const handleQuickAuthEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (authBusy) return;
    setAuthModalError(null);
    setAuthModalInfo(null);
    setAuthBusy(true);
    try {
      const res =
        authMode === 'login'
          ? await onQuickEmailLogin({ email: authEmail, password: authPassword })
          : await onQuickEmailRegister({
              name: authName,
              email: authEmail,
              password: authPassword,
              asReseller: false,
            });
      if (!res.ok) {
        setAuthModalError(res.error ?? 'Gagal memproses akun.');
        return;
      }
      if (res.info) {
        setAuthModalInfo(res.info);
      }
      setAuthModalOpen(false);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleQuickGoogleAuth = async () => {
    if (authBusy) return;
    setAuthModalError(null);
    setAuthModalInfo(null);
    setAuthBusy(true);
    try {
      const res = await onQuickGoogleSignIn();
      if (!res.ok) {
        setAuthModalError(res.error ?? 'Gagal masuk dengan Google.');
        return;
      }
      setAuthModalOpen(false);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleQuickForgotPassword = async () => {
    if (authBusy) return;
    setAuthModalError(null);
    setAuthModalInfo(null);
    setAuthBusy(true);
    try {
      const res = await onQuickPasswordReset(authEmail);
      if (!res.ok) {
        setAuthModalError(res.error ?? 'Gagal mengirim email reset kata sandi.');
      } else {
        setAuthModalInfo(
          'Permintaan reset kata sandi diproses. Cek Inbox atau Spam email Anda (khusus akun yang terdaftar dengan kata sandi).'
        );
      }
    } finally {
      setAuthBusy(false);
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

  const navTabs: { id: KatalogTab; label: string }[] = [
    { id: 'katalog', label: 'Top-Up Robux' },
    { id: 'metode-kirim', label: 'Cara Kirim' },
    { id: 'cek-pesanan', label: 'Cek Pesanan' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 bg-light-surface-container-lowest/95 backdrop-blur border-b border-light-outline-variant/60">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3 sm:gap-8">
          <button
            type="button"
            onClick={() => {
              setActiveTab('katalog');
              setActiveInvoiceId(null);
            }}
            className="flex items-center gap-2 text-left cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-light-primary rounded-sm"
          >
            <BrandLogo className="w-8 h-8 sm:w-9 sm:h-9" />
            <span className="font-display font-bold text-title-md sm:text-title-lg text-light-on-surface tracking-tight">
              Ricen Pedia
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6" aria-label="Navigasi utama">
            {navTabs.map((item) => (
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
                onClick={() => onNavigate('login', { mode: 'login', accountType: 'pelanggan' })}
                className="px-3 sm:px-4 py-1.5 sm:py-2 min-h-9 sm:min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md sm:text-label-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Masuk
              </button>
            ) : currentUser.role === 'reseller' ? (
              <button
                type="button"
                onClick={() => onNavigate('reseller')}
                className="px-3 sm:px-4 py-1.5 sm:py-2 min-h-9 sm:min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md sm:text-label-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <span className="sm:hidden">Reseller</span>
                <span className="hidden sm:inline">Dashboard Reseller</span>
              </button>
            ) : currentUser.role === 'admin' ? (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="px-3 sm:px-4 py-1.5 sm:py-2 min-h-9 sm:min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md sm:text-label-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <span className="sm:hidden">Admin</span>
                <span className="hidden sm:inline">Dashboard Admin</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLogout}
                className="px-3 sm:px-4 py-1.5 sm:py-2 min-h-9 sm:min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary text-light-on-surface font-label text-label-md whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Keluar
              </button>
            )}
          </div>
        </div>

        {/* Mobile Tab Bar */}
        <div className="md:hidden border-t border-light-surface-container px-3 py-1.5 flex items-center gap-2 overflow-x-auto">
          {navTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (item.id !== 'cek-pesanan') setActiveInvoiceId(null);
              }}
              className={`text-label-md font-label whitespace-nowrap shrink-0 px-2.5 py-1.5 rounded-md cursor-pointer ${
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

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-8 flex flex-col gap-5 sm:gap-7">
        {currentUser && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant">
              <div className="flex items-center gap-2 text-body-md min-w-0">
                <span className="material-symbols-outlined text-light-primary text-[18px] shrink-0" aria-hidden="true">
                  verified_user
                </span>
                <span className="font-label text-light-on-surface truncate">{currentUser.name}</span>
                {isApprovedReseller && (
                  <>
                    <span aria-hidden="true" className="text-light-outline">·</span>
                    <span className="font-mono text-mono-md text-light-primary font-semibold tabular-nums whitespace-nowrap">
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

            {!emailVerified && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 rounded-lg bg-warning-container/60 border border-warning/30 text-on-warning-container text-label-md">
                <span>
                  {verifyBannerMsg ??
                    `Verifikasi email (${currentUser.email}) sudah dikirim ke Kotak Masuk / Spam Anda.`}
                </span>
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={async () => {
                      setVerifyBusy(true);
                      const res = await onCheckVerification();
                      setVerifyBusy(false);
                      if (!res.ok) {
                        setVerifyBannerMsg(res.error ?? 'Gagal mengecek status verifikasi.');
                      } else if (!res.verified) {
                        setVerifyBannerMsg('Belum terverifikasi — buka link di email Anda lalu coba lagi.');
                      }
                    }}
                    className="font-label underline cursor-pointer disabled:opacity-60"
                  >
                    Sudah Verifikasi
                  </button>
                  <button
                    type="button"
                    disabled={verifyBusy}
                    onClick={async () => {
                      setVerifyBusy(true);
                      const res = await onResendVerification();
                      setVerifyBusy(false);
                      setVerifyBannerMsg(
                        res.ok
                          ? 'Link verifikasi dikirim ulang! Periksa Inbox atau Spam.'
                          : res.error ?? 'Gagal mengirim ulang link verifikasi.'
                      );
                    }}
                    className="font-label underline cursor-pointer disabled:opacity-60"
                  >
                    Kirim Ulang Link
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'katalog' && (
          <>
            {/* Storefront Hero Banner with User-Provided Roblox Backdrop & Squad Showcase */}
            <section className="relative rounded-xl overflow-hidden border border-light-outline-variant shadow-sm bg-[#0B1220]">
              <img
                src={HERO_ROBLOX_BG_URL}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-50"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#0B1220]/95 via-[#0B1220]/88 to-[#0B1220]/60"
              />
              <div className="relative z-10 p-4 sm:p-6 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-md">
                    <img
                      src={ROBUX_ICON_URL}
                      alt="Ikon Robux Roblox"
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <h1 className="font-display text-title-lg sm:text-headline-md text-white tracking-tight">
                      TOP-UP ROBUX ROBLOX
                    </h1>
                    <p className="font-body text-label-md sm:text-body-md text-slate-200 mt-0.5">
                      Isi ulang Robux aman tanpa kata sandi · QRIS &amp; Virtual Account otomatis
                    </p>
                  </div>
                </div>

                <div className="hidden md:block w-52 lg:w-60 h-28 rounded-xl overflow-hidden border border-white/20 shadow-lg shrink-0">
                  <img
                    src={NOOB_SQUAD_URL}
                    alt="Karakter Roblox Ricen Pedia"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Promo Voucher Strip */}
            {activePromoVouchers.length > 0 && (
              <section aria-label="Kode Promo Robux" className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Kode Promo Aktif
                  </h2>
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Klik untuk langsung pasang di pesanan
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {activePromoVouchers.map((vch, idx) => {
                    const stickerUrl = PROMO_STICKERS[idx % PROMO_STICKERS.length];
                    const isApplied = appliedVoucher?.id === vch.id;
                    return (
                      <div
                        key={vch.id}
                        className={`rounded-xl bg-light-surface-container-lowest border p-3 flex items-center justify-between gap-3 transition-colors ${
                          isApplied
                            ? 'border-light-primary ring-1 ring-light-primary bg-light-surface-variant/30'
                            : 'border-light-outline-variant'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-10 h-10 rounded-lg bg-white border border-light-outline-variant/80 p-1 flex items-center justify-center shrink-0">
                            <img
                              src={stickerUrl}
                              alt=""
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-label-md text-light-primary truncate">
                                {vch.code}
                              </span>
                            </div>
                            <p className="font-label text-label-sm text-light-on-surface truncate">
                              {vch.discountType === 'nominal'
                                ? `Hemat ${formatRupiah(vch.discountValue)}`
                                : `Diskon ${vch.discountValue}%`}
                            </p>
                            <p className="font-body text-label-sm text-light-on-surface-variant truncate">
                              Min. {formatRupiah(vch.minOrderRp)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSelectPromoVoucher(vch)}
                          className={`px-3 py-1.5 min-h-8 rounded-md font-label text-label-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            isApplied
                              ? 'bg-success text-on-success'
                              : 'bg-light-surface-variant text-light-primary hover:bg-light-primary hover:text-light-on-primary'
                          }`}
                        >
                          {isApplied ? 'Terpasang' : 'Pakai Kode'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Two-Column Top-Up Builder Layout (Left: Info & Mitra Promo, Right: 4-Step Order Form) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
              {/* Left Column: Deskripsi + Program Mitra Reseller */}
              <aside className="lg:col-span-5 flex flex-col gap-5 order-2 lg:order-1">
                <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-6 flex flex-col gap-4">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    Cara Top-Up Robux
                  </h2>
                  <ol className="flex flex-col gap-3 text-body-md text-light-on-surface-variant">
                    <li className="flex gap-2.5">
                      <span className="font-mono font-semibold text-light-primary shrink-0">1.</span>
                      <span>Masukkan username Roblox Anda lalu cek profil untuk memastikan akun tujuan sudah benar.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="font-mono font-semibold text-light-primary shrink-0">2.</span>
                      <span>Pilih nominal Robux yang ingin dibeli sesuai kebutuhan Anda.</span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="font-mono font-semibold text-light-primary shrink-0">3.</span>
                      <span>
                        Pilih metode pengiriman: <strong>Payout Komunitas</strong> (wajib gabung grup 14 hari),{' '}
                        <strong>Gamepass</strong> (potongan resmi 30% Roblox, tanpa gabung grup), atau{' '}
                        <strong>Via Username</strong> (tanpa kata sandi &amp; tanpa gabung grup).
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="font-mono font-semibold text-light-primary shrink-0">4.</span>
                      <span>Pilih QRIS atau Virtual Account, lalu selesaikan pembayaran pada invoice Anda.</span>
                    </li>
                  </ol>
                </section>

                {/* Promotional Reseller Benefit Pack (No Wholesale Prices Shown Publicly) */}
                <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-4 sm:p-6 flex flex-col gap-3.5">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-white border border-light-outline-variant/80 p-1 flex items-center justify-center shrink-0">
                      <img
                        src={CROWN_PIXEL_URL}
                        alt=""
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div>
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        Program Mitra Reseller
                      </h2>
                      <p className="font-body text-body-md text-light-on-surface-variant mt-0.5">
                        Ingin jual kembali Robux dengan harga lebih hemat dan proses transaksi cepat?
                      </p>
                    </div>
                  </div>

                  <ul className="flex flex-col gap-2 text-body-md text-light-on-surface-variant pt-1">
                    <li className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-success text-[18px] shrink-0" aria-hidden="true">
                        check_circle
                      </span>
                      <span>Akses tarif khusus mitra Silver &amp; Gold</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-success text-[18px] shrink-0" aria-hidden="true">
                        check_circle
                      </span>
                      <span>Order instan memakai saldo dompet tanpa antre pembayaran manual</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-success text-[18px] shrink-0" aria-hidden="true">
                        check_circle
                      </span>
                      <span>Rekap mutasi saldo &amp; laporan komisi otomatis di dashboard</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-success text-[18px] shrink-0" aria-hidden="true">
                        check_circle
                      </span>
                      <span>Dukungan prioritas untuk pesanan pelanggan toko Anda</span>
                    </li>
                  </ul>

                  <button
                    type="button"
                    onClick={() =>
                      isApprovedReseller
                        ? onNavigate('reseller')
                        : onNavigate('login', { mode: 'register', accountType: 'reseller' })
                    }
                    className="mt-1 w-full min-h-10 px-4 py-2 rounded-md border border-light-primary text-light-primary hover:bg-light-surface-variant font-label text-label-lg cursor-pointer transition-colors"
                  >
                    {isApprovedReseller ? 'Buka Dashboard Reseller' : 'Daftar Mitra Reseller'}
                  </button>
                </section>
              </aside>

              {/* Right Column: Inline 4-Step Order Builder */}
              <form
                onSubmit={(e) => void handleOrderSubmit(e)}
                className="lg:col-span-7 flex flex-col gap-4 sm:gap-5 order-1 lg:order-2"
              >
                {/* Step 1: Username Roblox + Avatar Preview */}
                <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-surface-container bg-light-surface-container-low flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-light-primary text-light-on-primary font-mono text-label-md font-bold flex items-center justify-center shrink-0">
                      1
                    </span>
                    <h2 className="font-headline text-title-md text-light-on-surface">
                      Masukkan Username Roblox
                    </h2>
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col gap-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={usernameInput}
                        onChange={(e) => {
                          setUsernameInput(e.target.value);
                          setUsernameError(null);
                        }}
                        placeholder="Contoh: ricenn01"
                        className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={checkingUsername}
                        onClick={() => void handleCheckUsername()}
                        className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-md whitespace-nowrap cursor-pointer transition-colors"
                      >
                        {checkingUsername ? 'Mengecek...' : 'Cek Username'}
                      </button>
                    </div>

                    {usernameError && (
                      <p className="text-label-md text-light-error">{usernameError}</p>
                    )}

                    {verifiedRoblox && (
                      <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center gap-3">
                        {verifiedRoblox.avatarUrl && !avatarFailed ? (
                          <img
                            src={verifiedRoblox.avatarUrl}
                            alt={`Avatar ${verifiedRoblox.username}`}
                            referrerPolicy="no-referrer"
                            onError={() => setAvatarFailed(true)}
                            className="w-12 h-12 rounded-lg object-cover bg-light-surface-container border border-light-outline-variant shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-light-primary text-light-on-primary font-display font-bold flex items-center justify-center shrink-0">
                            {verifiedRoblox.displayName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-success font-label text-label-sm">
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              check_circle
                            </span>
                            <span>Profil ditemukan</span>
                          </div>
                          <p className="font-label text-title-md text-light-on-surface truncate">
                            {verifiedRoblox.displayName}
                          </p>
                          <p className="font-mono text-label-sm text-light-on-surface-variant truncate">
                            @{verifiedRoblox.username} · UID {verifiedRoblox.robloxUserId}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Step 2: Pilih Nominal Robux */}
                <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-surface-container bg-light-surface-container-low flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-light-primary text-light-on-primary font-mono text-label-md font-bold flex items-center justify-center shrink-0">
                      2
                    </span>
                    <h2 className="font-headline text-title-md text-light-on-surface">
                      Pilih Nominal Robux
                    </h2>
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col gap-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-1 p-1 bg-light-surface-container rounded-lg overflow-x-auto max-w-full">
                        {(['Semua', 'Paket Hemat', 'Paket Populer', 'Paket Sultan'] as const).map(
                          (category) => (
                            <button
                              key={category}
                              type="button"
                              onClick={() => setSelectedCategory(category)}
                              className={`px-2.5 py-1.5 rounded-md font-label text-label-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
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

                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nominal (mis. 800)..."
                        className="w-full sm:w-48 min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {filteredPackages.map((pkg) => {
                        const isSelected = selectedPkg?.id === pkg.id;
                        const activePrice = getPackagePrice(pkg);
                        return (
                          <button
                            key={pkg.id}
                            type="button"
                            onClick={() => {
                              setSelectedPkgId(pkg.id);
                              setGamepassCheck(null);
                              setGamepassError(null);
                            }}
                            className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'border-light-primary bg-light-surface-variant/60 ring-1 ring-light-primary'
                                : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
                            }`}
                          >
                            <div className="min-w-0">
                              <span className="font-headline text-title-md text-light-on-surface block truncate">
                                {pkg.name}
                              </span>
                              <span className="font-mono text-label-md font-semibold text-light-primary tabular-nums block mt-0.5">
                                {formatRupiah(activePrice)}
                              </span>
                            </div>
                            <img
                              src={ROBUX_ICON_URL}
                              alt=""
                              className="w-7 h-7 sm:w-8 sm:h-8 rounded-md object-contain bg-white p-0.5 border border-light-outline-variant/60 shrink-0"
                            />
                          </button>
                        );
                      })}
                    </div>

                    {filteredPackages.length === 0 && (
                      <p className="text-body-md text-light-on-surface-variant text-center py-4">
                        Nominal Robux tidak ditemukan. Coba ubah kategori atau kata kunci pencarian.
                      </p>
                    )}
                  </div>
                </section>

                {/* Step 3: Pilih Metode Pengiriman */}
                <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-surface-container bg-light-surface-container-low flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-light-primary text-light-on-primary font-mono text-label-md font-bold flex items-center justify-center shrink-0">
                      3
                    </span>
                    <h2 className="font-headline text-title-md text-light-on-surface">
                      Pilih Metode Pengiriman
                    </h2>
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col gap-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {Object.values(DELIVERY_METHOD_META).map((method) => (
                        <button
                          key={method.id}
                          type="button"
                          onClick={() => {
                            setDeliveryMethod(method.id);
                            setOrderError(null);
                          }}
                          className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                            deliveryMethod === method.id
                              ? 'border-light-primary bg-light-surface-variant/60 ring-1 ring-light-primary'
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

                    {deliveryMethod === 'payout_komunitas' && (
                      <div className="p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-label text-label-md text-light-on-surface">
                            Syarat Payout Komunitas: Join Grup {PRIMARY_ROBLOX_GROUP_NAME}
                          </span>
                          <a
                            href={PRIMARY_ROBLOX_GROUP_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-label text-label-sm text-light-primary hover:underline inline-flex items-center gap-1"
                          >
                            <span>Gabung Grup</span>
                            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                              open_in_new
                            </span>
                          </a>
                        </div>
                        {verifiedRoblox ? (
                          <div
                            className={`text-label-sm rounded-md p-2.5 ${
                              verifiedRoblox.isGroupMember !== true ||
                              (verifiedRoblox.verificationMode === 'open_cloud' &&
                                !verifiedRoblox.groupEligible)
                                ? 'bg-light-error-container text-light-on-error-container border border-light-error/30'
                                : verifiedRoblox.groupEligible
                                  ? 'bg-light-surface-container-lowest text-success border border-success/30'
                                  : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant'
                            }`}
                          >
                            <p className="font-medium">{formatRobloxGroupStatus(verifiedRoblox)}</p>
                            {verifiedRoblox.isGroupMember !== true && (
                              <a
                                href={PRIMARY_ROBLOX_GROUP_URL}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-label text-label-sm underline mt-1.5"
                              >
                                <span>Gabung Grup {PRIMARY_ROBLOX_GROUP_NAME} Sekarang</span>
                                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                  open_in_new
                                </span>
                              </a>
                            )}
                          </div>
                        ) : (
                          <p className="text-label-sm text-light-on-surface-variant">
                            Akun Roblox wajib sudah bergabung minimal 14 hari di grup sebelum melakukan payout. Cek username pada Langkah 1 untuk memeriksa status grup.
                          </p>
                        )}
                      </div>
                    )}

                    {deliveryMethod === 'gamepass' && selectedPkg && (
                      <div className="p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex flex-col gap-2">
                        <p className="font-body text-label-md text-light-on-surface">
                          Buat Gamepass seharga{' '}
                          <span className="font-mono font-semibold text-light-primary">
                            {calculateGamepassGrossRobux(selectedPkg.robuxAmount)} Robux
                          </span>{' '}
                          agar Anda menerima bersih{' '}
                          <span className="font-mono font-semibold">{selectedPkg.robuxAmount} Robux</span>{' '}
                          setelah potongan resmi 30% dari Roblox.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={gamepassInput}
                            onChange={(e) => {
                              setGamepassInput(e.target.value);
                              setGamepassCheck(null);
                              setGamepassError(null);
                            }}
                            placeholder="https://www.roblox.com/game-pass/882910441"
                            className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyGamepass}
                            className="px-4 py-2 min-h-10 rounded-md border border-light-primary text-light-primary hover:bg-light-surface-variant font-label text-label-md whitespace-nowrap cursor-pointer"
                          >
                            Verifikasi Gamepass
                          </button>
                        </div>
                        {gamepassError && (
                          <p className="text-label-md text-light-error">{gamepassError}</p>
                        )}
                        {gamepassCheck && (
                          <p className="text-label-md text-success">
                            Gamepass ID {gamepassCheck.gamepassId} terverifikasi ({gamepassCheck.detectedPriceRobux} R$).
                          </p>
                        )}
                        <p className="text-label-sm text-light-on-surface-variant">
                          Metode Gamepass tidak perlu bergabung ke grup komunitas.
                        </p>
                      </div>
                    )}

                    {deliveryMethod === 'via_username' && (
                      <div className="p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-label-sm text-light-on-surface-variant">
                        Pengiriman cukup menggunakan username Roblox Anda tanpa kata sandi maupun cookie, dan tidak perlu bergabung ke grup komunitas.
                      </div>
                    )}
                  </div>
                </section>

                {/* Step 4: Voucher, Pembayaran & Konfirmasi */}
                <section className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
                  <div className="px-4 py-3 border-b border-light-surface-container bg-light-surface-container-low flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-md bg-light-primary text-light-on-primary font-mono text-label-md font-bold flex items-center justify-center shrink-0">
                      4
                    </span>
                    <h2 className="font-headline text-title-md text-light-on-surface">
                      Kode Promo &amp; Pembayaran
                    </h2>
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="font-label text-label-md text-light-on-surface">
                        Kode Voucher (Opsional)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={voucherInput}
                          onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                          placeholder="Contoh: RICEN10 atau HEMAT2K"
                          className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md uppercase focus:border-light-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleApplyVoucher}
                          className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary font-label text-label-md cursor-pointer whitespace-nowrap"
                        >
                          Pakai
                        </button>
                      </div>
                      {voucherError && (
                        <p className="text-label-md text-light-error">{voucherError}</p>
                      )}
                      {appliedVoucher && (
                        <p className="text-label-md text-success">
                          Voucher {appliedVoucher.code} aktif · Hemat {formatRupiah(discount)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">
                        Pilih Metode Pembayaran
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {visibleChannels.map((ch) => (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => setPaymentChannel(ch.id)}
                            className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                              paymentChannel === ch.id
                                ? 'border-light-primary bg-light-surface-variant/60 ring-1 ring-light-primary'
                                : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
                            }`}
                          >
                            <span className="font-label text-label-md text-light-on-surface block">
                              {ch.label}
                            </span>
                            <span className="font-body text-label-sm text-light-on-surface-variant block mt-0.5">
                              {ch.id === 'Saldo Dompet' && currentUser
                                ? `Saldo tersedia: ${formatRupiah(currentUser.balance)}`
                                : ch.hint}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {orderError && (
                      <div
                        role="alert"
                        className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2.5 text-body-md flex items-center gap-2"
                      >
                        <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                          error
                        </span>
                        <span>{orderError}</span>
                      </div>
                    )}

                    <div className="pt-3 border-t border-light-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="font-label text-label-sm text-light-on-surface-variant block">
                          {selectedPkg ? selectedPkg.name : 'Pilih paket Robux'}
                          {verifiedRoblox ? ` · @${verifiedRoblox.username}` : ''}
                          {discount > 0 ? ` · Hemat ${formatRupiah(discount)}` : ''}
                        </span>
                        <span className="font-mono text-headline-md text-light-primary font-bold tabular-nums">
                          {formatRupiah(totalPay)}
                        </span>
                      </div>
                      <button
                        type="submit"
                        disabled={orderSubmitting || !selectedPkg}
                        className="px-6 py-2.5 min-h-11 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg whitespace-nowrap cursor-pointer transition-colors"
                      >
                        {orderSubmitting
                          ? 'Memproses Pesanan...'
                          : currentUser
                            ? 'Pesan & Bayar Sekarang'
                            : 'Masuk & Bayar Sekarang'}
                      </button>
                    </div>
                  </div>
                </section>
              </form>
            </div>
          </>
        )}

        {activeTab === 'metode-kirim' && (
          <section className="flex flex-col gap-5">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
                <div className="w-14 h-14 rounded-xl bg-white border border-light-outline-variant/80 p-1.5 flex items-center justify-center shrink-0">
                  <img
                    src={ROBUX_ICON_URL}
                    alt="Robux"
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="flex flex-col gap-1 min-w-0">
                  <h1 className="font-headline text-title-lg sm:text-headline-md text-light-on-surface">
                    Tiga Metode Pengiriman Robux
                  </h1>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Semua metode aman tanpa meminta kata sandi ataupun cookie akun Roblox Anda.
                  </p>
                </div>
              </div>
              <div className="hidden md:block w-44 h-24 rounded-lg overflow-hidden border border-light-outline-variant shrink-0">
                <img
                  src={NOOB_SQUAD_URL}
                  alt="Ilustrasi metode kirim Roblox"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {Object.values(DELIVERY_METHOD_META).map((method, idx) => (
                <div
                  key={method.id}
                  className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-3"
                >
                  <div className="flex flex-col gap-2">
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
                  {method.id === 'payout_komunitas' && (
                    <a
                      href={PRIMARY_ROBLOX_GROUP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline mt-1"
                    >
                      <span>Gabung Grup {PRIMARY_ROBLOX_GROUP_NAME}</span>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        open_in_new
                      </span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {activeTab === 'cek-pesanan' && (
          <section className="flex flex-col gap-5">
            {activeInvoice ? (
              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-3.5 sm:p-6 flex flex-col gap-4 sm:gap-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 sm:pb-4 border-b border-light-surface-container">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setActiveInvoiceId(null)}
                      className="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline cursor-pointer mb-1.5"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        arrow_back
                      </span>
                      <span>Semua Pesanan</span>
                    </button>
                    <h1 className="font-headline text-title-lg sm:text-headline-md text-light-on-surface break-words">
                      Invoice {activeInvoice.id}
                    </h1>
                    <p className="font-body text-label-md sm:text-body-md text-light-on-surface-variant break-words">
                      Ref: <span className="font-mono">{activeInvoice.tripayReference}</span> · {activeInvoice.createdAt}
                    </p>
                  </div>

                  <div className="sm:text-right shrink-0">
                    <span className="font-label text-label-sm text-light-on-surface-variant block">
                      Status Pesanan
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

                {/* Order Progress Steps */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                  {(
                    [
                      { key: 'pending', title: '1. Menunggu Bayar', desc: 'Invoice aktif' },
                      { key: 'paid', title: '2. Pembayaran Masuk', desc: 'Dana diterima' },
                      {
                        key: 'processing',
                        title: '3. Diproses',
                        desc: `Percobaan ${activeInvoice.deliveryQueueAttempts}/${activeInvoice.maxAttempts}`,
                      },
                      {
                        key: 'success',
                        title:
                          activeInvoice.status === 'refunded'
                            ? '4. Refund'
                            : activeInvoice.status === 'failed'
                              ? '4. Gagal'
                              : '4. Terkirim',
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
                        className={`p-2.5 sm:p-3 rounded-lg border ${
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

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
                  {/* Payment Details (QRIS / VA) */}
                  <div className="lg:col-span-6 border border-light-outline-variant rounded-xl p-3 sm:p-5 flex flex-col gap-3.5 sm:gap-4 min-w-0">
                    <h2 className="font-headline text-title-md text-light-on-surface">
                      Rincian Pembayaran
                    </h2>

                    <PaymentInstructionPanel
                      order={activeInvoice}
                      copiedText={copiedText}
                      onCopy={handleCopy}
                    />

                    <dl className="flex flex-col gap-2.5 text-label-md sm:text-body-md pt-1">
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-light-on-surface-variant shrink-0">Saluran</dt>
                        <dd className="text-right font-label text-light-on-surface min-w-0 break-words">
                          {activeInvoice.paymentChannel}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-light-on-surface-variant shrink-0">Batas Waktu</dt>
                        <dd className="text-right font-mono text-light-on-surface-variant min-w-0 break-words">
                          {activeInvoice.expiresAt}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-light-on-surface-variant shrink-0">Subtotal</dt>
                        <dd className="text-right font-mono tabular-nums">
                          {formatRupiah(activeInvoice.subtotalPrice)}
                        </dd>
                      </div>
                      {activeInvoice.discountAmount > 0 && (
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-light-on-surface-variant shrink-0">
                            Voucher ({activeInvoice.voucherCode})
                          </dt>
                          <dd className="text-right font-mono text-success tabular-nums">
                            -{formatRupiah(activeInvoice.discountAmount)}
                          </dd>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-light-surface-container">
                        <dt className="font-label text-light-on-surface shrink-0">Total Bayar</dt>
                        <dd className="text-right font-mono text-title-md font-bold text-light-primary tabular-nums">
                          {formatRupiah(activeInvoice.totalPaid)}
                        </dd>
                      </div>
                    </dl>

                    {activeInvoice.status === 'pending' && (
                      <div className="pt-1 flex flex-col gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSimulateTripayWebhook(activeInvoice.id)}
                          className="w-full py-2.5 px-4 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md cursor-pointer"
                        >
                          Konfirmasi Pembayaran (Simulasi)
                        </button>
                        <p className="text-label-sm text-light-on-surface-variant text-center">
                          Mengubah status pesanan dari menunggu bayar menjadi sedang diproses / selesai.
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Delivery Info & Complaint */}
                  <div className="lg:col-span-6 border border-light-outline-variant rounded-xl p-3 sm:p-5 flex flex-col gap-4 justify-between min-w-0">
                    <div className="flex flex-col gap-3">
                      <h2 className="font-headline text-title-md text-light-on-surface">
                        Detail Pengiriman Robux
                      </h2>
                      <dl className="flex flex-col gap-2.5 text-label-md sm:text-body-md">
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-light-on-surface-variant shrink-0">Username Roblox</dt>
                          <dd className="text-right font-mono text-light-on-surface min-w-0 break-all">
                            @{activeInvoice.robloxUsername} (ID {activeInvoice.robloxUserId})
                          </dd>
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-light-on-surface-variant shrink-0">Nominal Robux</dt>
                          <dd className="text-right font-mono font-semibold text-light-primary tabular-nums">
                            {formatRobux(activeInvoice.robuxAmount)}
                          </dd>
                        </div>
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-light-on-surface-variant shrink-0">Metode Kirim</dt>
                          <dd className="text-right font-label text-light-on-surface">
                            {DELIVERY_METHOD_META[activeInvoice.deliveryMethod].shortLabel}
                          </dd>
                        </div>
                        {activeInvoice.gamepassCheck && (
                          <div className="flex items-start justify-between gap-3">
                            <dt className="text-light-on-surface-variant shrink-0">Gamepass</dt>
                            <dd className="text-right font-mono text-label-md text-success min-w-0 break-words">
                              ID {activeInvoice.gamepassCheck.gamepassId} ({activeInvoice.gamepassCheck.detectedPriceRobux} R$)
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>

                    <div className="pt-4 border-t border-light-surface-container">
                      <h3 className="font-label text-label-md text-light-on-surface mb-2">
                        Ajukan Kendala Pesanan
                      </h3>
                      {activeInvoice.complaint ? (
                        <div className="p-3 rounded-lg bg-warning-container text-on-warning-container text-body-md">
                          <p className="font-label text-label-md">
                            Laporan ({activeInvoice.complaint.status}) · {activeInvoice.complaint.submittedAt}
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
                            className="flex-1 min-w-0 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary font-label text-label-md cursor-pointer whitespace-nowrap shrink-0"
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
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
                  <div>
                    <h1 className="font-headline text-title-lg sm:text-headline-md text-light-on-surface">
                      Cek Invoice &amp; Status Pesanan
                    </h1>
                    <p className="font-body text-body-md text-light-on-surface-variant">
                      Klik salah satu pesanan untuk melihat kode bayar atau perkembangan pengiriman Robux Anda.
                    </p>
                  </div>
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari ID Pesanan atau Username Roblox..."
                    className="w-full sm:w-80 min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                  />
                </div>

                {!currentUser ? (
                  <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-6 sm:p-8 text-center flex flex-col items-center gap-3.5">
                    <span className="material-symbols-outlined text-[40px] text-light-primary" aria-hidden="true">
                      receipt_long
                    </span>
                    <div className="max-w-md flex flex-col gap-1">
                      <h2 className="font-headline text-title-lg text-light-on-surface">
                        Masuk untuk Melihat Pesanan Anda
                      </h2>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        Silakan masuk menggunakan akun Email atau Google Anda untuk melihat riwayat invoice dan status pengiriman Robux.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openGuestAuthModal('login')}
                      className="px-5 py-2.5 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg cursor-pointer"
                    >
                      Masuk dengan Email / Google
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
                                  {statusLabel(order.status)}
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
                          {filteredOrders.length === 0 && (
                            <tr>
                              <td colSpan={7} className="py-8 px-4 text-center text-body-md text-light-on-surface-variant">
                                Belum ada riwayat pesanan yang cocok.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </main>

      <footer className="border-t border-light-outline-variant/60 bg-light-surface-container-lowest py-5 sm:py-6">
        <div className="max-w-[1200px] mx-auto px-3 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-body-md text-light-on-surface-variant">
          <p>© 2026 Ricen Pedia · Top-Up Robux Roblox.</p>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button type="button" onClick={() => setActiveTab('katalog')} className="hover:text-light-primary cursor-pointer">
              Top-Up Robux
            </button>
            <button type="button" onClick={() => setActiveTab('metode-kirim')} className="hover:text-light-primary cursor-pointer">
              Cara Kirim
            </button>
            <button
              type="button"
              onClick={() => onNavigate('login', { mode: 'register', accountType: 'reseller' })}
              className="hover:text-light-primary cursor-pointer"
            >
              Daftar Mitra Reseller
            </button>
          </div>
        </div>
      </footer>

      {/* Guest Quick Auth Modal (Email/Password + Google) */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-auth-title"
        >
          <div className="w-full max-w-[420px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg overflow-hidden my-auto">
            <div className="px-4 sm:px-5 py-3.5 border-b border-light-surface-container flex items-center justify-between">
              <h2 id="quick-auth-title" className="font-headline text-title-md text-light-on-surface">
                {authMode === 'login' ? 'Masuk untuk Melanjutkan Pesanan' : 'Daftar Akun Pelanggan'}
              </h2>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                aria-label="Tutup"
                className="w-9 h-9 rounded-md hover:bg-light-surface-container-low flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-light-surface-container">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthModalError(null);
                  }}
                  className={`py-1.5 rounded-md font-label text-label-md cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthModalError(null);
                  }}
                  className={`py-1.5 rounded-md font-label text-label-md cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                      : 'text-light-on-surface-variant'
                  }`}
                >
                  Daftar Baru
                </button>
              </div>

              {authModalError && (
                <div
                  role="alert"
                  className="rounded-md bg-light-error-container text-light-on-error-container px-3 py-2 text-label-md"
                >
                  {authModalError}
                </div>
              )}

              {authModalInfo && (
                <div
                  role="status"
                  className="rounded-md bg-success-container text-on-success-container px-3 py-2 text-label-md"
                >
                  {authModalInfo}
                </div>
              )}

              <form onSubmit={(e) => void handleQuickAuthEmailSubmit(e)} className="flex flex-col gap-3">
                {authMode === 'register' && (
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-light-on-surface">Nama Lengkap</span>
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="Nama Anda"
                      className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                    />
                  </label>
                )}

                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">Alamat Email</span>
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface">Kata Sandi</span>
                    {authMode === 'login' && (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleQuickForgotPassword()}
                        className="font-label text-label-sm text-light-primary hover:underline cursor-pointer disabled:opacity-60"
                      >
                        Lupa kata sandi?
                      </button>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type={authShowPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Minimal 6 karakter"
                      className="w-full min-h-10 pl-3 pr-10 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setAuthShowPassword((p) => !p)}
                      aria-label="Tampilkan atau sembunyikan kata sandi"
                      className="absolute right-2 p-1 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        {authShowPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                {authMode === 'register' && (
                  <p className="text-label-sm text-light-on-surface-variant">
                    Akun pelanggan langsung aktif setelah daftar tanpa menunggu persetujuan admin.
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full min-h-10 px-4 py-2 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg cursor-pointer transition-colors"
                >
                  {authBusy
                    ? 'Memproses...'
                    : authMode === 'login'
                      ? 'Masuk dengan Email'
                      : 'Daftar & Lanjutkan'}
                </button>
              </form>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-light-outline-variant/60" />
                <span className="font-label text-label-sm text-light-on-surface-variant">atau</span>
                <div className="h-px flex-1 bg-light-outline-variant/60" />
              </div>

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleQuickGoogleAuth()}
                className="w-full min-h-10 px-4 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary disabled:opacity-60 font-label text-label-md text-light-on-surface flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Masuk dengan Google</span>
              </button>

              <p className="text-center font-body text-label-sm text-light-on-surface-variant">
                Ingin daftar sebagai mitra reseller?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthModalOpen(false);
                    onNavigate('login', { mode: 'register', accountType: 'reseller' });
                  }}
                  className="font-label text-light-primary hover:underline cursor-pointer"
                >
                  Daftar Mitra Reseller
                </button>
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
