'use client';

import React, { useState, useEffect, useRef, useCallback, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UploadCloud, FileSpreadsheet, Calendar } from 'lucide-react';
import {
  formatTxDate,
  formatLedgerCellAmount,
  formatRupiah,
} from '@/lib/format';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/Dialog';
import { PeriodBalanceStrip } from '@/components/domain/PeriodBalanceStrip';

export interface SerializedLedgerRow {
  id: string;
  kitchenId: string;
  periodId: string;
  parentTransactionId: string | null;
  seqNo: number;
  rowNo: number;
  txDate: string;
  kind: 'incoming' | 'outgoing' | 'admin_fee';
  referenceNo: string | null;
  description: string;
  counterpartyAccount: string | null;
  counterpartyAccountLast4: string | null;
  counterpartyName: string | null;
  counterpartyBank: string | null;
  debit: string;
  credit: string;
  runningBalance: string;
  note: string | null;
  status: 'draft' | 'posted' | 'void';
  version: number;
}

export interface SerializedPeriodSummary {
  openingBalance: string;
  totalIncoming: string;
  totalOutgoing: string;
  closingBalance: string;
}

export interface SerializedKitchenInfo {
  id: string;
  code: string;
  name: string;
  pjName: string;
  bankName: string;
  accountNumberMasked: string;
  adminFeeDefault: string;
  periodId: string;
  year: number;
  month: number;
  periodLabel: string;
  periodStatus: 'open' | 'locked';
}

export interface SerializedPeriodOption {
  id: string;
  year: number;
  month: number;
  status: 'open' | 'locked';
  label: string;
}

export interface LedgerWorkspaceProps {
  kitchen: SerializedKitchenInfo;
  availablePeriods?: SerializedPeriodOption[];
  initialRows: readonly SerializedLedgerRow[];
  initialSummary: SerializedPeriodSummary;
  reviewQueueCount?: number;
  currentUserRole?: 'admin' | 'maker' | 'approver' | 'viewer';
}

type PanelMode =
  | { type: 'closed' }
  | { type: 'create'; initialKind: 'incoming' | 'outgoing' }
  | { type: 'inspect'; row: SerializedLedgerRow };

function formatRecipientColumn(row: SerializedLedgerRow): string {
  if (row.counterpartyAccount && row.counterpartyName) {
    return `${row.counterpartyAccount} a.n ${row.counterpartyName}`;
  }
  if (row.counterpartyName) {
    return row.counterpartyName;
  }
  if (row.counterpartyAccount) {
    return row.counterpartyAccount;
  }
  return '';
}

function getOpeningRowDescription(
  year: number,
  month: number,
  isTransitioned: boolean = false,
): string {
  const months = [
    'JANUARI',
    'FEBRUARI',
    'MARET',
    'APRIL',
    'MEI',
    'JUNI',
    'JULI',
    'AGUSTUS',
    'SEPTEMBER',
    'OKTOBER',
    'NOVEMBER',
    'DESEMBER',
  ];
  if (isTransitioned) {
    const prevMonthIdx = month === 1 ? 11 : month - 2;
    const prevYear = month === 1 ? year - 1 : year;
    return `PERPINDAHAN SALDO ${months[prevMonthIdx]} ${prevYear}`;
  }
  const currentMonthIdx = Math.max(0, Math.min(11, month - 1));
  return `SALDO AWAL PEMBUKUAN ${months[currentMonthIdx]} ${year}`;
}

export function LedgerWorkspace({
  kitchen,
  availablePeriods = [],
  initialRows,
  initialSummary,
  reviewQueueCount = 0,
  currentUserRole = 'maker',
}: LedgerWorkspaceProps) {
  const canWrite = currentUserRole === 'admin' || currentUserRole === 'maker';
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [rows, setRows] = useState<readonly SerializedLedgerRow[]>(initialRows);
  const [summary, setSummary] =
    useState<SerializedPeriodSummary>(initialSummary);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'posted' | 'void'>(
    'all',
  );
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    setRows(initialRows);
    setSummary(initialSummary);
    setSearchQuery('');
    setStatusFilter('all');
    setCurrentPage(1);
  }, [initialRows, initialSummary, kitchen.periodId]);

  const [isLoading, setIsLoading] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null);
  const [panel, setPanel] = useState<PanelMode>({ type: 'closed' });
  const sidePanelRef = useRef<HTMLDivElement | null>(null);
  const lastFocusedBeforePanelRef = useRef<HTMLElement | null>(null);
  const panelWasOpenRef = useRef(false);

  const closeSidePanel = useCallback(() => {
    setPanel({ type: 'closed' });
  }, []);

  useEffect(() => {
    const isOpen = panel.type !== 'closed';
    if (isOpen && !panelWasOpenRef.current) {
      panelWasOpenRef.current = true;
      const focusTarget = sidePanelRef.current?.querySelector<HTMLElement>(
        'input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled)',
      );
      (focusTarget ?? sidePanelRef.current)?.focus();
    } else if (!isOpen && panelWasOpenRef.current) {
      panelWasOpenRef.current = false;
      const prev = lastFocusedBeforePanelRef.current;
      lastFocusedBeforePanelRef.current = null;
      if (prev && prev.isConnected) {
        prev.focus();
      }
    }
  }, [panel.type]);

  useEffect(() => {
    if (panel.type === 'closed') return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeSidePanel();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [panel.type, closeSidePanel]);

  const [formKind, setFormKind] = useState<'incoming' | 'outgoing'>('outgoing');
  const [formDate, setFormDate] = useState('2026-03-25');
  const [formRefNo, setFormRefNo] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formAccount, setFormAccount] = useState('');
  const [formRecipientName, setFormRecipientName] = useState('');
  const [formBank, setFormBank] = useState('BRI');
  const [formNote, setFormNote] = useState('');
  const [formIncludeFee, setFormIncludeFee] = useState(true);
  const [formFeeAmount, setFormFeeAmount] = useState(kitchen.adminFeeDefault);
  const [voidReason, setVoidReason] = useState('');
  const [showVoidConfirm, setShowVoidConfirm] = useState(false);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showAddPeriodModal, setShowAddPeriodModal] = useState(false);
  const [newPeriodMonth, setNewPeriodMonth] = useState(kitchen.month === 12 ? 1 : kitchen.month + 1);
  const [newPeriodYear, setNewPeriodYear] = useState(kitchen.month === 12 ? kitchen.year + 1 : kitchen.year);
  const [newPeriodOpeningBalance, setNewPeriodOpeningBalance] = useState('');
  const [addPeriodLoading, setAddPeriodLoading] = useState(false);
  const [addPeriodError, setAddPeriodError] = useState<string | null>(null);

  async function handleAddPeriodSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAddPeriodError(null);
    setAddPeriodLoading(true);
    try {
      const res = await fetch(`/api/k/${kitchen.id}/periods`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: Number(newPeriodYear),
          month: Number(newPeriodMonth),
          openingBalance: newPeriodOpeningBalance.replace(/\D/g, '') || '0',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || data.error || 'Gagal membuat periode baru.');
      }
      setShowAddPeriodModal(false);
      startTransition(() => {
        router.push(`/k/${kitchen.id}/ledger?periodId=${data.period.id}`);
        router.refresh();
      });
    } catch (err: unknown) {
      setAddPeriodError(err instanceof Error ? err.message : 'Terjadi galat');
    } finally {
      setAddPeriodLoading(false);
    }
  }

  const [showEditOpeningModal, setShowEditOpeningModal] = useState(false);
  const [editOpeningAmount, setEditOpeningAmount] = useState('');
  const [editOpeningLoading, setEditOpeningLoading] = useState(false);
  const [editOpeningError, setEditOpeningError] = useState<string | null>(null);

  async function handleEditOpeningSubmit(e: React.FormEvent) {
    e.preventDefault();
    setEditOpeningError(null);
    setEditOpeningLoading(true);
    try {
      const cleanDigits = editOpeningAmount.replace(/\D/g, '') || '0';
      const res = await fetch(`/api/k/${kitchen.id}/periods/${kitchen.periodId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          openingBalance: cleanDigits,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || data.error || 'Gagal mengubah saldo awal periode.');
      }
      setShowEditOpeningModal(false);
      setBannerMessage({
        tone: 'success',
        text: `Saldo awal periode ${kitchen.periodLabel} berhasil diperbarui menjadi ${formatRupiah(BigInt(cleanDigits))}.`,
      });
      if (data.summary) {
        setSummary(data.summary);
      }
      router.refresh();
      await fetchFilteredRows(searchQuery, statusFilter);
    } catch (err: unknown) {
      setEditOpeningError(err instanceof Error ? err.message : 'Terjadi galat saat menyimpan saldo awal.');
    } finally {
      setEditOpeningLoading(false);
    }
  }

  const isLocked = kitchen.periodStatus === 'locked';

  async function fetchFilteredRows(
    nextQuery: string,
    nextStatus: 'all' | 'posted' | 'void',
  ) {
    setIsLoading(true);
    setBannerMessage(null);
    try {
      const params = new URLSearchParams();
      params.set('periodId', kitchen.periodId);
      params.set('status', nextStatus);
      if (nextQuery.trim()) {
        params.set('q', nextQuery.trim());
      }
      const res = await fetch(
        `/api/k/${kitchen.id}/transactions?${params.toString()}`,
        {
          method: 'GET',
          headers: { Accept: 'application/json' },
        },
      );
      const data = (await res.json()) as {
        rows?: SerializedLedgerRow[];
        summary?: SerializedPeriodSummary;
        error?: { message?: string };
      };
      if (!res.ok) {
        setBannerMessage({
          tone: 'error',
          text:
            data.error?.message ??
            'Gagal memuat data buku kas. Periksa koneksi lalu coba lagi.',
        });
        return;
      }
      if (data.rows) {
        setRows(data.rows);
        setCurrentPage(1);
      }
      if (data.summary) setSummary(data.summary);
    } catch {
      setBannerMessage({
        tone: 'error',
        text: 'Gagal menghubungi server saat memuat buku kas.',
      });
    } finally {
      setIsLoading(false);
    }
  }

  function openCreatePanel(initialKind: 'incoming' | 'outgoing') {
    if (!panelWasOpenRef.current && document.activeElement instanceof HTMLElement) {
      lastFocusedBeforePanelRef.current = document.activeElement;
    }
    setFormKind(initialKind);
    setFormDate('2026-03-25');
    setFormRefNo('');
    setFormDesc(
      initialKind === 'incoming' ? 'PENERIMAAN DANA OPERASIONAL SPPG' : '',
    );
    setFormAmount('');
    setFormAccount('');
    setFormRecipientName('');
    setFormBank(initialKind === 'incoming' ? '' : 'BRI');
    setFormNote('');
    setFormIncludeFee(initialKind === 'outgoing');
    setFormFeeAmount(kitchen.adminFeeDefault);
    setPanelError(null);
    setShowVoidConfirm(false);
    setPanel({ type: 'create', initialKind });
  }

  function openInspectPanel(row: SerializedLedgerRow) {
    if (!panelWasOpenRef.current && document.activeElement instanceof HTMLElement) {
      lastFocusedBeforePanelRef.current = document.activeElement;
    }
    setFormDate(row.txDate);
    setFormRefNo(row.referenceNo ?? '');
    setFormDesc(row.description);
    setFormAmount(row.kind === 'incoming' ? row.debit : row.credit);
    setFormAccount(row.counterpartyAccount ?? '');
    setFormRecipientName(row.counterpartyName ?? '');
    setFormBank(row.counterpartyBank ?? '');
    setFormNote(row.note ?? '');
    setVoidReason('');
    setShowVoidConfirm(false);
    setPanelError(null);
    setPanel({ type: 'inspect', row });
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPanelError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/k/${kitchen.id}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodId: kitchen.periodId,
          txDate: formDate,
          kind: formKind,
          referenceNo: formRefNo.trim() || null,
          description: formDesc.trim(),
          amount: formAmount.trim(),
          counterpartyAccount: formAccount.trim() || null,
          counterpartyName: formRecipientName.trim() || null,
          counterpartyBank: formBank.trim() || null,
          note: formNote.trim() || null,
          includeAdminFee: formKind === 'outgoing' ? formIncludeFee : false,
          adminFeeAmount:
            formKind === 'outgoing' && formIncludeFee
              ? formFeeAmount.trim()
              : undefined,
        }),
      });
      const data = (await res.json()) as {
        created?: SerializedLedgerRow[];
        error?: { message?: string };
      };
      if (!res.ok) {
        setPanelError(
          data.error?.message ??
            'Transaksi tidak dapat disimpan. Periksa kembali isian Anda.',
        );
        return;
      }
      setPanel({ type: 'closed' });

      const createdPeriodId = data.created?.[0]?.periodId;
      if (createdPeriodId && createdPeriodId !== kitchen.periodId) {
        router.push(`/k/${kitchen.id}/ledger?periodId=${createdPeriodId}`);
        router.refresh();
        return;
      }

      setBannerMessage({
        tone: 'success',
        text:
          formKind === 'incoming'
            ? 'Dana masuk berhasil dicatat ke buku kas.'
            : formIncludeFee
              ? 'Transaksi dana keluar beserta baris biaya admin bank berpasangan berhasil dicatat.'
              : 'Transaksi dana keluar berhasil dicatat ke buku kas.',
      });
      await fetchFilteredRows(searchQuery, statusFilter);
    } catch {
      setPanelError('Gagal menghubungi server. Silakan coba kembali.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleUpdateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (panel.type !== 'inspect') return;
    setPanelError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(
        `/api/k/${kitchen.id}/transactions/${panel.row.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'update',
            version: panel.row.version,
            txDate: formDate,
            referenceNo: formRefNo.trim() || null,
            description: formDesc.trim(),
            amount: formAmount.trim(),
            counterpartyAccount: formAccount.trim() || null,
            counterpartyName: formRecipientName.trim() || null,
            counterpartyBank: formBank.trim() || null,
            note: formNote.trim() || null,
          }),
        },
      );
      const data = (await res.json()) as {
        error?: { message?: string };
      };
      if (!res.ok) {
        setPanelError(
          data.error?.message ??
            'Perubahan tidak dapat disimpan. Periksa kembali isian Anda.',
        );
        return;
      }
      setPanel({ type: 'closed' });
      setBannerMessage({
        tone: 'success',
        text: 'Perubahan transaksi berhasil disimpan dan tercatat di log audit.',
      });
      await fetchFilteredRows(searchQuery, statusFilter);
    } catch {
      setPanelError('Gagal menghubungi server saat menyimpan perubahan.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVoidSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (panel.type !== 'inspect') return;
    setPanelError(null);
    setIsSubmitting(true);
    try {
      const res = await fetch(
        `/api/k/${kitchen.id}/transactions/${panel.row.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'void',
            version: panel.row.version,
            reason: voidReason.trim(),
          }),
        },
      );
      const data = (await res.json()) as {
        voidedIds?: string[];
        error?: { message?: string };
      };
      if (!res.ok) {
        setPanelError(
          data.error?.message ?? 'Gagal membatalkan transaksi.',
        );
        return;
      }
      const count = data.voidedIds?.length ?? 1;
      setPanel({ type: 'closed' });
      setBannerMessage({
        tone: 'success',
        text:
          count > 1
            ? 'Transaksi induk beserta baris biaya admin bank pasangannya berhasil dibatalkan (void).'
            : 'Transaksi berhasil dibatalkan (void) dan dicatat di log audit.',
      });
      await fetchFilteredRows(searchQuery, statusFilter);
    } catch {
      setPanelError('Gagal menghubungi server saat membatalkan transaksi.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyReference(refNo: string, rowId: string) {
    try {
      await navigator.clipboard.writeText(refNo);
      setCopiedRefId(rowId);
      setTimeout(() => setCopiedRefId(null), 1500);
    } catch {
      // Abaikan bila clipboard tidak diizinkan oleh browser
    }
  }

  const openingBalanceBig = BigInt(summary.openingBalance);
  const totalDebitBig = BigInt(summary.totalIncoming);
  const totalCreditBig = BigInt(summary.totalOutgoing);
  const closingBalanceBig = BigInt(summary.closingBalance);
  const openingDateIso = `${kitchen.year}-${String(kitchen.month).padStart(2, '0')}-01`;

  const isAnyProcessing =
    isPending ||
    isLoading ||
    isSubmitting ||
    addPeriodLoading ||
    editOpeningLoading;

  const totalPages =
    pageSize > 0 ? Math.max(1, Math.ceil(rows.length / pageSize)) : 1;
  const paginatedRows =
    pageSize > 0
      ? rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)
      : rows;

  return (
    <div className="space-y-4">
      {isAnyProcessing && (
        <div
          role="progressbar"
          aria-label="Sedang memproses data"
          aria-busy="true"
          className="fixed top-0 left-0 right-0 h-1 z-50 overflow-hidden bg-[var(--accent-subtle)] pointer-events-none"
        >
          <div className="progress-bar-indeterminate bg-[var(--accent)]" />
        </div>
      )}

      <div className="flex flex-col gap-4 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="text-xs text-[var(--ink-muted)]">
            <span>Kasdapur</span>
            <span className="mx-1.5 text-[var(--line-strong)]">/</span>
            <span className="font-medium text-[var(--ink)]">{kitchen.name}</span>
            <span className="mx-1.5 text-[var(--line-strong)]">/</span>
            <span>Buku Kas</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-[var(--ink)]">
              {kitchen.name}
            </h1>
            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border border-[var(--line)] bg-[var(--surface-muted)] text-[var(--ink-muted)]">
              {kitchen.code}
            </span>
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-medium border border-[var(--line)] bg-[var(--surface-muted)] text-[var(--ink-muted)]">
              <span
                className={`inline-block w-1.5 h-1.5 rounded-full ${
                  isLocked ? 'bg-[var(--ink-muted)]' : 'bg-[var(--ok)]'
                }`}
              />
              <span>{isLocked ? 'Terkunci' : 'Terbuka'}</span>
            </span>

            <div className="flex items-center gap-1.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface-muted)] px-2.5 py-1 min-h-[44px] sm:min-h-0">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <label htmlFor="ledger-period-select" className="text-xs font-medium text-[var(--ink-muted)]">
                Periode:
              </label>
              <select
                id="ledger-period-select"
                value={kitchen.periodId}
                disabled={isPending}
                onChange={(e) => {
                  const targetPeriodId = e.target.value;
                  if (targetPeriodId === '__add_new__') {
                    setAddPeriodError(null);
                    setShowAddPeriodModal(true);
                  } else {
                    startTransition(() => {
                      router.push(`/k/${kitchen.id}/ledger?periodId=${targetPeriodId}`);
                      router.refresh();
                    });
                  }
                }}
                aria-label="Pilih Periode Pembukuan"
                className="bg-transparent text-xs font-medium text-[var(--ink)] rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:opacity-50"
              >
                {availablePeriods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} {p.status === 'locked' ? '(Terkunci)' : '(Aktif)'}
                  </option>
                ))}
                {canWrite && <option value="__add_new__">+ Buka Periode Baru...</option>}
              </select>
            </div>

            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setAddPeriodError(null);
                  setShowAddPeriodModal(true);
                }}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1 px-1 text-xs font-medium text-[var(--accent)] hover:underline rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                + Periode Baru
              </button>
            )}
          </div>
          <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
            Buku kas {kitchen.periodLabel}, PJ:{' '}
            <span className="font-medium text-[var(--ink)]">{kitchen.pjName}</span>, Rekening{' '}
            {kitchen.bankName} {kitchen.accountNumberMasked}, Biaya admin{' '}
            <span className="font-medium tabular-nums text-[var(--ink)]">
              {formatRupiah(BigInt(kitchen.adminFeeDefault))}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canWrite && (
            <Link
              href={`/k/${kitchen.id}/review`}
              className="inline-flex min-h-[44px] sm:min-h-0 h-9 items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)] transition-colors"
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              <span>Unggah Bukti</span>
              {reviewQueueCount > 0 && (
                <span className="ml-1 rounded-[4px] bg-white/20 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {reviewQueueCount}
                </span>
              )}
            </Link>
          )}
          <a
            href={`/api/k/${kitchen.id}/export/xlsx?periodId=${kitchen.periodId}`}
            className="inline-flex min-h-[44px] sm:min-h-0 h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
            <span>Unduh Excel (.xlsx)</span>
          </a>
          {canWrite && (
            <>
              <Button
                variant="secondary"
                size="sm"
                disabled={isLocked}
                onClick={() => {
                  setEditOpeningError(null);
                  setEditOpeningAmount(summary.openingBalance);
                  setShowEditOpeningModal(true);
                }}
              >
                Ubah Saldo Awal
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isLocked}
                onClick={() => openCreatePanel('incoming')}
              >
                + Catat Dana Masuk
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={isLocked}
                onClick={() => openCreatePanel('outgoing')}
              >
                + Transaksi Manual
              </Button>
            </>
          )}
        </div>
      </div>

      <PeriodBalanceStrip
        kitchenId={kitchen.id}
        periodLabel={kitchen.periodLabel}
        periodStatus={kitchen.periodStatus}
        openingBalance={openingBalanceBig}
        totalDebit={totalDebitBig}
        totalCredit={totalCreditBig}
        closingBalance={closingBalanceBig}
        compact
      />

      {bannerMessage ? (
        <div
          role="status"
          className={`flex items-center justify-between rounded-md border px-4 py-2.5 text-sm ${
            bannerMessage.tone === 'error'
              ? 'border-danger bg-danger-subtle text-danger'
              : 'border-line-strong bg-accent-subtle text-accent-primary'
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="ml-4 text-xs font-medium underline"
          >
            Tutup
          </button>
        </div>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchFilteredRows(searchQuery, statusFilter);
        }}
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line-subtle bg-surface px-3.5 py-2"
      >
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="w-full sm:w-80">
            <Input
              aria-label="Cari transaksi di buku kas"
              placeholder="Cari deskripsi, no. referensi, atau penerima..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <label htmlFor="ledger-status-filter" className="sr-only">
            Filter status transaksi
          </label>
          <select
            id="ledger-status-filter"
            value={statusFilter}
            onChange={(e) => {
              const nextStatus = e.target.value as 'all' | 'posted' | 'void';
              setStatusFilter(nextStatus);
              void fetchFilteredRows(searchQuery, nextStatus);
            }}
            className="h-9 rounded-md border border-line-strong bg-surface px-3 text-sm text-ink-primary focus-visible:outline-2 focus-visible:outline-focus-ring"
          >
            <option value="all">Semua status</option>
            <option value="posted">Hanya tercatat</option>
            <option value="void">Hanya dibatalkan (void)</option>
          </select>
          <Button type="submit" variant="secondary" size="sm" disabled={isLoading}>
            {isLoading ? 'Memuat...' : 'Cari'}
          </Button>
          {searchQuery || statusFilter !== 'all' ? (
            <Button
              type="button"
              variant="tertiary"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                void fetchFilteredRows('', 'all');
              }}
            >
              Reset filter
            </Button>
          ) : null}
        </div>

        <div className="text-xs text-ink-secondary tabular-nums">
          Menampilkan <span className="font-semibold text-ink-primary">{rows.length}</span> baris transaksi + 1 baris saldo awal
        </div>
      </form>

      <div
        aria-busy={isPending || isLoading}
        className="relative overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--surface)]"
      >
        {(isPending || isLoading) && (
          <div
            role="status"
            className="flex items-center gap-3 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-xs text-[var(--ink-muted)]"
          >
            <Skeleton className="h-3 w-24 shrink-0" />
            <span>
              {isPending ? 'Memuat data periode...' : 'Memfilter transaksi...'}
            </span>
          </div>
        )}

        <div className="md:hidden divide-y divide-[var(--line-subtle)]">
          <div className="bg-[var(--surface-subtle)] p-4 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--ink-muted)] tabular-nums">
                  No. 1, {formatTxDate(openingDateIso)}
                </p>
                <p className="text-sm font-semibold text-[var(--ink)]">
                  {getOpeningRowDescription(
                    kitchen.year,
                    kitchen.month,
                    availablePeriods.some(
                      (p) =>
                        (p.year < kitchen.year ||
                          (p.year === kitchen.year && p.month < kitchen.month)) &&
                        p.status === 'locked',
                    ),
                  )}
                </p>
              </div>
              <p className="shrink-0 text-sm font-semibold tabular-nums text-[var(--ink)]">
                {formatRupiah(openingBalanceBig)}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-[var(--ink-muted)]">
                Saldo awal periode
              </span>
              {canWrite && !isLocked && (
                <button
                  type="button"
                  onClick={() => {
                    setEditOpeningError(null);
                    setEditOpeningAmount(summary.openingBalance);
                    setShowEditOpeningModal(true);
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                >
                  Ubah saldo awal
                </button>
              )}
            </div>
          </div>

          {rows.length === 0 && (
            <div className="px-4 py-8 text-center text-xs text-[var(--ink-muted)] bg-[var(--surface)] space-y-1.5">
              <p className="font-semibold text-[var(--ink)] text-sm">
                {searchQuery.trim() || statusFilter !== 'all'
                  ? 'Tidak ada transaksi yang cocok dengan filter pencarian.'
                  : 'Belum ada transaksi operasional pada periode ini.'}
              </p>
              <p>
                {searchQuery.trim() || statusFilter !== 'all'
                  ? 'Periksa kembali ejaan atau klik tombol "Reset filter" di atas.'
                  : 'Mulai dengan mengunggah berkas bukti transfer (PDF/JPG) atau catat transaksi manual.'}
              </p>
            </div>
          )}

          {paginatedRows.map((row) => {
            const isVoid = row.status === 'void';
            const debitBig = BigInt(row.debit);
            const creditBig = BigInt(row.credit);
            const runningBig = BigInt(row.runningBalance);
            const recipientText = formatRecipientColumn(row);

            return (
              <div
                key={row.id}
                className={`p-4 space-y-2.5 ${
                  isVoid
                    ? 'bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)]'
                    : 'bg-[var(--surface)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                      {isVoid ? '' : `No. ${row.rowNo + 1}, `}
                      {formatTxDate(row.txDate)}
                    </p>
                    <p
                      className={`text-sm font-medium ${
                        isVoid
                          ? 'line-through text-[var(--ink-muted)]'
                          : 'text-[var(--ink)]'
                      }`}
                    >
                      {row.description}
                    </p>
                    {row.kind === 'admin_fee' ? (
                      <p className="text-xs text-[var(--ink-secondary)]">
                        {row.referenceNo
                          ? `Biaya admin berpasangan (Ref: ${row.referenceNo})`
                          : 'Biaya admin berpasangan'}
                      </p>
                    ) : null}
                  </div>
                  {isVoid ? <Badge tone="danger">Dibatalkan</Badge> : null}
                </div>

                {recipientText || row.counterpartyBank ? (
                  <p className="text-xs text-[var(--ink-secondary)] break-words">
                    {[recipientText, row.counterpartyBank].filter(Boolean).join(', ')}
                  </p>
                ) : null}

                <dl className="grid grid-cols-3 gap-2 border-t border-[var(--line-subtle)] pt-2 text-xs">
                  <div>
                    <dt className="text-[var(--ink-muted)]">Debit</dt>
                    <dd
                      className={`font-medium tabular-nums ${
                        isVoid ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {formatLedgerCellAmount(debitBig)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ink-muted)]">Kredit</dt>
                    <dd
                      className={`font-medium tabular-nums ${
                        isVoid ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {formatLedgerCellAmount(creditBig)}
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-[var(--ink-muted)]">Saldo</dt>
                    <dd className="font-semibold tabular-nums text-[var(--ink)]">
                      {isVoid ? '' : formatRupiah(runningBig)}
                    </dd>
                  </div>
                </dl>

                {row.note ? (
                  <p className="text-xs text-[var(--ink-secondary)]">{row.note}</p>
                ) : null}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openInspectPanel(row)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                  >
                    Lihat detail transaksi
                  </button>
                  {row.referenceNo ? (
                    <button
                      type="button"
                      aria-label={`Salin nomor referensi ${row.referenceNo}`}
                      onClick={() => {
                        if (row.referenceNo) {
                          void handleCopyReference(row.referenceNo, row.id);
                        }
                      }}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[var(--line-strong)] bg-[var(--surface-muted)] px-3 text-xs font-medium text-[var(--accent)] hover:bg-[var(--surface)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
                    >
                      {copiedRefId === row.id ? 'Disalin' : 'Salin ref'}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}

          <div className="border-t-2 border-[var(--line-strong)] bg-[var(--surface-muted)] p-4 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[var(--ink)]">
                SISA UANG
              </p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Biaya admin bank: {formatRupiah(BigInt(kitchen.adminFeeDefault))}
              </p>
            </div>
            <p className="text-base font-semibold tabular-nums text-[var(--ink)]">
              {formatRupiah(closingBalanceBig)}
            </p>
          </div>
        </div>

        <div className="hidden md:block max-h-[640px] overflow-auto">
          <table className="w-full min-w-[1360px] border-collapse text-left text-sm table-fixed">
            <colgroup>
              <col className="w-[52px]" />
              <col className="w-[112px]" />
              <col className="w-[170px]" />
              <col className="w-[300px]" />
              <col className="w-[200px]" />
              <col className="w-[90px]" />
              <col className="w-[130px]" />
              <col className="w-[130px]" />
              <col className="w-[140px]" />
              <col className="w-[140px]" />
              <col className="w-[120px]" />
            </colgroup>
            <thead className="sticky top-0 z-20 border-b border-[var(--line-strong)] bg-[var(--surface-muted)] text-xs font-semibold text-[var(--ink-secondary)]">
              <tr>
                <th
                  scope="col"
                  className="sticky left-0 top-0 z-30 w-[52px] min-w-[52px] max-w-[52px] border-r border-[var(--line-subtle)] bg-[var(--surface-muted)] px-2.5 py-2.5 text-right tabular-nums shadow-[1px_0_0_0_var(--line)]"
                >
                  NO
                </th>
                <th
                  scope="col"
                  className="sticky left-[52px] top-0 z-30 w-[112px] min-w-[112px] max-w-[112px] border-r border-[var(--line-subtle)] bg-[var(--surface-muted)] px-2.5 py-2.5 shadow-[1px_0_0_0_var(--line)]"
                >
                  TANGGAL
                </th>
                <th
                  scope="col"
                  className="w-[170px] border-r border-[var(--line-subtle)] px-2.5 py-2.5"
                >
                  NO. REFERENCE
                </th>
                <th
                  scope="col"
                  className="w-[300px] border-r border-[var(--line-subtle)] px-3 py-2.5"
                >
                  DESKRIPSI
                </th>
                <th
                  scope="col"
                  className="w-[200px] border-r border-[var(--line-subtle)] px-2.5 py-2.5"
                >
                  REKENING PENERIMA
                </th>
                <th
                  scope="col"
                  className="w-[90px] border-r border-[var(--line-subtle)] px-2.5 py-2.5"
                >
                  BANK
                </th>
                <th
                  scope="col"
                  className="w-[130px] border-r border-[var(--line-subtle)] px-2.5 py-2.5 text-right"
                >
                  DEBIT
                </th>
                <th
                  scope="col"
                  className="w-[130px] border-r border-[var(--line-subtle)] px-2.5 py-2.5 text-right"
                >
                  KREDIT
                </th>
                <th
                  scope="col"
                  className="w-[140px] border-r border-[var(--line-subtle)] px-2.5 py-2.5 text-right"
                >
                  TOTAL
                </th>
                <th
                  scope="col"
                  className="w-[140px] border-r border-[var(--line-subtle)] px-2.5 py-2.5"
                >
                  KET
                </th>
                <th scope="col" className="w-[120px] px-2.5 py-2.5">
                  DOKUMENTASI NOTA
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-[var(--line-subtle)]">
              <tr
                className={`bg-[var(--surface-subtle)] font-medium text-[var(--ink-primary)] transition-colors ${
                  !isLocked ? 'cursor-pointer hover:bg-[var(--surface-muted)]' : ''
                }`}
                onClick={() => {
                  if (!isLocked) {
                    setEditOpeningError(null);
                    setEditOpeningAmount(summary.openingBalance);
                    setShowEditOpeningModal(true);
                  }
                }}
              >
                <td className="sticky left-0 z-10 w-[52px] min-w-[52px] max-w-[52px] border-r border-[var(--line-subtle)] bg-[var(--surface-subtle)] px-2.5 py-2 text-right tabular-nums shadow-[1px_0_0_0_var(--line)]">
                  1
                </td>
                <td className="sticky left-[52px] z-10 w-[112px] min-w-[112px] max-w-[112px] border-r border-[var(--line-subtle)] bg-[var(--surface-subtle)] px-2.5 py-2 tabular-nums shadow-[1px_0_0_0_var(--line)] whitespace-nowrap">
                  {formatTxDate(openingDateIso)}
                </td>
                <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 font-mono text-xs text-[var(--ink-muted)]" />
                <td
                  colSpan={3}
                  className="border-r border-[var(--line-subtle)] px-3 py-2 text-center font-semibold tracking-tight text-[var(--ink-primary)] truncate"
                >
                  {getOpeningRowDescription(
                    kitchen.year,
                    kitchen.month,
                    availablePeriods.some(
                      (p) =>
                        (p.year < kitchen.year ||
                          (p.year === kitchen.year && p.month < kitchen.month)) &&
                        p.status === 'locked',
                    ),
                  )}
                </td>
                <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-right tabular-nums text-[var(--ink)] whitespace-nowrap">
                  {formatLedgerCellAmount(openingBalanceBig)}
                </td>
                <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-right tabular-nums text-[var(--ink)] whitespace-nowrap">
                  {formatLedgerCellAmount(0n)}
                </td>
                <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-right font-semibold tabular-nums text-[var(--ink-primary)] whitespace-nowrap">
                  {formatRupiah(openingBalanceBig)}
                </td>
                <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-xs text-[var(--ink-secondary)] truncate">
                  <div className="flex items-center justify-between gap-1">
                    <span>Saldo awal periode</span>
                    {canWrite && !isLocked && (
                      <button
                        type="button"
                        aria-label="Ubah saldo awal periode"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditOpeningError(null);
                          setEditOpeningAmount(summary.openingBalance);
                          setShowEditOpeningModal(true);
                        }}
                        className="rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent)] border border-[var(--line-strong)] shrink-0 hover:bg-[var(--surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                      >
                        Ubah
                      </button>
                    )}
                  </div>
                </td>
                <td className="px-2.5 py-2 text-xs text-[var(--ink-muted)]" />
              </tr>

              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={11}
                    className="px-6 py-10 text-center text-xs text-[var(--ink-muted)] bg-[var(--surface)]"
                  >
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <p className="font-semibold text-[var(--ink)] text-sm">
                        {searchQuery.trim() || statusFilter !== 'all'
                          ? 'Tidak ada transaksi yang cocok dengan filter pencarian.'
                          : 'Belum ada transaksi operasional pada periode ini.'}
                      </p>
                      <p className="text-[var(--ink-muted)]">
                        {searchQuery.trim() || statusFilter !== 'all'
                          ? 'Periksa kembali ejaan atau klik tombol "Reset filter" di atas.'
                          : 'Mulai dengan mengunggah berkas bukti transfer (PDF/JPG) atau catat transaksi manual.'}
                      </p>
                    </div>
                  </td>
                </tr>
              )}

              {paginatedRows.map((row) => {
                const isVoid = row.status === 'void';
                const debitBig = BigInt(row.debit);
                const creditBig = BigInt(row.credit);
                const runningBig = BigInt(row.runningBalance);
                const recipientText = formatRecipientColumn(row);

                return (
                  <tr
                    key={row.id}
                    onClick={() => openInspectPanel(row)}
                    className={`group cursor-pointer transition-colors hover:bg-[var(--surface-muted)] ${
                      isVoid ? 'bg-[var(--surface-subtle)]/50 text-[var(--ink-muted)]' : 'bg-[var(--surface)]'
                    }`}
                  >
                    <td className="sticky left-0 z-10 w-[52px] min-w-[52px] max-w-[52px] border-r border-[var(--line-subtle)] bg-[var(--surface)] px-2.5 py-2 text-right tabular-nums group-hover:bg-[var(--surface-muted)] shadow-[1px_0_0_0_var(--line)]">
                      {isVoid ? '' : row.rowNo + 1}
                    </td>
                    <td className="sticky left-[52px] z-10 w-[112px] min-w-[112px] max-w-[112px] border-r border-[var(--line-subtle)] bg-[var(--surface)] px-2.5 py-2 tabular-nums group-hover:bg-[var(--surface-muted)] shadow-[1px_0_0_0_var(--line)] whitespace-nowrap">
                      {formatTxDate(row.txDate)}
                    </td>
                    <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 font-mono text-xs overflow-hidden">
                      {row.referenceNo ? (
                        <div className="flex items-center justify-between gap-1 overflow-hidden">
                          <span
                            className={`truncate ${isVoid ? 'line-through' : ''}`}
                            title={row.referenceNo}
                          >
                            {row.referenceNo}
                          </span>
                          <button
                            type="button"
                            aria-label={`Salin nomor referensi ${row.referenceNo}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (row.referenceNo) {
                                void handleCopyReference(row.referenceNo, row.id);
                              }
                            }}
                            className={`shrink-0 rounded-sm px-1 py-0.5 text-[11px] font-sans font-medium text-[var(--accent)] transition-opacity hover:underline focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                              copiedRefId === row.id
                                ? 'opacity-100'
                                : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                            }`}
                          >
                            {copiedRefId === row.id ? 'Disalin' : 'Salin'}
                          </button>
                        </div>
                      ) : null}
                    </td>
                    <td
                      className="border-r border-[var(--line-subtle)] px-3 py-2 overflow-hidden"
                      title={row.description}
                    >
                      <div className="flex flex-col gap-0.5 overflow-hidden">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInspectPanel(row);
                          }}
                          className={`block w-full truncate rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)] ${
                            isVoid ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink-primary)]'
                          }`}
                        >
                          {row.description}
                        </button>
                        {row.kind === 'admin_fee' ? (
                          <span className="text-[11px] text-[var(--ink-secondary)] truncate">
                            {row.referenceNo
                              ? `Biaya admin berpasangan (Ref: ${row.referenceNo})`
                              : 'Biaya admin berpasangan'}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td
                      className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-xs overflow-hidden"
                      title={recipientText}
                    >
                      <span className={`truncate block ${isVoid ? 'line-through' : ''}`}>
                        {recipientText}
                      </span>
                    </td>
                    <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-xs truncate">
                      {row.counterpartyBank ?? ''}
                    </td>
                    <td
                      className={`border-r border-[var(--line-subtle)] px-2.5 py-2 text-right tabular-nums whitespace-nowrap ${
                        isVoid ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {formatLedgerCellAmount(debitBig)}
                    </td>
                    <td
                      className={`border-r border-[var(--line-subtle)] px-2.5 py-2 text-right tabular-nums whitespace-nowrap ${
                        isVoid ? 'line-through text-[var(--ink-muted)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {formatLedgerCellAmount(creditBig)}
                    </td>
                    <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-right font-medium tabular-nums text-[var(--ink-primary)] whitespace-nowrap">
                      {isVoid ? '' : formatRupiah(runningBig)}
                    </td>
                    <td className="border-r border-[var(--line-subtle)] px-2.5 py-2 text-xs overflow-hidden">
                      <div className="flex flex-wrap items-center gap-1 overflow-hidden">
                        {isVoid ? <Badge tone="danger">Dibatalkan</Badge> : null}
                        {row.note ? (
                          <span className="text-[var(--ink-secondary)] truncate">{row.note}</span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-2.5 py-2 text-xs text-[var(--ink-muted)]" />
                  </tr>
                );
              })}
            </tbody>

            <tfoot className="sticky bottom-0 z-20 border-t-2 border-[var(--line-strong)] bg-[var(--surface-muted)] font-semibold text-[var(--ink-primary)]">
              <tr>
                <td
                  colSpan={8}
                  className="border-r border-[var(--line-subtle)] px-3 py-2.5 text-center tracking-wide"
                >
                  SISA UANG
                </td>
                <td
                  data-testid="ledger-sisa-uang"
                  className="border-r border-[var(--line-subtle)] px-2.5 py-2.5 text-right tabular-nums text-[var(--ink-primary)] whitespace-nowrap"
                >
                  {formatRupiah(closingBalanceBig)}
                </td>
                <td colSpan={2} className="px-2.5 py-2.5 text-xs font-normal text-[var(--ink-secondary)] truncate">
                  *Biaya admin bank :{' '}
                  {formatRupiah(BigInt(kitchen.adminFeeDefault))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {rows.length > 50 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-2.5 text-xs text-[var(--ink-secondary)]">
            <div className="flex items-center gap-2">
              <label htmlFor="ledger-page-size">Baris per halaman:</label>
              <select
                id="ledger-page-size"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--ink-primary)] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                <option value={50}>50</option>
                <option value={100}>100</option>
                <option value={200}>200</option>
                <option value={0}>Semua ({rows.length})</option>
              </select>
              <span className="text-[var(--ink-muted)]">|</span>
              <span>
                {pageSize > 0 ? (
                  <>
                    Menampilkan{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {(currentPage - 1) * pageSize + 1}–
                      {Math.min(currentPage * pageSize, rows.length)}
                    </strong>{' '}
                    dari{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {rows.length}
                    </strong>{' '}
                    transaksi
                  </>
                ) : (
                  <>
                    Menampilkan seluruh{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {rows.length}
                    </strong>{' '}
                    transaksi
                  </>
                )}
              </span>
            </div>

            {pageSize > 0 && totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <span className="px-2 font-medium text-[var(--ink-primary)]">
                  {currentPage} / {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Berikutnya
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {panel.type !== 'closed' ? (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-ink-primary/25"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeSidePanel();
            }
          }}
        >
          <div
            ref={sidePanelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="side-panel-title"
            className="flex h-full w-full max-w-[480px] flex-col justify-between border-l border-line-strong bg-surface p-5 shadow-[0_8px_24px_rgba(27,36,48,0.10),0_0_0_1px_var(--line)] overflow-y-auto focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
          >
            <div>
              <div className="flex items-center justify-between border-b border-line-subtle pb-3">
                <div>
                  <h2
                    id="side-panel-title"
                    className="text-base font-semibold text-ink-primary"
                  >
                    {panel.type === 'create'
                      ? formKind === 'incoming'
                        ? 'Catat Dana Masuk (Debit)'
                        : 'Tambah Transaksi Manual (Kredit)'
                      : canWrite
                        ? 'Detail & Edit Transaksi Buku Kas'
                        : 'Detail Transaksi Buku Kas'}
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    {kitchen.name}, Periode {kitchen.periodLabel}
                  </p>
                </div>
                <Button
                  variant="tertiary"
                  size="sm"
                  onClick={closeSidePanel}
                >
                  Tutup
                </Button>
              </div>

              {panelError ? (
                <div
                  role="alert"
                  className="mt-3 rounded-md border border-danger bg-danger-subtle p-3 text-xs text-danger"
                >
                  {panelError}
                </div>
              ) : null}

              {panel.type === 'create' ? (
                <form
                  id="ledger-create-form"
                  onSubmit={(e) => void handleCreateSubmit(e)}
                  className="mt-4 space-y-3.5"
                >
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={formKind === 'incoming' ? 'primary' : 'secondary'}
                      onClick={() => {
                        setFormKind('incoming');
                        setFormIncludeFee(false);
                      }}
                    >
                      Dana Masuk (Debit)
                    </Button>
                    <Button
                      type="button"
                      variant={formKind === 'outgoing' ? 'primary' : 'secondary'}
                      onClick={() => {
                        setFormKind('outgoing');
                        setFormIncludeFee(true);
                      }}
                    >
                      Dana Keluar (Kredit)
                    </Button>
                  </div>

                  <Input
                    label="Tanggal transaksi (WIB)"
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                  />

                  <Input
                    label={
                      formKind === 'incoming'
                        ? 'Nomor referensi (opsional untuk dana masuk)'
                        : 'Nomor referensi bukti transfer'
                    }
                    placeholder="Contoh: 056586490488"
                    value={formRefNo}
                    onChange={(e) => setFormRefNo(e.target.value)}
                  />

                  <Input
                    label="Deskripsi pembukuan"
                    placeholder="Contoh: PEMBAYARAN BERAS 500 KG"
                    required
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                  />

                  <Input
                    label="Nominal Rupiah (bilangan bulat tanpa titik)"
                    placeholder="Contoh: 7250000"
                    required
                    inputMode="numeric"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                  />

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      label="Nomor rekening penerima"
                      placeholder="Contoh: 184601001020501"
                      value={formAccount}
                      onChange={(e) => setFormAccount(e.target.value)}
                    />
                    <Input
                      label="Nama pemilik rekening"
                      placeholder="Contoh: BUDI SANTOSO"
                      value={formRecipientName}
                      onChange={(e) => setFormRecipientName(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <Input
                      label="Bank penerima"
                      placeholder="BRI / BCA / MANDIRI / BNI"
                      value={formBank}
                      onChange={(e) => setFormBank(e.target.value)}
                    />
                    <Input
                      label="Keterangan (KET)"
                      placeholder="Opsional"
                      value={formNote}
                      onChange={(e) => setFormNote(e.target.value)}
                    />
                  </div>

                  {formKind === 'outgoing' ? (
                    <div className="rounded-md border border-line-subtle bg-surface-subtle p-3 space-y-2.5">
                      <label className="flex items-start gap-2 text-xs font-medium text-ink-primary cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formIncludeFee}
                          onChange={(e) => setFormIncludeFee(e.target.checked)}
                          className="mt-0.5 rounded border-line-strong"
                        />
                        <span>
                          Buat baris <code className="font-mono">ADMIN BANK</code>{' '}
                          berpasangan secara atomik dengan nomor referensi yang sama
                        </span>
                      </label>
                      {formIncludeFee ? (
                        <Input
                          label="Nominal biaya admin bank (Rp)"
                          inputMode="numeric"
                          value={formFeeAmount}
                          onChange={(e) => setFormFeeAmount(e.target.value)}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </form>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line-subtle bg-surface-subtle px-3 py-2 text-xs">
                    <span>
                      Jenis:{' '}
                      <strong className="text-ink-primary">
                        {panel.row.kind === 'incoming'
                          ? 'Dana Masuk (Debit)'
                          : panel.row.kind === 'admin_fee'
                            ? 'Biaya Admin Bank (Kredit)'
                            : 'Dana Keluar (Kredit)'}
                      </strong>
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge
                        tone={panel.row.status === 'void' ? 'danger' : 'accent'}
                      >
                        {panel.row.status === 'void' ? 'Dibatalkan' : 'Tercatat'}
                      </Badge>
                      <span className="font-mono text-ink-secondary">
                        Versi #{panel.row.version}
                      </span>
                    </div>
                  </div>

                  <form
                    id="ledger-edit-form"
                    onSubmit={(e) => void handleUpdateSubmit(e)}
                    className="space-y-3"
                  >
                    <Input
                      label="Tanggal transaksi (WIB)"
                      type="date"
                      required
                      disabled={!canWrite || isLocked || panel.row.status === 'void'}
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                    />

                    <Input
                      label="Nomor referensi"
                      disabled={!canWrite || isLocked || panel.row.status === 'void'}
                      value={formRefNo}
                      onChange={(e) => setFormRefNo(e.target.value)}
                    />

                    <Input
                      label="Deskripsi pembukuan"
                      required
                      disabled={!canWrite || isLocked || panel.row.status === 'void'}
                      value={formDesc}
                      onChange={(e) => setFormDesc(e.target.value)}
                    />

                    <Input
                      label="Nominal Rupiah (bilangan bulat)"
                      required
                      inputMode="numeric"
                      disabled={!canWrite || isLocked || panel.row.status === 'void'}
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                    />

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Nomor rekening penerima"
                        disabled={!canWrite || isLocked || panel.row.status === 'void'}
                        value={formAccount}
                        onChange={(e) => setFormAccount(e.target.value)}
                      />
                      <Input
                        label="Nama pemilik rekening"
                        disabled={!canWrite || isLocked || panel.row.status === 'void'}
                        value={formRecipientName}
                        onChange={(e) => setFormRecipientName(e.target.value)}
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Input
                        label="Bank penerima"
                        disabled={!canWrite || isLocked || panel.row.status === 'void'}
                        value={formBank}
                        onChange={(e) => setFormBank(e.target.value)}
                      />
                      <Input
                        label="Keterangan (KET)"
                        disabled={!canWrite || isLocked || panel.row.status === 'void'}
                        value={formNote}
                        onChange={(e) => setFormNote(e.target.value)}
                      />
                    </div>
                  </form>

                  {canWrite && panel.row.status !== 'void' && !isLocked ? (
                    <div className="border-t border-line-subtle pt-3">
                      {!showVoidConfirm ? (
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => setShowVoidConfirm(true)}
                        >
                          Batalkan Transaksi (Void)...
                        </Button>
                      ) : (
                        <form
                          onSubmit={(e) => void handleVoidSubmit(e)}
                          className="space-y-2.5 rounded-md border border-danger bg-danger-subtle/50 p-3"
                        >
                          <p className="text-xs font-medium text-danger">
                            Transaksi tidak dihapus permanen, melainkan ditandai{' '}
                            <code>void</code> dan dicatat di log audit.
                            {panel.row.kind === 'outgoing'
                              ? ' Baris ADMIN BANK pasangannya (jika ada) juga akan dibatalkan otomatis.'
                              : ''}
                          </p>
                          <Input
                            label="Alasan pembatalan (wajib)"
                            placeholder="Contoh: Salah input nominal bukti transfer"
                            required
                            value={voidReason}
                            onChange={(e) => setVoidReason(e.target.value)}
                          />
                          <div className="flex items-center gap-2">
                            <Button
                              type="submit"
                              variant="danger"
                              size="sm"
                              disabled={isSubmitting || voidReason.trim().length < 3}
                            >
                              Konfirmasi Batalkan Transaksi
                            </Button>
                            <Button
                              type="button"
                              variant="tertiary"
                              size="sm"
                              onClick={() => setShowVoidConfirm(false)}
                            >
                              Batal
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-line-subtle pt-3">
              <Button variant="secondary" onClick={closeSidePanel}>
                Tutup
              </Button>
              {panel.type === 'create' ? (
                <Button
                  type="submit"
                  form="ledger-create-form"
                  variant="primary"
                  disabled={!canWrite || isSubmitting || isLocked}
                >
                  {isSubmitting ? 'Menyimpan...' : 'Simpan ke Buku Kas'}
                </Button>
              ) : canWrite && panel.row.status !== 'void' && !isLocked ? (
                <Button
                  type="submit"
                  form="ledger-edit-form"
                  variant="primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Menyimpan...' : 'Simpan Perubahan'}
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <Dialog
        open={showAddPeriodModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowAddPeriodModal(false);
            setAddPeriodError(null);
          }
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span>Buka Periode Pembukuan Baru</span>
            </DialogTitle>
            <DialogDescription>
              Pilih bulan, tahun, dan saldo awal untuk periode pembukuan {kitchen.name}.
            </DialogDescription>
          </DialogHeader>

          {addPeriodError && (
            <div
              role="alert"
              className="rounded-md border border-[var(--danger)] bg-[var(--danger-subtle)] p-3 text-xs text-[var(--danger)]"
            >
              {addPeriodError}
            </div>
          )}

          <form onSubmit={handleAddPeriodSubmit} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="new-period-month" className="block font-medium text-[var(--ink)]">
                Bulan Pembukuan
              </label>
              <select
                id="new-period-month"
                value={newPeriodMonth}
                onChange={(e) => setNewPeriodMonth(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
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
              <label htmlFor="new-period-year" className="block font-medium text-[var(--ink)]">
                Tahun Pembukuan
              </label>
              <input
                id="new-period-year"
                type="number"
                required
                min={2020}
                max={2050}
                value={newPeriodYear}
                onChange={(e) => setNewPeriodYear(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs font-medium tabular-nums text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="new-period-opening-balance" className="block font-medium text-[var(--ink)]">
                Saldo Awal Periode (Rp)
              </label>
              <input
                id="new-period-opening-balance"
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={newPeriodOpeningBalance}
                onChange={(e) =>
                  setNewPeriodOpeningBalance(e.target.value.replace(/\D/g, ''))
                }
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs font-medium tabular-nums text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
              <p className="text-[11px] text-[var(--ink-muted)]">
                Kosongkan atau isi 0 jika saldo awal bersumber dari penambahan dana baru.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setShowAddPeriodModal(false);
                  setAddPeriodError(null);
                }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={addPeriodLoading}
              >
                {addPeriodLoading ? 'Membuka...' : 'Buka Periode Ini'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={showEditOpeningModal}
        onOpenChange={(open) => {
          if (!open) {
            setShowEditOpeningModal(false);
            setEditOpeningError(null);
          }
        }}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Ubah Saldo Awal Periode</DialogTitle>
            <DialogDescription>
              {kitchen.periodLabel} ({kitchen.name})
            </DialogDescription>
          </DialogHeader>

          {editOpeningError && (
            <div
              role="alert"
              className="rounded-md border border-[var(--danger)] bg-[var(--danger-subtle)] p-3 text-xs text-[var(--danger)]"
            >
              {editOpeningError}
            </div>
          )}

          <form onSubmit={handleEditOpeningSubmit} className="space-y-4 text-xs">
            <div className="space-y-1.5">
              <label htmlFor="edit-opening-amount" className="block font-medium text-[var(--ink)]">
                Nominal Saldo Awal (Rp)
              </label>
              <input
                id="edit-opening-amount"
                type="text"
                inputMode="numeric"
                required
                placeholder="0"
                value={editOpeningAmount}
                onChange={(e) =>
                  setEditOpeningAmount(e.target.value.replace(/\D/g, ''))
                }
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-sm font-medium tabular-nums text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
              <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
                Format angka:{' '}
                <span className="font-semibold text-[var(--ink)]">
                  {formatRupiah(BigInt(editOpeningAmount.replace(/\D/g, '') || '0'))}
                </span>
                . Saldo akhir dan saldo berjalan setiap baris transaksi pada periode {kitchen.periodLabel} akan otomatis dihitung ulang.
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setShowEditOpeningModal(false);
                  setEditOpeningError(null);
                }}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={editOpeningLoading}
              >
                {editOpeningLoading ? 'Menyimpan...' : 'Simpan Saldo Awal'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
