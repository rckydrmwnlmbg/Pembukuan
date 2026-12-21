'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import {
  Lock,
  Unlock,
  AlertTriangle,
  History,
  Save,
  CheckCircle2,
  Calendar,
  Users,
  UserPlus,
  Trash2,
  KeyRound,
} from 'lucide-react';
import { PeriodEquation } from '@/components/domain/PeriodEquation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatRupiahNumber, formatPeriodLabel } from '@/lib/format';
import { ROLE_OPTIONS } from '@/lib/roles';

interface KitchenSettingsData {
  id: string;
  name: string;
  code: string;
  pjName: string;
  bankCode: string;
  accountNoLast4: string;
  adminFeeDefault: string;
  openingBalance: string;
  periodId: string;
  year: number;
  month: number;
  periodStatus: 'open' | 'locked';
  nextPeriodOpeningBalance: string | null;
  pendingDraftCount: number;
  needsManualCount: number;
  currentUserRole?: 'admin' | 'maker' | 'approver' | 'viewer';
}

interface KitchenSummaryData {
  openingBalance: string;
  totalIncoming: string;
  totalOutgoing: string;
  closingBalance: string;
  incomingCount: number;
  outgoingCount: number;
}

interface KitchenMemberItem {
  userId: string;
  email: string;
  role: 'admin' | 'maker' | 'approver' | 'viewer';
  createdAt: string;
}

export default function KitchenSettingsPage({
  params,
}: {
  params: Promise<{ kitchenId: string }>;
}) {
  const { kitchenId } = use(params);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [settings, setSettings] = useState<KitchenSettingsData | null>(null);
  const [summary, setSummary] = useState<KitchenSummaryData>({
    openingBalance: '0',
    totalIncoming: '0',
    totalOutgoing: '0',
    closingBalance: '0',
    incomingCount: 0,
    outgoingCount: 0,
  });

  // Member management states
  const [members, setMembers] = useState<KitchenMemberItem[]>([]);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<
    'admin' | 'maker' | 'approver' | 'viewer'
  >('admin');
  const [memberLoading, setMemberLoading] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberSuccess, setMemberSuccess] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [pjName, setPjName] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [newAccountNo, setNewAccountNo] = useState('');
  const [adminFeeDefault, setAdminFeeDefault] = useState('6500');
  const [initialOpeningBalance, setInitialOpeningBalance] = useState('');
  const [periodYear, setPeriodYear] = useState(2026);
  const [periodMonth, setPeriodMonth] = useState(10);

  // Modals for period lock/unlock
  const [showLockModal, setShowLockModal] = useState(false);
  const [forceLockDrafts, setForceLockDrafts] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Modal Pemulihan MFA Perangkat Hilang
  const [showMfaResetModal, setShowMfaResetModal] = useState(false);
  const [targetMemberForMfa, setTargetMemberForMfa] =
    useState<KitchenMemberItem | null>(null);
  const [mfaResetReason, setMfaResetReason] = useState('');
  const [mfaResetLoading, setMfaResetLoading] = useState(false);

  const fetchMembers = React.useCallback(async () => {
    try {
      const res = await fetch(`/api/k/${kitchenId}/members`);
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
      }
    } catch {
      // Abaikan kegagalan jaringan saat memuat daftar anggota
    }
  }, [kitchenId]);

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemberEmail.trim()) return;
    setMemberLoading(true);
    setMemberError(null);
    setMemberSuccess(null);
    try {
      const res = await fetch(`/api/k/${kitchenId}/members`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: newMemberEmail.trim(),
          role: newMemberRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error?.message || data.error || 'Gagal menambahkan anggota.',
        );
      }
      setMemberSuccess(data.message || 'Anggota berhasil ditambahkan.');
      setNewMemberEmail('');
      await fetchMembers();
    } catch (err: unknown) {
      setMemberError(err instanceof Error ? err.message : 'Terjadi galat.');
    } finally {
      setMemberLoading(false);
    }
  }

  async function handleUpdateMemberRole(
    userId: string,
    role: 'admin' | 'maker' | 'approver' | 'viewer',
  ) {
    try {
      const res = await fetch(`/api/k/${kitchenId}/members`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role }),
      });
      if (res.ok) {
        await fetchMembers();
      }
    } catch {
      // Abaikan kegagalan jaringan saat memperbarui peran anggota
    }
  }

  async function handleDeleteMember(userId: string, email: string) {
    if (
      !confirm(
        `Apakah Anda yakin ingin mencabut akses ${email} dari dapur ini?`,
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/k/${kitchenId}/members`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error?.message || data.error || 'Gagal menghapus anggota.');
      } else {
        await fetchMembers();
      }
    } catch {
      // Abaikan kegagalan jaringan saat menghapus anggota
    }
  }

  async function handleMfaReset() {
    if (!targetMemberForMfa || mfaResetReason.trim().length < 10) return;
    try {
      setMfaResetLoading(true);
      setMemberError(null);
      setMemberSuccess(null);

      const res = await fetch(
        `/api/k/${kitchenId}/members/${targetMemberForMfa.userId}/mfa-reset`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: mfaResetReason.trim() }),
        },
      );

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Gagal mereset MFA pengguna.');
      }

      setShowMfaResetModal(false);
      setMfaResetReason('');
      setTargetMemberForMfa(null);
      setMemberSuccess(
        `Faktor autentikasi MFA untuk ${targetMemberForMfa.email} berhasil direset. Pengguna akan diminta mendaftar ulang saat login berikutnya.`,
      );
    } catch (err: unknown) {
      setMemberError(
        err instanceof Error ? err.message : 'Gagal mereset MFA pengguna.',
      );
    } finally {
      setMfaResetLoading(false);
    }
  }

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        setErrorMsg(null);

        const [setRes, legRes] = await Promise.all([
          fetch(`/api/k/${kitchenId}/settings`),
          fetch(`/api/k/${kitchenId}/transactions?limit=1`),
        ]);

        if (!setRes.ok) {
          throw new Error('Gagal memuat pengaturan dapur.');
        }

        const setData: KitchenSettingsData = await setRes.json();
        setSettings(setData);
        setName(setData.name);
        setCode(setData.code);
        setPjName(setData.pjName);
        setBankCode(setData.bankCode);
        setAdminFeeDefault(setData.adminFeeDefault);
        setInitialOpeningBalance(setData.openingBalance);
        setPeriodYear(setData.year);
        setPeriodMonth(setData.month);

        if (setData.currentUserRole === 'admin') {
          await fetchMembers();
        }

        if (legRes.ok) {
          const legData = await legRes.json();
          setSummary({
            openingBalance: legData.summary.openingBalance,
            totalIncoming: legData.summary.totalIncoming,
            totalOutgoing: legData.summary.totalOutgoing,
            closingBalance: legData.summary.closingBalance,
            incomingCount: legData.incomingCount ?? 2,
            outgoingCount: legData.outgoingCount ?? (legData.totalRows ?? 115),
          });
        }
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Terjadi galat');
      } finally {
        setLoading(false);
      }
    }

    void fetchData();
  }, [kitchenId, fetchMembers]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;

    try {
      setSaving(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const payload: Record<string, unknown> = {
        name,
        code,
        pjName,
        bankCode,
        adminFeeDefault,
      };

      if (newAccountNo.trim()) {
        payload.accountNo = newAccountNo.trim();
      } else {
        payload.accountNo = `99908800${settings.accountNoLast4}`;
      }

      if (initialOpeningBalance.trim()) {
        payload.initialOpeningBalance = initialOpeningBalance.replace(/\D/g, '');
      }

      if (!isLocked) {
        payload.year = Number(periodYear);
        payload.month = Number(periodMonth);
      }

      const res = await fetch(`/api/k/${kitchenId}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Gagal menyimpan pengaturan');
      }

      setSettings((prev) => (prev ? { ...prev, ...resJson } : resJson));
      setInitialOpeningBalance(resJson.openingBalance ?? initialOpeningBalance);
      setSummary((prev) => {
        const newOpening = BigInt(resJson.openingBalance ?? '0');
        const inc = BigInt(prev.totalIncoming);
        const out = BigInt(prev.totalOutgoing);
        return {
          ...prev,
          openingBalance: resJson.openingBalance ?? prev.openingBalance,
          closingBalance: (newOpening + inc - out).toString(),
        };
      });
      setNewAccountNo('');
      setSuccessMsg('Pengaturan dapur dan saldo awal berhasil disimpan.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  }

  async function handleLockPeriod() {
    if (!settings) return;
    try {
      setActionLoading(true);
      setErrorMsg(null);

      const res = await fetch(
        `/api/k/${kitchenId}/periods/${settings.periodId}/lock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ forceWithUnpostedDrafts: forceLockDrafts }),
        },
      );

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Gagal mengunci periode.');
      }

      setSettings((prev) =>
        prev
          ? {
              ...prev,
              periodStatus: 'locked',
              nextPeriodOpeningBalance: resJson.nextPeriodOpeningBalance,
            }
          : null,
      );
      setShowLockModal(false);
      setSuccessMsg(
        'Periode berhasil dikunci. Saldo akhir ditetapkan sebagai saldo awal periode berikutnya.',
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengunci periode');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleUnlockPeriod() {
    if (!settings) return;
    try {
      setActionLoading(true);
      setErrorMsg(null);

      const res = await fetch(
        `/api/k/${kitchenId}/periods/${settings.periodId}/unlock`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: unlockReason }),
        },
      );

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Gagal membuka kembali periode.');
      }

      setSettings((prev) =>
        prev
          ? {
              ...prev,
              periodStatus: 'open',
              nextPeriodOpeningBalance: null,
            }
          : null,
      );
      setShowUnlockModal(false);
      setUnlockReason('');
      setSuccessMsg('Periode berhasil dibuka kembali oleh admin.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuka kembali periode',
      );
    } finally {
      setActionLoading(false);
    }
  }

  async function handleTransitionPeriod() {
    if (!settings) return;
    if (
      !confirm(
        'Buat periode berikutnya otomatis dari saldo akhir periode yang terkunci?',
      )
    ) {
      return;
    }

    try {
      setActionLoading(true);
      setErrorMsg(null);

      const res = await fetch(`/api/k/${kitchenId}/periods/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Gagal melanjutkan ke periode baru.');
      }

      setSettings((prev) =>
        prev
          ? {
              ...prev,
              periodId: resJson.periodId,
              year: resJson.year,
              month: resJson.month,
              openingBalance: resJson.openingBalance,
              periodStatus: 'open',
              nextPeriodOpeningBalance: null,
              pendingDraftCount: 0,
              needsManualCount: 0,
            }
          : null,
      );
      setSuccessMsg(
        `Periode baru (${resJson.month}/${resJson.year}) berhasil dibuat dengan saldo awal Rp ${formatRupiahNumber(BigInt(resJson.openingBalance))}.`,
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal melanjutkan periode',
      );
    } finally {
      setActionLoading(false);
    }
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-6"
      >
        <span className="sr-only">Memuat pengaturan dapur...</span>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-3 w-48" />
            <Skeleton className="h-6 w-64" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-44 w-full rounded-lg" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="min-h-screen bg-[var(--canvas)] p-6">
        <div className="mx-auto max-w-4xl p-6 bg-[var(--surface)] border border-[var(--line)] rounded-lg text-center">
          <p className="text-[var(--danger)]">Dapur tidak ditemukan.</p>
          <Link
            href="/"
            className="mt-4 inline-block text-sm text-[var(--accent)] underline"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  const currentUserRole = settings.currentUserRole ?? 'viewer';
  const isAdmin = currentUserRole === 'admin';
  const canOperate = currentUserRole === 'admin' || currentUserRole === 'maker';
  const isLocked = settings.periodStatus === 'locked';
  const totalDrafts = settings.pendingDraftCount + settings.needsManualCount;

  return (
    <div className="space-y-6">
      {/* Navigasi atas & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[var(--ink-muted)] mb-1">
            <span>Kasdapur</span>
            <span className="mx-1.5 text-[var(--line-strong)]">/</span>
            <span className="font-medium text-[var(--ink)]">{settings.name}</span>
            <span className="mx-1.5 text-[var(--line-strong)]">/</span>
            <span>Pengaturan Dapur</span>
          </div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
              Pengaturan {settings.name}
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border border-[var(--line)] bg-[var(--surface-muted)] text-[var(--ink-muted)]">
              {settings.code}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`/k/${kitchenId}/audit`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
          >
            <History className="w-3.5 h-3.5" aria-hidden="true" />
            Riwayat Perubahan
          </Link>
          <Link
            href={`/k/${kitchenId}/ledger`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--accent)] text-xs font-medium text-[var(--ink-on-accent)] hover:opacity-90 transition-opacity"
          >
            Buku Kas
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
        {successMsg && (
          <div className="p-3.5 rounded-md bg-[var(--ok-subtle)] border border-[var(--ok)] text-xs text-[var(--ok)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        <div>
          <h2 className="text-sm font-semibold text-[var(--ink)] mb-2">
            Status Saldo Periode
          </h2>
          <PeriodEquation
            kitchenId={kitchenId}
            periodStatus={settings.periodStatus}
            openingBalance={BigInt(summary.openingBalance)}
            totalIncoming={BigInt(summary.totalIncoming)}
            totalOutgoing={BigInt(summary.totalOutgoing)}
            closingBalance={BigInt(summary.closingBalance)}
            incomingCount={summary.incomingCount}
            outgoingCount={summary.outgoingCount}
            periodStartDate={`1 ${formatPeriodLabel(settings.year, settings.month)}`}
            lastTxDate={`28 ${formatPeriodLabel(settings.year, settings.month)}`}
            draftCount={totalDrafts}
            variant="full"
            canLock={!isLocked && canOperate}
            onLockClick={() => setShowLockModal(true)}
          />
        </div>

        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--ink)]">
                Tutup Buku & Perpindahan Periode ({formatPeriodLabel(settings.year, settings.month)})
              </h3>
              <p className="text-xs text-[var(--ink-muted)]">
                Alur tutup buku resmi: Kunci transaksi periode ini, lalu bawa saldo akhir menjadi saldo awal periode berikutnya secara otomatis.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border ${
                isLocked
                  ? 'bg-[var(--surface-muted)] text-[var(--ink-muted)] border-[var(--line)]'
                  : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'
              }`}
            >
              {isLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Periode Terkunci</span>
                </>
              ) : (
                <>
                  <Unlock className="w-3.5 h-3.5 text-[var(--ink-subtle)]" aria-hidden="true" />
                  <span>Periode Terbuka</span>
                </>
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {!isLocked ? (
              <div className="space-y-3 w-full">
                <div className="rounded-lg border border-[var(--line-subtle)] bg-[var(--surface-muted)] p-3 text-xs text-[var(--ink-muted)] space-y-1">
                  <p className="font-semibold text-[var(--ink)]">Tahapan Perpindahan Periode (Tutup Buku):</p>
                  <p>1. <strong>Kunci Periode</strong>: Setelah semua transaksi bulan ini selesai dicatat, kunci periode agar data tidak berubah.</p>
                  <p>2. <strong>Buka Periode Berikutnya</strong>: Sistem akan membawa Saldo Akhir saat ini (<strong>Rp {formatRupiahNumber(BigInt(summary.closingBalance))}</strong>) menjadi Saldo Awal bulan berikutnya otomatis.</p>
                </div>
                {canOperate && (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setShowLockModal(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--surface)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
                    >
                      <Lock className="w-3.5 h-3.5 text-[var(--warn)]" aria-hidden="true" />
                      Kunci Periode Ini & Siapkan Transisi
                    </button>
                    <Link
                      href={`/k/${kitchenId}/ledger`}
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)] hover:underline"
                    >
                      Atau buka periode baru langsung dari menu Buku Kas
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 w-full">
                <p className="text-xs text-[var(--ink-muted)]">
                  Periode ini sudah dikunci. Transaksi tidak dapat diubah di
                  database. Saldo akhir sebesar{' '}
                  <strong className="text-[var(--ink)]">
                    Rp{' '}
                    {formatRupiahNumber(
                      BigInt(
                        settings.nextPeriodOpeningBalance ??
                          summary.closingBalance,
                      ),
                    )}
                  </strong>{' '}
                  siap terbawa ke periode berikutnya.
                </p>

                {(canOperate || isAdmin) && (
                  <div className="flex flex-wrap items-center gap-3">
                    {canOperate && (
                      <button
                        type="button"
                        onClick={handleTransitionPeriod}
                        disabled={actionLoading}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:opacity-90 disabled:opacity-50 transition-opacity"
                      >
                        <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                        Buka Periode Baru ({settings.month === 12 ? 1 : settings.month + 1}/{settings.month === 12 ? settings.year + 1 : settings.year})
                      </button>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowUnlockModal(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--surface)] text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
                      >
                        <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                        Buka Kembali (Khusus Admin)
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <form
          onSubmit={handleSaveSettings}
          className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-5 space-y-4"
        >
          <div className="border-b border-[var(--line)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--ink)]">
              Informasi Rekening & Dapur
            </h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Satu dapur memiliki tepat satu nomor rekening bank yang
              terenkripsi secara aman.
            </p>
            {!isAdmin && (
              <p className="mt-2 rounded-md border border-[var(--line)] bg-[var(--surface-muted)] px-3 py-2 text-xs text-[var(--ink-muted)]">
                Mode baca saja. Hanya Admin (Penuh) yang dapat mengubah pengaturan dapur.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-name"
                className="font-medium text-[var(--ink-muted)]"
              >
                Nama Dapur (SPPG)
              </label>
              <input
                id="kitchen-name"
                type="text"
                required
                disabled={!isAdmin}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-code"
                className="font-medium text-[var(--ink-muted)]"
              >
                Kode Dapur (Unik)
              </label>
              <input
                id="kitchen-code"
                type="text"
                required
                disabled={!isAdmin}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-pj"
                className="font-medium text-[var(--ink-muted)]"
              >
                Penanggung Jawab (PJ)
              </label>
              <input
                id="kitchen-pj"
                type="text"
                required
                disabled={!isAdmin}
                value={pjName}
                onChange={(e) => setPjName(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-bank-code"
                className="font-medium text-[var(--ink-muted)]"
              >
                Kode Bank
              </label>
              <input
                id="kitchen-bank-code"
                type="text"
                required
                disabled={!isAdmin}
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value.toUpperCase())}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs uppercase font-mono text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="kitchen-account-no"
                className="font-medium text-[var(--ink-muted)]"
              >
                Nomor Rekening Bank (Terenkripsi AES-256-GCM)
              </label>
              <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center">
                <div className="px-3 py-2 rounded-md border border-[var(--line)] bg-[var(--surface-muted)] text-xs font-mono text-[var(--ink-muted)] shrink-0">
                  Tersimpan: ••••••••{settings.accountNoLast4}
                </div>
                <input
                  id="kitchen-account-no"
                  type="text"
                  disabled={!isAdmin}
                  placeholder="Ketik nomor rekening baru untuk mengubah..."
                  value={newAccountNo}
                  onChange={(e) => setNewAccountNo(e.target.value)}
                  className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-mono text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-admin-fee"
                className="font-medium text-[var(--ink-muted)]"
              >
                Biaya Admin Bank Default (Rp)
              </label>
              <input
                id="kitchen-admin-fee"
                type="text"
                required
                disabled={!isAdmin}
                value={adminFeeDefault}
                onChange={(e) =>
                  setAdminFeeDefault(e.target.value.replace(/\D/g, ''))
                }
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs tabular-nums text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-opening-balance"
                className="font-medium text-[var(--ink-muted)]"
              >
                Saldo Awal Periode Berjalan (Rp)
              </label>
              <input
                id="kitchen-opening-balance"
                type="text"
                disabled={!isAdmin}
                value={initialOpeningBalance}
                onChange={(e) =>
                  setInitialOpeningBalance(e.target.value.replace(/\D/g, ''))
                }
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs tabular-nums text-[var(--ink)] disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-period-month"
                className="font-medium text-[var(--ink-muted)]"
              >
                Bulan Periode Berjalan
              </label>
              <select
                id="kitchen-period-month"
                disabled={isLocked || !isAdmin}
                value={periodMonth}
                onChange={(e) => setPeriodMonth(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              >
                <option value={1}>Januari</option>
                <option value={2}>Februari</option>
                <option value={3}>Maret</option>
                <option value={4}>April</option>
                <option value={5}>Mei</option>
                <option value={6}>Juni</option>
                <option value={7}>Juli</option>
                <option value={8}>Agustus</option>
                <option value={9}>September</option>
                <option value={10}>Oktober</option>
                <option value={11}>November</option>
                <option value={12}>Desember</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="kitchen-period-year"
                className="font-medium text-[var(--ink-muted)]"
              >
                Tahun Periode Berjalan
              </label>
              <input
                id="kitchen-period-year"
                type="number"
                min={2020}
                max={2050}
                disabled={isLocked || !isAdmin}
                value={periodYear}
                onChange={(e) => setPeriodYear(Number(e.target.value))}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs tabular-nums text-[var(--ink)] disabled:opacity-50 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>
          </div>

          {isAdmin && (
            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          )}
        </form>

        {isAdmin && (
        <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-5 space-y-4">
          <div className="border-b border-[var(--line)] pb-3 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Pengelola & Pengawas Dapur
                </h3>
              </div>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Atur akun yang memiliki akses ke dapur ini beserta tingkat perannya (Admin, Maker, Pengawas/Approver, Viewer).
              </p>
            </div>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--ink)] border border-[var(--line)]">
              {members.length} Akun
            </span>
          </div>

          {memberSuccess && (
            <div className="p-3 rounded-md bg-[var(--ok-subtle)] text-xs text-[var(--ok)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{memberSuccess}</span>
            </div>
          )}

          {memberError && (
            <div
              role="alert"
              className="p-3 rounded-md bg-[var(--danger-subtle)] text-xs text-[var(--danger)] flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{memberError}</span>
            </div>
          )}

          <form onSubmit={handleAddMember} className="p-3.5 rounded-lg border border-[var(--line)] bg-[var(--surface-muted)] space-y-3">
            <div className="text-xs font-semibold text-[var(--ink)] flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Beri Akses ke Akun Terdaftar</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <label htmlFor="new-member-email" className="sr-only">
                Email akun baru
              </label>
              <input
                id="new-member-email"
                type="email"
                required
                placeholder="Email akun (misal: pengawas@yayasan.org)"
                value={newMemberEmail}
                onChange={(e) => setNewMemberEmail(e.target.value)}
                className="sm:col-span-6 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
              <label htmlFor="new-member-role" className="sr-only">
                Peran akun baru
              </label>
              <select
                id="new-member-role"
                value={newMemberRole}
                onChange={(e) =>
                  setNewMemberRole(
                    e.target.value as 'admin' | 'maker' | 'approver' | 'viewer',
                  )
                }
                className="sm:col-span-3 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-2 py-1.5 text-xs text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={memberLoading}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{memberLoading ? 'Menambahkan...' : 'Tambah Akses'}</span>
              </button>
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">
              Jika akun belum terdaftar, sistem akan otomatis mengirim surel undangan resmi dengan tautan untuk menetapkan kata sandi.
            </p>
          </form>

          <div className="md:hidden space-y-2.5">
            {members.map((m) => (
              <div
                key={m.userId}
                className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2.5 text-xs"
              >
                <div className="font-medium text-[var(--ink)] break-all">
                  {m.email}
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor={`member-role-mobile-${m.userId}`}
                    className="text-[11px] font-medium text-[var(--ink-muted)]"
                  >
                    Peran (Role)
                  </label>
                  <select
                    id={`member-role-mobile-${m.userId}`}
                    aria-label={`Peran untuk ${m.email}`}
                    value={m.role}
                    onChange={(e) =>
                      handleUpdateMemberRole(
                        m.userId,
                        e.target.value as
                          | 'admin'
                          | 'maker'
                          | 'approver'
                          | 'viewer',
                      )
                    }
                    className="w-full rounded border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 py-2 text-xs font-medium text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => {
                      setTargetMemberForMfa(m);
                      setMfaResetReason('');
                      setShowMfaResetModal(true);
                    }}
                    className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors border border-[var(--line)]"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span>Reset MFA</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus akses ${m.email}`}
                    onClick={() => handleDeleteMember(m.userId, m.email)}
                    className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1 rounded text-[var(--danger)] hover:bg-[var(--danger-subtle)] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
            {members.length === 0 && (
              <div className="rounded-lg border border-[var(--line)] px-3.5 py-6 text-center text-xs text-[var(--ink-muted)]">
                Belum ada akun lain yang diberi akses ke dapur ini.
              </div>
            )}
          </div>

          <div className="hidden md:block overflow-x-auto rounded-lg border border-[var(--line)]">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--surface-muted)] text-[var(--ink-muted)] border-b border-[var(--line)]">
                <tr>
                  <th scope="col" className="px-3.5 py-2 font-medium">Email Akun</th>
                  <th scope="col" className="px-3.5 py-2 font-medium">Peran (Role)</th>
                  <th scope="col" className="px-3.5 py-2 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {members.map((m) => (
                  <tr key={m.userId} className="hover:bg-[var(--surface-muted)] transition-colors">
                    <td className="px-3.5 py-2.5 font-medium text-[var(--ink)]">
                      {m.email}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <select
                        aria-label={`Peran untuk ${m.email}`}
                        value={m.role}
                        onChange={(e) =>
                          handleUpdateMemberRole(
                            m.userId,
                            e.target.value as
                              | 'admin'
                              | 'maker'
                              | 'approver'
                              | 'viewer',
                          )
                        }
                        className="rounded border border-[var(--line-strong)] bg-[var(--surface)] px-2 py-1 text-xs font-medium text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                      >
                        {ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTargetMemberForMfa(m);
                            setMfaResetReason('');
                            setShowMfaResetModal(true);
                          }}
                          title="Reset Autentikator MFA"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors border border-[var(--line)]"
                        >
                          <KeyRound className="w-3 h-3 text-[var(--accent)]" aria-hidden="true" />
                          <span>Reset MFA</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Hapus akses ${m.email}`}
                          onClick={() => handleDeleteMember(m.userId, m.email)}
                          title="Hapus Akses"
                          className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1 rounded text-[var(--danger)] hover:bg-[var(--danger-subtle)] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {members.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-3.5 py-6 text-center text-xs text-[var(--ink-muted)]"
                    >
                      Belum ada akun lain yang diberi akses ke dapur ini.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
        )}

        <Dialog
          open={showLockModal}
          onOpenChange={(open) => {
            if (!actionLoading) setShowLockModal(open);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[var(--ink)]">
                <AlertTriangle className="w-5 h-5 shrink-0 text-[var(--warn)]" aria-hidden="true" />
                <span>Konfirmasi Penguncian Periode</span>
              </DialogTitle>
              <DialogDescription>
                Periode yang dikunci tidak dapat menerima transaksi baru atau
                perubahan nilai saldo. Seluruh baris transaksi akan dibekukan di
                database.
              </DialogDescription>
            </DialogHeader>

            {totalDrafts > 0 && (
              <div className="p-3 rounded-md bg-[var(--warn-subtle)] border border-[var(--warn)] text-xs text-[var(--ink)] space-y-2">
                <p className="font-medium text-[var(--warn)]">
                  Perhatian: Masih terdapat {totalDrafts} draf bukti transfer
                  yang belum diposting.
                </p>
                <label className="flex items-center gap-2 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={forceLockDrafts}
                    onChange={(e) => setForceLockDrafts(e.target.checked)}
                    className="rounded border-[var(--line)] text-[var(--accent)]"
                  />
                  <span>
                    Saya paham dan tetap ingin mengunci periode ini dengan draf
                    tertunda.
                  </span>
                </label>
              </div>
            )}

            <DialogFooter>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setShowLockModal(false)}
                className="px-3 py-1.5 rounded-md border border-[var(--line)] text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleLockPeriod}
                disabled={
                  actionLoading || (totalDrafts > 0 && !forceLockDrafts)
                }
                className="px-4 py-1.5 rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:opacity-90 disabled:opacity-50"
              >
                {actionLoading ? 'Mengunci...' : 'Ya, Kunci Periode'}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={showUnlockModal}
          onOpenChange={(open) => {
            if (!actionLoading) setShowUnlockModal(open);
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[var(--ink)]">
                <Unlock className="w-5 h-5 text-[var(--accent)]" aria-hidden="true" />
                <span>Buka Kembali Periode Terkunci</span>
              </DialogTitle>
              <DialogDescription>
                Aksi ini hanya dapat dilakukan oleh peran Admin. Alasan pembukaan
                kembali wajib diisi (minimal 5 karakter) dan akan dicatat secara
                permanen di jejak audit.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <label
                htmlFor="unlock-reason"
                className="text-xs font-medium text-[var(--ink-muted)]"
              >
                Alasan Pembukaan Kembali
              </label>
              <textarea
                id="unlock-reason"
                rows={3}
                required
                placeholder="Contoh: Koreksi nominal transaksi belanja sayur tanggal 15 Maret..."
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </div>

            <DialogFooter>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setShowUnlockModal(false)}
                className="px-3 py-1.5 rounded-md border border-[var(--line)] text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleUnlockPeriod}
                disabled={actionLoading || unlockReason.trim().length < 5}
                className="px-4 py-1.5 rounded-md bg-[var(--accent)] text-xs font-semibold text-[var(--ink-on-accent)] hover:opacity-90 disabled:opacity-50"
              >
                {actionLoading ? 'Membuka...' : 'Buka Kembali'}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={showMfaResetModal && Boolean(targetMemberForMfa)}
          onOpenChange={(open) => {
            if (!mfaResetLoading) {
              setShowMfaResetModal(open);
              if (!open) {
                setTargetMemberForMfa(null);
                setMfaResetReason('');
              }
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-[var(--ink)]">
                <KeyRound className="w-5 h-5 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span>Pemulihan Perangkat MFA</span>
              </DialogTitle>
              <DialogDescription>
                Reset autentikator untuk akun{' '}
                <strong className="text-[var(--ink)]">
                  {targetMemberForMfa?.email}
                </strong>
                . Seluruh faktor TOTP lama akan dihapus dan pengguna diwajibkan
                mendaftarkan perangkat baru saat login berikutnya.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-1.5">
              <label
                htmlFor="mfa-reset-reason"
                className="text-xs font-medium text-[var(--ink-muted)]"
              >
                Alasan tertulis pemulihan (minimal 10 karakter):
              </label>
              <textarea
                id="mfa-reset-reason"
                rows={3}
                required
                placeholder="Contoh: Ponsel maker rusak atau hilang, telah diverifikasi secara langsung."
                value={mfaResetReason}
                onChange={(e) => setMfaResetReason(e.target.value)}
                className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--ink)] focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
              <span className="text-[11px] text-[var(--ink-muted)]">
                Alasan ini akan dicatat secara permanen di tabel log audit.
              </span>
            </div>

            <DialogFooter>
              <button
                type="button"
                disabled={mfaResetLoading}
                onClick={() => {
                  setShowMfaResetModal(false);
                  setTargetMemberForMfa(null);
                  setMfaResetReason('');
                }}
                className="px-3 py-1.5 rounded-md border border-[var(--line)] text-xs text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleMfaReset}
                disabled={
                  mfaResetLoading || mfaResetReason.trim().length < 10
                }
                className="px-4 py-1.5 rounded-md bg-[var(--danger)] text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
              >
                {mfaResetLoading
                  ? 'Mereset MFA...'
                  : 'Ya, Reset Perangkat MFA'}
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </div>
  );
}
