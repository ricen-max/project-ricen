import { useMemo, useState, type FormEvent } from 'react';
import {
  DELIVERY_METHOD_META,
  PRIMARY_ROBLOX_GROUP_NAME,
  PRIMARY_ROBLOX_GROUP_URL,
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
  OrderStatus,
  RobloxUsernameCheck,
  RobuxOrder,
  RobuxPackage,
  TripayChannel,
  UserAccount,
  WalletMutation,
} from '../types/ricen';
import { BrandLogo } from './BrandLogo';
import { ThemeToggleButton } from './ThemeToggleButton';

interface DashboardResellerScreenProps {
  currentUser: UserAccount;
  packages: RobuxPackage[];
  orders: RobuxOrder[];
  mutations: WalletMutation[];
  isDark: boolean;
  onToggleDarkMode: () => void;
  onCreateOrder: (payload: {
    packageId: string;
    robloxCheck: RobloxUsernameCheck;
    deliveryMethod: DeliveryMethodType;
    gamepassCheck?: GamepassCheckResult;
    paymentChannel: TripayChannel;
  }) => Promise<{ ok: boolean; error?: string; order?: RobuxOrder }>;
  onDepositSaldo: (amount: number, channel: string) => void;
  onNavigate: (screen: ActiveScreen) => void;
  onLogout: () => void;
}

type ResellerTab = 'ringkasan' | 'order-saldo' | 'daftar-harga' | 'mutasi';

export function DashboardResellerScreen({
  currentUser,
  packages,
  orders,
  mutations,
  isDark,
  onToggleDarkMode,
  onCreateOrder,
  onDepositSaldo,
  onNavigate,
  onLogout,
}: DashboardResellerScreenProps) {
  const [activeTab, setActiveTab] = useState<ResellerTab>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Deposit modal state
  const [depositOpen, setDepositOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState(500000);
  const [depositChannel, setDepositChannel] = useState('Tripay BCA Virtual Account');

  // Order dengan Saldo state
  const availablePackages = packages.filter((p) => p.available);
  const [selectedPkgId, setSelectedPkgId] = useState(availablePackages[0]?.id ?? 'rbx-100');
  const activePkg = availablePackages.find((p) => p.id === selectedPkgId) ?? availablePackages[0];
  const [robloxInput, setRobloxInput] = useState('');
  const [robloxCheck, setRobloxCheck] = useState<RobloxUsernameCheck | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [checkingRoblox, setCheckingRoblox] = useState(false);
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethodType>('payout_komunitas');
  const [gamepassInput, setGamepassInput] = useState('');
  const [gamepassCheck, setGamepassCheck] = useState<GamepassCheckResult | null>(null);
  const [orderFeedback, setOrderFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Filters
  const [orderStatusFilter, setOrderStatusFilter] = useState<'Semua' | OrderStatus>('Semua');
  const [mutationFilter, setMutationFilter] = useState<'Semua' | WalletMutation['type']>('Semua');

  const level = currentUser.resellerLevel ?? 'Silver';
  const getResellerPrice = (pkg: RobuxPackage) =>
    level === 'Gold' ? pkg.goldPrice : pkg.silverPrice;

  const resellerOrders = useMemo(
    () => orders.filter((o) => o.userId === currentUser.id),
    [orders, currentUser.id]
  );

  const userMutations = useMemo(
    () => mutations.filter((m) => m.userId === currentUser.id),
    [mutations, currentUser.id]
  );

  const totalCommission = useMemo(
    () =>
      resellerOrders
        .filter((o) => o.status === 'success')
        .reduce((acc, o) => acc + o.resellerCommission, 0),
    [resellerOrders]
  );

  const successOrdersCount = useMemo(
    () => resellerOrders.filter((o) => o.status === 'success').length,
    [resellerOrders]
  );

  const filteredOrders = useMemo(() => {
    return resellerOrders.filter(
      (o) => orderStatusFilter === 'Semua' || o.status === orderStatusFilter
    );
  }, [resellerOrders, orderStatusFilter]);

  const filteredMutations = useMemo(() => {
    return userMutations.filter(
      (m) => mutationFilter === 'Semua' || m.type === mutationFilter
    );
  }, [userMutations, mutationFilter]);

  const handleValidateUsername = async () => {
    if (checkingRoblox) return;
    setOrderFeedback(null);
    setCheckingRoblox(true);
    try {
      const res = await validateRobloxUsernameReal(robloxInput);
      if (!res.ok || !res.result) {
        setRobloxCheck(null);
        setOrderFeedback({
          type: 'error',
          message: res.error ?? 'Username Roblox tidak ditemukan.',
        });
        return;
      }
      setAvatarFailed(false);
      setRobloxCheck(res.result);
    } finally {
      setCheckingRoblox(false);
    }
  };

  const handleValidateGamepass = () => {
    if (!activePkg) return;
    setOrderFeedback(null);
    const check = verifyGamepassInput(gamepassInput, activePkg.robuxAmount);
    if (!check.ok || !check.result) {
      setGamepassCheck(null);
      setOrderFeedback({
        type: 'error',
        message: check.error ?? 'Tautan Gamepass tidak valid.',
      });
      return;
    }
    setGamepassCheck(check.result);
  };

  const handleInstantOrderSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePkg || checkingRoblox) return;
    setOrderFeedback(null);

    const cleanInput = robloxInput.trim().replace(/^@/, '').toLowerCase();
    if (!cleanInput) {
      setOrderFeedback({
        type: 'error',
        message: 'Masukkan username Roblox tujuan terlebih dahulu.',
      });
      return;
    }

    let verifiedUser = robloxCheck;
    const mustReverifyRoblox =
      !verifiedUser ||
      verifiedUser.username.toLowerCase() !== cleanInput ||
      deliveryMethod === 'payout_komunitas';

    if (mustReverifyRoblox) {
      setCheckingRoblox(true);
      const checkRes = await validateRobloxUsernameReal(robloxInput);
      setCheckingRoblox(false);
      if (!checkRes.ok || !checkRes.result) {
        setRobloxCheck(null);
        setOrderFeedback({
          type: 'error',
          message: checkRes.error ?? 'Mohon validasi Username Roblox tujuan sebelum memesan.',
        });
        return;
      }
      setAvatarFailed(false);
      verifiedUser = checkRes.result;
      setRobloxCheck(verifiedUser);
    }

    if (!verifiedUser) {
      setOrderFeedback({
        type: 'error',
        message: 'Mohon validasi Username Roblox tujuan sebelum memesan.',
      });
      return;
    }

    if (deliveryMethod === 'payout_komunitas') {
      const eligibility = validatePayoutCommunityEligibility(verifiedUser);
      if (!eligibility.ok) {
        setOrderFeedback({
          type: 'error',
          message:
            eligibility.error ??
            'Akun Roblox belum memenuhi syarat keanggotaan grup untuk metode Payout Komunitas.',
        });
        return;
      }
    }

    let verifiedGp = gamepassCheck ?? undefined;
    if (deliveryMethod === 'gamepass' && !verifiedGp) {
      const check = verifyGamepassInput(gamepassInput, activePkg.robuxAmount);
      if (!check.ok || !check.result) {
        setOrderFeedback({
          type: 'error',
          message: check.error ?? 'Verifikasi tautan Gamepass terlebih dahulu.',
        });
        return;
      }
      verifiedGp = check.result;
      setGamepassCheck(verifiedGp);
    }

    const res = await onCreateOrder({
      packageId: activePkg.id,
      robloxCheck: verifiedUser,
      deliveryMethod,
      gamepassCheck: verifiedGp,
      paymentChannel: 'Saldo Dompet',
    });

    if (!res.ok || !res.order) {
      setOrderFeedback({
        type: 'error',
        message: res.error ?? 'Gagal memproses Order dengan Saldo.',
      });
      return;
    }

    setRobloxInput('');
    setRobloxCheck(null);
    setGamepassInput('');
    setGamepassCheck(null);
    setOrderFeedback({
      type: 'success',
      message: `Order ${res.order.id} (${res.order.packageName}) ke @${res.order.robloxUsername} berstatus ${res.order.status}.`,
    });
  };

  const handleDepositSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (depositAmount < 10000) return;
    onDepositSaldo(depositAmount, depositChannel);
    setDepositOpen(false);
  };

  const handleExportCsv = () => {
    const header = 'Paket Robux,Jumlah R$,Harga Publik,Harga Silver,Harga Gold,Komisi Level Aktif\n';
    const rows = packages
      .map((pkg) => {
        const myPrice = getResellerPrice(pkg);
        const comm = pkg.basePrice - myPrice;
        return `"${pkg.name}",${pkg.robuxAmount},${pkg.basePrice},${pkg.silverPrice},${pkg.goldPrice},${comm}`;
      })
      .join('\n');

    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'daftar-harga-robux-reseller.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const navItems: { id: ResellerTab; label: string; icon: string }[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: 'dashboard' },
    { id: 'order-saldo', label: 'Order dengan Saldo', icon: 'bolt' },
    { id: 'daftar-harga', label: 'Harga Level', icon: 'sell' },
    { id: 'mutasi', label: 'Mutasi & Komisi', icon: 'receipt_long' },
  ];

  const tabTitles: Record<ResellerTab, string> = {
    ringkasan: 'Ringkasan Mitra Reseller',
    'order-saldo': 'Order Robux Instan dengan Saldo',
    'daftar-harga': 'Daftar Harga Level Silver & Gold',
    mutasi: 'Riwayat Mutasi Saldo & Laporan Komisi',
  };

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between bg-light-surface-container-lowest border-r border-light-outline-variant p-gutter-md">
        <div className="flex flex-col gap-gutter-lg">
          <div className="flex items-center gap-gutter-sm px-2 py-1">
            <BrandLogo className="w-9 h-9" />
            <div>
              <span className="font-display font-bold text-title-md text-light-on-surface block leading-tight">
                Ricen Pedia
              </span>
              <span className="font-label text-label-sm text-light-primary">
                Reseller {level}
              </span>
            </div>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Menu Reseller">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-10 rounded-md font-label text-label-md transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === item.id
                    ? 'bg-light-surface-variant text-light-primary'
                    : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="pt-gutter-md border-t border-light-surface-container flex flex-col gap-1">
            <button
              type="button"
              onClick={() => onNavigate('katalog')}
              className="w-full flex items-center gap-3 px-3 py-2 min-h-10 rounded-md font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface cursor-pointer whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                storefront
              </span>
              <span>Katalog Robux Publik</span>
            </button>
          </div>
        </div>

        <div className="pt-gutter-md border-t border-light-surface-container flex flex-col gap-gutter-sm px-2">
          <div>
            <p className="font-label text-label-md text-light-on-surface truncate">
              {currentUser.name}
            </p>
            <p className="font-body text-label-sm text-light-on-surface-variant truncate">
              Level {level} · {currentUser.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full min-h-9 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary font-label text-label-md text-light-on-surface cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Menu navigasi reseller"
              className="lg:hidden w-10 h-10 rounded-md border border-light-outline-variant flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                menu
              </span>
            </button>
            <div className="flex items-center gap-2 text-body-md truncate">
              <span className="text-light-on-surface-variant hidden sm:inline">Reseller</span>
              <span className="text-light-outline hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-headline text-title-md text-light-on-surface truncate">
                {tabTitles[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggleButton isDark={isDark} onToggle={onToggleDarkMode} compact />
            <button
              type="button"
              onClick={() => setDepositOpen(true)}
              className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Deposit Saldo
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-light-surface-container-lowest border-b border-light-outline-variant p-gutter-md flex flex-col gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-md font-label text-label-md text-left cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-light-surface-variant text-light-primary'
                    : 'text-light-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
            <div className="pt-3 mt-2 border-t border-light-surface-container flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigate('katalog');
                }}
                className="inline-flex items-center gap-1.5 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-md text-light-primary cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  storefront
                </span>
                <span>Katalog Robux</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="inline-flex items-center gap-1.5 min-h-10 px-3 py-2 rounded-md border border-light-error/40 bg-light-error-container/40 font-label text-label-md text-light-error cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  logout
                </span>
                <span>Keluar Akun</span>
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-gutter-lg max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-lg">
          {/* KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Metrik Reseller">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Saldo Dompet Mitra
              </span>
              <span className="font-mono text-headline-md text-light-primary font-bold tabular-nums">
                {formatRupiah(currentUser.balance)}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Siap pakai untuk Order dengan Saldo
              </span>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Level Kemitraan
              </span>
              <span className="font-headline text-headline-md text-light-on-surface font-bold">
                Level {level}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Tarif grosir khusus {level} aktif
              </span>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Akumulasi Komisi
              </span>
              <span className="font-mono text-headline-md text-success font-bold tabular-nums">
                {formatRupiah(totalCommission)}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Selisih harga jual standar
              </span>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Order Robux Selesai
              </span>
              <span className="font-mono text-headline-md text-light-on-surface font-bold tabular-nums">
                {successOrdersCount} / {resellerOrders.length}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Total pesanan mitra Anda
              </span>
            </div>
          </section>

          {activeTab === 'ringkasan' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container flex items-center justify-between">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Pesanan Robux Terbaru
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('order-saldo')}
                    className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
                  >
                    + Order dengan Saldo
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-surface-container bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                        <th className="py-2.5 px-4 font-label">ID</th>
                        <th className="py-2.5 px-4 font-label">Username &amp; Paket</th>
                        <th className="py-2.5 px-4 font-label text-right">Harga Mitra</th>
                        <th className="py-2.5 px-4 font-label">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-surface-container text-body-md">
                      {resellerOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-light-surface-container-low/50">
                          <td className="py-2.5 px-4 font-mono text-mono-md whitespace-nowrap">
                            {o.id}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="font-label text-light-on-surface">
                              @{o.robloxUsername} · {o.packageName}
                            </div>
                            <div className="text-label-sm text-light-on-surface-variant">
                              {DELIVERY_METHOD_META[o.deliveryMethod].shortLabel}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-mono-md text-right tabular-nums whitespace-nowrap">
                            {formatRupiah(o.totalPaid)}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap font-label text-label-md">
                            <span
                              className={
                                o.status === 'success'
                                  ? 'text-success'
                                  : o.status === 'failed'
                                    ? 'text-light-error'
                                    : o.status === 'refunded'
                                      ? 'text-light-primary'
                                      : 'text-warning'
                              }
                            >
                              {o.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Mutasi Saldo Terakhir
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('mutasi')}
                    className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
                  >
                    Semua Mutasi
                  </button>
                </div>

                <div className="divide-y divide-light-surface-container">
                  {userMutations.slice(0, 5).map((mut) => (
                    <div key={mut.id} className="py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-label text-label-md text-light-on-surface truncate">
                          {mut.description}
                        </p>
                        <p className="font-body text-label-sm text-light-on-surface-variant">
                          {mut.createdAt} · {mut.type}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-mono-md font-semibold tabular-nums whitespace-nowrap ${
                          mut.amount >= 0 ? 'text-success' : 'text-light-on-surface'
                        }`}
                      >
                        {mut.amount >= 0 ? `+${formatRupiah(mut.amount)}` : formatRupiah(mut.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'order-saldo' && activePkg && (
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl max-w-3xl">
              <h2 className="font-headline text-title-lg text-light-on-surface mb-1">
                Order Robux Instan dengan Saldo Dompet
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant mb-gutter-lg">
                Tanpa checkout manual Tripay. Saldo langsung terpotong sesuai harga level {level} dan komisi otomatis tercatat.
              </p>

              {orderFeedback && (
                <div
                  role="status"
                  className={`mb-gutter-md rounded-md px-gutter-md py-gutter-sm text-body-md flex items-center gap-2 ${
                    orderFeedback.type === 'success'
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-error-container text-light-on-error-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {orderFeedback.type === 'success' ? 'check_circle' : 'error'}
                  </span>
                  <span>{orderFeedback.message}</span>
                </div>
              )}

              <form onSubmit={handleInstantOrderSubmit} className="flex flex-col gap-gutter-md">
                {/* 1. Username Roblox */}
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    1. Username Roblox Pembeli (Tanpa Password/Cookie)
                  </span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={robloxInput}
                      onChange={(e) => setRobloxInput(e.target.value)}
                      placeholder="Masukkan username Roblox asli"
                      className="flex-1 min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={checkingRoblox}
                      onClick={() => void handleValidateUsername()}
                      className="px-4 py-2 min-h-10 rounded-md border border-light-primary text-light-primary hover:bg-light-surface-variant disabled:opacity-60 font-label text-label-md whitespace-nowrap cursor-pointer"
                    >
                      {checkingRoblox ? 'Mengecek...' : 'Cek Username'}
                    </button>
                  </div>
                  {robloxCheck && (
                    <div className="mt-1 p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center gap-3">
                      {robloxCheck.avatarUrl && !avatarFailed ? (
                        <img
                          src={robloxCheck.avatarUrl}
                          alt={`Avatar ${robloxCheck.username}`}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarFailed(true)}
                          className="w-11 h-11 rounded-lg object-cover bg-light-surface-container border border-light-outline-variant shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-lg bg-light-primary text-light-on-primary font-display font-bold flex items-center justify-center shrink-0">
                          {robloxCheck.displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-label text-label-sm text-success">Profil ditemukan</p>
                        <p className="font-label text-label-md text-light-on-surface truncate">
                          {robloxCheck.displayName} (@{robloxCheck.username})
                        </p>
                        <p className="font-mono text-label-sm text-light-on-surface-variant">
                          UID {robloxCheck.robloxUserId}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Pilih Nominal Robux */}
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    2. Pilih Nominal Robux (Tarif Level {level})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {availablePackages.map((pkg) => {
                      const myPrice = getResellerPrice(pkg);
                      const commission = pkg.basePrice - myPrice;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => {
                            setSelectedPkgId(pkg.id);
                            setGamepassCheck(null);
                          }}
                          className={`p-3 rounded-lg border text-left cursor-pointer flex items-center justify-between gap-2 ${
                            selectedPkgId === pkg.id
                              ? 'border-light-primary bg-light-surface-variant/60'
                              : 'border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary'
                          }`}
                        >
                          <div>
                            <span className="font-label text-label-md text-light-on-surface block">
                              {pkg.name}
                            </span>
                            <span className="font-body text-label-sm text-success">
                              Komisi +{formatRupiah(commission)}
                            </span>
                          </div>
                          <span className="font-mono text-mono-md font-semibold text-light-primary tabular-nums">
                            {formatRupiah(myPrice)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Metode Pengiriman */}
                <div className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    3. Metode Pengiriman Robux
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(Object.values(DELIVERY_METHOD_META)).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setDeliveryMethod(m.id)}
                        className={`p-3 rounded-lg border text-left cursor-pointer ${
                          deliveryMethod === m.id
                            ? 'border-light-primary bg-light-surface-variant/60'
                            : 'border-light-outline-variant bg-light-surface-container-lowest'
                        }`}
                      >
                        <span className="font-label text-label-md text-light-on-surface block">
                          {m.shortLabel}
                        </span>
                        <span className="font-body text-label-sm text-light-on-surface-variant">
                          {m.speed}
                        </span>
                      </button>
                    ))}
                  </div>

                  {deliveryMethod === 'payout_komunitas' && (
                    <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2 mt-1">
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
                      {robloxCheck ? (
                        <div
                          className={`text-label-sm rounded-md p-2.5 ${
                            robloxCheck.isGroupMember !== true ||
                            (robloxCheck.verificationMode === 'open_cloud' &&
                              !robloxCheck.groupEligible)
                              ? 'bg-light-error-container text-light-on-error-container border border-light-error/30'
                              : robloxCheck.groupEligible
                                ? 'bg-light-surface-container-lowest text-success border border-success/30'
                                : 'bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant'
                          }`}
                        >
                          <p className="font-medium">{formatRobloxGroupStatus(robloxCheck)}</p>
                          {robloxCheck.isGroupMember !== true && (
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
                          Pastikan akun pembeli sudah bergabung minimal 14 hari di grup sebelum melakukan payout.
                        </p>
                      )}
                    </div>
                  )}

                  {deliveryMethod === 'gamepass' && (
                    <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-2 mt-1">
                      <p className="text-label-md text-light-on-surface">
                        Nominal Gamepass kotor (mengikuti pajak resmi 30% Roblox):{' '}
                        <span className="font-mono font-semibold text-light-primary">
                          {calculateGamepassGrossRobux(activePkg.robuxAmount)} R$
                        </span>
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
                          onClick={handleValidateGamepass}
                          className="px-4 py-2 min-h-10 rounded-md border border-light-primary text-light-primary font-label text-label-md whitespace-nowrap cursor-pointer"
                        >
                          Verifikasi Gamepass
                        </button>
                      </div>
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
                    <div className="p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-label-sm text-light-on-surface-variant mt-1">
                      Tanpa kata sandi maupun cookie akun Roblox, dan tidak perlu bergabung ke grup komunitas.
                    </div>
                  )}
                </div>

                <div className="pt-gutter-md border-t border-light-surface-container flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className="font-label text-label-md text-light-on-surface-variant block">
                      Potong Saldo Dompet
                    </span>
                    <span className="font-mono text-headline-md text-light-primary font-bold tabular-nums">
                      {formatRupiah(getResellerPrice(activePkg))}
                    </span>
                  </div>
                  <button
                    type="submit"
                    className="px-6 py-2.5 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg cursor-pointer"
                  >
                    Order Sekarang dengan Saldo
                  </button>
                </div>
              </form>
            </section>
          )}

          {activeTab === 'daftar-harga' && (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-4">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Perbandingan harga Robux untuk Pelanggan Umum, Reseller Silver, dan Reseller Gold.
                </p>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary font-label text-label-md inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    download
                  </span>
                  <span>Unduh CSV Harga</span>
                </button>
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                        <th className="py-3 px-4 font-label">Nominal Robux</th>
                        <th className="py-3 px-4 font-label text-right">Gamepass (+30%)</th>
                        <th className="py-3 px-4 font-label text-right">Harga Publik</th>
                        <th className="py-3 px-4 font-label text-right">Level Silver</th>
                        <th className="py-3 px-4 font-label text-right">Level Gold</th>
                        <th className="py-3 px-4 font-label text-right">Komisi Anda ({level})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-surface-container text-body-md">
                      {packages.map((pkg) => {
                        const myPrice = getResellerPrice(pkg);
                        return (
                          <tr key={pkg.id} className="hover:bg-light-surface-container-low/60">
                            <td className="py-3 px-4 font-label text-light-on-surface">
                              {pkg.name}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-mono-md tabular-nums">
                              {formatRobux(calculateGamepassGrossRobux(pkg.robuxAmount))}
                            </td>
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
                              +{formatRupiah(pkg.basePrice - myPrice)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'mutasi' && (
            <section className="flex flex-col gap-gutter-lg">
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Mutasi Dompet &amp; Komisi
                  </h2>
                  <div className="flex items-center gap-1 p-1 bg-light-surface-container rounded-lg">
                    {(['Semua', 'Deposit', 'Order Saldo', 'Komisi', 'Refund'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setMutationFilter(t)}
                        className={`px-3 py-1 rounded-md font-label text-label-md cursor-pointer whitespace-nowrap ${
                          mutationFilter === t
                            ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                          <th className="py-3 px-4 font-label">ID Mutasi</th>
                          <th className="py-3 px-4 font-label">Waktu</th>
                          <th className="py-3 px-4 font-label">Jenis &amp; Keterangan</th>
                          <th className="py-3 px-4 font-label text-right">Nominal</th>
                          <th className="py-3 px-4 font-label text-right">Saldo Akhir</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-surface-container text-body-md">
                        {filteredMutations.map((mut) => (
                          <tr key={mut.id}>
                            <td className="py-2.5 px-4 font-mono text-mono-md whitespace-nowrap">
                              {mut.id}
                            </td>
                            <td className="py-2.5 px-4 text-light-on-surface-variant whitespace-nowrap">
                              {mut.createdAt}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-label text-light-on-surface">{mut.type}</div>
                              <div className="text-label-sm text-light-on-surface-variant">
                                {mut.description}
                              </div>
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right font-mono text-mono-md font-semibold tabular-nums whitespace-nowrap ${
                                mut.amount >= 0 ? 'text-success' : 'text-light-on-surface'
                              }`}
                            >
                              {mut.amount >= 0 ? `+${formatRupiah(mut.amount)}` : formatRupiah(mut.amount)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-mono-md tabular-nums whitespace-nowrap">
                              {formatRupiah(mut.balanceAfter)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Riwayat Pesanan Robux Mitra
                  </h2>
                  <div className="flex items-center gap-1 p-1 bg-light-surface-container rounded-lg overflow-x-auto max-w-full">
                    {(['Semua', 'pending', 'paid', 'processing', 'success', 'failed', 'refunded'] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOrderStatusFilter(st)}
                          className={`px-2.5 py-1 rounded-md font-label text-label-sm cursor-pointer whitespace-nowrap ${
                            orderStatusFilter === st
                              ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                              : 'text-light-on-surface-variant'
                          }`}
                        >
                          {st}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                          <th className="py-3 px-4 font-label">ID Order</th>
                          <th className="py-3 px-4 font-label">Username Roblox</th>
                          <th className="py-3 px-4 font-label">Paket &amp; Metode</th>
                          <th className="py-3 px-4 font-label text-right">Harga Mitra</th>
                          <th className="py-3 px-4 font-label text-right">Komisi</th>
                          <th className="py-3 px-4 font-label">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-surface-container text-body-md">
                        {filteredOrders.map((o) => (
                          <tr key={o.id}>
                            <td className="py-2.5 px-4 font-mono text-mono-md whitespace-nowrap">
                              {o.id}
                            </td>
                            <td className="py-2.5 px-4 font-mono text-mono-md whitespace-nowrap">
                              @{o.robloxUsername}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="font-label text-light-on-surface">{o.packageName}</div>
                              <div className="text-label-sm text-light-on-surface-variant">
                                {DELIVERY_METHOD_META[o.deliveryMethod].shortLabel}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-mono-md tabular-nums whitespace-nowrap">
                              {formatRupiah(o.totalPaid)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-mono-md text-success tabular-nums whitespace-nowrap">
                              +{formatRupiah(o.resellerCommission)}
                            </td>
                            <td className="py-2.5 px-4 font-label text-label-md whitespace-nowrap">
                              {o.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* Deposit Saldo Modal */}
      {depositOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="deposit-saldo-title"
        >
          <div className="w-full max-w-[460px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container flex items-center justify-between">
              <h2 id="deposit-saldo-title" className="font-headline text-title-lg text-light-on-surface">
                Deposit Saldo Dompet Reseller
              </h2>
              <button
                type="button"
                onClick={() => setDepositOpen(false)}
                aria-label="Tutup modal deposit"
                className="w-9 h-9 rounded-md hover:bg-light-surface-container-low flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleDepositSubmit} className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Pilih Nominal Cepat</span>
                <div className="grid grid-cols-3 gap-2">
                  {[250000, 500000, 1000000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDepositAmount(val)}
                      className={`py-2 px-2 rounded-md border font-mono text-label-md tabular-nums cursor-pointer ${
                        depositAmount === val
                          ? 'border-light-primary bg-light-surface-variant text-light-primary'
                          : 'border-light-outline-variant bg-light-surface-container-lowest'
                      }`}
                    >
                      {formatRupiah(val)}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Nominal Deposit (Rp)</span>
                <input
                  type="number"
                  min={10000}
                  step={10000}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md focus:border-light-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Saluran Tripay</span>
                <select
                  value={depositChannel}
                  onChange={(e) => setDepositChannel(e.target.value)}
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                >
                  <option value="Tripay BCA Virtual Account">Tripay BCA Virtual Account</option>
                  <option value="Tripay BRI Virtual Account">Tripay BRI Virtual Account</option>
                  <option value="Tripay Mandiri Virtual Account">Tripay Mandiri Virtual Account</option>
                  <option value="Tripay QRIS">Tripay QRIS</option>
                </select>
              </label>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDepositOpen(false)}
                  className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant font-label text-label-md cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md cursor-pointer"
                >
                  Konfirmasi Deposit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
