'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatTimestampWib } from '@/lib/format';

interface AuditRecord {
  id: string;
  kitchenId: string;
  actorId: string;
  action: string;
  entity: string;
  entityId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown>;
  createdAt: string;
}

interface KitchenInfo {
  id: string;
  name: string;
  code: string;
}

function getActionBadge(action: string) {
  switch (action) {
    case 'periods.lock':
      return {
        label: 'Kunci Periode',
        className: 'bg-[var(--surface-muted)] text-[var(--ink)] border-[var(--line)]',
      };
    case 'periods.reopen':
      return {
        label: 'Buka Periode',
        className: 'bg-[var(--warn-subtle)] text-[var(--warn)] border-[var(--warn)]',
      };
    case 'periods.insert':
      return {
        label: 'Periode Baru',
        className: 'bg-[var(--accent-subtle)] text-[var(--accent)] border-[var(--accent-line)]',
      };
    case 'kitchens.update':
      return {
        label: 'Ubah Pengaturan',
        className: 'bg-[var(--surface-muted)] text-[var(--ink)] border-[var(--line)]',
      };
    case 'transactions.void':
      return {
        label: 'Batal (Void)',
        className: 'bg-[var(--danger-subtle)] text-[var(--danger)] border-[var(--danger)]',
      };
    case 'transactions.insert':
      return {
        label: 'Tambah Transaksi',
        className: 'bg-[var(--ok-subtle)] text-[var(--ok)] border-[var(--ok)]',
      };
    case 'transactions.update':
      return {
        label: 'Ubah Transaksi',
        className: 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]',
      };
    default:
      return {
        label: action,
        className: 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--line)]',
      };
  }
}

export default function KitchenAuditPage({
  params,
}: {
  params: Promise<{ kitchenId: string }>;
}) {
  const { kitchenId } = use(params);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [kitchen, setKitchen] = useState<KitchenInfo | null>(null);
  const [logs, setLogs] = useState<AuditRecord[]>([]);

  useEffect(() => {
    async function fetchAuditLogs() {
      try {
        setLoading(true);
        setErrorMsg(null);

        const [kitchenRes, auditRes] = await Promise.all([
          fetch(`/api/k/${kitchenId}/settings`),
          fetch(`/api/k/${kitchenId}/audit`),
        ]);

        if (!kitchenRes.ok) {
          throw new Error('Gagal memuat informasi dapur.');
        }

        const kData = await kitchenRes.json();
        setKitchen({ id: kData.id, name: kData.name, code: kData.code });

        if (!auditRes.ok) {
          throw new Error('Gagal memuat catatan audit log.');
        }

        const aData = await auditRes.json();
        setLogs(aData.logs ?? []);
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Terjadi galat');
      } finally {
        setLoading(false);
      }
    }

    void fetchAuditLogs();
  }, [kitchenId]);

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-6"
      >
        <span className="sr-only">Memuat riwayat perubahan...</span>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-6 w-64" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-32" />
          </div>
        </div>
        <Skeleton className="h-4 w-full max-w-2xl" />
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="grid grid-cols-5 gap-3">
              <Skeleton className="h-4 col-span-1" />
              <Skeleton className="h-4 col-span-1" />
              <Skeleton className="h-4 col-span-1" />
              <Skeleton className="h-4 col-span-1" />
              <Skeleton className="h-4 col-span-1" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Navigasi atas & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[var(--ink-muted)] mb-1">
            <span>Kasdapur</span>
            <span className="mx-1.5 text-[var(--line-strong)]">/</span>
            <span className="font-medium text-[var(--ink)]">{kitchen?.name}</span>
            <span className="mx-1.5 text-[var(--line-strong)]">/</span>
            <span>Riwayat Perubahan</span>
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
              Riwayat Perubahan (Audit Log)
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border border-[var(--line)] bg-[var(--surface-muted)] text-[var(--ink-muted)]">
              {kitchen?.code}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/k/${kitchenId}/ledger`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Kembali ke Buku Kas
          </Link>
          <Link
            href={`/k/${kitchenId}/settings`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
          >
            Pengaturan Dapur
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="p-3.5 rounded-md bg-[var(--danger-subtle)] border border-[var(--danger)] text-xs text-[var(--danger)]"
        >
          {errorMsg}
        </div>
      )}

      {/* Header Keterangan */}
      <div className="border-b border-[var(--line)] pb-2">
        <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
          Catatan permanen append-only untuk setiap aksi penulisan, kunci periode,
          dan pembatalan pada dapur {kitchen?.name}. Tidak dapat diubah atau dihapus.
        </p>
      </div>

      {/* Tabel Jejak Audit */}
      <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg overflow-hidden shadow-2xs">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--ink-muted)]">
            Belum ada riwayat aktivitas yang tercatat untuk dapur ini.
          </div>
        ) : (
          <>
            <div className="md:hidden divide-y divide-[var(--line)]">
              {logs.map((log) => {
                const badge = getActionBadge(log.action);
                return (
                  <div key={log.id} className="p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--ink-muted)]">
                        {formatTimestampWib(log.createdAt)}
                      </span>
                    </div>
                    <div className="text-[var(--ink)]">
                      {log.action === 'periods.reopen' && (
                        <span className="font-medium text-[var(--warn)]">
                          Alasan: {String(log.after.reason || '-')}
                        </span>
                      )}
                      {log.action === 'periods.lock' && (
                        <span>
                          Kunci periode dengan saldo akhir Rp{' '}
                          {String(log.after.closingBalance || '-')}
                        </span>
                      )}
                      {log.action === 'kitchens.update' && (
                        <span>
                          Pembaruan profil: {String(log.after.name || '')} (
                          {String(log.after.code || '')})
                        </span>
                      )}
                      {log.action === 'transactions.void' && (
                        <span>
                          Batal: {String(log.after.description || '')} (
                          {String(log.after.note || 'Dibatalkan')})
                        </span>
                      )}
                      {log.action === 'transactions.insert' && (
                        <span>
                          Input: {String(log.after.description || '')}
                        </span>
                      )}
                      {log.action === 'transactions.update' && (
                        <span>
                          Ubah: {String(log.after.description || '')}
                        </span>
                      )}
                      {!['periods.reopen', 'periods.lock', 'kitchens.update', 'transactions.void', 'transactions.insert', 'transactions.update'].includes(log.action) && (
                        <span className="text-[var(--ink-muted)] font-mono text-[11px] break-all">
                          {JSON.stringify(log.after)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)] font-mono pt-1">
                      <span>Entitas: {log.entity}</span>
                      <span>Aktor: {log.actorId ? log.actorId.slice(0, 8) : 'sistem'}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--line)] bg-[var(--surface-muted)] text-[var(--ink-muted)] font-medium">
                    <th scope="col" className="py-2.5 px-4 w-36">Waktu (WIB)</th>
                    <th scope="col" className="py-2.5 px-4 w-32">Aksi</th>
                    <th scope="col" className="py-2.5 px-4 w-28">Entitas</th>
                    <th scope="col" className="py-2.5 px-4">Ringkasan Perubahan</th>
                    <th scope="col" className="py-2.5 px-4 w-24 text-right">Aktor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {logs.map((log) => {
                    const badge = getActionBadge(log.action);
                    return (
                      <tr
                        key={log.id}
                        className="hover:bg-[var(--surface-muted)] transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--ink-muted)] whitespace-nowrap">
                          {formatTimestampWib(log.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-[var(--ink-muted)]">
                          {log.entity}
                        </td>
                        <td className="py-3 px-4 text-[var(--ink)]">
                          {log.action === 'periods.reopen' && (
                            <span className="font-medium text-[var(--warn)]">
                              Alasan: {String(log.after.reason || '-')}
                            </span>
                          )}
                          {log.action === 'periods.lock' && (
                            <span>
                              Kunci periode dengan saldo akhir Rp{' '}
                              {String(log.after.closingBalance || '-')}
                            </span>
                          )}
                          {log.action === 'kitchens.update' && (
                            <span>
                              Pembaruan profil: {String(log.after.name || '')} (
                              {String(log.after.code || '')})
                            </span>
                          )}
                          {log.action === 'transactions.void' && (
                            <span>
                              Batal: {String(log.after.description || '')} (
                              {String(log.after.note || 'Dibatalkan')})
                            </span>
                          )}
                          {log.action === 'transactions.insert' && (
                            <span>
                              Input: {String(log.after.description || '')}
                            </span>
                          )}
                          {log.action === 'transactions.update' && (
                            <span>
                              Ubah: {String(log.after.description || '')}
                            </span>
                          )}
                          {!['periods.reopen', 'periods.lock', 'kitchens.update', 'transactions.void', 'transactions.insert', 'transactions.update'].includes(log.action) && (
                            <span className="text-[var(--ink-muted)] font-mono text-[11px]">
                              {JSON.stringify(log.after)}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-[11px] text-[var(--ink-muted)]">
                          {log.actorId ? log.actorId.slice(0, 8) : 'sistem'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <div className="flex items-center gap-2 text-xs text-[var(--ink-muted)] pt-2">
        <ShieldAlert className="w-4 h-4 text-[var(--ink-subtle)] shrink-0" aria-hidden="true" />
        <span>
          Jejak audit ini dilindungi mekanisme basis data agar bersifat permanen (append-only). Catatan tidak dapat diubah atau dihapus.
        </span>
      </div>
    </div>
  );
}
