'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { formatRupiah } from '@/lib/format';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/Dialog';

interface AddKitchenModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AddKitchenModal({ isOpen, onClose }: AddKitchenModalProps) {
  const router = useRouter();

  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;

  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [pjName, setPjName] = useState('');
  const [bankCode, setBankCode] = useState('BCA');
  const [accountNo, setAccountNo] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [adminFeeDefault, setAdminFeeDefault] = useState('6500');
  const [startMonth, setStartMonth] = useState<number>(currentMonth);
  const [startYear, setStartYear] = useState<number>(currentYear);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const cleanBalance = openingBalance.replace(/\D/g, '') || '0';
    const cleanFee = adminFeeDefault.replace(/\D/g, '') || '6500';

    if (!name.trim()) {
      setErrorMsg('Nama dapur wajib diisi.');
      return;
    }
    if (!code.trim()) {
      setErrorMsg('Kode dapur wajib diisi (misal: DPR-01).');
      return;
    }
    if (!pjName.trim()) {
      setErrorMsg('Nama penanggung jawab wajib diisi.');
      return;
    }
    if (!accountNo.trim()) {
      setErrorMsg('Nomor rekening bank dapur wajib diisi.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/kitchens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          name: name.trim(),
          code: code.trim().toUpperCase(),
          pjName: pjName.trim(),
          bankCode: bankCode.trim().toUpperCase(),
          accountNo: accountNo.trim(),
          openingBalance: cleanBalance,
          adminFeeDefault: cleanFee,
          month: Number(startMonth),
          year: Number(startYear),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || data.error || 'Gagal membuat dapur.');
      }

      setIsLoading(false);
      onClose();
      if (data.kitchen?.id) {
        router.push(`/k/${data.kitchen.id}/ledger`);
      } else {
        router.refresh();
      }
    } catch (err: unknown) {
      setIsLoading(false);
      setErrorMsg(err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan dapur.');
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="md" className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Tambah dapur baru</DialogTitle>
          <DialogDescription>
            Setiap dapur memiliki buku kas dan saldo terisolasi sendiri.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[var(--danger)] bg-[var(--danger-subtle)] p-3 text-xs text-[var(--danger)]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="add-kitchen-name" className="block text-xs font-medium text-[var(--ink)]">
                Nama dapur <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="add-kitchen-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Dapur Utama SPPG"
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="add-kitchen-code" className="block text-xs font-medium text-[var(--ink)]">
                Kode dapur <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="add-kitchen-code"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="DPR-01"
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] uppercase focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="add-kitchen-pj" className="block text-xs font-medium text-[var(--ink)]">
              Penanggung jawab (PJ) <span className="text-[var(--danger)]">*</span>
            </label>
            <input
              id="add-kitchen-pj"
              type="text"
              required
              value={pjName}
              onChange={(e) => setPjName(e.target.value)}
              placeholder="Contoh: Ibu Siti Rahma / Pak Budi"
              className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="add-kitchen-bank" className="block text-xs font-medium text-[var(--ink)]">
                Bank dapur <span className="text-[var(--danger)]">*</span>
              </label>
              <select
                id="add-kitchen-bank"
                value={bankCode}
                onChange={(e) => setBankCode(e.target.value)}
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              >
                <option value="BCA">Bank Central Asia (BCA)</option>
                <option value="BRI">Bank Rakyat Indonesia (BRI)</option>
                <option value="Mandiri">Bank Mandiri</option>
                <option value="BNI">Bank Negara Indonesia (BNI)</option>
                <option value="BSI">Bank Syariah Indonesia (BSI)</option>
                <option value="Jateng">Bank Jateng</option>
                <option value="DKI">Bank DKI</option>
                <option value="Lainnya">Bank Lainnya</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="add-kitchen-account-no" className="block text-xs font-medium text-[var(--ink)]">
                Nomor rekening <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="add-kitchen-account-no"
                type="text"
                required
                value={accountNo}
                onChange={(e) => setAccountNo(e.target.value)}
                placeholder="Contoh: 1234567890"
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="add-kitchen-start-month" className="block text-xs font-medium text-[var(--ink)]">
                Bulan mulai pembukuan <span className="text-[var(--danger)]">*</span>
              </label>
              <select
                id="add-kitchen-start-month"
                value={startMonth}
                onChange={(e) => setStartMonth(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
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
              <label htmlFor="add-kitchen-start-year" className="block text-xs font-medium text-[var(--ink)]">
                Tahun mulai pembukuan <span className="text-[var(--danger)]">*</span>
              </label>
              <input
                id="add-kitchen-start-year"
                type="number"
                min={2020}
                max={2050}
                value={startYear}
                onChange={(e) => setStartYear(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="add-kitchen-opening-balance" className="text-xs font-medium text-[var(--ink)]">
                  Saldo awal buku kas
                </label>
                <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                  {formatRupiah(BigInt(openingBalance.replace(/\D/g, '') || '0'))}
                </span>
              </div>
              <input
                id="add-kitchen-opening-balance"
                type="text"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="add-kitchen-admin-fee" className="block text-xs font-medium text-[var(--ink)]">
                Biaya admin bawaan
              </label>
              <input
                id="add-kitchen-admin-fee"
                type="text"
                value={adminFeeDefault}
                onChange={(e) => setAdminFeeDefault(e.target.value.replace(/\D/g, ''))}
                placeholder="6500"
                className="h-9 w-full rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-xs text-[var(--ink)] tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
              />
            </div>
          </div>

          <DialogFooter className="border-t border-[var(--line)] pt-4">
            <button
              type="button"
              disabled={isLoading}
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 h-9 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-muted)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="min-h-[44px] sm:min-h-0 h-9 rounded-md bg-[var(--accent)] px-4 text-xs font-medium text-[var(--ink-on-accent)] hover:bg-[var(--accent-hover)] transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]"
            >
              {isLoading ? 'Menyimpan...' : 'Simpan dapur'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
