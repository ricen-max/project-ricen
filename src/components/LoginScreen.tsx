import { useState, type FormEvent } from 'react';
import type { UserAccount } from '../types/ricen';
import { BrandLogo } from './BrandLogo';

interface LoginScreenProps {
  users: UserAccount[];
  onLoginSuccess: (user: UserAccount) => void;
  onRegisterUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: 'pelanggan' | 'reseller';
  }) => { ok: boolean; error?: string; user?: UserAccount; pendingApproval?: boolean };
  onBackToCatalog: () => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export function LoginScreen({
  users,
  onLoginSuccess,
  onRegisterUser,
  onBackToCatalog,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<'pelanggan' | 'reseller'>('pelanggan');

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');

  const handleLoginSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setErrorMsg('Alamat email dan kata sandi wajib diisi.');
      return;
    }

    const matched = users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!matched) {
      setErrorMsg('Akun dengan email tersebut belum terdaftar. Silakan periksa email Anda atau Daftar Akun.');
      return;
    }

    if (matched.password !== password) {
      setErrorMsg('Kata sandi tidak sesuai. Silakan periksa kembali.');
      return;
    }

    if (matched.role === 'reseller' && matched.resellerStatus === 'pending') {
      setErrorMsg('Pendaftaran Mitra Reseller Anda sedang menunggu konfirmasi Admin.');
      return;
    }

    if (matched.role === 'reseller' && matched.resellerStatus === 'rejected') {
      setErrorMsg('Pengajuan Mitra Reseller Anda ditolak oleh Admin.');
      return;
    }

    if (!matched.active) {
      setErrorMsg('Akun sedang dinonaktifkan oleh administrator.');
      return;
    }

    onLoginSuccess(matched);
  };

  const handleRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!regName.trim() || !regEmail.trim() || regPassword.length < 6) {
      setErrorMsg('Isi nama lengkap, email valid, dan kata sandi minimal 6 karakter.');
      return;
    }

    const res = onRegisterUser({
      name: regName.trim(),
      email: regEmail.trim(),
      password: regPassword,
      role: regRole,
    });

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Gagal mendaftarkan akun.');
      return;
    }

    if (res.pendingApproval) {
      setRegName('');
      setRegEmail('');
      setRegPassword('');
      setRegRole('pelanggan');
      setMode('login');
      setInfoMsg(
        'Pendaftaran Mitra Reseller berhasil dikirim! Akun Anda menunggu konfirmasi Admin sebelum dapat digunakan untuk masuk.'
      );
      return;
    }

    if (res.user) {
      onLoginSuccess(res.user);
    }
  };

  const handleForgotSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const exists = users.some((u) => u.email.toLowerCase() === resetEmail.trim().toLowerCase());
    if (!exists) {
      setErrorMsg('Email tidak ditemukan pada sistem Ricen Pedia.');
      return;
    }
    setInfoMsg(`Tautan pemulihan kata sandi telah dikirim ke ${resetEmail.trim()}.`);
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
      </header>

      <main className="flex-1 flex items-center justify-center py-gutter-xl">
        <section
          aria-labelledby="login-heading"
          className="w-full max-w-[440px] bg-light-surface-container-lowest border border-light-outline-variant rounded-xl p-gutter-xl shadow-sm flex flex-col gap-gutter-lg"
        >
          <div className="flex flex-col items-center text-center gap-gutter-sm">
            <BrandLogo className="w-16 h-16" />
            <h1 id="login-heading" className="font-headline text-headline-md text-light-on-surface">
              {mode === 'login' && 'Masuk ke Ricen Pedia'}
              {mode === 'register' && 'Daftar Akun Ricen Pedia'}
              {mode === 'forgot' && 'Pulihkan Kata Sandi'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
              {mode === 'login' && 'Masuk menggunakan email dan kata sandi akun Pelanggan, Reseller, atau Admin.'}
              {mode === 'register' && 'Buat akun baru untuk top-up Robux atau mengajukan kemitraan reseller.'}
              {mode === 'forgot' && 'Masukkan alamat email terdaftar untuk menerima instruksi pemulihan.'}
            </p>
          </div>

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

          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Alamat Email</span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-light-outline text-[20px] absolute left-gutter-md pointer-events-none"
                    aria-hidden="true"
                  >
                    mail
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@email.com"
                    autoComplete="email"
                    className="w-full min-h-10 pl-11 pr-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </div>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-light-on-surface">Kata Sandi</span>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setInfoMsg(null);
                      setResetEmail(email);
                      setMode('forgot');
                    }}
                    className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
                  >
                    Lupa kata sandi?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-light-outline text-[20px] absolute left-gutter-md pointer-events-none"
                    aria-hidden="true"
                  >
                    lock
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    className="w-full min-h-10 pl-11 pr-11 py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    className="absolute right-3 text-light-outline hover:text-light-on-surface cursor-pointer p-1"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-gutter-sm bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-lg py-gutter-sm min-h-10 rounded-md transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary"
              >
                <span className="font-label text-label-lg whitespace-nowrap">Masuk Sekarang</span>
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Nama Lengkap / Toko</span>
                <input
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Contoh: Bima Saputra"
                  className="w-full min-h-10 px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Alamat Email</span>
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full min-h-10 px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Tipe Akun</span>
                <div className="grid grid-cols-2 gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => setRegRole('pelanggan')}
                    className={`min-h-10 px-gutter-sm rounded-md border font-label text-label-md cursor-pointer transition-colors ${
                      regRole === 'pelanggan'
                        ? 'border-light-primary bg-light-surface-variant text-light-primary'
                        : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface'
                    }`}
                  >
                    Pelanggan
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegRole('reseller')}
                    className={`min-h-10 px-gutter-sm rounded-md border font-label text-label-md cursor-pointer transition-colors ${
                      regRole === 'reseller'
                        ? 'border-light-primary bg-light-surface-variant text-light-primary'
                        : 'border-light-outline-variant bg-light-surface-container-low text-light-on-surface'
                    }`}
                  >
                    Reseller Mitra
                  </button>
                </div>
                {regRole === 'reseller' && (
                  <p className="text-label-sm text-light-on-surface-variant pt-1">
                    Pendaftaran Reseller Mitra memerlukan konfirmasi dan persetujuan Admin sebelum akun aktif.
                  </p>
                )}
              </div>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Kata Sandi</span>
                <input
                  type="password"
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full min-h-10 px-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-lg py-gutter-sm min-h-10 rounded-md transition-colors duration-150 cursor-pointer"
              >
                <span className="font-label text-label-lg whitespace-nowrap">
                  {regRole === 'reseller' ? 'Ajukan Pendaftaran Mitra' : 'Buat Akun Sekarang'}
                </span>
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="flex flex-col gap-gutter-md" noValidate>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">Email Terdaftar</span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-light-outline text-[20px] absolute left-gutter-md pointer-events-none"
                    aria-hidden="true"
                  >
                    mail
                  </span>
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full min-h-10 pl-11 pr-gutter-md py-gutter-sm rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </div>
              </label>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center bg-light-primary text-light-on-primary hover:bg-light-primary-container px-gutter-lg py-gutter-sm min-h-10 rounded-md transition-colors duration-150 cursor-pointer"
              >
                <span className="font-label text-label-lg whitespace-nowrap">Kirim Tautan Pemulihan</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setMode('login');
                }}
                className="font-label text-label-md text-light-primary hover:underline text-center cursor-pointer"
              >
                Kembali ke form masuk
              </button>
            </form>
          )}

          <p className="font-body text-body-md text-light-on-surface-variant text-center pt-gutter-xs border-t border-light-surface-container">
            {mode === 'register' ? (
              <>
                Sudah punya akun?{' '}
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
                Belum punya akun?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setMode('register');
                  }}
                  className="font-label text-light-primary hover:underline cursor-pointer"
                >
                  Daftar Akun
                </button>
              </>
            )}
          </p>
        </section>
      </main>

      <footer className="max-w-[1200px] w-full mx-auto text-center">
        <p className="font-body text-body-md text-light-on-surface-variant">
          © 2026 Ricen Pedia. Dilindungi autentikasi aman.
        </p>
      </footer>
    </div>
  );
}
