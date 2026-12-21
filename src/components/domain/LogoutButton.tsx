'use client';

import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { clearSessionAction } from '@/server/auth/actions';

export function LogoutButton() {
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    try {
      await clearSessionAction();
    } catch {
      // Abaikan galat jaringan saat keluar agar sesi lokal tetap dibersihkan
    }
    document.cookie = 'kasdapur_session=; path=/; max-age=0';
    window.location.href = '/login';
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      aria-label="Keluar dari sesi ini"
      title="Keluar dari sesi ini"
      className="inline-flex min-h-[44px] min-w-[44px] md:min-h-0 md:min-w-0 md:h-8 md:w-8 xl:h-auto xl:w-auto items-center justify-center text-xs text-[var(--ink-muted)] hover:text-[var(--ink)] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] rounded px-2 py-1 md:p-0 xl:px-2 xl:py-1 border border-[var(--line-strong)] hover:bg-[var(--surface)]"
    >
      <LogOut className="h-4 w-4 shrink-0 md:block xl:hidden" aria-hidden="true" />
      <span className="md:sr-only xl:not-sr-only">
        {loading ? 'Keluar...' : 'Keluar'}
      </span>
    </button>
  );
}
