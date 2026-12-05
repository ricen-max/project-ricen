export type UserRole = 'pelanggan' | 'reseller' | 'admin';

export type ResellerLevel = 'Silver' | 'Gold';

export type ActiveScreen = 'login' | 'katalog' | 'reseller' | 'admin';

export type RobuxTierCategory = 'Paket Hemat' | 'Paket Populer' | 'Paket Sultan';

export type DeliveryMethodType = 'payout_komunitas' | 'gamepass' | 'via_username';

export type PaymentChannel =
  | 'QRIS'
  | 'BCA Virtual Account'
  | 'BRI Virtual Account'
  | 'Mandiri Virtual Account'
  | 'Saldo Dompet';

export type OrderStatus =
  | 'pending'
  | 'paid'
  | 'processing'
  | 'success'
  | 'failed'
  | 'refunded';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  resellerLevel?: ResellerLevel;
  resellerStatus?: 'pending' | 'approved' | 'rejected';
  balance: number;
  tierLabel: string;
  joinedAt: string;
  active: boolean;
}

export interface RobuxPackage {
  id: string;
  name: string;
  robuxAmount: number;
  category: RobuxTierCategory;
  basePrice: number;
  silverPrice: number;
  goldPrice: number;
  imageUrl?: string;
  description: string;
  available: boolean;
}

export interface RobloxUsernameCheck {
  username: string;
  robloxUserId: number;
  displayName: string;
  avatarUrl?: string;
  isGroupMember?: boolean;
  joinedGroupDays: number | null;
  groupEligible: boolean;
  groupId?: string;
  groupName?: string;
  groupRoleName?: string;
  verificationMode?: 'open_cloud' | 'public_api';
  verifiedAt: string;
}

export interface GamepassCheckResult {
  gamepassUrl: string;
  gamepassId: string;
  gamepassName?: string;
  creatorName?: string;
  requiredGrossRobux: number;
  detectedPriceRobux: number;
  verified: boolean;
}

export interface RobuxSource {
  id: string;
  groupName: string;
  groupId: string;
  balanceRobux: number;
  lowThresholdRobux: number;
}

export interface VoucherCode {
  id: string;
  code: string;
  discountType: 'nominal' | 'percent';
  discountValue: number;
  minOrderRp: number;
  quotaRemaining: number;
  active: boolean;
}

export interface OrderComplaint {
  reason: string;
  submittedAt: string;
  status: 'Menunggu Admin' | 'Ditangani';
}

export interface RobuxOrder {
  id: string;
  createdAt: string;
  expiresAt: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  robloxUsername: string;
  robloxUserId: number;
  robloxDisplayName: string;
  packageId: string;
  packageName: string;
  robuxAmount: number;
  deliveryMethod: DeliveryMethodType;
  gamepassCheck?: GamepassCheckResult;
  paymentChannel: PaymentChannel;
  midtransReference: string;
  midtransPayCode: string;
  midtransQrUrl?: string;
  midtransCheckoutUrl?: string;
  buyerContact?: string;
  voucherCode?: string;
  discountAmount: number;
  subtotalPrice: number;
  totalPaid: number;
  resellerCommission: number;
  status: OrderStatus;
  deliveryQueueAttempts: number;
  maxAttempts: number;
  sourceGroupId?: string;
  deliveryNote: string;
  complaint?: OrderComplaint;
}

export interface WalletMutation {
  id: string;
  createdAt: string;
  userId: string;
  type: 'Deposit' | 'Order Saldo' | 'Komisi' | 'Refund';
  description: string;
  amount: number;
  balanceAfter: number;
  channel: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId?: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
}
