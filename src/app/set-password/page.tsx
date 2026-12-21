'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, AlertCircle, Lock, ShieldCheck } from 'lucide-react';
import { setPasswordAction } from '@/server/auth/actions';
import { validatePassword } from '@/lib/validation/password';

export default function SetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    const validation = validatePassword(password);
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Kata sandi tidak memenuhi kriteria keamanan.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await setPasswordAction({ password });
      setIsLoading(false);

      if (result.error) {
        setErrorMsg(result.error);
        return;
      }

      window.location.href = '/login/mfa';
    } catch (err: unknown) {
      setIsLoading(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Terjadi galat saat menetapkan kata sandi.',
      );
    }
  }

  const isLengthValid = password.length >= 12;

  return (
    <main className="min-h-screen bg-[var(--canvas)] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 space-y-6">
        <div className="flex items-center gap-3 border-b border-[var(--line)] pb-4">
          <Lock className="h-5 w-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-[var(--ink)]">
              Tetapkan kata sandi baru
            </h1>
            <p className="text-xs text-[var(--ink-muted)]">
              Undangan resmi akun Kasdapur.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-[var(--danger)] bg-[var(--danger-subtle)] p-3 text-xs text-[var(--danger)]"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="new-password"
              className="text-xs font-semibold text-[var(--ink)]"
            >
              Kata sandi baru <span className="text-[var(--danger)]" aria-hidden="true">*</span>
            </label>
            <div className="relative">
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-10 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 pr-12 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                placeholder="Minimal 12 karakter"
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

          <div className="space-y-1.5">
            <label
              htmlFor="confirm-password"
              className="text-xs font-semibold text-[var(--ink)]"
            >
              Konfirmasi kata sandi <span className="text-[var(--danger)]" aria-hidden="true">*</span>
            </label>
            <input
              id="confirm-password"
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="h-10 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
              placeholder="Ulangi kata sandi baru"
            />
          </div>

          <div className="rounded-md border border-[var(--line)] bg-[var(--surface-muted)] p-3 text-xs space-y-1.5">
            <div className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span>Standar keamanan kata sandi</span>
            </div>
            <ul className="space-y-1 text-[11px] text-[var(--ink-muted)] pl-5 list-disc">
              <li className={isLengthValid ? 'text-[var(--ok)] font-medium' : ''}>
                Panjang minimal 12 karakter
              </li>
              <li>
                Mengandung kombinasi huruf dan angka atau simbol
              </li>
              <li>
                Bukan kata sandi umum atau urutan angka sederhana (seperti 123456)
              </li>
            </ul>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[44px] w-full rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50"
          >
            {isLoading ? 'Menyimpan sandi...' : 'Simpan kata sandi dan lanjutkan'}
          </button>
        </form>
      </div>
    </main>
  );
}
