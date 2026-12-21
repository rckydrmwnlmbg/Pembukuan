import { z } from 'zod';
import { kitchenRoute } from '@/server/http/kitchen-route';
import {
  UpdateTransactionBodySchema,
  VoidTransactionBodySchema,
} from '@/lib/schemas/transaction';
import { UuidSchema } from '@/lib/schemas/common';
import { defaultLedgerStore } from '@/server/ledger/service';
import {
  voidTransaction as voidSupabaseTransaction,
  updateTransaction as updateSupabaseTransaction,
  getKitchenLedger as getSupabaseKitchenLedger,
} from '@/server/ledger/supabase-ledger';
import { HttpError } from '@/server/http/errors';
import { isDemoModeEnabled } from '@/server/env';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';

const EmptyGetQuerySchema = z.object({}).strict();
const ParamsSchema = z.object({
  txId: UuidSchema,
});

/**
 * Skema gabungan untuk PATCH `/api/k/[kitchenId]/transactions/[txId]` dengan `.strict()`.
 * Mendukung `action: 'update'` dan `action: 'void'`.
 */
const PatchTransactionBodySchema = z
  .object({
    action: z.enum(['update', 'void']),
    version: z.number().int().positive('Versi transaksi tidak valid.'),
    txDate: z.string().optional(),
    referenceNo: z.string().nullable().optional(),
    description: z.string().optional(),
    amount: z.string().optional(),
    counterpartyAccount: z.string().nullable().optional(),
    counterpartyName: z.string().nullable().optional(),
    counterpartyBank: z.string().nullable().optional(),
    note: z.string().nullable().optional(),
    reason: z.string().optional(),
  })
  .strict();

export const GET = kitchenRoute(
  ['admin', 'maker', 'approver', 'viewer'],
  EmptyGetQuerySchema,
  async ({ supabase, user, kitchenId, params }) => {
    const { txId } = ParamsSchema.parse(params);
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (!isDemoUser) {
      const ledger = await getSupabaseKitchenLedger(supabase, kitchenId);
      const row = ledger.rows.find((r) => r.id === txId);
      if (!row) {
        throw new HttpError(404, 'Tidak ditemukan');
      }

      return Response.json({
        ...row,
        debit: row.debit.toString(),
        credit: row.credit.toString(),
        runningBalance: row.runningBalance.toString(),
        version: row.version ?? 1,
      });
    }

    const ledger = defaultLedgerStore.getKitchenLedger(kitchenId);
    const row = ledger.rows.find((r) => r.id === txId);
    if (!row) {
      throw new HttpError(404, 'Tidak ditemukan');
    }

    return Response.json({
      ...row,
      debit: row.debit.toString(),
      credit: row.credit.toString(),
      runningBalance: row.runningBalance.toString(),
      version: row.version ?? 1,
    });
  },
);

export const PATCH = kitchenRoute(
  ['admin', 'maker'],
  PatchTransactionBodySchema,
  async ({ supabase, user, kitchenId, params, input }) => {
    const { txId } = ParamsSchema.parse(params);
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (input.action === 'void') {
      const voidInput = VoidTransactionBodySchema.parse({
        action: 'void',
        version: input.version,
        reason: input.reason,
      });

      if (!isDemoUser) {
        const { voidedIds, periodId } = await voidSupabaseTransaction(
          supabase,
          user.id,
          kitchenId,
          txId,
          voidInput.reason || '',
          voidInput.version,
        );
        const ledger = await getSupabaseKitchenLedger(supabase, kitchenId, periodId);

        return Response.json({
          voidedIds,
          summary: {
            openingBalance: ledger.summary.openingBalance.toString(),
            totalIncoming: ledger.summary.totalIncoming.toString(),
            totalOutgoing: ledger.summary.totalOutgoing.toString(),
            closingBalance: ledger.summary.closingBalance.toString(),
            incomingCount: ledger.summary.incomingCount,
            outgoingCount: ledger.summary.outgoingCount,
          },
        });
      }

      const result = defaultLedgerStore.voidTransaction(
        kitchenId,
        txId,
        user.id,
        voidInput,
      );
      return Response.json({
        voidedIds: result.voidedIds,
        summary: {
          openingBalance: result.summary.openingBalance.toString(),
          totalIncoming: result.summary.totalIncoming.toString(),
          totalOutgoing: result.summary.totalOutgoing.toString(),
          closingBalance: result.summary.closingBalance.toString(),
          incomingCount: result.summary.incomingCount,
          outgoingCount: result.summary.outgoingCount,
        },
      });
    }

    const updateInput = UpdateTransactionBodySchema.parse({
      action: 'update',
      version: input.version,
      txDate: input.txDate,
      referenceNo: input.referenceNo,
      description: input.description,
      amount: input.amount,
      counterpartyAccount: input.counterpartyAccount,
      counterpartyName: input.counterpartyName,
      counterpartyBank: input.counterpartyBank,
      note: input.note,
    });

    if (!isDemoUser) {
      const realResult = await updateSupabaseTransaction(
        supabase,
        user.id,
        kitchenId,
        txId,
        updateInput,
      );

      return Response.json({
        updated: {
          ...realResult.updated,
          debit: realResult.updated.debit.toString(),
          credit: realResult.updated.credit.toString(),
          runningBalance: realResult.updated.runningBalance.toString(),
          version: realResult.updated.version ?? input.version + 1,
        },
        summary: {
          openingBalance: realResult.summary.openingBalance.toString(),
          totalIncoming: realResult.summary.totalIncoming.toString(),
          totalOutgoing: realResult.summary.totalOutgoing.toString(),
          closingBalance: realResult.summary.closingBalance.toString(),
          incomingCount: realResult.summary.incomingCount,
          outgoingCount: realResult.summary.outgoingCount,
        },
      });
    }

    const result = defaultLedgerStore.updateTransaction(
      kitchenId,
      txId,
      user.id,
      updateInput,
    );

    return Response.json({
      updated: {
        ...result.updated,
        debit: result.updated.debit.toString(),
        credit: result.updated.credit.toString(),
        runningBalance: result.updated.runningBalance.toString(),
        version: result.updated.version ?? input.version + 1,
      },
      summary: {
        openingBalance: result.summary.openingBalance.toString(),
        totalIncoming: result.summary.totalIncoming.toString(),
        totalOutgoing: result.summary.totalOutgoing.toString(),
        closingBalance: result.summary.closingBalance.toString(),
        incomingCount: result.summary.incomingCount,
        outgoingCount: result.summary.outgoingCount,
      },
    });
  },
);
