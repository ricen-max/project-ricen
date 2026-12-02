import { useEffect, useState, type FormEvent } from 'react';
import type { UserAccount } from '../types/ricen';
import { BrandLogo } from './BrandLogo';
import { ThemeToggleButton } from './ThemeToggleButton';

interface LoginScreenProps {
  authReady: boolean;
  currentUser: UserAccount | null;
  emailVerified: boolean;
  initialMode?: 'login' | 'register';
  initialAccountType?: 'pelanggan' | 'reseller';
  isDark: boolean;
  onToggleDarkMode: () => void;
  onGoogleLogin: (options?: {
    asReseller?: boolean;
    storeName?: string;
  }) => Promise<{ ok: boolean; error?: string; pendingApproval?: boolean }>;
  onEmailLogin: (options: {
    email: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string; info?: string; pendingApproval?: boolean }>;
  onEmailRegister: (options: {
    name: string;
    email: string;
    password: string;
    asReseller?: boolean;
  }) => Promise<{ ok: boolean; error?: string; info?: string; pendingApproval?: boolean }>;
  onPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  onResendVerification: () => Promise<{ ok: boolean; error?: string }>;
  onCheckVerification: () => Promise<{ ok: boolean; verified: boolean; error?: string }>;
  onApplyResellerFromCurrent: (storeName: string) => Promise<{ ok: boolean; error?: string }>;
  onLogout: () => Promise<void>;
  onBackToCatalog: () => void;
}

type AuthMode = 'login' | 'register';
type RegisterAccountType = 'pelanggan' | 'reseller';

export function LoginScreen({
  authReady,
  currentUser,
  emailVerified,
  initialMode = 'login',
  initialAccountType = 'pelanggan',
  isDark,
  onToggleDarkMode,
  onGoogleLogin,
  onEmailLogin,
  onEmailRegister,
  onPasswordReset,
  onResendVerification,
  onCheckVerification,
  onApplyResellerFromCurrent,
  onLogout,
  onBackToCatalog,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [accountType, setAccountType] = useState<RegisterAccountType>(initialAccountType);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    setAccountType(initialAccountType);
  }, [initialAccountType]);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isPendingReseller =
    currentUser?.role === 'reseller' && currentUser.resellerStatus === 'pending';
  const isRejectedReseller =
    currentUser?.role === 'reseller' && currentUser.resellerStatus === 'rejected';
  const isInactiveUser =
    currentUser && !currentUser.active && !isPendingReseller && !isRejectedReseller;

  const handleGoogleAction = async (asReseller = false) => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (asReseller) {
      const trimmedName = fullName.trim();
      if (trimmedName.length < 2) {
        setErrorMsg('Masukkan nama lengkap atau nama toko minimal 2 karakter terlebih dahulu.');
        return;
      }
      setSubmitting(true);
      try {
        const res =
          currentUser && currentUser.role === 'pelanggan'
            ? await onApplyResellerFromCurrent(trimmedName)
            : await onGoogleLogin({ asReseller: true, storeName: trimmedName });
        if (!res.ok) {
          setErrorMsg(res.error ?? 'Gagal mengajukan pendaftaran Mitra Reseller.');
          return;
        }
        setFullName('');
        setMode('login');
        setInfoMsg(
          'Pendaftaran Mitra Reseller berhasil diajukan dan menunggu konfirmasi Admin sebelum dapat digunakan.'
        );
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      const res = await onGoogleLogin();
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal masuk dengan Google.');
      } else if (res.pendingApproval) {
        setInfoMsg(
          'Pengajuan Mitra Reseller Anda sedang menunggu konfirmasi Admin sebelum dapat mengakses Dashboard Reseller.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await onEmailLogin({ email, password });
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal masuk dengan email.');
        return;
      }
      if (res.pendingApproval) {
        setInfoMsg(
          'Pengajuan Mitra Reseller Anda masih menunggu persetujuan Admin.'
        );
      } else if (res.info) {
        setInfoMsg(res.info);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const asReseller = accountType === 'reseller';
      const res = await onEmailRegister({
        name: fullName,
        email,
        password,
        asReseller,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal membuat akun baru.');
        return;
      }
      setPassword('');
      if (res.pendingApproval) {
        setMode('login');
        setInfoMsg(
          'Pendaftaran Mitra Reseller berhasil diajukan dan menunggu konfirmasi Admin.'
        );
      } else if (res.info) {
        setInfoMsg(res.info);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await onPasswordReset(email);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal mengirim email reset kata sandi.');
      } else {
        setInfoMsg(
          'Permintaan atur ulang kata sandi telah diproses. Periksa Kotak Masuk atau folder Spam/Promosi email Anda. Jika sebelumnya Anda selalu masuk lewat Google, gunakan tombol "Masuk dengan Google".'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendClick = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await onResendVerification();
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal mengirim ulang email verifikasi.');
      } else {
        setInfoMsg('Email verifikasi telah dikirim ulang. Cek Kotak Masuk atau Spam lalu buka linknya.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckVerifiedClick = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await onCheckVerification();
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal memeriksa status verifikasi.');
      } else if (!res.verified) {
        setErrorMsg('Email belum terverifikasi. Buka link verifikasi di email Anda lalu coba tekan tombol ini lagi.');
      } else {
        setInfoMsg('Email berhasil terverifikasi!');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-4 sm:p-gutter-lg bg-light-surface text-light-on-surface">
      <header className="max-w-[1200px] w-full mx-auto flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToCatalog}
          className="inline-flex items-center gap-1.5 text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded-sm px-1 py-1"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
          <span className="font-label text-label-lg whitespace-nowrap">Kembali ke Toko</span>
        </button>
        <ThemeToggleButton isDark={isDark} onToggle={onToggleDarkMode} />
      </header>

      <main className="flex-1 flex items-center justify-center py-6 sm:py-10">
        <section
          aria-labelledby="login-heading"
          className="w-full max-w-[440px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-5 sm:p-7 shadow-sm flex flex-col gap-5"
        >
          <div className="flex flex-col items-center text-center gap-2">
            <BrandLogo className="w-14 h-14" />
            <h1 id="login-heading" className="font-headline text-headline-md text-light-on-surface">
              {mode === 'login'
                ? 'Masuk ke Ricen Pedia'
                : accountType === 'reseller'
                  ? 'Daftar Mitra Reseller'
                  : 'Buat Akun Baru'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {mode === 'login'
                ? 'Masuk menggunakan email atau akun Google untuk membeli Robux dan memantau riwayat pesanan.'
                : accountType === 'reseller'
                  ? 'Ajukan akun kemitraan Reseller untuk mendapatkan harga grosir & akses dompet saldo.'
                  : 'Daftar dengan alamat email apapun atau akun Google untuk menyimpan riwayat transaksi Anda.'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-light-surface-container">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 rounded-md font-label text-label-md transition-colors cursor-pointer ${
                mode === 'login'
                  ? 'bg-light-surface-container-lowest text-light-on-surface shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Masuk Akun
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className={`py-2 rounded-md font-label text-label-md transition-colors cursor-pointer ${
                mode === 'register'
                  ? 'bg-light-surface-container-lowest text-light-on-surface shadow-xs'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Daftar Akun
            </button>
          </div>

          {isPendingReseller && (
            <div
              role="status"
              className="rounded-md bg-warning-container text-on-warning-container px-4 py-3 text-body-md flex flex-col gap-2"
            >
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
                  hourglass_top
                </span>
                <div>
                  <p className="font-label text-label-md">Menunggu Konfirmasi Admin</p>
                  <p className="text-label-sm">
                    Pengajuan Mitra Reseller untuk <span className="font-label">{currentUser.name}</span> ({currentUser.email}) sedang ditinjau Admin.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="self-start text-label-md font-label underline cursor-pointer"
              >
                Keluar / Ganti Akun
              </button>
            </div>
          )}

          {isRejectedReseller && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-3 text-body-md flex flex-col gap-2"
            >
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
                  error
                </span>
                <span>Pengajuan Mitra Reseller untuk akun {currentUser.email} ditolak oleh Admin.</span>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="self-start text-label-md font-label underline cursor-pointer"
              >
                Keluar Akun
              </button>
            </div>
          )}

          {currentUser && !emailVerified && (
            <div
              role="status"
              className="rounded-md bg-light-surface-container-low border border-light-outline-variant px-4 py-3 text-body-md flex flex-col gap-2"
            >
              <p className="font-label text-label-md text-light-on-surface">
                Verifikasi Email ({currentUser.email})
              </p>
              <p className="text-label-sm text-light-on-surface-variant">
                Link verifikasi sudah dikirim ke email Anda. Buka link di Inbox/Spam, lalu klik tombol cek status di bawah.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCheckVerifiedClick()}
                  className="px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm cursor-pointer disabled:opacity-60"
                >
                  Sudah Verifikasi
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleResendClick()}
                  className="px-3 py-1.5 rounded-md border border-light-outline-variant font-label text-label-sm text-light-on-surface cursor-pointer disabled:opacity-60"
                >
                  Kirim Ulang Link
                </button>
              </div>
            </div>
          )}

          {isInactiveUser && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-3 text-body-md flex flex-col gap-2"
            >
              <span>Akun ini sedang dinonaktifkan oleh admin.</span>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="self-start text-label-md font-label underline cursor-pointer"
              >
                Keluar Akun
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-3.5 py-2.5 text-body-md flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
                error
              </span>
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div
              role="status"
              className="rounded-md bg-success-container text-on-success-container px-3.5 py-2.5 text-body-md flex items-start gap-2"
            >
              <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
                check_circle
              </span>
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'login' ? (
            <div className="flex flex-col gap-4">
              <form onSubmit={(e) => void handleEmailLoginSubmit(e)} className="flex flex-col gap-3.5" noValidate>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-label-md text-light-on-surface">Alamat Email</span>
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-md text-light-on-surface">Kata Sandi</span>
                    <button
                      type="button"
                      onClick={() => void handleForgotPassword()}
                      className="font-label text-label-sm text-light-primary hover:underline cursor-pointer"
                    >
                      Lupa kata sandi?
                    </button>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full min-h-10 pl-3 pr-10 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      className="absolute right-2.5 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                        {showPassword ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!authReady || submitting}
                  className="w-full min-h-11 px-4 py-2 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg cursor-pointer transition-colors"
                >
                  {submitting ? 'Memproses...' : 'Masuk dengan Email'}
                </button>
              </form>

              <div className="relative flex items-center justify-center my-0.5">
                <span className="w-full border-t border-light-outline-variant/60" />
                <span className="px-3 bg-light-surface-container-lowest text-label-sm text-light-on-surface-variant">
                  atau
                </span>
                <span className="w-full border-t border-light-outline-variant/60" />
              </div>

              <button
                type="button"
                disabled={!authReady || submitting}
                onClick={() => void handleGoogleAction(false)}
                className="w-full inline-flex items-center justify-center gap-3 border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-on-surface disabled:opacity-60 px-4 py-2 min-h-11 rounded-md transition-colors duration-150 cursor-pointer"
              >
                <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0" aria-hidden="true">
                  <svg viewBox="0 0 24 24" className="w-3.5 h-3.5">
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
                </span>
                <span className="font-label text-label-lg whitespace-nowrap">
                  Masuk dengan Google
                </span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3.5">
              {/* Account Type Selector */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAccountType('pelanggan')}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                    accountType === 'pelanggan'
                      ? 'border-light-primary bg-light-surface-variant/60'
                      : 'border-light-outline-variant bg-light-surface-container-lowest'
                  }`}
                >
                  <span className="font-label text-label-md text-light-on-surface block">
                    Pelanggan
                  </span>
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Langsung aktif tanpa persetujuan admin
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType('reseller')}
                  className={`p-2.5 rounded-lg border text-left cursor-pointer transition-colors ${
                    accountType === 'reseller'
                      ? 'border-light-primary bg-light-surface-variant/60'
                      : 'border-light-outline-variant bg-light-surface-container-lowest'
                  }`}
                >
                  <span className="font-label text-label-md text-light-on-surface block">
                    Mitra Reseller
                  </span>
                  <span className="font-body text-label-sm text-light-on-surface-variant">
                    Harga khusus &amp; dompet saldo
                  </span>
                </button>
              </div>

              {currentUser && currentUser.role === 'pelanggan' && accountType === 'reseller' ? (
                <div className="flex flex-col gap-3 pt-1">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-md text-light-on-surface">
                      Nama Toko / Nama Lengkap
                    </span>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Bima Blox Store"
                      className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                    />
                  </label>
                  <p className="text-label-sm text-light-on-surface-variant rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3">
                    Pengajuan Mitra Reseller akan ditinjau Admin terlebih dahulu sebelum akun aktif.
                  </p>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleGoogleAction(true)}
                    className="w-full min-h-11 px-4 py-2 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg cursor-pointer"
                  >
                    {submitting ? 'Mengajukan...' : 'Ajukan Akun Ini Jadi Mitra Reseller'}
                  </button>
                </div>
              ) : (
                <>
                  <form onSubmit={(e) => void handleRegisterSubmit(e)} className="flex flex-col gap-3" noValidate>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface">
                        {accountType === 'reseller' ? 'Nama Lengkap / Nama Toko' : 'Nama Lengkap'}
                      </span>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={accountType === 'reseller' ? 'Contoh: Bima Blox Store' : 'Nama Anda'}
                        className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface">Alamat Email</span>
                      <input
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full min-h-10 px-3 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                      />
                    </label>

                    <div className="flex flex-col gap-1">
                      <span className="font-label text-label-md text-light-on-surface">
                        Kata Sandi (min. 6 karakter)
                      </span>
                      <div className="relative flex items-center">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full min-h-10 pl-3 pr-10 py-2 rounded-md border border-light-outline-variant text-body-md focus:border-light-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          className="absolute right-2.5 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                            {showPassword ? 'visibility_off' : 'visibility'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {accountType === 'reseller' && (
                      <p className="text-label-sm text-light-on-surface-variant rounded-lg bg-light-surface-container-low border border-light-outline-variant p-2.5">
                        Pendaftaran Mitra Reseller memerlukan konfirmasi Admin terlebih dahulu sebelum aktif.
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={!authReady || submitting}
                      className="w-full min-h-11 px-4 py-2 rounded-md bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-label text-label-lg cursor-pointer transition-colors"
                    >
                      {submitting
                        ? 'Memproses...'
                        : accountType === 'reseller'
                          ? 'Daftar Mitra Reseller'
                          : 'Daftar dengan Email'}
                    </button>
                  </form>

                  <div className="relative flex items-center justify-center">
                    <span className="w-full border-t border-light-outline-variant/60" />
                    <span className="px-3 bg-light-surface-container-lowest text-label-sm text-light-on-surface-variant">
                      atau
                    </span>
                    <span className="w-full border-t border-light-outline-variant/60" />
                  </div>

                  <button
                    type="button"
                    disabled={!authReady || submitting}
                    onClick={() => void handleGoogleAction(accountType === 'reseller')}
                    className="w-full inline-flex items-center justify-center gap-2.5 border border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary text-light-on-surface disabled:opacity-60 px-4 py-2 min-h-10 rounded-md transition-colors cursor-pointer"
                  >
                    <span className="font-label text-label-md whitespace-nowrap">
                      {accountType === 'reseller'
                        ? 'Ajukan Mitra dengan Google'
                        : 'Daftar Cepat dengan Google'}
                    </span>
                  </button>
                </>
              )}
            </div>
          )}

          <p className="font-body text-label-md text-light-on-surface-variant text-center pt-2 border-t border-light-surface-container">
            {mode === 'login' ? (
              <>
                Ingin menjadi mitra grosir?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setAccountType('reseller');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="font-label text-light-primary hover:underline cursor-pointer"
                >
                  Daftar Mitra Reseller
                </button>
              </>
            ) : (
              <>
                Sudah memiliki akun?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className="font-label text-light-primary hover:underline cursor-pointer"
                >
                  Masuk Sekarang
                </button>
              </>
            )}
          </p>
        </section>
      </main>

      <footer className="max-w-[1200px] w-full mx-auto text-center">
        <p className="font-body text-label-md text-light-on-surface-variant">
          © 2026 Ricen Pedia · Top-Up Robux Roblox Terpercaya.
        </p>
      </footer>
    </div>
  );
}
