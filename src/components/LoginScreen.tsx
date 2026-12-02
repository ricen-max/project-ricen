import { useState, type FormEvent } from 'react';
import type { UserAccount } from '../types/ricen';
import { BrandLogo } from './BrandLogo';
import { ThemeToggleButton } from './ThemeToggleButton';

interface LoginScreenProps {
  authReady: boolean;
  currentUser: UserAccount | null;
  isDark: boolean;
  onToggleDarkMode: () => void;
  onGoogleLogin: (options?: {
    asReseller?: boolean;
    storeName?: string;
  }) => Promise<{ ok: boolean; error?: string; pendingApproval?: boolean }>;
  onApplyResellerFromCurrent: (storeName: string) => Promise<{ ok: boolean; error?: string }>;
  onLogout: () => Promise<void>;
  onBackToCatalog: () => void;
}

type AuthMode = 'login' | 'register';

export function LoginScreen({
  authReady,
  currentUser,
  isDark,
  onToggleDarkMode,
  onGoogleLogin,
  onApplyResellerFromCurrent,
  onLogout,
  onBackToCatalog,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [storeName, setStoreName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const isPendingReseller =
    currentUser?.role === 'reseller' && currentUser.resellerStatus === 'pending';
  const isRejectedReseller =
    currentUser?.role === 'reseller' && currentUser.resellerStatus === 'rejected';
  const isInactiveUser = currentUser && !currentUser.active && !isPendingReseller && !isRejectedReseller;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      const res = await onGoogleLogin();
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Gagal masuk dengan akun Google.');
      } else if (res.pendingApproval) {
        setInfoMsg(
          'Pengajuan Mitra Reseller Anda sedang menunggu konfirmasi Admin sebelum dapat mengakses Dashboard Reseller.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterResellerSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const trimmedName = storeName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('Masukkan nama lengkap atau nama toko reseller minimal 2 karakter.');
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

      setStoreName('');
      setMode('login');
      setInfoMsg(
        'Pendaftaran Mitra Reseller berhasil diajukan! Akun Anda menunggu konfirmasi Admin sebelum dapat digunakan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between p-gutter-lg bg-light-surface text-light-on-surface">
      <header className="max-w-[1200px] w-full mx-auto flex items-center justify-between gap-gutter-md">
        <button
          type="button"
          onClick={onBackToCatalog}
          className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded-sm px-1 py-1"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
          <span className="font-label text-label-lg whitespace-nowrap">Kembali ke Katalog</span>
        </button>
        <ThemeToggleButton isDark={isDark} onToggle={onToggleDarkMode} />
      </header>

      <main className="flex-1 flex items-center justify-center py-gutter-xl">
        <section
          aria-labelledby="login-heading"
          className="w-full max-w-[440px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col items-center text-center gap-gutter-sm">
            <BrandLogo className="w-16 h-16" />
            <h1 id="login-heading" className="font-headline text-headline-md text-light-on-surface">
              {mode === 'login' ? 'Masuk ke Ricen Pedia' : 'Daftar Mitra Reseller'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {mode === 'login'
                ? 'Masuk dengan akun Google terverifikasi untuk checkout Robux, kelola dompet Reseller, atau akses Dashboard Admin.'
                : 'Ajukan kemitraan reseller harga grosir Silver & Gold. Memerlukan konfirmasi Admin sebelum aktif.'}
            </p>
          </div>

          {isPendingReseller && (
            <div
              role="status"
              className="rounded-md bg-warning-container text-on-warning-container px-gutter-md py-gutter-sm text-body-md flex flex-col gap-2"
            >
              <div className="flex items-start gap-gutter-sm">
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
                Keluar / Ganti Akun Google
              </button>
            </div>
          )}

          {isRejectedReseller && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm text-body-md flex flex-col gap-2"
            >
              <div className="flex items-start gap-gutter-sm">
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
                Keluar Akun Google
              </button>
            </div>
          )}

          {isInactiveUser && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm text-body-md flex flex-col gap-2"
            >
              <span>Akun sedang dinonaktifkan oleh administrator.</span>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="self-start text-label-md font-label underline cursor-pointer"
              >
                Keluar Akun Google
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-gutter-md py-gutter-sm text-body-md flex items-start gap-gutter-sm"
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
              className="rounded-md bg-success-container text-on-success-container px-gutter-md py-gutter-sm text-body-md flex items-start gap-gutter-sm"
            >
              <span className="material-symbols-outlined text-[18px] mt-0.5 shrink-0" aria-hidden="true">
                check_circle
              </span>
              <span>{infoMsg}</span>
            </div>
          )}

          {mode === 'login' ? (
            <div className="flex flex-col gap-gutter-md">
              <button
                type="button"
                disabled={!authReady || submitting}
                onClick={() => void handleGoogleSignIn()}
                className="w-full inline-flex items-center justify-center gap-3 bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 px-gutter-lg py-gutter-sm min-h-11 rounded-md transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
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
                  {submitting ? 'Menghubungkan Google...' : 'Masuk dengan Google'}
                </span>
              </button>

              <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3 text-label-sm text-light-on-surface-variant flex items-start gap-2">
                <span className="material-symbols-outlined text-[18px] text-light-primary shrink-0 mt-0.5" aria-hidden="true">
                  verified_user
                </span>
                <span>
                  Tersambung langsung ke Cloud Firestore &amp; Firebase Auth. Semua pesanan, saldo dompet reseller, dan data admin tersimpan aman secara real-time.
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleRegisterResellerSubmit(e)} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Nama Lengkap / Nama Toko</span>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Contoh: Bima Blox Store"
                  className="w-full min-h-10 px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <p className="text-label-sm text-light-on-surface-variant rounded-lg bg-light-surface-container-low border border-light-outline-variant p-3">
                Pendaftaran Mitra Reseller memerlukan konfirmasi Admin terlebih dahulu sebelum akun aktif dan mendapatkan akses Order dengan Saldo.
              </p>

              <button
                type="submit"
                disabled={!authReady || submitting}
                className="w-full inline-flex items-center justify-center gap-2 bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 px-gutter-lg py-gutter-sm min-h-11 rounded-md transition-colors duration-150 cursor-pointer"
              >
                <span className="font-label text-label-lg whitespace-nowrap">
                  {submitting
                    ? 'Mengajukan Pendaftaran...'
                    : currentUser?.role === 'pelanggan'
                      ? 'Ajukan Akun Ini Jadi Mitra Reseller'
                      : 'Ajukan Pendaftaran Mitra via Google'}
                </span>
              </button>
            </form>
          )}

          <p className="font-body text-body-md text-light-on-surface-variant text-center pt-gutter-xs border-t border-light-surface-container">
            {mode === 'register' ? (
              <>
                Sudah punya akun terdaftar?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setMode('login');
                  }}
                  className="font-label text-light-primary hover:underline cursor-pointer"
                >
                  Masuk Sekarang
                </button>
              </>
            ) : (
              <>
                Ingin menjadi mitra grosir?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setMode('register');
                  }}
                  className="font-label text-light-primary hover:underline cursor-pointer"
                >
                  Daftar Mitra Reseller
                </button>
              </>
            )}
          </p>
        </section>
      </main>

      <footer className="max-w-[1200px] w-full mx-auto text-center">
        <p className="font-body text-body-md text-light-on-surface-variant">
          © 2026 Ricen Pedia. Dilindungi autentikasi Firebase &amp; Cloud Firestore.
        </p>
      </footer>
    </div>
  );
}
