'use client';

import React from 'react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/Table';
import { Badge } from '@/components/ui/Badge';
import { formatLedgerCellAmount, formatTxDate, formatRupiah } from '@/lib/format';
import type { SerializedLedgerRow } from '@/components/domain/LedgerWorkspace';

export interface LedgerTableProps {
  rows: readonly SerializedLedgerRow[];
  openingBalance: bigint;
  closingBalance: bigint;
  year: number;
  month: number;
  isTransitioned?: boolean;
  onRowClick?: (row: SerializedLedgerRow) => void;
  selectedRowId?: string | null;
  className?: string;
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

export function LedgerTable({
  rows,
  openingBalance,
  closingBalance,
  year,
  month,
  isTransitioned = false,
  onRowClick,
  selectedRowId,
  className = '',
}: LedgerTableProps) {
  const openingDesc = getOpeningRowDescription(year, month, isTransitioned);
  const openingDateIso = `${year}-${String(month).padStart(2, '0')}-01`;

  return (
    <div
      className={`rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden ${className}`.trim()}
    >
      <Table>
        <TableHeader>
          <tr>
            <TableHead stickyLeft className="w-12 text-center">
              NO
            </TableHead>
            <TableHead className="w-28">TANGGAL</TableHead>
            <TableHead className="w-36">NO. REFERENCE</TableHead>
            <TableHead>DESKRIPSI</TableHead>
            <TableHead alignRight className="w-32">
              DEBIT
            </TableHead>
            <TableHead alignRight className="w-32">
              KREDIT
            </TableHead>
            <TableHead alignRight className="w-36">
              TOTAL
            </TableHead>
          </tr>
        </TableHeader>
        <TableBody>
          <TableRow className="bg-[var(--surface-muted)]/50 font-medium">
            <TableCell stickyLeft alignCenter tabular className="text-[var(--ink-muted)]">
              1
            </TableCell>
            <TableCell tabular>{formatTxDate(openingDateIso)}</TableCell>
            <TableCell className="text-[var(--ink-subtle)]"></TableCell>
            <TableCell className="font-semibold text-[var(--ink)]">
              {openingDesc}
            </TableCell>
            <TableCell alignRight tabular>
              {formatLedgerCellAmount(openingBalance)}
            </TableCell>
            <TableCell alignRight tabular></TableCell>
            <TableCell alignRight tabular className="font-semibold text-[var(--ink)]">
              {formatRupiah(openingBalance)}
            </TableCell>
          </TableRow>

          {rows.map((row, idx) => {
            const rowNo = idx + 2;
            const isVoid = row.status === 'void';
            const isSelected = row.id === selectedRowId;
            const debitBig = BigInt(row.debit);
            const creditBig = BigInt(row.credit);
            const runningBig = BigInt(row.runningBalance);

            return (
              <TableRow
                key={row.id}
                selected={isSelected}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={`${onRowClick ? 'cursor-pointer' : ''} ${
                  isVoid ? 'text-[var(--ink-muted)] line-through' : ''
                }`.trim()}
              >
                <TableCell stickyLeft alignCenter tabular className="text-[var(--ink-muted)]">
                  {rowNo}
                </TableCell>
                <TableCell tabular>{formatTxDate(row.txDate)}</TableCell>
                <TableCell tabular className="text-[var(--ink-muted)]">
                  {row.referenceNo ?? ''}
                </TableCell>
                <TableCell className="max-w-md truncate">
                  <div className="flex items-center gap-2">
                    {onRowClick ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRowClick(row);
                        }}
                        className="truncate rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                      >
                        {row.description}
                      </button>
                    ) : (
                      <span className="truncate">{row.description}</span>
                    )}
                    {isVoid && <Badge tone="danger">Dibatalkan</Badge>}
                    {row.kind === 'admin_fee' && (
                      <Badge tone="neutral">Biaya admin</Badge>
                    )}
                  </div>
                </TableCell>
                <TableCell alignRight tabular>
                  {formatLedgerCellAmount(debitBig)}
                </TableCell>
                <TableCell alignRight tabular>
                  {formatLedgerCellAmount(creditBig)}
                </TableCell>
                <TableCell alignRight tabular className="font-medium">
                  {isVoid ? '' : formatRupiah(runningBig)}
                </TableCell>
              </TableRow>
            );
          })}

          <TableRow className="bg-[var(--surface-muted)] font-bold border-t-2 border-t-[var(--line-strong)]">
            <TableCell
              stickyLeft
              colSpan={4}
              className="text-right uppercase tracking-wider text-[var(--ink)] pr-4"
            >
              SISA UANG
            </TableCell>
            <TableCell alignRight tabular colSpan={3} className="text-base text-[var(--ink)]">
              {formatRupiah(closingBalance)}
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
