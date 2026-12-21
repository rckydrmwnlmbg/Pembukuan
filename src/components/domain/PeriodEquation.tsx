'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { formatRupiah } from '@/lib/format';

export interface PeriodEquationProps {
  kitchenId: string;
  periodStatus: 'open' | 'locked';
  openingBalance: bigint;
  totalIncoming: bigint;
  totalOutgoing: bigint;
  closingBalance: bigint;
  incomingCount?: number;
  outgoingCount?: number;
  periodStartDate?: string;
  lastTxDate?: string;
  draftCount?: number;
  variant?: 'full' | 'compact';
  onLockClick?: () => void;
  canLock?: boolean;
}

/**
 * Strip persamaan saldo periode (DESIGN.md 8.1).
 * Saldo awal + Dana masuk − Dana keluar = Saldo akhir.
 * Isolasi ketat per dapur; saldo hanya menghitung transaksi yang sudah diposting.
 */
export function PeriodEquation({
  kitchenId,
  periodStatus,
  openingBalance,
  totalIncoming,
  totalOutgoing,
  closingBalance,
  incomingCount = 0,
  outgoingCount = 0,
  periodStartDate = '1 Mar 2026',
  lastTxDate,
  draftCount = 0,
  variant = 'full',
  onLockClick,
  canLock = false,
}: PeriodEquationProps) {
  const isLocked = periodStatus === 'locked';

  if (variant === 'compact') {
    return (
      <div className="w-full bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3 text-xs">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[var(--ink-muted)]">
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--ink-subtle)]">Saldo awal:</span>
              <span className="font-medium tabular-nums text-[var(--ink)] whitespace-nowrap">
                {formatRupiah(openingBalance)}
              </span>
            </div>
            <span className="text-[var(--ink-subtle)] font-medium" aria-hidden="true">+</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--ink-subtle)]">Dana masuk:</span>
              <span className="font-medium tabular-nums text-[var(--ink)] whitespace-nowrap">
                +{formatRupiah(totalIncoming)}
              </span>
            </div>
            <span className="text-[var(--ink-subtle)] font-medium" aria-hidden="true">−</span>
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--ink-subtle)]">Dana keluar:</span>
              <span className="font-medium tabular-nums text-[var(--ink)] whitespace-nowrap">
                −{formatRupiah(totalOutgoing)}
              </span>
            </div>
            <span className="text-[var(--ink-subtle)] font-medium" aria-hidden="true">=</span>
            <div className="flex items-center gap-1.5 rounded-[4px] bg-[var(--accent-subtle)] px-2 py-0.5">
              <span className="font-medium text-[var(--ink)]">Saldo akhir:</span>
              <span
                className="tabular-nums font-semibold text-xs text-[var(--accent)] whitespace-nowrap"
                aria-live="polite"
              >
                {formatRupiah(closingBalance)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
            {draftCount > 0 && (
              <Link
                href={`/k/${kitchenId}/review`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-xs font-medium bg-[var(--warn-subtle)] text-[var(--warn)] border border-[var(--warn)] hover:opacity-90 transition-opacity whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                title={`${draftCount} draf belum dihitung ke saldo`}
              >
                <AlertTriangle className="w-3 h-3 text-[var(--warn)] shrink-0" aria-hidden="true" />
                <span>{draftCount} draf menunggu</span>
              </Link>
            )}

            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-xs font-medium border border-[var(--line)] bg-[var(--surface-muted)] text-[var(--ink-muted)] whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isLocked ? 'bg-[var(--ink-muted)]' : 'bg-[var(--ok)]'
                }`}
              />
              <span>{isLocked ? 'Terkunci' : 'Terbuka'}</span>
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[var(--surface)] border border-[var(--line)] rounded-lg overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 p-4 sm:p-5 text-left border-b border-[var(--line)] sm:border-r lg:border-b-0">
          <div className="text-xs font-medium text-[var(--ink-muted)]">Saldo awal</div>
          <div className="mt-1 text-base sm:text-lg xl:text-xl font-semibold tabular-nums text-[var(--ink)] whitespace-nowrap">
            {formatRupiah(openingBalance)}
          </div>
          <div className="mt-0.5 text-xs text-[var(--ink-subtle)]">{periodStartDate}</div>
        </div>

        <div className="min-w-0 p-4 sm:p-5 text-left border-b border-[var(--line)] lg:border-r lg:border-b-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Dana masuk</span>
            <span className="text-xs font-medium text-[var(--ink-subtle)]" aria-hidden="true">+</span>
          </div>
          <div className="mt-1 text-base sm:text-lg xl:text-xl font-semibold tabular-nums text-[var(--ink)] whitespace-nowrap">
            +{formatRupiah(totalIncoming)}
          </div>
          <div className="mt-0.5 text-xs text-[var(--ink-subtle)]">{incomingCount} transaksi</div>
        </div>

        <div className="min-w-0 p-4 sm:p-5 text-left border-b border-[var(--line)] sm:border-b-0 sm:border-r">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink-muted)]">Dana keluar</span>
            <span className="text-xs font-medium text-[var(--ink-subtle)]" aria-hidden="true">−</span>
          </div>
          <div className="mt-1 text-base sm:text-lg xl:text-xl font-semibold tabular-nums text-[var(--ink)] whitespace-nowrap">
            −{formatRupiah(totalOutgoing)}
          </div>
          <div className="mt-0.5 text-xs text-[var(--ink-subtle)]">{outgoingCount} transaksi</div>
        </div>

        <div className="min-w-0 p-4 sm:p-5 bg-[var(--accent-subtle)] text-left" aria-live="polite">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--ink)]">Saldo akhir</span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-medium border border-[var(--accent-line)] bg-[var(--surface)] text-[var(--ink-muted)] whitespace-nowrap">
              <span
                aria-hidden="true"
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isLocked ? 'bg-[var(--ink-muted)]' : 'bg-[var(--ok)]'
                }`}
              />
              <span>{isLocked ? 'Terkunci' : 'Terbuka'}</span>
            </span>
          </div>

          <div className="mt-1 text-base sm:text-lg xl:text-xl font-semibold tabular-nums text-[var(--accent)] whitespace-nowrap transition-colors duration-200">
            {formatRupiah(closingBalance)}
          </div>

          <div className="mt-0.5 flex items-center justify-between text-xs text-[var(--ink-muted)]">
            <span>{lastTxDate ? `per ${lastTxDate}` : 'akhir periode'}</span>
            {!isLocked && canLock && onLockClick && (
              <button
                type="button"
                onClick={onLockClick}
                className="text-xs font-medium text-[var(--accent)] hover:underline ml-2 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                Kunci
              </button>
            )}
          </div>
        </div>
      </div>

      {draftCount > 0 && (
        <div className="border-t border-[var(--line)] border-l-2 border-l-[var(--warn)] bg-[var(--warn-subtle)] px-4 py-2.5 text-xs text-[var(--ink)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0" aria-hidden="true" />
            <span>
              <strong>{draftCount} draf bukti transfer</strong> belum diposting ke saldo.
            </span>
          </div>
          <Link
            href={`/k/${kitchenId}/review`}
            className="font-semibold text-[var(--accent)] underline hover:opacity-80 whitespace-nowrap rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
          >
            Review draf
          </Link>
        </div>
      )}
    </div>
  );
}
