'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Upload,
  AlertCircle,
  Settings,
  Plus,
  BookOpen,
} from 'lucide-react';
import { formatRupiah } from '@/lib/format';
import type { DemoKitchen } from '@/lib/demo-data';
import type { PeriodBalanceSummary } from '@/lib/ledger-math';
import { AddKitchenModal } from '@/components/domain/AddKitchenModal';

export interface DashboardKitchenItem extends Omit<DemoKitchen, 'entries'> {
  summary: PeriodBalanceSummary;
  currentUserRole?: 'admin' | 'maker' | 'approver' | 'viewer';
}

export interface DashboardSummaryProps {
  kitchens: readonly DashboardKitchenItem[];
  selectedPeriodLabel?: string;
  canCreateKitchen?: boolean;
  canUploadPrimary?: boolean;
}

/**
 * Dasbor Ringkasan Pembukuan (DESIGN.md 8.2 & PRD F10).
 * Saldo tiap dapur dihitung terpisah tanpa total gabungan lintas dapur.
 */
export function DashboardSummary({
  kitchens,
  selectedPeriodLabel = 'Maret 2026',
  canCreateKitchen = true,
  canUploadPrimary = true,
}: DashboardSummaryProps) {
  const router = useRouter();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const actionItems: Array<{
    id: string;
    kitchenId: string;
    kitchenName: string;
    label: string;
    actionUrl: string;
    actionLabel: string;
    tone: 'warning' | 'info';
  }> = [];

  for (const k of kitchens) {
    if (k.pendingDraftCount > 0) {
      actionItems.push({
        id: `draft-${k.id}`,
        kitchenId: k.id,
        kitchenName: k.name,
        label: `${k.pendingDraftCount} draf menunggu review`,
        actionUrl: `/k/${k.id}/review`,
        actionLabel: 'Buka',
        tone: 'warning',
      });
    }
    if (k.needsManualCount > 0) {
      actionItems.push({
        id: `manual-${k.id}`,
        kitchenId: k.id,
        kitchenName: k.name,
        label: `${k.needsManualCount} berkas perlu input manual`,
        actionUrl: `/k/${k.id}/review`,
        actionLabel: 'Buka',
        tone: 'warning',
      });
    }
    if (k.periodStatus === 'open' && k.month === 2) {
      actionItems.push({
        id: `period-${k.id}`,
        kitchenId: k.id,
        kitchenName: k.name,
        label: 'Periode Februari 2026 belum dikunci',
        actionUrl: `/k/${k.id}/settings`,
        actionLabel: 'Buka',
        tone: 'info',
      });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--ink)]">
            Ringkasan dapur
          </h1>
          <p className="mt-1 text-xs text-[var(--ink-muted)]">
            Setiap dapur memiliki buku kas dan saldo terpisah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 px-1 text-xs text-[var(--ink-muted)]">
            <span>Periode:</span>
            <span className="font-medium text-[var(--ink)]">{selectedPeriodLabel}</span>
          </div>

          {canCreateKitchen && (
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              Tambah dapur
            </button>
          )}

          {canUploadPrimary && kitchens[0] && (
            <Link
              href={`/k/${kitchens[0].id}/review`}
              className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--accent)] text-xs font-medium text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Unggah bukti transfer
            </Link>
          )}
        </div>
      </div>

      <section
        aria-labelledby="perlu-tindakan-heading"
        className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden"
      >
        <div className="px-4 py-2.5 bg-[var(--surface-muted)] border-b border-[var(--line)] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[var(--warn)] shrink-0" aria-hidden="true" />
          <h2
            id="perlu-tindakan-heading"
            className="text-xs font-semibold text-[var(--ink)]"
          >
            Perlu tindakan
          </h2>
        </div>

        {actionItems.length === 0 ? (
          <div className="p-4 text-xs text-[var(--ink-muted)] text-center">
            Semua dapur dalam keadaan mutakhir. Tidak ada draf yang menunggu review.
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {actionItems.map((item) => (
              <li
                key={item.id}
                className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs hover:bg-[var(--surface-muted)] transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 min-w-0">
                  <span className="font-medium text-[var(--ink)] sm:w-48 shrink-0 truncate">
                    {item.kitchenName}
                  </span>
                  <span className="text-[var(--ink-muted)]">{item.label}</span>
                </div>
                <Link
                  href={item.actionUrl}
                  className="inline-flex min-h-[44px] sm:min-h-0 items-center px-3 py-1 rounded border border-[var(--line)] bg-[var(--surface)] font-medium text-xs text-[var(--accent)] hover:bg-[var(--accent-subtle)] shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  <span>{item.actionLabel}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section
        aria-labelledby="dapur-table-heading"
        className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden"
      >
        <div className="px-4 py-2.5 bg-[var(--surface-muted)] border-b border-[var(--line)] flex items-center justify-between gap-2">
          <h2
            id="dapur-table-heading"
            className="text-xs font-semibold text-[var(--ink)]"
          >
            Daftar dapur ({kitchens.length})
          </h2>
          <span className="text-[11px] text-[var(--ink-muted)]">
            Klik baris untuk membuka buku kas
          </span>
        </div>

        {kitchens.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-xs text-[var(--ink-muted)]">
              Belum ada dapur yang terdaftar. Buat dapur pertama Anda untuk mulai mencatat buku kas.
            </p>
            {canCreateKitchen && (
              <button
                type="button"
                onClick={() => setIsAddModalOpen(true)}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--accent)] text-xs font-medium text-white hover:bg-[var(--accent-hover)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Tambah dapur pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--ink-muted)] bg-[var(--surface-muted)] font-medium">
                  <th scope="col" className="py-2.5 px-4">Dapur</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Saldo akhir</th>
                  <th scope="col" className="py-2.5 px-4 text-center">Menunggu review</th>
                  <th scope="col" className="py-2.5 px-4">Terakhir diunggah</th>
                  <th scope="col" className="py-2.5 px-4">Status periode</th>
                  <th scope="col" className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {kitchens.map((k) => {
                  const isLocked = k.periodStatus === 'locked';
                  const totalPending = k.pendingDraftCount + k.needsManualCount;

                  return (
                    <tr
                      key={k.id}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).closest('a, button')) return;
                        router.push(`/k/${k.id}/ledger`);
                      }}
                      className="hover:bg-[var(--surface-muted)] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4">
                        <Link
                          href={`/k/${k.id}/ledger`}
                          className="font-semibold text-[var(--ink)] hover:text-[var(--accent)] hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                        >
                          {k.name}
                        </Link>
                        <div className="text-[11px] text-[var(--ink-muted)]">
                          <span>{k.code}</span>
                          <span>, PJ: {k.pjName}</span>
                          <span>, Rekening {k.bankCode} ****{k.accountNoLast4}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-xs text-[var(--ink)]">
                        {formatRupiah(k.summary.closingBalance)}
                      </td>

                      <td className="py-3 px-4 text-center">
                        {totalPending > 0 ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-medium bg-[var(--warn-subtle)] text-[var(--warn)] border border-[var(--warn)]">
                            {totalPending} draf
                          </span>
                        ) : (
                          <span className="text-[var(--ink-subtle)]">0</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-[var(--ink-muted)] tabular-nums">
                        {k.lastUploadDate}
                      </td>

                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-medium border border-[var(--line)] bg-[var(--surface)] text-[var(--ink-muted)]">
                          <span
                            aria-hidden="true"
                            className={`inline-block w-1.5 h-1.5 rounded-full ${
                              isLocked ? 'bg-[var(--ink-muted)]' : 'bg-[var(--ok)]'
                            }`}
                          />
                          <span>{isLocked ? 'Terkunci' : 'Terbuka'}</span>
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/k/${k.id}/settings`}
                            aria-label={`Pengaturan ${k.name}`}
                            title={`Pengaturan ${k.name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center p-1.5 rounded-md text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--line)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                          >
                            <Settings className="w-4 h-4" aria-hidden="true" />
                          </Link>
                          <Link
                            href={`/k/${k.id}/ledger`}
                            className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 px-3 py-1 rounded-md bg-[var(--surface)] border border-[var(--line-strong)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                          >
                            <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                            <span>Buka buku kas</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-3 bg-[var(--surface-muted)] text-[11px] text-[var(--ink-muted)] border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
          <span>
            Buku kas dan saldo terisolasi per dapur (tidak ada penjumlahan saldo lintas dapur).
          </span>
          <span className="font-medium">{kitchens.length} dapur terdaftar</span>
        </div>
      </section>

      <AddKitchenModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </div>
  );
}
