import { useMemo, useState, type FormEvent } from 'react';
import {
  DELIVERY_METHOD_META,
  calculateGamepassGrossRobux,
  formatRobux,
  formatRupiah,
} from '../data/seedData';
import type {
  ActiveScreen,
  AuditLogEntry,
  OrderStatus,
  ResellerLevel,
  RobuxOrder,
  RobuxPackage,
  RobuxSource,
  RobuxTierCategory,
  UserAccount,
  VoucherCode,
} from '../types/ricen';
import { BrandLogo } from './BrandLogo';
import { ThemeToggleButton } from './ThemeToggleButton';

interface DashboardAdminScreenProps {
  currentUser: UserAccount;
  users: UserAccount[];
  packages: RobuxPackage[];
  isDark: boolean;
  onToggleDarkMode: () => void;
  orders: RobuxOrder[];
  robuxSources: RobuxSource[];
  vouchers: VoucherCode[];
  auditLogs: AuditLogEntry[];
  onSimulateWebhook: (orderId: string) => void;
  onCompleteDelivery: (orderId: string) => void;
  onRetryDelivery: (orderId: string) => void;
  onRefundOrder: (orderId: string) => void;
  onResolveComplaint: (orderId: string) => void;
  onUpdatePackagePrices: (
    packageId: string,
    basePrice: number,
    silverPrice: number,
    goldPrice: number
  ) => void;
  onTogglePackageAvailability: (packageId: string) => void;
  onAddPackage: (payload: {
    name: string;
    robuxAmount: number;
    category: RobuxTierCategory;
    basePrice: number;
    silverPrice: number;
    goldPrice: number;
  }) => void;
  onChangeResellerLevel: (userId: string, level: ResellerLevel) => void;
  onApproveReseller: (userId: string) => void;
  onRejectReseller: (userId: string) => void;
  onTopUpRobuxSource: (sourceId: string, addRobux: number) => void;
  onToggleVoucher: (voucherId: string) => void;
  onAddVoucher: (payload: {
    code: string;
    discountType: 'nominal' | 'percent';
    discountValue: number;
    minOrderRp: number;
    quotaRemaining: number;
  }) => void;
  onNavigate: (screen: ActiveScreen) => void;
  onLogout: () => void;
}

type AdminTab = 'ringkasan' | 'pesanan' | 'produk' | 'operasional';

export function DashboardAdminScreen({
  currentUser,
  users,
  packages,
  isDark,
  onToggleDarkMode,
  orders,
  robuxSources,
  vouchers,
  auditLogs,
  onSimulateWebhook,
  onCompleteDelivery,
  onRetryDelivery,
  onRefundOrder,
  onResolveComplaint,
  onUpdatePackagePrices,
  onTogglePackageAvailability,
  onAddPackage,
  onChangeResellerLevel,
  onApproveReseller,
  onRejectReseller,
  onTopUpRobuxSource,
  onToggleVoucher,
  onAddVoucher,
  onNavigate,
  onLogout,
}: DashboardAdminScreenProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('ringkasan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Orders filter
  const [statusFilter, setStatusFilter] = useState<'Semua' | OrderStatus>('Semua');
  const [orderSearch, setOrderSearch] = useState('');

  // Add Package modal
  const [addPkgOpen, setAddPkgOpen] = useState(false);
  const [newRobuxAmount, setNewRobuxAmount] = useState(2500);
  const [newCategory, setNewCategory] = useState<RobuxTierCategory>('Paket Sultan');
  const [newBasePrice, setNewBasePrice] = useState(380000);
  const [newSilverPrice, setNewSilverPrice] = useState(360000);
  const [newGoldPrice, setNewGoldPrice] = useState(345000);

  // Edit Price modal
  const [editingPkg, setEditingPkg] = useState<RobuxPackage | null>(null);

  // Add Voucher state
  const [vchCode, setVchCode] = useState('');
  const [vchType, setVchType] = useState<'nominal' | 'percent'>('nominal');
  const [vchValue, setVchValue] = useState(5000);
  const [vchMinOrder, setVchMinOrder] = useState(30000);
  const [vchQuota, setVchQuota] = useState(50);

  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'success' || o.status === 'processing' || o.status === 'paid')
        .reduce((acc, o) => acc + o.totalPaid, 0),
    [orders]
  );

  const queueOrdersCount = useMemo(
    () => orders.filter((o) => o.status === 'paid' || o.status === 'processing' || o.status === 'failed').length,
    [orders]
  );

  const totalCommunityRobux = useMemo(
    () => robuxSources.reduce((acc, s) => acc + s.balanceRobux, 0),
    [robuxSources]
  );

  const lowSources = useMemo(
    () => robuxSources.filter((s) => s.balanceRobux <= s.lowThresholdRobux),
    [robuxSources]
  );

  const pendingResellers = useMemo(
    () => users.filter((u) => u.role === 'reseller' && u.resellerStatus === 'pending'),
    [users]
  );

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus = statusFilter === 'Semua' || o.status === statusFilter;
      const matchSearch =
        !q ||
        o.id.toLowerCase().includes(q) ||
        o.robloxUsername.toLowerCase().includes(q) ||
        o.userName.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [orders, statusFilter, orderSearch]);

  const handleAddPackageSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (newRobuxAmount < 10) return;
    onAddPackage({
      name: `${new Intl.NumberFormat('id-ID').format(newRobuxAmount)} Robux`,
      robuxAmount: newRobuxAmount,
      category: newCategory,
      basePrice: newBasePrice,
      silverPrice: newSilverPrice,
      goldPrice: newGoldPrice,
    });
    setAddPkgOpen(false);
  };

  const handleSaveEditPrice = (e: FormEvent) => {
    e.preventDefault();
    if (!editingPkg) return;
    onUpdatePackagePrices(
      editingPkg.id,
      editingPkg.basePrice,
      editingPkg.silverPrice,
      editingPkg.goldPrice
    );
    setEditingPkg(null);
  };

  const handleAddVoucherSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!vchCode.trim() || vchValue <= 0) return;
    onAddVoucher({
      code: vchCode.trim().toUpperCase(),
      discountType: vchType,
      discountValue: vchValue,
      minOrderRp: vchMinOrder,
      quotaRemaining: vchQuota,
    });
    setVchCode('');
  };

  const navItems: { id: AdminTab; label: string; icon: string }[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: 'monitoring' },
    { id: 'pesanan', label: 'Pesanan & Pengiriman', icon: 'local_shipping' },
    { id: 'produk', label: 'Produk & Harga', icon: 'sell' },
    { id: 'operasional', label: 'Reseller, Voucher & Log', icon: 'admin_panel_settings' },
  ];

  const tabTitles: Record<AdminTab, string> = {
    ringkasan: 'Ringkasan Operasional Robux',
    pesanan: 'Pesanan, Antrean Pengiriman & Refund',
    produk: 'Nominal Robux & Harga Level Reseller',
    operasional: 'Mitra Reseller, Voucher, Sumber Komunitas & Audit Log',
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
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Admin Robux
              </span>
            </div>
          </div>

          <nav className="flex flex-col gap-1" aria-label="Menu Admin">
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
              {currentUser.email}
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
              aria-label="Menu navigasi admin"
              className="lg:hidden w-10 h-10 rounded-md border border-light-outline-variant flex items-center justify-center cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                menu
              </span>
            </button>
            <div className="flex items-center gap-2 text-body-md truncate">
              <span className="text-light-on-surface-variant hidden sm:inline">Admin</span>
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
              onClick={() => setAddPkgOpen(true)}
              className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              Tambah Paket Robux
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
                className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-10 rounded-md font-label text-label-md text-left cursor-pointer ${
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
          {/* Pending Reseller Approval Alert */}
          {pendingResellers.length > 0 && (
            <div
              role="status"
              className="rounded-xl bg-light-surface-variant/70 text-light-on-surface px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-4 border border-light-primary/30"
            >
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[22px] text-light-primary mt-0.5 shrink-0" aria-hidden="true">
                  how_to_reg
                </span>
                <div>
                  <p className="font-label text-label-lg text-light-on-surface">
                    {pendingResellers.length} Pendaftaran Mitra Reseller Menunggu Konfirmasi
                  </p>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {pendingResellers.map((r) => `${r.name} (${r.email})`).join(' · ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('operasional')}
                className="px-4 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary font-label text-label-md whitespace-nowrap cursor-pointer"
              >
                Tinjau Pendaftaran
              </button>
            </div>
          )}
          {/* Low Community Robux Balance Alert */}
          {lowSources.length > 0 && (
            <div
              role="alert"
              className="rounded-xl bg-warning-container text-on-warning-container px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-4 border border-warning/30"
            >
              <div className="flex items-start gap-3">
                <span className="material-symbols-outlined text-[22px] mt-0.5 shrink-0" aria-hidden="true">
                  warning
                </span>
                <div>
                  <p className="font-label text-label-lg">
                    Peringatan Saldo Robux Komunitas Menipis
                  </p>
                  <p className="font-body text-body-md">
                    {lowSources
                      .map(
                        (s) =>
                          `${s.groupName} tersisa ${formatRobux(s.balanceRobux)} (batas aman ${formatRobux(s.lowThresholdRobux)})`
                      )
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onTopUpRobuxSource(lowSources[0].id, 5000)}
                className="px-4 py-2 min-h-10 rounded-md bg-[#B45309] hover:bg-[#92400E] text-white font-label text-label-md whitespace-nowrap cursor-pointer transition-colors"
              >
                Isi Stok +5.000 R$
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4" aria-label="Metrik Admin">
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Pendapatan Tervalidasi
              </span>
              <span className="font-mono text-headline-md text-light-primary font-bold tabular-nums">
                {formatRupiah(totalRevenue)}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Total pesanan lunas &amp; selesai
              </span>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Saldo Robux Komunitas
              </span>
              <span className="font-mono text-headline-md text-light-on-surface font-bold tabular-nums">
                {formatRobux(totalCommunityRobux)}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                {robuxSources.length} sumber komunitas terdaftar
              </span>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Antrean Pengiriman Aktif
              </span>
              <span className="font-mono text-headline-md text-warning font-bold tabular-nums">
                {queueOrdersCount}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                Membutuhkan proses / kirim ulang
              </span>
            </div>

            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-md flex flex-col gap-1">
              <span className="font-label text-label-md text-light-on-surface-variant">
                Total Pesanan Robux
              </span>
              <span className="font-mono text-headline-md text-light-on-surface font-bold tabular-nums">
                {orders.length}
              </span>
              <span className="font-body text-label-sm text-light-on-surface-variant">
                {users.filter((u) => u.role === 'reseller').length} mitra reseller aktif
              </span>
            </div>
          </section>

          {activeTab === 'ringkasan' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container flex items-center justify-between">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Antrean Pesanan &amp; Pengiriman
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pesanan')}
                    className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
                  >
                    Kelola Semua
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-surface-container bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                        <th className="py-2.5 px-4 font-label">ID</th>
                        <th className="py-2.5 px-4 font-label">Target &amp; Metode</th>
                        <th className="py-2.5 px-4 font-label">Status</th>
                        <th className="py-2.5 px-4 font-label text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-surface-container text-body-md">
                      {orders.slice(0, 6).map((o) => (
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
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {o.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => onSimulateWebhook(o.id)}
                                className="px-2.5 py-1 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm cursor-pointer transition-colors"
                              >
                                Konfirmasi Lunas
                              </button>
                            )}
                            {(o.status === 'paid' || o.status === 'processing') && (
                              <button
                                type="button"
                                onClick={() => onCompleteDelivery(o.id)}
                                className="px-2.5 py-1 rounded-md bg-[#047857] hover:bg-[#065F46] text-white font-label text-label-sm cursor-pointer transition-colors"
                              >
                                Kirim Selesai
                              </button>
                            )}
                            {o.status === 'failed' && (
                              <button
                                type="button"
                                onClick={() => onRetryDelivery(o.id)}
                                className="px-2.5 py-1 rounded-md bg-[#B45309] hover:bg-[#92400E] text-white font-label text-label-sm cursor-pointer transition-colors"
                              >
                                Retry ({o.deliveryQueueAttempts}/{o.maxAttempts})
                              </button>
                            )}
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
                    Sumber Robux Komunitas
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('operasional')}
                    className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
                  >
                    Audit Log
                  </button>
                </div>

                <div className="flex flex-col gap-3">
                  {robuxSources.map((src) => {
                    const isLow = src.balanceRobux <= src.lowThresholdRobux;
                    return (
                      <div
                        key={src.id}
                        className="p-3 rounded-lg border border-light-outline-variant bg-light-surface-container-low flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-label text-label-md text-light-on-surface">
                            {src.groupName}
                          </p>
                          <p className="font-mono text-label-sm text-light-on-surface-variant">
                            Group ID {src.groupId} · Batas min {formatRobux(src.lowThresholdRobux)}
                          </p>
                          <p
                            className={`font-label text-label-sm mt-1 ${
                              isLow ? 'text-warning' : 'text-success'
                            }`}
                          >
                            {isLow ? 'Saldo Menipis — Segera Isi Ulang' : 'Status Stok Normal'}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-mono text-title-md font-bold text-light-on-surface tabular-nums block">
                            {formatRobux(src.balanceRobux)}
                          </span>
                          <button
                            type="button"
                            onClick={() => onTopUpRobuxSource(src.id, 5000)}
                            className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                          >
                            +5.000 R$
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeTab === 'pesanan' && (
            <section className="flex flex-col gap-gutter-md">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-1 p-1 bg-light-surface-container rounded-lg self-start overflow-x-auto max-w-full">
                  {(['Semua', 'pending', 'paid', 'processing', 'success', 'failed', 'refunded'] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`px-3 py-1.5 rounded-md font-label text-label-md cursor-pointer whitespace-nowrap ${
                          statusFilter === st
                            ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>

                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Cari ID Order, Username Roblox, atau Pembeli..."
                  className="w-full md:w-80 min-h-10 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                        <th className="py-3 px-4 font-label">Order &amp; Pembeli</th>
                        <th className="py-3 px-4 font-label">Target Roblox &amp; Metode</th>
                        <th className="py-3 px-4 font-label">Tripay / Bayar</th>
                        <th className="py-3 px-4 font-label text-right">Total</th>
                        <th className="py-3 px-4 font-label">Status &amp; Antrean</th>
                        <th className="py-3 px-4 font-label text-right">Tindakan Admin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-surface-container text-body-md">
                      {filteredOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-light-surface-container-low/60">
                          <td className="py-3 px-4">
                            <div className="font-mono text-mono-md text-light-on-surface">{o.id}</div>
                            <div className="text-label-sm text-light-on-surface-variant">
                              {o.userName} ({o.userRole})
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-label text-light-on-surface">
                              @{o.robloxUsername} · {o.packageName}
                            </div>
                            <div className="text-label-sm text-light-on-surface-variant">
                              {DELIVERY_METHOD_META[o.deliveryMethod].shortLabel}
                              {o.gamepassCheck
                                ? ` · GP #${o.gamepassCheck.gamepassId} (${o.gamepassCheck.detectedPriceRobux} R$)`
                                : ''}
                            </div>
                            {o.complaint && (
                              <div className="text-label-sm text-warning mt-1">
                                Komplain ({o.complaint.status}): {o.complaint.reason}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-light-on-surface-variant whitespace-nowrap">
                            <div>{o.paymentChannel}</div>
                            <div className="font-mono text-label-sm">{o.tripayReference}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-mono-md tabular-nums whitespace-nowrap">
                            {formatRupiah(o.totalPaid)}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div
                              className={`font-label text-label-md ${
                                o.status === 'success'
                                  ? 'text-success'
                                  : o.status === 'failed'
                                    ? 'text-light-error'
                                    : o.status === 'refunded'
                                      ? 'text-light-primary'
                                      : 'text-warning'
                              }`}
                            >
                              {o.status}
                            </div>
                            <div className="font-mono text-label-sm text-light-on-surface-variant">
                              Antrean {o.deliveryQueueAttempts}/{o.maxAttempts}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {o.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => onSimulateWebhook(o.id)}
                                  className="px-2.5 py-1 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm cursor-pointer transition-colors"
                                >
                                  Konfirmasi Lunas
                                </button>
                              )}
                              {(o.status === 'paid' || o.status === 'processing') && (
                                <button
                                  type="button"
                                  onClick={() => onCompleteDelivery(o.id)}
                                  className="px-2.5 py-1 rounded-md bg-[#047857] hover:bg-[#065F46] text-white font-label text-label-sm cursor-pointer transition-colors"
                                >
                                  Selesaikan
                                </button>
                              )}
                              {o.status === 'failed' && (
                                <button
                                  type="button"
                                  onClick={() => onRetryDelivery(o.id)}
                                  className="px-2.5 py-1 rounded-md bg-[#B45309] hover:bg-[#92400E] text-white font-label text-label-sm cursor-pointer transition-colors"
                                >
                                  Coba Ulang
                                </button>
                              )}
                              {(o.status === 'processing' || o.status === 'failed') && (
                                <button
                                  type="button"
                                  onClick={() => onRefundOrder(o.id)}
                                  className="px-2.5 py-1 rounded-md border border-light-error text-light-error font-label text-label-sm cursor-pointer"
                                >
                                  Refund
                                </button>
                              )}
                              {o.complaint?.status === 'Menunggu Admin' && (
                                <button
                                  type="button"
                                  onClick={() => onResolveComplaint(o.id)}
                                  className="px-2.5 py-1 rounded-md border border-light-primary text-light-primary font-label text-label-sm cursor-pointer"
                                >
                                  Tangani Komplain
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'produk' && (
            <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                      <th className="py-3 px-4 font-label">Nominal Robux</th>
                      <th className="py-3 px-4 font-label text-right">Gamepass (+30%)</th>
                      <th className="py-3 px-4 font-label text-right">Harga Pelanggan</th>
                      <th className="py-3 px-4 font-label text-right">Harga Silver</th>
                      <th className="py-3 px-4 font-label text-right">Harga Gold</th>
                      <th className="py-3 px-4 font-label">Status</th>
                      <th className="py-3 px-4 font-label text-right">Kelola</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-surface-container text-body-md">
                    {packages.map((pkg) => (
                      <tr key={pkg.id} className="hover:bg-light-surface-container-low/60">
                        <td className="py-3 px-4">
                          <div className="font-label text-light-on-surface">{pkg.name}</div>
                          <div className="text-label-sm text-light-on-surface-variant">{pkg.category}</div>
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
                        <td className="py-3 px-4 font-label text-label-md">
                          <button
                            type="button"
                            onClick={() => onTogglePackageAvailability(pkg.id)}
                            className={`cursor-pointer hover:underline ${
                              pkg.available ? 'text-success' : 'text-light-error'
                            }`}
                          >
                            {pkg.available ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setEditingPkg({ ...pkg })}
                            className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
                          >
                            Ubah Harga
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === 'operasional' && (
            <div className="flex flex-col gap-gutter-lg">
              {/* Reseller Management */}
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Akun &amp; Level Mitra Reseller
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                        <th className="py-3 px-4 font-label">Nama &amp; Email</th>
                        <th className="py-3 px-4 font-label">Peran &amp; Level</th>
                        <th className="py-3 px-4 font-label text-right">Saldo Dompet</th>
                        <th className="py-3 px-4 font-label text-right">Atur Level</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-light-surface-container text-body-md">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3 px-4">
                            <div className="font-label text-light-on-surface">{u.name}</div>
                            <div className="text-label-sm text-light-on-surface-variant">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 font-label text-label-md">
                            {u.tierLabel}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-mono-md tabular-nums">
                            {formatRupiah(u.balance)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {u.role === 'reseller' ? (
                              u.resellerStatus === 'pending' ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onApproveReseller(u.id)}
                                    className="px-3 py-1 rounded-md bg-[#047857] hover:bg-[#065F46] text-white font-label text-label-sm cursor-pointer transition-colors"
                                  >
                                    Setujui Mitra
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onRejectReseller(u.id)}
                                    className="px-3 py-1 rounded-md border border-light-error text-light-error font-label text-label-sm cursor-pointer"
                                  >
                                    Tolak
                                  </button>
                                </div>
                              ) : u.resellerStatus === 'rejected' ? (
                                <span className="font-label text-label-sm text-light-error">
                                  Ditolak
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => onChangeResellerLevel(u.id, 'Silver')}
                                    className={`px-2.5 py-1 rounded-md border font-label text-label-sm cursor-pointer ${
                                      u.resellerLevel === 'Silver'
                                        ? 'border-light-primary bg-light-surface-variant text-light-primary'
                                        : 'border-light-outline-variant'
                                    }`}
                                  >
                                    Silver
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onChangeResellerLevel(u.id, 'Gold')}
                                    className={`px-2.5 py-1 rounded-md border font-label text-label-sm cursor-pointer ${
                                      u.resellerLevel === 'Gold'
                                        ? 'border-light-primary bg-light-surface-variant text-light-primary'
                                        : 'border-light-outline-variant'
                                    }`}
                                  >
                                    Gold
                                  </button>
                                </div>
                              )
                            ) : (
                              <span className="text-label-sm text-light-on-surface-variant capitalize">
                                {u.role}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Voucher Management */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                  <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container">
                    <h2 className="font-headline text-title-md text-light-on-surface">
                      Daftar Kode Voucher Promo
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-light-outline-variant bg-light-surface-container-low text-label-md text-light-on-surface-variant">
                          <th className="py-2.5 px-4 font-label">Kode</th>
                          <th className="py-2.5 px-4 font-label">Potongan</th>
                          <th className="py-2.5 px-4 font-label text-right">Kuota</th>
                          <th className="py-2.5 px-4 font-label text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-light-surface-container text-body-md">
                        {vouchers.map((v) => (
                          <tr key={v.id}>
                            <td className="py-2.5 px-4 font-mono font-semibold text-light-primary">
                              {v.code}
                            </td>
                            <td className="py-2.5 px-4">
                              {v.discountType === 'nominal'
                                ? formatRupiah(v.discountValue)
                                : `${v.discountValue}%`}{' '}
                              (min {formatRupiah(v.minOrderRp)})
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {v.quotaRemaining}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => onToggleVoucher(v.id)}
                                className={`font-label text-label-md cursor-pointer ${
                                  v.active ? 'text-success' : 'text-light-error'
                                }`}
                              >
                                {v.active ? 'Aktif' : 'Nonaktif'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <form
                  onSubmit={handleAddVoucherSubmit}
                  className="lg:col-span-5 bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-lg flex flex-col gap-3"
                >
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Buat Voucher Baru
                  </h2>
                  <input
                    type="text"
                    required
                    value={vchCode}
                    onChange={(e) => setVchCode(e.target.value.toUpperCase())}
                    placeholder="Kode Voucher (mis. ROBUX15)"
                    className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md uppercase"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={vchType}
                      onChange={(e) => setVchType(e.target.value as 'nominal' | 'percent')}
                      className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md"
                    >
                      <option value="nominal">Potongan Rupiah</option>
                      <option value="percent">Persentase (%)</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={vchValue}
                      onChange={(e) => setVchValue(Number(e.target.value))}
                      placeholder="Nilai"
                      className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={vchMinOrder}
                      onChange={(e) => setVchMinOrder(Number(e.target.value))}
                      placeholder="Min Order Rp"
                      className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                    />
                    <input
                      type="number"
                      min={1}
                      value={vchQuota}
                      onChange={(e) => setVchQuota(Number(e.target.value))}
                      placeholder="Kuota"
                      className="min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-10 px-4 py-2 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md cursor-pointer"
                  >
                    Simpan Voucher
                  </button>
                </form>
              </section>

              {/* Audit Logs */}
              <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-xl overflow-hidden">
                <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container">
                  <h2 className="font-headline text-title-md text-light-on-surface">
                    Audit Log Sistem &amp; Antrean
                  </h2>
                </div>
                <div className="divide-y divide-light-surface-container">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="px-gutter-lg py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-body-md">
                      <div>
                        <span className="font-mono text-label-md text-light-primary">{log.action}</span>{' '}
                        <span className="text-light-outline">·</span>{' '}
                        <span className="font-label text-light-on-surface">{log.target}</span>{' '}
                        <span className="text-light-outline">·</span>{' '}
                        <span className="text-light-on-surface-variant">{log.detail}</span>
                      </div>
                      <div className="font-mono text-label-sm text-light-on-surface-variant whitespace-nowrap">
                        {log.actor} · {log.timestamp}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Add Robux Package Modal */}
      {addPkgOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-pkg-title"
        >
          <div className="w-full max-w-[460px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container flex items-center justify-between">
              <h2 id="add-pkg-title" className="font-headline text-title-lg text-light-on-surface">
                Tambah Nominal Robux Baru
              </h2>
              <button
                type="button"
                onClick={() => setAddPkgOpen(false)}
                aria-label="Tutup modal"
                className="w-9 h-9 rounded-md hover:bg-light-surface-container-low flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleAddPackageSubmit} className="p-gutter-lg flex flex-col gap-gutter-md">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">Jumlah Robux (R$)</span>
                  <input
                    type="number"
                    min={10}
                    value={newRobuxAmount}
                    onChange={(e) => setNewRobuxAmount(Number(e.target.value))}
                    className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">Kategori Paket</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as RobuxTierCategory)}
                    className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md"
                  >
                    <option value="Paket Hemat">Paket Hemat</option>
                    <option value="Paket Populer">Paket Populer</option>
                    <option value="Paket Sultan">Paket Sultan</option>
                  </select>
                </label>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Harga Pelanggan (Rp)</span>
                <input
                  type="number"
                  min={1000}
                  value={newBasePrice}
                  onChange={(e) => setNewBasePrice(Number(e.target.value))}
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">Harga Silver (Rp)</span>
                  <input
                    type="number"
                    min={1000}
                    value={newSilverPrice}
                    onChange={(e) => setNewSilverPrice(Number(e.target.value))}
                    className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">Harga Gold (Rp)</span>
                  <input
                    type="number"
                    min={1000}
                    value={newGoldPrice}
                    onChange={(e) => setNewGoldPrice(Number(e.target.value))}
                    className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                  />
                </label>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddPkgOpen(false)}
                  className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant font-label text-label-md cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md cursor-pointer"
                >
                  Simpan Paket Robux
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Package Prices Modal */}
      {editingPkg && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-gutter-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-pkg-title"
        >
          <div className="w-full max-w-[420px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl shadow-lg overflow-hidden">
            <div className="px-gutter-lg py-gutter-md border-b border-light-surface-container flex items-center justify-between">
              <h2 id="edit-pkg-title" className="font-headline text-title-md text-light-on-surface">
                Ubah Harga · {editingPkg.name}
              </h2>
              <button
                type="button"
                onClick={() => setEditingPkg(null)}
                aria-label="Tutup modal"
                className="w-9 h-9 rounded-md hover:bg-light-surface-container-low flex items-center justify-center cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSaveEditPrice} className="p-gutter-lg flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Harga Pelanggan (Rp)</span>
                <input
                  type="number"
                  min={1000}
                  value={editingPkg.basePrice}
                  onChange={(e) => setEditingPkg({ ...editingPkg, basePrice: Number(e.target.value) })}
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Harga Reseller Silver (Rp)</span>
                <input
                  type="number"
                  min={1000}
                  value={editingPkg.silverPrice}
                  onChange={(e) => setEditingPkg({ ...editingPkg, silverPrice: Number(e.target.value) })}
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-md text-light-on-surface">Harga Reseller Gold (Rp)</span>
                <input
                  type="number"
                  min={1000}
                  value={editingPkg.goldPrice}
                  onChange={(e) => setEditingPkg({ ...editingPkg, goldPrice: Number(e.target.value) })}
                  className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant font-mono text-body-md"
                />
              </label>
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPkg(null)}
                  className="px-4 py-2 min-h-10 rounded-md border border-light-outline-variant font-label text-label-md cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 min-h-10 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-md cursor-pointer"
                >
                  Simpan Harga
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
