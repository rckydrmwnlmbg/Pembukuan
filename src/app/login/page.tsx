'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { PeriodEquation } from '@/components/domain/PeriodEquation';
import { signInAction, verifyMfaAction } from '@/server/auth/actions';

export default function LoginPage() {
  const [step, setStep] = useState<'credentials' | 'mfa'>('credentials');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [mfaDigits, setMfaDigits] = useState(['', '', '', '', '', '']);
  const digitRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (step === 'mfa') {
      digitRefs.current[0]?.focus();
    }
  }, [step]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('confirmed') === 'true') {
        setSuccessMsg('Email berhasil dikonfirmasi. Silakan masuk dengan akun Anda.');
      } else if (params.get('password_updated') === 'true') {
        setSuccessMsg('Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.');
      } else if (params.get('auth_error') === 'link_invalid') {
        setErrorMsg(
          'Tautan konfirmasi atau undangan tidak valid atau sudah kedaluwarsa. Minta admin dapur mengirim ulang undangan.',
        );
      }
    }
  }, []);

  async function handleCredentialsSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email || !password) {
      setErrorMsg('Email dan kata sandi wajib diisi.');
      return;
    }

    setIsLoading(true);

    try {
      const result = await signInAction({ email, password });

      if (result.error) {
        setIsLoading(false);
        setErrorMsg(result.error);
        return;
      }

      if (result.needMfa) {
        if (result.mfaMode === 'enroll') {
          window.location.href = '/login/mfa';
          return;
        }
        setIsLoading(false);
        setStep('mfa');
      } else {
        window.location.href = '/dashboard';
      }
    } catch (err: unknown) {
      setIsLoading(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'Terjadi galat autentikasi.',
      );
    }
  }

  function handleDigitChange(index: number, value: string) {
    const cleanDigit = value.replace(/\D/g, '').slice(-1);
    const nextDigits = [...mfaDigits];
    nextDigits[index] = cleanDigit;
    setMfaDigits(nextDigits);

    if (cleanDigit && index < 5) {
      digitRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !mfaDigits[index] && index > 0) {
      digitRefs.current[index - 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;

    const nextDigits = [...mfaDigits];
    for (let i = 0; i < pasted.length; i += 1) {
      nextDigits[i] = pasted[i]!;
    }
    setMfaDigits(nextDigits);

    const focusIndex = Math.min(pasted.length, 5);
    digitRefs.current[focusIndex]?.focus();
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const code = mfaDigits.join('');
    if (code.length < 6) {
      setErrorMsg('Masukkan 6 digit kode autentikator lengkap.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await verifyMfaAction(code);
      if (result.error) {
        setIsLoading(false);
        setErrorMsg(result.error);
        return;
      }

      window.location.href = '/dashboard';
    } catch (err: unknown) {
      setIsLoading(false);
      setErrorMsg(
        err instanceof Error ? err.message : 'Terjadi galat verifikasi kode.',
      );
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-[var(--canvas)]">
      <div className="flex flex-col justify-between p-6 sm:p-12 lg:p-16">
        <div>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] font-medium transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Kembali ke beranda</span>
          </Link>
        </div>

        <main className="w-full max-w-[380px] mx-auto py-8 text-left">
          <div className="mb-6">
            <span className="text-base font-bold tracking-tight text-[var(--accent)]">
              Kasdapur
            </span>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-5 p-3 rounded-md bg-[var(--danger-subtle)] border border-[var(--danger)] text-xs text-[var(--danger)] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mb-5 p-3 rounded-md bg-[var(--ok-subtle)] border border-[var(--ok)] text-xs text-[var(--ok)] flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {step === 'credentials' ? (
            <form onSubmit={handleCredentialsSubmit} className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
                  Masuk ke Kasdapur
                </h1>
                <p className="mt-1 text-xs text-[var(--ink-muted)] leading-relaxed">
                  Gunakan email dan kata sandi akun Anda.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="email-input"
                  className="text-xs font-semibold text-[var(--ink)]"
                >
                  Email
                </label>
                <input
                  id="email-input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                  placeholder="nama@organisasi.id"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="password-input"
                    className="text-xs font-semibold text-[var(--ink)]"
                  >
                    Kata sandi
                  </label>
                </div>
                <div className="relative">
                  <input
                    id="password-input"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-12 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                    placeholder="Masukkan kata sandi"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-0 top-1/2 -translate-y-1/2 flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)]"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="min-h-[44px] w-full rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-press)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] focus:ring-offset-2 disabled:opacity-50"
              >
                {isLoading ? 'Memproses...' : 'Masuk ke sistem'}
              </button>

              <div className="pt-2 text-center text-[11px] text-[var(--ink-muted)] border-t border-[var(--line)]">
                Akses khusus staf terotorisasi. Pendaftaran hanya melalui undangan admin.
              </div>
            </form>
          ) : (
            <form onSubmit={handleMfaSubmit} className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[var(--ink)]">
                  Verifikasi autentikator
                </h1>
                <p className="mt-1 text-xs text-[var(--ink-muted)] leading-relaxed">
                  Masukkan 6 digit kode dari aplikasi autentikator (TOTP) Anda.
                </p>
              </div>

              <div className="flex justify-between gap-2">
                {mfaDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      digitRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    aria-label={`Digit ke-${idx + 1}`}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    onPaste={handlePaste}
                    className="h-12 w-11 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] text-center text-lg font-bold tabular-nums text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                  />
                ))}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="min-h-[44px] w-full rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] active:bg-[var(--accent-press)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)] focus:ring-offset-2 disabled:opacity-50"
              >
                {isLoading ? 'Memverifikasi...' : 'Verifikasi dan masuk'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => setStep('credentials')}
                  className="inline-flex min-h-[44px] items-center text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] underline"
                >
                  Kembali ke email dan kata sandi
                </button>
              </div>
            </form>
          )}
        </main>

        <footer className="text-xs text-[var(--ink-muted)]">
          &copy; 2026 Kasdapur. Khusus pembukuan SPPG yayasan.
        </footer>
      </div>

      <aside className="hidden lg:flex flex-col justify-center items-center bg-[var(--accent)] p-12 text-[var(--ink-on-accent)]">
        <div className="w-full max-w-md space-y-6">
          <div className="text-left space-y-2">
            <h2 className="text-xl font-medium tracking-tight text-white leading-snug">
              Setiap dapur punya buku dan saldonya sendiri.
            </h2>
            <p className="text-xs text-white/85 leading-relaxed">
              Dari bukti transfer ke buku kas Excel secara otomatis, dengan verifikasi manusia sebelum posting dan ekspor format Plombokan.
            </p>
          </div>

          <div className="rounded-lg bg-[var(--surface)] p-3 text-[var(--ink)] space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-medium text-[var(--ink-muted)]">
                Dapur Cempaka
              </span>
              <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--surface-muted)] text-[var(--ink-muted)] border border-[var(--line)]">
                Data contoh
              </span>
            </div>
            <PeriodEquation
              kitchenId="demo"
              periodStatus="open"
              openingBalance={15000000n}
              totalIncoming={32500000n}
              totalOutgoing={18750000n}
              closingBalance={28750000n}
              incomingCount={4}
              outgoingCount={12}
              draftCount={0}
              variant="compact"
            />
          </div>
        </div>
      </aside>
    </div>
  );
}
