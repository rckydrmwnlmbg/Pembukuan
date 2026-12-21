import { z } from 'zod';
import { kitchenRoute } from '@/server/http/kitchen-route';
import { UpdateKitchenSettingsBodySchema } from '@/lib/schemas/kitchen-settings';
import { defaultLedgerStore } from '@/server/ledger/service';
import { getKitchenLedger as getSupabaseKitchenLedger } from '@/server/ledger/supabase-ledger';
import { HttpError } from '@/server/http/errors';
import { isDemoModeEnabled } from '@/server/env';
import { encryptField, hashForLookup, extractLast4Digits } from '@/server/crypto/field';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
const EmptyQuerySchema = z.object({}).strict();

export const GET = kitchenRoute(
  ['admin', 'maker', 'approver', 'viewer'],
  EmptyQuerySchema,
  async ({ supabase, user, kitchenId, role }) => {
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (!isDemoUser) {
      const { kitchen } = await getSupabaseKitchenLedger(supabase, kitchenId);
      return Response.json({
        id: kitchen.id,
        name: kitchen.name,
        code: kitchen.code,
        pjName: kitchen.pjName,
        bankCode: kitchen.bankCode,
        accountNoLast4: kitchen.accountNoLast4,
        adminFeeDefault: kitchen.adminFeeDefault.toString(),
        openingBalance: kitchen.openingBalance.toString(),
        periodId: kitchen.periodId,
        year: kitchen.year,
        month: kitchen.month,
        periodStatus: kitchen.periodStatus,
        nextPeriodOpeningBalance: null,
        pendingDraftCount: kitchen.pendingDraftCount,
        needsManualCount: kitchen.needsManualCount,
        currentUserRole: role,
      });
    }

    const kitchen = defaultLedgerStore.getKitchen(kitchenId);

    return Response.json({
      id: kitchen.id,
      name: kitchen.name,
      code: kitchen.code,
      pjName: kitchen.pjName,
      bankCode: kitchen.bankCode,
      accountNoLast4: kitchen.accountNoLast4,
      adminFeeDefault: kitchen.adminFeeDefault.toString(),
      openingBalance: kitchen.openingBalance.toString(),
      periodId: kitchen.periodId,
      year: kitchen.year,
      month: kitchen.month,
      periodStatus: kitchen.periodStatus,
      nextPeriodOpeningBalance:
        kitchen.nextPeriodOpeningBalance !== null
          ? kitchen.nextPeriodOpeningBalance.toString()
          : null,
      pendingDraftCount: kitchen.pendingDraftCount,
      needsManualCount: kitchen.needsManualCount,
      currentUserRole: role,
    });
  },
);

export const PATCH = kitchenRoute(
  ['admin'],
  UpdateKitchenSettingsBodySchema,
  async ({ supabase, user, kitchenId, role, input }) => {
    const isDemoUser = isDemoModeEnabled() && user.id === DEMO_USER_ID;

    if (!isDemoUser) {
      const safeAfter: Record<string, unknown> = {};

      const updates: Record<string, unknown> = {};
      if (input.name) {
        updates.name = input.name.trim();
        safeAfter.name = updates.name;
      }
      if (input.code) {
        updates.code = input.code.trim().toUpperCase();
        safeAfter.code = updates.code;
      }
      if (input.pjName) {
        updates.pj_name = input.pjName.trim();
        safeAfter.pjName = updates.pj_name;
      }
      if (input.adminFeeDefault !== undefined) {
        updates.admin_fee_default = input.adminFeeDefault.toString();
        safeAfter.adminFeeDefault = input.adminFeeDefault.toString();
      }

      if (Object.keys(updates).length > 0) {
        const { error: kitchenErr } = await supabase
          .from('kitchens')
          .update(updates)
          .eq('id', kitchenId);
        if (kitchenErr) {
          throw new HttpError(500, `Gagal memperbarui profil dapur: ${kitchenErr.message}`);
        }
      }

      const bankUpdates: Record<string, unknown> = {};
      if (input.bankCode) {
        bankUpdates.bank_code = input.bankCode.trim().toUpperCase();
        safeAfter.bankCode = bankUpdates.bank_code;
      }
      if (input.accountNo && !input.accountNo.startsWith('99908800')) {
        const last4 = extractLast4Digits(input.accountNo);
        bankUpdates.account_no_enc = encryptField(input.accountNo);
        bankUpdates.account_no_hash = hashForLookup(input.accountNo);
        bankUpdates.account_no_last4 = last4;
        safeAfter.accountNoLast4 = last4;
      }

      if (Object.keys(bankUpdates).length > 0) {
        const { error: bankErr } = await supabase
          .from('bank_accounts')
          .update(bankUpdates)
          .eq('kitchen_id', kitchenId);
        if (bankErr) {
          throw new HttpError(500, `Gagal memperbarui rekening bank dapur: ${bankErr.message}`);
        }
      }

      if (
        input.year !== undefined ||
        input.month !== undefined ||
        input.initialOpeningBalance !== undefined
      ) {
        const { data: openPeriod, error: openPeriodErr } = await supabase
          .from('periods')
          .select('id, year, month')
          .eq('kitchen_id', kitchenId)
          .eq('status', 'open')
          .order('year', { ascending: false })
          .order('month', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (openPeriodErr) {
          throw new HttpError(500, `Gagal memuat periode aktif: ${openPeriodErr.message}`);
        }

        if (openPeriod) {
          const periodUpdates: Record<string, unknown> = {};

          if (input.year !== undefined || input.month !== undefined) {
            const targetYear = input.year ?? openPeriod.year;
            const targetMonth = input.month ?? openPeriod.month;

            const { data: conflictPeriod, error: conflictErr } = await supabase
              .from('periods')
              .select('id')
              .eq('kitchen_id', kitchenId)
              .eq('year', targetYear)
              .eq('month', targetMonth)
              .neq('id', openPeriod.id)
              .maybeSingle();

            if (conflictErr) {
              throw new HttpError(500, `Gagal memeriksa konflik periode: ${conflictErr.message}`);
            }

            if (conflictPeriod) {
              throw new HttpError(
                409,
                `Periode ${targetMonth}/${targetYear} sudah ada pada dapur ini.`,
              );
            }

            periodUpdates.year = targetYear;
            periodUpdates.month = targetMonth;
            safeAfter.year = targetYear;
            safeAfter.month = targetMonth;
          }

          if (input.initialOpeningBalance !== undefined) {
            const balanceBig = BigInt(input.initialOpeningBalance);
            if (balanceBig < 0n) {
              throw new HttpError(400, 'Saldo awal tidak valid.');
            }
            periodUpdates.opening_balance = balanceBig.toString();
            safeAfter.openingBalance = balanceBig.toString();
          }

          if (Object.keys(periodUpdates).length > 0) {
            const { error: periodErr } = await supabase
              .from('periods')
              .update(periodUpdates)
              .eq('id', openPeriod.id);

            if (periodErr) {
              throw new HttpError(
                500,
                `Gagal memperbarui periode aktif di Supabase: ${periodErr.message}`,
              );
            }
            safeAfter.periodId = openPeriod.id;
          }
        }
      }

      const { error: auditErr } = await supabase.from('audit_logs').insert({
        kitchen_id: kitchenId,
        actor_id: user.id,
        action: 'kitchens.update',
        entity: 'kitchens',
        entity_id: kitchenId,
        after: safeAfter,
      });

      if (auditErr) {
        throw new HttpError(500, `Gagal mencatat jejak audit perubahan dapur: ${auditErr.message}`);
      }

      const { kitchen } = await getSupabaseKitchenLedger(supabase, kitchenId);
      return Response.json({
        id: kitchen.id,
        name: kitchen.name,
        code: kitchen.code,
        pjName: kitchen.pjName,
        bankCode: kitchen.bankCode,
        accountNoLast4: kitchen.accountNoLast4,
        adminFeeDefault: kitchen.adminFeeDefault.toString(),
        openingBalance: kitchen.openingBalance.toString(),
        periodId: kitchen.periodId,
        year: kitchen.year,
        month: kitchen.month,
        periodStatus: kitchen.periodStatus,
        nextPeriodOpeningBalance: null,
        currentUserRole: role,
      });
    }

    const updated = defaultLedgerStore.updateKitchenSettings(
      kitchenId,
      user.id,
      input,
    );

    return Response.json({
      id: updated.id,
      name: updated.name,
      code: updated.code,
      pjName: updated.pjName,
      bankCode: updated.bankCode,
      accountNoLast4: updated.accountNoLast4,
      adminFeeDefault: updated.adminFeeDefault.toString(),
      openingBalance: updated.openingBalance.toString(),
      periodId: updated.periodId,
      year: updated.year,
      month: updated.month,
      periodStatus: updated.periodStatus,
      nextPeriodOpeningBalance:
        updated.nextPeriodOpeningBalance !== null
          ? updated.nextPeriodOpeningBalance.toString()
          : null,
      currentUserRole: role,
    });
  },
);
