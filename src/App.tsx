import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  PRIMARY_ROBLOX_GROUP_ID,
  PRIMARY_ROBLOX_GROUP_NAME,
  ROBUX_ICON_URL,
  calculateCustomRobuxPricing,
  calculateDeliveryMethodPrice,
  formatRobux,
  formatRupiah,
  validatePayoutCommunityEligibility,
} from './data/seedData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  formatFirestoreTimestamp,
  googleProvider,
  handleFirestoreError,
  isBootstrappedAdminEmail,
  stripUndefined,
} from './firebase';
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
  PaymentChannel,
  UserAccount,
  UserRole,
  VoucherCode,
  WalletMutation,
} from './types/ricen';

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

function formatDateOnly(): string {
  return new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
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

function toTimestampSeconds(val: unknown): number {
  if (val instanceof Timestamp) return val.seconds;
  return 0;
}

function mapUserDoc(id: string, data: Record<string, unknown>): UserAccount {
  return {
    id,
    name: String(data.name ?? 'Pengguna'),
    email: String(data.email ?? ''),
    role: (data.role as UserRole) ?? 'pelanggan',
    resellerLevel: data.resellerLevel as ResellerLevel | undefined,
    resellerStatus: data.resellerStatus as UserAccount['resellerStatus'],
    balance: Number(data.balance ?? 0),
    tierLabel: String(data.tierLabel ?? 'Pelanggan Terdaftar'),
    joinedAt: String(data.joinedAt ?? ''),
    active: Boolean(data.active ?? true),
  };
}

function mapOrderDoc(id: string, data: Record<string, unknown>): RobuxOrder & { _ts: number } {
  return {
    id,
    createdAt: formatFirestoreTimestamp(data.createdAt, data.createdAtLabel as string | undefined),
    expiresAt: String(data.expiresAt ?? ''),
    userId: String(data.userId ?? ''),
    userName: String(data.userName ?? ''),
    userRole: (data.userRole as UserRole) ?? 'pelanggan',
    robloxUsername: String(data.robloxUsername ?? ''),
    robloxUserId: Number(data.robloxUserId ?? 0),
    robloxDisplayName: String(data.robloxDisplayName ?? ''),
    packageId: String(data.packageId ?? ''),
    packageName: String(data.packageName ?? ''),
    robuxAmount: Number(data.robuxAmount ?? 0),
    deliveryMethod: (data.deliveryMethod as DeliveryMethodType) ?? 'payout_komunitas',
    gamepassCheck: data.gamepassCheck as GamepassCheckResult | undefined,
    paymentChannel: (data.paymentChannel as PaymentChannel) ?? 'QRIS',
    midtransReference: String(data.midtransReference ?? ''),
    midtransPayCode: String(data.midtransPayCode ?? ''),
    midtransQrUrl: data.midtransQrUrl as string | undefined,
    midtransCheckoutUrl: data.midtransCheckoutUrl as string | undefined,
    buyerContact: data.buyerContact as string | undefined,
    voucherCode: data.voucherCode as string | undefined,
    discountAmount: Number(data.discountAmount ?? 0),
    subtotalPrice: Number(data.subtotalPrice ?? 0),
    totalPaid: Number(data.totalPaid ?? 0),
    resellerCommission: Number(data.resellerCommission ?? 0),
    status: (data.status as RobuxOrder['status']) ?? 'pending',
    deliveryQueueAttempts: Number(data.deliveryQueueAttempts ?? 0),
    maxAttempts: Number(data.maxAttempts ?? 3),
    sourceGroupId: data.sourceGroupId as string | undefined,
    deliveryNote: String(data.deliveryNote ?? ''),
    complaint: data.complaint as RobuxOrder['complaint'],
    _ts: toTimestampSeconds(data.createdAt),
  };
}

function mapMutationDoc(id: string, data: Record<string, unknown>): WalletMutation & { _ts: number } {
  return {
    id,
    createdAt: formatFirestoreTimestamp(data.createdAt, data.createdAtLabel as string | undefined),
    userId: String(data.userId ?? ''),
    type: (data.type as WalletMutation['type']) ?? 'Deposit',
    description: String(data.description ?? ''),
    amount: Number(data.amount ?? 0),
    balanceAfter: Number(data.balanceAfter ?? 0),
    channel: String(data.channel ?? ''),
    _ts: toTimestampSeconds(data.createdAt),
  };
}

function mapAuditDoc(id: string, data: Record<string, unknown>): AuditLogEntry {
  return {
    id,
    timestamp: formatFirestoreTimestamp(data.timestamp, data.timestampLabel as string | undefined),
    actorId: data.actorId as string | undefined,
    actor: String(data.actor ?? ''),
    action: String(data.action ?? ''),
    target: String(data.target ?? ''),
    detail: String(data.detail ?? ''),
  };
}

const THEME_STORAGE_KEY = 'ricen_pedia_theme';

function getInitialDarkMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(getInitialDarkMode);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('katalog');
  const [loginDefaultMode, setLoginDefaultMode] = useState<'login' | 'register'>('login');
  const [loginDefaultAccountType, setLoginDefaultAccountType] = useState<'pelanggan' | 'reseller'>('pelanggan');

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.style.colorScheme = isDark ? 'dark' : 'light';
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const handleToggleDarkMode = () => {
    setIsDark((prev) => !prev);
  };

  const [dbPackages, setDbPackages] = useState<RobuxPackage[]>([]);
  const [dbVouchers, setDbVouchers] = useState<VoucherCode[]>([]);
  const [dbVouchersLoaded, setDbVouchersLoaded] = useState(false);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [orders, setOrders] = useState<RobuxOrder[]>([]);
  const [mutations, setMutations] = useState<WalletMutation[]>([]);
  const [robuxSources, setRobuxSources] = useState<RobuxSource[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const seededAttemptRef = useRef<string | null>(null);
  const signingInRef = useRef(false);
  const pendingResellerIntentRef = useRef<{ storeName: string } | null>(null);

  const packages = useMemo(
    () => (dbPackages.length > 0 ? dbPackages : INITIAL_ROBUX_PACKAGES),
    [dbPackages]
  );

  const vouchers = useMemo(
    () =>
      dbVouchersLoaded
        ? dbVouchers
        : INITIAL_VOUCHERS.filter((v) => v.active),
    [dbVouchers, dbVouchersLoaded]
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  const routeForUser = (user: UserAccount): ActiveScreen => {
    if (user.role === 'admin' && user.active) return 'admin';
    if (user.role === 'reseller' && user.resellerStatus === 'approved' && user.active) {
      return 'reseller';
    }
    if (user.role === 'reseller' && (user.resellerStatus === 'pending' || user.resellerStatus === 'rejected')) {
      return 'login';
    }
    return 'katalog';
  };

  // 1. Public packages listener (available to everyone)
  useEffect(() => {
    const pkgQuery = query(collection(db, 'packages'), orderBy('robuxAmount', 'asc'));
    const unsub = onSnapshot(
      pkgQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as RobuxPackage),
          id: d.id,
        }));
        setDbPackages(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'packages');
      }
    );
    return () => unsub();
  }, []);

  // 2. Vouchers listener (active vouchers for public/customer, all vouchers for Admin)
  useEffect(() => {
    const isAdminUser = currentUser?.role === 'admin';
    const vchRef = isAdminUser
      ? collection(db, 'vouchers')
      : query(collection(db, 'vouchers'), where('active', '==', true));

    const unsub = onSnapshot(
      vchRef,
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as VoucherCode),
          id: d.id,
        }));
        setDbVouchers(list);
        setDbVouchersLoaded(true);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'vouchers');
      }
    );
    return () => unsub();
  }, [currentUser?.role]);

  // 3. Firebase Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setEmailVerifiedState(Boolean(fbUser?.emailVerified));
      setAuthReady(true);
      if (!fbUser) {
        setCurrentUser(null);
        setUsers([]);
        setOrders([]);
        setMutations([]);
        setRobuxSources([]);
        setAuditLogs([]);
        seededAttemptRef.current = null;
      }
    });
    return () => unsub();
  }, []);

  // 4. Current user profile listener + auto-provision profile if signed in
  useEffect(() => {
    if (!firebaseUser) return;

    const userDocRef = doc(db, 'users', firebaseUser.uid);
    let cancelled = false;

    const ensureProfileAndListen = async () => {
      if (signingInRef.current) return;
      try {
        const snap = await getDoc(userDocRef);
        const email = (firebaseUser.email ?? '').toLowerCase();
        const isVerifiedAdmin = isBootstrappedAdminEmail(email) && firebaseUser.emailVerified;

        if (!snap.exists() && !cancelled && !signingInRef.current) {
          const resellerIntent = pendingResellerIntentRef.current;
          pendingResellerIntentRef.current = null;

          const profilePayload = stripUndefined({
            id: firebaseUser.uid,
            name: resellerIntent?.storeName || firebaseUser.displayName || email.split('@')[0] || 'Pengguna Ricen',
            email,
            role: isVerifiedAdmin ? 'admin' : resellerIntent ? 'reseller' : 'pelanggan',
            resellerLevel: !isVerifiedAdmin && resellerIntent ? 'Silver' : undefined,
            resellerStatus: !isVerifiedAdmin && resellerIntent ? 'pending' : undefined,
            balance: 0,
            tierLabel: isVerifiedAdmin
              ? 'Administrator'
              : resellerIntent
                ? 'Menunggu Konfirmasi Admin'
                : 'Pelanggan Terdaftar',
            joinedAt: formatDateOnly(),
            active: isVerifiedAdmin ? true : !resellerIntent,
            createdAt: serverTimestamp(),
          });

          await setDoc(userDocRef, profilePayload);

          if (!isVerifiedAdmin && resellerIntent) {
            const logId = `AUD-${Date.now()}`;
            await setDoc(doc(db, 'auditLogs', logId), {
              id: logId,
              timestamp: serverTimestamp(),
              timestampLabel: formatNow(),
              actorId: firebaseUser.uid,
              actor: String(profilePayload.name),
              action: 'RESELLER_REGISTER_PENDING',
              target: firebaseUser.uid,
              detail: `Pengajuan kemitraan reseller (${email}) menunggu konfirmasi admin.`,
            });
          }
        } else if (snap.exists() && isVerifiedAdmin && snap.data()?.role !== 'admin') {
          await updateDoc(userDocRef, {
            role: 'admin',
            tierLabel: 'Administrator',
            active: true,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}`);
      }
    };

    void ensureProfileAndListen();

    const unsub = onSnapshot(
      userDocRef,
      (snap) => {
        if (!snap.exists()) return;
        const mapped = mapUserDoc(snap.id, snap.data() as Record<string, unknown>);
        setCurrentUser(mapped);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [firebaseUser]);

  // 5. Auto-seed initial dataset once when an Admin signs in
  useEffect(() => {
    if (!firebaseUser || currentUser?.role !== 'admin') return;
    if (seededAttemptRef.current === firebaseUser.uid) return;
    seededAttemptRef.current = firebaseUser.uid;

    const seedIfNeeded = async () => {
      try {
        const adminDocRef = doc(db, 'admins', firebaseUser.uid);
        const adminSnap = await getDoc(adminDocRef);
        if (!adminSnap.exists()) {
          await setDoc(adminDocRef, {
            uid: firebaseUser.uid,
            email: (firebaseUser.email ?? BOOTSTRAPPED_ADMIN_EMAIL).toLowerCase(),
            createdAt: serverTimestamp(),
          });
        }

        const configRef = doc(db, 'config', 'seed_v1');
        const configSnap = await getDoc(configRef);
        if (configSnap.exists()) {
          const primarySrcRef = doc(db, 'robuxSources', 'SRC-01');
          const primarySrcSnap = await getDoc(primarySrcRef);
          if (primarySrcSnap.exists() && primarySrcSnap.data()?.groupId === '34819204') {
            await updateDoc(primarySrcRef, {
              groupId: PRIMARY_ROBLOX_GROUP_ID,
              groupName: `${PRIMARY_ROBLOX_GROUP_NAME} (Utama)`,
              updatedAt: serverTimestamp(),
            });
          }

          const rateConfigRef = doc(db, 'config', 'market_rate_125');
          const rateConfigSnap = await getDoc(rateConfigRef);
          if (!rateConfigSnap.exists()) {
            const rateBatch = writeBatch(db);
            for (const pkg of INITIAL_ROBUX_PACKAGES) {
              rateBatch.set(
                doc(db, 'packages', pkg.id),
                stripUndefined({ ...pkg, updatedAt: serverTimestamp() }),
                { merge: true }
              );
            }
            rateBatch.set(rateConfigRef, {
              seeded: true,
              seededAt: serverTimestamp(),
            });
            await rateBatch.commit();
            showToast('Tarif katalog diperbarui ke Rp 120 / Rp 125 / Rp 145 per Robux.');
          }
          return;
        }

        const batch = writeBatch(db);

        for (const pkg of INITIAL_ROBUX_PACKAGES) {
          batch.set(doc(db, 'packages', pkg.id), stripUndefined({ ...pkg, updatedAt: serverTimestamp() }));
        }
        batch.set(doc(db, 'config', 'market_rate_125'), {
          seeded: true,
          seededAt: serverTimestamp(),
        });

        for (const src of INITIAL_ROBUX_SOURCES) {
          batch.set(doc(db, 'robuxSources', src.id), stripUndefined({ ...src, updatedAt: serverTimestamp() }));
        }

        for (const vch of INITIAL_VOUCHERS) {
          batch.set(doc(db, 'vouchers', vch.id), stripUndefined({ ...vch, updatedAt: serverTimestamp() }));
        }

        for (const u of INITIAL_USERS) {
          if (u.role === 'admin') continue;
          const { password: _omit, ...safeUser } = u;
          batch.set(
            doc(db, 'users', u.id),
            stripUndefined({
              ...safeUser,
              createdAt: serverTimestamp(),
            })
          );
        }

        INITIAL_ORDERS.forEach((o, idx) => {
          const offsetMs = idx * 3600 * 1000;
          batch.set(
            doc(db, 'orders', o.id),
            stripUndefined({
              ...o,
              createdAt: Timestamp.fromMillis(Date.now() - offsetMs),
              createdAtLabel: o.createdAt,
            })
          );
        });

        INITIAL_MUTATIONS.forEach((m, idx) => {
          const offsetMs = idx * 3600 * 1000;
          batch.set(
            doc(db, 'mutations', m.id),
            stripUndefined({
              ...m,
              createdAt: Timestamp.fromMillis(Date.now() - offsetMs),
              createdAtLabel: m.createdAt,
            })
          );
        });

        INITIAL_AUDIT_LOGS.forEach((l, idx) => {
          const offsetMs = idx * 3600 * 1000;
          batch.set(
            doc(db, 'auditLogs', l.id),
            stripUndefined({
              ...l,
              actorId: firebaseUser.uid,
              timestamp: Timestamp.fromMillis(Date.now() - offsetMs),
              timestampLabel: l.timestamp,
            })
          );
        });

        batch.set(configRef, {
          seeded: true,
          seededAt: serverTimestamp(),
        });

        await batch.commit();
        showToast('Data toko berhasil disiapkan.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'config/seed_v1');
      }
    };

    void seedIfNeeded();
  }, [firebaseUser, currentUser?.role]);

  // 6. Role-scoped data listeners (Orders, Mutations, Users, RobuxSources, AuditLogs)
  useEffect(() => {
    if (!firebaseUser || !currentUser) return;

    const isAdminUser = currentUser.role === 'admin';

    const ordersQuery = isAdminUser
      ? collection(db, 'orders')
      : query(collection(db, 'orders'), where('userId', '==', firebaseUser.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const mapped = snap.docs
          .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b._ts - a._ts)
          .map(({ _ts: _ignored, ...rest }) => rest);
        setOrders(mapped);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );

    const mutationsQuery = isAdminUser
      ? collection(db, 'mutations')
      : query(collection(db, 'mutations'), where('userId', '==', firebaseUser.uid));

    const unsubMutations = onSnapshot(
      mutationsQuery,
      (snap) => {
        const mapped = snap.docs
          .map((d) => mapMutationDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => b._ts - a._ts)
          .map(({ _ts: _ignored, ...rest }) => rest);
        setMutations(mapped);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'mutations');
      }
    );

    if (!isAdminUser) {
      setUsers([currentUser]);
      setRobuxSources([]);
      setAuditLogs([]);
      return () => {
        unsubOrders();
        unsubMutations();
      };
    }

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        const list = snap.docs.map((d) => mapUserDoc(d.id, d.data() as Record<string, unknown>));
        setUsers(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'users');
      }
    );

    const unsubSources = onSnapshot(
      collection(db, 'robuxSources'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          ...(d.data() as RobuxSource),
          id: d.id,
        }));
        setRobuxSources(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'robuxSources');
      }
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'auditLogs'), orderBy('timestamp', 'desc')),
      (snap) => {
        const list = snap.docs.map((d) =>
          mapAuditDoc(d.id, d.data() as Record<string, unknown>)
        );
        setAuditLogs(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'auditLogs');
      }
    );

    return () => {
      unsubOrders();
      unsubMutations();
      unsubUsers();
      unsubSources();
      unsubLogs();
    };
  }, [firebaseUser, currentUser?.id, currentUser?.role]);

  // Keep current screen aligned if user logs in or role changes
  const handleGoogleLogin = async (options?: {
    asReseller?: boolean;
    storeName?: string;
    stayOnCatalog?: boolean;
  }): Promise<{ ok: boolean; error?: string; pendingApproval?: boolean }> => {
    signingInRef.current = true;
    try {
      if (options?.asReseller && options.storeName) {
        pendingResellerIntentRef.current = { storeName: options.storeName };
      } else {
        pendingResellerIntentRef.current = null;
      }

      const cred = await signInWithPopup(auth, googleProvider);
      const fbUser = cred.user;
      const email = (fbUser.email ?? '').toLowerCase();
      const isVerifiedAdmin = isBootstrappedAdminEmail(email) && fbUser.emailVerified;

      const userRef = doc(db, 'users', fbUser.uid);
      const existingSnap = await getDoc(userRef);

      let profile: UserAccount;
      if (existingSnap.exists()) {
        profile = mapUserDoc(existingSnap.id, existingSnap.data() as Record<string, unknown>);
        if (isVerifiedAdmin && profile.role !== 'admin') {
          await updateDoc(userRef, {
            role: 'admin',
            tierLabel: 'Administrator',
            active: true,
            updatedAt: serverTimestamp(),
          });
          profile = {
            ...profile,
            role: 'admin',
            tierLabel: 'Administrator',
            active: true,
          };
        } else if (options?.asReseller && profile.role === 'pelanggan' && !isVerifiedAdmin) {
          await updateDoc(userRef, {
            role: 'reseller',
            resellerStatus: 'pending',
            resellerLevel: 'Silver',
            tierLabel: 'Menunggu Konfirmasi Admin',
            active: false,
            updatedAt: serverTimestamp(),
          });
          const logId = `AUD-${Date.now()}`;
          await setDoc(doc(db, 'auditLogs', logId), {
            id: logId,
            timestamp: serverTimestamp(),
            timestampLabel: formatNow(),
            actorId: fbUser.uid,
            actor: options.storeName || profile.name,
            action: 'RESELLER_REGISTER_PENDING',
            target: fbUser.uid,
            detail: `Pengajuan kemitraan reseller (${email}) menunggu konfirmasi admin.`,
          });
          return { ok: true, pendingApproval: true };
        }
      } else {
        const asReseller = Boolean(options?.asReseller && !isVerifiedAdmin);
        const newPayload = stripUndefined({
          id: fbUser.uid,
          name: options?.storeName || fbUser.displayName || email.split('@')[0] || 'Pengguna Ricen',
          email,
          role: isVerifiedAdmin ? 'admin' : asReseller ? 'reseller' : 'pelanggan',
          resellerLevel: asReseller ? 'Silver' : undefined,
          resellerStatus: asReseller ? 'pending' : undefined,
          balance: 0,
          tierLabel: isVerifiedAdmin
            ? 'Administrator'
            : asReseller
              ? 'Menunggu Konfirmasi Admin'
              : 'Pelanggan Terdaftar',
          joinedAt: formatDateOnly(),
          active: isVerifiedAdmin ? true : !asReseller,
          createdAt: serverTimestamp(),
        });
        await setDoc(userRef, newPayload);

        if (asReseller) {
          const logId = `AUD-${Date.now()}`;
          await setDoc(doc(db, 'auditLogs', logId), {
            id: logId,
            timestamp: serverTimestamp(),
            timestampLabel: formatNow(),
            actorId: fbUser.uid,
            actor: String(newPayload.name),
            action: 'RESELLER_REGISTER_PENDING',
            target: fbUser.uid,
            detail: `Pengajuan kemitraan reseller (${email}) menunggu konfirmasi admin.`,
          });
          return { ok: true, pendingApproval: true };
        }

        profile = mapUserDoc(fbUser.uid, newPayload as Record<string, unknown>);
      }

      if (profile.role === 'reseller' && profile.resellerStatus === 'pending') {
        return { ok: true, pendingApproval: true };
      }

      if (profile.role === 'reseller' && profile.resellerStatus === 'rejected') {
        return { ok: false, error: 'Pengajuan Mitra Reseller Anda ditolak oleh Admin.' };
      }

      if (!profile.active) {
        return { ok: false, error: 'Akun Anda sedang dinonaktifkan oleh admin.' };
      }

      if (!options?.stayOnCatalog) {
        setActiveScreen(routeForUser(profile));
      }
      showToast(`Selamat datang, ${profile.name}.`);
      return { ok: true };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      const message = err instanceof Error ? err.message : String(err);

      if (code === 'auth/popup-closed-by-user' || message.includes('popup-closed-by-user')) {
        return { ok: false, error: 'Jendela masuk Google ditutup sebelum selesai.' };
      }
      if (code === 'auth/popup-blocked' || message.includes('popup-blocked')) {
        return {
          ok: false,
          error: 'Pop-up Google diblokir oleh browser. Izinkan pop-up untuk situs ini lalu coba lagi.',
        };
      }
      if (code === 'auth/unauthorized-domain' || message.includes('unauthorized-domain')) {
        return {
          ok: false,
          error: 'Domain ini belum terdaftar untuk masuk dengan Google. Gunakan login Email & Kata Sandi atau hubungi admin.',
        };
      }
      if (code === 'auth/operation-not-allowed' || message.includes('operation-not-allowed')) {
        return {
          ok: false,
          error: 'Metode masuk dengan Google belum diaktifkan. Silakan gunakan Email & Kata Sandi.',
        };
      }
      return {
        ok: false,
        error: 'Gagal masuk dengan Google. Silakan coba lagi atau gunakan Email & Kata Sandi.',
      };
    } finally {
      signingInRef.current = false;
    }
  };

  const handleEmailLogin = async (options: {
    email: string;
    password: string;
    stayOnCatalog?: boolean;
  }): Promise<{ ok: boolean; error?: string; info?: string; pendingApproval?: boolean }> => {
    const cleanEmail = options.email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Masukkan alamat email yang valid.' };
    }
    if (!options.password || options.password.length < 6) {
      return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
    }

    signingInRef.current = true;
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, options.password);
      const fbUser = cred.user;
      const email = (fbUser.email ?? cleanEmail).toLowerCase();
      const isAdminAddress = isBootstrappedAdminEmail(email);
      const isVerifiedAdmin = isAdminAddress && fbUser.emailVerified;

      if (isAdminAddress && !fbUser.emailVerified) {
        void sendEmailVerification(fbUser).catch(() => {});
      }

      const userRef = doc(db, 'users', fbUser.uid);
      const existingSnap = await getDoc(userRef);

      let profile: UserAccount;
      if (existingSnap.exists()) {
        profile = mapUserDoc(existingSnap.id, existingSnap.data() as Record<string, unknown>);
        if (isVerifiedAdmin && profile.role !== 'admin') {
          await updateDoc(userRef, {
            role: 'admin',
            tierLabel: 'Administrator',
            active: true,
            updatedAt: serverTimestamp(),
          });
          profile = {
            ...profile,
            role: 'admin',
            tierLabel: 'Administrator',
            active: true,
          };
        }
      } else {
        const newPayload = stripUndefined({
          id: fbUser.uid,
          name: fbUser.displayName || email.split('@')[0] || 'Pengguna Ricen',
          email,
          role: isVerifiedAdmin ? 'admin' : 'pelanggan',
          balance: 0,
          tierLabel: isVerifiedAdmin ? 'Administrator' : 'Pelanggan Terdaftar',
          joinedAt: formatDateOnly(),
          active: true,
          createdAt: serverTimestamp(),
        });
        await setDoc(userRef, newPayload);
        profile = mapUserDoc(fbUser.uid, newPayload as Record<string, unknown>);
      }

      if (profile.role === 'reseller' && profile.resellerStatus === 'pending') {
        return { ok: true, pendingApproval: true };
      }
      if (profile.role === 'reseller' && profile.resellerStatus === 'rejected') {
        return { ok: false, error: 'Pengajuan Mitra Reseller Anda ditolak oleh Admin.' };
      }
      if (!profile.active) {
        return { ok: false, error: 'Akun Anda sedang dinonaktifkan oleh admin.' };
      }

      if (!options.stayOnCatalog) {
        setActiveScreen(routeForUser(profile));
      }

      if (isAdminAddress && !fbUser.emailVerified) {
        showToast('Email admin terdeteksi. Verifikasi email atau masuk dengan Google untuk mengaktifkan Dashboard Admin.');
        return {
          ok: true,
          info: 'Link verifikasi telah dikirim ke email Anda. Buka link tersebut atau masuk dengan Google untuk mengaktifkan akses Admin.',
        };
      }

      showToast(`Selamat datang, ${profile.name}.`);
      return { ok: true };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        return { ok: false, error: 'Email atau kata sandi tidak sesuai.' };
      }
      if (code === 'auth/too-many-requests') {
        return { ok: false, error: 'Terlalu banyak percobaan login. Silakan tunggu beberapa menit.' };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          error: 'Login Email & Kata Sandi belum diaktifkan oleh pemilik toko. Gunakan Google atau hubungi admin.',
        };
      }
      return { ok: false, error: 'Gagal masuk dengan email. Periksa kembali data Anda.' };
    } finally {
      signingInRef.current = false;
    }
  };

  const handleEmailRegister = async (options: {
    name: string;
    email: string;
    password: string;
    asReseller?: boolean;
    stayOnCatalog?: boolean;
  }): Promise<{ ok: boolean; error?: string; info?: string; pendingApproval?: boolean }> => {
    const cleanName = options.name.trim();
    const cleanEmail = options.email.trim().toLowerCase();

    if (cleanName.length < 2) {
      return { ok: false, error: 'Masukkan nama lengkap atau nama toko minimal 2 karakter.' };
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Masukkan alamat email yang valid.' };
    }
    if (!options.password || options.password.length < 6) {
      return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
    }

    signingInRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, options.password);
      const fbUser = cred.user;
      await updateProfile(fbUser, { displayName: cleanName }).catch(() => {});
      void sendEmailVerification(fbUser).catch(() => {});

      const asReseller = Boolean(options.asReseller);
      const newPayload = stripUndefined({
        id: fbUser.uid,
        name: cleanName,
        email: cleanEmail,
        role: asReseller ? 'reseller' : 'pelanggan',
        resellerLevel: asReseller ? 'Silver' : undefined,
        resellerStatus: asReseller ? 'pending' : undefined,
        balance: 0,
        tierLabel: asReseller ? 'Menunggu Konfirmasi Admin' : 'Pelanggan Terdaftar',
        joinedAt: formatDateOnly(),
        active: !asReseller,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'users', fbUser.uid), newPayload);

      if (asReseller) {
        const logId = `AUD-${Date.now()}`;
        await setDoc(doc(db, 'auditLogs', logId), {
          id: logId,
          timestamp: serverTimestamp(),
          timestampLabel: formatNow(),
          actorId: fbUser.uid,
          actor: cleanName,
          action: 'RESELLER_REGISTER_PENDING',
          target: fbUser.uid,
          detail: `Pengajuan kemitraan reseller (${cleanEmail}) menunggu konfirmasi admin.`,
        });
        showToast('Pendaftaran Mitra Reseller berhasil diajukan.');
        return { ok: true, pendingApproval: true };
      }

      if (!options.stayOnCatalog) {
        setActiveScreen('katalog');
      }

      if (isBootstrappedAdminEmail(cleanEmail)) {
        return {
          ok: true,
          info: 'Akun terdaftar. Cek email untuk verifikasi atau masuk lewat Google agar akses Admin aktif.',
        };
      }

      showToast(`Akun berhasil dibuat. Selamat datang, ${cleanName}!`);
      return { ok: true };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/email-already-in-use') {
        return { ok: false, error: 'Email ini sudah terdaftar. Silakan masuk dengan akun Anda.' };
      }
      if (code === 'auth/weak-password') {
        return { ok: false, error: 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.' };
      }
      if (code === 'auth/invalid-email') {
        return { ok: false, error: 'Format alamat email tidak valid.' };
      }
      if (code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          error: 'Pendaftaran Email & Kata Sandi belum diaktifkan. Silakan gunakan Google atau hubungi admin.',
        };
      }
      return { ok: false, error: 'Gagal mendaftarkan akun. Silakan coba lagi.' };
    } finally {
      signingInRef.current = false;
    }
  };

  const handlePasswordReset = async (
    email: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Masukkan alamat email akun Anda terlebih dahulu.' };
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return { ok: true };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/operation-not-allowed') {
        return {
          ok: false,
          error:
            'Login & reset Email/Kata Sandi belum diaktifkan di pengaturan Firebase Console. Gunakan "Masuk dengan Google".',
        };
      }
      if (code === 'auth/invalid-email') {
        return { ok: false, error: 'Format alamat email tidak valid.' };
      }
      if (code === 'auth/user-not-found') {
        return {
          ok: false,
          error:
            'Email ini belum terdaftar dengan kata sandi. Jika Anda sebelumnya masuk via Google, silakan klik "Masuk dengan Google".',
        };
      }
      if (code === 'auth/too-many-requests') {
        return {
          ok: false,
          error: 'Terlalu banyak permintaan reset kata sandi. Coba lagi beberapa menit lagi.',
        };
      }
      return {
        ok: false,
        error: 'Tidak dapat mengirim email reset kata sandi. Pastikan email terdaftar dengan kata sandi.',
      };
    }
  };

  const handleResendVerification = async (): Promise<{ ok: boolean; error?: string }> => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      return { ok: false, error: 'Silakan masuk ke akun Anda terlebih dahulu.' };
    }
    if (fbUser.emailVerified) {
      return { ok: true };
    }
    try {
      await sendEmailVerification(fbUser);
      showToast('Link verifikasi telah dikirim ulang ke email Anda.');
      return { ok: true };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code ?? '')
          : '';
      if (code === 'auth/too-many-requests') {
        return { ok: false, error: 'Terlalu sering mengirim ulang. Tunggu beberapa saat lalu cek Inbox/Spam.' };
      }
      return { ok: false, error: 'Gagal mengirim ulang email verifikasi.' };
    }
  };

  const handleCheckVerification = async (): Promise<{ ok: boolean; verified: boolean; error?: string }> => {
    const fbUser = auth.currentUser;
    if (!fbUser) {
      return { ok: false, verified: false, error: 'Sesi akun belum aktif.' };
    }
    try {
      await fbUser.reload();
      const refreshed = auth.currentUser;
      const isNowVerified = Boolean(refreshed?.emailVerified);
      setEmailVerifiedState(isNowVerified);
      if (isNowVerified && refreshed) {
        await refreshed.getIdToken(true);
        const email = (refreshed.email ?? '').toLowerCase();
        if (isBootstrappedAdminEmail(email)) {
          await updateDoc(doc(db, 'users', refreshed.uid), {
            role: 'admin',
            tierLabel: 'Administrator',
            active: true,
            updatedAt: serverTimestamp(),
          });
        }
        showToast('Email Anda sudah terverifikasi!');
      }
      return { ok: true, verified: isNowVerified };
    } catch {
      return { ok: false, verified: false, error: 'Gagal memeriksa status verifikasi email.' };
    }
  };

  const handleApplyResellerFromCurrent = async (
    storeName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !currentUser) {
      return { ok: false, error: 'Silakan masuk ke akun Anda terlebih dahulu.' };
    }
    if (currentUser.role !== 'pelanggan') {
      return { ok: false, error: 'Akun ini sudah terdaftar sebagai Reseller atau Admin.' };
    }

    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        role: 'reseller',
        resellerStatus: 'pending',
        resellerLevel: 'Silver',
        tierLabel: 'Menunggu Konfirmasi Admin',
        active: false,
        updatedAt: serverTimestamp(),
      });
      const logId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', logId), {
        id: logId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: storeName || currentUser.name,
        action: 'RESELLER_REGISTER_PENDING',
        target: firebaseUser.uid,
        detail: `Pengajuan kemitraan reseller (${currentUser.email}) menunggu konfirmasi admin.`,
      });
      showToast('Pendaftaran Mitra Reseller diajukan dan menunggu konfirmasi Admin.');
      return { ok: true };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setActiveScreen('katalog');
    showToast('Anda telah keluar dari akun.');
  };

  const handleNavigate = (
    screen: ActiveScreen,
    loginOptions?: { mode?: 'login' | 'register'; accountType?: 'pelanggan' | 'reseller' }
  ) => {
    if (screen === 'login') {
      setLoginDefaultMode(loginOptions?.mode ?? 'login');
      setLoginDefaultAccountType(loginOptions?.accountType ?? 'pelanggan');
    }
    if (screen === 'reseller') {
      if (
        !currentUser ||
        currentUser.role !== 'reseller' ||
        currentUser.resellerStatus !== 'approved' ||
        !currentUser.active
      ) {
        setLoginDefaultMode('login');
        setLoginDefaultAccountType('reseller');
        setActiveScreen('login');
        return;
      }
    }
    if (screen === 'admin' && currentUser?.role !== 'admin') {
      setLoginDefaultMode('login');
      setLoginDefaultAccountType('pelanggan');
      setActiveScreen('login');
      return;
    }
    setActiveScreen(screen);
  };

  const sendNotificationSafe = async (payload: {
    event: 'order_created' | 'order_paid' | 'order_completed' | 'reseller_approved';
    recipientEmail?: string;
    recipientWhatsapp?: string;
    recipientName: string;
    orderId?: string;
    packageName?: string;
    robloxUsername?: string;
    totalPaidLabel?: string;
  }) => {
    if (!firebaseUser) return;
    try {
      const idToken = await firebaseUser.getIdToken();
      await fetch('/api/notifications/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
    } catch {
      // ignore non-blocking notification dispatch errors
    }
  };

  const handleCreateOrder = async (payload: {
    packageId: string;
    customRobuxAmount?: number;
    robloxCheck: RobloxUsernameCheck;
    deliveryMethod: DeliveryMethodType;
    gamepassCheck?: GamepassCheckResult;
    voucherCode?: string;
    paymentChannel: PaymentChannel;
    buyerContact?: string;
  }): Promise<{ ok: boolean; error?: string; order?: RobuxOrder }> => {
    if (!firebaseUser || !currentUser) {
      return { ok: false, error: 'Silakan masuk ke akun terlebih dahulu untuk melanjutkan pesanan.' };
    }

    if (dbPackages.length === 0) {
      return {
        ok: false,
        error: 'Katalog toko sedang dipersiapkan. Silakan coba beberapa saat lagi.',
      };
    }

    let activePkg: {
      id: string;
      name: string;
      robuxAmount: number;
      basePrice: number;
      silverPrice: number;
      goldPrice: number;
    };

    if (payload.packageId === 'rbx-custom') {
      const customPricing = calculateCustomRobuxPricing(payload.customRobuxAmount ?? 100);
      activePkg = {
        id: 'rbx-custom',
        name: `${new Intl.NumberFormat('id-ID').format(customPricing.robuxAmount)} Robux (Custom)`,
        robuxAmount: customPricing.robuxAmount,
        basePrice: customPricing.basePrice,
        silverPrice: customPricing.silverPrice,
        goldPrice: customPricing.goldPrice,
      };
    } else {
      const foundPkg = packages.find((p) => p.id === payload.packageId);
      if (!foundPkg) {
        return { ok: false, error: 'Paket nominal Robux tidak ditemukan.' };
      }
      activePkg = foundPkg;
    }

    if (payload.deliveryMethod === 'payout_komunitas') {
      const eligibility = validatePayoutCommunityEligibility(payload.robloxCheck);
      if (!eligibility.ok) {
        return {
          ok: false,
          error:
            eligibility.error ??
            'Akun Roblox belum memenuhi syarat keanggotaan grup untuk metode Payout Komunitas.',
        };
      }
    }

    if (payload.deliveryMethod === 'gamepass' && !payload.gamepassCheck?.verified) {
      return {
        ok: false,
        error: 'Mohon verifikasi Gamepass Anda terlebih dahulu sebelum membuat pesanan.',
      };
    }

    const isReseller = currentUser.role === 'reseller' && currentUser.resellerStatus === 'approved';
    const level = currentUser.resellerLevel ?? 'Silver';
    const tierBasePrice = isReseller
      ? level === 'Gold'
        ? activePkg.goldPrice
        : activePkg.silverPrice
      : activePkg.basePrice;

    const subtotalPrice = calculateDeliveryMethodPrice(tierBasePrice, payload.deliveryMethod);
    const publicDeliveryPrice = calculateDeliveryMethodPrice(activePkg.basePrice, payload.deliveryMethod);

    let discountAmount = 0;
    let usedVoucher: VoucherCode | undefined;
    if (payload.voucherCode) {
      usedVoucher = vouchers.find(
        (v) =>
          v.code.toUpperCase() === payload.voucherCode?.toUpperCase() &&
          v.active &&
          v.quotaRemaining > 0
      );
      if (usedVoucher && subtotalPrice >= usedVoucher.minOrderRp) {
        discountAmount =
          usedVoucher.discountType === 'nominal'
            ? Math.min(subtotalPrice, usedVoucher.discountValue)
            : Math.round((subtotalPrice * usedVoucher.discountValue) / 100);
      }
    }

    const totalPaid = Math.max(0, subtotalPrice - discountAmount);
    const resellerCommission = isReseller ? Math.max(0, publicDeliveryPrice - subtotalPrice) : 0;

    if (payload.paymentChannel === 'Saldo Dompet') {
      if (!isReseller) {
        return { ok: false, error: 'Metode Saldo Dompet hanya tersedia untuk Reseller aktif.' };
      }
      if (currentUser.balance < totalPaid) {
        return {
          ok: false,
          error: `Saldo dompet tidak mencukupi. Dibutuhkan ${formatRupiah(totalPaid)}, tersedia ${formatRupiah(currentUser.balance)}.`,
        };
      }
    }

    const orderNum = String(Date.now()).slice(-6);
    const orderId = `RP-RBX-${orderNum}`;
    const isWallet = payload.paymentChannel === 'Saldo Dompet';
    const autoGroupEligible =
      payload.deliveryMethod === 'payout_komunitas' && payload.robloxCheck.groupEligible;

    const initialStatus: RobuxOrder['status'] = !isWallet
      ? 'pending'
      : autoGroupEligible
        ? 'success'
        : 'processing';

    const deliveryNote = !isWallet
      ? payload.deliveryMethod === 'payout_komunitas'
        ? autoGroupEligible
          ? `Menunggu pembayaran ${payload.paymentChannel} melalui gateway Midtrans (siap Payout Komunitas otomatis).`
          : `Menunggu pembayaran ${payload.paymentChannel} melalui gateway Midtrans (verifikasi masa join grup 14 hari oleh admin).`
        : `Menunggu pembayaran ${payload.paymentChannel} melalui gateway Midtrans.`
      : autoGroupEligible
        ? `Payout Komunitas otomatis berhasil dikirim ke @${payload.robloxCheck.username}.`
        : payload.deliveryMethod === 'payout_komunitas'
          ? `Keanggotaan grup @${payload.robloxCheck.username} terverifikasi, masuk antrean cek 14 hari & payout admin.`
          : payload.deliveryMethod === 'gamepass'
            ? `Gamepass #${payload.gamepassCheck?.gamepassId ?? ''} masuk antrean pembelian.`
            : `Pesanan masuk antrean semi-otomatis untuk konfirmasi admin.`;

    const fallbackPayCode =
      payload.paymentChannel === 'QRIS'
        ? `QRIS-MIDTRANS-${orderNum}`
        : payload.paymentChannel === 'Saldo Dompet'
          ? 'Potong Saldo Dompet'
          : payload.paymentChannel === 'BRI Virtual Account'
            ? `8881029384${orderNum}`
            : payload.paymentChannel === 'Mandiri Virtual Account'
              ? `70012 / 89022${orderNum}`
              : `8801029384${orderNum}`;

    let midtransReference = isWallet ? `WALLET-${orderNum}` : `DEV-MID${orderNum}`;
    let payCode = fallbackPayCode;
    let midtransQrUrl: string | undefined;
    let midtransCheckoutUrl: string | undefined;

    const cleanBuyerContact = payload.buyerContact?.trim().slice(0, 64) || undefined;

    if (!isWallet) {
      try {
        const idToken = await firebaseUser.getIdToken();
        const midtransRes = await fetch('/api/midtrans/create', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            orderId,
            channel: payload.paymentChannel,
            amount: totalPaid,
            customerName: currentUser.name,
            customerEmail: currentUser.email,
            customerPhone: cleanBuyerContact,
            itemName: `${activePkg.name} (@${payload.robloxCheck.username})`,
          }),
        });
        const midtransData = (await midtransRes.json()) as {
          ok?: boolean;
          mode?: 'live' | 'preview';
          reference?: string;
          payCode?: string;
          qrUrl?: string;
          checkoutUrl?: string;
          error?: string;
        };
        if (midtransRes.ok && midtransData.ok && midtransData.reference) {
          midtransReference = midtransData.reference.slice(0, 64);
          payCode = (midtransData.payCode || fallbackPayCode).slice(0, 64);
          midtransQrUrl = midtransData.qrUrl?.slice(0, 500);
          midtransCheckoutUrl = midtransData.checkoutUrl?.slice(0, 500);
        } else if (midtransData.mode === 'live' && midtransData.error) {
          return { ok: false, error: midtransData.error };
        }
      } catch {
        // fallback gracefully to preview payCode
      }
    }

    // Strict 5-key projection to satisfy firestore.rules isValidGamepassCheck
    const firestoreGamepassCheck = payload.gamepassCheck
      ? {
          gamepassUrl: payload.gamepassCheck.gamepassUrl.slice(0, 300),
          gamepassId: payload.gamepassCheck.gamepassId.slice(0, 32),
          requiredGrossRobux: payload.gamepassCheck.requiredGrossRobux,
          detectedPriceRobux: payload.gamepassCheck.detectedPriceRobux,
          verified: payload.gamepassCheck.verified,
        }
      : undefined;

    const createdAtLabel = formatNow();
    const expiresAt = formatExpiry();
    const sourceGroupId =
      initialStatus === 'success'
        ? robuxSources[0]?.groupId ?? PRIMARY_ROBLOX_GROUP_ID
        : undefined;

    const firestoreOrderPayload = stripUndefined({
      id: orderId,
      createdAt: serverTimestamp(),
      createdAtLabel,
      expiresAt,
      userId: firebaseUser.uid,
      userName: currentUser.name,
      userRole: currentUser.role,
      robloxUsername: payload.robloxCheck.username,
      robloxUserId: payload.robloxCheck.robloxUserId,
      robloxDisplayName: payload.robloxCheck.displayName,
      packageId: activePkg.id,
      packageName: activePkg.name,
      robuxAmount: activePkg.robuxAmount,
      deliveryMethod: payload.deliveryMethod,
      gamepassCheck: firestoreGamepassCheck,
      paymentChannel: payload.paymentChannel,
      midtransReference,
      midtransPayCode: payCode,
      midtransQrUrl,
      midtransCheckoutUrl,
      buyerContact: cleanBuyerContact,
      voucherCode: usedVoucher?.code,
      discountAmount,
      subtotalPrice,
      totalPaid,
      resellerCommission,
      status: initialStatus,
      deliveryQueueAttempts: isWallet ? 1 : 0,
      maxAttempts: 3,
      sourceGroupId,
      deliveryNote,
    });

    try {
      await setDoc(doc(db, 'orders', orderId), firestoreOrderPayload);

      if (isWallet) {
        const afterOrderBalance = currentUser.balance - totalPaid;
        const afterCommissionBalance =
          initialStatus === 'success' ? afterOrderBalance + resellerCommission : afterOrderBalance;

        await updateDoc(doc(db, 'users', firebaseUser.uid), {
          balance: afterCommissionBalance,
          updatedAt: serverTimestamp(),
        });

        const orderMutId = `MUT-${Date.now()}-1`;
        await setDoc(doc(db, 'mutations', orderMutId), {
          id: orderMutId,
          createdAt: serverTimestamp(),
          createdAtLabel: createdAtLabel,
          userId: firebaseUser.uid,
          type: 'Order Saldo',
          description: `Order ${orderId} · ${activePkg.name} ke @${payload.robloxCheck.username}`,
          amount: -totalPaid,
          balanceAfter: afterOrderBalance,
          channel: 'Saldo Dompet',
        });

        if (initialStatus === 'success' && resellerCommission > 0) {
          const commMutId = `MUT-${Date.now()}-2`;
          await setDoc(doc(db, 'mutations', commMutId), {
            id: commMutId,
            createdAt: serverTimestamp(),
            createdAtLabel: createdAtLabel,
            userId: firebaseUser.uid,
            type: 'Komisi',
            description: `Komisi level ${level} · ${orderId} (${activePkg.name})`,
            amount: resellerCommission,
            balanceAfter: afterCommissionBalance,
            channel: 'Sistem Komisi',
          });
        }
      }

      if (usedVoucher && dbVouchers.some((v) => v.id === usedVoucher?.id)) {
        await updateDoc(doc(db, 'vouchers', usedVoucher.id), {
          quotaRemaining: Math.max(0, usedVoucher.quotaRemaining - 1),
          updatedAt: serverTimestamp(),
        });
      }

      if (initialStatus === 'success' && currentUser.role === 'admin' && robuxSources[0]) {
        await updateDoc(doc(db, 'robuxSources', robuxSources[0].id), {
          balanceRobux: Math.max(0, robuxSources[0].balanceRobux - activePkg.robuxAmount),
          updatedAt: serverTimestamp(),
        });
      }

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: createdAtLabel,
        actorId: firebaseUser.uid,
        actor: currentUser.name,
        action: isWallet ? 'RESELLER_WALLET_ORDER' : 'MIDTRANS_INVOICE_CREATED',
        target: orderId,
        detail: `${activePkg.name} ke @${payload.robloxCheck.username} via ${payload.deliveryMethod}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }

    void sendNotificationSafe({
      event: initialStatus === 'success' ? 'order_completed' : 'order_created',
      recipientEmail: currentUser.email,
      recipientWhatsapp: cleanBuyerContact,
      recipientName: currentUser.name,
      orderId,
      packageName: activePkg.name,
      robloxUsername: payload.robloxCheck.username,
      totalPaidLabel: formatRupiah(totalPaid),
    });

    const uiOrder: RobuxOrder = {
      id: orderId,
      createdAt: createdAtLabel,
      expiresAt,
      userId: firebaseUser.uid,
      userName: currentUser.name,
      userRole: currentUser.role,
      robloxUsername: payload.robloxCheck.username,
      robloxUserId: payload.robloxCheck.robloxUserId,
      robloxDisplayName: payload.robloxCheck.displayName,
      packageId: activePkg.id,
      packageName: activePkg.name,
      robuxAmount: activePkg.robuxAmount,
      deliveryMethod: payload.deliveryMethod,
      gamepassCheck: payload.gamepassCheck,
      paymentChannel: payload.paymentChannel,
      midtransReference,
      midtransPayCode: payCode,
      midtransQrUrl,
      midtransCheckoutUrl,
      buyerContact: cleanBuyerContact,
      voucherCode: usedVoucher?.code,
      discountAmount,
      subtotalPrice,
      totalPaid,
      resellerCommission,
      status: initialStatus,
      deliveryQueueAttempts: isWallet ? 1 : 0,
      maxAttempts: 3,
      sourceGroupId,
      deliveryNote,
    };

    showToast(`Pesanan ${orderId} berhasil dibuat.`);
    return { ok: true, order: uiOrder };
  };

  const handleSimulateMidtransWebhook = async (
    orderId: string,
    options?: { silent?: boolean; forceAdminOverride?: boolean }
  ) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'pending' || !firebaseUser) return;

    const isLiveMidtransOrder = !order.midtransReference.startsWith('DEV-');
    if (isLiveMidtransOrder && !options?.forceAdminOverride) {
      try {
        const idToken = await firebaseUser.getIdToken();
        const statusRes = await fetch('/api/midtrans/status', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ orderId }),
        });
        const statusData = (await statusRes.json()) as {
          ok?: boolean;
          mode?: 'live' | 'preview';
          paid?: boolean;
          failed?: boolean;
          transactionStatus?: string;
          error?: string;
        };

        if (!statusRes.ok || !statusData.ok) {
          if (!options?.silent) {
            showToast(statusData.error ?? 'Gagal memeriksa status pembayaran Midtrans.');
          }
          return;
        }

        if (statusData.mode === 'live' && !statusData.paid) {
          if (!options?.silent) {
            showToast(
              statusData.failed
                ? `Transaksi Midtrans berstatus ${statusData.transactionStatus ?? 'dibatalkan'}.`
                : 'Pembayaran belum diterima oleh Midtrans. Selesaikan pembayaran terlebih dahulu.'
            );
          }
          return;
        }
      } catch {
        if (!options?.silent) {
          showToast('Tidak dapat menghubungi server untuk mengecek status Midtrans.');
        }
        return;
      }
    }

    const autoSuccess =
      order.deliveryMethod === 'payout_komunitas' &&
      order.deliveryNote.includes('siap Payout Komunitas otomatis');

    try {
      await updateDoc(
        doc(db, 'orders', orderId),
        stripUndefined({
          status: autoSuccess ? 'success' : 'processing',
          deliveryQueueAttempts: 1,
          sourceGroupId: autoSuccess
            ? robuxSources[0]?.groupId ?? PRIMARY_ROBLOX_GROUP_ID
            : order.sourceGroupId,
          deliveryNote: autoSuccess
            ? `Pembayaran Midtrans terkonfirmasi -> Payout Komunitas ${formatRobux(order.robuxAmount)} terkirim otomatis.`
            : `Pembayaran Midtrans terkonfirmasi -> Pesanan masuk antrean pengiriman.`,
          updatedAt: serverTimestamp(),
        })
      );

      if (autoSuccess && currentUser?.role === 'admin' && robuxSources[0]) {
        await updateDoc(doc(db, 'robuxSources', robuxSources[0].id), {
          balanceRobux: Math.max(0, robuxSources[0].balanceRobux - order.robuxAmount),
          updatedAt: serverTimestamp(),
        });
      }

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: 'Pembayaran Midtrans',
        action: autoSuccess ? 'WEBHOOK_PAID_AND_SENT' : 'WEBHOOK_PAID_QUEUED',
        target: orderId,
        detail: `Pembayaran ${order.midtransReference} terkonfirmasi.`,
      });

      const buyer = users.find((u) => u.id === order.userId);
      void sendNotificationSafe({
        event: autoSuccess ? 'order_completed' : 'order_paid',
        recipientEmail: buyer?.email ?? currentUser?.email,
        recipientWhatsapp: order.buyerContact,
        recipientName: order.userName,
        orderId: order.id,
        packageName: order.packageName,
        robloxUsername: order.robloxUsername,
        totalPaidLabel: formatRupiah(order.totalPaid),
      });

      showToast(`Pembayaran pesanan ${orderId} terkonfirmasi.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleCompleteDelivery = async (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order || !firebaseUser) return;

    try {
      if (order.userRole === 'reseller' && order.resellerCommission > 0 && order.status !== 'success') {
        const reseller = users.find((u) => u.id === order.userId);
        if (reseller) {
          const nextBal = reseller.balance + order.resellerCommission;
          await updateDoc(doc(db, 'users', reseller.id), {
            balance: nextBal,
            updatedAt: serverTimestamp(),
          });
          const mutId = `MUT-${Date.now()}`;
          await setDoc(doc(db, 'mutations', mutId), {
            id: mutId,
            createdAt: serverTimestamp(),
            createdAtLabel: formatNow(),
            userId: reseller.id,
            type: 'Komisi',
            description: `Komisi selesai · ${order.id} (${order.packageName})`,
            amount: order.resellerCommission,
            balanceAfter: nextBal,
            channel: 'Sistem Komisi',
          });
        }
      }

      if (robuxSources[0]) {
        await updateDoc(doc(db, 'robuxSources', robuxSources[0].id), {
          balanceRobux: Math.max(0, robuxSources[0].balanceRobux - order.robuxAmount),
          updatedAt: serverTimestamp(),
        });
      }

      await updateDoc(doc(db, 'orders', orderId), {
        status: 'success',
        deliveryNote: `Pengiriman ${formatRobux(order.robuxAmount)} ke @${order.robloxUsername} diselesaikan oleh admin.`,
        updatedAt: serverTimestamp(),
      });

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'ADMIN_DELIVERY_SUCCESS',
        target: orderId,
        detail: `Pengiriman ${order.packageName} ke @${order.robloxUsername} selesai.`,
      });
      const buyer = users.find((u) => u.id === order.userId);
      void sendNotificationSafe({
        event: 'order_completed',
        recipientEmail: buyer?.email,
        recipientWhatsapp: order.buyerContact,
        recipientName: order.userName,
        orderId: order.id,
        packageName: order.packageName,
        robloxUsername: order.robloxUsername,
        totalPaidLabel: formatRupiah(order.totalPaid),
      });

      showToast(`Pesanan ${orderId} selesai dikirim.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleRefundOrder = async (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status === 'refunded' || !firebaseUser) return;

    try {
      if (order.paymentChannel === 'Saldo Dompet') {
        const buyer = users.find((u) => u.id === order.userId);
        if (buyer) {
          const nextBal = buyer.balance + order.totalPaid;
          await updateDoc(doc(db, 'users', buyer.id), {
            balance: nextBal,
            updatedAt: serverTimestamp(),
          });
          const mutId = `MUT-${Date.now()}`;
          await setDoc(doc(db, 'mutations', mutId), {
            id: mutId,
            createdAt: serverTimestamp(),
            createdAtLabel: formatNow(),
            userId: buyer.id,
            type: 'Refund',
            description: `Refund otomatis/admin untuk order ${order.id}`,
            amount: order.totalPaid,
            balanceAfter: nextBal,
            channel: 'Refund Sistem',
          });
        }
      }

      await updateDoc(doc(db, 'orders', orderId), {
        status: 'refunded',
        deliveryNote: `Dana ${formatRupiah(order.totalPaid)} dikembalikan (${order.paymentChannel}).`,
        updatedAt: serverTimestamp(),
      });

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'ORDER_REFUNDED',
        target: orderId,
        detail: `Dana ${formatRupiah(order.totalPaid)} direfund.`,
      });
      showToast(`Pesanan ${orderId} telah direfund.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleRetryDelivery = async (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order || !firebaseUser) return;

    const nextAttempts = order.deliveryQueueAttempts + 1;
    if (nextAttempts >= order.maxAttempts) {
      await handleRefundOrder(orderId);
      return;
    }

    try {
      await updateDoc(doc(db, 'orders', orderId), {
        deliveryQueueAttempts: nextAttempts,
        status: 'processing',
        deliveryNote: `Percobaan ulang pengiriman (${nextAttempts}/${order.maxAttempts}) sedang diproses.`,
        updatedAt: serverTimestamp(),
      });

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'QUEUE_RETRY_TRIGGERED',
        target: orderId,
        detail: `Percobaan ulang ke-${nextAttempts} dari maksimal ${order.maxAttempts}.`,
      });
      showToast(`Antrean ${orderId} dicoba ulang (${nextAttempts}/${order.maxAttempts}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleSubmitComplaint = async (orderId: string, reason: string) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        complaint: {
          reason,
          submittedAt: formatNow(),
          status: 'Menunggu Admin',
        },
        updatedAt: serverTimestamp(),
      });

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Pelanggan',
        action: 'COMPLAINT_SUBMITTED',
        target: orderId,
        detail: reason,
      });
      showToast(`Komplain untuk pesanan ${orderId} telah dikirim ke admin.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleResolveComplaint = async (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order || !order.complaint || !firebaseUser) return;

    try {
      await updateDoc(doc(db, 'orders', orderId), {
        complaint: {
          ...order.complaint,
          status: 'Ditangani',
        },
        updatedAt: serverTimestamp(),
      });

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'COMPLAINT_RESOLVED',
        target: orderId,
        detail: 'Komplain pelanggan ditandai sudah ditangani.',
      });
      showToast(`Komplain ${orderId} ditandai selesai ditangani.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
    }
  };

  const handleDepositSaldo = async (amount: number, channel: string) => {
    if (!firebaseUser || !currentUser) return;
    const nextBalance = currentUser.balance + amount;
    const mutId = `MUT-${Date.now()}`;
    const nowLabel = formatNow();

    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        balance: nextBalance,
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'mutations', mutId), {
        id: mutId,
        createdAt: serverTimestamp(),
        createdAtLabel: nowLabel,
        userId: firebaseUser.uid,
        type: 'Deposit',
        description: `Deposit Saldo Reseller via ${channel}`,
        amount,
        balanceAfter: nextBalance,
        channel,
      });

      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: nowLabel,
        actorId: firebaseUser.uid,
        actor: currentUser.name,
        action: 'RESELLER_DEPOSIT',
        target: firebaseUser.uid,
        detail: `Deposit saldo ${formatRupiah(amount)} via ${channel}.`,
      });
      showToast(`Deposit saldo ${formatRupiah(amount)} berhasil ditambahkan.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
    }
  };

  const handleUpdatePackagePrices = async (
    packageId: string,
    basePrice: number,
    silverPrice: number,
    goldPrice: number
  ) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'packages', packageId), {
        basePrice,
        silverPrice,
        goldPrice,
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'PRICE_UPDATED',
        target: packageId,
        detail: `Harga diperbarui: Publik ${formatRupiah(basePrice)}, Silver ${formatRupiah(silverPrice)}, Gold ${formatRupiah(goldPrice)}.`,
      });
      showToast('Harga paket Robux berhasil diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `packages/${packageId}`);
    }
  };

  const handleTogglePackageAvailability = async (packageId: string) => {
    const pkg = packages.find((p) => p.id === packageId);
    if (!pkg) return;
    try {
      await updateDoc(doc(db, 'packages', packageId), {
        available: !pkg.available,
        updatedAt: serverTimestamp(),
      });
      showToast('Status ketersediaan paket Robux diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `packages/${packageId}`);
    }
  };

  const handleAddPackage = async (payload: {
    name: string;
    robuxAmount: number;
    category: RobuxTierCategory;
    basePrice: number;
    silverPrice: number;
    goldPrice: number;
  }) => {
    if (!firebaseUser) return;
    const pkgId = `rbx-${payload.robuxAmount}-${Date.now()}`;
    try {
      await setDoc(doc(db, 'packages', pkgId), {
        id: pkgId,
        name: payload.name,
        robuxAmount: payload.robuxAmount,
        category: payload.category,
        basePrice: payload.basePrice,
        silverPrice: payload.silverPrice,
        goldPrice: payload.goldPrice,
        imageUrl: ROBUX_ICON_URL,
        description: `Paket top-up ${payload.name} resmi Roblox untuk semua metode pengiriman.`,
        available: true,
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'PACKAGE_ADDED',
        target: pkgId,
        detail: `Menambahkan paket baru ${payload.name}.`,
      });
      showToast(`Paket ${payload.name} ditambahkan ke katalog.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `packages/${pkgId}`);
    }
  };

  const handleSyncMarketPrices = async () => {
    if (!firebaseUser) return;
    try {
      const batch = writeBatch(db);
      for (const pkg of INITIAL_ROBUX_PACKAGES) {
        batch.set(
          doc(db, 'packages', pkg.id),
          {
            ...pkg,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
      await batch.commit();
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'SYNC_MARKET_PRICES',
        target: 'packages',
        detail: `Sinkronisasi harga katalog ke tarif market real (${INITIAL_ROBUX_PACKAGES.length} paket).`,
      });
      showToast('Seluruh harga katalog disinkronkan dengan tarif market real.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'packages');
    }
  };

  const handleChangeResellerLevel = async (userId: string, level: ResellerLevel) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'users', userId), {
        resellerLevel: level,
        tierLabel: `Reseller ${level}`,
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'RESELLER_LEVEL_CHANGED',
        target: userId,
        detail: `Level kemitraan diubah menjadi ${level}.`,
      });
      showToast(`Level reseller diubah menjadi ${level}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handleApproveReseller = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target || !firebaseUser) return;
    const nextLevel = target.resellerLevel ?? 'Silver';
    try {
      await updateDoc(doc(db, 'users', userId), {
        active: true,
        resellerStatus: 'approved',
        resellerLevel: nextLevel,
        tierLabel: `Reseller ${nextLevel}`,
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'RESELLER_APPROVED',
        target: userId,
        detail: 'Pendaftaran Mitra Reseller disetujui dan diaktifkan.',
      });
      void sendNotificationSafe({
        event: 'reseller_approved',
        recipientEmail: target.email,
        recipientName: target.name,
      });

      showToast('Pendaftaran Mitra Reseller disetujui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handleRejectReseller = async (userId: string) => {
    if (!firebaseUser) return;
    try {
      await updateDoc(doc(db, 'users', userId), {
        active: false,
        resellerStatus: 'rejected',
        tierLabel: 'Pendaftaran Ditolak',
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'RESELLER_REJECTED',
        target: userId,
        detail: 'Pengajuan Mitra Reseller ditolak oleh admin.',
      });
      showToast('Pengajuan Mitra Reseller ditolak.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const handleTopUpRobuxSource = async (sourceId: string, addRobux: number) => {
    const src = robuxSources.find((s) => s.id === sourceId);
    if (!src || !firebaseUser) return;
    try {
      await updateDoc(doc(db, 'robuxSources', sourceId), {
        balanceRobux: src.balanceRobux + addRobux,
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'COMMUNITY_POOL_RESTOCK',
        target: sourceId,
        detail: `Menambah stok Robux komunitas sebanyak ${formatRobux(addRobux)}.`,
      });
      showToast(`Stok Robux komunitas ditambah ${formatRobux(addRobux)}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `robuxSources/${sourceId}`);
    }
  };

  const handleToggleVoucher = async (voucherId: string) => {
    const vch = vouchers.find((v) => v.id === voucherId);
    if (!vch) return;
    try {
      await updateDoc(doc(db, 'vouchers', voucherId), {
        active: !vch.active,
        updatedAt: serverTimestamp(),
      });
      showToast('Status voucher promo diperbarui.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `vouchers/${voucherId}`);
    }
  };

  const handleAddVoucher = async (payload: {
    code: string;
    discountType: 'nominal' | 'percent';
    discountValue: number;
    minOrderRp: number;
    quotaRemaining: number;
  }) => {
    if (!firebaseUser) return;
    const sanitizedCode = payload.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (sanitizedCode.length < 3 || sanitizedCode.length > 32) {
      showToast('Kode voucher harus 3–32 karakter (huruf A-Z, angka, - atau _).');
      return;
    }

    const vchId = `VCH-${Date.now()}`;
    try {
      await setDoc(doc(db, 'vouchers', vchId), {
        id: vchId,
        code: sanitizedCode,
        discountType: payload.discountType,
        discountValue: Math.max(0, payload.discountValue),
        minOrderRp: Math.max(0, payload.minOrderRp),
        quotaRemaining: Math.max(0, payload.quotaRemaining),
        active: true,
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'VOUCHER_CREATED',
        target: sanitizedCode,
        detail: `Voucher baru ${sanitizedCode} (kuota ${payload.quotaRemaining}).`,
      });
      showToast(`Voucher ${sanitizedCode} berhasil dibuat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `vouchers/${vchId}`);
    }
  };

  const handleUpdateVoucher = async (
    voucherId: string,
    payload: {
      code: string;
      discountType: 'nominal' | 'percent';
      discountValue: number;
      minOrderRp: number;
      quotaRemaining: number;
      active: boolean;
    }
  ) => {
    if (!firebaseUser) return;
    const sanitizedCode = payload.code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (sanitizedCode.length < 3 || sanitizedCode.length > 32) {
      showToast('Kode voucher harus 3–32 karakter (huruf A-Z, angka, - atau _).');
      return;
    }

    try {
      await updateDoc(doc(db, 'vouchers', voucherId), {
        code: sanitizedCode,
        discountType: payload.discountType,
        discountValue: Math.max(0, payload.discountValue),
        minOrderRp: Math.max(0, payload.minOrderRp),
        quotaRemaining: Math.max(0, payload.quotaRemaining),
        active: payload.active,
        updatedAt: serverTimestamp(),
      });
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'VOUCHER_UPDATED',
        target: sanitizedCode,
        detail: `Memperbarui voucher ${sanitizedCode} (kuota ${payload.quotaRemaining}, status ${
          payload.active ? 'Aktif' : 'Nonaktif'
        }).`,
      });
      showToast(`Voucher ${sanitizedCode} berhasil diperbarui.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `vouchers/${voucherId}`);
    }
  };

  const handleDeleteVoucher = async (voucherId: string) => {
    if (!firebaseUser) return;
    const target = vouchers.find((v) => v.id === voucherId);
    try {
      await deleteDoc(doc(db, 'vouchers', voucherId));
      const auditId = `AUD-${Date.now()}`;
      await setDoc(doc(db, 'auditLogs', auditId), {
        id: auditId,
        timestamp: serverTimestamp(),
        timestampLabel: formatNow(),
        actorId: firebaseUser.uid,
        actor: currentUser?.name ?? 'Admin',
        action: 'VOUCHER_DELETED',
        target: target?.code ?? voucherId,
        detail: `Menghapus voucher ${target?.code ?? voucherId}.`,
      });
      showToast(`Voucher ${target?.code ?? ''} dihapus.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `vouchers/${voucherId}`);
    }
  };

  return (
    <>
      {activeScreen === 'login' && (
        <LoginScreen
          authReady={authReady}
          currentUser={currentUser}
          emailVerified={emailVerifiedState}
          initialMode={loginDefaultMode}
          initialAccountType={loginDefaultAccountType}
          isDark={isDark}
          onToggleDarkMode={handleToggleDarkMode}
          onGoogleLogin={handleGoogleLogin}
          onEmailLogin={handleEmailLogin}
          onEmailRegister={handleEmailRegister}
          onPasswordReset={handlePasswordReset}
          onResendVerification={handleResendVerification}
          onCheckVerification={handleCheckVerification}
          onApplyResellerFromCurrent={handleApplyResellerFromCurrent}
          onLogout={handleLogout}
          onBackToCatalog={() => handleNavigate('katalog')}
        />
      )}

      {activeScreen === 'katalog' && (
        <KatalogProdukScreen
          currentUser={currentUser}
          emailVerified={emailVerifiedState}
          packages={packages}
          orders={orders}
          vouchers={vouchers}
          isDark={isDark}
          onToggleDarkMode={handleToggleDarkMode}
          onCreateOrder={handleCreateOrder}
          onQuickGoogleSignIn={() => handleGoogleLogin({ stayOnCatalog: true })}
          onQuickEmailLogin={(creds) => handleEmailLogin({ ...creds, stayOnCatalog: true })}
          onQuickEmailRegister={(payload) => handleEmailRegister({ ...payload, stayOnCatalog: true })}
          onQuickPasswordReset={handlePasswordReset}
          onResendVerification={handleResendVerification}
          onCheckVerification={handleCheckVerification}
          onSimulateMidtransWebhook={(id, opts) => handleSimulateMidtransWebhook(id, opts)}
          onSubmitComplaint={(id, reason) => void handleSubmitComplaint(id, reason)}
          onNavigate={handleNavigate}
          onLogout={() => void handleLogout()}
        />
      )}

      {activeScreen === 'reseller' && currentUser && (
        <DashboardResellerScreen
          currentUser={currentUser}
          packages={packages}
          orders={orders}
          mutations={mutations}
          isDark={isDark}
          onToggleDarkMode={handleToggleDarkMode}
          onCreateOrder={handleCreateOrder}
          onDepositSaldo={(amount, channel) => void handleDepositSaldo(amount, channel)}
          onNavigate={handleNavigate}
          onLogout={() => void handleLogout()}
        />
      )}

      {activeScreen === 'admin' && currentUser?.role === 'admin' && (
        <DashboardAdminScreen
          currentUser={currentUser}
          users={users}
          packages={packages}
          orders={orders}
          robuxSources={robuxSources}
          vouchers={vouchers}
          auditLogs={auditLogs}
          isDark={isDark}
          onToggleDarkMode={handleToggleDarkMode}
          onSimulateWebhook={(id) => void handleSimulateMidtransWebhook(id, { forceAdminOverride: true })}
          onCompleteDelivery={(id) => void handleCompleteDelivery(id)}
          onRetryDelivery={(id) => void handleRetryDelivery(id)}
          onRefundOrder={(id) => void handleRefundOrder(id)}
          onResolveComplaint={(id) => void handleResolveComplaint(id)}
          onUpdatePackagePrices={(id, b, s, g) => void handleUpdatePackagePrices(id, b, s, g)}
          onTogglePackageAvailability={(id) => void handleTogglePackageAvailability(id)}
          onAddPackage={(p) => void handleAddPackage(p)}
          onSyncMarketPrices={() => void handleSyncMarketPrices()}
          onChangeResellerLevel={(uid, lvl) => void handleChangeResellerLevel(uid, lvl)}
          onApproveReseller={(uid) => void handleApproveReseller(uid)}
          onRejectReseller={(uid) => void handleRejectReseller(uid)}
          onTopUpRobuxSource={(sid, amt) => void handleTopUpRobuxSource(sid, amt)}
          onToggleVoucher={(vid) => void handleToggleVoucher(vid)}
          onAddVoucher={(v) => void handleAddVoucher(v)}
          onUpdateVoucher={(vid, v) => void handleUpdateVoucher(vid, v)}
          onDeleteVoucher={(vid) => void handleDeleteVoucher(vid)}
          onNavigate={handleNavigate}
          onLogout={() => void handleLogout()}
        />
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-light-on-surface text-light-surface-container-lowest px-4 py-3 rounded-lg shadow-md flex items-center gap-2 text-body-md"
        >
          <span
            className="material-symbols-outlined text-[18px] text-[#34D399] dark:text-[#047857]"
            aria-hidden="true"
          >
            check_circle
          </span>
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}
