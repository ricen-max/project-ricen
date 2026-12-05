import type {
  AuditLogEntry,
  DeliveryMethodType,
  GamepassCheckResult,
  RobloxUsernameCheck,
  RobuxOrder,
  RobuxPackage,
  RobuxSource,
  UserAccount,
  VoucherCode,
  WalletMutation,
} from '../types/ricen';

export const RICEN_LOGO_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrAhOeFvwBSaWY4L8ohNQZPtdzI5XzfgnC9oNYdikjHEpmmmTWSiouCeqeIkFLC_vSq5ADyhP78D_3gK7p91iC7P03-KQouN-IWzaWTZOPMLi9Ku_lf70137Z3rYyZsSVMnWuL5g8EycUlk19s-cKg3_nCE4kylxIi2RsEck3NltuF5ubJPUUbGUr8PRqzoddeW_xT8-ijprZwWmX7hsCfBeDUML8jii9G7UGrTNxwhS3UArvm91pVFrkpVR';

export const ROBUX_ICON_URL = '/assets/aistudio/Robux_logo_9188c4f8.jpg';
export const HERO_ROBLOX_BG_URL = '/assets/aistudio/Roblox_Background_503e9abb.jpg';
export const NOOB_SQUAD_URL = '/assets/aistudio/noobsquad_screenshot__3_16467068.jpg';
export const BLOXY_COLA_URL = '/assets/aistudio/bloxi_cola_072754ed.jpg';
export const CROWN_PIXEL_URL =
  '/assets/aistudio/Download_crown_pixel_8_bit_isolated_on_white_background_for_free_d7eea10b.jpg';
export const EPIC_FACE_URL = '/assets/aistudio/Roblox_epic_face_1dc7f9dc.jpg';
export const NOOB_DAB_URL = '/assets/aistudio/__-_Google_Drive_483cf7cd.jpg';
export const AVATAR_007N7_URL = '/assets/aistudio/007n7_900b710e.jpg';
export const ROBLOX_WORDMARK_URL =
  '/assets/aistudio/Roblox_Logo_Png_Black_Design_-_Image_ID_489311___TopPNG_4e9baa41.jpg';

export const PRIMARY_ROBLOX_GROUP_ID = '35482017';
export const PRIMARY_ROBLOX_GROUP_NAME = 'The Party Never Ends Studios';
export const PRIMARY_ROBLOX_GROUP_URL = 'https://www.roblox.com/share/g/35482017';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatRobux(amount: number): string {
  return `${new Intl.NumberFormat('id-ID').format(amount)} R$`;
}

/**
 * Roblox platform fee is ~30% on Gamepasses.
 * To receive `netRobux`, the customer sets the Gamepass price to ceil(netRobux / 0.7).
 */
export function calculateGamepassGrossRobux(netRobux: number): number {
  return Math.ceil(netRobux / 0.7);
}

/**
 * Indonesian Robux real-life market rates per 1 Robux:
 * - Gamepass (5-7 days pending, tax covered in gross price): Rp 120 / R$
 * - Payout Komunitas (instant group funds, 14-day join rule): Rp 125 / R$
 * - Via Username (gift/direct without group wait): Rp 145 / R$
 */
export function calculateDeliveryMethodPrice(
  standardPriceRp: number,
  method: DeliveryMethodType
): number {
  if (method === 'gamepass') {
    return Math.max(1000, Math.round((standardPriceRp * 120) / 125));
  }
  if (method === 'via_username') {
    return Math.max(1000, Math.round((standardPriceRp * 145) / 125));
  }
  return standardPriceRp;
}

export function calculateCustomRobuxPricing(rawRobuxAmount: number): {
  robuxAmount: number;
  basePrice: number;
  silverPrice: number;
  goldPrice: number;
} {
  const robuxAmount = Math.min(50000, Math.max(50, Math.round(rawRobuxAmount)));
  const basePrice = robuxAmount * 125;
  const silverPrice = Math.max(5000, Math.round((basePrice * 0.94) / 500) * 500);
  const goldPrice = Math.max(5000, Math.round((basePrice * 0.9) / 500) * 500);

  return { robuxAmount, basePrice, silverPrice, goldPrice };
}

export const DELIVERY_METHOD_META: Record<
  DeliveryMethodType,
  {
    id: DeliveryMethodType;
    label: string;
    shortLabel: string;
    speed: string;
    priceTag: string;
    description: string;
    requiresGamepass: boolean;
  }
> = {
  payout_komunitas: {
    id: 'payout_komunitas',
    label: 'Payout Komunitas (Group Payout)',
    shortLabel: 'Payout Komunitas',
    speed: 'Langsung Cair (Wajib Join Grup 14 Hari)',
    priceTag: 'Rp 125 / R$',
    description:
      'Dikirim langsung dari stok Robux komunitas toko. Khusus metode ini, akun Roblox wajib sudah bergabung minimal 14 hari di grup The Party Never Ends Studios.',
    requiresGamepass: false,
  },
  gamepass: {
    id: 'gamepass',
    label: 'Gamepass (Include Pajak 30% Roblox)',
    shortLabel: 'Gamepass',
    speed: '5–7 Hari Pending Roblox',
    priceTag: 'Rp 120 / R$',
    description:
      'Harga paling hemat (Rp 120/R$) untuk pembeli yang siap menunggu pending 5–7 hari. Buat Gamepass sesuai nominal kotor yang diverifikasi otomatis ke API Roblox.',
    requiresGamepass: true,
  },
  via_username: {
    id: 'via_username',
    label: 'Via Username (Gift Resmi)',
    shortLabel: 'Via Username',
    speed: 'Instan Diproses Admin',
    priceTag: 'Rp 145 / R$',
    description:
      'Cukup masukkan username Roblox tanpa kata sandi, tanpa cookie, dan tanpa syarat bergabung ke grup 14 hari.',
    requiresGamepass: false,
  },
};

export async function validateRobloxUsernameReal(
  rawUsername: string
): Promise<{ ok: boolean; error?: string; result?: RobloxUsernameCheck }> {
  const clean = rawUsername.trim().replace(/^@/, '');
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(clean)) {
    return {
      ok: false,
      error: 'Username Roblox harus 3–20 karakter (huruf, angka, atau underscore).',
    };
  }

  try {
    const res = await fetch('/api/roblox/check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: clean }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      result?: RobloxUsernameCheck;
    };

    if (!res.ok || !data.ok || !data.result) {
      return {
        ok: false,
        error: data.error ?? 'Username Roblox tidak ditemukan atau gagal diverifikasi.',
      };
    }

    return { ok: true, result: data.result };
  } catch {
    return {
      ok: false,
      error: 'Gagal terhubung ke server verifikasi Roblox. Silakan coba lagi.',
    };
  }
}

export function formatRobloxGroupStatus(check: RobloxUsernameCheck): string {
  const gName = check.groupName ?? PRIMARY_ROBLOX_GROUP_NAME;

  if (check.isGroupMember !== true) {
    return `Belum bergabung ke grup ${gName}. Tidak dapat membeli dengan metode Payout Komunitas sebelum bergabung minimal 14 hari.`;
  }
  if (check.groupEligible && typeof check.joinedGroupDays === 'number') {
    return `Sudah bergabung di ${gName} selama ${check.joinedGroupDays} hari (Siap Payout Komunitas).`;
  }
  if (typeof check.joinedGroupDays === 'number') {
    return `Baru bergabung di ${gName} selama ${check.joinedGroupDays} hari (wajib minimal 14 hari untuk Payout Komunitas).`;
  }
  return `Sudah tergabung di grup ${gName}${check.groupRoleName ? ` (${check.groupRoleName})` : ''}. Pastikan keanggotaan sudah minimal 14 hari sebelum payout.`;
}

export function validatePayoutCommunityEligibility(
  check: RobloxUsernameCheck
): { ok: boolean; error?: string } {
  const gName = check.groupName ?? PRIMARY_ROBLOX_GROUP_NAME;

  if (check.isGroupMember !== true) {
    return {
      ok: false,
      error: `Pembelian Payout Komunitas gagal: akun @${check.username} belum bergabung ke grup ${gName}. Silakan gabung grup minimal 14 hari terlebih dahulu atau pilih metode Gamepass / Via Username.`,
    };
  }

  if (check.verificationMode === 'open_cloud' && !check.groupEligible) {
    if (typeof check.joinedGroupDays === 'number') {
      const remainingDays = Math.max(1, 14 - check.joinedGroupDays);
      return {
        ok: false,
        error: `Pembelian Payout Komunitas gagal: akun @${check.username} baru bergabung ${check.joinedGroupDays} hari di grup ${gName} (wajib minimal 14 hari, kurang ${remainingDays} hari lagi). Silakan pilih metode Gamepass atau Via Username.`,
      };
    }
    return {
      ok: false,
      error: `Pembelian Payout Komunitas gagal: akun @${check.username} belum memenuhi syarat minimal 14 hari di grup ${gName}.`,
    };
  }

  return { ok: true };
}

export async function verifyGamepassLive(
  rawUrl: string,
  netRobux: number
): Promise<{ ok: boolean; error?: string; result?: GamepassCheckResult }> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Masukkan tautan atau ID Gamepass Roblox Anda.' };
  }

  const idMatch = trimmed.match(/(?:game-pass\/|id=|^)(\d{4,14})(?:\/|$|\?)/i) ?? trimmed.match(/(\d{4,14})/);
  if (!idMatch) {
    return {
      ok: false,
      error:
        'Format tautan tidak valid. Gunakan URL roblox.com/game-pass/ID atau masukkan angka ID Gamepass.',
    };
  }

  try {
    const res = await fetch('/api/roblox/gamepass', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gamepassUrl: trimmed, netRobux }),
    });

    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      result?: GamepassCheckResult;
    };

    if (!res.ok || !data.ok || !data.result) {
      return {
        ok: false,
        error: data.error ?? 'Gagal memverifikasi harga Gamepass ke server Roblox.',
      };
    }

    return { ok: true, result: data.result };
  } catch {
    return {
      ok: false,
      error: 'Gagal terhubung ke server verifikasi Gamepass. Silakan coba lagi.',
    };
  }
}

export function verifyGamepassInput(
  rawUrl: string,
  netRobux: number
): { ok: boolean; error?: string; result?: GamepassCheckResult } {
  const trimmed = rawUrl.trim();
  const requiredGrossRobux = calculateGamepassGrossRobux(netRobux);

  if (!trimmed) {
    return { ok: false, error: 'Masukkan tautan atau ID Gamepass Roblox Anda.' };
  }

  const idMatch = trimmed.match(/(\d{4,14})/);
  if (!idMatch) {
    return {
      ok: false,
      error:
        'Format tautan tidak valid. Gunakan URL roblox.com/game-pass/ID atau masukkan minimal 4 digit ID Gamepass.',
    };
  }

  const gamepassId = idMatch[1];
  const normalizedUrl = trimmed.startsWith('http')
    ? trimmed
    : `https://www.roblox.com/game-pass/${gamepassId}`;

  return {
    ok: true,
    result: {
      gamepassUrl: normalizedUrl,
      gamepassId,
      requiredGrossRobux,
      detectedPriceRobux: requiredGrossRobux,
      verified: true,
    },
  };
}

export const INITIAL_USERS: UserAccount[] = [
  {
    id: 'USR-001',
    name: 'Rizqy Pratama',
    email: 'rizqy@ricenpedia.id',
    password: 'ricenpedia123',
    role: 'pelanggan',
    balance: 0,
    tierLabel: 'Pelanggan Terdaftar',
    joinedAt: '12 Jan 2026',
    active: true,
  },
  {
    id: 'USR-002',
    name: 'Nadia Kurniawan (Kios Blox)',
    email: 'reseller@ricenpedia.id',
    password: 'reseller123',
    role: 'reseller',
    resellerLevel: 'Gold',
    resellerStatus: 'approved',
    balance: 2450000,
    tierLabel: 'Reseller Gold',
    joinedAt: '03 Feb 2026',
    active: true,
  },
  {
    id: 'USR-003',
    name: 'Dimas Aditya',
    email: 'admin@ricenpedia.id',
    password: 'admin123',
    role: 'admin',
    balance: 0,
    tierLabel: 'Administrator',
    joinedAt: '01 Jan 2026',
    active: true,
  },
  {
    id: 'USR-004',
    name: 'Fajar Blox Store',
    email: 'fajar.blox@ricenpedia.id',
    password: 'fajar123',
    role: 'reseller',
    resellerLevel: 'Silver',
    resellerStatus: 'approved',
    balance: 875000,
    tierLabel: 'Reseller Silver',
    joinedAt: '19 Mar 2026',
    active: true,
  },
  {
    id: 'USR-005',
    name: 'Bagas Pradipta',
    email: 'bagas.pradipta@ricenpedia.id',
    password: 'bagas123',
    role: 'pelanggan',
    balance: 0,
    tierLabel: 'Pelanggan Terdaftar',
    joinedAt: '08 Apr 2026',
    active: true,
  },
  {
    id: 'USR-006',
    name: 'Clarissa Putri',
    email: 'clarissa.putri@ricenpedia.id',
    password: 'clarissa123',
    role: 'pelanggan',
    balance: 0,
    tierLabel: 'Pelanggan Terdaftar',
    joinedAt: '21 Mei 2026',
    active: true,
  },
  {
    id: 'USR-007',
    name: 'Kevin Ramadhan',
    email: 'kevin.ramadhan@ricenpedia.id',
    password: 'kevin123',
    role: 'pelanggan',
    balance: 0,
    tierLabel: 'Pelanggan Terdaftar',
    joinedAt: '14 Jul 2026',
    active: true,
  },
  {
    id: 'USR-008',
    name: 'Andhika Blox Corner',
    email: 'andhika.corner@ricenpedia.id',
    password: 'andhika123',
    role: 'reseller',
    resellerLevel: 'Gold',
    resellerStatus: 'approved',
    balance: 3820000,
    tierLabel: 'Reseller Gold',
    joinedAt: '11 Jun 2026',
    active: true,
  },
  {
    id: 'USR-009',
    name: 'Salsabila Topup ID',
    email: 'salsabila.topup@ricenpedia.id',
    password: 'salsa123',
    role: 'reseller',
    resellerLevel: 'Silver',
    resellerStatus: 'approved',
    balance: 1240000,
    tierLabel: 'Reseller Silver',
    joinedAt: '29 Agu 2026',
    active: true,
  },
  {
    id: 'USR-010',
    name: 'Raka Pratama (BloxMart ID)',
    email: 'raka.bloxmart@ricenpedia.id',
    password: 'raka123',
    role: 'reseller',
    resellerLevel: 'Silver',
    resellerStatus: 'pending',
    balance: 0,
    tierLabel: 'Menunggu Konfirmasi Admin',
    joinedAt: '30 Nov 2026',
    active: false,
  },
  {
    id: 'USR-011',
    name: 'Dinda Topup Studio',
    email: 'dinda.studio@ricenpedia.id',
    password: 'dinda123',
    role: 'reseller',
    resellerLevel: 'Silver',
    resellerStatus: 'pending',
    balance: 0,
    tierLabel: 'Menunggu Konfirmasi Admin',
    joinedAt: '30 Nov 2026',
    active: false,
  },
];

export const INITIAL_ROBUX_PACKAGES: RobuxPackage[] = [
  {
    id: 'rbx-100',
    name: '100 Robux',
    robuxAmount: 100,
    category: 'Paket Hemat',
    basePrice: 12500,
    silverPrice: 11500,
    goldPrice: 11000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Paket pemula untuk aksesoris avatar, item katalog, dan gamepass ringan Roblox.',
    available: true,
  },
  {
    id: 'rbx-200',
    name: '200 Robux',
    robuxAmount: 200,
    category: 'Paket Hemat',
    basePrice: 25000,
    silverPrice: 23500,
    goldPrice: 22500,
    imageUrl: ROBUX_ICON_URL,
    description: 'Nominal praktis untuk kombinasi aksesoris avatar dan booster game favorit.',
    available: true,
  },
  {
    id: 'rbx-400',
    name: '400 Robux',
    robuxAmount: 400,
    category: 'Paket Hemat',
    basePrice: 50000,
    silverPrice: 47000,
    goldPrice: 45000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Nominal favorit untuk pembelian emote, outfit bundle, atau private server bulanan.',
    available: true,
  },
  {
    id: 'rbx-800',
    name: '800 Robux',
    robuxAmount: 800,
    category: 'Paket Populer',
    basePrice: 100000,
    silverPrice: 94000,
    goldPrice: 90000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Paling banyak dipilih pemain untuk gamepass fitur utama di game populer Roblox.',
    available: true,
  },
  {
    id: 'rbx-1200',
    name: '1.200 Robux',
    robuxAmount: 1200,
    category: 'Paket Populer',
    basePrice: 150000,
    silverPrice: 141000,
    goldPrice: 135000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Stok populer untuk pembelian bundle musiman, VIP pass, dan item roleplay.',
    available: true,
  },
  {
    id: 'rbx-1700',
    name: '1.700 Robux',
    robuxAmount: 1700,
    category: 'Paket Populer',
    basePrice: 212500,
    silverPrice: 200000,
    goldPrice: 191000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Paket menengah bernilai hemat untuk upgrade karakter dan koleksi limited items.',
    available: true,
  },
  {
    id: 'rbx-2200',
    name: '2.200 Robux',
    robuxAmount: 2200,
    category: 'Paket Populer',
    basePrice: 275000,
    silverPrice: 258500,
    goldPrice: 247500,
    imageUrl: ROBUX_ICON_URL,
    description: 'Pilihan efisien bagi pemain aktif untuk membuka seluruh fitur premium gamepass.',
    available: true,
  },
  {
    id: 'rbx-4500',
    name: '4.500 Robux',
    robuxAmount: 4500,
    category: 'Paket Sultan',
    basePrice: 562500,
    silverPrice: 529000,
    goldPrice: 506000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Stok Robux besar dengan prioritas antrean pengiriman dan dukungan penuh komunitas.',
    available: true,
  },
  {
    id: 'rbx-10000',
    name: '10.000 Robux',
    robuxAmount: 10000,
    category: 'Paket Sultan',
    basePrice: 1250000,
    silverPrice: 1175000,
    goldPrice: 1125000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Paket maksimal untuk kreator, kolektor UGC, dan pembelian item bernilai tinggi.',
    available: true,
  },
  {
    id: 'rbx-22500',
    name: '22.500 Robux',
    robuxAmount: 22500,
    category: 'Paket Sultan',
    basePrice: 2812500,
    silverPrice: 2644000,
    goldPrice: 2531000,
    imageUrl: ROBUX_ICON_URL,
    description: 'Paket grosir komunitas untuk kreator developer Roblox dan kolektor korporat.',
    available: true,
  },
];

export const INITIAL_ROBUX_SOURCES: RobuxSource[] = [
  {
    id: 'SRC-01',
    groupName: 'The Party Never Ends Studios (Utama)',
    groupId: '35482017',
    balanceRobux: 18400,
    lowThresholdRobux: 5000,
  },
  {
    id: 'SRC-02',
    groupName: 'Komunitas Cadangan Ricen II',
    groupId: '35104492',
    balanceRobux: 2800,
    lowThresholdRobux: 4000,
  },
  {
    id: 'SRC-03',
    groupName: 'Komunitas VIP Ricen III',
    groupId: '36928175',
    balanceRobux: 12500,
    lowThresholdRobux: 5000,
  },
];

export const INITIAL_VOUCHERS: VoucherCode[] = [
  {
    id: 'VCH-01',
    code: 'RICEN10',
    discountType: 'nominal',
    discountValue: 10000,
    minOrderRp: 50000,
    quotaRemaining: 42,
    active: true,
  },
  {
    id: 'VCH-02',
    code: 'ROBUX5',
    discountType: 'percent',
    discountValue: 5,
    minOrderRp: 100000,
    quotaRemaining: 25,
    active: true,
  },
  {
    id: 'VCH-03',
    code: 'HEMAT2K',
    discountType: 'nominal',
    discountValue: 2000,
    minOrderRp: 15000,
    quotaRemaining: 120,
    active: true,
  },
  {
    id: 'VCH-04',
    code: 'WELCOMERBX',
    discountType: 'nominal',
    discountValue: 5000,
    minOrderRp: 30000,
    quotaRemaining: 68,
    active: true,
  },
  {
    id: 'VCH-05',
    code: 'SULTAN25K',
    discountType: 'nominal',
    discountValue: 25000,
    minOrderRp: 250000,
    quotaRemaining: 15,
    active: true,
  },
  {
    id: 'VCH-06',
    code: 'AKHIRBULAN',
    discountType: 'percent',
    discountValue: 8,
    minOrderRp: 150000,
    quotaRemaining: 0,
    active: false,
  },
];

export const INITIAL_ORDERS: RobuxOrder[] = [
  {
    id: 'RP-RBX-8841',
    createdAt: '30 Nov 2026, 20:42',
    expiresAt: '30 Nov 2026, 23:42',
    userId: 'USR-002',
    userName: 'Nadia Kurniawan (Kios Blox)',
    userRole: 'reseller',
    robloxUsername: 'RizqyBloxID',
    robloxUserId: 482910441,
    robloxDisplayName: 'RizqyBloxID',
    packageId: 'rbx-800',
    packageName: '800 Robux',
    robuxAmount: 800,
    deliveryMethod: 'payout_komunitas',
    paymentChannel: 'Saldo Dompet',
    midtransReference: 'WALLET-8841',
    midtransPayCode: 'Potong Saldo Reseller',
    discountAmount: 0,
    subtotalPrice: 113500,
    totalPaid: 113500,
    resellerCommission: 12500,
    status: 'success',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    sourceGroupId: '35482017',
    deliveryNote: 'Payout Komunitas otomatis berhasil dikirim ke akun RizqyBloxID.',
  },
  {
    id: 'RP-RBX-8840',
    createdAt: '30 Nov 2026, 19:15',
    expiresAt: '30 Nov 2026, 22:15',
    userId: 'USR-001',
    userName: 'Rizqy Pratama',
    userRole: 'pelanggan',
    robloxUsername: 'AldiCraft99',
    robloxUserId: 291044812,
    robloxDisplayName: 'AldiCraft99',
    packageId: 'rbx-400',
    packageName: '400 Robux',
    robuxAmount: 400,
    deliveryMethod: 'gamepass',
    gamepassCheck: {
      gamepassUrl: 'https://www.roblox.com/game-pass/882910441',
      gamepassId: '882910441',
      requiredGrossRobux: 572,
      detectedPriceRobux: 572,
      verified: true,
    },
    paymentChannel: 'QRIS',
    midtransReference: 'DEV-T291008840',
    midtransPayCode: 'QRIS-MIDTRANS-8840',
    voucherCode: 'HEMAT2K',
    discountAmount: 2000,
    subtotalPrice: 64000,
    totalPaid: 62000,
    resellerCommission: 0,
    status: 'processing',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    deliveryNote: 'Pembayaran Midtrans terverifikasi. Menunggu antrean pembelian Gamepass (572 R$).',
  },
  {
    id: 'RP-RBX-8839',
    createdAt: '30 Nov 2026, 18:04',
    expiresAt: '30 Nov 2026, 21:04',
    userId: 'USR-004',
    userName: 'Fajar Blox Store',
    userRole: 'reseller',
    robloxUsername: 'Kenzoo_YT',
    robloxUserId: 774129004,
    robloxDisplayName: 'Kenzoo_YT',
    packageId: 'rbx-1700',
    packageName: '1.700 Robux',
    robuxAmount: 1700,
    deliveryMethod: 'via_username',
    paymentChannel: 'Saldo Dompet',
    midtransReference: 'WALLET-8839',
    midtransPayCode: 'Potong Saldo Reseller',
    discountAmount: 0,
    subtotalPrice: 247000,
    totalPaid: 247000,
    resellerCommission: 15000,
    status: 'failed',
    deliveryQueueAttempts: 2,
    maxAttempts: 3,
    deliveryNote: 'Pengiriman gagal sementara. Siap dicoba ulang atau dana dikembalikan.',
  },
  {
    id: 'RP-RBX-8838',
    createdAt: '30 Nov 2026, 17:10',
    expiresAt: '30 Nov 2026, 20:10',
    userId: 'USR-001',
    userName: 'Rizqy Pratama',
    userRole: 'pelanggan',
    robloxUsername: 'SintaRoblox',
    robloxUserId: 518293001,
    robloxDisplayName: 'SintaRoblox',
    packageId: 'rbx-100',
    packageName: '100 Robux',
    robuxAmount: 100,
    deliveryMethod: 'payout_komunitas',
    paymentChannel: 'BCA Virtual Account',
    midtransReference: 'DEV-T291008838',
    midtransPayCode: '8801029384718838',
    discountAmount: 0,
    subtotalPrice: 16500,
    totalPaid: 16500,
    resellerCommission: 0,
    status: 'pending',
    deliveryQueueAttempts: 0,
    maxAttempts: 3,
    deliveryNote: 'Menunggu pembayaran BCA Virtual Account melalui gateway Midtrans.',
  },
  {
    id: 'RP-RBX-8837',
    createdAt: '30 Nov 2026, 15:48',
    expiresAt: '30 Nov 2026, 18:48',
    userId: 'USR-005',
    userName: 'Bagas Pradipta',
    userRole: 'pelanggan',
    robloxUsername: 'BagasProPlayz',
    robloxUserId: 604182775,
    robloxDisplayName: 'BagasProPlayz',
    packageId: 'rbx-1200',
    packageName: '1.200 Robux',
    robuxAmount: 1200,
    deliveryMethod: 'gamepass',
    gamepassCheck: {
      gamepassUrl: 'https://www.roblox.com/game-pass/901247881',
      gamepassId: '901247881',
      requiredGrossRobux: 1715,
      detectedPriceRobux: 1715,
      verified: true,
    },
    paymentChannel: 'BRI Virtual Account',
    midtransReference: 'DEV-T291008837',
    midtransPayCode: '8881029384718837',
    voucherCode: 'WELCOMERBX',
    discountAmount: 5000,
    subtotalPrice: 186000,
    totalPaid: 181000,
    resellerCommission: 0,
    status: 'paid',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    deliveryNote: 'Dana BRI VA sudah diterima Midtrans. Antrean pembelian Gamepass (1.715 R$) siap diproses admin.',
    complaint: {
      reason: 'Pembayaran BRI VA sudah berhasil 20 menit lalu, mohon segera diproses untuk event gamepass.',
      submittedAt: '30 Nov 2026, 16:08',
      status: 'Menunggu Admin',
    },
  },
  {
    id: 'RP-RBX-8836',
    createdAt: '28 Nov 2026, 19:20',
    expiresAt: '28 Nov 2026, 22:20',
    userId: 'USR-002',
    userName: 'Nadia Kurniawan (Kios Blox)',
    userRole: 'reseller',
    robloxUsername: 'NadiaVIP_RBX',
    robloxUserId: 394810229,
    robloxDisplayName: 'NadiaVIP_RBX',
    packageId: 'rbx-4500',
    packageName: '4.500 Robux',
    robuxAmount: 4500,
    deliveryMethod: 'payout_komunitas',
    paymentChannel: 'Saldo Dompet',
    midtransReference: 'WALLET-8836',
    midtransPayCode: 'Potong Saldo Reseller',
    discountAmount: 0,
    subtotalPrice: 618000,
    totalPaid: 618000,
    resellerCommission: 57000,
    status: 'success',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    sourceGroupId: '35482017',
    deliveryNote: 'Payout Komunitas otomatis 4.500 R$ berhasil dikirim ke @NadiaVIP_RBX.',
  },
  {
    id: 'RP-RBX-8835',
    createdAt: '30 Nov 2026, 13:22',
    expiresAt: '30 Nov 2026, 16:22',
    userId: 'USR-006',
    userName: 'Clarissa Putri',
    userRole: 'pelanggan',
    robloxUsername: 'ClariBlox_ID',
    robloxUserId: 719023441,
    robloxDisplayName: 'ClariBlox_ID',
    packageId: 'rbx-2200',
    packageName: '2.200 Robux',
    robuxAmount: 2200,
    deliveryMethod: 'via_username',
    paymentChannel: 'Mandiri Virtual Account',
    midtransReference: 'DEV-T291008835',
    midtransPayCode: '8902229384718835',
    voucherCode: 'ROBUX5',
    discountAmount: 16800,
    subtotalPrice: 336000,
    totalPaid: 319200,
    resellerCommission: 0,
    status: 'processing',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    deliveryNote: 'Pembayaran Mandiri VA tervalidasi. Pesanan via gift resmi dalam antrean admin.',
  },
  {
    id: 'RP-RBX-8834',
    createdAt: '29 Nov 2026, 14:15',
    expiresAt: '29 Nov 2026, 17:15',
    userId: 'USR-008',
    userName: 'Andhika Blox Corner',
    userRole: 'reseller',
    robloxUsername: 'DhikaHunter99',
    robloxUserId: 832194002,
    robloxDisplayName: 'DhikaHunter99',
    packageId: 'rbx-10000',
    packageName: '10.000 Robux',
    robuxAmount: 10000,
    deliveryMethod: 'payout_komunitas',
    paymentChannel: 'Saldo Dompet',
    midtransReference: 'WALLET-8834',
    midtransPayCode: 'Potong Saldo Reseller',
    discountAmount: 0,
    subtotalPrice: 1360000,
    totalPaid: 1360000,
    resellerCommission: 115000,
    status: 'success',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    sourceGroupId: '36928175',
    deliveryNote: 'Payout Komunitas VIP 10.000 R$ selesai dikirim ke @DhikaHunter99.',
  },
  {
    id: 'RP-RBX-8833',
    createdAt: '30 Nov 2026, 12:05',
    expiresAt: '30 Nov 2026, 15:05',
    userId: 'USR-007',
    userName: 'Kevin Ramadhan',
    userRole: 'pelanggan',
    robloxUsername: 'KevGaming_26',
    robloxUserId: 194827310,
    robloxDisplayName: 'KevGaming_26',
    packageId: 'rbx-200',
    packageName: '200 Robux',
    robuxAmount: 200,
    deliveryMethod: 'gamepass',
    gamepassCheck: {
      gamepassUrl: 'https://www.roblox.com/game-pass/731829402',
      gamepassId: '731829402',
      requiredGrossRobux: 286,
      detectedPriceRobux: 286,
      verified: true,
    },
    paymentChannel: 'QRIS',
    midtransReference: 'DEV-T291008833',
    midtransPayCode: 'QRIS-MIDTRANS-8833',
    discountAmount: 0,
    subtotalPrice: 32500,
    totalPaid: 32500,
    resellerCommission: 0,
    status: 'pending',
    deliveryQueueAttempts: 0,
    maxAttempts: 3,
    deliveryNote: 'Menunggu scan pembayaran QRIS Midtrans untuk Gamepass 286 R$.',
  },
  {
    id: 'RP-RBX-8832',
    createdAt: '28 Nov 2026, 16:30',
    expiresAt: '28 Nov 2026, 19:30',
    userId: 'USR-004',
    userName: 'Fajar Blox Store',
    userRole: 'reseller',
    robloxUsername: 'VanoBloxID',
    robloxUserId: 551902384,
    robloxDisplayName: 'VanoBloxID',
    packageId: 'rbx-800',
    packageName: '800 Robux',
    robuxAmount: 800,
    deliveryMethod: 'payout_komunitas',
    paymentChannel: 'Saldo Dompet',
    midtransReference: 'WALLET-8832',
    midtransPayCode: 'Potong Saldo Reseller',
    discountAmount: 0,
    subtotalPrice: 118000,
    totalPaid: 118000,
    resellerCommission: 8000,
    status: 'success',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    sourceGroupId: '35482017',
    deliveryNote: 'Payout Komunitas otomatis 800 R$ berhasil dikirim ke @VanoBloxID.',
  },
  {
    id: 'RP-RBX-8831',
    createdAt: '28 Nov 2026, 11:20',
    expiresAt: '28 Nov 2026, 14:20',
    userId: 'USR-009',
    userName: 'Salsabila Topup ID',
    userRole: 'reseller',
    robloxUsername: 'SalsaGemoy07',
    robloxUserId: 648291053,
    robloxDisplayName: 'SalsaGemoy07',
    packageId: 'rbx-400',
    packageName: '400 Robux',
    robuxAmount: 400,
    deliveryMethod: 'gamepass',
    gamepassCheck: {
      gamepassUrl: 'https://www.roblox.com/game-pass/648291009',
      gamepassId: '648291009',
      requiredGrossRobux: 572,
      detectedPriceRobux: 572,
      verified: true,
    },
    paymentChannel: 'Saldo Dompet',
    midtransReference: 'WALLET-8831',
    midtransPayCode: 'Potong Saldo Reseller',
    discountAmount: 0,
    subtotalPrice: 59500,
    totalPaid: 59500,
    resellerCommission: 0,
    status: 'refunded',
    deliveryQueueAttempts: 3,
    maxAttempts: 3,
    deliveryNote: 'Dana Rp 59.500 dikembalikan otomatis ke Saldo Dompet karena batas percobaan 3/3 tercapai.',
  },
  {
    id: 'RP-RBX-8830',
    createdAt: '27 Nov 2026, 20:10',
    expiresAt: '27 Nov 2026, 23:10',
    userId: 'USR-005',
    userName: 'Bagas Pradipta',
    userRole: 'pelanggan',
    robloxUsername: 'BagasProPlayz',
    robloxUserId: 604182775,
    robloxDisplayName: 'BagasProPlayz',
    packageId: 'rbx-1700',
    packageName: '1.700 Robux',
    robuxAmount: 1700,
    deliveryMethod: 'payout_komunitas',
    paymentChannel: 'BCA Virtual Account',
    midtransReference: 'DEV-T291008830',
    midtransPayCode: '8801029384718830',
    voucherCode: 'RICEN10',
    discountAmount: 10000,
    subtotalPrice: 262000,
    totalPaid: 252000,
    resellerCommission: 0,
    status: 'success',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    sourceGroupId: '35482017',
    deliveryNote: 'Payout Komunitas 1.700 R$ terkirim ke @BagasProPlayz setelah webhook BCA VA valid.',
    complaint: {
      reason: 'Sempat mengira Robux belum masuk, ternyata sudah tampil di saldo Roblox setelah relog.',
      submittedAt: '27 Nov 2026, 20:25',
      status: 'Ditangani',
    },
  },
  {
    id: 'RP-RBX-8829',
    createdAt: '27 Nov 2026, 15:40',
    expiresAt: '27 Nov 2026, 18:40',
    userId: 'USR-006',
    userName: 'Clarissa Putri',
    userRole: 'pelanggan',
    robloxUsername: 'LunaAvatarID',
    robloxUserId: 441928375,
    robloxDisplayName: 'LunaAvatarID',
    packageId: 'rbx-800',
    packageName: '800 Robux',
    robuxAmount: 800,
    deliveryMethod: 'via_username',
    paymentChannel: 'BRI Virtual Account',
    midtransReference: 'DEV-T291008829',
    midtransPayCode: '8881029384718829',
    discountAmount: 0,
    subtotalPrice: 126000,
    totalPaid: 126000,
    resellerCommission: 0,
    status: 'success',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    deliveryNote: 'Pengiriman 800 R$ ke @LunaAvatarID diselesaikan oleh admin via jalur gift resmi.',
  },
  {
    id: 'RP-RBX-8828',
    createdAt: '26 Nov 2026, 18:55',
    expiresAt: '26 Nov 2026, 21:55',
    userId: 'USR-008',
    userName: 'Andhika Blox Corner',
    userRole: 'reseller',
    robloxUsername: 'ZidanMaster_RBX',
    robloxUserId: 918273645,
    robloxDisplayName: 'ZidanMaster_RBX',
    packageId: 'rbx-1200',
    packageName: '1.200 Robux',
    robuxAmount: 1200,
    deliveryMethod: 'gamepass',
    gamepassCheck: {
      gamepassUrl: 'https://www.roblox.com/game-pass/510293847',
      gamepassId: '510293847',
      requiredGrossRobux: 1715,
      detectedPriceRobux: 1715,
      verified: true,
    },
    paymentChannel: 'Saldo Dompet',
    midtransReference: 'WALLET-8828',
    midtransPayCode: 'Potong Saldo Reseller',
    discountAmount: 0,
    subtotalPrice: 168500,
    totalPaid: 168500,
    resellerCommission: 17500,
    status: 'success',
    deliveryQueueAttempts: 1,
    maxAttempts: 3,
    deliveryNote: 'Pembelian Gamepass 1.715 R$ untuk @ZidanMaster_RBX selesai diproses.',
  },
];

export const INITIAL_MUTATIONS: WalletMutation[] = [
  {
    id: 'MUT-9903',
    createdAt: '30 Nov 2026, 20:42',
    userId: 'USR-002',
    type: 'Komisi',
    description: 'Komisi margin level Gold · RP-RBX-8841 (800 Robux)',
    amount: 12500,
    balanceAfter: 2450000,
    channel: 'Sistem Komisi',
  },
  {
    id: 'MUT-9902',
    createdAt: '30 Nov 2026, 20:42',
    userId: 'USR-002',
    type: 'Order Saldo',
    description: 'Order RP-RBX-8841 · 800 Robux ke @RizqyBloxID',
    amount: -113500,
    balanceAfter: 2437500,
    channel: 'Saldo Dompet',
  },
  {
    id: 'MUT-9901',
    createdAt: '29 Nov 2026, 10:15',
    userId: 'USR-002',
    type: 'Deposit',
    description: 'Deposit Saldo Reseller via Midtrans BCA Virtual Account',
    amount: 1500000,
    balanceAfter: 2551000,
    channel: 'Midtrans BCA VA',
  },
  {
    id: 'MUT-9900',
    createdAt: '28 Nov 2026, 19:20',
    userId: 'USR-002',
    type: 'Komisi',
    description: 'Komisi margin level Gold · RP-RBX-8836 (4.500 Robux)',
    amount: 57000,
    balanceAfter: 1051000,
    channel: 'Sistem Komisi',
  },
  {
    id: 'MUT-9899',
    createdAt: '28 Nov 2026, 19:20',
    userId: 'USR-002',
    type: 'Order Saldo',
    description: 'Order RP-RBX-8836 · 4.500 Robux ke @NadiaVIP_RBX',
    amount: -618000,
    balanceAfter: 994000,
    channel: 'Saldo Dompet',
  },
  {
    id: 'MUT-9898',
    createdAt: '27 Nov 2026, 14:00',
    userId: 'USR-002',
    type: 'Deposit',
    description: 'Deposit Saldo Awal Reseller via Midtrans QRIS',
    amount: 1612000,
    balanceAfter: 1612000,
    channel: 'Midtrans QRIS',
  },
  {
    id: 'MUT-9897',
    createdAt: '30 Nov 2026, 18:04',
    userId: 'USR-004',
    type: 'Order Saldo',
    description: 'Order RP-RBX-8839 · 1.700 Robux ke @Kenzoo_YT',
    amount: -247000,
    balanceAfter: 875000,
    channel: 'Saldo Dompet',
  },
  {
    id: 'MUT-9896',
    createdAt: '28 Nov 2026, 16:30',
    userId: 'USR-004',
    type: 'Komisi',
    description: 'Komisi margin level Silver · RP-RBX-8832 (800 Robux)',
    amount: 8000,
    balanceAfter: 1122000,
    channel: 'Sistem Komisi',
  },
  {
    id: 'MUT-9895',
    createdAt: '28 Nov 2026, 16:30',
    userId: 'USR-004',
    type: 'Order Saldo',
    description: 'Order RP-RBX-8832 · 800 Robux ke @VanoBloxID',
    amount: -118000,
    balanceAfter: 1114000,
    channel: 'Saldo Dompet',
  },
  {
    id: 'MUT-9894',
    createdAt: '27 Nov 2026, 09:40',
    userId: 'USR-004',
    type: 'Deposit',
    description: 'Deposit Saldo Reseller via Midtrans BRI Virtual Account',
    amount: 1232000,
    balanceAfter: 1232000,
    channel: 'Midtrans BRI VA',
  },
  {
    id: 'MUT-9893',
    createdAt: '29 Nov 2026, 14:15',
    userId: 'USR-008',
    type: 'Komisi',
    description: 'Komisi margin level Gold · RP-RBX-8834 (10.000 Robux)',
    amount: 115000,
    balanceAfter: 3820000,
    channel: 'Sistem Komisi',
  },
  {
    id: 'MUT-9892',
    createdAt: '29 Nov 2026, 14:15',
    userId: 'USR-008',
    type: 'Order Saldo',
    description: 'Order RP-RBX-8834 · 10.000 Robux ke @DhikaHunter99',
    amount: -1360000,
    balanceAfter: 3705000,
    channel: 'Saldo Dompet',
  },
  {
    id: 'MUT-9891',
    createdAt: '28 Nov 2026, 11:50',
    userId: 'USR-009',
    type: 'Refund',
    description: 'Refund otomatis batas retry 3/3 · RP-RBX-8831',
    amount: 59500,
    balanceAfter: 1240000,
    channel: 'Refund Sistem',
  },
  {
    id: 'MUT-9890',
    createdAt: '28 Nov 2026, 11:20',
    userId: 'USR-009',
    type: 'Order Saldo',
    description: 'Order RP-RBX-8831 · 400 Robux ke @SalsaGemoy07',
    amount: -59500,
    balanceAfter: 1180500,
    channel: 'Saldo Dompet',
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'AUD-503',
    timestamp: '30 Nov 2026, 20:42',
    actor: 'Sistem Pengiriman',
    action: 'PAYOUT_SUCCESS',
    target: 'RP-RBX-8841',
    detail: '800 R$ dikirim dari Komunitas Utama Ricen Pedia (35482017) ke @RizqyBloxID.',
  },
  {
    id: 'AUD-502',
    timestamp: '30 Nov 2026, 19:16',
    actor: 'Pembayaran Midtrans',
    action: 'PAYMENT_PAID',
    target: 'RP-RBX-8840',
    detail: 'Pembayaran terkonfirmasi otomatis. Status berubah pending -> paid -> processing.',
  },
  {
    id: 'AUD-501',
    timestamp: '30 Nov 2026, 18:05',
    actor: 'Sistem Pengiriman',
    action: 'QUEUE_RETRY_SCHEDULED',
    target: 'RP-RBX-8839',
    detail: 'Percobaan pengiriman 2/3 gagal sementara; menunggu tindakan admin atau refund.',
  },
  {
    id: 'AUD-500',
    timestamp: '30 Nov 2026, 16:30',
    actor: 'Dinda Topup Studio',
    action: 'RESELLER_REGISTER_PENDING',
    target: 'USR-011',
    detail: 'Pengajuan kemitraan reseller (dinda.studio@ricenpedia.id) menunggu konfirmasi admin.',
  },
  {
    id: 'AUD-499',
    timestamp: '30 Nov 2026, 16:08',
    actor: 'Bagas Pradipta',
    action: 'COMPLAINT_SUBMITTED',
    target: 'RP-RBX-8837',
    detail: 'Pelanggan mengajukan komplain antrean Gamepass BRI VA agar segera diproses.',
  },
  {
    id: 'AUD-498',
    timestamp: '30 Nov 2026, 15:52',
    actor: 'Pembayaran Midtrans',
    action: 'WEBHOOK_PAID_QUEUED',
    target: 'RP-RBX-8837',
    detail: 'Pembayaran DEV-T291008837 (BRI VA) tervalidasi dan masuk antrean kirim.',
  },
  {
    id: 'AUD-497',
    timestamp: '30 Nov 2026, 14:12',
    actor: 'Raka Pratama (BloxMart ID)',
    action: 'RESELLER_REGISTER_PENDING',
    target: 'USR-010',
    detail: 'Pengajuan kemitraan reseller (raka.bloxmart@ricenpedia.id) menunggu konfirmasi admin.',
  },
  {
    id: 'AUD-496',
    timestamp: '29 Nov 2026, 14:16',
    actor: 'Sistem Pengiriman',
    action: 'PAYOUT_SUCCESS',
    target: 'RP-RBX-8834',
    detail: '10.000 R$ dikirim dari Komunitas VIP Ricen III (36928175) ke @DhikaHunter99.',
  },
  {
    id: 'AUD-495',
    timestamp: '28 Nov 2026, 11:50',
    actor: 'Sistem Pengiriman',
    action: 'AUTO_REFUND_MAX_ATTEMPT',
    target: 'RP-RBX-8831',
    detail: 'Batas percobaan 3/3 tercapai. Saldo Rp 59.500 dikembalikan otomatis ke Salsabila Topup ID.',
  },
  {
    id: 'AUD-494',
    timestamp: '27 Nov 2026, 20:32',
    actor: 'Dimas Aditya',
    action: 'COMPLAINT_RESOLVED',
    target: 'RP-RBX-8830',
    detail: 'Komplain RP-RBX-8830 ditandai selesai ditangani setelah saldo Robux terkonfirmasi masuk.',
  },
];
