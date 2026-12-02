import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Timestamp,
  collection,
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
  formatRobux,
  formatRupiah,
} from './data/seedData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  formatFirestoreTimestamp,
  googleProvider,
  handleFirestoreError,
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
  TripayChannel,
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
    paymentChannel: (data.paymentChannel as TripayChannel) ?? 'QRIS',
    tripayReference: String(data.tripayReference ?? ''),
    tripayPayCode: String(data.tripayPayCode ?? ''),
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
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [activeScreen, setActiveScreen] = useState<ActiveScreen>('katalog');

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
      dbVouchers.length > 0
        ? dbVouchers
        : INITIAL_VOUCHERS.filter((v) => v.active),
    [dbVouchers]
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
        if (!snap.exists() && !cancelled && !signingInRef.current) {
          const email = (firebaseUser.email ?? '').toLowerCase();
          const isBootstrappedAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
          const resellerIntent = pendingResellerIntentRef.current;
          pendingResellerIntentRef.current = null;

          const profilePayload = stripUndefined({
            id: firebaseUser.uid,
            name: resellerIntent?.storeName || firebaseUser.displayName || email.split('@')[0] || 'Pengguna Ricen',
            email,
            role: isBootstrappedAdmin ? 'admin' : resellerIntent ? 'reseller' : 'pelanggan',
            resellerLevel: !isBootstrappedAdmin && resellerIntent ? 'Silver' : undefined,
            resellerStatus: !isBootstrappedAdmin && resellerIntent ? 'pending' : undefined,
            balance: 0,
            tierLabel: isBootstrappedAdmin
              ? 'Administrator'
              : resellerIntent
                ? 'Menunggu Konfirmasi Admin'
                : 'Pelanggan Terdaftar',
            joinedAt: formatDateOnly(),
            active: isBootstrappedAdmin ? true : !resellerIntent,
            createdAt: serverTimestamp(),
          });

          await setDoc(userDocRef, profilePayload);

          if (!isBootstrappedAdmin && resellerIntent) {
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
          return;
        }

        const batch = writeBatch(db);

        for (const pkg of INITIAL_ROBUX_PACKAGES) {
          batch.set(doc(db, 'packages', pkg.id), stripUndefined({ ...pkg, updatedAt: serverTimestamp() }));
        }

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
        showToast('Database Firestore berhasil diinisialisasi.');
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
      const isBootstrappedAdmin = email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      const userRef = doc(db, 'users', fbUser.uid);
      const existingSnap = await getDoc(userRef);

      let profile: UserAccount;
      if (existingSnap.exists()) {
        profile = mapUserDoc(existingSnap.id, existingSnap.data() as Record<string, unknown>);
        if (options?.asReseller && profile.role === 'pelanggan' && !isBootstrappedAdmin) {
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
        const asReseller = Boolean(options?.asReseller && !isBootstrappedAdmin);
        const newPayload = stripUndefined({
          id: fbUser.uid,
          name: options?.storeName || fbUser.displayName || email.split('@')[0] || 'Pengguna Ricen',
          email,
          role: isBootstrappedAdmin ? 'admin' : asReseller ? 'reseller' : 'pelanggan',
          resellerLevel: asReseller ? 'Silver' : undefined,
          resellerStatus: asReseller ? 'pending' : undefined,
          balance: 0,
          tierLabel: isBootstrappedAdmin
            ? 'Administrator'
            : asReseller
              ? 'Menunggu Konfirmasi Admin'
              : 'Pelanggan Terdaftar',
          joinedAt: formatDateOnly(),
          active: isBootstrappedAdmin ? true : !asReseller,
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
        return { ok: false, error: 'Akun Anda sedang dinonaktifkan oleh administrator.' };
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
        const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        return {
          ok: false,
          error: `Domain "${host}" belum didaftarkan di Firebase Console > Authentication > Settings > Authorized domains.`,
        };
      }
      if (code === 'auth/operation-not-allowed' || message.includes('operation-not-allowed')) {
        return {
          ok: false,
          error: 'Provider Google Sign-In belum aktif di Firebase Console > Authentication > Sign-in method.',
        };
      }
      return {
        ok: false,
        error: `Gagal masuk dengan Google (${code || 'error'}). Periksa Authorized domains di Firebase Console.`,
      };
    } finally {
      signingInRef.current = false;
    }
  };

  const handleApplyResellerFromCurrent = async (
    storeName: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!firebaseUser || !currentUser) {
      return { ok: false, error: 'Silakan masuk dengan Google terlebih dahulu.' };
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

  const handleNavigate = (screen: ActiveScreen) => {
    if (screen === 'reseller') {
      if (
        !currentUser ||
        currentUser.role !== 'reseller' ||
        currentUser.resellerStatus !== 'approved' ||
        !currentUser.active
      ) {
        setActiveScreen('login');
        return;
      }
    }
    if (screen === 'admin' && currentUser?.role !== 'admin') {
      setActiveScreen('login');
      return;
    }
    setActiveScreen(screen);
  };

  const handleCreateOrder = async (payload: {
    packageId: string;
    robloxCheck: RobloxUsernameCheck;
    deliveryMethod: DeliveryMethodType;
    gamepassCheck?: GamepassCheckResult;
    voucherCode?: string;
    paymentChannel: TripayChannel;
  }): Promise<{ ok: boolean; error?: string; order?: RobuxOrder }> => {
    if (!firebaseUser || !currentUser) {
      return { ok: false, error: 'Silakan masuk dengan Google terlebih dahulu.' };
    }

    if (dbPackages.length === 0) {
      return {
        ok: false,
        error: 'Katalog database sedang menunggu inisialisasi pertama kali oleh Admin.',
      };
    }

    const pkg = packages.find((p) => p.id === payload.packageId);
    if (!pkg) {
      return { ok: false, error: 'Paket nominal Robux tidak ditemukan.' };
    }

    const isReseller = currentUser.role === 'reseller' && currentUser.resellerStatus === 'approved';
    const level = currentUser.resellerLevel ?? 'Silver';
    const subtotalPrice = isReseller
      ? level === 'Gold'
        ? pkg.goldPrice
        : pkg.silverPrice
      : pkg.basePrice;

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
    const resellerCommission = isReseller ? Math.max(0, pkg.basePrice - subtotalPrice) : 0;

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
            ? `8881029384${orderNum}`
            : payload.paymentChannel === 'Mandiri Virtual Account'
              ? `8902229384${orderNum}`
              : `8801029384${orderNum}`;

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
      packageId: pkg.id,
      packageName: pkg.name,
      robuxAmount: pkg.robuxAmount,
      deliveryMethod: payload.deliveryMethod,
      gamepassCheck: payload.gamepassCheck,
      paymentChannel: payload.paymentChannel,
      tripayReference: isWallet ? `WALLET-${orderNum}` : `DEV-T291${orderNum}`,
      tripayPayCode: payCode,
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
          description: `Order ${orderId} · ${pkg.name} ke @${payload.robloxCheck.username}`,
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
            description: `Komisi level ${level} · ${orderId} (${pkg.name})`,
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
          balanceRobux: Math.max(0, robuxSources[0].balanceRobux - pkg.robuxAmount),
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
        action: isWallet ? 'RESELLER_WALLET_ORDER' : 'TRIPAY_INVOICE_CREATED',
        target: orderId,
        detail: `${pkg.name} ke @${payload.robloxCheck.username} via ${payload.deliveryMethod}.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `orders/${orderId}`);
    }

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
      packageId: pkg.id,
      packageName: pkg.name,
      robuxAmount: pkg.robuxAmount,
      deliveryMethod: payload.deliveryMethod,
      gamepassCheck: payload.gamepassCheck,
      paymentChannel: payload.paymentChannel,
      tripayReference: isWallet ? `WALLET-${orderNum}` : `DEV-T291${orderNum}`,
      tripayPayCode: payCode,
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

    showToast(`Pesanan ${orderId} tersimpan ke database.`);
    return { ok: true, order: uiOrder };
  };

  const handleSimulateTripayWebhook = async (orderId: string) => {
    const order = orders.find((o) => o.id === orderId);
    if (!order || order.status !== 'pending' || !firebaseUser) return;

    const autoSuccess = order.deliveryMethod === 'payout_komunitas';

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
            ? `Webhook Tripay valid -> Payout Komunitas ${formatRobux(order.robuxAmount)} terkirim otomatis.`
            : `Webhook Tripay valid (paid) -> Masuk antrean pengiriman Redis worker.`,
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
        actor: 'Tripay Webhook',
        action: autoSuccess ? 'WEBHOOK_PAID_AND_SENT' : 'WEBHOOK_PAID_QUEUED',
        target: orderId,
        detail: `Pembayaran ${order.tripayReference} tervalidasi.`,
      });
      showToast(`Webhook Tripay ${orderId} tervalidasi.`);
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
        deliveryNote: `Percobaan ulang antrean (${nextAttempts}/${order.maxAttempts}) dijadwalkan ke worker.`,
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
        imageUrl: '/src/assets/images/robux_pack_mega_1796103818535.jpg',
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
    const vchId = `VCH-${Date.now()}`;
    try {
      await setDoc(doc(db, 'vouchers', vchId), {
        id: vchId,
        ...payload,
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
        target: payload.code,
        detail: `Voucher baru ${payload.code} (kuota ${payload.quotaRemaining}).`,
      });
      showToast(`Voucher ${payload.code} berhasil dibuat.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `vouchers/${vchId}`);
    }
  };

  return (
    <>
      {activeScreen === 'login' && (
        <LoginScreen
          authReady={authReady}
          currentUser={currentUser}
          isDark={isDark}
          onToggleDarkMode={handleToggleDarkMode}
          onGoogleLogin={handleGoogleLogin}
          onApplyResellerFromCurrent={handleApplyResellerFromCurrent}
          onLogout={handleLogout}
          onBackToCatalog={() => handleNavigate('katalog')}
        />
      )}

      {activeScreen === 'katalog' && (
        <KatalogProdukScreen
          currentUser={currentUser}
          packages={packages}
          orders={orders}
          vouchers={vouchers}
          isDark={isDark}
          onToggleDarkMode={handleToggleDarkMode}
          onCreateOrder={handleCreateOrder}
          onQuickGoogleSignIn={() => handleGoogleLogin({ stayOnCatalog: true })}
          onSimulateTripayWebhook={(id) => void handleSimulateTripayWebhook(id)}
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
          onSimulateWebhook={(id) => void handleSimulateTripayWebhook(id)}
          onCompleteDelivery={(id) => void handleCompleteDelivery(id)}
          onRetryDelivery={(id) => void handleRetryDelivery(id)}
          onRefundOrder={(id) => void handleRefundOrder(id)}
          onResolveComplaint={(id) => void handleResolveComplaint(id)}
          onUpdatePackagePrices={(id, b, s, g) => void handleUpdatePackagePrices(id, b, s, g)}
          onTogglePackageAvailability={(id) => void handleTogglePackageAvailability(id)}
          onAddPackage={(p) => void handleAddPackage(p)}
          onChangeResellerLevel={(uid, lvl) => void handleChangeResellerLevel(uid, lvl)}
          onApproveReseller={(uid) => void handleApproveReseller(uid)}
          onRejectReseller={(uid) => void handleRejectReseller(uid)}
          onTopUpRobuxSource={(sid, amt) => void handleTopUpRobuxSource(sid, amt)}
          onToggleVoucher={(vid) => void handleToggleVoucher(vid)}
          onAddVoucher={(v) => void handleAddVoucher(v)}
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
