import { useEffect, useState } from 'react';
import { DashboardAdminScreen } from './components/DashboardAdminScreen';
import { DashboardResellerScreen } from './components/DashboardResellerScreen';
import { KatalogProdukScreen } from './components/KatalogProdukScreen';
import { LoginScreen } from './components/LoginScreen';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_MUTATIONS,
  INITIAL_ORDERS,
  INITIAL_ROBUX_PACKAGES,
  INITIAL_ROBUX_SOURCES,
  INITIAL_USERS,
  INITIAL_VOUCHERS,
  formatRobux,
  formatRupiah,
} from './data/seedData';
import type {
  ActiveScreen,
  AuditLogEntry,
  DeliveryMethodType,
  GamepassCheckResult,
  ResellerLevel,
  RobloxUsernameCheck,
  RobuxOrder,
  RobuxPackage,
  RobuxSource,
  RobuxTierCategory,
  TripayChannel,
  UserAccount,
  UserRole,
  VoucherCode,
  WalletMutation,
} from './types/ricen';

interface AppStorageState {
  users: UserAccount[];
  packages: RobuxPackage[];
  orders: RobuxOrder[];
  robuxSources: RobuxSource[];
  vouchers: VoucherCode[];
  mutations: WalletMutation[];
  auditLogs: AuditLogEntry[];
  currentUserId: string | null;
  activeScreen: ActiveScreen;
}

const STORAGE_KEY = 'ricen_pedia_robux_v3';

function formatNow(): string {
  const now = new Date();
  const datePart = now.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = now.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart}, ${timePart}`;
}

function formatExpiry(): string {
  const exp = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const datePart = exp.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = exp.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart}, ${timePart}`;
}

function loadInitialState(): AppStorageState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppStorageState>;
      if (
        Array.isArray(parsed.users) &&
        Array.isArray(parsed.packages) &&
        Array.isArray(parsed.orders) &&
        Array.isArray(parsed.robuxSources) &&
        Array.isArray(parsed.vouchers)
      ) {
        return {
          users: parsed.users,
          packages: parsed.packages,
          orders: parsed.orders,
          robuxSources: parsed.robuxSources,
          vouchers: parsed.vouchers,
          mutations: Array.isArray(parsed.mutations) ? parsed.mutations : INITIAL_MUTATIONS,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : INITIAL_AUDIT_LOGS,
          currentUserId: parsed.currentUserId ?? null,
          activeScreen: parsed.activeScreen ?? 'login',
        };
      }
    }
  } catch {
    // Fallback to seed data
  }

  return {
    users: INITIAL_USERS,
    packages: INITIAL_ROBUX_PACKAGES,
    orders: INITIAL_ORDERS,
    robuxSources: INITIAL_ROBUX_SOURCES,
    vouchers: INITIAL_VOUCHERS,
    mutations: INITIAL_MUTATIONS,
    auditLogs: INITIAL_AUDIT_LOGS,
    currentUserId: null,
    activeScreen: 'login',
  };
}

export default function App() {
  const [state, setState] = useState<AppStorageState>(loadInitialState);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  const currentUser =
    state.users.find((u) => u.id === state.currentUserId) ?? null;

  const routeForRole = (role: UserRole): ActiveScreen => {
    if (role === 'reseller') return 'reseller';
    if (role === 'admin') return 'admin';
    return 'katalog';
  };

  const handleLoginSuccess = (user: UserAccount) => {
    setState((prev) => ({
      ...prev,
      currentUserId: user.id,
      activeScreen: routeForRole(user.role),
    }));
    showToast(`Selamat datang, ${user.name}.`);
  };

  const handleRegisterUser = (payload: {
    name: string;
    email: string;
    password: string;
    role: 'pelanggan' | 'reseller';
  }) => {
    const exists = state.users.some(
      (u) => u.email.toLowerCase() === payload.email.toLowerCase()
    );
    if (exists) {
      return { ok: false, error: 'Alamat email sudah terdaftar.' };
    }

    const isReseller = payload.role === 'reseller';

    const newUser: UserAccount = {
      id: `USR-${String(state.users.length + 1).padStart(3, '0')}`,
      name: payload.name,
      email: payload.email,
      password: payload.password,
      role: payload.role,
      resellerLevel: isReseller ? 'Silver' : undefined,
      resellerStatus: isReseller ? 'pending' : undefined,
      balance: 0,
      tierLabel: isReseller ? 'Menunggu Konfirmasi Admin' : 'Pelanggan Terdaftar',
      joinedAt: '01 Des 2026',
      active: !isReseller,
    };

    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      auditLogs: isReseller
        ? [
            {
              id: `AUD-${504 + prev.auditLogs.length}`,
              timestamp: formatNow(),
              actor: payload.name,
              action: 'RESELLER_REGISTER_PENDING',
              target: newUser.id,
              detail: `Pengajuan kemitraan reseller (${payload.email}) menunggu konfirmasi admin.`,
            },
            ...prev.auditLogs,
          ]
        : prev.auditLogs,
    }));

    if (isReseller) {
      showToast('Pendaftaran Mitra Reseller diajukan dan menunggu konfirmasi Admin.');
      return { ok: true, pendingApproval: true };
    }

    return { ok: true, user: newUser };
  };

  const handleLogout = () => {
    setState((prev) => ({
      ...prev,
      currentUserId: null,
      activeScreen: 'login',
    }));
  };

  const handleNavigate = (screen: ActiveScreen) => {
    if (screen === 'reseller' && currentUser?.role !== 'reseller') {
      setState((prev) => ({ ...prev, activeScreen: 'login' }));
      return;
    }
    if (screen === 'admin' && currentUser?.role !== 'admin') {
      setState((prev) => ({ ...prev, activeScreen: 'login' }));
      return;
    }

    setState((prev) => ({
      ...prev,
      activeScreen: screen,
    }));
  };

  const handleCreateOrder = (payload: {
    packageId: string;
    robloxCheck: RobloxUsernameCheck;
    deliveryMethod: DeliveryMethodType;
    gamepassCheck?: GamepassCheckResult;
    voucherCode?: string;
    paymentChannel: TripayChannel;
  }) => {
    const pkg = state.packages.find((p) => p.id === payload.packageId);
    if (!pkg) {
      return { ok: false, error: 'Paket nominal Robux tidak ditemukan.' };
    }

    const isReseller = currentUser?.role === 'reseller';
    const level = currentUser?.resellerLevel ?? 'Silver';
    const subtotalPrice = isReseller
      ? level === 'Gold'
        ? pkg.goldPrice
        : pkg.silverPrice
      : pkg.basePrice;

    let discountAmount = 0;
    let usedVoucher: VoucherCode | undefined;
    if (payload.voucherCode) {
      usedVoucher = state.vouchers.find(
        (v) => v.code.toUpperCase() === payload.voucherCode?.toUpperCase() && v.active && v.quotaRemaining > 0
      );
      if (usedVoucher && subtotalPrice >= usedVoucher.minOrderRp) {
        discountAmount =
          usedVoucher.discountType === 'nominal'
            ? Math.min(subtotalPrice, usedVoucher.discountValue)
            : Math.round((subtotalPrice * usedVoucher.discountValue) / 100);
      }
    }

    const totalPaid = Math.max(0, subtotalPrice - discountAmount);
    const resellerCommission = isReseller ? Math.max(0, pkg.basePrice - subtotalPrice) : 0;

    if (payload.paymentChannel === 'Saldo Dompet') {
      if (!currentUser || currentUser.role !== 'reseller') {
        return { ok: false, error: 'Metode Saldo Dompet hanya tersedia untuk akun Reseller.' };
      }
      if (currentUser.balance < totalPaid) {
        return {
          ok: false,
          error: `Saldo dompet tidak mencukupi. Dibutuhkan ${formatRupiah(totalPaid)}, tersedia ${formatRupiah(currentUser.balance)}.`,
        };
      }
    }

    const orderNum = 8842 + state.orders.length;
    const orderId = `RP-RBX-${orderNum}`;
    const isWallet = payload.paymentChannel === 'Saldo Dompet';
    const autoGroupEligible =
      payload.deliveryMethod === 'payout_komunitas' && payload.robloxCheck.groupEligible;

    // Wallet orders skip Tripay pending and go directly to worker queue / success
    const initialStatus: RobuxOrder['status'] = !isWallet
      ? 'pending'
      : autoGroupEligible
        ? 'success'
        : 'processing';

    const deliveryNote = !isWallet
      ? `Menunggu pembayaran ${payload.paymentChannel} melalui gateway Tripay.`
      : autoGroupEligible
        ? `Payout Komunitas otomatis berhasil dikirim ke @${payload.robloxCheck.username}.`
        : payload.deliveryMethod === 'gamepass'
          ? `Gamepass #${payload.gamepassCheck?.gamepassId ?? ''} masuk antrean pembelian.`
          : `Pesanan masuk antrean semi-otomatis untuk konfirmasi admin.`;

    const payCode =
      payload.paymentChannel === 'QRIS'
        ? `QRIS-TRIPAY-${orderNum}`
        : payload.paymentChannel === 'Saldo Dompet'
          ? 'Potong Saldo Dompet'
          : payload.paymentChannel === 'BRI Virtual Account'
            ? `888102938471${orderNum}`
            : payload.paymentChannel === 'Mandiri Virtual Account'
              ? `890222938471${orderNum}`
              : `880102938471${orderNum}`;

    const newOrder: RobuxOrder = {
      id: orderId,
      createdAt: formatNow(),
      expiresAt: formatExpiry(),
      userId: currentUser?.id ?? 'GUEST',
      userName: currentUser?.name ?? 'Pelanggan Tamu',
      userRole: currentUser?.role ?? 'pelanggan',
      robloxUsername: payload.robloxCheck.username,
      robloxUserId: payload.robloxCheck.robloxUserId,
      robloxDisplayName: payload.robloxCheck.displayName,
      packageId: pkg.id,
      packageName: pkg.name,
      robuxAmount: pkg.robuxAmount,
      deliveryMethod: payload.deliveryMethod,
      gamepassCheck: payload.gamepassCheck,
      paymentChannel: payload.paymentChannel,
      tripayReference: isWallet ? `WALLET-${orderNum}` : `DEV-T29100${orderNum}`,
      tripayPayCode: payCode,
      voucherCode: usedVoucher?.code,
      discountAmount,
      subtotalPrice,
      totalPaid,
      resellerCommission,
      status: initialStatus,
      deliveryQueueAttempts: isWallet ? 1 : 0,
      maxAttempts: 3,
      sourceGroupId: initialStatus === 'success' ? state.robuxSources[0]?.groupId : undefined,
      deliveryNote,
    };

    setState((prev) => {
      let updatedUsers = prev.users;
      let updatedMutations = prev.mutations;
      let updatedSources = prev.robuxSources;

      if (isWallet && currentUser) {
        const afterOrderBalance = currentUser.balance - totalPaid;
        const afterCommissionBalance =
          initialStatus === 'success' ? afterOrderBalance + resellerCommission : afterOrderBalance;

        updatedUsers = prev.users.map((u) =>
          u.id === currentUser.id ? { ...u, balance: afterCommissionBalance } : u
        );

        const orderMut: WalletMutation = {
          id: `MUT-${9904 + prev.mutations.length}`,
          createdAt: formatNow(),
          userId: currentUser.id,
          type: 'Order Saldo',
          description: `Order ${orderId} · ${pkg.name} ke @${payload.robloxCheck.username}`,
          amount: -totalPaid,
          balanceAfter: afterOrderBalance,
          channel: 'Saldo Dompet',
        };

        updatedMutations = [orderMut, ...prev.mutations];

        if (initialStatus === 'success' && resellerCommission > 0) {
          const commMut: WalletMutation = {
            id: `MUT-${9905 + prev.mutations.length}`,
            createdAt: formatNow(),
            userId: currentUser.id,
            type: 'Komisi',
            description: `Komisi level ${level} · ${orderId} (${pkg.name})`,
            amount: resellerCommission,
            balanceAfter: afterCommissionBalance,
            channel: 'Sistem Komisi',
          };
          updatedMutations = [commMut, ...updatedMutations];
        }
      }

      if (initialStatus === 'success' && prev.robuxSources[0]) {
        updatedSources = prev.robuxSources.map((src, idx) =>
          idx === 0
            ? { ...src, balanceRobux: Math.max(0, src.balanceRobux - pkg.robuxAmount) }
            : src
        );
      }

      const updatedVouchers = usedVoucher
        ? prev.vouchers.map((v) =>
            v.id === usedVoucher?.id
              ? { ...v, quotaRemaining: Math.max(0, v.quotaRemaining - 1) }
              : v
          )
        : prev.vouchers;

      const auditEntry: AuditLogEntry = {
        id: `AUD-${504 + prev.auditLogs.length}`,
        timestamp: formatNow(),
        actor: currentUser?.name ?? 'Pelanggan Tamu',
        action: isWallet ? 'RESELLER_WALLET_ORDER' : 'TRIPAY_INVOICE_CREATED',
        target: orderId,
        detail: `${pkg.name} ke @${payload.robloxCheck.username} via ${payload.deliveryMethod}.`,
      };

      return {
        ...prev,
        users: updatedUsers,
        mutations: updatedMutations,
        robuxSources: updatedSources,
        vouchers: updatedVouchers,
        orders: [newOrder, ...prev.orders],
        auditLogs: [auditEntry, ...prev.auditLogs],
      };
    });

    showToast(`Pesanan ${orderId} berhasil dibuat.`);
    return { ok: true, order: newOrder };
  };

  const handleSimulateTripayWebhook = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'pending') return;

    const autoSuccess = order.deliveryMethod === 'payout_komunitas';

    setState((prev) => ({
      ...prev,
      robuxSources: autoSuccess
        ? prev.robuxSources.map((s, i) =>
            i === 0 ? { ...s, balanceRobux: Math.max(0, s.balanceRobux - order.robuxAmount) } : s
          )
        : prev.robuxSources,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: autoSuccess ? 'success' : 'processing',
              deliveryQueueAttempts: 1,
              sourceGroupId: autoSuccess ? prev.robuxSources[0]?.groupId : o.sourceGroupId,
              deliveryNote: autoSuccess
                ? `Webhook Tripay valid -> Payout Komunitas ${formatRobux(o.robuxAmount)} terkirim otomatis.`
                : `Webhook Tripay valid (paid) -> Masuk antrean pengiriman Redis worker.`,
            }
          : o
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: 'Tripay Webhook',
          action: autoSuccess ? 'WEBHOOK_PAID_AND_SENT' : 'WEBHOOK_PAID_QUEUED',
          target: orderId,
          detail: `Pembayaran ${order.tripayReference} tervalidasi.`,
        },
        ...prev.auditLogs,
      ],
    }));

    showToast(`Webhook Tripay ${orderId} tervalidasi.`);
  };

  const handleCompleteDelivery = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;

    setState((prev) => {
      let updatedUsers = prev.users;
      let updatedMutations = prev.mutations;

      if (order.userRole === 'reseller' && order.resellerCommission > 0 && order.status !== 'success') {
        const reseller = prev.users.find((u) => u.id === order.userId);
        if (reseller) {
          const nextBal = reseller.balance + order.resellerCommission;
          updatedUsers = prev.users.map((u) =>
            u.id === reseller.id ? { ...u, balance: nextBal } : u
          );
          updatedMutations = [
            {
              id: `MUT-${9904 + prev.mutations.length}`,
              createdAt: formatNow(),
              userId: reseller.id,
              type: 'Komisi',
              description: `Komisi selesai · ${order.id} (${order.packageName})`,
              amount: order.resellerCommission,
              balanceAfter: nextBal,
              channel: 'Sistem Komisi',
            },
            ...prev.mutations,
          ];
        }
      }

      return {
        ...prev,
        users: updatedUsers,
        mutations: updatedMutations,
        robuxSources: prev.robuxSources.map((s, i) =>
          i === 0 ? { ...s, balanceRobux: Math.max(0, s.balanceRobux - order.robuxAmount) } : s
        ),
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'success',
                deliveryNote: `Pengiriman ${formatRobux(o.robuxAmount)} ke @${o.robloxUsername} diselesaikan oleh admin.`,
              }
            : o
        ),
        auditLogs: [
          {
            id: `AUD-${504 + prev.auditLogs.length}`,
            timestamp: formatNow(),
            actor: currentUser?.name ?? 'Admin',
            action: 'ADMIN_DELIVERY_SUCCESS',
            target: orderId,
            detail: `Pengiriman ${order.packageName} ke @${order.robloxUsername} selesai.`,
          },
          ...prev.auditLogs,
        ],
      };
    });

    showToast(`Pesanan ${orderId} selesai dikirim.`);
  };

  const handleRefundOrder = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status === 'refunded') return;

    setState((prev) => {
      let updatedUsers = prev.users;
      let updatedMutations = prev.mutations;

      if (order.paymentChannel === 'Saldo Dompet') {
        const buyer = prev.users.find((u) => u.id === order.userId);
        if (buyer) {
          const nextBal = buyer.balance + order.totalPaid;
          updatedUsers = prev.users.map((u) =>
            u.id === buyer.id ? { ...u, balance: nextBal } : u
          );
          updatedMutations = [
            {
              id: `MUT-${9904 + prev.mutations.length}`,
              createdAt: formatNow(),
              userId: buyer.id,
              type: 'Refund',
              description: `Refund otomatis/admin untuk order ${order.id}`,
              amount: order.totalPaid,
              balanceAfter: nextBal,
              channel: 'Refund Sistem',
            },
            ...prev.mutations,
          ];
        }
      }

      return {
        ...prev,
        users: updatedUsers,
        mutations: updatedMutations,
        orders: prev.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'refunded',
                deliveryNote: `Dana ${formatRupiah(o.totalPaid)} dikembalikan (${o.paymentChannel}).`,
              }
            : o
        ),
        auditLogs: [
          {
            id: `AUD-${504 + prev.auditLogs.length}`,
            timestamp: formatNow(),
            actor: currentUser?.name ?? 'Admin',
            action: 'ORDER_REFUNDED',
            target: orderId,
            detail: `Dana ${formatRupiah(order.totalPaid)} direfund.`,
          },
          ...prev.auditLogs,
        ],
      };
    });

    showToast(`Pesanan ${orderId} telah direfund.`);
  };

  const handleRetryDelivery = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;

    const nextAttempts = order.deliveryQueueAttempts + 1;
    if (nextAttempts >= order.maxAttempts) {
      // Exceeded max retry attempts -> automatic refund per Bab III spec
      handleRefundOrder(orderId);
      return;
    }

    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              deliveryQueueAttempts: nextAttempts,
              status: 'processing',
              deliveryNote: `Percobaan ulang antrean (${nextAttempts}/${o.maxAttempts}) dijadwalkan ke worker.`,
            }
          : o
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'QUEUE_RETRY_TRIGGERED',
          target: orderId,
          detail: `Percobaan ulang ke-${nextAttempts} dari maksimal ${order.maxAttempts}.`,
        },
        ...prev.auditLogs,
      ],
    }));

    showToast(`Antrean ${orderId} dicoba ulang (${nextAttempts}/${order.maxAttempts}).`);
  };

  const handleSubmitComplaint = (orderId: string, reason: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              complaint: {
                reason,
                submittedAt: formatNow(),
                status: 'Menunggu Admin',
              },
            }
          : o
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Pelanggan',
          action: 'COMPLAINT_SUBMITTED',
          target: orderId,
          detail: reason,
        },
        ...prev.auditLogs,
      ],
    }));
    showToast(`Komplain untuk pesanan ${orderId} telah dikirim ke admin.`);
  };

  const handleResolveComplaint = (orderId: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId && o.complaint
          ? { ...o, complaint: { ...o.complaint, status: 'Ditangani' } }
          : o
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'COMPLAINT_RESOLVED',
          target: orderId,
          detail: 'Komplain pelanggan ditandai sudah ditangani.',
        },
        ...prev.auditLogs,
      ],
    }));
    showToast(`Komplain ${orderId} ditandai selesai ditangani.`);
  };

  const handleDepositSaldo = (amount: number, channel: string) => {
    if (!currentUser) return;
    const nextBalance = currentUser.balance + amount;
    const newMut: WalletMutation = {
      id: `MUT-${9904 + state.mutations.length}`,
      createdAt: formatNow(),
      userId: currentUser.id,
      type: 'Deposit',
      description: `Deposit Saldo Reseller via ${channel}`,
      amount,
      balanceAfter: nextBalance,
      channel,
    };

    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id ? { ...u, balance: nextBalance } : u
      ),
      mutations: [newMut, ...prev.mutations],
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser.name,
          action: 'RESELLER_DEPOSIT',
          target: currentUser.id,
          detail: `Deposit saldo ${formatRupiah(amount)} via ${channel}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    showToast(`Deposit saldo ${formatRupiah(amount)} berhasil ditambahkan.`);
  };

  const handleUpdatePackagePrices = (
    packageId: string,
    basePrice: number,
    silverPrice: number,
    goldPrice: number
  ) => {
    setState((prev) => ({
      ...prev,
      packages: prev.packages.map((p) =>
        p.id === packageId ? { ...p, basePrice, silverPrice, goldPrice } : p
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'PRICE_UPDATED',
          target: packageId,
          detail: `Harga diperbarui: Publik ${formatRupiah(basePrice)}, Silver ${formatRupiah(silverPrice)}, Gold ${formatRupiah(goldPrice)}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    showToast('Harga paket Robux berhasil diperbarui.');
  };

  const handleTogglePackageAvailability = (packageId: string) => {
    setState((prev) => ({
      ...prev,
      packages: prev.packages.map((p) =>
        p.id === packageId ? { ...p, available: !p.available } : p
      ),
    }));
    showToast('Status ketersediaan paket Robux diperbarui.');
  };

  const handleAddPackage = (payload: {
    name: string;
    robuxAmount: number;
    category: RobuxTierCategory;
    basePrice: number;
    silverPrice: number;
    goldPrice: number;
  }) => {
    const newPkg: RobuxPackage = {
      id: `rbx-${payload.robuxAmount}-${Date.now()}`,
      name: payload.name,
      robuxAmount: payload.robuxAmount,
      category: payload.category,
      basePrice: payload.basePrice,
      silverPrice: payload.silverPrice,
      goldPrice: payload.goldPrice,
      imageUrl: '/src/assets/images/robux_pack_mega_1796103818535.jpg',
      description: `Paket top-up ${payload.name} resmi Roblox untuk semua metode pengiriman.`,
      available: true,
    };

    setState((prev) => ({
      ...prev,
      packages: [...prev.packages, newPkg],
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'PACKAGE_ADDED',
          target: newPkg.id,
          detail: `Menambahkan paket baru ${newPkg.name}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    showToast(`Paket ${payload.name} ditambahkan ke katalog.`);
  };

  const handleChangeResellerLevel = (userId: string, level: ResellerLevel) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? { ...u, resellerLevel: level, tierLabel: `Reseller ${level}` }
          : u
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'RESELLER_LEVEL_CHANGED',
          target: userId,
          detail: `Level kemitraan diubah menjadi ${level}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    showToast(`Level reseller diubah menjadi ${level}.`);
  };

  const handleApproveReseller = (userId: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              active: true,
              resellerStatus: 'approved',
              resellerLevel: u.resellerLevel ?? 'Silver',
              tierLabel: `Reseller ${u.resellerLevel ?? 'Silver'}`,
            }
          : u
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'RESELLER_APPROVED',
          target: userId,
          detail: 'Pendaftaran Mitra Reseller disetujui dan diaktifkan.',
        },
        ...prev.auditLogs,
      ],
    }));
    showToast('Pendaftaran Mitra Reseller disetujui.');
  };

  const handleRejectReseller = (userId: string) => {
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === userId
          ? {
              ...u,
              active: false,
              resellerStatus: 'rejected',
              tierLabel: 'Pendaftaran Ditolak',
            }
          : u
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'RESELLER_REJECTED',
          target: userId,
          detail: 'Pengajuan Mitra Reseller ditolak oleh admin.',
        },
        ...prev.auditLogs,
      ],
    }));
    showToast('Pengajuan Mitra Reseller ditolak.');
  };

  const handleTopUpRobuxSource = (sourceId: string, addRobux: number) => {
    setState((prev) => ({
      ...prev,
      robuxSources: prev.robuxSources.map((s) =>
        s.id === sourceId ? { ...s, balanceRobux: s.balanceRobux + addRobux } : s
      ),
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'COMMUNITY_POOL_RESTOCK',
          target: sourceId,
          detail: `Menambah stok Robux komunitas sebanyak ${formatRobux(addRobux)}.`,
        },
        ...prev.auditLogs,
      ],
    }));
    showToast(`Stok Robux komunitas ditambah ${formatRobux(addRobux)}.`);
  };

  const handleToggleVoucher = (voucherId: string) => {
    setState((prev) => ({
      ...prev,
      vouchers: prev.vouchers.map((v) =>
        v.id === voucherId ? { ...v, active: !v.active } : v
      ),
    }));
    showToast('Status voucher promo diperbarui.');
  };

  const handleAddVoucher = (payload: {
    code: string;
    discountType: 'nominal' | 'percent';
    discountValue: number;
    minOrderRp: number;
    quotaRemaining: number;
  }) => {
    const newVoucher: VoucherCode = {
      id: `VCH-${String(state.vouchers.length + 1).padStart(2, '0')}`,
      ...payload,
      active: true,
    };
    setState((prev) => ({
      ...prev,
      vouchers: [newVoucher, ...prev.vouchers],
      auditLogs: [
        {
          id: `AUD-${504 + prev.auditLogs.length}`,
          timestamp: formatNow(),
          actor: currentUser?.name ?? 'Admin',
          action: 'VOUCHER_CREATED',
          target: newVoucher.code,
          detail: `Voucher baru ${newVoucher.code} (kuota ${newVoucher.quotaRemaining}).`,
        },
        ...prev.auditLogs,
      ],
    }));
    showToast(`Voucher ${payload.code} berhasil dibuat.`);
  };

  return (
    <>
      {state.activeScreen === 'login' && (
        <LoginScreen
          users={state.users}
          onLoginSuccess={handleLoginSuccess}
          onRegisterUser={handleRegisterUser}
          onBackToCatalog={() => handleNavigate('katalog')}
        />
      )}

      {state.activeScreen === 'katalog' && (
        <KatalogProdukScreen
          currentUser={currentUser}
          packages={state.packages}
          orders={state.orders}
          vouchers={state.vouchers}
          onCreateOrder={handleCreateOrder}
          onSimulateTripayWebhook={handleSimulateTripayWebhook}
          onSubmitComplaint={handleSubmitComplaint}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
        />
      )}

      {state.activeScreen === 'reseller' && currentUser && (
        <DashboardResellerScreen
          currentUser={currentUser}
          packages={state.packages}
          orders={state.orders}
          mutations={state.mutations}
          onCreateOrder={handleCreateOrder}
          onDepositSaldo={handleDepositSaldo}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
        />
      )}

      {state.activeScreen === 'admin' && currentUser && (
        <DashboardAdminScreen
          currentUser={currentUser}
          users={state.users}
          packages={state.packages}
          orders={state.orders}
          robuxSources={state.robuxSources}
          vouchers={state.vouchers}
          auditLogs={state.auditLogs}
          onSimulateWebhook={handleSimulateTripayWebhook}
          onCompleteDelivery={handleCompleteDelivery}
          onRetryDelivery={handleRetryDelivery}
          onRefundOrder={handleRefundOrder}
          onResolveComplaint={handleResolveComplaint}
          onUpdatePackagePrices={handleUpdatePackagePrices}
          onTogglePackageAvailability={handleTogglePackageAvailability}
          onAddPackage={handleAddPackage}
          onChangeResellerLevel={handleChangeResellerLevel}
          onApproveReseller={handleApproveReseller}
          onRejectReseller={handleRejectReseller}
          onTopUpRobuxSource={handleTopUpRobuxSource}
          onToggleVoucher={handleToggleVoucher}
          onAddVoucher={handleAddVoucher}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-light-on-surface text-light-surface-container-lowest px-4 py-3 rounded-lg shadow-md flex items-center gap-2 text-body-md"
        >
          <span className="material-symbols-outlined text-[18px] text-success-container" aria-hidden="true">
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}
